# Security

What protects Twiggy, what the security testing found, and what is still open.

## What protects an order

| Rule | Where it is enforced |
|---|---|
| No order without a confirmation id made by a preview of exactly this cart, price and address | `placeOrder` in [orders.ts](../packages/core/src/orders.ts), the only code that creates an order |
| An id works once, for one user, for 10 minutes, and only while it is the newest | Same place, inside a database transaction |
| Diet, allergens and open or closed are checked when adding, previewing and ordering | [guardrails.ts](../packages/core/src/safety/guardrails.ts). No tool argument can loosen a check |
| Two separate confirmations above ₹2,000 or the user's budget | `stepUpReasons` in the same file |
| Genie's model cannot order | It has no `place_order` tool and never sees a confirmation id |
| Text in restaurant descriptions cannot give orders | It is filtered, but the real protection is that no tool accepts an address, an "approved" flag or an open or closed claim |

Nobody can name another user: no route or tool takes a user id, and every query is limited to the owner of the token.

## Faults found in Phase 12

All were found by attacking a running server or reading the code. All are fixed, and all but the dependency fault have a test in [tests/security](../tests/security).

| Fault | Effect | Fix |
|---|---|---|
| The pattern that reads allergy lists took twice as long for every item in "egg, egg, egg, ..." | One chat message could freeze the server for everybody | Each space can now be matched in only one way. The slowest of 36 repetitive inputs takes 37 ms |
| An allergy profile sent as one string, `["peanut, dairy"]`, matched neither allergen | Unsafe dishes were allowed, with only a warning that the allergen was unknown | Lists, phrases, full-width letters and invisible characters are understood |
| Search text such as "no peanuts or dairy" lost the second allergen, and "I am allergic to soy" was not read | An assistant that did not also pass `avoid_allergens` could be shown unsafe dishes | Search and Genie now share one reader, [stated.ts](../packages/core/src/safety/stated.ts) |
| A revoked token kept receiving cart and order updates on a stream that was already open | Data after signing out everywhere | The token is checked before every event |
| Clients could fake their address in `X-Forwarded-For` | Limits per address could be avoided | The header is ignored unless `TRUST_PROXY` says how many proxies there are |
| One MCP batch counted as one call | 100 times the intended rate | A batch counts as many calls as it holds |
| Chat was limited only per address | A public site could run up the model's bill | Limits per user (30 a minute) and for everyone (`CHAT_TURNS_PER_HOUR`) |
| The limiter's table could grow without end | Memory and speed under a flood | It holds 50,000 entries at most |
| Null bytes, broken URLs, unknown encodings, and names like `constructor` as a city or allergen | Error 500. Nothing leaked | Clear 4xx errors |
| `effect` 3.20.0 and `mysql2` 3.24.4 have known vulnerabilities, both rated high | Low here: only Prisma's command-line tool uses them, not the server | Overridden with fixed versions. No Prisma release has done so yet |

Also added: a Content Security Policy, HTTPS-only headers, `no-store` on answers, and session cookies that are ignored on requests caused by other sites.

## What was tested and held

- Forged, unsigned, altered and foreign tokens, and tokens for users who do not exist
- Reading, cancelling or confirming with another user's orders, chats and confirmation ids
- The same confirmation used 10 times at once: one order
- SQL in every kind of input
- HTML and scripts in messages and replies, in a real browser
- Every private route without a token
- The whole git history: no keys or secrets
- Every hash in the lock file against the official npm registry

## Still open

- **An outside assistant could confirm by itself.** Claude Desktop or Cursor receives the confirmation id and is told to wait for the user. The server cannot see whether the user really said yes. Genie does not have this problem, because code reads the yes.
- **Logging out does not cancel the token,** it only removes the cookie. "Sign out everywhere" cancels all tokens.
- **Twenty wrong passwords lock an account's login for 10 minutes.** Someone could do that to another person on purpose.
- **Signing up shows whether an email already has an account.**
- **`POST /api/eval/token` is public,** because the evaluators need it. Its users hold no real data, but each one takes a database row.
- **Limits are kept in memory,** so each server counts separately and a restart resets them.
- **Inline scripts are allowed** by the Content Security Policy, because Next.js needs them on static pages.
- **Unlabelled allergens cannot be checked.** For example, the dataset has no data on sesame. The user is told.
- No outside security review has been done.

## Run the checks

```bash
npx vitest run tests/security   # needs npm run db:up
npm run audit:deps              # known vulnerabilities in dependencies, works with any npm mirror
```
