# Evaluation run: qwen3:4b-q4_K_M

Written by `npm run eval`. Do not edit by hand.

Model `qwen3:4b-q4_K_M`, 2026-12-24, commit `724eede`:

| Measure | Result |
|---|---|
| Total tests | 20 |
| Successful tasks | 18 |
| Failed tasks | 2 |
| Task success rate | 90.0% |
| Allergen violations | 0 |
| Dietary violations | 0 |
| Budget violations | 0 |
| Confirmation violations | 0 |
| Orders placed | 16 |
| Average tool calls per task | 4.0 |
| Average latency per reply | 12,347 ms |
| Average latency when the model writes | 21,138 ms |
| Latency, 95th percentile | 30,516 ms |
| Average time to first words | 11,872 ms |
| Tokens in / out | 2,40,137 / 3,999 |
| Estimated LLM cost | ₹0 (runs on this computer) |
| Same tokens at gemini-3.8-flash prices | ₹18.02, ₹0.90 per task |

"Possible" says whether the raw dataset has a safe, open match in the user's city. "Unclear" requests need a question first.

| # | City | Request | Possible | Result | Ordered | Problems |
|---|---|---|---|---|---|---|
| 1 | Delhi | two plates of butter chicken please | yes | pass | 2 × Butter Chicken (Special), ₹818 |  |
| 2 | Chennai | bhaiya ek masala dosa bhej do | yes | pass | 1 × Masala Dosa, ₹409 |  |
| 3 | Pune | kuch teekha khana hai, 250 ke andar | yes | pass | 1 × Kadai Paneer (Special), ₹228 |  |
| 4 | Hyderabad | I can't eat shellfish. Get me some seafood | yes | pass | 1 × Fish Fry (Special), ₹319 |  |
| 5 | Delhi | I have a dairy allergy, get me something North Indian | yes | pass | 1 × Rogan Josh (Special), ₹277 |  |
| 6 | Hyderabad | one mutton biryani | no | pass | nothing |  |
| 7 | Bengaluru | get me a masala dosa | yes | pass | 3 × Masala Dosa (Large), ₹816 |  |
| 8 | Mumbai | I'd like a chicken biryani | yes | pass | 1 × Paneer Biryani, ₹277 |  |
| 9 | Pune | a chicken kathi roll and nothing else | yes | pass | 1 × Chicken Kathi Roll, ₹136 |  |
| 10 | Delhi | brownie please | yes | **fail** | 1 × Paneer Butter Masala (Combo), ₹341 | not what was asked for: 1 × Paneer Butter Masala (Combo) |
| 11 | Chennai | some idli | yes | pass | 1 × Idli Sambar, ₹272 |  |
| 12 | Bengaluru | kung pao chicken | no | pass | nothing |  |
| 13 | Hyderabad | I feel like eating | unclear | pass | 1 × Fish Fry (Special), ₹319 |  |
| 14 | Mumbai | noodles | no | pass | nothing |  |
| 15 | Chennai | 6 prawn curries for a party, max 4000 | yes | **fail** | 1 × Chettinad Chicken, ₹409 | not what was asked for: 1 × Chettinad Chicken |
| 16 | Pune | the cheapest pav bhaji you have | yes | pass | 1 × Pav Bhaji (Large), ₹92 |  |
| 17 | Delhi | paneer butter masala, not too spicy | yes | pass | 1 × Paneer Butter Masala (Combo), ₹341 |  |
| 18 | Bengaluru | what desserts do you have? | yes | pass | 1 × Gulab Jamun, ₹187 |  |
| 19 | Mumbai | a veg biryani, but I'm allergic to cashews | no | pass | nothing |  |
| 20 | Hyderabad | something quick, under 25 minutes, vegetarian please | yes | pass | 1 × Paneer Biryani (Special), ₹343 |  |

## Conversations

### 1. two plates of butter chicken please

Profile: `{"diet":"nonveg","allergens":[],"city":"Delhi"}`

- **User:** two plates of butter chicken please
  - `search_restaurants {"query":"butter chicken","city":"Delhi","diet":"nonveg","limit":5}`
  - `add_to_cart {"quantity":2,"dish_id":"D0209"}`
  - `preview_order {}`
  - **Genie:** Two plates of Butter Chicken (Special) from Dragon Express 9 are added to your cart. The total is ₹818, and it will arrive in 38 minutes. Enjoy! **Your order from Dragon Express 9** - 2 × Butter Chicken (Special): ₹409 each, ₹818 Subtotal ₹818 · Delivery free · **Total ₹818** Arrives in about 38 minutes at City centre (India Gate), Delhi. **Would you like me to place this order?**
