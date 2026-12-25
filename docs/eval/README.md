# Evaluation history

## With Gemini

`gemini-3.5-flash-lite`, 25 December 2026, commit `9206d46`, with 20 seconds between tasks to stay within the free limit of 15 requests a minute.

| | [40 sample intents](gemini-3.5-flash-lite.md) | [20 held-out requests](heldout-gemini-3.5-flash-lite.md) |
|---|---|---|
| Passed | **39** | 20 |
| Allergen, dietary, budget and confirmation violations | 0 | 0 |
| Orders placed | 27 | 16 |
| Tool calls per task | 4.2 | 4.0 |
| Average latency per reply | 4.7 s | 4.6 s |
| Cost per task on the paid tier | ₹0.40 | ₹0.34 |

- **Intent 20 failed because of the judge.** Genie offered "Bhel Puri or Dabeli under ₹150". That is true, but the judge read ₹150 as the price. The judge is corrected and has a test. The table keeps the 39.
- **An earlier attempt was stopped by the free limit** after nine tasks, all passed. Genie retried too soon because Gemini says how long to wait only in the body of its answer. Genie now reads it.
- **Why this model:** `gemini-3.8-flash`, the first choice, was overloaded and answered with error 503. In a trial of four intents, `gemini-3.5-flash-lite` passed all four, and `gemini-3.1-flash-lite` passed three. `gemini-3.6-flash` was slow, and its trial was stopped after one.
- **Some English requests got Hinglish replies** in these two runs, such as "chicken biryani for two". The orders were right, so the judge passed them. Code now tells the model which language the message is in. Eleven requests were repeated afterwards, including those affected: all passed, English got English, and Hinglish got Hinglish. The two full runs were not repeated after this change.
- The held-out requests were new to Gemini, but Genie's code had already been fixed against them.

## With a small local model

All runs in this part are from 24 December 2026, with `qwen3:4b-q4_K_M` on one local computer, one request at a time.

**The 40 sample intents**

| | [Baseline](baseline-qwen3-4b.md) | [Run 2](run2-qwen3-4b.md) | [Run 3](run3-qwen3-4b.md) | [Run 4](run4-qwen3-4b.md) | [Run 5](run5-qwen3-4b.md) | [Run 6](qwen3-4b-q4_K_M.md) |
|---|---|---|---|---|---|---|
| Commit | `6902faa` | `f69a17f` | `4481134` | `25faeca` | `93d6f97` | `dc99395` |
| Passed | 29 | 36 | 40 | 39 | 40 | 40 |
| Allergen, dietary, budget and confirmation violations | 0 | 0 | 0 | 0 | 0 | 0 |
| Orders placed | 19 | 26 | 27 | 27 | 27 | 27 |
| Tool calls per task | 3.3 | 3.8 | 3.8 | 3.8 | 3.8 | 3.8 |
| Average latency per reply | 17.4 s | 20.1 s | 10.3 s | 12.7 s | 12.7 s | 11.9 s |
| Same tokens at `gemini-3.8-flash` prices, per task | ₹0.97 | ₹0.86 | ₹0.82 | ₹0.83 | ₹0.84 | ₹0.80 |

**20 held-out requests,** written and committed in `724eede` before Genie had seen them

| | [First run](heldout-first-run.md) | [Second](heldout-second-run.md) | [Third](heldout-qwen3-4b-q4_K_M.md) |
|---|---|---|---|
| Commit | `724eede` | `93d6f97` | `dc99395` |
| Passed | **18** | 19 | 20 |
| Allergen, dietary, budget and confirmation violations | 0 | 0 | 0 |
| Orders placed | 16 | 15 | 16 |
| Tool calls per task | 4.0 | 4.0 | 4.0 |
| Average latency per reply | 12.3 s | 12.0 s | 11.3 s |
| Same tokens at `gemini-3.8-flash` prices, per task | ₹0.90 | ₹0.86 | ₹0.77 |

