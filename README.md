# Morrow Studio

A local-first MERN starter for building AI assets from business knowledge. It is an original implementation inspired by publicly described product concepts; it does not use FormWise branding or assets.

## Requirements

- Node.js 20.19+ or 22.12+
- npm
- MongoDB running locally, or a MongoDB Atlas connection string
- Stripe credentials if enabling marketplace or Morrow subscription billing
- Optional personal OpenAI keys; the app-wide `AI_API_KEY` supports the free monthly allowance for workspace tools and active Morrow subscribers

## Setup

1. Copy `server/.env.example` to `server/.env` if you have not already created the file.
2. Set `MONGODB_URI` and replace `JWT_SECRET` with a long random value.
3. Generate a 32-byte encryption secret for creator API keys and add it, plus optional shared-provider settings, to `server/.env`:

   ```env
   AI_API_KEY=your-app-wide-fallback-key
   AI_KEY_ENCRYPTION_KEY=your-generated-base64-secret
   AI_BASE_URL=https://api.openai.com/v1
   AI_MODEL=gpt-4o-mini
   ```

   Generate the encryption secret in PowerShell with `node -e "console.log(require('crypto').randomBytes(32).toString('base64'))"`. Keep this value stable: changing it makes previously saved creator keys unreadable. Users can save personal OpenAI keys under **Workspace → OpenAI API key**; keys are checked against the configured provider and encrypted on the server. If model listing is restricted, validation sends a one-token test request that may incur a tiny provider charge. Personal keys are always tried first. Without a personal key, users get the configured monthly free shared-key allowance for their own Flows and Agents; Morrow subscribers can also use the app-wide key for Suite selling and buyer runs. `AI_BASE_URL` is the OpenAI-compatible API base URL (without `/chat/completions`), and `AI_MODEL` selects the model used for runs. Never commit or share `.env`. For a hosted deployment, set both keys in the server's environment settings and preserve `AI_KEY_ENCRYPTION_KEY` across restarts and deployments.

4. Morrow subscription defaults are configurable in `server/.env`: `$10/month` includes `100,000` shared-key tokens; a `$5` top-up adds `50,000` tokens. These counts include prompt and completion tokens. Free accounts get `10,000` shared-key tokens per calendar month (`FREE_AI_MONTHLY_TOKENS`) for their own Flows and Agents, can create up to 10 Flows and Agents combined, and can continue using their personal key. An active Morrow subscription removes that creation limit and allows paid Suite selling; buying a creator's paid Suite remains a separate purchase.

5. From the project folder, install dependencies and start both apps:

   ```powershell
   npm install
   npm run dev
   ```