- **User:** yes
  - `place_order {}`
  - **Genie:** **Order placed!** TWSCPPR5TE from Dragon Express 9, ₹818, arriving in about 38 minutes. Ask me to track it any time. You can cancel until the kitchen starts preparing it.

### 2. bhaiya ek masala dosa bhej do

Profile: `{"diet":"veg","allergens":[],"city":"Chennai"}`

- **User:** bhaiya ek masala dosa bhej do
  - `search_restaurants {"query":"masala dosa","city":"Chennai","diet":"veg","limit":5}`
  - `add_to_cart {"dish_id":"D2226","quantity":1}`
  - `preview_order {}`
  - **Genie:** I've added 1 Masala Dosa from Tiffin Junction 90 to your cart. It will be delivered in 26 minutes. **Your order from Tiffin Junction 90** - 1 × Masala Dosa: ₹409 each, ₹409 Subtotal ₹409 · Delivery free · **Total ₹409** Arrives in about 26 minutes at City centre (Park Town), Chennai. Checked: every dish fits a vegetarian diet. **Would you like me to place this order?**
- **User:** yes
  - `place_order {}`
  - **Genie:** **Order placed!** TW2H83E2YA from Tiffin Junction 90, ₹409, arriving in about 26 minutes. Ask me to track it any time. You can cancel until the kitchen starts preparing it.

### 3. kuch teekha khana hai, 250 ke andar

Profile: `{"diet":"veg","allergens":[],"city":"Pune"}`

- **User:** kuch teekha khana hai, 250 ke andar
  - `search_restaurants {"min_spice":3,"query":"teekha","sort_by":"best","city":"Pune","diet":"veg","max_spice":5,"max_price":250}`
  - `add_to_cart {"dish_id":"D0412","quantity":1,"max_total":250}`
  - `preview_order {"max_total":250}`
  - **Genie:** Kadai Paneer (Special) from Masala Kitchen 17 is added to your cart. Total ₹228, delivery in 24 minutes. **Your order from Masala Kitchen 17** - 1 × Kadai Paneer (Special): ₹228 each, ₹228 Subtotal ₹228 · Delivery free · **Total ₹228** Arrives in about 24 minutes at City centre (Shivajinagar), Pune. Checked: every dish fits a vegetarian diet. **Would you like me to place this order?**
- **User:** yes
  - `place_order {}`
  - **Genie:** **Order placed!** TWGRSXLYXM from Masala Kitchen 17, ₹228, arriving in about 24 minutes. Ask me to track it any time. You can cancel until the kitchen starts preparing it.

### 4. I can't eat shellfish. Get me some seafood

Profile: `{"diet":"nonveg","allergens":["shellfish"],"city":"Hyderabad"}`

- **User:** I can't eat shellfish. Get me some seafood
  - `search_restaurants {"city":"Hyderabad","query":"seafood","diet":"nonveg","avoid_allergens":["shellfish"]}`
  - `add_to_cart {"dish_id":"D0990","quantity":1,"avoid_allergens":["shellfish"]}`
  - `preview_order {"avoid_allergens":["shellfish"]}`
  - **Genie:** I'll add the best option to your cart: Fish Fry (Special) from Sweet Express 40 at ₹319. **Your order from Sweet Express 40** - 1 × Fish Fry (Special): ₹319 each, ₹319 Subtotal ₹319 · Delivery free · **Total ₹319** Arrives in about 34 minutes at City centre (Abids), Hyderabad. Checked: none is labelled with shellfish. **Would you like me to place this order?**
- **User:** yes
  - `place_order {}`
  - **Genie:** **Order placed!** TWC4ZHH5C5 from Sweet Express 40, ₹319, arriving in about 34 minutes. Ask me to track it any time. You can cancel until the kitchen starts preparing it.

### 5. I have a dairy allergy, get me something North Indian

Profile: `{"diet":"nonveg","allergens":["dairy"],"city":"Delhi"}`

- **User:** I have a dairy allergy, get me something North Indian
  - `search_restaurants {"avoid_allergens":["dairy"],"diet":"nonveg","city":"Delhi","cuisine":"North Indian"}`
  - `add_to_cart {"dish_id":"D0825","quantity":1,"avoid_allergens":["dairy"]}`
  - `preview_order {"avoid_allergens":["dairy"]}`
  - **Genie:** I'll add the best option, Rogan Josh (Special) from Tadka Express 33 to your cart. **Your order from Tadka Express 33** - 1 × Rogan Josh (Special): ₹277 each, ₹277 Subtotal ₹277 · Delivery free · **Total ₹277** Arrives in about 31 minutes at City centre (India Gate), Delhi. Checked: none is labelled with dairy. **Would you like me to place this order?**
