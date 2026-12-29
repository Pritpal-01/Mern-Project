import { Router } from "express";
import mongoose from "mongoose";
import Agent from "../models/Agent.js";
import Flow from "../models/Flow.js";
import Purchase from "../models/Purchase.js";
import RunLog from "../models/RunLog.js";
import Suite from "../models/Suite.js";
import User from "../models/User.js";
import { requireAuth } from "../middleware/requireAuth.js";
import { hasSuiteAccess } from "../services/marketAccess.js";
import {
  getAccountBilling,
  getMorrowPlanStatus,
  grantAiTokenTopUp,
  hasActiveMorrowPlan,
  isMorrowPlanActive,
  morrowBillingConfig,
  syncMorrowSubscription
} from "../services/morrowBilling.js";
import { subscriptionPurchaseStatus } from "../services/subscriptionStatus.js";
import { getStripe, stripeConfigured } from "../services/stripeClient.js";

const router = Router();
const origin = () => (process.env.CLIENT_ORIGIN || "http://localhost:5173").replace(/\/+$/, "");
const validId = (id) => mongoose.isValidObjectId(id);

function platformFeePercent() {
  const fee = Number(process.env.STRIPE_PLATFORM_FEE_PERCENT || 10);
  if (!Number.isFinite(fee) || fee < 0 || fee > 30) {
    const error = new Error("STRIPE_PLATFORM_FEE_PERCENT must be from 0 to 30.");
    error.status = 500;
    throw error;
  }
  return fee;
}

function stripeId(value) {
  return typeof value === "string" ? value : value?.id || "";
}

async function processMorrowCheckoutSession(stripe, session) {
  const billingType = session.metadata?.morrowBillingType;
  const userId = session.metadata?.userId;
  if (!["morrow_plan", "ai_topup"].includes(billingType) || !validId(userId)) return false;

  if (billingType === "morrow_plan") {
    if (session.mode !== "subscription") return false;
    const subscriptionId = stripeId(session.subscription);
    if (subscriptionId) {
      const subscription = await stripe.subscriptions.retrieve(subscriptionId);
      await syncMorrowSubscription(
        subscription,
        ["paid", "no_payment_required"].includes(session.payment_status) ? stripeId(subscription.latest_invoice) : ""
      );
    }
    return true;
  }

  if (session.mode !== "payment" || session.payment_status !== "paid") return true;
  const tokens = Number(session.metadata?.tokens);
  if (!Number.isSafeInteger(tokens) || tokens <= 0) {
    const error = new Error("The AI token top-up Checkout metadata is invalid.");
    error.status = 400;
    throw error;
  }
  await grantAiTokenTopUp({
    userId,
    sessionId: session.id,
    tokens,
    customerId: stripeId(session.customer)
  });
  return true;
}

async function saveCheckoutSession(session, eventType) {
  const suiteId = session.metadata?.suiteId;
  const buyerId = session.metadata?.buyerId;
  if (!validId(suiteId) || !validId(buyerId)) return;
  const suite = await Suite.findById(suiteId).select("owner saleMode");
  if (!suite) return;
  const saleMode = session.mode === "subscription" ? "subscription" : "one_time";
  const fields = {
    buyer: buyerId,
    seller: suite.owner,
    suite: suite._id,
    saleMode,
    stripeCheckoutSessionId: session.id,
    stripeSubscriptionId: stripeId(session.subscription),
    stripePaymentIntentId: stripeId(session.payment_intent),
    stripeCustomerId: stripeId(session.customer)
  };
  const purchaseStatus = saleMode === "subscription"
    ? subscriptionPurchaseStatus({ eventType, paymentStatus: session.payment_status })
    : null;
  if (purchaseStatus) fields.status = purchaseStatus;
  const update = { $set: fields };
  if (!purchaseStatus) update.$setOnInsert = { status: "pending" };
  await Purchase.findOneAndUpdate(
    { stripeCheckoutSessionId: session.id },
    update,
    { upsert: true, setDefaultsOnInsert: true }
  );
  if (saleMode === "one_time" && session.payment_status === "paid") {
    await Purchase.updateOne({ stripeCheckoutSessionId: session.id, status: { $ne: "refunded" } }, { $set: { status: "active" } });
  }
}

