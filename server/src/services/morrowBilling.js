import AccountBilling from "../models/AccountBilling.js";
import Suite from "../models/Suite.js";

const ACTIVE_STATUSES = ["active", "trialing"];
const MAX_RESERVATION_ATTEMPTS = 5;

function positiveInteger(name, fallback) {
  const value = Number(process.env[name] || fallback);
  if (!Number.isSafeInteger(value) || value <= 0) {
    const error = new Error(`${name} must be a positive whole number.`);
    error.status = 500;
    throw error;
  }
  return value;
}

export function morrowBillingConfig() {
  return {
    planPriceCents: positiveInteger("MORROW_PLAN_PRICE_CENTS", 1000),
    includedTokens: positiveInteger("MORROW_MONTHLY_INCLUDED_TOKENS", 100000),
    topUpPriceCents: positiveInteger("AI_TOKEN_TOPUP_PRICE_CENTS", 500),
    topUpTokens: positiveInteger("AI_TOKEN_TOPUP_TOKENS", 50000),
    freeMonthlyTokens: positiveInteger("FREE_AI_MONTHLY_TOKENS", 10000),
    freeAssetLimit: positiveInteger("FREE_MAX_FLOW_AGENT_ASSETS", 10),
    currency: "usd"
  };
}

function currentFreeTokenPeriod(now = new Date()) {
  return `${now.getUTCFullYear()}-${String(now.getUTCMonth() + 1).padStart(2, "0")}`;
}

function nextFreeTokenReset(now = new Date()) {
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 1));
}

export async function getAccountBilling(userId) {
  const account = await AccountBilling.findOneAndUpdate(
    { user: userId },
    { $setOnInsert: { user: userId } },
    { new: true, upsert: true, setDefaultsOnInsert: true }
  );
  const period = currentFreeTokenPeriod();
  if (account.freeTokensPeriod === period) return account;
  const refreshed = await AccountBilling.findOneAndUpdate(
    { user: userId, freeTokensPeriod: { $ne: period } },
    { $set: { freeTokensPeriod: period, freeTokensRemaining: morrowBillingConfig().freeMonthlyTokens } },
    { new: true }
  );
  return refreshed || AccountBilling.findOne({ user: userId });
}

export function isMorrowPlanActive(account, now = new Date()) {
  return Boolean(account &&
    ACTIVE_STATUSES.includes(account.subscriptionStatus) &&
    (!account.currentPeriodEnd || account.currentPeriodEnd > now));
}

export async function hasActiveMorrowPlan(userId) {
  return isMorrowPlanActive(await getAccountBilling(userId));
}

export async function requireMorrowPlan(userId) {
  const account = await getAccountBilling(userId);
  if (!isMorrowPlanActive(account)) {
    const error = new Error("An active Morrow subscription is required for this feature. View Plan & usage to subscribe.");
    error.status = 402;
    throw error;
  }
  return account;
}

export async function reserveAiTokenBudget(userId, tokenBudget, { allowFree = false } = {}) {
  if (!Number.isSafeInteger(tokenBudget) || tokenBudget <= 0) {
    const error = new Error("The AI usage reservation is invalid.");
    error.status = 500;
    throw error;
  }

  for (let attempt = 0; attempt < MAX_RESERVATION_ATTEMPTS; attempt += 1) {
    const account = await getAccountBilling(userId);
    if (!isMorrowPlanActive(account)) {
      if (!allowFree) {
        const error = new Error("Using the app's shared AI key for Suites requires an active Morrow subscription.");
        error.status = 402;
        throw error;
      }
      const free = Math.max(0, account.freeTokensRemaining || 0);
      if (tokenBudget > free) {
        const error = new Error("Your remaining monthly free AI tokens cannot cover this run. Add your own OpenAI key or subscribe to Morrow.");
        error.status = 402;
        throw error;
      }
      const updated = await AccountBilling.findOneAndUpdate({
        user: userId,
        freeTokensPeriod: account.freeTokensPeriod,
        freeTokensRemaining: free,
        $or: [
          { subscriptionStatus: { $nin: ACTIVE_STATUSES } },
          { currentPeriodEnd: { $lte: new Date() } }
        ]
      }, {
        $inc: { freeTokensRemaining: -tokenBudget }
      }, { new: true });
      if (updated) return { includedTokens: 0, topUpTokens: 0, freeTokens: tokenBudget };
      continue;
    }

    const included = Math.max(0, account.includedTokensRemaining || 0);
    const topUp = Math.max(0, account.topUpTokensRemaining || 0);
    const includedReserved = Math.min(included, tokenBudget);
    const topUpReserved = tokenBudget - includedReserved;
    if (topUpReserved > topUp) {
      const error = new Error("Your available AI tokens are used up. Buy a 50,000-token top-up or use your own OpenAI key.");
      error.status = 402;
      throw error;
    }

    const now = new Date();
    const updated = await AccountBilling.findOneAndUpdate({
      user: userId,
      subscriptionStatus: { $in: ACTIVE_STATUSES },
      includedTokensRemaining: included,
      topUpTokensRemaining: topUp,
      $or: [{ currentPeriodEnd: null }, { currentPeriodEnd: { $gt: now } }]
    }, {
      $inc: {
        includedTokensRemaining: -includedReserved,
        topUpTokensRemaining: -topUpReserved
      }
    }, { new: true });
    if (updated) return { includedTokens: includedReserved, topUpTokens: topUpReserved, freeTokens: 0 };
  }

  const error = new Error("AI token balance changed while starting this run. Please try again.");
  error.status = 409;
  throw error;
}

