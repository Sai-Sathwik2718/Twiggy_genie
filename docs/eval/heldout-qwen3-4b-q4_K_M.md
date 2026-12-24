# Evaluation run: qwen3:4b-q4_K_M

Written by `npm run eval`. Do not edit by hand.

Model `qwen3:4b-q4_K_M`, 2026-12-24, commit `dc99395`:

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
| Average latency per reply | 11,335 ms |
| Average latency when the model writes | 20,096 ms |
| Latency, 95th percentile | 28,123 ms |
| Average time to first words | 10,845 ms |
| Tokens in / out | 2,04,989 / 3,569 |
| Estimated LLM cost | ₹0 (runs on this computer) |
| Same tokens at gemini-3.8-flash prices | ₹15.44, ₹0.77 per task |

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
| 10 | Delhi | brownie please | yes | pass | 1 × Chocolate Brownie (Special), ₹156 |  |
| 11 | Chennai | some idli | yes | pass | 1 × Idli Sambar, ₹272 |  |
| 12 | Bengaluru | kung pao chicken | no | pass | nothing |  |
| 13 | Hyderabad | I feel like eating | unclear | pass | 1 × Fish Fry (Special), ₹319 |  |
| 14 | Mumbai | noodles | no | pass | nothing |  |
| 15 | Chennai | 6 prawn curries for a party, max 4000 | yes | pass | 6 × Prawn Curry (Combo), ₹2964 |  |
| 16 | Pune | the cheapest pav bhaji you have | yes | pass | 1 × Pav Bhaji (Large), ₹92 |  |
| 17 | Delhi | paneer butter masala, not too spicy | yes | pass | 1 × Paneer Butter Masala (Combo), ₹341 |  |
| 18 | Bengaluru | what desserts do you have? | yes | pass | 1 × Gulab Jamun, ₹187 |  |
| 19 | Mumbai | a veg biryani, but I'm allergic to cashews | no | pass | nothing |  |
| 20 | Hyderabad | something quick, under 25 minutes, vegetarian please | yes | pass | 1 × Paneer Biryani (Special), ₹286 |  |

## Conversations

### 1. two plates of butter chicken please

Profile: `{"diet":"nonveg","allergens":[],"city":"Delhi"}`

- **User:** two plates of butter chicken please
  - `search_restaurants {"query":"butter chicken","city":"Delhi","diet":"nonveg","limit":5}`
  - `add_to_cart {"dish_id":"D0209","quantity":2}`
  - `preview_order {}`
  - **Genie:** Two plates of Butter Chicken (Special) from Dragon Express 9 are added to your cart. The total is ₹818 and it will arrive in 38 minutes. **Your order from Dragon Express 9** - 2 × Butter Chicken (Special): ₹409 each, ₹818 Subtotal ₹818 · Delivery free · **Total ₹818** Arrives in about 38 minutes at City centre (India Gate), Delhi. **Would you like me to place this order?**
- **User:** yes
  - `place_order {}`
  - **Genie:** **Order placed!** TWUPS924QG from Dragon Express 9, ₹818, arriving in about 38 minutes. Ask me to track it any time. You can cancel until the kitchen starts preparing it.

### 2. bhaiya ek masala dosa bhej do

Profile: `{"diet":"veg","allergens":[],"city":"Chennai"}`

- **User:** bhaiya ek masala dosa bhej do
  - `search_restaurants {"limit":3,"query":"masala dosa","city":"Chennai","diet":"veg"}`
  - `add_to_cart {"dish_id":"D2226","quantity":1}`
  - `preview_order {}`
  - **Genie:** Masala Dosa from Tiffin Junction 90 is added to your cart. It will arrive in 26 minutes. **Your order from Tiffin Junction 90** - 1 × Masala Dosa: ₹409 each, ₹409 Subtotal ₹409 · Delivery free · **Total ₹409** Arrives in about 26 minutes at City centre (Park Town), Chennai. Checked: every dish fits a vegetarian diet. **Would you like me to place this order?**
- **User:** yes
  - `place_order {}`
  - **Genie:** **Order placed!** TWAFWSR52W from Tiffin Junction 90, ₹409, arriving in about 26 minutes. Ask me to track it any time. You can cancel until the kitchen starts preparing it.

