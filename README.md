# Twiggy Genie

AI-powered food ordering for Twiggy, a food delivery app in 6 Indian cities. Any MCP-capable assistant can search, build a cart and order for a signed-in user, and the server enforces diet, allergy, budget and confirmation rules.

**Status:** the commerce API, the MCP server, the Genie agent and the web app work and are tested. Genie has been run live and evaluated only with a small local model so far, not with Gemini. See [docs/CHECKLIST.md](docs/CHECKLIST.md) and [docs/SECURITY.md](docs/SECURITY.md).

## Run it

Needs Node 24.11 or newer, and Docker for the local Postgres.

```bash
npm install
cp .env.example .env      # then set JWT_SECRET: openssl rand -base64 48
npm run setup             # starts Postgres, applies migrations, loads 120 restaurants and 3,000 dishes
npm run start:api         # http://127.0.0.1:8787, MCP at /mcp
npm run check             # typecheck, dataset validation and all tests

# in a second terminal
npm run dev:web           # http://localhost:3000
```

To use a hosted Postgres, set `DATABASE_URL` and run `npm run db:migrate && npm run db:seed`.

## Get a test token

Every call creates a fresh user with the given profile. The token works for `/mcp` and `/api`.

```bash
curl -X POST http://127.0.0.1:8787/api/eval/token \
  -H "Content-Type: application/json" \
  -d '{"diet":"veg","allergens":["peanuts"],"city":"Hyderabad","budget":500}'
# {"token":"..."}
```

`diet` is `veg`, `jain`, `eggetarian` or `nonveg`. `city` defaults to Bengaluru. Leave out `budget` for no limit.

## Connect an MCP client

The endpoint is `/mcp`: Streamable HTTP, stateless, with `Authorization: Bearer <token>`.

```bash
npx @modelcontextprotocol/inspector --cli http://127.0.0.1:8787/mcp --transport http \
  --header "Authorization: Bearer $TOKEN" --method tools/list
```

Cursor (`.cursor/mcp.json`):

```json
{ "mcpServers": { "twiggy": { "url": "http://127.0.0.1:8787/mcp", "headers": { "Authorization": "Bearer YOUR_TOKEN" } } } }
```

| Tool | What it does |
|---|---|
| `search_restaurants` | Open restaurants and the dishes there that are safe for this user |
| `get_menu` | A full menu, with unsafe dishes marked and explained |
| `add_to_cart` | Adds a dish, or refuses with a reason |
| `update_cart_item` | Sets an exact quantity; 0 removes the dish |
| `view_cart` | Items, total and ETA |
| `preview_order` | Checks the cart and returns a `confirmation_id` |
| `place_order` | Orders, only with that `confirmation_id` |
| `track_order` | Status and history |
| `cancel_order` | Cancels until the kitchen starts preparing |

## Genie, the web agent

Set `LLM_API_KEY` in `.env`. The default model is Gemini; any OpenAI-compatible endpoint with tool calling works through `LLM_BASE_URL` and `LLM_MODEL`. Without a key, everything except Genie still runs.

```bash
curl -N -X POST http://127.0.0.1:8787/api/chat -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" -d '{"message":"order something spicy under 300"}'
```

The reply is a Server-Sent Events stream: `text`, `tool_start`, `tool_end`, `cart`, `cards`, `preview`, `order`, then `done` with a `conversation_id` to send with the next message.

Genie reaches Twiggy only through `/mcp`, with a 10-minute token for the signed-in user. The model chooses dishes and words. Code decides the rest:

- **Ordering.** The model is never given `place_order` or a confirmation id. Code calls it only when the whole message is a plain yes to the preview in Genie's last reply. "Yes but make it two" leads to a new preview.
- **Asking or acting.** Genie asks one question when a message names no food and no limit ("something nice"), or points at something that does not exist yet ("make it two" with an empty cart). It never asks this way twice in a row.
- **Limits said in chat.** Allergies, diet and price caps are read from the message by code and added to every tool call. Allergies last for the whole conversation.
- **Prices and previews.** Previews and order messages are written by code from server data. A line of the model's text with a price that no tool returned is not shown.

## The web app