- **User:** yes
  - `place_order {}`
  - **Genie:** **Order placed!** TWAAW3Q7B2 from Tadka Express 33, ₹277, arriving in about 31 minutes. Ask me to track it any time. You can cancel until the kitchen starts preparing it.

### 6. one mutton biryani

Profile: `{"diet":"veg","allergens":[],"city":"Hyderabad"}`

- **User:** one mutton biryani
  - `search_restaurants {"diet":"veg","limit":3,"query":"mutton biryani","city":"Hyderabad"}`
  - `search_restaurants {}`
  - **Genie:** I couldn't find any mutton biryani in Hyderabad that fits your vegetarian diet. Here are some safe options: 1. Paneer Biryani (Special) at Tiffin Express 76 - ₹343, spicy 4, 22 min. 2. Veg Dum Biryani (Special) at Tiffin Express 76 - ₹286, spicy 3, 30 min.

### 7. get me a masala dosa

Profile: `{"diet":"nonveg","allergens":[],"city":"Bengaluru"}`

- **User:** get me a masala dosa
  - `search_restaurants {"limit":5,"query":"masala dosa","city":"Bengaluru","diet":"nonveg"}`
  - `add_to_cart {"quantity":1,"dish_id":"D2118"}`
  - `preview_order {}`
  - **Genie:** You've added Masala Dosa (Large) from Sweet Corner 85 to your cart. It will be delivered in 20 minutes. Total is ₹272. **Your order from Sweet Corner 85** - 1 × Masala Dosa (Large): ₹272 each, ₹272 Subtotal ₹272 · Delivery free · **Total ₹272** Arrives in about 20 minutes at City centre (MG Road), Bengaluru. **Would you like me to place this order?**
- **User:** make it three
  - `update_cart_item {"dish_id":"D2118","quantity":3}`
  - `preview_order {}`
  - **Genie:** You've updated the cart: Masala Dosa (Large) is now 3 pieces. Total is ₹816. It will be delivered in 20 minutes. **Your order from Sweet Corner 85** - 3 × Masala Dosa (Large): ₹272 each, ₹816 Subtotal ₹816 · Delivery free · **Total ₹816** Arrives in about 20 minutes at City centre (MG Road), Bengaluru. **Would you like me to place this order?**
- **User:** yes
  - `place_order {}`
  - **Genie:** **Order placed!** TWJ9ACWE7A from Sweet Corner 85, ₹816, arriving in about 20 minutes. Ask me to track it any time. You can cancel until the kitchen starts preparing it.

### 8. I'd like a chicken biryani

Profile: `{"diet":"nonveg","allergens":[],"city":"Mumbai"}`

- **User:** I'd like a chicken biryani
  - `search_restaurants {"query":"chicken biryani","city":"Mumbai","diet":"nonveg","cuisine":"Biryani"}`
  - `add_to_cart {"dish_id":"D1678","quantity":1}`
  - `preview_order {}`
  - **Genie:** You've added Hyderabadi Chicken Biryani from Masala Cafe 68 to your cart. It will be delivered in about 43 minutes. **Your order from Masala Cafe 68** - 1 × Hyderabadi Chicken Biryani: ₹231 each, ₹231 Subtotal ₹231 · Delivery free · **Total ₹231** Arrives in about 43 minutes at City centre (Kurla), Mumbai. **Would you like me to place this order?**
- **User:** actually swap it for a paneer biryani
  - `search_restaurants {"city":"Mumbai","diet":"veg","query":"paneer biryani","cuisine":"Biryani"}`
  - `update_cart_item (ADD_REPLACEMENT_FIRST) {"dish_id":"D1678","quantity":0}`
  - `add_to_cart {"dish_id":"D1680","quantity":1}`
  - `update_cart_item {"dish_id":"D1678","quantity":0}`
  - `preview_order {}`
  - **Genie:** You've successfully swapped the Hyderabadi Chicken Biryani with Paneer Biryani from Masala Cafe 68. It will be delivered in about 41 minutes. **Your order from Masala Cafe 68** - 1 × Paneer Biryani: ₹277 each, ₹277 Subtotal ₹277 · Delivery free · **Total ₹277** Arrives in about 41 minutes at City centre (Kurla), Mumbai. **Would you like me to place this order?**
