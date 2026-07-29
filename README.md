# TubeAI Studio

## Setup

1. Copy `.env.example` to `.env`:
   ```bash
   cp .env.example .env
   ```
2. Edit `.env` and add your real Anthropic key:
   ```
   ANTHROPIC_API_KEY=sk-ant-...
   ```
   Get one at https://console.anthropic.com/settings/keys
3. Install and run:
   ```bash
   npm install
   npm run dev
   ```

This starts **two** processes together:
- Vite dev server (the React app) → http://localhost:5173
- A small Express proxy (`server/index.js`) → http://localhost:3001

Open http://localhost:5173 — the app's `/api/claude` calls are forwarded by
Vite to the Express proxy, which attaches your API key server-side and
forwards to Anthropic.

## Why a proxy, and why not `VITE_ANTHROPIC_API_KEY`?

Anything prefixed `VITE_` gets compiled directly into the browser-visible
JavaScript bundle — anyone could open devtools and read it out. API keys
should never ship to the browser. This project instead keeps the key in a
plain (non-`VITE_`) server-side `.env` var, read only by `server/index.js`,
which the browser never sees directly.

This mirrors how it works inside a Claude.ai artifact, where Anthropic's own
infrastructure proxies and authenticates the request for you — `server/index.js`
is just doing that same job on your machine.

## Notes

- The "OpenAI Active" badge in the header is decorative — no code in this
  app currently calls the OpenAI API. `VITE_OPENAI_API_KEY` isn't used.
- To deploy this for real users (not just local dev), deploy `server/`
  as a real backend (e.g. on a server or serverless function) with the
  key set as a platform secret, and point the frontend's `/api/claude`
  fetch at that deployed URL.

## Deploying on Vercel

This project now includes `api/claude.js`, a Vercel serverless function that
does the same job as `server/index.js` but in Vercel's format (one file per
route, no long-running process).

1. Push this project to a Git repo (GitHub/GitLab/Bitbucket), or deploy
   directly from this folder with the Vercel CLI:
   ```bash
   npm install -g vercel
   vercel
   ```
   Follow the prompts (link/create a project, accept the detected Vite
   framework preset).

2. **Set your API key as a real environment variable** — not in code, not
   `VITE_`-prefixed:
   ```bash
   vercel env add ANTHROPIC_API_KEY
   ```
   (or Project → Settings → Environment Variables in the Vercel dashboard).
   Paste your key when prompted, and select the environments (Production/
   Preview/Development) it applies to.

3. Deploy to production:
   ```bash
   vercel --prod
   ```

Vercel will build the Vite frontend as static assets and deploy
`api/claude.js` as a serverless function at `/api/claude` — matching the
path the frontend already calls, so no frontend code changes are needed.

**Local dev with Vercel's own dev server** (serves frontend + `api/`
together, closest to how it behaves in production):
```bash
vercel dev
```
This replaces the need for `npm run dev` / `server/index.js` — Vercel CLI
picks up `ANTHROPIC_API_KEY` from a local `.env` automatically. The
`server/index.js` + Express setup is still there as a non-Vercel fallback
if you ever host this elsewhere.

## Firebase (auth + user data)

Auth and per-user data (saved generations) run on Firebase.

### 1. Create a Firebase project
1. Go to https://console.firebase.google.com → Add project.
2. Once created: **Build → Authentication → Get started** → enable
   **Email/Password** and **Google** sign-in providers.
3. **Build → Firestore Database → Create database** (start in production
   mode — the included `firestore.rules` will lock it down properly).

### 2. Get your web config
Project Settings (gear icon) → General → "Your apps" → Add app → Web (</>) .
Copy the `firebaseConfig` values into your `.env`:
```
VITE_FIREBASE_API_KEY=...
VITE_FIREBASE_AUTH_DOMAIN=...
VITE_FIREBASE_PROJECT_ID=...
VITE_FIREBASE_STORAGE_BUCKET=...
VITE_FIREBASE_MESSAGING_SENDER_ID=...
VITE_FIREBASE_APP_ID=...
```
These `VITE_` values are **not secret** — Firebase's web config is meant to
be public. The real security boundary is `firestore.rules`, which restricts
every user to reading/writing only their own `users/{uid}/...` data.

### 3. Deploy the security rules
```bash
npm install -g firebase-tools
firebase login
firebase init firestore   # point it at this project, use existing firestore.rules
firebase deploy --only firestore:rules
```

### 4. Add your production domains to Firebase Auth
Authentication → Settings → Authorized domains → add `tubeai.pro`,
`app.tubeai.pro`, `studio.tubeai.pro` (and any Vercel preview domains you use),
or Google sign-in popups will be blocked on those domains.