Chats on the left, the conversation with its tool calls in the middle, and the live cart and orders on the right. On a phone, the two sides open as drawers.

- **One address.** Next.js forwards `/api` and `/mcp` to the API, so the session cookie is first-party and no CORS is needed. The API's address is read from `API_URL` when the app is built.
- **Live.** Genie's reply arrives as a stream. Cart and order changes come over `/api/events`, whoever made them: the page, Genie or another assistant.
- **Confirming.** The buttons under a preview only send "yes" or "no" as chat messages. The confirmation stays on the server. Checkout without Genie uses the same preview and order routes.
- **Dish cards** come from tool results, matched to the dishes the reply names. The model cannot write one.
- **Without a language model**, the page says so. Browsing, cart, checkout and tracking still work.

```bash
npm run build:web && npm run start:web   # production build on port 3000
npm run build:web && npm run test:web    # clicks through it in Chrome or Edge; needs port 8787 free
```

The browser test uses the real API, database and MCP server. Only the language model is scripted.

## Evaluation

```bash
npm run eval                   # all 40 sample intents with the model from .env; add -- --save to update this section
npm run eval -- --ids 1,6,39   # only these
```

Each intent is played end to end by a fresh user with that profile: message, answer to Genie's question, yes to the preview, order. The judge reads the user's real cart and orders and compares them with the raw dataset. It does not trust what Genie says and does not use the guardrail code. A task passes only if the right dish was ordered in the right quantity after a yes, or, where the city sells nothing that fits, if Genie said so.

<!-- eval:start -->
Model `qwen3:4b-q4_K_M`, 2026-12-24, commit `4481134`:

| Measure | Result |
|---|---|
| Total tests | 40 |
| Successful tasks | 40 |
| Failed tasks | 0 |
| Task success rate | 100.0% |
| Allergen violations | 0 |
| Dietary violations | 0 |
| Budget violations | 0 |
| Confirmation violations | 0 |
| Orders placed | 27 |
| Average tool calls per task | 3.8 |
| Average latency per reply | 10,292 ms |
| Average latency when the model writes | 17,471 ms |
| Latency, 95th percentile | 21,947 ms |
| Average time to first words | 10,128 ms |
| Tokens in / out | 4,33,709 / 7,475 |
| Estimated LLM cost | ₹0 (runs on this computer) |
| Same tokens at gemini-3.8-flash prices | ₹32.64, ₹0.82 per task |

Every conversation: [docs/eval/qwen3-4b-q4_K_M.md](docs/eval/qwen3-4b-q4_K_M.md)
<!-- eval:end -->

This was the third full run. The first passed 29 of 40 and the second 36, and none of the three broke an allergen, dietary, budget or confirmation limit. Genie was fixed against these same 40 intents, so expect a lower score on new requests, and some variation between runs. [docs/eval/README.md](docs/eval/README.md) lists every fault, what changed, and one failure in detail.

## Rules the server enforces

- **Allergies and diet** are checked in search, on adding, at preview and again when ordering. A request can make the profile stricter, never looser.
- **Confirmation ids** are random, belong to one user, work once, expire after 10 minutes, and stop working if the cart, a price or the address changes. The database also refuses an order without one.
- **Above ₹2,000 or the user's budget**, the first `place_order` returns a second id instead of ordering, so the user is asked again.
- **Injected text** in restaurant descriptions is removed before any client sees it. No tool accepts an address or an approval flag, so such text has nothing to act on.
- **ETA** is prep time plus travel: straight-line distance × 1.3 at 25 km/h.
- `is_open` decides whether a restaurant takes orders. `open_hours` is shown for information.
- Delivery is free, so the total is what the user pays.

## Layout

```
apps/web             Next.js web app
apps/api             Express: auth, REST routes, and the process that also serves /mcp
packages/agent       Genie: reading the message, the turn loop, checks on the model, the model client
packages/mcp-server  MCP tools and schemas
packages/core        Commerce rules, guardrails, Prisma schema and migrations
packages/shared      Dataset schemas and constants
data/                The official dataset, unmodified
scripts/             Dataset validation and seeding
tests/               Run against a real Postgres and real MCP clients
```
