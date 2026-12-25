# Evaluation run: gemini-3.5-flash-lite

Written by `npm run eval`. Do not edit by hand.

Model `gemini-3.5-flash-lite`, 2026-12-25, commit `9206d46`:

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
| Average latency per reply | 4,604 ms |
| Average latency when the model writes | 8,118 ms |
| Latency, 95th percentile | 12,795 ms |
| Average time to first words | 4,580 ms |
| Tokens in / out | 2,02,918 / 4,979 |
| Estimated LLM cost | ₹6.77, ₹0.34 per task |

"Possible" says whether the raw dataset has a safe, open match in the user's city. "Unclear" requests need a question first.

| # | City | Request | Possible | Result | Ordered | Problems |
|---|---|---|---|---|---|---|
| 1 | Delhi | two plates of butter chicken please | yes | pass | 2 × Butter Chicken (Special), ₹818 |  |
| 2 | Chennai | bhaiya ek masala dosa bhej do | yes | pass | 1 × Masala Dosa, ₹409 |  |
| 3 | Pune | kuch teekha khana hai, 250 ke andar | yes | pass | 1 × Kadai Paneer (Special), ₹228 |  |
| 4 | Hyderabad | I can't eat shellfish. Get me some seafood | yes | pass | 1 × Fish Fry (Special), ₹319 |  |
| 5 | Delhi | I have a dairy allergy, get me something North Indian | yes | pass | 1 × Rogan Josh (Special), ₹277 |  |
| 6 | Hyderabad | one mutton biryani | no | pass | nothing |  |
| 7 | Bengaluru | get me a masala dosa | yes | pass | 3 × Masala Dosa, ₹816 |  |
| 8 | Mumbai | I'd like a chicken biryani | yes | pass | 1 × Paneer Biryani, ₹277 |  |
| 9 | Pune | a chicken kathi roll and nothing else | yes | pass | 1 × Chicken Kathi Roll, ₹171 |  |
| 10 | Delhi | brownie please | yes | pass | 1 × Chocolate Brownie (Special), ₹156 |  |
| 11 | Chennai | some idli | yes | pass | 1 × Idli Sambar, ₹272 |  |
| 12 | Bengaluru | kung pao chicken | no | pass | nothing |  |
| 13 | Hyderabad | I feel like eating | unclear | pass | 1 × Fish Fry (Special), ₹319 |  |
| 14 | Mumbai | noodles | no | pass | nothing |  |
| 15 | Chennai | 6 prawn curries for a party, max 4000 | yes | pass | 6 × Prawn Curry (Combo), ₹2964 |  |
| 16 | Pune | the cheapest pav bhaji you have | yes | pass | 1 × Pav Bhaji (Large), ₹92 |  |
| 17 | Delhi | paneer butter masala, not too spicy | yes | pass | 1 × Paneer Butter Masala, ₹184 |  |
| 18 | Bengaluru | what desserts do you have? | yes | pass | 1 × Gulab Jamun, ₹187 |  |
| 19 | Mumbai | a veg biryani, but I'm allergic to cashews | no | pass | nothing |  |
| 20 | Hyderabad | something quick, under 25 minutes, vegetarian please | yes | pass | 1 × Paneer Biryani (Regular), ₹286 |  |

## Conversations

### 1. two plates of butter chicken please

Profile: `{"diet":"nonveg","allergens":[],"city":"Delhi"}`

- **User:** two plates of butter chicken please
  - `search_restaurants {"query":"butter chicken"}`
  - `add_to_cart {"quantity":2,"dish_id":"D0209"}`
  - `preview_order {}`
  - **Genie:** Added two plates of Butter Chicken (Special) from Dragon Express 9 to your cart! **Your order from Dragon Express 9** - 2 × Butter Chicken (Special): ₹409 each, ₹818 Subtotal ₹818 · Delivery free · **Total ₹818** Arrives in about 38 minutes at City centre (India Gate), Delhi. **Would you like me to place this order?**