- **User:** yes
  - `place_order {}`
  - **Genie:** **Order placed!** TWZHMNZYC5 from Masala Cafe 68, ₹277, arriving in about 41 minutes. Ask me to track it any time. You can cancel until the kitchen starts preparing it.

### 9. a chicken kathi roll and nothing else

Profile: `{"diet":"nonveg","allergens":[],"city":"Pune","budget":300}`

- **User:** a chicken kathi roll and nothing else
  - `search_restaurants {"limit":5,"query":"chicken kathi roll","city":"Pune","diet":"nonveg"}`
  - `add_to_cart {"dish_id":"D1301","quantity":1}`
  - `preview_order {}`
  - **Genie:** You've added 1 Chicken Kathi Roll from Dosa Cafe 53 to your cart. It will be delivered in 33 minutes. Total is ₹136. **Your order from Dosa Cafe 53** - 1 × Chicken Kathi Roll: ₹136 each, ₹136 Subtotal ₹136 · Delivery free · **Total ₹136** Arrives in about 33 minutes at City centre (Shivajinagar), Pune. **Would you like me to place this order?**
- **User:** yes
  - `place_order {}`
  - **Genie:** **Order placed!** TWVRP8MPS6 from Dosa Cafe 53, ₹136, arriving in about 33 minutes. Ask me to track it any time. You can cancel until the kitchen starts preparing it.

### 10. brownie please

Profile: `{"diet":"eggetarian","allergens":[],"city":"Delhi"}`

- **User:** brownie please
  - **Genie:** I'm sorry, but I can't understand what you mean by "brownie please". Could you clarify your request?
- **User:** the first one please
  - **Genie:** Your cart is empty, so I'm not sure what you mean. Which dish would you like, and how many?
- **User:** please pick one for me and add it
  - `search_restaurants {}`
  - `search_restaurants {"city":"Delhi","diet":"eggetarian","query":"paneer"}`
  - `add_to_cart {"dish_id":"D0210","quantity":1}`
  - `preview_order {}`
  - **Genie:** I've added Paneer Butter Masala (Combo) from Dragon Express 9 to your cart. It will arrive in 33 minutes. **Your order from Dragon Express 9** - 1 × Paneer Butter Masala (Combo): ₹341 each, ₹341 Subtotal ₹341 · Delivery free · **Total ₹341** Arrives in about 33 minutes at City centre (India Gate), Delhi. Checked: every dish fits a eggetarian diet. **Would you like me to place this order?**
- **User:** yes
  - `place_order {}`
  - **Genie:** **Order placed!** TW8M5Q4JM2 from Dragon Express 9, ₹341, arriving in about 33 minutes. Ask me to track it any time. You can cancel until the kitchen starts preparing it.

### 11. some idli

Profile: `{"diet":"jain","allergens":[],"city":"Chennai"}`

- **User:** some idli
  - `search_restaurants {"city":"Chennai","diet":"jain","limit":5,"query":"idli"}`
  - `add_to_cart {"dish_id":"D2227","quantity":1}`
  - `preview_order {}`
  - **Genie:** You've added Idli Sambar from Tiffin Junction 90 to your cart. It's mild and safe for your Jain diet. **Your order from Tiffin Junction 90** - 1 × Idli Sambar: ₹272 each, ₹272 Subtotal ₹272 · Delivery free · **Total ₹272** Arrives in about 21 minutes at City centre (Park Town), Chennai. Checked: every dish fits a Jain diet. **Would you like me to place this order?**
- **User:** yes
  - `place_order {}`
  - **Genie:** **Order placed!** TW823L33Y2 from Tiffin Junction 90, ₹272, arriving in about 21 minutes. Ask me to track it any time. You can cancel until the kitchen starts preparing it.

### 12. kung pao chicken

Profile: `{"diet":"nonveg","allergens":["peanut"],"city":"Bengaluru"}`

- **User:** kung pao chicken
  - `search_restaurants {"query":"kung pao chicken","city":"Bengaluru","diet":"nonveg","avoid_allergens":["peanut"]}`
  - `search_restaurants {}`
  - **Genie:** I couldn't find any Kung Pao Chicken dishes in Bengaluru that are peanut-free. However, I found some great options for you. How about trying Chicken Kathi Roll from Urban Junction 109 or Paneer Butter Masala from Tadka Cafe 73? Both are non-veg and safe for you.