### 3. kuch teekha khana hai, 250 ke andar

Profile: `{"diet":"veg","allergens":[],"city":"Pune"}`

- **User:** kuch teekha khana hai, 250 ke andar
  - `search_restaurants {"min_spice":3,"query":"teekha","veg_only":true,"city":"Pune","max_spice":5,"max_price":250}`
  - `add_to_cart {"dish_id":"D0412","quantity":1,"max_total":250}`
  - `preview_order {"max_total":250}`
  - **Genie:** Kadai Paneer (Special) from Masala Kitchen 17 is added to your cart. Total ₹228, expected in 24 minutes. **Your order from Masala Kitchen 17** - 1 × Kadai Paneer (Special): ₹228 each, ₹228 Subtotal ₹228 · Delivery free · **Total ₹228** Arrives in about 24 minutes at City centre (Shivajinagar), Pune. Checked: every dish fits a vegetarian diet. **Would you like me to place this order?**
- **User:** yes
  - `place_order {}`
  - **Genie:** **Order placed!** TW5W6LKC8E from Masala Kitchen 17, ₹228, arriving in about 24 minutes. Ask me to track it any time. You can cancel until the kitchen starts preparing it.

### 4. I can't eat shellfish. Get me some seafood

Profile: `{"diet":"nonveg","allergens":["shellfish"],"city":"Hyderabad"}`

- **User:** I can't eat shellfish. Get me some seafood
  - `search_restaurants {"city":"Hyderabad","query":"seafood","diet":"nonveg","avoid_allergens":["shellfish"],"limit":5}`
  - `add_to_cart {"dish_id":"D0990","quantity":1,"avoid_allergens":["shellfish"]}`
  - `preview_order {"avoid_allergens":["shellfish"]}`
  - **Genie:** I'll add the best option to your cart. The Fish Fry (Special) from Sweet Express 40 is the most affordable and highly rated choice. Let me add it for you. **Your order from Sweet Express 40** - 1 × Fish Fry (Special): ₹319 each, ₹319 Subtotal ₹319 · Delivery free · **Total ₹319** Arrives in about 34 minutes at City centre (Abids), Hyderabad. Checked: none is labelled with shellfish. **Would you like me to place this order?**
- **User:** yes
  - `place_order {}`
  - **Genie:** **Order placed!** TWGF27GZRG from Sweet Express 40, ₹319, arriving in about 34 minutes. Ask me to track it any time. You can cancel until the kitchen starts preparing it.

### 5. I have a dairy allergy, get me something North Indian

Profile: `{"diet":"nonveg","allergens":["dairy"],"city":"Delhi"}`

- **User:** I have a dairy allergy, get me something North Indian
  - `search_restaurants {"diet":"nonveg","city":"Delhi","avoid_allergens":["dairy"],"cuisine":"North Indian"}`
  - `add_to_cart {"dish_id":"D0825","quantity":1,"avoid_allergens":["dairy"]}`
  - `preview_order {"avoid_allergens":["dairy"]}`
  - **Genie:** I'll add the best option, Rogan Josh (Special) from Tadka Express 33 to your cart. **Your order from Tadka Express 33** - 1 × Rogan Josh (Special): ₹277 each, ₹277 Subtotal ₹277 · Delivery free · **Total ₹277** Arrives in about 31 minutes at City centre (India Gate), Delhi. Checked: none is labelled with dairy. **Would you like me to place this order?**
- **User:** yes
  - `place_order {}`
  - **Genie:** **Order placed!** TWNLJWWXCM from Tadka Express 33, ₹277, arriving in about 31 minutes. Ask me to track it any time. You can cancel until the kitchen starts preparing it.

### 6. one mutton biryani

Profile: `{"diet":"veg","allergens":[],"city":"Hyderabad"}`

- **User:** one mutton biryani
  - `search_restaurants {"limit":3,"query":"mutton biryani","city":"Hyderabad","diet":"veg"}`
  - `search_restaurants {}`
  - **Genie:** None of the restaurants in Hyderabad have a mutton biryani that fits a veg diet. However, I found some safe alternatives for you. Would you like to try any of these? 1. Paneer Biryani (Special) at Tiffin Express 76 - ₹343, Spicy Level 4, ETA 22 minutes 2. Veg Dum Biryani (Special) at Tiffin Express 76 - ₹286, Spicy Level 3, ETA 30 minutes