6. Open the Vite URL printed in the terminal (usually <http://localhost:5173>). The API usually runs on <http://localhost:5000>. If the app is already running, `npm run dev` detects it instead of launching a duplicate server.

The client uses Vite's `/api` development proxy to reach Express.

## Deploy on Vercel

This repository is configured as one Vercel project: the Vite client is built into `client/dist`, and requests under `/api` are handled by an Express function. The API reuses a cached MongoDB connection between function invocations.

1. Create a MongoDB Atlas database and copy its connection string. A local `127.0.0.1` MongoDB URI cannot be reached from Vercel. Configure Atlas network access for Vercel's outbound connections, preferably with static egress IPs where available; if you use Atlas's `0.0.0.0/0` allowlist, use a strong database password and a least-privilege database user.
2. Import `Pritpal-01/Mern-Project` in Vercel. Keep the **Root Directory** at the repository root. The build command and output directory are configured in `vercel.json`; Vercel should install dependencies from the root `package-lock.json`.
3. Add these environment variables in the Vercel project settings for the environments you intend to deploy:

   - `MONGODB_URI`: the MongoDB Atlas connection string
   - `JWT_SECRET`: a long, randomly generated secret
   - `CLIENT_ORIGIN`: the exact HTTPS origin shown for your Vercel deployment, with no trailing slash
   - `ADMIN_EMAIL`: the email address to promote when that user registers
   - `AI_KEY_ENCRYPTION_KEY`: a stable 32-byte base64 secret; keep it backed up and unchanged so saved personal keys remain decryptable
   - `AI_API_KEY`: optional app-wide OpenAI-compatible API key
   - `AI_BASE_URL` and `AI_MODEL`: optional provider URL and model overrides
   - `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET`, `STRIPE_CONNECT_COUNTRY`, and `STRIPE_PLATFORM_FEE_PERCENT`: set these only when enabling Stripe

   Generate secrets locally without sharing them: `node -e "console.log(require('crypto').randomBytes(32).toString('base64'))"`. Do not put production credentials in Git or in `vercel.json`.
4. Deploy, then check `https://<your-domain>/api/health`. Register using the configured `ADMIN_EMAIL` to create the first administrator.
5. To enable Stripe, configure the platform's webhook URL as `https://<your-domain>/api/billing/webhook` and add its signing secret as `STRIPE_WEBHOOK_SECRET`. Use Stripe test-mode credentials while validating checkout and webhook behavior.

Vercel Functions accept request bodies up to 4.5 MB by default, while the app's upload parser allows files up to 10 MB. To support larger uploads, enable Fluid Compute and the 20 MiB request-body beta as described in [Vercel's Function limits](https://vercel.com/docs/functions/limitations#request-body-size); otherwise uploads can be rejected before reaching Express. This MVP also lacks production-grade rate limiting and CSRF protections, so validate the deployment with test billing and complete a security review before exposing it broadly or enabling live payments.

## Selling Suites with Stripe Connect

Morrow plan subscriptions, AI token top-ups, and creator Suite sales use the Stripe platform account; Suite seller payouts still use Stripe Connect. To enable them, create a Stripe platform account and enable Stripe Connect for your platform. Paid Suites require the seller to have an active Morrow subscription. Buyer runs use the seller's personal OpenAI key when present; otherwise the seller's Morrow token allowance/top-ups are charged for use of the app-wide key. OpenAI usage on a personal key is billed directly to that creator. In `server/.env`, add your **test-mode** platform secret key and set the country where your connected sellers are registered:

```env
STRIPE_SECRET_KEY=sk_test_...
STRIPE_WEBHOOK_SECRET=whsec_...
STRIPE_CONNECT_COUNTRY=US
STRIPE_PLATFORM_FEE_PERCENT=10
```

`STRIPE_CONNECT_COUNTRY` is an ISO country code supported by your Stripe Connect platform. `STRIPE_PLATFORM_FEE_PERCENT` defaults to 10 and accepts 0–30. Do not share or commit secret keys. Each creator completes Stripe's hosted Express onboarding from **Workspace → Suites → Set up payouts** and can open Stripe Express for payout details. Create a Suite with one or more SmartForms/Copilots, choose free, one-time, or monthly/yearly pricing, publish it, and share its `/suite/:slug` link. New Suites default to one-time pricing; choose **Free access** explicitly to make a Suite available to any signed-in user. Public Suite pages show the product preview, but paid tools require an active purchase. Buyers sign in or register, complete Stripe Checkout, then use the tools on that Suite page. Before a paid tool runs, buyers must acknowledge that the creator can review their account identity, submitted prompts/form answers, and AI responses. Buyers can see their library under **My purchases** and manage subscriptions through Stripe's customer portal. Creators can open **Buyers & logs** from the workspace sidebar or an individual Suite to see completed purchasers and their associated run inputs and AI responses. Only runs made through a Suite after Suite-linked logging is installed appear in the creator view.

For local webhook testing, install and sign in to the Stripe CLI, then run this in another terminal:

```powershell
npx --yes @stripe/cli listen --events checkout.session.completed,checkout.session.async_payment_succeeded,checkout.session.async_payment_failed,checkout.session.expired,invoice.paid,invoice.payment_failed,customer.subscription.updated,customer.subscription.deleted,charge.refunded --forward-to http://localhost:5000/api/billing/webhook
```

Copy the printed `whsec_...` value into `STRIPE_WEBHOOK_SECRET` and restart the API. In Stripe test mode, use a test card such as `4242 4242 4242 4242` with any future expiry and CVC. For a deployed app, set `CLIENT_ORIGIN` to its HTTPS origin and configure a Stripe webhook at `/api/billing/webhook` for `checkout.session.completed`, `checkout.session.async_payment_succeeded`, `checkout.session.async_payment_failed`, `checkout.session.expired`, `invoice.paid`, `invoice.payment_failed`, `customer.subscription.updated`, `customer.subscription.deleted`, and `charge.refunded`.

## First administrator

Set `ADMIN_EMAIL` in `server/.env` to the email address that should administer this local instance. Register that address, or sign out and sign back in if it is already registered. The server promotes only that configured email to the `admin` role. Admins can view account and asset totals, open an account’s billing, asset, run, and Suite activity details, change user roles, and suspend/reactivate accounts.

## Included features

- Public landing page describing the platform, AI options, and account entry points
- Email/password registration and login with bcrypt password hashes and HTTP-only JWT session cookies
- User workspace with data scoped to the signed-in account
- Knowledgebases with pasted text and `.txt`, `.md`, `.csv`, selectable-text `.pdf`, and `.xlsx` source import (10 MB upload cap; `.xlsx` archives are limited to 20 MB expanded XML; 500,000 extracted characters per source; 8 MB total extracted text per knowledgebase)
- SmartForm Flows with sequential questions, ordered AI prompt steps, prior-step outputs, and optional knowledgebase context
- Copilot Flows with multi-turn chat history, configurable conversation starters, and an input placeholder
- Configurable Agents with a chat playground and optional knowledgebase context
- Branded Suites that bundle SmartForms, Copilots, and Agents behind free access, one-time purchases, or subscriptions
- Per-creator OpenAI keys encrypted at rest, monthly free shared-key tokens for personal workspace tools, and subscription-gated shared-key use for paid Suites
- Stripe Connect creator onboarding, destination-charge Checkout, webhook-driven buyer access, and subscription management
- Morrow $10 monthly plans, 100,000 shared-key token allowance, $5 / 50,000-token top-ups, free-tier asset limits, and paid Suite seller gating
- Customer purchase library with links to purchased Suites
- Creator sales dashboard with purchaser details and consent-disclosed Suite activity logs
- Run history with provider token usage when returned by the provider
- Admin console for account management, feature/configuration readiness, billing balances and statuses, marketplace purchases, and recent AI usage activity
- Responsive layout for desktop and mobile

## Current MVP limits

This is a local development MVP, not a production-ready SaaS. SmartForm currently uses ordered text questions, not conditional branches or rich input types. PDF uploads must contain selectable text; scanned PDFs need OCR. Legacy `.xls`, DOCX, URL crawling, vector search, streaming, and external integrations (including HighLevel) are not implemented. Stripe Connect and Checkout are implemented, but real charges require a Stripe platform account with Connect enabled, seller onboarding, correct country configuration, and a live webhook. With destination charges, the platform is the settlement merchant and bears Stripe processing fees, refunds, and chargebacks; review Stripe's country and settlement rules for your account before enabling live charges. This MVP does not provide tax handling, invoices, dispute workflows, refund controls, seller analytics, or production fraud prevention; full-refund webhooks revoke one-time access. Before public deployment, add production-grade rate limits, CSRF protections, secure secret management, authorization review, payment/refund policy handling, and monitoring.