### 5. On Vercel
Add the same `VITE_FIREBASE_*` values as environment variables in
Project Settings → Environment Variables (Production + Preview), same as
`ANTHROPIC_API_KEY`.

### What's wired up
- Email/password sign up, sign in, and Google sign-in (`src/TubeAI-Studio.jsx` `Auth` component)
- Real session state via `onAuthStateChanged` (in `App()`)
- A **Save** button now appears on every generated output — writes to
  `users/{uid}/generations` in Firestore (see `src/lib/generations.js`)
- Sign out calls Firebase's real `signOut`

### Not yet wired up (future work if you want it)
- No UI yet to browse/reload saved generations (data is being saved, just no
  "history" screen built for it yet — `subscribeRecentGenerations` in
  `src/lib/generations.js` is ready to use for that)
- `plan: "Pro"` is currently hardcoded after login — a real plan would need
  its own `users/{uid}` document and (for paid plans) a billing integration

## Payments: Stripe + Razorpay

Subscription billing runs through Vercel serverless functions
(`api/stripe/*`, `api/razorpay/*`), matching the pattern already used for
`api/claude.js`. **Subscription status is only ever written server-side**
by webhook handlers using the Firebase Admin SDK — the client can read its
own status but `firestore.rules` blocks it from writing that field
directly (see the `billing` rules), so nobody can grant themselves "Pro"
by editing client-side state.

### Stripe setup
1. https://dashboard.stripe.com → create a **Product** (e.g. "Pro") with a
   recurring monthly **Price** → copy its `price_...` ID into
   `STRIPE_PRICE_ID_PRO_MONTHLY`.
2. Developers → API keys → copy the secret key into `STRIPE_SECRET_KEY`.
3. Developers → Webhooks → Add endpoint:
   - URL: `https://studio.tubeai.pro/api/stripe/webhook`
   - Events: `checkout.session.completed`, `customer.subscription.updated`,
     `customer.subscription.deleted`
   - Copy the signing secret into `STRIPE_WEBHOOK_SECRET`.
4. Set `PUBLIC_APP_URL` to your real deployed URL (used for Checkout
   success/cancel redirects).

### Razorpay setup
1. https://dashboard.razorpay.com → Account & Settings → API Keys →
   generate keys → `RAZORPAY_KEY_ID` / `RAZORPAY_KEY_SECRET`.
2. Subscriptions → Plans → create a monthly plan → copy its `plan_...` ID
   into `RAZORPAY_PLAN_ID_PRO_MONTHLY`. (If you skip this, the app falls
   back to a one-time order instead of a recurring subscription.)
3. Settings → Webhooks → Add:
   - URL: `https://studio.tubeai.pro/api/razorpay/webhook`
   - Events: `subscription.activated`, `subscription.charged`,
     `subscription.cancelled`, `subscription.halted`, `subscription.pending`
   - Copy the webhook secret into `RAZORPAY_WEBHOOK_SECRET`.

### Firebase Admin SDK (needed for both providers' webhooks)
1. Firebase Console → Project Settings → Service accounts → **Generate new
   private key** → downloads a JSON file.
2. Paste its full contents into `FIREBASE_SERVICE_ACCOUNT_KEY` as one line
   (or base64-encode it first if your host doesn't handle multi-line env
   vars well — `lib/firebaseAdmin.js` accepts either form).
3. **Never commit this file or put it in a `VITE_` var** — unlike the
   Firebase web config, this key has full admin access to your database
   and must stay server-side only.

### On Vercel
Add all of the above (`STRIPE_*`, `RAZORPAY_*`, `FIREBASE_SERVICE_ACCOUNT_KEY`,
`PUBLIC_APP_URL`) as environment variables in Project Settings →
Environment Variables, same as the other secrets.

### What's wired up
- `Billing` view in the app (sidebar → Account → Billing) shows current
  plan and lets the user pay with either provider
- Stripe: hosted Checkout → webhook confirms and activates the plan
- Razorpay: Checkout.js widget (subscription or one-time order fallback) →
  webhook (or signature-verified callback for one-time orders) activates
  the plan
- Both write to the same place: `users/{uid}/billing/subscription`

### Not yet wired up (future work)
- No "Manage/Cancel subscription" button yet (Stripe Customer Portal and
  Razorpay's cancel-subscription API would both be quick additions)
- No plan gating yet — Pro features aren't actually restricted for free
  users anywhere in the UI; `Billing` just tracks/displays status
- `server/index.js` (the Express fallback) only proxies Claude — the
  payment endpoints currently exist as Vercel functions only