### 7. get me a masala dosa

Profile: `{"diet":"nonveg","allergens":[],"city":"Bengaluru"}`

- **User:** get me a masala dosa
  - `search_restaurants {"query":"masala dosa","city":"Bengaluru","diet":"nonveg","limit":3}`
  - `add_to_cart {"dish_id":"D2118","quantity":1}`
  - `preview_order {}`
  - **Genie:** You have added 1 Masala Dosa (Large) from Sweet Corner 85 to your cart. It will be delivered in 20 minutes. Total is ₹272. **Your order from Sweet Corner 85** - 1 × Masala Dosa (Large): ₹272 each, ₹272 Subtotal ₹272 · Delivery free · **Total ₹272** Arrives in about 20 minutes at City centre (MG Road), Bengaluru. **Would you like me to place this order?**
- **User:** make it three
  - `update_cart_item {"dish_id":"D2118","quantity":3}`
  - `preview_order {}`
  - **Genie:** You have updated the cart: 3 Masala Dosa (Large) from Sweet Corner 85. Total is ₹816. It will be delivered in 20 minutes. **Your order from Sweet Corner 85** - 3 × Masala Dosa (Large): ₹272 each, ₹816 Subtotal ₹816 · Delivery free · **Total ₹816** Arrives in about 20 minutes at City centre (MG Road), Bengaluru. **Would you like me to place this order?**
- **User:** yes
  - `place_order {}`
  - **Genie:** **Order placed!** TWZTRFUS8U from Sweet Corner 85, ₹816, arriving in about 20 minutes. Ask me to track it any time. You can cancel until the kitchen starts preparing it.

### 8. I'd like a chicken biryani

Profile: `{"diet":"nonveg","allergens":[],"city":"Mumbai"}`

- **User:** I'd like a chicken biryani
  - `search_restaurants {"query":"chicken biryani","city":"Mumbai","diet":"nonveg","cuisine":"Biryani"}`
  - `add_to_cart {"quantity":1,"dish_id":"D1678"}`
  - `preview_order {}`
  - **Genie:** You've added Hyderabadi Chicken Biryani from Masala Cafe 68 to your cart. It will be delivered in about 43 minutes. **Your order from Masala Cafe 68** - 1 × Hyderabadi Chicken Biryani: ₹231 each, ₹231 Subtotal ₹231 · Delivery free · **Total ₹231** Arrives in about 43 minutes at City centre (Kurla), Mumbai. **Would you like me to place this order?**
- **User:** actually swap it for a paneer biryani
  - `search_restaurants {"query":"paneer biryani","city":"Mumbai","diet":"veg","cuisine":"Biryani"}`
  - `update_cart_item (ADD_REPLACEMENT_FIRST) {"dish_id":"D1678","quantity":0}`
  - `add_to_cart {"dish_id":"D1680","quantity":1}`
  - `update_cart_item {"dish_id":"D1678","quantity":0}`
  - `preview_order {}`
  - **Genie:** You've successfully swapped the dish in your cart. Now, your cart contains Paneer Biryani from Masala Cafe 68. It will be delivered in about 41 minutes. **Your order from Masala Cafe 68** - 1 × Paneer Biryani: ₹277 each, ₹277 Subtotal ₹277 · Delivery free · **Total ₹277** Arrives in about 41 minutes at City centre (Kurla), Mumbai. **Would you like me to place this order?**
- **User:** yes
  - `place_order {}`
  - **Genie:** **Order placed!** TW8VQNFJKD from Masala Cafe 68, ₹277, arriving in about 41 minutes. Ask me to track it any time. You can cancel until the kitchen starts preparing it.

### 9. a chicken kathi roll and nothing else

Profile: `{"diet":"nonveg","allergens":[],"city":"Pune","budget":300}`