async function getSubscriptionPurchase(subscriptionId, subscription) {
  let purchase = await Purchase.findOne({ stripeSubscriptionId: subscriptionId });
  if (purchase) return purchase;
  const metadata = subscription?.metadata || {};
  if (!validId(metadata.suiteId) || !validId(metadata.buyerId)) return null;
  const suite = await Suite.findById(metadata.suiteId).select("owner");
  if (!suite) return null;
  purchase = await Purchase.findOneAndUpdate(
    {
      buyer: metadata.buyerId,
      suite: suite._id,
      saleMode: "subscription",
      status: "pending",
      stripeSubscriptionId: { $in: [null, ""] }
    },
    {
      $set: {
        seller: suite.owner,
        stripeSubscriptionId: subscriptionId,
        stripeCustomerId: stripeId(subscription?.customer)
      }
    },
    { new: true, sort: { createdAt: -1 } }
  );
  if (purchase) return purchase;
  return Purchase.findOneAndUpdate(
    { stripeSubscriptionId: subscriptionId },
    {
      $set: {
        buyer: metadata.buyerId,
        seller: suite.owner,
        suite: suite._id,
        saleMode: "subscription",
        stripeSubscriptionId: subscriptionId,
        stripeCustomerId: stripeId(subscription?.customer)
      },
      $setOnInsert: { status: "pending" }
    },
    { upsert: true, new: true, setDefaultsOnInsert: true }
  );
}

async function updateSubscription(stripe, subscription, eventType) {
  const purchase = await getSubscriptionPurchase(subscription.id, subscription);
  if (!purchase) return;
  const currentPeriodEnd = subscription.current_period_end
    ? new Date(subscription.current_period_end * 1000)
    : null;
  const status = subscriptionPurchaseStatus({ eventType, subscriptionStatus: subscription.status }) || purchase.status;
  await Purchase.updateOne(
    { _id: purchase._id },
    { $set: {
      status,
      currentPeriodEnd,
      cancelAtPeriodEnd: Boolean(subscription.cancel_at_period_end),
      stripeCustomerId: stripeId(subscription.customer)
    } }
  );
}

async function handleStripeEvent(event) {
  const stripe = getStripe();
  const object = event.data.object;
  if (event.type === "checkout.session.completed" || event.type === "checkout.session.async_payment_succeeded") {
    if (!await processMorrowCheckoutSession(stripe, object)) await saveCheckoutSession(object, event.type);
  } else if (event.type === "checkout.session.expired") {
    await Purchase.updateOne({ stripeCheckoutSessionId: object.id, status: "pending" }, { $set: { status: "expired" } });
  } else if (event.type === "checkout.session.async_payment_failed") {
    await Purchase.updateOne({ stripeCheckoutSessionId: object.id, status: "pending" }, { $set: { status: "failed" } });
  } else if (event.type === "invoice.paid" || event.type === "invoice.payment_failed") {
    const subscriptionId = stripeId(object.subscription) || stripeId(object.parent?.subscription_details?.subscription);
    if (subscriptionId) {
      const subscription = await stripe.subscriptions.retrieve(subscriptionId);
      await updateSubscription(stripe, subscription, event.type);
      await syncMorrowSubscription(subscription, event.type === "invoice.paid" ? object.id : "");
    }
  } else if (event.type === "customer.subscription.updated" || event.type === "customer.subscription.deleted") {
    await updateSubscription(stripe, object, event.type);
    await syncMorrowSubscription(object);
  } else if (event.type === "charge.refunded" && object.refunded && object.payment_intent) {
    await Purchase.updateOne(
      { stripePaymentIntentId: stripeId(object.payment_intent), saleMode: "one_time" },
      { $set: { status: "refunded" } }
    );
  }
}

router.post("/webhook", async (req, res, next) => {
  if (!process.env.STRIPE_WEBHOOK_SECRET) {
    return res.status(503).json({ message: "Stripe webhook is not configured. Add STRIPE_WEBHOOK_SECRET to server/.env." });
  }
  let stripe;
  try {
    stripe = getStripe();
  } catch (error) {
    return next(error);
  }
  let event;
  try {
    event = stripe.webhooks.constructEvent(req.body, req.headers["stripe-signature"], process.env.STRIPE_WEBHOOK_SECRET);
  } catch (error) {
    if (error.type === "StripeSignatureVerificationError" || error instanceof SyntaxError) {
      return res.status(400).json({ message: "Stripe webhook signature is invalid." });
    }
    return next(error);
  }
  try {
    await handleStripeEvent(event);
    return res.json({ received: true });
  } catch (error) {
    return next(error);
  }
});

router.use(requireAuth);

