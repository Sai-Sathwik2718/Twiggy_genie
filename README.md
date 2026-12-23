# Twiggy Genie

AI-powered food ordering for Twiggy, a food delivery app in 6 Indian cities. Any MCP-capable assistant can search, build a cart and order for a signed-in user, and the server enforces diet, allergy, budget and confirmation rules.

**Status:** the commerce API and the MCP server work and are tested. Genie (the web agent), the web app and the LLM evaluation are not built yet. See [docs/CHECKLIST.md](docs/CHECKLIST.md).

## Run it

Needs Node 24.11 or newer, and Docker for the local Postgres.

```bash
npm install
cp .env.example .env      # then set JWT_SECRET: openssl rand -base64 48
npm run setup             # starts Postgres, applies migrations, loads 120 restaurants and 3,000 dishes
npm run start:api         # http://127.0.0.1:8787, MCP at /mcp
npm run check             # typecheck, dataset validation and all tests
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
apps/api             Express: auth, REST routes, and the process that also serves /mcp
packages/mcp-server  MCP tools and schemas
packages/core        Commerce rules, guardrails, Prisma schema and migrations
packages/shared      Dataset schemas and constants
data/                The official dataset, unmodified
scripts/             Dataset validation and seeding
tests/               Run against a real Postgres and real MCP clients
```
