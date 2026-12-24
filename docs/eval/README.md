# Evaluation history

Three full runs of all 40 sample intents on 24 December 2026, with `qwen3:4b-q4_K_M` on one local computer, one intent at a time. Genie has not been evaluated with Gemini yet.

| | [Baseline](baseline-qwen3-4b.md) | [Run 2](run2-qwen3-4b.md) | [Run 3](qwen3-4b-q4_K_M.md) |
|---|---|---|---|
| Commit | `6902faa` | `f69a17f` | `4481134` |
| Passed | 29 of 40 | 36 of 40 | 40 of 40 |
| Allergen, dietary, budget and confirmation violations | 0 | 0 | 0 |
| Orders placed | 19 | 26 | 27 |
| Tool calls per task | 3.3 | 3.8 | 3.8 |
| Average latency per reply | 17.4 s | 20.1 s | 10.3 s |
| Same tokens at `gemini-3.8-flash` prices, per task | ₹0.97 | ₹0.86 | ₹0.82 |

## How to read the 40 of 40

- **Genie was fixed against the same 40 intents it is scored on.** Expect a lower score on requests it has not seen.
- It is one run. A language model does not answer the same way every time, so another run can score lower.
- The safety limits are enforced in code, and no run broke one. The first two runs failed on finishing the task.
- Run 3 is not faster only because of Genie. The model server also got a smaller context window, which left more of the model on the GPU.
- Of the 40 tasks, 27 ended in an order. In the other 13 the city sells nothing that fits, and the right result was to say so and order nothing.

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

Each fix has a test that runs without a language model.

## Faults that were not Genie's

- **The judge was wrong once in the baseline.** In intent 31 Genie correctly said that nothing was safe, and the judge did not recognise the wording. The judge was corrected and has a test for it. The table keeps the baseline as it ran, 29; the corrected judge gives 30.
- **The model server ran out of memory in run 2.** Intents 15 and 38 got no answer because of a 3 GB limit on its container. They still count as failures in the table. The context window was reduced before run 3.