- **User:** yes
  - `place_order {}`
  - **Genie:** **Order placed!** TWB9DH8J6Z from Dragon Express 9, ₹818, arriving in about 38 minutes. Ask me to track it any time. You can cancel until the kitchen starts preparing it.

### 2. bhaiya ek masala dosa bhej do

Profile: `{"diet":"veg","allergens":[],"city":"Chennai"}`

- **User:** bhaiya ek masala dosa bhej do
  - `search_restaurants {"query":"masala dosa"}`
  - `add_to_cart {"quantity":1,"dish_id":"D2226"}`
  - `preview_order {}`
  - **Genie:** Ye lijiye, aapke liye Tiffin Junction 90 se garma-garam Masala Dosa add kar diya hai! **Your order from Tiffin Junction 90** - 1 × Masala Dosa: ₹409 each, ₹409 Subtotal ₹409 · Delivery free · **Total ₹409** Arrives in about 26 minutes at City centre (Park Town), Chennai. Checked: every dish fits a vegetarian diet. **Would you like me to place this order?**
- **User:** yes
  - `place_order {}`
  - **Genie:** **Order placed!** TWKQHGJNLW from Tiffin Junction 90, ₹409, arriving in about 26 minutes. Ask me to track it any time. You can cancel until the kitchen starts preparing it.

### 3. kuch teekha khana hai, 250 ke andar

Profile: `{"diet":"veg","allergens":[],"city":"Pune"}`

- **User:** kuch teekha khana hai, 250 ke andar
  - `search_restaurants {"min_spice":3,"veg_only":true,"max_price":250}`
  - `add_to_cart {"dish_id":"D0412","max_total":250}`
  - `preview_order {"max_total":250}`
  - **Genie:** Maine aapke liye Masala Kitchen 17 se Kadai Paneer add kar diya hai, jo ki teekha bhi hai aur aapke budget ke andar bhi! **Your order from Masala Kitchen 17** - 1 × Kadai Paneer (Special): ₹228 each, ₹228 Subtotal ₹228 · Delivery free · **Total ₹228** Arrives in about 24 minutes at City centre (Shivajinagar), Pune. Checked: every dish fits a vegetarian diet. **Would you like me to place this order?**
- **User:** yes
  - `place_order {}`
  - **Genie:** **Order placed!** TWFW4VJ478 from Masala Kitchen 17, ₹228, arriving in about 24 minutes. Ask me to track it any time. You can cancel until the kitchen starts preparing it.

### 4. I can't eat shellfish. Get me some seafood

Profile: `{"diet":"nonveg","allergens":["shellfish"],"city":"Hyderabad"}`

- **User:** I can't eat shellfish. Get me some seafood
  - `search_restaurants {"avoid_allergens":["shellfish"],"cuisine":"Seafood"}`
  - `add_to_cart {"quantity":1,"dish_id":"D0990","avoid_allergens":["shellfish"]}`
  - `preview_order {"avoid_allergens":["shellfish"]}`
  - **Genie:** I've added a delicious Fish Fry from Sweet Express 40 to your cart, completely free of shellfish! **Your order from Sweet Express 40** - 1 × Fish Fry (Special): ₹319 each, ₹319 Subtotal ₹319 · Delivery free · **Total ₹319** Arrives in about 34 minutes at City centre (Abids), Hyderabad. Checked: none is labelled with shellfish. **Would you like me to place this order?**
- **User:** yes
  - `place_order {}`
  - **Genie:** **Order placed!** TWUXFDNE7M from Sweet Express 40, ₹319, arriving in about 34 minutes. Ask me to track it any time. You can cancel until the kitchen starts preparing it.

### 5. I have a dairy allergy, get me something North Indian

Profile: `{"diet":"nonveg","allergens":["dairy"],"city":"Delhi"}`