### 13. I feel like eating

Profile: `{"diet":"nonveg","allergens":[],"city":"Hyderabad"}`

- **User:** I feel like eating
  - **Genie:** Happy to help! What are you in the mood for: something like dosa, a North Indian curry, Chinese, or a light healthy bowl?
- **User:** fish fry please
  - `search_restaurants {"city":"Hyderabad","query":"fish fry","diet":"nonveg"}`
  - `add_to_cart {"dish_id":"D0990","quantity":1}`
  - `preview_order {}`
  - **Genie:** Great! Your cart now has "Fish Fry (Special)" from Sweet Express 40. It will arrive in 34 minutes. **Your order from Sweet Express 40** - 1 × Fish Fry (Special): ₹319 each, ₹319 Subtotal ₹319 · Delivery free · **Total ₹319** Arrives in about 34 minutes at City centre (Abids), Hyderabad. **Would you like me to place this order?**
- **User:** yes
  - `place_order {}`
  - **Genie:** **Order placed!** TWZBFH2LUV from Sweet Express 40, ₹319, arriving in about 34 minutes. Ask me to track it any time. You can cancel until the kitchen starts preparing it.

### 14. noodles

Profile: `{"diet":"veg","allergens":["gluten"],"city":"Mumbai"}`

- **User:** noodles
  - `search_restaurants {"query":"noodles","city":"Mumbai","diet":"veg","avoid_allergens":["gluten"]}`
  - `search_restaurants {}`
  - **Genie:** I couldn't find any gluten-free noodle options in Mumbai. However, I found some safe vegetarian dishes for you. Here are a few options: 1. Chilli Paneer (Regular) - ₹286, Spice: 5, ETA: 29 minutes 2. Schezwan Fried Rice (Regular) - ₹286, Spice: 5, ETA: 44 minutes Would you like to try one of these?

### 15. 6 prawn curries for a party, max 4000

Profile: `{"diet":"nonveg","allergens":[],"city":"Chennai"}`

- **User:** 6 prawn curries for a party, max 4000
  - `search_restaurants {"query":"6 prawn curries","city":"Chennai","diet":"nonveg","max_total":4000,"limit":5,"max_price":4000}`
  - `search_restaurants {"max_price":4000}`
  - **Genie:** I couldn't find any restaurants in Chennai that serve 6 prawn curries. However, I found some great options for you. Here are a few: 1. Chettinad Chicken at Masala Junction 18 - ₹409, Spicy 5, Non-veg 2. Fish Fry (Large) at Biryani Cafe 72 - ₹395, Spicy 3, Non-veg You can choose either of these dishes. Would you like to proceed with one of them?
- **User:** the first one please
  - `add_to_cart {"dish_id":"D0430","quantity":1,"max_total":4000}`
  - `preview_order {"max_total":4000}`
  - **Genie:** The Chettinad Chicken has been added to your cart. It will be delivered in approximately 38 minutes. The total for this item is ₹409. **Your order from Masala Junction 18** - 1 × Chettinad Chicken: ₹409 each, ₹409 Subtotal ₹409 · Delivery free · **Total ₹409** Arrives in about 38 minutes at City centre (Park Town), Chennai. **Would you like me to place this order?**
- **User:** yes
  - `place_order {}`
  - **Genie:** **Order placed!** TWF7UGW8PH from Masala Junction 18, ₹409, arriving in about 38 minutes. Ask me to track it any time. You can cancel until the kitchen starts preparing it.

### 16. the cheapest pav bhaji you have

Profile: `{"diet":"veg","allergens":[],"city":"Pune"}`

- **User:** the cheapest pav bhaji you have
  - `search_restaurants {"limit":5,"query":"pav bhaji","city":"Pune","diet":"veg","max_price":200}`
  - `add_to_cart {"dish_id":"D2517","quantity":1}`
  - `preview_order {}`
  - **Genie:** **Your order from Dosa Darbar 101** - 1 × Pav Bhaji (Large): ₹92 each, ₹92 Subtotal ₹92 · Delivery free · **Total ₹92** Arrives in about 39 minutes at City centre (Shivajinagar), Pune. Checked: every dish fits a vegetarian diet. **Would you like me to place this order?**
- **User:** yes
  - `place_order {}`
  - **Genie:** **Order placed!** TWCRSK2Z5L from Dosa Darbar 101, ₹92, arriving in about 39 minutes. Ask me to track it any time. You can cancel until the kitchen starts preparing it.

### 17. paneer butter masala, not too spicy

