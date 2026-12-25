# Architecture

One Node process serves the website, the REST API and the MCP endpoint on one address. Postgres holds all state.

```mermaid
flowchart LR
  subgraph clients [Clients]
    Browser[Browser: web app]
    Outside[Claude, Cursor, MCP Inspector]
  end
  subgraph process [One Node process]
    Static[Static web files]
    API["/api: REST and SSE"]
    MCP["/mcp: Streamable HTTP"]
    Genie[Genie: agent loop and checks]
    Core[Commerce class: rules, cart, orders]
    Guard[Guardrail service]
    Sim[Order simulator]
  end
  LLM[Language model]
  DB[(Postgres)]
  Browser --> Static
  Browser --> API
  Outside -->|bearer token| MCP
  API --> Core
  API -->|chat message| Genie
  Genie -->|text and tool requests| LLM
  Genie -->|10-minute token| MCP
  MCP --> Core
  Core --> Guard
  Core --> DB
  Sim --> DB
  Sim -->|status change| API
```

| Layer | Package | Knows about |
|---|---|---|
| Presentation | `apps/web` | Only `/api` |
| HTTP and sign-in | `apps/api` | Tokens, limits, routes. No business rules |
| MCP tools | `packages/mcp-server` | Schemas and tool texts. Calls the commerce layer |
| Agent | `packages/agent` | The model and `/mcp`. Cannot reach the database |
| Commerce and guardrails | `packages/core` | All rules, and the database |
| Shared | `packages/shared` | Dataset schemas and constants |

**The main decision: REST and MCP are both thin layers over one `Commerce` class** ([service.ts](packages/core/src/service.ts)). A rule exists once, so the website, Genie and an outside assistant cannot get different answers.

## Data flow

Search is the busiest path, and shows where each rule sits.

```mermaid
sequenceDiagram
  participant C as Client
  participant T as Tool or route
  participant S as Catalog.search
  participant G as Guardrails
  participant D as Postgres
  C->>T: query, filters
  T->>T: check types and sizes (zod)
  T->>S: signed-in user + input
  S->>S: read limits written in the text ("no peanuts", "under 300")
  S->>G: profile + request limits (only ever stricter)
  S->>D: restaurants now, dishes (kept 60 s per city)
  S->>G: is each dish allowed?
  S-->>C: safe dishes, counts of what was left out and why
```

Unsafe dishes are not returned as choices. A few are named in `blocked_examples`, so that an assistant can explain a refusal.

**The dataset is not trusted.** Seeding removes injected text from descriptions, keeps the original only for audit, and adds allergens that a dish's name gives away.

### Tables

```mermaid
erDiagram
  User ||--|| Cart : has
  User ||--o{ Confirmation : "was shown"
  User ||--o{ Order : places
  User ||--o{ Conversation : has
  Restaurant ||--o{ Dish : sells
  Cart ||--o{ CartItem : holds
  Dish ||--o{ CartItem : in
  Confirmation ||--o| Order : allows
  Order ||--|{ OrderItem : "copies name and price"
  Order ||--|{ OrderEvent : history
```

`Order.confirmationId` is required and unique. Even with a bug in the code, the database refuses an order without a confirmation, or two orders from one.

## Signing in

```mermaid
sequenceDiagram
  participant B as Browser
  participant E as Evaluator or assistant
  participant A as API
  participant D as Postgres
  B->>A: POST /api/auth/signup or login
  A->>D: Argon2id hash
  A-->>B: HttpOnly cookie (7 days)
  E->>A: POST /api/eval/token {profile}
  A->>D: new user with that profile
  A-->>E: token (7 days)
  Note over B,A: The website can also make a 90-day token for an assistant
  E->>A: /mcp with Authorization: Bearer
  A->>D: load the user, compare tokenVersion
  A-->>E: 401, or continue as that user
```

- Tokens are signed JWTs (HS256) with the user id, a kind and the user's `tokenVersion`. Raising that number cancels every token at once.
- The user is read from the database on each request, so a profile change counts immediately.
- `/mcp` accepts only bearer tokens, never cookies. Another website therefore cannot make a signed-in browser call it.
- A token given to an assistant cannot change the profile. Otherwise an assistant could loosen the limits it is held to.

## The life of an MCP request

1. The rate limiter counts it. A batch counts as many calls as it holds.
2. The bearer token is checked and the user is loaded.
3. A new server object is built for this request and this user ([tools.ts](packages/mcp-server/src/tools.ts)). Nothing is kept between requests, so users cannot mix and any server can answer.
4. The SDK checks the arguments against the tool's input schema.
5. The tool calls `Commerce` with the user from the token. No tool has a user id argument.
6. The result is returned as text and as structured data that matches the output schema. A refusal is a tool error with a code and advice, such as `ALLERGEN_BLOCKED`, so an assistant can recover.

## Genie

Genie is an ordinary MCP client. It calls `/mcp` with a 10-minute token for the signed-in user, like any other assistant would.

