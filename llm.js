// OpenRouter chat completions (OpenAI compatible). Docs: https://openrouter.ai/docs/api-reference/overview
import { sseData } from './sse.js';

const base = () => (process.env.OPENROUTER_BASE_URL || 'https://openrouter.ai/api/v1').replace(/\/+$/, '');
const model = () => process.env.OPENROUTER_MODEL || 'anthropic/claude-haiku-5.5';
const fallbacks = () => String(process.env.OPENROUTER_FALLBACK_MODELS || '').split(',').map((s) => s.trim()).filter(Boolean);

export const info = () => ({ provider: 'openrouter', model: model(), fallbacks: fallbacks() });

function headers() {
  if (!process.env.OPENROUTER_API_KEY) throw new Error('OPENROUTER_API_KEY is not set');
  const h = { Authorization: `Bearer ${process.env.OPENROUTER_API_KEY}`, 'Content-Type': 'application/json' };
  // Optional: shows your app on OpenRouter's rankings and in your activity list.
  if (process.env.OPENROUTER_APP_URL) h['HTTP-Referer'] = process.env.OPENROUTER_APP_URL;
  if (process.env.OPENROUTER_APP_NAME) h['X-OpenRouter-Title'] = process.env.OPENROUTER_APP_NAME;
  return h;
}

function requestBody(messages, opts, streaming) {
  const msgs = process.env.SYSTEM_PROMPT ? [{ role: 'system', content: process.env.SYSTEM_PROMPT }, ...messages] : messages;
  const body = { model: model(), messages: msgs, stream: streaming, max_tokens: Number(opts.max_tokens || process.env.MAX_TOKENS || 1024) };
  // With fallbacks, OpenRouter tries the models in this order on its side. The answer says which one was used.
  if (fallbacks().length) body.models = [model(), ...fallbacks()];
  if (process.env.LLM_TEMPERATURE) body.temperature = Number(process.env.LLM_TEMPERATURE);
  return body;
}

async function post(body) {
  const res = await fetch(`${base()}/chat/completions`, { method: 'POST', headers: headers(), body: JSON.stringify(body), signal: AbortSignal.timeout(120_000) });
  if (res.ok) return res;
  const text = await res.text();
  let msg = text.slice(0, 300);
  try { const j = JSON.parse(text); msg = (j.error && j.error.message) || msg; } catch { /* not JSON */ }
  throw Object.assign(new Error(`OpenRouter ${res.status}: ${msg}`), { status: res.status, upstream: true });
}

export async function chat(messages, opts = {}) {
  const data = await (await post(requestBody(messages, opts, false))).json();
  const choice = data.choices && data.choices[0];
  if (!choice) throw Object.assign(new Error(`OpenRouter gave no choices: ${JSON.stringify(data).slice(0, 300)}`), { upstream: true });
  return { text: (choice.message && choice.message.content) || '', model: data.model, finish_reason: choice.finish_reason, usage: data.usage };
}

// Yields { text } pieces, then { done: true, model, usage }. Usage comes once, in the last chunk before [DONE].
export async function* stream(messages, opts = {}) {
  const res = await post(requestBody(messages, opts, true));
  let usedModel = null, usage = null, finish = null;
  for await (const data of sseData(res)) {
    if (data === '[DONE]') break;
    const e = JSON.parse(data);
    if (e.error) throw Object.assign(new Error(`OpenRouter stream error: ${e.error.message || JSON.stringify(e.error)}`), { upstream: true });
    usedModel = e.model || usedModel;
    if (e.usage) usage = e.usage;
    const c = e.choices && e.choices[0];
    if (c && c.delta && c.delta.content) yield { text: c.delta.content };
    if (c && c.finish_reason) finish = c.finish_reason;
  }
  yield { done: true, model: usedModel, usage, finish_reason: finish };
}
