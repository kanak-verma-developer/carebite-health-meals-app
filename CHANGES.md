# CareBite - business rules update

Meal prices: unchanged (menu.json / meals.json identical to before).

- Delivery: Rs29 below Rs299 food subtotal, FREE from Rs299.
- CareCoins: 1 coin = Rs1. Earn 5 coins per Rs100 food subtotal (floor), credited only when the order is DELIVERED.
- Redeem: max 5% of food subtotal, never below Rs10 payable, never when it would make the order loss-making, not combined with a coupon.
- Coupons: amount is a cap; lowered automatically if the order would lose money (WELCOME20 now needs Rs299).
- First delivered order: +25 coins. Review: +5 coins, once per order.
- Referral: code saved as pending; after the friend's first DELIVERED order referrer +50, friend +25. One reward per friend, no self-referral.
- Shared rules live in backend/econ.js (same copy is embedded in public/index.html). Edit the R object to change numbers.
- Admin > Rules: edit delivery fee, free-delivery limit, coin earn/redeem %, minimum payable, referral/review/first-order rewards (saved on server, validated; meal prices are never touched).
- CareCoin wallet screen (Profile menu) with balance, rules and full history (earned, used, restored on cancel, bonuses).
- Cancel/reject restores used coins and logs it.
- Support tickets (Help > Raise a support ticket): 11 issue types, ticket ids, OPEN status, auto-reply for delivery delay. Demo: stored on the device.
- Speaker (voice replies) toggle in Help & Support: reads toasts and order updates, off by default.
- Not done: distance-based delivery slabs, ticket status updates by a support team (needs backend), refund status stages, coin reversal for refunds after delivery.

## Smarter features (this pass)
- On-device recommender (public/index.html, cbRank): ranks meals by diet-profile fit, recency-weighted order history, item co-purchase similarity, rating, and a small (7%) margin nudge. Allergy/preference filters run first, so health safety is never traded for margin.
- Home "Picked for your diet" now uses the ranking. Cart shows 3 smart add-ons that cross the free-delivery limit (better for the customer and for CareBite).
- AI Meal Helper chat: live answers for delivery fee, coupons, plans, recommendations; health questions get the no-diagnosis reply.
- Plan members get free delivery from Rs99 food total (tiny orders would lose money); Admin > Rules shows a break-even check for each subscription plan.
- docs/PRICE_PHOTO_CHECK.md: price + photo verification report.

## Task 6 - allergies, customization, kitchen ticket, no prescription upload
- Removed the doctor prescription / diet-plan file upload (screen, functions, strings, stored fields; the server also drops `dietFile`/`dietFileData`). Screen is now "Diet & allergies".
- Clear "You get exactly what you order" disclaimer on cart, payment and meal pages (not medical advice, no prescriptions checked, home kitchens may have allergen traces).
- Allergies: required answer before ordering (pick allergies or "I have none"); matching dishes cannot be added; checks declared allergens + ingredients + free-text items; safe alternatives with one-tap swap; server re-checks every order (also uses the saved profile, so it cannot be bypassed).
- Recommendations in cart ("Recommended for you") use diet + allergies.
- Customization: per-dish chips (less oil, less salt, ...) + 150-letter note, order note for kitchen (200 letters). Stored with the order, shown to customer.
- Kitchen panel: full ticket per order (allergy alert first, checklist of dishes, customizations highlighted, note, Print slip) for new and in-progress orders.
- Fix: in server mode the customer could "edit quantity" locally but the kitchen never got it; now it says to cancel and re-order.
- Quantity change after ordering: customer can change quantities until the order is Packed (no cancel and re-order). Server `POST /api/orders/:id/edit` re-prices the order, keeps stock in sync, partial-refunds online orders when the total drops (extra on online orders is paid as cash on delivery). Kitchen sees an "UPDATED ORDER" ticket with what changed and picks extra time (+0/5/10/15/20 min) via `ack_edit`; the customer sees it on tracking.

## Voice ordering + AI recommendations (v2)
- Voice (public/voice-engine.js, rewritten): understands "2 khichdi aur ek soup", Hindi/Devanagari/Hinglish spellings, small mistakes (kichdi, khichadi), qty before/after the dish, up to 20; picks the best-suited dish when several match (e.g. 6 khichdi) and shows "Did you mean" chips; qty +/- and remove before adding; allergy-matching dishes are blocked with safe alternatives; need-based requests ("sugar ke liye halka khana", "under 100", "bhook lagi hai") give suggestions with reasons; live text while speaking; clear messages for blocked mic / no speech / no internet / unsupported browser; spoken read-back (can be muted); typed fallback.
- Recommender (public/recommend.js, new, loaded after the app): one explainable ranking for Home, Cart, AI Meal Helper, Chat and Voice. Hard rules: allergy, stock, veg/non-veg. Scores: diet/condition fit and nutrition safety (diabetic, heart, kidney, liver, recovery, senior), what was asked (Hindi/Hinglish), budget, light/heavy/mild, time of day, order history, what goes with the cart, rating. Each pick shows reasons ("Fits your Soft diet", "Under Rs 100", "You ordered this before", "Free from dairy").
- Server chat (backend/ai.js): candidate list now also uses profile condition/notes, time of day, price cap and light requests; 8 candidates instead of 6.


## v1.0.0 demo-ready release
- Fix: tracking screen showed "UPI" for cash-on-delivery orders.
- New: automated tests (`npm test`, 54 checks incl. allergy-safety of ML).
- New: ML recommender + intent classifier, `/api/ml/*`, Home "Smart picks" and Meal "Customers also like".
- New: `.env` for local demo, `START-DEMO.bat`, `start-demo.sh`, `DEMO-GUIDE.md`, `docs/ML_REPORT.md`.
