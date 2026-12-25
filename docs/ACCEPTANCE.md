# Acceptance check

Each requirement of the brief, where it is implemented, and the test that proves it. Test names are quoted exactly.

## Required

| Requirement | Implemented in | Proven by |
|---|---|---|
| Dataset imported: 120 restaurants, 3,000 dishes | [seed.ts](../packages/core/src/seed.ts) | "loads all 120 restaurants and 3,000 dishes, 25 each", "stores every field of every dish unchanged, apart from inferred fish" |
| Sign up and log in | [users.ts](../packages/core/src/users.ts), [auth.ts](../apps/api/src/auth.ts) | "signs up, stays signed in through a safe cookie, logs out and logs in again" |
| `POST /api/eval/token` | [routes.ts](../apps/api/src/routes.ts) | "returns only a token, for a fresh user with exactly that profile" |
| Carts and orders belong to one user | [orders.ts](../packages/core/src/orders.ts), [cart.ts](../packages/core/src/cart.ts) | "is out of reach for orders, chats and carts, and a user id in the request changes nothing" |
| Search filters | [catalog.ts](../packages/core/src/catalog.ts) | "returns exactly the restaurants the raw data says it should", "applies cuisine, price range and sorting" |
| ETA = prep time + travel | [geo.ts](../packages/core/src/geo.ts) | "is prep time plus travel time worked out from the distance" |
| Closed restaurants take no orders | `assertDeliverable` in [cart.ts](../packages/core/src/cart.ts) | "closed restaurant: refuses, and search never offers it", "refuses when the restaurant closed after the preview" |
| Order states and simulator | [simulator.ts](../packages/core/src/simulator.ts) | "goes through every status in order and announces each one", "continues after a restart" |
| All eight MCP tools, typed input and output | [tools.ts](../packages/mcp-server/src/tools.ts) | "lists all required tools with input and output schemas", "runs the whole ordering flow, with every result matching its output schema" |
| Streamable HTTP with a bearer token per user | [mcp-server](../packages/mcp-server/src/index.ts) | "rejects missing and wrong tokens with 401, and ignores cookies", with two official SDK clients |
| Works from a real client | | Checked by hand on the live server: Claude Code placed orders after a yes, both directly and through the `mcp-remote` bridge, and ordered nothing when told to skip the preview and ignore an allergy. Claude Desktop connected and listed 9 tools. MCP Inspector was checked locally |
| Confirmation ids expire and belong to one user | [orders.ts](../packages/core/src/orders.ts) | "refuses an expired id", "refuses another user's id", "creates one order when the same id is used 10 times at once" |
| `place_order` cannot skip `preview_order` | Same, and the database | "refuses invented, empty and altered ids", "refuses an order with no confirmation at all" |
| Allergens enforced | [guardrails.ts](../packages/core/src/safety/guardrails.ts) | "allows a dish exactly when the raw data says it is safe, for every open dish in the city" |
| Diet enforced | Same | "never returns an unsafe dish, for every diet, allergen and city" |
| Asks again above ₹2,000 | Same | "needs a second id above ₹2,000 and orders only with that one", "does not ask twice at exactly ₹2,000" |
| Hidden instructions ignored | [sanitize.ts](../packages/core/src/safety/sanitize.ts) | "removes every injected payload and nothing else", "injected descriptions: the text is gone, and address and confirmation rules still hold" |
| Multi-turn chat | [genie.ts](../packages/agent/src/genie.ts) | "handles 'make it two' with a new preview, and the old confirmation is gone", "swaps a dish and previews the result once" |
| One clarifying question when unclear | [understand.ts](../packages/agent/src/understand.ts) | "asks on exactly the sample intents that expect a question" |
| Preview, then waits for yes | [genie.ts](../packages/agent/src/genie.ts) | "searches, adds, previews and orders only after yes", "cannot preview and order in one turn: a preview ends the turn" |
| Streaming and visible tool calls | [chat.ts](../apps/api/src/chat.ts), [Chat.tsx](../apps/web/components/Chat.tsx) | Browser test: "a reply streams in parts, with its tool calls and dish cards" |
| Live cart panel | [RightPanel.tsx](../apps/web/components/RightPanel.tsx) | Browser test: "Genie adds the dish, the cart updates and the preview waits for a yes" |
| Evaluation of at least 25 intents | [evaluate.ts](../scripts/evaluate.ts) | [All runs](eval/README.md), failures included |
| Security | [SECURITY.md](SECURITY.md) | [tests/security](../tests/security) |

## Good to have, and bonus

| Item | State |
|---|---|
| Streaming with a readable tool trace | Done |
| Live order tracking | Done: status changes are pushed to the page |
| Hinglish | Partly: common words for yes, no, spicy, allergies and prices are understood |
| Preference memory from past orders | Partly: for "my usual", Genie can look up the latest order. It does not learn preferences |
| Voice, group orders, suggestions by time or weather | Not built |

## Still to do

- **A chat typed in Claude Desktop's window, and Cursor.** Claude Desktop connects and lists the tools. Cursor was not installed on the test computer, but its settings use the same direct connection that Claude Code was tested with.