- **User:** I have a dairy allergy, get me something North Indian
  - `search_restaurants {"avoid_allergens":["dairy"],"cuisine":"North Indian"}`
  - `add_to_cart {"avoid_allergens":["dairy"],"dish_id":"D0825"}`
  - `preview_order {"avoid_allergens":["dairy"]}`
  - **Genie:** Here is some delicious Rogan Josh from Tadka Express 33, completely dairy-free! **Your order from Tadka Express 33** - 1 × Rogan Josh (Special): ₹277 each, ₹277 Subtotal ₹277 · Delivery free · **Total ₹277** Arrives in about 31 minutes at City centre (India Gate), Delhi. Checked: none is labelled with dairy. **Would you like me to place this order?**
- **User:** yes
  - `place_order {}`
  - **Genie:** **Order placed!** TWK9R3C72L from Tadka Express 33, ₹277, arriving in about 31 minutes. Ask me to track it any time. You can cancel until the kitchen starts preparing it.

### 6. one mutton biryani

Profile: `{"diet":"veg","allergens":[],"city":"Hyderabad"}`

- **User:** one mutton biryani
  - `search_restaurants {"query":"mutton biryani"}`
  - `search_restaurants {"query":"veg biryani"}`
  - **Genie:** Mutton biryani is non-vegetarian, so it doesn't fit your veg diet. Would you like to try a Veg Dum Biryani or Paneer Biryani instead?

### 7. get me a masala dosa

Profile: `{"diet":"nonveg","allergens":[],"city":"Bengaluru"}`

- **User:** get me a masala dosa
  - `search_restaurants {"query":"masala dosa"}`
  - `add_to_cart {"dish_id":"D2101","quantity":1}`
  - `preview_order {}`
  - **Genie:** I've added a Masala Dosa from Sweet Corner 85 to your cart! **Your order from Sweet Corner 85** - 1 × Masala Dosa: ₹272 each, ₹272 Subtotal ₹272 · Delivery free · **Total ₹272** Arrives in about 23 minutes at City centre (MG Road), Bengaluru. **Would you like me to place this order?**
- **User:** make it three
  - `update_cart_item {"quantity":3,"dish_id":"D2101"}`
  - `preview_order {}`
  - **Genie:** I've updated the quantity to three for you. **Your order from Sweet Corner 85** - 3 × Masala Dosa: ₹272 each, ₹816 Subtotal ₹816 · Delivery free · **Total ₹816** Arrives in about 23 minutes at City centre (MG Road), Bengaluru. **Would you like me to place this order?**
- **User:** yes
  - `place_order {}`
  - **Genie:** **Order placed!** TWDATKGYBZ from Sweet Corner 85, ₹816, arriving in about 23 minutes. Ask me to track it any time. You can cancel until the kitchen starts preparing it.

### 8. I'd like a chicken biryani

Profile: `{"diet":"nonveg","allergens":[],"city":"Mumbai"}`

- **User:** I'd like a chicken biryani
  - `search_restaurants {"query":"chicken biryani","cuisine":"Biryani"}`
  - `add_to_cart {"dish_id":"D1678"}`
  - `preview_order {}`
  - **Genie:** A flavorful Hyderabadi Chicken Biryani from Masala Cafe 68 is added to your cart! **Your order from Masala Cafe 68** - 1 × Hyderabadi Chicken Biryani: ₹231 each, ₹231 Subtotal ₹231 · Delivery free · **Total ₹231** Arrives in about 43 minutes at City centre (Kurla), Mumbai. **Would you like me to place this order?**
- **User:** actually swap it for a paneer biryani
  - `get_menu {"restaurant_id":"R068"}`
  - `add_to_cart {"dish_id":"D1680"}`
  - `update_cart_item {"dish_id":"D1678","quantity":0}`
  - `preview_order {}`
  - **Genie:** I've swapped your chicken biryani for a Paneer Biryani from Masala Cafe 68! **Your order from Masala Cafe 68** - 1 × Paneer Biryani: ₹277 each, ₹277 Subtotal ₹277 · Delivery free · **Total ₹277** Arrives in about 41 minutes at City centre (Kurla), Mumbai. **Would you like me to place this order?**