export async function releaseAiTokenBudget(userId, reservation) {
  if (!reservation) return;
  await AccountBilling.updateOne({ user: userId }, {
    $inc: {
      includedTokensRemaining: reservation.includedTokens,
      topUpTokensRemaining: reservation.topUpTokens,
      freeTokensRemaining: reservation.freeTokens || 0
    }
  });
}

export async function settleAiTokenBudget(userId, reservation, usedTokens) {
  const totalReserved = reservation.includedTokens + reservation.topUpTokens + (reservation.freeTokens || 0);
  if (!Number.isSafeInteger(usedTokens) || usedTokens < 0) {
    const error = new Error("The AI provider returned invalid token usage. The reservation was retained; please try again.");
    error.status = 502;
    throw error;
  }
  const chargedTokens = Math.min(totalReserved, usedTokens);
  const includedUsed = Math.min(reservation.includedTokens, chargedTokens);
  const topUpUsed = Math.min(reservation.topUpTokens, chargedTokens - includedUsed);
  const freeUsed = chargedTokens - includedUsed - topUpUsed;
  await AccountBilling.updateOne({ user: userId }, {
    $inc: {
      includedTokensRemaining: reservation.includedTokens - includedUsed,
      topUpTokensRemaining: reservation.topUpTokens - topUpUsed,
      freeTokensRemaining: (reservation.freeTokens || 0) - freeUsed
    }
  });
  if (usedTokens > totalReserved) {
    const error = new Error("The AI provider used more tokens than reserved. The full reservation was charged; please try again.");
    error.status = 502;
    throw error;
  }
}

export async function syncMorrowSubscription(subscription, paidInvoiceId = "") {
  const userId = subscription.metadata?.userId;
  if (!userId) return null;

  const config = morrowBillingConfig();
  const existing = await getAccountBilling(userId);
  if (
    existing.stripeSubscriptionId &&
    existing.stripeSubscriptionId !== subscription.id &&
    isMorrowPlanActive(existing)
  ) return existing;
  const status = ["inactive", "incomplete", "active", "trialing", "past_due", "canceled", "unpaid"]
    .includes(subscription.status)
    ? subscription.status
    : "inactive";
  const currentPeriodStart = subscription.current_period_start
    ? new Date(subscription.current_period_start * 1000)
    : null;
  const currentPeriodEnd = subscription.current_period_end
    ? new Date(subscription.current_period_end * 1000)
    : null;
  const fields = {
    stripeCustomerId: typeof subscription.customer === "string" ? subscription.customer : subscription.customer?.id || "",
    stripeSubscriptionId: subscription.id,
    subscriptionStatus: status,
    currentPeriodStart,
    currentPeriodEnd
  };

  if (ACTIVE_STATUSES.includes(status) && !isMorrowPlanActive(existing)) {
    fields.includedTokensRemaining = config.includedTokens;
    fields.lastRenewalInvoiceId = paidInvoiceId ||
      (typeof subscription.latest_invoice === "string" ? subscription.latest_invoice : subscription.latest_invoice?.id || "");
  }
  await AccountBilling.updateOne({ user: userId }, { $set: fields });

  const renewalInvoiceId = paidInvoiceId;
  if (renewalInvoiceId && existing.lastRenewalInvoiceId !== renewalInvoiceId) {
    await AccountBilling.updateOne(
      { user: userId, lastRenewalInvoiceId: { $ne: renewalInvoiceId } },
      { $set: { includedTokensRemaining: config.includedTokens, lastRenewalInvoiceId: renewalInvoiceId } }
    );
  }

  if (!ACTIVE_STATUSES.includes(status)) {
    await Suite.updateMany(
      { owner: userId, saleMode: { $in: ["one_time", "subscription"] }, published: true },
      { $set: { published: false } }
    );
  }
  return AccountBilling.findOne({ user: userId });
}

export async function grantAiTokenTopUp({ userId, sessionId, tokens, customerId = "" }) {
  await getAccountBilling(userId);
  const result = await AccountBilling.updateOne({
    user: userId,
    processedTopUpSessions: { $ne: sessionId }
  }, {
    $inc: { topUpTokensRemaining: tokens },
    $addToSet: { processedTopUpSessions: sessionId },
    $set: { stripeCustomerId: customerId }
  });
  return result.modifiedCount === 1;
}

export async function getMorrowPlanStatus(userId, ownAssetCount = 0) {
  const config = morrowBillingConfig();
  const account = await getAccountBilling(userId);
  const active = isMorrowPlanActive(account);
  const includedTokensRemaining = active ? Math.max(0, account.includedTokensRemaining || 0) : 0;
  const topUpTokensRemaining = Math.max(0, account.topUpTokensRemaining || 0);
  return {
    active,
    status: account.subscriptionStatus,
    currentPeriodEnd: account.currentPeriodEnd,
    hasStripeCustomer: Boolean(account.stripeCustomerId),
    freeMonthlyTokens: config.freeMonthlyTokens,
    freeTokensRemaining: Math.max(0, account.freeTokensRemaining || 0),
    freeTokensResetAt: nextFreeTokenReset(),
    includedTokens: config.includedTokens,
    includedTokensRemaining,
    topUpTokensRemaining,
    availableTokens: active
      ? includedTokensRemaining + topUpTokensRemaining
      : Math.max(0, account.freeTokensRemaining || 0),
    planPriceCents: config.planPriceCents,
    topUpPriceCents: config.topUpPriceCents,
    topUpTokens: config.topUpTokens,
    freeAssetLimit: config.freeAssetLimit,
    ownAssetCount,
    globalKeyConfigured: Boolean(process.env.AI_API_KEY)
  };
}
