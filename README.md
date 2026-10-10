# CareBite Platform
Quick start: see **DEMO-GUIDE.md** (`START-DEMO.bat` on Windows). Tests: `cd backend && npm test`.

## Machine learning
Hybrid meal recommender + Hinglish intent classifier in `backend/ml/` (endpoints `/api/ml/*`, UI: Home "Smart picks", Meal "Customers also like"). Safety filters (allergy/stock/veg) are applied server-side. Report with honest metrics: `docs/ML_REPORT.md`.

# CareBite — setup
1. `cd backend && npm install && cp .env.example .env` — fill JWT_SECRET, ADMIN_PASSWORD, Razorpay keys.
2. `npm start` → open http://localhost:3000 (server also serves `public/`). Deploy behind HTTPS (Render/Railway/VPS + Nginx/Caddy).
3. Razorpay webhook: point to `https://YOUR-DOMAIN/api/pay/webhook`, event `payment.captured`, put the secret in RAZORPAY_WEBHOOK_SECRET.
4. Push: set FIREBASE_SERVICE_ACCOUNT (one-line JSON), FIREBASE_WEB_CONFIG (one-line JSON), FIREBASE_VAPID_KEY.
5. SMS OTP: set SMS_WEBHOOK_URL (your MSG91/Twilio relay receiving {phone,message}); without it OTP prints in server log (dev only).
6. Photos: `public/assets/meals/<mealId>.jpg`, `public/assets/cats/<key>.png` (liver, senior, kids ...), `public/assets/order-success.png`. Fallbacks are used automatically.
7. Back up `backend/carebite.db` regularly. SEED_DEMO=1 creates demo accounts (never in production).
Without the server the app still runs in old demo mode.

## Money model (demo assumptions — see backend/econ.js)
- 1 delivered order = 1 CareBite Coin = ₹10. Coins are earned only on delivered orders (cancelled/rejected = 0). No expiry.
- Use max 1 coin/order, only on food orders of ₹199+, and at most 10% of the food subtotal. Never on delivery/packaging.
- Delivery fee by food subtotal: ₹60-99 = ₹45, ₹100-199 = ₹39, ₹200-298 = ₹29, ₹299+ = FREE. No dish is priced below ₹60 (`MIN_DISH_PRICE` in econ.js, enforced on the server). Basic packaging is included (₹8/unit allowance in the kitchen calculation).
- Platform commission 15%, rider cost ₹25, payment fee 2% (online only). These are illustrative, not real rates.
- Per-product fields in `backend/econ.js`: sellingPrice, ingredientCost, packagingCost, commissionRate, estimatedWaste. Kitchen earning is computed automatically.
- Coin/coupon discounts are CareBite-funded: they reduce CareBite's contribution, never the kitchen's earning.
- Customers see their bill; kitchens see "Estimated Kitchen Earnings"; admin sees CareBite economics.
- Upgrading an older install: delete `backend/carebite.db` once (coin values changed from ₹1 to ₹10 per coin).

## AI Assistant (support + health & diet)
- Browser -> `POST /api/ai/chat` -> `backend/ai.js` -> `backend/aiService.js` -> AI provider. The key exists ONLY as `AI_API_KEY` in `backend/.env` (git-ignored). Never put it in `public/`.
- Setup: add `AI_API_KEY=...` to `backend/.env` (optional `AI_PROVIDER=anthropic|openai`, `AI_MODEL`, `AI_BASE_URL`). Without a key the app shows "AI support is temporarily unavailable" plus a support button — nothing crashes.
- Safety is enforced on the server: red-flag symptoms (EN/Hinglish/Hindi) return an emergency message with no AI call; "which medicine should I take" is answered with a fixed no-prescribing message; AI output that states a diagnosis or a % chance is replaced.
- Meals come only from `backend/meals.json` (same data as the app), pre-filtered for the user's allergies and current stock. The AI cannot invent menu items.
- Privacy: only the message, last 6 turns, allergies/diet type/doctor-plan note (and condition in health mode) and, in support mode, the last 3 orders (no phone/address/payment) go to the provider. Chats are not stored (memory only).
- Limits: 10 requests/min and 150/day per user, 800-character messages. `AI_RATE_PER_MIN` overrides the per-minute limit.
- Swap providers by editing only `aiService.js`; the frontend never changes.