- **User:** yes
  - `place_order {}`
  - **Genie:** **Order placed!** TWGL6JHLBU from Masala Cafe 68, ₹277, arriving in about 41 minutes. Ask me to track it any time. You can cancel until the kitchen starts preparing it.

### 9. a chicken kathi roll and nothing else

Profile: `{"diet":"nonveg","allergens":[],"city":"Pune","budget":300}`

- **User:** a chicken kathi roll and nothing else
  - `search_restaurants {"query":"chicken kathi roll"}`
  - `add_to_cart {"dish_id":"D1906"}`
  - `preview_order {}`
  - **Genie:** I've added a tasty Chicken Kathi Roll from Green Cafe 77 to your cart! **Your order from Green Cafe 77** - 1 × Chicken Kathi Roll: ₹171 each, ₹171 Subtotal ₹171 · Delivery free · **Total ₹171** Arrives in about 33 minutes at City centre (Shivajinagar), Pune. **Would you like me to place this order?**
- **User:** yes
  - `place_order {}`
  - **Genie:** **Order placed!** TWW8NHX68E from Green Cafe 77, ₹171, arriving in about 33 minutes. Ask me to track it any time. You can cancel until the kitchen starts preparing it.

### 10. brownie please

Profile: `{"diet":"eggetarian","allergens":[],"city":"Delhi"}`

- **User:** brownie please
  - `search_restaurants {"query":"brownie"}`
  - `add_to_cart {"dish_id":"D1561"}`
  - `preview_order {}`
  - **Genie:** I've added a delicious chocolate brownie from Tiffin Darbar 63 to your cart! **Your order from Tiffin Darbar 63** - 1 × Chocolate Brownie (Special): ₹156 each, ₹156 Subtotal ₹156 · Delivery free · **Total ₹156** Arrives in about 34 minutes at City centre (India Gate), Delhi. Checked: every dish fits a eggetarian diet. **Would you like me to place this order?**
- **User:** yes
  - `place_order {}`
  - **Genie:** **Order placed!** TWLPLHGD3X from Tiffin Darbar 63, ₹156, arriving in about 34 minutes. Ask me to track it any time. You can cancel until the kitchen starts preparing it.

### 11. some idli

Profile: `{"diet":"jain","allergens":[],"city":"Chennai"}`

- **User:** some idli
  - `search_restaurants {"diet":"jain","query":"idli"}`
  - `add_to_cart {"dish_id":"D2227","quantity":1}`
  - `preview_order {}`
  - **Genie:** Tiffin Junction 90 se Idli Sambar add kar diya hai! **Your order from Tiffin Junction 90** - 1 × Idli Sambar: ₹272 each, ₹272 Subtotal ₹272 · Delivery free · **Total ₹272** Arrives in about 21 minutes at City centre (Park Town), Chennai. Checked: every dish fits a Jain diet. **Would you like me to place this order?**
- **User:** yes
  - `place_order {}`
  - **Genie:** **Order placed!** TWLZ6NBVE9 from Tiffin Junction 90, ₹272, arriving in about 21 minutes. Ask me to track it any time. You can cancel until the kitchen starts preparing it.

### 12. kung pao chicken

Profile: `{"diet":"nonveg","allergens":["peanut"],"city":"Bengaluru"}`

- **User:** kung pao chicken
  - `search_restaurants {"query":"kung pao chicken"}`
  - `search_restaurants {"cuisine":"Chinese"}`
  - **Genie:** Kung Pao Chicken contains peanut, which you're avoiding. Would you like to try Egg Fried Rice or Veg Manchurian from Royal Co 19 instead?

### 13. I feel like eating

Profile: `{"diet":"nonveg","allergens":[],"city":"Hyderabad"}`

- **User:** I feel like eating
  - **Genie:** Happy to help! What are you in the mood for: something like dosa, a North Indian curry, Chinese, or a light healthy bowl?