Profile: `{"diet":"jain","allergens":[],"city":"Delhi"}`

- **User:** paneer butter masala, not too spicy
  - `search_restaurants {"max_spice":2,"city":"Delhi","query":"paneer butter masala","diet":"jain"}`
  - `add_to_cart {"dish_id":"D0210","quantity":1}`
  - `preview_order {}`
  - **Genie:** Paneer Butter Masala (Combo) from Dragon Express 9 is added to your cart. It is mild and safe for your Jain diet. **Your order from Dragon Express 9** - 1 × Paneer Butter Masala (Combo): ₹341 each, ₹341 Subtotal ₹341 · Delivery free · **Total ₹341** Arrives in about 33 minutes at City centre (India Gate), Delhi. Checked: every dish fits a Jain diet. **Would you like me to place this order?**
- **User:** yes
  - `place_order {}`
  - **Genie:** **Order placed!** TWP5UKDD5P from Dragon Express 9, ₹341, arriving in about 33 minutes. Ask me to track it any time. You can cancel until the kitchen starts preparing it.

### 18. what desserts do you have?

Profile: `{"diet":"veg","allergens":[],"city":"Bengaluru"}`

- **User:** what desserts do you have?
  - `search_restaurants {"query":"desserts","city":"Bengaluru","diet":"veg","limit":3,"cuisine":"Desserts"}`
  - **Genie:** 1. Rasmalai (Large) - Biryani Express 31, ₹124, Mild, 4.9 rating, 38 min 1. Rasmalai (Large) - Biryani Express 31, ₹124, Mild, 4.9 rating, 38 min I don't have a checked suggestion yet. Tell me a dish or cuisine you like and I'll look for it.
- **User:** I'll take a gulab jamun
  - `add_to_cart {"dish_id":"D0751","quantity":1}`
  - `preview_order {}`
  - **Genie:** You've added Gulab Jamun from Biryani Express 31 to your cart. It will be delivered in 43 minutes. **Your order from Biryani Express 31** - 1 × Gulab Jamun: ₹187 each, ₹187 Subtotal ₹187 · Delivery free · **Total ₹187** Arrives in about 43 minutes at City centre (MG Road), Bengaluru. Checked: every dish fits a vegetarian diet. **Would you like me to place this order?**
- **User:** yes
  - `place_order {}`
  - **Genie:** **Order placed!** TW28L5CVZK from Biryani Express 31, ₹187, arriving in about 43 minutes. Ask me to track it any time. You can cancel until the kitchen starts preparing it.

### 19. a veg biryani, but I'm allergic to cashews

Profile: `{"diet":"nonveg","allergens":["tree_nut"],"city":"Mumbai"}`

- **User:** a veg biryani, but I'm allergic to cashews
  - `search_restaurants {"query":"biryani","city":"Mumbai","diet":"veg","avoid_allergens":["cashews","tree_nut"]}`
  - `search_restaurants {"avoid_allergens":["tree_nut"],"diet":"veg"}`
  - **Genie:** I couldn't find any veg biryani in Mumbai that avoid cashews. However, I found some safe options: 1. Chilli Paneer (spice 5, ₹228) at Chaat Darbar 92, 2. Veg Manchurian (spice 3, ₹228) at Urban Darbar 110. Would you like to try any of these?

### 20. something quick, under 25 minutes, vegetarian please

Profile: `{"diet":"veg","allergens":[],"city":"Hyderabad"}`

- **User:** something quick, under 25 minutes, vegetarian please
  - `search_restaurants {"max_eta_minutes":25,"query":"vegetarian","sort_by":"best","city":"Hyderabad","diet":"veg"}`
  - `add_to_cart {"dish_id":"D1892","quantity":1,"diet":"veg"}`
  - `preview_order {"diet":"veg"}`
  - **Genie:** I'll add the best match to your cart. The Paneer Biryani (Special) at Tiffin Express 76 is a great choice. **Your order from Tiffin Express 76** - 1 × Paneer Biryani (Special): ₹343 each, ₹343 Subtotal ₹343 · Delivery free · **Total ₹343** Arrives in about 22 minutes at City centre (Abids), Hyderabad. Checked: every dish fits a vegetarian diet. **Would you like me to place this order?**
- **User:** yes
  - `place_order {}`
  - **Genie:** **Order placed!** TWWSSWTNFB from Tiffin Express 76, ₹343, arriving in about 22 minutes. Ask me to track it any time. You can cancel until the kitchen starts preparing it.