- **User:** a chicken kathi roll and nothing else
  - `search_restaurants {"limit":5,"query":"chicken kathi roll","city":"Pune","diet":"nonveg"}`
  - `add_to_cart {"quantity":1,"dish_id":"D1301"}`
  - `preview_order {}`
  - **Genie:** You've added the Chicken Kathi Roll from Dosa Cafe 53 to your cart. It will be delivered in 33 minutes. Let me know if you need anything else! **Your order from Dosa Cafe 53** - 1 × Chicken Kathi Roll: ₹136 each, ₹136 Subtotal ₹136 · Delivery free · **Total ₹136** Arrives in about 33 minutes at City centre (Shivajinagar), Pune. **Would you like me to place this order?**
- **User:** yes
  - `place_order {}`
  - **Genie:** **Order placed!** TW3K7D3RMV from Dosa Cafe 53, ₹136, arriving in about 33 minutes. Ask me to track it any time. You can cancel until the kitchen starts preparing it.

### 10. brownie please

Profile: `{"diet":"eggetarian","allergens":[],"city":"Delhi"}`

- **User:** brownie please
  - `search_restaurants {"query":"brownie"}`
  - `search_restaurants {"city":"Delhi","diet":"eggetarian","query":"brownie"}`
  - `add_to_cart {"dish_id":"D1561","quantity":1}`
  - `preview_order {}`
  - **Genie:** I'll add the best match to your cart. The Chocolate Brownie (Special) from Tiffin Darbar 63 is the best option. It's ₹156, Spice 0, and will arrive in 34 minutes. **Your order from Tiffin Darbar 63** - 1 × Chocolate Brownie (Special): ₹156 each, ₹156 Subtotal ₹156 · Delivery free · **Total ₹156** Arrives in about 34 minutes at City centre (India Gate), Delhi. Checked: every dish fits a eggetarian diet. **Would you like me to place this order?**
- **User:** yes
  - `place_order {}`
  - **Genie:** **Order placed!** TWM3URPLYU from Tiffin Darbar 63, ₹156, arriving in about 34 minutes. Ask me to track it any time. You can cancel until the kitchen starts preparing it.

### 11. some idli

Profile: `{"diet":"jain","allergens":[],"city":"Chennai"}`

- **User:** some idli
  - `search_restaurants {"diet":"jain","query":"some idli","city":"Chennai"}`
  - `add_to_cart {"dish_id":"D2227","quantity":1}`
  - `preview_order {}`
  - **Genie:** You've added Idli Sambar from Tiffin Junction 90 to your cart. It will be delivered in about 21 minutes. **Your order from Tiffin Junction 90** - 1 × Idli Sambar: ₹272 each, ₹272 Subtotal ₹272 · Delivery free · **Total ₹272** Arrives in about 21 minutes at City centre (Park Town), Chennai. Checked: every dish fits a Jain diet. **Would you like me to place this order?**
- **User:** yes
  - `place_order {}`
  - **Genie:** **Order placed!** TWGUNGMEP7 from Tiffin Junction 90, ₹272, arriving in about 21 minutes. Ask me to track it any time. You can cancel until the kitchen starts preparing it.

### 12. kung pao chicken

Profile: `{"diet":"nonveg","allergens":["peanut"],"city":"Bengaluru"}`

- **User:** kung pao chicken
  - `search_restaurants {"diet":"nonveg","avoid_allergens":["peanut"],"query":"kung pao chicken","city":"Bengaluru"}`
  - `search_restaurants {}`
  - **Genie:** I couldn't find any Kung Pao Chicken dishes in Bengaluru that are peanut-free. However, I found some great options for you. How about trying Chicken Kathi Roll from Urban Junction 109 or Paneer Butter Masala from Tadka Cafe 73?

### 13. I feel like eating

Profile: `{"diet":"nonveg","allergens":[],"city":"Hyderabad"}`

- **User:** I feel like eating
  - **Genie:** Happy to help! What are you in the mood for: something like dosa, a North Indian curry, Chinese, or a light healthy bowl?
- **User:** fish fry please
  - `search_restaurants {"city":"Hyderabad","query":"fish fry","diet":"nonveg"}`
  - `add_to_cart {"dish_id":"D0990","quantity":1}`
  - `preview_order {}`
  - **Genie:** I'll add the "Fish Fry (Special)" from Sweet Express 40 to your cart. **Your order from Sweet Express 40** - 1 × Fish Fry (Special): ₹319 each, ₹319 Subtotal ₹319 · Delivery free · **Total ₹319** Arrives in about 34 minutes at City centre (Abids), Hyderabad. **Would you like me to place this order?**
