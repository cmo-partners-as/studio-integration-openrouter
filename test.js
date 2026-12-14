// node --test : runs against a fake OpenRouter server.
import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';

let seen;
const fake = http.createServer((req, res) => {
  let b = ''; req.on('data', (c) => (b += c)); req.on('end', () => {
    seen = { url: req.url, headers: req.headers, body: JSON.parse(b) };
    if (seen.body.stream) {
      res.writeHead(200, { 'content-type': 'text/event-stream' });
      res.write(': OPENROUTER PROCESSING\n\n');
      res.write(`data: ${JSON.stringify({ model: 'x/b', choices: [{ delta: { content: 'Hel' } }] })}\n\n`);
      res.write(`data: ${JSON.stringify({ model: 'x/b', choices: [{ delta: { content: 'lo' }, finish_reason: 'stop' }] })}\n\n`);
      res.write(`data: ${JSON.stringify({ model: 'x/b', choices: [], usage: { prompt_tokens: 3, completion_tokens: 2, total_tokens: 5 } })}\n\n`);
      res.write('data: [DONE]\n\n');
      return res.end();
    }
    res.writeHead(200, { 'content-type': 'application/json' });
    res.end(JSON.stringify({ model: 'x/b', choices: [{ message: { content: 'Hi' }, finish_reason: 'stop' }], usage: { total_tokens: 4 } }));
  });
});
await new Promise((r) => fake.listen(0, r));
process.env.OPENROUTER_BASE_URL = `http://127.0.0.1:${fake.address().port}/api/v1`;
process.env.OPENROUTER_API_KEY = 'test-key';
process.env.OPENROUTER_MODEL = 'x/a';
process.env.OPENROUTER_FALLBACK_MODELS = 'x/b, x/c';
process.env.OPENROUTER_APP_NAME = 'Test app';
const { chat, stream } = await import('./llm.js');

test('chat sends auth, attribution header and the models list', async () => {
  const r = await chat([{ role: 'user', content: 'hi' }]);
  assert.equal(r.text, 'Hi');
  assert.equal(r.model, 'x/b');
  assert.equal(seen.url, '/api/v1/chat/completions');
  assert.equal(seen.headers.authorization, 'Bearer test-key');
  assert.equal(seen.headers['x-openrouter-title'], 'Test app');
  assert.deepEqual(seen.body.models, ['x/a', 'x/b', 'x/c']);
});

test('stream skips comments, stops at [DONE], reports usage', async () => {
  let text = '', last;
  for await (const p of stream([{ role: 'user', content: 'hi' }])) { if (p.text) text += p.text; last = p; }
  assert.equal(text, 'Hello');
  assert.equal(last.usage.total_tokens, 5);
  assert.equal(last.finish_reason, 'stop');
});

test.after(() => fake.close());
