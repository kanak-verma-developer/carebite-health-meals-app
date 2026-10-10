# CareBite Platform - Demo Guide

## Run (2 minutes)
1. Install Node.js LTS (https://nodejs.org), v18 or newer.
2. Windows: double-click `START-DEMO.bat`. Mac/Linux: `./start-demo.sh`.
   (Manual: `cd backend && npm install && npm start`.)
3. Open http://localhost:3000 - best viewed in a phone-size window (Chrome DevTools > device toolbar).

## Demo accounts
| Role | Mobile | Password |
|---|---|---|
| Customer | 9876543210 | Care@1234 |
| Kitchen owner | 9876500001 | Kitchen@1234 |
| Delivery partner | 9876500004 | Rider@1234 |
| Admin | 9876500003 | CareBite@Admin2026 |

## Suggested 5-minute walkthrough
1. **Customer:** log in. Home shows "Picked for your diet" and ML-powered **Smart picks for you** (with reasons).
2. Open a meal: see nutrition, allergens and **Customers also like** (ML similar dishes).
3. Add to cart, choose "I have none" for allergies (or add one - matching dishes are blocked), add an address, choose **Cash on delivery**, place the order.
4. **Kitchen** (second browser/profile): accept the order, move it to Packed.
5. **Rider:** pick up, then mark delivered. **Customer** receives CareCoins.
6. **Admin:** dashboard, economics, Rules, approvals.
7. Try **AI Meal Helper** ("sugar free naashta under 100") and **Speak & order** ("2 khichdi aur ek soup").

Online payments (Razorpay), SMS OTP, push notifications and the cloud AI chat need your own keys in `backend/.env`; without them the app shows a clear message and everything else keeps working. Cash on delivery works out of the box.

## Checks
- `cd backend && npm test` - 54 automated API/security/ML checks (uses a temporary database).
- `npm run ml:eval` - re-trains and evaluates the ML models, rewrites `docs/ML_REPORT.md`.

## Machine learning (no extra services needed)
- **Recommender** (`backend/ml/recommender.js`): content similarity (TF-IDF + diet tags + nutrition) + collaborative filtering from real orders + diet-profile match + diversity. Allergy, stock and veg rules are enforced server-side and can never be overridden by the model.
- **Intent classifier** (`backend/ml/intent.js`): Naive Bayes on word and character n-grams for English/Hindi/Hinglish.
- Honest accuracy numbers and limits: `docs/ML_REPORT.md`.

## Before going live
Set `NODE_ENV=production`, a long random `JWT_SECRET`, a strong `ADMIN_PASSWORD`, `SEED_DEMO=0`, HTTPS, persistent `DATA_DIR`, and your Razorpay/Firebase/SMS/AI keys. Have `public/privacy.html` and `terms.html` reviewed by a lawyer. Full list: `README.md`.
