# Morrow Studio

A local-first MERN starter for building AI assets from business knowledge. It is an original implementation inspired by publicly described product concepts; it does not use FormWise branding or assets.

## Requirements

- Node.js 20.19+ or 22.12+
- npm
- MongoDB running locally, or a MongoDB Atlas connection string
- An OpenAI-compatible API key to run Flows and Agents

## Setup

1. Copy `server/.env.example` to `server/.env` if you have not already created the file.
2. Set `MONGODB_URI` and replace `JWT_SECRET` with a long random value.
3. Add your provider settings to `server/.env`:

   ```env
   AI_API_KEY=your-provider-key
   AI_BASE_URL=https://api.openai.com/v1
   AI_MODEL=gpt-4o-mini
   ```

   `AI_BASE_URL` should be the provider API base URL (without `/chat/completions`). Keep the key only on the server and never commit or share the `.env` file. Other OpenAI-compatible providers may use a different base URL and model.

4. From the project folder, install dependencies and start both apps:

   ```powershell
   npm install
   npm run dev
   ```

5. Open the Vite URL printed in the terminal (usually <http://localhost:5173>). The API usually runs on <http://localhost:5000>. If the app is already running, `npm run dev` detects it instead of launching a duplicate server.

The client uses Vite's `/api` development proxy to reach Express.

## Selling Suites with Stripe Connect

Paid Suite sales are optional. To enable them, create a Stripe platform account and enable Stripe Connect for your platform. In `server/.env`, add your **test-mode** platform secret key and set the country where your connected sellers are registered:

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

Set `ADMIN_EMAIL` in `server/.env` to the email address that should administer this local instance. Register that address, or sign out and sign back in if it is already registered. The server promotes only that configured email to the `admin` role. Admins can view account and asset totals, change user roles, and suspend/reactivate accounts.

## Included features

- Email/password registration and login with bcrypt password hashes and HTTP-only JWT session cookies
- User workspace with data scoped to the signed-in account
- Knowledgebases with pasted text and `.txt`, `.md`, `.csv`, selectable-text `.pdf`, and `.xlsx` source import (10 MB upload cap; `.xlsx` archives are limited to 20 MB expanded XML; 500,000 extracted characters per source; 8 MB total extracted text per knowledgebase)
- SmartForm Flows with sequential questions, ordered AI prompt steps, prior-step outputs, and optional knowledgebase context
- Copilot Flows with multi-turn chat history, configurable conversation starters, and an input placeholder
- Configurable Agents with a chat playground and optional knowledgebase context
- Branded Suites that bundle SmartForms, Copilots, and Agents behind free access, one-time purchases, or subscriptions
- Stripe Connect creator onboarding, destination-charge Checkout, webhook-driven buyer access, and subscription management
- Customer purchase library with links to purchased Suites
- Creator sales dashboard with purchaser details and consent-disclosed Suite activity logs
- Run history with provider token usage when returned by the provider
- Admin console for local account management and instance-level totals
- Responsive layout for desktop and mobile

## Current MVP limits

This is a local development MVP, not a production-ready SaaS. SmartForm currently uses ordered text questions, not conditional branches or rich input types. PDF uploads must contain selectable text; scanned PDFs need OCR. Legacy `.xls`, DOCX, URL crawling, vector search, streaming, and external integrations (including HighLevel) are not implemented. Stripe Connect and Checkout are implemented, but real charges require a Stripe platform account with Connect enabled, seller onboarding, correct country configuration, and a live webhook. With destination charges, the platform is the settlement merchant and bears Stripe processing fees, refunds, and chargebacks; review Stripe's country and settlement rules for your account before enabling live charges. This MVP does not provide tax handling, invoices, dispute workflows, refund controls, seller analytics, or production fraud prevention; full-refund webhooks revoke one-time access. Before public deployment, add production-grade rate limits, CSRF protections, secure secret management, authorization review, payment/refund policy handling, and monitoring.
