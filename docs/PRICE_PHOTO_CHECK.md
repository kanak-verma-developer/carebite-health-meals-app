# Price & photo verification (automatic check)

Checked: every dish id in the app (72) against backend/menu.json, backend/meals.json and the per-dish economics table in econ.js, and every dish photo + thumbnail on disk.

- Prices: 0 mismatches between the 4 sources. Minimum dish price is Rs60 (MIN_DISH_PRICE in econ.js, also enforced on the server). Four dishes were raised to Rs60: Buttermilk (Chaas) 52, Masala Chai Lite 54, Coconut Ladoo 57, Rice Kanji 59.
- Photos: 72/72 photos and 72/72 thumbnails exist, open correctly, are at least 400px, and each photo was visually compared with its dish name (all match).
- Single-order contribution (1 item + delivery fee) is positive for every dish.

Kitchen net = price - 15% commission - ingredients - packaging - waste (demo assumptions in econ.js).
Single-order = CareBite estimated contribution for a one-item order (commission + delivery fee - delivery cost - payment fee). Delivery fee follows the slabs: Rs60-99 = Rs45, Rs100-199 = Rs39, Rs200-298 = Rs29, Rs299+ = free.

| Dish | Price | Kitchen net | Single-order contribution |
|---|---:|---:|---:|
| Buttermilk (Chaas) | Rs60 | Rs19.9 | Rs26.9 |
| Masala Chai Lite | Rs60 | Rs18.8 | Rs26.9 |
| Coconut Ladoo (Light Sugar) | Rs60 | Rs17.8 | Rs26.9 |
| Rice Kanji | Rs60 | Rs16.8 | Rs26.9 |
| Haldi Milk | Rs60 | Rs16.8 | Rs26.9 |
| Fresh Guava (Amrood) | Rs60 | Rs16.2 | Rs26.9 |
| Clear Moong Soup | Rs62 | Rs17.4 | Rs27.2 |
| Rice Porridge with Ghee | Rs62 | Rs17.4 | Rs27.2 |
| Coconut Water Bowl | Rs63 | Rs18.2 | Rs27.3 |
| Herbal Soup | Rs65 | Rs18.9 | Rs27.6 |
| Fresh Orange (Santra) | Rs65 | Rs18.4 | Rs27.6 |
| Seasonal Fruit Bowl | Rs70 | Rs11.6 | Rs28.2 |
| Fresh Apple Slices | Rs70 | Rs20.7 | Rs28.2 |
| Watermelon (Tarbooz) Cubes | Rs70 | Rs20.7 | Rs28.2 |
| Muskmelon (Kharbooja) Bowl | Rs70 | Rs20.7 | Rs28.2 |
| Barley Water Soup | Rs73 | Rs21.4 | Rs28.6 |
| Cucumber Moong Salad | Rs75 | Rs22.1 | Rs28.9 |
| Tomato Rasam | Rs75 | Rs22.1 | Rs28.9 |
| Fresh Pear (Nashpati) | Rs75 | Rs21.9 | Rs28.9 |
| Low-Fat Curd Bowl | Rs78 | Rs23.6 | Rs29.2 |
| Sprouts Salad (No Sugar) | Rs79 | Rs24.4 | Rs29.4 |
| Moong Dal Cheela | Rs80 | Rs24.3 | Rs29.5 |
| Sweet Potato Chaat | Rs83 | Rs25.7 | Rs29.9 |
| Roasted Makhana Snack | Rs84 | Rs26.6 | Rs30.0 |
| Oats Porridge | Rs85 | Rs26.4 | Rs30.1 |
| Banana Porridge | Rs85 | Rs26.4 | Rs30.1 |
| Papaya Bowl | Rs86 | Rs27.3 | Rs30.3 |
| Vegetable Soup | Rs90 | Rs28.6 | Rs30.8 |
| Pomegranate (Anaar) Bowl | Rs90 | Rs28.7 | Rs30.8 |
| Soft Idli with Sambar | Rs91 | Rs29.4 | Rs30.9 |
| Bottle Gourd Curry | Rs92 | Rs29.2 | Rs31.1 |
| Steamed Vegetable Platter | Rs92 | Rs29.2 | Rs31.1 |
| Mashed Vegetable Khichdi | Rs95 | Rs30.8 | Rs31.4 |
| Corn Veg Soup | Rs95 | Rs30.9 | Rs31.4 |
| Soft Poha | Rs96 | Rs31.6 | Rs31.6 |
| Steamed Soft Roti with Dal | Rs98 | Rs32.2 | Rs31.8 |
| Mini Idli with Sambar | Rs99 | Rs32.0 | Rs32.0 |
| Vegetable Daliya | Rs100 | Rs32.9 | Rs26.2 |
| Low-Potassium Veg Stew | Rs100 | Rs32.9 | Rs26.2 |
| Cheese Sandwich (Kids) | Rs100 | Rs32.9 | Rs26.2 |
| Bitter Gourd Sabzi with Roti | Rs101 | Rs33.7 | Rs26.3 |
| Heart-Healthy Veg Stew | Rs103 | Rs34.4 | Rs26.6 |
| Banana Smoothie Bowl | Rs103 | Rs34.4 | Rs26.6 |
| Idli with Sambar and Chutney | Rs105 | Rs35.5 | Rs26.9 |
| Tomato Basil Soup | Rs109 | Rs36.3 | Rs27.4 |
| Turmeric Rice (Senior-Friendly) | Rs109 | Rs36.3 | Rs27.4 |
| Soft Roti + Sabzi | Rs110 | Rs37.2 | Rs27.5 |
| Low-Sodium Veg Pulao | Rs110 | Rs37.2 | Rs27.5 |
| Vegetable Pulao | Rs110 | Rs37.2 | Rs27.5 |
| Roti Sabzi Thali | Rs110 | Rs37.7 | Rs27.5 |
| Sprouts & Paneer Bowl | Rs112 | Rs37.8 | Rs27.8 |
| Mixed Berry Bowl | Rs112 | Rs37.8 | Rs27.8 |
| Barley Khichdi | Rs114 | Rs38.5 | Rs28.0 |
| Cauliflower Rice | Rs114 | Rs38.5 | Rs28.0 |
| Idli Sambar | Rs114 | Rs38.5 | Rs28.0 |
| Multigrain Soft Roti with Veg | Rs119 | Rs40.6 | Rs28.7 |
| Fruit Custard (Light) | Rs119 | Rs25.9 | Rs28.7 |
| Moong Dal Khichdi | Rs120 | Rs41.5 | Rs28.8 |
| Chana Masala (Light Oil) | Rs121 | Rs41.2 | Rs28.9 |
| Rajma Bowl (Low Salt) | Rs122 | Rs42.1 | Rs29.1 |
| Paneer Roll | Rs122 | Rs42.1 | Rs29.1 |
| Oats Idli | Rs126 | Rs43.4 | Rs29.6 |
| Tofu Bhurji | Rs128 | Rs44.1 | Rs29.9 |
| Soft Dal Rice | Rs129 | Rs44.9 | Rs30.0 |
| Sprout & Peanut Salad | Rs129 | Rs44.9 | Rs30.0 |
| Chana Chawal Salad Bowl | Rs130 | Rs45.7 | Rs30.1 |
| Ridge Gourd Curry | Rs133 | Rs46.2 | Rs30.5 |
| Ragi Dosa | Rs134 | Rs47.1 | Rs30.6 |
| Methi Thepla | Rs135 | Rs46.9 | Rs30.8 |
| Low-Oil Poha | Rs138 | Rs48.4 | Rs31.2 |
| Steamed Paneer Bhurji | Rs140 | Rs49.0 | Rs31.4 |
| Soya Chunk Curry | Rs141 | Rs49.8 | Rs31.5 |

Worth a second look (judgement, not errors): Ridge Gourd Curry Rs133, Methi Thepla Rs135, Low-Oil Poha Rs138 and Ragi Dosa Rs134 are priced above Paneer Roll (Rs122) and Moong Dal Khichdi (Rs120); Sprout & Peanut Salad (Rs129) is above Sprouts & Paneer Bowl (Rs112). Chai, chaas and the fruit bowl leave the kitchen only about Rs12-14 each.