```mermaid
flowchart TD
  M[Message] --> P{Preview waiting?}
  P -->|plain yes| O[Code calls place_order]
  P -->|no| N[Nothing ordered]
  P -->|anything else| X[Forget the preview]
  P -->|none| Q
  X --> Q{Clear enough?}
  Q -->|no| A[Code asks one question]
  Q -->|yes| L[Model picks tools and words]
  L --> T[Code adds the user's limits, then calls the tool]
  T --> L
  L --> V[Code checks the draft]
  V -->|wrong price, false claim, gave up| L
  V -->|cart changed| R[Code shows the preview and asks]
  V -->|only information| S[Reply]
```

| Decision | Made by | Why |
|---|---|---|
| Which dish, which words | Model | Needs language |
| Is this message a yes? | Code | "Yes but make it two" must not order. Same input, same answer, and it can be tested |
| Ask or act? | Code | It asks when a message names no food and no limit, or points at something that does not exist. Never twice in a row |
| The user's limits | Code | Read from the message and added to every call, even if the model forgets them |
| The preview and the order message | Code | Written from server data, so prices are always right |
| Is the draft true? | Code | Wrong prices and "I added it" without a tool call are corrected or cut |

**Why the confirmation id lives in code:** the model is never given `place_order` and never sees an id. No text it reads or invents, including text injected by a restaurant, can place an order.

There is no agent framework. The loop is about 430 lines, and the checks between the model and the user are the part that matters.

A turn makes at most 8 model calls and 16 tool calls. If the model fails, the user is told, and nothing is ordered.

## The life of a confirmation

```mermaid
stateDiagram-v2
  [*] --> Active: preview_order
  Active --> Expired: 10 minutes, or a newer preview
  Active --> Refused: cart, price or address changed
  Active --> Used: place_order
  Used --> [*]: order placed
  Used --> SecondActive: above ₹2,000 or the budget
  SecondActive --> [*]: place_order again, order placed
  SecondActive --> Expired
```

`place_order` runs in one transaction ([orders.ts](packages/core/src/orders.ts)):

1. Lock the user's cart, so that parallel calls wait for each other.
2. Find the confirmation by id **and** user. Refuse if it is unknown, used or expired.
3. Compare the cart with a fingerprint of what was previewed: dishes, quantities, prices and address.
4. Run every guardrail again on live data. The restaurant may have closed, or the user may have added an allergy.
5. Mark the confirmation as used.
6. Above ₹2,000 or the budget, return a second id. Otherwise create the order and empty the cart.

Ten parallel calls with one id create one order. A test proves it.

## Where guardrails run

| Rule | Search | Add | Preview | Order |
|---|---|---|---|---|
| Allergens and diet | left out | refused | refused | refused |
| Restaurant closed or in another city | left out or noted | refused | refused | refused |
| Budget | used as the price limit | warning | warning | asked twice |
| Above ₹2,000 | | | announced | asked twice |
| Confirmation id | | | created | required |

All of them call the same functions in [guardrails.ts](packages/core/src/safety/guardrails.ts). A request can add limits to the profile, never remove them. An allergen the dataset does not track, such as sesame, is matched against dish names and reported as unverified. It is never silently ignored.

See [SECURITY.md](docs/SECURITY.md) for attacks tried and what is still open.

## Order states

```mermaid
stateDiagram-v2
  [*] --> PLACED
  PLACED --> ACCEPTED: 20 s
  ACCEPTED --> PREPARING: 40 s
  PREPARING --> OUT_FOR_DELIVERY: 60 s
  OUT_FOR_DELIVERY --> DELIVERED: 80 s
  PLACED --> CANCELLED
  ACCEPTED --> CANCELLED
  DELIVERED --> [*]
  CANCELLED --> [*]
```

- The time of the next step is stored on the order. After a restart, the simulator continues where it stopped.
- There is one timer per order and no polling, so a serverless database can sleep.
- Each step changes the row only if it still has the old status. A cancellation and a step cannot both win.
- Changes reach open pages over `/api/events` (Server-Sent Events).

`ORDER_STAGE_SECONDS` changes the times.

## Trade-offs

| Choice | Gained | Given up |
|---|---|---|
| One Node process for site, API and MCP | One address, one deployment, no cross-site setup, fits a free host | Parts cannot be scaled separately |
| Genie uses the public MCP server, not the commerce code directly | Genie and outside assistants follow the same rules, and Genie tests the MCP server all the time | One extra network step for each tool call |
| Code, not the model, holds the confirmation id and reads the "yes" | The model cannot order by itself, whatever a prompt or a restaurant text says | Unusual ways of saying yes may need one more message |
| Code checks each draft reply and can send it back to the model | A small, cheap model is reliable enough | Some replies need an extra model call and take longer |
| A missing allergen label counts as a risk when the dish's name gives it away | Safer for people with allergies | A few dishes that may be fine are hidden |
| Stateless MCP with tokens | Works after a restart, no session store | Every request must check the token |
| Order progress is simulated by a timer in the server | The full order flow works without real restaurants | It pauses while a free host sleeps |

## Limits of this design

- Live updates and rate limits live in the memory of one process. Several servers would need Postgres `LISTEN/NOTIFY` or Redis.
- Search loads one city's dishes and filters in memory. That is quick for 3,000 dishes. A much larger catalogue should filter in SQL.
- Distances are straight lines × 1.3 at 25 km/h, without maps or traffic.