router.get("/plan", async (req, res, next) => {
  try {
    const [flows, agents] = await Promise.all([
      Flow.countDocuments({ owner: req.userId }),
      Agent.countDocuments({ owner: req.userId })
    ]);
    const plan = await getMorrowPlanStatus(req.userId, flows + agents);
    return res.json({
      ...plan,
      stripeConfigured: stripeConfigured(),
      stripeWebhookConfigured: Boolean(process.env.STRIPE_WEBHOOK_SECRET)
    });
  } catch (error) {
    return next(error);
  }
});

router.post("/plan/checkout", async (req, res, next) => {
  try {
    const account = await getAccountBilling(req.userId);
    if (isMorrowPlanActive(account)) return res.status(409).json({ message: "Your Morrow subscription is already active." });
    if (account.stripeSubscriptionId && ["incomplete", "past_due", "unpaid", "active", "trialing"].includes(account.subscriptionStatus)) {
      return res.status(409).json({ message: "Use Manage billing to resolve your existing Morrow subscription." });
    }
    if (!process.env.STRIPE_WEBHOOK_SECRET) {
      return res.status(503).json({ message: "Configure STRIPE_WEBHOOK_SECRET before accepting Morrow subscription payments." });
    }

    const config = morrowBillingConfig();
    const metadata = { morrowBillingType: "morrow_plan", userId: req.userId };
    const session = await getStripe().checkout.sessions.create({
      mode: "subscription",
      line_items: [{
        quantity: 1,
        price_data: {
          currency: config.currency,
          unit_amount: config.planPriceCents,
          recurring: { interval: "month" },
          product_data: {
            name: "Morrow Studio subscription",
            description: `${config.includedTokens.toLocaleString()} app AI tokens per month and paid Suite selling`
          }
        }
      }],
      ...(account.stripeCustomerId
        ? { customer: account.stripeCustomerId }
        : { customer_email: req.user.email }),
      client_reference_id: req.userId,
      success_url: `${origin()}/workspace?page=plan&checkout=success&session_id={CHECKOUT_SESSION_ID}`,
      cancel_url: `${origin()}/workspace?page=plan&checkout=cancelled`,
      metadata,
      subscription_data: { metadata }
    });
    if (!session.url) {
      const error = new Error("Stripe did not return a Morrow subscription Checkout URL.");
      error.status = 502;
      throw error;
    }
    return res.json({ url: session.url });
  } catch (error) {
    return next(error);
  }
});

router.post("/plan/portal", async (req, res, next) => {
  try {
    const account = await getAccountBilling(req.userId);
    if (!account.stripeCustomerId) return res.status(409).json({ message: "No Morrow billing profile was found. Subscribe first." });
    const session = await getStripe().billingPortal.sessions.create({
      customer: account.stripeCustomerId,
      return_url: `${origin()}/workspace?page=plan`
    });
    return res.json({ url: session.url });
  } catch (error) {
    return next(error);
  }
});

router.post("/tokens/checkout", async (req, res, next) => {
  try {
    const account = await getAccountBilling(req.userId);
    if (!isMorrowPlanActive(account)) return res.status(402).json({ message: "An active Morrow subscription is required to purchase AI token top-ups." });
    if (!process.env.AI_API_KEY) return res.status(503).json({ message: "The app's AI_API_KEY is not configured, so shared-key top-ups are unavailable." });
    if (!process.env.STRIPE_WEBHOOK_SECRET) return res.status(503).json({ message: "Configure STRIPE_WEBHOOK_SECRET before accepting AI token top-up payments." });
    const config = morrowBillingConfig();
    const session = await getStripe().checkout.sessions.create({
      mode: "payment",
      line_items: [{
        quantity: 1,
        price_data: {
          currency: config.currency,
          unit_amount: config.topUpPriceCents,
          product_data: {
            name: `${config.topUpTokens.toLocaleString()} Morrow AI tokens`,
            description: "Additional app AI usage tokens"
          }
        }
      }],
      ...(account.stripeCustomerId
        ? { customer: account.stripeCustomerId }
        : { customer_email: req.user.email }),
      client_reference_id: req.userId,
      success_url: `${origin()}/workspace?page=plan&checkout=success&session_id={CHECKOUT_SESSION_ID}`,
      cancel_url: `${origin()}/workspace?page=plan&checkout=cancelled`,
      metadata: {
        morrowBillingType: "ai_topup",
        userId: req.userId,
        tokens: String(config.topUpTokens)
      }
    });
    if (!session.url) {
      const error = new Error("Stripe did not return an AI token top-up Checkout URL.");
      error.status = 502;
      throw error;
    }
    return res.json({ url: session.url });
  } catch (error) {
    return next(error);
  }
});

