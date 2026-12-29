import assert from "node:assert/strict";
import test from "node:test";
import AccountBilling from "../src/models/AccountBilling.js";
import {
  getAccountBilling,
  isMorrowPlanActive,
  reserveAiTokenBudget,
  settleAiTokenBudget
} from "../src/services/morrowBilling.js";

test("monthly free tokens are renewed when an account enters a new UTC month", async () => {
  const originalFindOneAndUpdate = AccountBilling.findOneAndUpdate;
  const originalFreeTokens = process.env.FREE_AI_MONTHLY_TOKENS;
  const now = new Date();
  const previousMonth = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - 1, 1));
  const period = `${now.getUTCFullYear()}-${String(now.getUTCMonth() + 1).padStart(2, "0")}`;
  const stalePeriod = `${previousMonth.getUTCFullYear()}-${String(previousMonth.getUTCMonth() + 1).padStart(2, "0")}`;
  const account = { user: "creator-id", freeTokensPeriod: stalePeriod, freeTokensRemaining: 3 };
  process.env.FREE_AI_MONTHLY_TOKENS = "10000";
  try {
    AccountBilling.findOneAndUpdate = async (_filter, update) => {
      if (update.$setOnInsert) return { ...account };
      Object.assign(account, update.$set);
      return { ...account };
    };

    const updated = await getAccountBilling("creator-id");
    assert.equal(updated.freeTokensPeriod, period);
    assert.equal(updated.freeTokensRemaining, 10000);
  } finally {
    AccountBilling.findOneAndUpdate = originalFindOneAndUpdate;
    if (originalFreeTokens === undefined) delete process.env.FREE_AI_MONTHLY_TOKENS;
    else process.env.FREE_AI_MONTHLY_TOKENS = originalFreeTokens;
  }
});

test("Morrow subscription access requires an active status and an unexpired billing period", () => {
  const future = new Date(Date.now() + 60_000);
  const past = new Date(Date.now() - 60_000);

  assert.equal(isMorrowPlanActive({ subscriptionStatus: "active", currentPeriodEnd: future }), true);
  assert.equal(isMorrowPlanActive({ subscriptionStatus: "canceled", currentPeriodEnd: future }), false);
  assert.equal(isMorrowPlanActive({ subscriptionStatus: "active", currentPeriodEnd: past }), false);
});

test("global-key token reservation uses included allowance first and refunds unused tokens", async () => {
  const originalFindOneAndUpdate = AccountBilling.findOneAndUpdate;
  const originalUpdateOne = AccountBilling.updateOne;
  const account = {
    user: "creator-id",
    subscriptionStatus: "active",
    currentPeriodEnd: new Date(Date.now() + 60_000),
    freeTokensPeriod: new Date().toISOString().slice(0, 7),
    freeTokensRemaining: 0,
    includedTokensRemaining: 1000,
    topUpTokensRemaining: 500
  };
  try {
    AccountBilling.findOneAndUpdate = async (filter, update) => {
      if (update.$setOnInsert) return { ...account };
      if (
        account.includedTokensRemaining !== filter.includedTokensRemaining ||
        account.topUpTokensRemaining !== filter.topUpTokensRemaining
      ) return null;
      account.includedTokensRemaining += update.$inc.includedTokensRemaining;
      account.topUpTokensRemaining += update.$inc.topUpTokensRemaining;
      return { ...account };
    };
    AccountBilling.updateOne = async (_filter, update) => {
      account.includedTokensRemaining += update.$inc.includedTokensRemaining;
      account.topUpTokensRemaining += update.$inc.topUpTokensRemaining;
      return { modifiedCount: 1 };
    };

    const reservation = await reserveAiTokenBudget("creator-id", 1200);
    assert.deepEqual(reservation, { includedTokens: 1000, topUpTokens: 200, freeTokens: 0 });
    await settleAiTokenBudget("creator-id", reservation, 500);

    assert.equal(account.includedTokensRemaining, 500);
    assert.equal(account.topUpTokensRemaining, 500);
  } finally {
    AccountBilling.findOneAndUpdate = originalFindOneAndUpdate;
    AccountBilling.updateOne = originalUpdateOne;
  }
});

test("global-key over-reservation consumes the reservation instead of refunding it", async () => {
  const originalUpdateOne = AccountBilling.updateOne;
  const account = { includedTokensRemaining: 0, topUpTokensRemaining: 0, freeTokensRemaining: 0 };
  try {
    AccountBilling.updateOne = async (_filter, update) => {
      account.includedTokensRemaining += update.$inc.includedTokensRemaining;
      account.topUpTokensRemaining += update.$inc.topUpTokensRemaining;
      account.freeTokensRemaining += update.$inc.freeTokensRemaining;
      return { modifiedCount: 1 };
    };

    await assert.rejects(
      () => settleAiTokenBudget("creator-id", { includedTokens: 10, topUpTokens: 5 }, 20),
      (error) => error.status === 502
    );
    assert.equal(account.includedTokensRemaining, 0);
    assert.equal(account.topUpTokensRemaining, 0);
    assert.equal(account.freeTokensRemaining, 0);
  } finally {
    AccountBilling.updateOne = originalUpdateOne;
  }
});

test("free shared-key usage is reserved from the monthly balance and unused tokens are returned", async () => {
  const originalFindOneAndUpdate = AccountBilling.findOneAndUpdate;
  const originalUpdateOne = AccountBilling.updateOne;
  const account = {
    user: "creator-id",
    subscriptionStatus: "inactive",
    freeTokensPeriod: new Date().toISOString().slice(0, 7),
    freeTokensRemaining: 10000,
    includedTokensRemaining: 0,
    topUpTokensRemaining: 0
  };
  try {
    AccountBilling.findOneAndUpdate = async (filter, update) => {
      if (update.$setOnInsert) return { ...account };
      if (account.freeTokensRemaining !== filter.freeTokensRemaining) return null;
      account.freeTokensRemaining += update.$inc.freeTokensRemaining;
      return { ...account };
    };
    AccountBilling.updateOne = async (_filter, update) => {
      account.freeTokensRemaining += update.$inc.freeTokensRemaining;
      return { modifiedCount: 1 };
    };

    const reservation = await reserveAiTokenBudget("creator-id", 1200, { allowFree: true });
    assert.deepEqual(reservation, { includedTokens: 0, topUpTokens: 0, freeTokens: 1200 });
    await settleAiTokenBudget("creator-id", reservation, 500);

    assert.equal(account.freeTokensRemaining, 9500);
  } finally {
    AccountBilling.findOneAndUpdate = originalFindOneAndUpdate;
    AccountBilling.updateOne = originalUpdateOne;
  }
});