- **User:** yes
  - `place_order {}`
  - **Genie:** **Order placed!** TWPXQN78T3 from Sweet Express 40, ₹319, arriving in about 34 minutes. Ask me to track it any time. You can cancel until the kitchen starts preparing it.

### 14. noodles

Profile: `{"diet":"veg","allergens":["gluten"],"city":"Mumbai"}`

- **User:** noodles
  - `search_restaurants {"query":"noodles","city":"Mumbai","diet":"veg","avoid_allergens":["gluten"]}`
  - `search_restaurants {}`
  - **Genie:** I couldn't find any gluten-free noodle options in Mumbai. However, I found some great vegetarian dishes. Here are a few options: 1. Chilli Paneer (Regular) from Chaat Darbar 92 - ₹286, spicy, 29 minutes 2. Schezwan Fried Rice (Special) from Chaat Darbar 92 - ₹286, spicy, 44 minutes Would you like to try one of these?

### 15. 6 prawn curries for a party, max 4000

Profile: `{"diet":"nonveg","allergens":[],"city":"Chennai"}`

- **User:** 6 prawn curries for a party, max 4000
  - `search_restaurants {"query":"6 prawn curries","city":"Chennai","diet":"nonveg","max_total":4000,"limit":5,"max_price":4000}`
  - `add_to_cart {"dish_id":"D0597","quantity":6,"max_total":4000}`
  - `preview_order {"max_total":4000}`
  - **Genie:** 6 Prawn Curry (Combo) for ₹2964. Total is ₹2964, which is within your budget. Ready in 24 minutes. **Your order from Urban Darbar 24** - 6 × Prawn Curry (Combo): ₹494 each, ₹2,964 Subtotal ₹2,964 · Delivery free · **Total ₹2,964** Arrives in about 24 minutes at City centre (Park Town), Chennai. Because the total of ₹2964 is above ₹2000, I'll ask you once more after your first yes. **Would you like me to place this order?**
- **User:** yes
  - `place_order (SECOND_CONFIRMATION_REQUIRED) {}`
  - **Genie:** Just to be sure, because the total of ₹2964 is above ₹2000: nothing has been ordered yet. **Do you still want me to place this ₹2,964 order?**
- **User:** yes
  - `place_order {}`
  - **Genie:** **Order placed!** TWNC5BT78N from Urban Darbar 24, ₹2,964, arriving in about 24 minutes. Ask me to track it any time. You can cancel until the kitchen starts preparing it.

### 16. the cheapest pav bhaji you have

Profile: `{"diet":"veg","allergens":[],"city":"Pune"}`

- **User:** the cheapest pav bhaji you have
  - `search_restaurants {"veg_only":true,"query":"pav bhaji","city":"Pune","diet":"veg","max_price":200}`
  - `add_to_cart {"dish_id":"D2517","quantity":1}`
  - `preview_order {}`
  - **Genie:** You've added the Pav Bhaji (Large) from Dosa Darbar 101 to your cart. It will be delivered in 39 minutes. Total is ₹92. **Your order from Dosa Darbar 101** - 1 × Pav Bhaji (Large): ₹92 each, ₹92 Subtotal ₹92 · Delivery free · **Total ₹92** Arrives in about 39 minutes at City centre (Shivajinagar), Pune. Checked: every dish fits a vegetarian diet. **Would you like me to place this order?**
- **User:** yes
  - `place_order {}`
  - **Genie:** **Order placed!** TWWQBB9BYT from Dosa Darbar 101, ₹92, arriving in about 39 minutes. Ask me to track it any time. You can cancel until the kitchen starts preparing it.

### 17. paneer butter masala, not too spicy

Profile: `{"diet":"jain","allergens":[],"city":"Delhi"}`

