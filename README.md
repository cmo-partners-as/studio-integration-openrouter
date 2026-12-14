# OpenRouter chat completions with model fallback

A small web service and command line tool for OpenRouter, one API that reaches many model providers with the OpenAI chat completions format. It streams text and can ask OpenRouter to try backup models.

Part of the CMO Studio integrations catalog. MIT licensed, no dependencies, Node.js 22 or newer.

## When to use it

You want to switch or mix models (a cheap one for bulk work, a strong one for the rest) by changing one variable, with one bill.

## Setup

1. Create a key at https://openrouter.ai/keys and add credit.
2. Pick a model at https://openrouter.ai/models and put its id in `OPENROUTER_MODEL`.
3. Make an `ACCESS_TOKEN`: `openssl rand -base64 32`.

Copy `.env.example` to `.env` and fill it in (never commit `.env`). Node does not read `.env` by itself, so start it like this:

```bash
set -a; source .env; set +a
```

## Run locally

```bash
export OPENROUTER_API_KEY=...  ACCESS_TOKEN=...
npm start                       # web page and API on http://localhost:8000
npm run chat -- "Say hello"     # same call from the command line
npm test                        # runs against a fake server, needs no key
```

Call the API:

```bash
curl -sS http://localhost:8000/api/chat \
  -H "Authorization: Bearer $ACCESS_TOKEN" -H "Content-Type: application/json" \
  -d '{"prompt":"Say hello in one short sentence","stream":false}'
```

`GET /health` answers `{"ok":true,...}` without a token and shows which model is configured. It never shows keys.

## How it works

- `POST https://openrouter.ai/api/v1/chat/completions` with `Authorization: Bearer <key>`. The body is the familiar OpenAI shape: `model`, `messages`, `max_tokens`, `stream`.
- `OPENROUTER_FALLBACK_MODELS` is sent as the `models` array (first the main model, then the backups). OpenRouter tries them in order on its side. The answer's `model` tells you which one was used. How the routing decides to move on is described in OpenRouter's model routing guide, linked from the API overview below.
- `OPENROUTER_APP_URL` and `OPENROUTER_APP_NAME` become the optional `HTTP-Referer` and `X-OpenRouter-Title` headers.
- With `"stream": true` the answer arrives as server-sent events. Lines starting with `:` are comments and are ignored. Usage is in the last chunk before `[DONE]`.

## Deploy on CMO Studio

This is a web app with a `cmo-studio.json`, so it can be deployed from its repository with the Deploy button on the template page. Browse the gallery at https://studio.cmopartners.co/templates/ . Set the variables listed below in the project settings, then open the project address and test with the page or with curl.

## For AI agents

- Files to adapt: `llm.js` (the provider call, the only file that talks to the provider), `server.js` (token check, rate limit, body checks), `public/index.html` (test page). `chat.js` is the command line twin.
- Set these variables in CMO Studio with `request_env_values` (the person pastes the values, you never see or type them), then check with `list_env`: `OPENROUTER_API_KEY` (secret), `OPENROUTER_MODEL`, `ACCESS_TOKEN` (generated), optional `OPENROUTER_FALLBACK_MODELS`.
- `ACCESS_TOKEN` can be generated for the person at the deploy. Without it the API is closed on purpose.
- Pitfalls:
  - Model ids are `provider/name` and change over time. The default in `.env.example` is the one we used; check https://openrouter.ai/models before you rely on it.
  - Prices and limits differ per model and provider. OpenRouter reports cost in `usage` when available; read it from the answer instead of guessing.
  - If calls start failing with an account or credit message, check your balance on openrouter.ai.
  - The key stays on the server, never in browser code.
  - Fallback to a different model changes the style of answers. Test the backups with your real prompts.

## Docs this example is written from

- API overview (base URL, auth, optional headers, request and response shape, streaming, `models` array): https://openrouter.ai/docs/api-reference/overview

## Credit

Built by CMO Partners. **Used in:** [NorTender](https://nortender.no/).
