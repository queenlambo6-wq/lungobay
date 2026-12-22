# Lungobay — Cameroon Music & Beats Platform (Powered by Fapshi MoMo Gateway)

Full-stack music discovery, lossless audio streaming, beat licensing marketplace, and Creator Studio built with **React + Vite + Tailwind + Express + SQLite (`node:sqlite`)** and integrated with the **Fapshi Mobile Money Gateway** (MTN MoMo & Orange Money in Cameroon).

## What's Included

- **Real Fapshi Payment Collections (`server/fapshi.ts`)**:
  - **Direct Pay (`POST /direct-pay`)**: Instant USSD MoMo push to MTN MoMo (`mobile money`) and Orange Money (`orange money`).
  - **Hosted Checkout (`POST /initiate-pay`)**: Official Fapshi checkout link with automatic callback verification (`?fapshi_tx=...`).
  - **Live Status Verification (`GET /payment-status/:transId`)** and **Webhook Receiver (`POST /api/webhooks/fapshi`)** with `x-wh-secret` validation and idempotent 90/10 artist royalty settlement.
- **Real Fapshi Creator Payouts (`POST /payout` + `GET /balance`)**:
  - Separate Payout Service credentials (as required by Fapshi).
  - Atomic wallet balance reservation & rollback on API failure to prevent duplicate payouts.
  - Enforces Fapshi's 100 – 500,000 XAF payout limits.
- **Persistent SQLite Database (`data/lungobay.db`)**:
  - Users, HTTP-only session auth (`scrypt` password hashing), tracks/beats catalog, EPs, Fapshi transactions ledger, verified entitlements, and payouts ledger.
- **Real File Uploads & Verified Downloads**:
  - Artists & producers can upload real MP3/WAV master audio files (up to 50 MB) and cover art into `uploads/`.
  - Lossless track downloads (`/api/tracks/:id/download`) and license receipts (`/api/purchases/:id/receipt`) are strictly gated by verified Fapshi payment entitlements on the server.

## Quick Start

1. **Install dependencies**:
   ```bash
   npm install
   ```

2. **Configure Fapshi credentials**:
   Copy `.env.example` to `.env` and fill in your Fapshi Sandbox or Live API keys:
   ```bash
   cp .env.example .env
   ```
   ```env
   PORT=3000
   APP_URL="http://localhost:3000"
   FAPSHI_ENV="sandbox" # change to "live" for production

   # Fapshi Collection Service (https://dashboard.fapshi.com)
   FAPSHI_COLLECTION_APIUSER="your_collection_apiuser"
   FAPSHI_COLLECTION_APIKEY="your_collection_apikey"

   # Fapshi Payout Service (separate service on Fapshi Dashboard)
   FAPSHI_PAYOUT_APIUSER="your_payout_apiuser"
   FAPSHI_PAYOUT_APIKEY="your_payout_apikey"

   # Optional static webhook secret (matches x-wh-secret header)
   FAPSHI_WEBHOOK_SECRET="your_webhook_secret"
   ```

3. **Run in development** (Express API + Vite frontend on one port):
   ```bash
   npm run dev
   ```
   Open `http://localhost:3000`.

4. **Build & run for production**:
   ```bash
   npm run build
   NODE_ENV=production npm start
   ```

## Testing with Fapshi Sandbox

When `FAPSHI_ENV="sandbox"`, Lungobay calls `https://sandbox.fapshi.com` directly. Use Fapshi's official sandbox phone numbers:
- **MTN MoMo Success**: `670000000` (Failure: `670000001`)
- **Orange Money Success**: `690000000` (Failure: `690000001`)

## Going Live with Fapshi

1. Create a **Live Collection Service** and a separate **Live Payout Service** on [dashboard.fapshi.com](https://dashboard.fapshi.com).
2. Configure your webhook URL to `https://your-domain.com/api/webhooks/fapshi` and set `FAPSHI_WEBHOOK_SECRET`.
3. **Direct Pay & Payouts in Live Mode**: Fapshi disables `POST /direct-pay` and `POST /payout` by default on new Live services. Hosted Checkout (`Fapshi Web` tab) works immediately in Live mode; to unlock Direct Pay and Payouts, test in Sandbox and email `support@fapshi.com` with your Live `apiuser` (never share your `apikey`).

## Seeded Demo Creator Account
- **Email**: `locko@lungobay.cm`
- **Password**: `lungobay2026`
