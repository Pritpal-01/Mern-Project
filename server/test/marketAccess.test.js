import assert from "node:assert/strict";
import test from "node:test";
import Purchase from "../src/models/Purchase.js";
import { hasSuiteAccess } from "../src/services/marketAccess.js";

test("Suite access is free for owners and free listings, and requires an active purchase otherwise", async () => {
  const originalExists = Purchase.exists;
  const suiteId = "suite-123";
  const ownerId = "seller-123";
  const buyerId = "buyer-456";
  let purchaseQuery;
  try {
    Purchase.exists = async (query) => {
      purchaseQuery = query;
      return null;
    };

    assert.equal(await hasSuiteAccess({ _id: suiteId, owner: ownerId, saleMode: "one_time" }, ownerId), true);
    assert.equal(await hasSuiteAccess({ _id: suiteId, owner: ownerId, saleMode: "free" }, buyerId), true);
    assert.equal(await hasSuiteAccess({ _id: suiteId, owner: ownerId, saleMode: "one_time" }, buyerId), false);
    assert.equal(purchaseQuery.buyer, buyerId);
    assert.equal(purchaseQuery.suite, suiteId);
    assert.equal(purchaseQuery.status, "active");

    Purchase.exists = async () => ({ _id: "purchase-789" });
    assert.equal(await hasSuiteAccess({ _id: suiteId, owner: ownerId, saleMode: "subscription" }, buyerId), true);
  } finally {
    Purchase.exists = originalExists;
  }
});