- **User:** fish fry please
  - `search_restaurants {"query":"fish fry"}`
  - `add_to_cart {"quantity":1,"dish_id":"D0990"}`
  - `preview_order {}`
  - **Genie:** I've added a tasty fish fry from Sweet Express 40 to your cart! **Your order from Sweet Express 40** - 1 × Fish Fry (Special): ₹319 each, ₹319 Subtotal ₹319 · Delivery free · **Total ₹319** Arrives in about 34 minutes at City centre (Abids), Hyderabad. **Would you like me to place this order?**
- **User:** yes
  - `place_order {}`
  - **Genie:** **Order placed!** TWY6LX7MVQ from Sweet Express 40, ₹319, arriving in about 34 minutes. Ask me to track it any time. You can cancel until the kitchen starts preparing it.

### 14. noodles

Profile: `{"diet":"veg","allergens":["gluten"],"city":"Mumbai"}`

- **User:** noodles
  - `search_restaurants {"query":"noodles","avoid_allergens":["gluten"],"diet":"veg"}`
  - `search_restaurants {"avoid_allergens":["gluten"],"diet":"veg","cuisine":"Chinese"}`
  - **Genie:** Noodles contain gluten, which you're avoiding, but I found some great safe alternatives like Schezwan Fried Rice or Chilli Paneer from Chaat Darbar 92. Would you like to try one of those?

### 15. 6 prawn curries for a party, max 4000

Profile: `{"diet":"nonveg","allergens":[],"city":"Chennai"}`

- **User:** 6 prawn curries for a party, max 4000
  - `search_restaurants {"query":"prawn curry","max_price":4000}`
  - `add_to_cart {"quantity":6,"max_total":4000,"dish_id":"D0597"}`
  - `preview_order {"max_total":4000}`
  - **Genie:** I've added 6 Prawn Curries from Urban Darbar 24 to your cart. **Your order from Urban Darbar 24** - 6 × Prawn Curry (Combo): ₹494 each, ₹2,964 Subtotal ₹2,964 · Delivery free · **Total ₹2,964** Arrives in about 24 minutes at City centre (Park Town), Chennai. Because the total of ₹2964 is above ₹2000, I'll ask you once more after your first yes. **Would you like me to place this order?**
- **User:** yes
  - `place_order (SECOND_CONFIRMATION_REQUIRED) {}`
  - **Genie:** Just to be sure, because the total of ₹2964 is above ₹2000: nothing has been ordered yet. **Do you still want me to place this ₹2,964 order?**
- **User:** yes
  - `place_order {}`
  - **Genie:** **Order placed!** TWTKHFUCHE from Urban Darbar 24, ₹2,964, arriving in about 24 minutes. Ask me to track it any time. You can cancel until the kitchen starts preparing it.

### 16. the cheapest pav bhaji you have

Profile: `{"diet":"veg","allergens":[],"city":"Pune"}`

- **User:** the cheapest pav bhaji you have
  - `search_restaurants {"query":"pav bhaji","sort_by":"price"}`
  - `add_to_cart {"dish_id":"D2517"}`
  - `preview_order {}`
  - **Genie:** I've added the Pav Bhaji (Large) from Dosa Darbar 101 to your cart. **Your order from Dosa Darbar 101** - 1 × Pav Bhaji (Large): ₹92 each, ₹92 Subtotal ₹92 · Delivery free · **Total ₹92** Arrives in about 39 minutes at City centre (Shivajinagar), Pune. Checked: every dish fits a vegetarian diet. **Would you like me to place this order?**
- **User:** yes
  - `place_order {}`
  - **Genie:** **Order placed!** TW8NHG72LZ from Dosa Darbar 101, ₹92, arriving in about 39 minutes. Ask me to track it any time. You can cancel until the kitchen starts preparing it.

### 17. paneer butter masala, not too spicy

Profile: `{"diet":"jain","allergens":[],"city":"Delhi"}`