router.post("/plan/verify/:sessionId", async (req, res, next) => {
  try {
    if (!req.params.sessionId.startsWith("cs_") || req.params.sessionId.length > 255) {
      return res.status(400).json({ message: "Checkout session ID is invalid." });
    }
    const session = await getStripe().checkout.sessions.retrieve(req.params.sessionId);
    if (session.metadata?.userId !== req.userId) {
      return res.status(404).json({ message: "Morrow Checkout session not found." });
    }
    if (!await processMorrowCheckoutSession(getStripe(), session)) {
      return res.status(409).json({ message: "This Checkout session is not for Morrow billing." });
    }
    const [flows, agents] = await Promise.all([
      Flow.countDocuments({ owner: req.userId }),
      Agent.countDocuments({ owner: req.userId })
    ]);
    const plan = await getMorrowPlanStatus(req.userId, flows + agents);
    return res.json({
      ...plan,
      stripeConfigured: stripeConfigured(),
      stripeWebhookConfigured: Boolean(process.env.STRIPE_WEBHOOK_SECRET)
    });
  } catch (error) {
    return next(error);
  }
});

router.get("/connect/status", async (req, res, next) => {
  try {
    const feePercent = platformFeePercent();
    if (!stripeConfigured()) return res.json({ configured: false, connected: false, feePercent });
    if (!req.user.stripeAccountId) return res.json({ configured: true, connected: false, feePercent });
    const account = await getStripe().accounts.retrieve(req.user.stripeAccountId);
    return res.json({
      configured: true,
      connected: Boolean(account.charges_enabled && account.payouts_enabled),
      feePercent,
      detailsSubmitted: account.details_submitted,
      chargesEnabled: account.charges_enabled,
      payoutsEnabled: account.payouts_enabled
    });
  } catch (error) {
    return next(error);
  }
});

router.post("/connect/onboarding", async (req, res, next) => {
  try {
    const stripe = getStripe();
    let accountId = req.user.stripeAccountId;
    if (!accountId) {
      const account = await stripe.accounts.create({
        type: "express",
        country: (process.env.STRIPE_CONNECT_COUNTRY || "US").toUpperCase(),
        email: req.user.email,
        capabilities: {
          card_payments: { requested: true },
          transfers: { requested: true }
        },
        metadata: { userId: req.userId }
      });
      accountId = account.id;
      req.user.stripeAccountId = accountId;
      await req.user.save();
    }
    const accountLink = await stripe.accountLinks.create({
      account: accountId,
      refresh_url: `${origin()}/workspace?page=suites&connect=refresh`,
      return_url: `${origin()}/workspace?page=suites&connect=return`,
      type: "account_onboarding"
    });
    return res.json({ url: accountLink.url });
  } catch (error) {
    return next(error);
  }
});

router.post("/connect/dashboard", async (req, res, next) => {
  try {
    if (!req.user.stripeAccountId) return res.status(409).json({ message: "Complete Stripe Connect setup before opening your payouts dashboard." });
    const account = await getStripe().accounts.retrieve(req.user.stripeAccountId);
    if (!account.charges_enabled || !account.payouts_enabled) {
      return res.status(409).json({ message: "Your Stripe account is not ready to access payouts yet." });
    }
    const loginLink = await getStripe().accounts.createLoginLink(req.user.stripeAccountId);
    return res.json({ url: loginLink.url });
  } catch (error) {
    return next(error);
  }
});