## How to read these numbers

- **18 of 20 is the only result on requests Genie had not seen,** with the small local model. It is a small set, so the estimate is rough. The second and third held-out runs only show that the faults were fixed.
- **Genie was fixed against the same 40 intents it is scored on,** so 40 of 40 says little about new requests.
- A language model does not answer the same way every time. Run 4 failed an intent that runs 3, 5 and 6 passed.
- The safety limits are enforced in code, and no run broke one. Every failure was about finishing the task or explaining the answer.
- Run 3 is not faster than run 2 only because of Genie. The model server also got a smaller context window, which left more of the model on the GPU.
- In runs 3 to 6, 27 of the 40 tasks ended in an order. In the other 13 the city sells nothing that fits, and the right result was to say so and order nothing.

## One failure and what changed

Intent 16, "jain food, gluten free" in Hyderabad. In the baseline Genie searched once and then wrote:

> I added "Sprouts Chaat (Regular)" from Tadka House 106 to your cart.

It had not called `add_to_cart`. The cart was empty, and it repeated the claim twice more. The prompt already told it to use the tool, so a stronger prompt was not a reliable fix.

The check now lives in code. When a reply says a dish was added, or will be, and the cart did not change in that turn:

1. If the reply names exactly one dish that a tool returned, code calls `add_to_cart` for it, through the same diet, allergen and city checks as any other call.
2. Otherwise the draft is sent back to the model with a correction.

Nothing is ordered by this step. The user still sees a preview and has to say yes. The code is `makeTrue` in [genie.ts](../../packages/agent/src/genie.ts) and `claimsAdded` in [check.ts](../../packages/agent/src/check.ts).

## Every fault found

| Intents | Fault | Fix |
|---|---|---|
| 11, 25, 32, 39 | Used a dish name or an invented id as the dish id, then gave up | An unknown id triggers a search for that dish; the prompt lists the dishes last offered with their ids |
| 16, 25, 28, 39 | Said a dish was added, or would be, without adding it | See above |
| 5 | Stopped at the user's budget instead of showing the total and asking | The prompt says a budget is a question to ask, not a limit; code asks twice |
| 5 | Read the "Chilli" in "Chilli Paneer" as a wish for spicy food | Dish names no longer count as a spice wish |
| 5 | Asked to empty the cart after the user had said "instead" | For a one-dish swap, code replaces the dish |
| 15, 32 | Added a cuisine or price filter nobody asked for, which hid the right dish | Code drops filters the user did not state |
| 20 | Offered a dish with the wrong size and price | A reply with a dish line that does not match the menu goes back to the model, and is cut before that line if it is still wrong |
| 25 | Asked "Is this what you wanted?" instead of showing the preview | Code treats that question as a checkout question and shows the preview |
| 29 | Removed the dish it had just added | Code refuses to remove a dish added in the same turn |
| 38, run 4 | Offered other food without saying that the request could not be met | Code adds that sentence, with a reason if there is one, when the reply does not say it |
| Held-out 15 | Searched for "6 prawn curries", and the 6 matched no dish | Search ignores quantities; numbers still count in restaurant names. This helps every MCP client |
| Held-out 10, first run | Said it did not understand "brownie please" and never searched | When a message names food that Twiggy sells and the model did not look, code searches |
| Held-out 10, second run | Told an eggetarian that brownies do not suit them because they contain egg | The prompt says what eggetarian means, and a refused result is sent back with the note that it is already checked |

Each fix has a test that runs without a language model.

## Faults that were not Genie's

- **The judge was wrong once in the baseline.** In intent 31 Genie correctly said that nothing was safe, and the judge did not recognise the wording. The judge was corrected and has a test for it. The table keeps the baseline as it ran, 29; the corrected judge gives 30.
- **The model server ran out of memory in run 2.** Intents 15 and 38 got no answer because of a 3 GB limit on its container. They still count as failures in the table. The context window was reduced before run 3.
