# REST API

Everything is under `/api`, takes and returns JSON, and uses the same rules as the MCP tools. For MCP, see the [README](../README.md#connect-an-mcp-client).

**Sign in** with `Authorization: Bearer <token>`, or with the cookie that signup and login set.

**Errors** always look like this. `code` is stable, `message` is for people, and some errors carry more fields.

```json
{ "error": { "code": "ALLERGEN_BLOCKED", "message": "...", "dish_id": "D0004", "reasons": ["contains peanut"] } }
```

## Accounts

| Route | Body | Returns |
|---|---|---|
| `POST /eval/token` | a profile, all fields optional | `{ "token" }` for a new user |
| `POST /auth/signup` | `email`, `password` (8 or more characters), `name`, `profile` | 201 `{ "user" }` and a cookie |
| `POST /auth/login` | `email`, `password` | `{ "user" }` and a cookie |
| `POST /auth/logout` | | Removes the cookie |
| `POST /auth/revoke-all` | | Cancels every token of this user |
| `GET /me` | | `{ "user" }` |
| `PUT /me` | a full profile | `{ "user" }` |
| `POST /me/mcp-token` | | 201 `{ "token" }` for an assistant, valid for 90 days |

A profile: `diet` (`veg`, `jain`, `eggetarian` or `nonveg`), `allergens` (list), `city`, `area`, `address`, `budget` (rupees per order, or null). `GET /meta` lists the diets, allergens, cuisines, cities and areas.

Tokens made for an assistant cannot use `PUT /me`, `/me/mcp-token`, `/auth/revoke-all` or `/chat`.

## Food and cart

| Route | Input | Returns |
|---|---|---|
| `GET /restaurants` | query: `query`, `city`, `cuisine`, `veg_only`, `min_price`, `max_price`, `min_rating`, `max_eta_minutes`, `min_spice`, `max_spice`, `sort_by` (`best`, `rating`, `price`, `eta`), `limit` (up to 20), `diet`, `avoid_allergens` (separated by commas) | Restaurants with matching safe dishes, counts of what was left out, notes |
| `GET /restaurants/:id/menu` | query: `diet`, `avoid_allergens` | The full menu. Every dish has `safe_for_user` |
| `GET /cart` | | Items, total, ETA, warnings |
| `POST /cart/items` | `dish_id`, `quantity`, `replace_cart` | The cart |
| `PUT /cart/items/:dishId` | `quantity` (0 removes) | The cart |
| `DELETE /cart` | | The empty cart |

ETA is the slowest dish's prep time plus travel.

## Orders

| Route | Body | Returns |
|---|---|---|
| `POST /orders/preview` | | The cart, address and a `confirmation_id` for 10 minutes |
| `POST /orders` | `confirmation_id` | 201 with the order, or 409 `SECOND_CONFIRMATION_REQUIRED` with a new `confirmation_id` |
| `GET /orders` | | The last 20 orders |
| `GET /orders/:id` | | Status and history |
| `POST /orders/:id/cancel` | | The order. Possible while it is `PLACED` or `ACCEPTED` |

## Chat and live updates

| Route | Returns |
|---|---|
| `POST /chat` with `message` and optional `conversation_id` | An event stream |
| `GET /chat` | This user's conversations, and whether Genie is on |
| `GET /chat/:id` | One conversation |
| `GET /events` | An event stream of `cart` and `order` changes, from any client |

`/chat` sends `text`, `tool_start`, `tool_end`, `cart`, `cards`, `preview` and `order` events, then `done` with the `conversation_id` for the next message, or `error`.

## Health

`GET /health` returns `{ "ok": true, "genie": true, "client": "203.0.113.9" }`. `client` is your own address as the rate limits see it.

## Error codes

| Status | Codes |
|---|---|
| 400 | `INVALID_INPUT`, `INVALID_BODY`, `INVALID_URL`, `INVALID_DIET`, `UNKNOWN_CITY`, `UNKNOWN_AREA` |
| 401 | `UNAUTHENTICATED`, `BAD_CREDENTIALS` |
| 403 | `FORBIDDEN`, `INVALID_CONFIRMATION` |
| 404 | `NOT_FOUND`, `RESTAURANT_NOT_FOUND`, `DISH_NOT_FOUND`, `NOT_IN_CART`, `ORDER_NOT_FOUND`, `CONVERSATION_NOT_FOUND` |
| 409 | `RESTAURANT_CLOSED`, `OUT_OF_DELIVERY_AREA`, `DIFFERENT_RESTAURANT`, `CART_EMPTY`, `CART_CHANGED`, `CONFIRMATION_USED`, `SECOND_CONFIRMATION_REQUIRED`, `CANNOT_CANCEL`, `EMAIL_TAKEN`, `BUSY` |
| 410 | `CONFIRMATION_EXPIRED` |
| 413, 415 | `INVALID_BODY` |
| 422 | `ALLERGEN_BLOCKED`, `DIET_BLOCKED`, `TOO_MANY`, `OVER_MAX_TOTAL` |
| 429 | `RATE_LIMITED`, with a `Retry-After` header |
| 500 | `INTERNAL` |
| 503 | `GENIE_NOT_CONFIGURED` |

## Limits

| What | Limit |
|---|---|
| `/mcp` | 1,200 calls a minute per address |
| `/eval/token` | 600 a minute per address |
| `/auth/signup` | 20 in 10 minutes per address |
| `/auth/login` | 20 in 10 minutes per address, and per account |
| `/chat` | 30 a minute per user, 120 per address, and `CHAT_TURNS_PER_HOUR` for everyone |