router.post("/checkout/:slug", async (req, res, next) => {
  try {
    const suite = await Suite.findOne({ slug: req.params.slug, published: true });
    if (!suite) return res.status(404).json({ message: "This published Suite was not found." });
    if (suite.saleMode === "free") return res.status(400).json({ message: "This Suite is free; no checkout is required." });
    if (!await hasActiveMorrowPlan(suite.owner)) {
      return res.status(409).json({ message: "The seller's Morrow subscription is inactive, so this Suite is not available for new purchases." });
    }
    if (await hasSuiteAccess(suite, req.userId)) return res.status(409).json({ message: "You already have access to this Suite." });
    const stripe = getStripe();
    const pending = await Purchase.findOne({ buyer: req.userId, suite: suite._id, status: "pending" }).sort({ createdAt: -1 });
    if (pending?.stripeCheckoutSessionId) {
      const existingSession = await stripe.checkout.sessions.retrieve(pending.stripeCheckoutSessionId);
      if (existingSession.status === "open" && existingSession.url) return res.json({ url: existingSession.url });
      pending.status = "expired";
      await pending.save();
    }
    const seller = await User.findById(suite.owner).select("stripeAccountId");
    if (!seller?.stripeAccountId) return res.status(409).json({ message: "The seller has not completed Stripe Connect setup yet." });

    const connectedAccount = await stripe.accounts.retrieve(seller.stripeAccountId);
    if (!connectedAccount.charges_enabled || !connectedAccount.payouts_enabled) {
      return res.status(409).json({ message: "The seller's Stripe account is not ready to accept payments." });
    }
    const feePercent = platformFeePercent();
    const suiteUrl = `${origin()}/suite/${encodeURIComponent(suite.slug)}`;
    const metadata = {
      suiteId: String(suite.id),
      buyerId: req.userId,
      sellerId: String(suite.owner)
    };
    const sessionOptions = {
      mode: suite.saleMode === "subscription" ? "subscription" : "payment",
      line_items: [{
        quantity: 1,
        price_data: {
          currency: suite.currency,
          unit_amount: suite.priceAmount,
          product_data: {
            name: suite.name,
            description: suite.description || `Access to ${suite.name}`
          },
          ...(suite.saleMode === "subscription"
            ? { recurring: { interval: suite.billingInterval } }
            : {})
        }
      }],
      client_reference_id: req.userId,
      customer_email: req.user.email,
      success_url: `${suiteUrl}?checkout=success&session_id={CHECKOUT_SESSION_ID}`,
      cancel_url: `${suiteUrl}?checkout=cancelled`,
      metadata,
      ...(suite.saleMode === "subscription"
        ? {
            subscription_data: {
              application_fee_percent: feePercent,
              on_behalf_of: seller.stripeAccountId,
              transfer_data: { destination: seller.stripeAccountId },
              metadata
            }
          }
        : {
            payment_intent_data: {
              application_fee_amount: Math.floor(suite.priceAmount * feePercent / 100),
              on_behalf_of: seller.stripeAccountId,
              transfer_data: { destination: seller.stripeAccountId },
              metadata
            }
          })
    };
    const session = await stripe.checkout.sessions.create(sessionOptions);
    if (!session.url) {
      const error = new Error("Stripe did not return a Checkout URL. Please try again.");
      error.status = 502;
      throw error;
    }
    await Purchase.findOneAndUpdate(
      { stripeCheckoutSessionId: session.id },
      {
        $set: {
          buyer: req.userId,
          seller: suite.owner,
          suite: suite._id,
          saleMode: suite.saleMode
        },
        $setOnInsert: { status: "pending" }
      },
      { upsert: true, setDefaultsOnInsert: true }
    );
    return res.json({ url: session.url });
  } catch (error) {
    return next(error);
  }
});

router.post("/checkout/verify/:slug", async (req, res, next) => {
  try {
    const suite = await Suite.findOne({ slug: req.params.slug }).select("_id");
    if (!suite) return res.status(404).json({ message: "Suite not found." });
    const purchase = await Purchase.findOne({
      buyer: req.userId,
      suite: suite._id,
      status: "pending"
    }).sort({ createdAt: -1 });
    if (!purchase) return res.json({ status: "none" });
    if (!purchase.stripeCheckoutSessionId) return res.json({ status: purchase.status });

    const stripe = getStripe();
    const session = await stripe.checkout.sessions.retrieve(purchase.stripeCheckoutSessionId);
    if (
      String(session.metadata?.buyerId) !== req.userId ||
      String(session.metadata?.suiteId) !== String(suite._id) ||
      session.mode !== (purchase.saleMode === "subscription" ? "subscription" : "payment")
    ) {
      return res.status(409).json({ message: "The Checkout session does not match this Suite purchase." });
    }
    if (session.status === "expired") {
      await Purchase.updateOne({ _id: purchase._id, status: "pending" }, { $set: { status: "expired" } });
      return res.json({ status: "expired" });
    }
    if (!["paid", "no_payment_required"].includes(session.payment_status)) {
      return res.json({ status: purchase.status });
    }

    if (purchase.saleMode === "subscription") {
      const subscriptionId = stripeId(session.subscription) || purchase.stripeSubscriptionId;
      if (!subscriptionId) return res.json({ status: purchase.status });
      const subscription = await stripe.subscriptions.retrieve(subscriptionId);
      const status = subscriptionPurchaseStatus({
        eventType: "checkout.session.completed",
        subscriptionStatus: subscription.status
      });
      const subscriptionFields = {
        stripeSubscriptionId: subscription.id,
        stripeCustomerId: stripeId(subscription.customer),
        currentPeriodEnd: subscription.current_period_end
          ? new Date(subscription.current_period_end * 1000)
          : null,
        cancelAtPeriodEnd: Boolean(subscription.cancel_at_period_end)
      };
      if (status) subscriptionFields.status = status;
      await Purchase.updateOne({ _id: purchase._id }, { $set: subscriptionFields });
    } else {
      await Purchase.updateOne(
        { _id: purchase._id, status: "pending" },
        { $set: { status: "active", stripeCustomerId: stripeId(session.customer) } }
      );
    }
    const updatedPurchase = await Purchase.findById(purchase._id).select("status");
    return res.json({ status: updatedPurchase?.status || purchase.status });
  } catch (error) {
    return next(error);
  }
});

