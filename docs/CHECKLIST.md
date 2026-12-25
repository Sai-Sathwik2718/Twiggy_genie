# Implementation checklist

A phase is ticked only after its checks have run and passed.

- [x] 1. Repository and dataset: workspace, dataset schemas, validator, tests
- [x] 2. Architecture and database design
- [x] 3. Database and seeding
- [x] 4. Authentication and `POST /api/eval/token`
- [x] 5. Commerce API
- [x] 6. Guardrail service
- [x] 7. MCP server
- [x] 8. Confirmation and order lifecycle
- [x] 9. Genie agent (live-tested with a small local model, qwen3 4B, and with Gemini)
- [x] 10. Web app and streaming (browser-tested with a scripted model)
- [x] 11. Evaluation script (with a small local model, qwen3 4B, from 29 to 40 of 40 sample intents)
- [x] 12. Security testing: 10 faults found and fixed, see [SECURITY.md](SECURITY.md)
- [x] 13. Documentation and deployment files: the image was tested under the limits of a free host, and the README from a fresh clone
- [x] 13b. Public deployment: live at https://twiggy-genie-yy50.onrender.com. On 25 December 2026 every check of `npm run smoke -- <address> --chat --limits` passed there, and Genie placed a complete test order
- [x] 14. Final evaluation and publication: 40 of 40 sample intents and 18 of 20 requests Genie had not seen, on a local model, and every requirement [mapped to code and a test](ACCEPTANCE.md)
- [x] 14b. Evaluation with Gemini (`gemini-3.5-flash-lite`): 39 of 40 sample intents and 20 of 20 held-out requests

Found along the way:

- No city sells everything. Biryani exists only in Mumbai, Hyderabad and Chennai; desserts only in Bengaluru, Delhi and Pune. Intents 5, 15, 20, 29 and 34 ask for something their city does not sell.
- Intent 6 names a restaurant that does not exist.
- A small live model showed problems that scripted tests had not. Each is now handled in code and tested: it listed options instead of ordering, invented restaurants and prices, gave up after one empty search, added filters nobody asked for, and emptied the cart during a swap it could not finish.
- A test caught `confirmation_id` reaching the model's history after `preview_order`. It could not have ordered with it, but it is now removed.
- A client can write anything in `X-Forwarded-For`, so changing it avoided the login limit. The header now counts only behind a known number of proxies, and logins are also limited per account.
- One full test run failed with "Vitest failed to find the runner" before any test started. It has not happened again and the cause is unknown.