## Food preferences & Android
- Care Profile (Doctor's diet plan) now has Food type (any / vegetarian / non-vegetarian) and Texture (any / soft / liquid). Vegetarian is a hard filter; texture only ranks meals. Allergies and the doctor's plan still come first. (The current menu is entirely vegetarian.)
- `android-wrapper/` is an untested Capacitor scaffold for an Android app — see its README. No secrets go into the APK.

## Subscriptions (server-side)
- Plans are bought through Razorpay and activated only after the server verifies the payment signature (`/api/sub/order` + `/api/pay/verify`). The server then applies free delivery and the plan % discount itself when pricing orders; browser-side edits are ignored.
- Auto-renew is disabled in server mode (a real auto-debit needs Razorpay Subscriptions/mandates). Plan purchase revenue is not included in the per-order "CareBite contribution" figure.

## Food photos
- `public/assets/meals/<mealId>.jpg` (800px) and `public/assets/meals/thumb/<mealId>.jpg` (360px, used on lists) exist for all 72 built-in meals.
- `public/assets/cover.jpg` is the onboarding photo. Category tiles use a representative meal photo (`CAT_PHOTO` in `public/index.html`).
- Empty cart / empty orders screens now show food photos.

## Kitchen-added meals (server mode only)
- Kitchen Owner: Menu & Stock > Add new meal (name, price, nutrition, diet tags, allergens, description, ingredients, photo).
- Admin: Approvals > "Meals waiting for approval" > Approve / Reject. Only approved meals appear for customers, the server order checks and the AI assistant.
- Photos are saved to `public/assets/meals/uploads/` (back this folder up on your server) and rows to the `custom_meals` table in `carebite.db`.
- New meals show "New" instead of a star rating until real reviews exist. Price/ingredient cost defaults for admin accounting: cost = 42% of price, packaging 8, commission 15%.
- Demo accounts on the login screen are hidden automatically when the server is running.

## AI Meal Helper (customer)
- Home: "AI Meal Helper" card and a floating "AI" button on Home, Search, Meal, Cart and Categories.
- Type or speak what you need (English, Hindi or Hinglish: "halka dinner", "sugar free naashta under 100", "soft food"). Results come only from meals in stock, never include your allergens, and follow your veg/non-veg choice and Care Profile.
- "Plan my day" builds breakfast, lunch, snack and dinner; "Change meals" swaps them; "Add all to cart" adds the plan. "Order again" re-adds your last order.
- Search with no result offers "Ask AI Meal Helper". In the AI chat, suggested meals have an "Add" button, "Track my order" is answered from your orders without AI, and "Plan my day" / "Order again" are quick actions.
- This part is rule-based on the real menu, so it needs no AI key and works offline. The AI chat (open questions, health mode) still needs `AI_API_KEY`.

## Your ad videos (customer Home)
- The Home screen shows a video card with a small "Ad" tag. It plays muted; tap it to watch full screen with sound and an "Order now" button.
- Two ads take turns: when one ends the next starts, and the ad that plays first changes every time the app is opened, so customers do not see the same ad again and again.
  - Ad 1: `public/assets/ad/carebite-ad.mp4` (your Gemini video, 20 s) with `poster.jpg`.
  - Ad 2: `public/assets/ad/carebite-ad2.mp4` (a 15 s slideshow with captions made from your meal photos) with `poster2.jpg`. Replace it with a second real video any time.
- Settings are in the last script of `public/index.html`: `ADS` (add or remove ads, change title/subtitle/button text/target screen) and `AD_ON=false` to switch all ads off.
- A video that is missing or cannot load is skipped. If none can load, the ad card hides itself.
- Keep each video under about 8 MB, MP4 (H.264), 16:9. Prompt ideas: `docs/ad_video_prompt.md`.

## Logo and illustrations
- New logo: `public/assets/logo.png` (transparent) and `public/assets/icon-512.png` (white rounded square, use it for the Android app icon and Play Store). The favicon uses it too.
- Cart (empty) bowl, Speak & order, Family CareCircle, Health Tracker and Medicine Reminders, Kitchen panel (chef) and Help/Admin (logo) now use your new illustrations. They have transparent backgrounds so they also look right in dark mode.
- Still the old illustrations: Doctor's diet, referral and empty notifications.

## Reviews, meal edit/remove, plan accounting (server mode)
- **Real ratings:** a meal's star rating is now the average of the ratings customers give to delivered orders containing it. Meals without any rating show "New". Meal detail shows up to 3 latest written reviews. (`GET /api/ratings`)
- **Kitchen:** Menu & Stock > Add new meal > "Your submitted meals": Edit (pending or rejected meals; saving sends it for approval again) and Remove (any of your meals). Live meals can only be changed by the admin.
- **Admin:** Approvals > "Live kitchen-added meals": Edit (goes live immediately) and Remove. A removed meal disappears for customers, stays visible in old orders, and cannot be restocked.
- **Plan accounting:** every plan purchase is logged (`sub_log` table). Admin dashboard shows plans sold, active plans, plan revenue, payment fees, discounts given on orders and plan net.
- **Hindi:** the AI Meal Helper now speaks Hindi and also understands Hindi words such as "हल्का डिनर", "शुगर के लिए", "नरम खाना".
- **Ad video** compressed to 2.7 MB.

## Android app
See `APP_BUILD.md` (step by step, includes a GitHub workflow that builds the APK for you). The older "thin shell" notes in `android-wrapper/README.md` are replaced by it.
Server changes for the app: CORS allows the app origin (`https://localhost`) plus anything in `CORS_ORIGIN` (comma separated), and `DELETE /api/account` lets users delete their account (Google Play requirement). `public/privacy.html` and `public/terms.html` are public pages for the Play Console (draft text, have it reviewed).

## Security and data safety (read before going live)
- **Required in `backend/.env`:** `NODE_ENV=production`, a long random `JWT_SECRET` (24+ chars; the server refuses to start with a weak one), `ADMIN_PASSWORD` (10+ chars). See `.env.example`.
- **Where data lives:** set `DATA_DIR` (database) and `UPLOAD_DIR` (meal photos) to a persistent disk. Use HTTPS only.
- **Backups:** automatic every 6 hours (`BACKUP_HOURS`) into `DATA_DIR/backups` (keeps the last 20). Set `BACKUP_PASSPHRASE` to encrypt them (keep that passphrase safe). Manual: `npm run backup`. Restore: stop the server, `node restore.js backups/<file>`, start the server. Also copy `backups/` and `uploads/` off the server regularly.
- **Passwords:** bcrypt (cost 12), 8-72 chars with letters and a number, common passwords refused. 5 wrong logins lock that number for 15 minutes. Changing or resetting a password logs out all other devices.
- **Sign-up verification:** with `SMS_WEBHOOK_URL` set, new users must enter an SMS OTP (turns on automatically; `SIGNUP_OTP=0/1` to force). OTP requests are limited to 3 per hour per number.
- **Payments:** the amount is always calculated on the server; Razorpay signatures are checked (constant-time); the webhook is signature-checked and safe to replay; a payment can never create two orders. Cash on delivery: max Rs 2000 (`COD_MAX`) and 3 open cash orders per customer.
- **Privacy:** customers only receive their own data; kitchens get names only for orders they see; doctors get no order data; the kitchens list needs login; Delete my account removes personal data (orders stay without name/address for accounting).
- **Headers:** CSP, nosniff, frame protection, HSTS (on HTTPS), no-store on API responses.
- **Health check for uptime monitors:** `GET /api/health`.
