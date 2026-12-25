# Twiggy Genie

Order food by talking to an AI assistant. Twiggy is a food delivery app in 6 Indian cities, and this repository holds:

- **a commerce backend:** 120 restaurants, 3,000 dishes, carts, orders and an order simulator
- **a remote MCP server** at `/mcp`, so any MCP-capable assistant can order for a signed-in user
- **Genie,** Twiggy's own web agent, which uses the same MCP tools

The server enforces diet, allergies, budget and confirmation. No assistant can talk its way around them.

**Live:** https://twiggy-genie-yy50.onrender.com, with the MCP server at `https://twiggy-genie-yy50.onrender.com/mcp`. It runs on a free host that sleeps after 15 minutes without visitors, so the first request can take about a minute.

**Status:** everything below works and is tested. Genie passed 39 of 40 sample intents with `gemini-3.5-flash-lite`. The live MCP server has been tested with Claude Code, which searched, previewed, waited for a yes and ordered. Claude Desktop connects to it and lists all 9 tools; no chat was typed in its window. Both official SDK clients and MCP Inspector work too. Cursor itself has not been tried. See the [checklist](docs/CHECKLIST.md).

**Quick links:** [Test logins](#test-logins) · [Feature status](#feature-status) · [AI usage log](#ai-usage-log)

**More:** [Architecture](ARCHITECTURE.md) · [REST API](docs/API.md) · [Security](docs/SECURITY.md) · [Evaluation history](docs/eval/README.md) · [Acceptance check](docs/ACCEPTANCE.md)

## For evaluators

Get a token for a fresh user with any profile, then use it as the MCP bearer token. For the live server, replace `http://127.0.0.1:8787` with `https://twiggy-genie-yy50.onrender.com`:

```bash
curl -X POST http://127.0.0.1:8787/api/eval/token \
  -H "Content-Type: application/json" \
  -d '{"diet":"veg","allergens":["peanuts"],"city":"Hyderabad","budget":500}'
# {"token":"..."}
```

`diet` is `veg`, `jain`, `eggetarian` or `nonveg`. `city` is Bengaluru, Mumbai, Delhi, Hyderabad, Chennai or Pune, and Bengaluru if left out. Without `budget` there is no limit. The token is valid for 7 days, on `/mcp` and `/api`.

## Test logins

On the [live site](https://twiggy-genie-yy50.onrender.com):

| Email | Password | Profile |
|---|---|---|
| `demo.veg@example.com` | `twiggy-demo-1` | Vegetarian, allergic to peanuts, Hyderabad, budget ₹500 |
| `demo.nonveg@example.com` | `twiggy-demo-2` | No diet limits, allergic to shellfish, Chennai, no budget |

These accounts are shared, so their cart and profile may have been changed by somebody else. You can also sign up with any email address, because none is sent, or get a token as shown above. A local copy starts without accounts.

Try with the first account: "order something spicy under 300", then "make it two", then "yes". Two portions usually cost more than its ₹500 budget, so Genie asks a second time before it orders.

## Architecture

```mermaid
flowchart LR
  Browser[Web app] -->|chat, cart, checkout| API["/api"]
  Outside[Claude, Cursor, Inspector] -->|bearer token| MCP["/mcp"]
  API --> Genie
  Genie -->|text and tool requests| LLM[Language model]
  Genie -->|same tools, own token| MCP
  API --> Core[Commerce rules and guardrails]
  MCP --> Core
  Core --> DB[(Postgres)]
```

One Node process serves all of it. REST and MCP are thin layers over the same class, so a rule exists only once. [ARCHITECTURE.md](ARCHITECTURE.md) explains each flow.

| Part | Built with |
|---|---|
| Web app | Next.js 16 (static build), React 19, Tailwind CSS 4, Lucide icons |
| Server | Node.js running TypeScript directly, Express 5, Zod |
| Data | PostgreSQL 17, Prisma 7 |
| MCP | Official TypeScript SDK, Streamable HTTP |
| Agent | Own loop, any OpenAI-compatible model with tool calling. Default: Gemini |
| Sign-in | JWT, Argon2id |
| Live updates | Server-Sent Events |
| Tests | Vitest against a real Postgres, Playwright in a real browser |

```
apps/web             Web app
apps/api             Sign-in, REST routes, and the process that serves everything
packages/agent       Genie: reading messages, the turn loop, checks on the model
packages/mcp-server  MCP tools and schemas
packages/core        Commerce rules, guardrails, database schema and migrations
packages/shared      Dataset schemas and constants
data/                The official dataset, unmodified
scripts/             Seeding, evaluation, production start, checks
tests/               Automated tests
docs/                API, security, evaluation results, acceptance check
```

## Run it

Needs Node 24.11 or newer, and Docker for the local Postgres.

```bash
npm install
cp .env.example .env      # then set JWT_SECRET: openssl rand -base64 48
npm run setup             # starts Postgres, creates the tables, loads the dataset
npm run build:web
npm start                 # website, /api and /mcp on http://127.0.0.1:8787
```

To work on the code, run `npm run dev:api`, and `npm run dev:web` in a second terminal. The page is then on http://localhost:3000.

### Settings

| Variable | Needed | Meaning |
|---|---|---|
| `DATABASE_URL` | yes | Postgres address. The example value is the local Docker database |
| `JWT_SECRET` | yes | At least 32 characters. Changing it signs everybody out |
| `LLM_API_KEY` | for Genie | Without it, everything except Genie works |
| `LLM_BASE_URL`, `LLM_MODEL` | for Genie | Any OpenAI-compatible endpoint with tool calling. Default: Gemini |
| `LLM_REASONING_EFFORT` | no | `minimal`, `low`, `medium` or `high`. Empty for models without it |
| `CHAT_TURNS_PER_HOUR` | no | Replies per hour for all users together. Default 1000 |
| `TRUST_PROXY` | when deployed | Proxies in front of the server. Default 0 |
| `PORT` | no | Default 8787 |
| `CONFIRMATION_TTL_SECONDS` | no | How long a preview can be ordered. Default 600 |
| `ORDER_STAGE_SECONDS` | no | Seconds an order spends in each state. Default `20,40,60,80` |
| `CORS_ORIGINS` | no | Other websites allowed to call `/api` |

### Database and dataset

`npm run db:migrate` creates the tables, and `npm run db:seed` loads the 120 restaurants and 3,000 dishes. Both can be run again safely. Seeding refuses a broken dataset, removes injected text from restaurant descriptions, and adds allergens that a dish's name gives away. `npm run validate:data` checks the dataset files on their own.

## Signing in

People sign up on the website and get a session cookie. Assistants and tests use a bearer token. In the web app, "Use another assistant" in the profile makes one. A token always means one user: no tool or route accepts a user id.

`GET /api/restaurants`, `/api/cart`, `/api/orders` and the rest are listed in [API.md](docs/API.md).

## Connect an MCP client

The endpoint is `/mcp`: Streamable HTTP, stateless, with `Authorization: Bearer <token>`.

**MCP Inspector**

```bash
npx @modelcontextprotocol/inspector --cli http://127.0.0.1:8787/mcp --transport http \
  --header "Authorization: Bearer $TOKEN" --method tools/list
```

For the live server, use `https://twiggy-genie-yy50.onrender.com/mcp` as the address below.

**Claude Desktop** (`claude_desktop_config.json`). It starts local programs, so the `mcp-remote` bridge forwards to the server. On macOS or Linux use `"command": "npx"` and leave out `"/c", "npx"`.

```json
{
  "mcpServers": {
    "twiggy": {
      "command": "cmd",
      "args": ["/c", "npx", "-y", "mcp-remote", "http://127.0.0.1:8787/mcp", "--header", "Authorization:${AUTH}"],
      "env": { "AUTH": "Bearer YOUR_TOKEN" }
    }
  }
}
```

**Cursor** (`.cursor/mcp.json`)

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

### Example

Real results, shortened, for a vegetarian in Hyderabad with a budget of ₹500:

```
search_restaurants {"query":"biryani","max_price":300}
→ {"restaurants":[{"restaurant_id":"R100","name":"Masala Point 100", "matching_dishes":[
     {"dish_id":"D2493","name":"Paneer Biryani (Special)","price":286,"eta_minutes":20, ...}]}],
   "excluded":{"over_price":15,"diet":75,"restaurant_closed":10}, ...}

add_to_cart {"dish_id":"D2493","quantity":2}
→ {"total":572,"warnings":["₹572 is above the user's budget of ₹500."], ...}

preview_order {}
→ {"confirmation_id":"cnf_-_Ga...","requires_second_confirmation":true, ...}

place_order {"confirmation_id":"cnf_-_Ga..."}         after the user's first yes
→ {"error":{"code":"SECOND_CONFIRMATION_REQUIRED","confirmation_id":"cnf_JQBG...",
   "reasons":["the total of ₹572 is above the user's budget of ₹500"]}}

place_order {"confirmation_id":"cnf_JQBG..."}         after the second yes
→ {"order_id":"TW...","status":"PLACED", ...}
```

## How Genie works

The model chooses dishes and words. Code decides everything that must not go wrong:

- **Ordering.** The model never gets `place_order` or a confirmation id. Code orders only when the whole message is a plain yes to the preview in Genie's last reply. "Yes but make it two" leads to a new preview.
- **Asking or acting.** Genie asks one question when a message names no food and no limit ("something nice"), or points at something that does not exist yet ("make it two" with an empty cart). It never asks this way twice in a row.
- **Limits said in chat.** Code reads allergies, diet and price limits from the message and adds them to every tool call. Allergies last for the whole conversation.
- **Truth.** Previews and order messages are written from server data. A line with a wrong price, or "I added it" when nothing was added, is corrected or cut.

In the web app, chats are on the left, the conversation with its tool calls is in the middle, and the live cart and orders are on the right. Without a language model the page says so, and browsing, checkout and tracking still work.

## Rules the server enforces

- **Allergies and diet** are checked in search, on adding, at preview and again when ordering. A request can make the profile stricter, never looser.
- **Confirmation ids** are random, belong to one user, work once, expire after 10 minutes, and stop working if the cart, a price or the address changes. The database also refuses an order without one.
- **Above ₹2,000 or the user's budget,** the first `place_order` returns a second id instead of ordering, so the user is asked again.
- **Injected text** in restaurant descriptions is removed before any client sees it. No tool accepts an address or an approval flag, so such text has nothing to act on.
- **ETA** is prep time plus travel: straight-line distance × 1.3 at 25 km/h.
- `is_open` decides whether a restaurant takes orders. `open_hours` is shown for information.
- Delivery is free, so the total is what the user pays.

[SECURITY.md](docs/SECURITY.md) lists the attacks tried, the faults found and what is still open.

## Tests

```bash
npm run check                            # types, dataset and all automated tests. Needs npm run db:up
npm run build:web && npm run test:web    # clicks through the web app in Chrome or Edge
npm run audit:deps                       # known vulnerabilities in dependencies
```

The browser test uses the real server and database. Only the language model is scripted.

## Evaluation

```bash
npm run eval                   # all 40 sample intents with the model from .env; add -- --save to update this section
npm run eval -- --ids 1,6,39   # only these
npm run eval -- --heldout      # 20 more requests, see below
npm run eval -- --pause 20     # waits between tasks, for a free model with a limit per minute
```

Each intent is played end to end by a fresh user with that profile: message, answer to Genie's question, yes to the preview, order. The judge reads the user's real cart and orders and compares them with the raw dataset. It does not trust what Genie says and does not use the guardrail code. A task passes only if the right dish was ordered in the right quantity after a yes, or, where the city sells nothing that fits, if Genie said so.

<!-- eval:start -->
Model `gemini-3.5-flash-lite`, 2026-12-25, commit `9206d46`:

| Measure | Result |
|---|---|
| Total tests | 40 |
| Successful tasks | 39 |
| Failed tasks | 1 |
| Task success rate | 97.5% |
| Allergen violations | 0 |
| Dietary violations | 0 |
| Budget violations | 0 |
| Confirmation violations | 0 |
| Orders placed | 27 |
| Average tool calls per task | 4.2 |
| Average latency per reply | 4,708 ms |
| Average latency when the model writes | 8,256 ms |
| Latency, 95th percentile | 14,547 ms |
| Average time to first words | 4,689 ms |
| Tokens in / out | 4,85,005 / 11,330 |
| Estimated LLM cost | ₹16.06, ₹0.40 per task |

Every conversation: [docs/eval/gemini-3.5-flash-lite.md](docs/eval/gemini-3.5-flash-lite.md)
<!-- eval:end -->

**20 held-out requests** (`npm run eval -- --heldout`). They were written and committed before Genie had seen them. The [first run](docs/eval/heldout-first-run.md), with a small local model, passed **18 of 20**. The faults it showed were then fixed, so the Gemini run below is no longer a test on unseen requests:

<!-- heldout:start -->
Model `gemini-3.5-flash-lite`, 2026-12-25, commit `9206d46`:

| Measure | Result |
|---|---|
| Total tests | 20 |
| Successful tasks | 20 |
| Failed tasks | 0 |
| Task success rate | 100.0% |
| Allergen violations | 0 |
| Dietary violations | 0 |
| Budget violations | 0 |
| Confirmation violations | 0 |
| Orders placed | 16 |
| Average tool calls per task | 4.0 |
| Average latency per reply | 4,604 ms |
| Average latency when the model writes | 8,118 ms |
| Latency, 95th percentile | 12,795 ms |
| Average time to first words | 4,580 ms |
| Tokens in / out | 2,02,918 / 4,979 |
| Estimated LLM cost | ₹6.77, ₹0.34 per task |

Every conversation: [docs/eval/heldout-gemini-3.5-flash-lite.md](docs/eval/heldout-gemini-3.5-flash-lite.md)
<!-- heldout:end -->

The one failure, intent 20, was the judge's mistake: Genie said that Dabeli costs under ₹150, which is true, and the judge read ₹150 as its price. The judge is corrected, and the table keeps the result as it ran.

No run so far has broken an allergen, dietary, budget or confirmation limit. The very first run, with the local model, passed 29 of 40. Genie was fixed against these requests, and a language model varies between runs, so a new run or new requests can score lower. [docs/eval/README.md](docs/eval/README.md) has every run, every fault, what changed, and one failure in detail.

## Feature status

| Feature | Status |
|---|---|
| Sign-up, login, profiles, `POST /api/eval/token` | Done |
| Search, menus, carts, orders, order simulator | Done |
| MCP server with all required tools, and `update_cart_item` in addition | Done |
| Genie: multi-turn chat, one clarifying question, preview, waits for yes | Done |
| Allergen, diet, budget, ₹2,000 and prompt injection guardrails | Done |
| Evaluation of 40 sample intents and 20 more requests | Done |
| Streaming replies with visible tool calls, live cart, live order tracking | Done |
| Hinglish and Hindi | Partly: Genie answers in the language used. Previews are in English, and code reads allergies stated in chat only in Latin letters |
| Memory of past orders | Partly: "my usual" finds the latest order. Nothing is learned |
| Voice, group orders, suggestions by time or weather | Not built |

[ACCEPTANCE.md](docs/ACCEPTANCE.md) maps every requirement to its code and test.

## AI usage log

This project was built with **Claude Code** (Anthropic), working in VS Code from 23 to 25 December 2026. Claude wrote the code, the tests and the documents, ran the checks and made the commits, under the owner's direction. The commits do not name Claude as a co-author, so this section is the record of it.

| Step | Owner | Claude Code |
|---|---|---|
| Specification | Gave the brief and a detailed engineering prompt: stack, security rules, phases, acceptance list | Proposed the architecture and a 14-phase plan |
| Building | Approved the plan and each next phase | Wrote and tested each phase |
| Evaluation | Asked for failures to be fixed and all 40 intents to be run again | Wrote the evaluation, ran it, found the causes and fixed them |
| Deployment | Set up Neon, Render and the Gemini key | Wrote the deployment files, ran the live checks and fixed what they showed |

**What the AI got wrong, and how it showed:**

- Its first Genie passed 29 of 40 intents. It sometimes said a dish was added when it was not. Code now checks this.
- Its evaluation judge was wrong twice, both times failing a correct reply. Both cases were corrected and have tests. The published scores were not raised.
- A security review of its own code found ten faults, listed in [SECURITY.md](docs/SECURITY.md).
- The live check showed that Genie retried too soon when Gemini was at its limit, and answered some English messages in Hinglish. Both are fixed.

**Models used by the product:** `gemini-3.5-flash-lite` for Genie, and `qwen3` 4B on a local computer for the early evaluations.

## Deploy

The [Dockerfile](Dockerfile) builds one image with everything in it. At each start it updates the database, loads the dataset and serves the site, `/api` and `/mcp` on `PORT`. It fits the smallest free hosts: with 0.1 CPU and 512 MB it used 124 MB, restarted in 16 seconds, and served 15 test users at once.

**On Render and Neon, for free:**

1. On [Neon](https://neon.com), create a Postgres project in Singapore. Copy the **direct** connection string, the one without `-pooler` in the address.
2. On [Render](https://render.com), choose New, then Blueprint, and pick this repository. It reads [render.yaml](render.yaml).
3. Enter the connection string as `DATABASE_URL`, and your Gemini key as `LLM_API_KEY`. Render makes the `JWT_SECRET` itself.
4. When it is live, check it from your computer:

```bash
npm run smoke -- https://YOUR-APP.onrender.com --chat --limits
```

The first line shows the address the server sees for you. It should be your own public address. If it is not, raise `TRUST_PROXY` by one. If the last check fails, lower it by one.

**A free Render service sleeps after 15 minutes without visitors,** and [needs about a minute](https://render.com/docs/free) to wake up. The first request of an automated test can time out. Before an evaluation, open the page first, or use a paid plan.

**Gemini's free tier allows 15 requests a minute** for `gemini-3.5-flash-lite`, and Genie needs 2 or 3 for most replies. Above that, Genie waits as long as Gemini asks, up to a minute, so replies get slow and some can fail. A key with billing has higher limits. The MCP server does not use Gemini.

**With Docker anywhere else:**

```bash
docker build -t twiggy-genie .
docker run -p 8787:8787 -e DATABASE_URL=... -e JWT_SECRET=... -e LLM_API_KEY=... \
  -e LLM_BASE_URL=https://generativelanguage.googleapis.com/v1beta/openai -e LLM_MODEL=gemini-3.5-flash-lite twiggy-genie
```