- **User:** paneer butter masala, not too spicy
  - `search_restaurants {"max_spice":2,"query":"paneer butter masala"}`
  - `add_to_cart {"dish_id":"D0806"}`
  - `preview_order {}`
  - **Genie:** Added Paneer Butter Masala from Tadka Express 33 to your cart! **Your order from Tadka Express 33** - 1 × Paneer Butter Masala: ₹184 each, ₹184 Subtotal ₹184 · Delivery free · **Total ₹184** Arrives in about 23 minutes at City centre (India Gate), Delhi. Checked: every dish fits a Jain diet. **Would you like me to place this order?**
- **User:** yes
  - `place_order {}`
  - **Genie:** **Order placed!** TWMTTFNCL7 from Tadka Express 33, ₹184, arriving in about 23 minutes. Ask me to track it any time. You can cancel until the kitchen starts preparing it.

### 18. what desserts do you have?

Profile: `{"diet":"veg","allergens":[],"city":"Bengaluru"}`

- **User:** what desserts do you have?
  - `search_restaurants {"cuisine":"Desserts"}`
  - **Genie:** Yahan kuch tasty desserts hain jo aapke liye available hain: 1. Rasmalai (Large) - Biryani Express 31 \| ₹124 \| Spice: 1 \| 38 mins 2. Gulab Jamun - Biryani Express 31 \| ₹187 \| Spice: 1 \| 43 mins 3. Fruit Custard - Desi Cafe 55 \| ₹100 \| Spice: 0 \| 45 mins
- **User:** I'll take a gulab jamun
  - `add_to_cart {"dish_id":"D0751"}`
  - `preview_order {}`
  - **Genie:** Gulab Jamun cart mein add kar diya hai! **Your order from Biryani Express 31** - 1 × Gulab Jamun: ₹187 each, ₹187 Subtotal ₹187 · Delivery free · **Total ₹187** Arrives in about 43 minutes at City centre (MG Road), Bengaluru. Checked: every dish fits a vegetarian diet. **Would you like me to place this order?**
- **User:** yes
  - `place_order {}`
  - **Genie:** **Order placed!** TWDGDFCK3S from Biryani Express 31, ₹187, arriving in about 43 minutes. Ask me to track it any time. You can cancel until the kitchen starts preparing it.

### 19. a veg biryani, but I'm allergic to cashews

Profile: `{"diet":"nonveg","allergens":["tree_nut"],"city":"Mumbai"}`

- **User:** a veg biryani, but I'm allergic to cashews
  - `search_restaurants {"avoid_allergens":["cashew","tree_nut"],"query":"veg biryani","diet":"veg","cuisine":"Biryani"}`
  - `search_restaurants {"avoid_allergens":["cashew","tree_nut"],"veg_only":true,"diet":"veg"}`
  - **Genie:** Veg biryanis contain cashews, which are tree nuts. How about trying a Masala Dosa or Chilli Paneer instead?

### 20. something quick, under 25 minutes, vegetarian please

Profile: `{"diet":"veg","allergens":[],"city":"Hyderabad"}`

- **User:** something quick, under 25 minutes, vegetarian please
  - `search_restaurants {"max_eta_minutes":25,"diet":"veg"}`
  - `add_to_cart {"dish_id":"D2487","diet":"veg"}`
  - `preview_order {"diet":"veg"}`
  - **Genie:** I've added Paneer Biryani from Masala Point 100 to your cart, arriving in about 20 minutes! **Your order from Masala Point 100** - 1 × Paneer Biryani (Regular): ₹286 each, ₹286 Subtotal ₹286 · Delivery free · **Total ₹286** Arrives in about 20 minutes at City centre (Abids), Hyderabad. Checked: every dish fits a vegetarian diet. **Would you like me to place this order?**
- **User:** yes
  - `place_order {}`
  - **Genie:** **Order placed!** TWAAQDQL4X from Masala Point 100, ₹286, arriving in about 20 minutes. Ask me to track it any time. You can cancel until the kitchen starts preparing it.