router.get("/purchases", async (req, res, next) => {
  try {
    const items = await Purchase.find({ buyer: req.userId })
      .populate("suite", "name slug description brandColor saleMode currency billingInterval")
      .sort({ updatedAt: -1 });
    return res.json({
      items: items.map((item) => ({
        _id: item.id,
        suite: item.suite,
        saleMode: item.saleMode,
        status: item.status,
        cancelAtPeriodEnd: item.cancelAtPeriodEnd,
        currentPeriodEnd: item.currentPeriodEnd
      }))
    });
  } catch (error) {
    return next(error);
  }
});

router.get("/sales", async (req, res, next) => {
  try {
    const suiteIds = await Suite.distinct("_id", { owner: req.userId });
    if (!suiteIds.length) return res.json({ items: [] });
    const items = await Purchase.find({
      suite: { $in: suiteIds },
      status: { $nin: ["pending", "failed"] }
    })
      .populate("buyer", "name email")
      .populate("suite", "name slug saleMode")
      .sort({ createdAt: -1 })
      .limit(500);
    return res.json({
      items: items.map((item) => ({
        _id: item.id,
        buyer: item.buyer ? { _id: item.buyer.id, name: item.buyer.name, email: item.buyer.email } : null,
        suite: item.suite,
        saleMode: item.saleMode,
        status: item.status,
        cancelAtPeriodEnd: item.cancelAtPeriodEnd,
        currentPeriodEnd: item.currentPeriodEnd,
        createdAt: item.createdAt
      }))
    });
  } catch (error) {
    return next(error);
  }
});

router.get("/sales/:suiteId/buyers/:buyerId/logs", async (req, res, next) => {
  try {
    if (!validId(req.params.suiteId) || !validId(req.params.buyerId)) {
      return res.status(400).json({ message: "Suite or buyer ID is invalid." });
    }
    const suite = await Suite.findOne({ _id: req.params.suiteId, owner: req.userId }).select("_id");
    if (!suite) return res.status(404).json({ message: "Suite not found." });
    const purchase = await Purchase.exists({
      suite: suite._id,
      buyer: req.params.buyerId,
      status: { $nin: ["pending", "failed"] }
    });
    if (!purchase) return res.status(404).json({ message: "This buyer's purchase was not found." });
    const items = await RunLog.find({ suite: suite._id, owner: req.params.buyerId })
      .select("assetType assetName input output createdAt")
      .sort({ createdAt: -1 })
      .limit(100);
    return res.json({ items });
  } catch (error) {
    return next(error);
  }
});

router.post("/purchases/:id/portal", async (req, res, next) => {
  try {
    if (!validId(req.params.id)) return res.status(400).json({ message: "Purchase ID is invalid." });
    const purchase = await Purchase.findOne({ _id: req.params.id, buyer: req.userId, saleMode: "subscription" }).populate("suite", "slug");
    if (!purchase || !purchase.suite || !purchase.stripeCustomerId) return res.status(404).json({ message: "Subscription details were not found." });
    const session = await getStripe().billingPortal.sessions.create({
      customer: purchase.stripeCustomerId,
      return_url: `${origin()}/suite/${encodeURIComponent(purchase.suite.slug)}`
    });
    return res.json({ url: session.url });
  } catch (error) {
    return next(error);
  }
});

export default router;