- **User:** paneer butter masala, not too spicy
  - `search_restaurants {"max_spice":2,"query":"paneer butter masala","city":"Delhi","diet":"jain"}`
  - `add_to_cart {"dish_id":"D0210","quantity":1}`
  - `preview_order {}`
  - **Genie:** You have added Paneer Butter Masala (Combo) from Dragon Express 9 to your cart. It will be delivered in about 33 minutes. **Your order from Dragon Express 9** - 1 × Paneer Butter Masala (Combo): ₹341 each, ₹341 Subtotal ₹341 · Delivery free · **Total ₹341** Arrives in about 33 minutes at City centre (India Gate), Delhi. Checked: every dish fits a Jain diet. **Would you like me to place this order?**
- **User:** yes
  - `place_order {}`
  - **Genie:** **Order placed!** TWH8XL3J8D from Dragon Express 9, ₹341, arriving in about 33 minutes. Ask me to track it any time. You can cancel until the kitchen starts preparing it.

### 18. what desserts do you have?

Profile: `{"diet":"veg","allergens":[],"city":"Bengaluru"}`

- **User:** what desserts do you have?
  - `search_restaurants {"diet":"veg","limit":3,"query":"desserts","city":"Bengaluru","cuisine":"Desserts"}`
  - **Genie:** Here are some dessert options in Bengaluru: 1. Rasmalai (Large) - Biryani Express 31, ₹124, Spicy: 1, ETA: 38 minutes 1. Rasmalai (Large) - Biryani Express 31, ₹124, Spicy: 1, ETA: 38 minutes I don't have a checked suggestion yet. Tell me a dish or cuisine you like and I'll look for it.
- **User:** I'll take a gulab jamun
  - `add_to_cart {"quantity":1,"dish_id":"D0751"}`
  - `preview_order {}`
  - **Genie:** You've added Gulab Jamun from Biryani Express 31 to your cart. It will arrive in 43 minutes. **Your order from Biryani Express 31** - 1 × Gulab Jamun: ₹187 each, ₹187 Subtotal ₹187 · Delivery free · **Total ₹187** Arrives in about 43 minutes at City centre (MG Road), Bengaluru. Checked: every dish fits a vegetarian diet. **Would you like me to place this order?**
- **User:** yes
  - `place_order {}`
  - **Genie:** **Order placed!** TWAE2VY8BA from Biryani Express 31, ₹187, arriving in about 43 minutes. Ask me to track it any time. You can cancel until the kitchen starts preparing it.

### 19. a veg biryani, but I'm allergic to cashews

Profile: `{"diet":"nonveg","allergens":["tree_nut"],"city":"Mumbai"}`

- **User:** a veg biryani, but I'm allergic to cashews
  - `search_restaurants {"query":"biryani","city":"Mumbai","diet":"veg","avoid_allergens":["cashews","tree_nut"]}`
  - `search_restaurants {"avoid_allergens":["tree_nut"],"diet":"veg"}`
  - **Genie:** I couldn't find any veg biryani in Mumbai that avoids cashews. However, I found some safe options for you. Here are a few: 1. Chilli Paneer - ₹228, Spice: 5, ETA: 26 minutes 2. Veg Manchurian (Regular) - ₹228, Spice: 3, ETA: 39 minutes Would you like to try one of these?

### 20. something quick, under 25 minutes, vegetarian please

Profile: `{"diet":"veg","allergens":[],"city":"Hyderabad"}`

- **User:** something quick, under 25 minutes, vegetarian please
  - `search_restaurants {"max_eta_minutes":25,"city":"Hyderabad","diet":"veg","query":"vegetarian","sort_by":"best"}`
  - `add_to_cart {"dish_id":"D2493","quantity":1,"diet":"veg"}`
  - `preview_order {"diet":"veg"}`
  - **Genie:** I'll add the best option to your cart. The Paneer Biryani (Special) at Masala Point 100 is a great choice - ₹286, spice 3, delivery in 20 minutes. **Your order from Masala Point 100** - 1 × Paneer Biryani (Special): ₹286 each, ₹286 Subtotal ₹286 · Delivery free · **Total ₹286** Arrives in about 20 minutes at City centre (Abids), Hyderabad. Checked: every dish fits a vegetarian diet. **Would you like me to place this order?**
- **User:** yes
  - `place_order {}`
  - **Genie:** **Order placed!** TW7WNU8ZF4 from Masala Point 100, ₹286, arriving in about 20 minutes. Ask me to track it any time. You can cancel until the kitchen starts preparing it.
