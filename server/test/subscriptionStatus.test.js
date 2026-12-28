import assert from "node:assert/strict";
import test from "node:test";
import { subscriptionPurchaseStatus } from "../src/services/subscriptionStatus.js";

test("paid subscription checkout grants access without waiting for the invoice webhook", () => {
  assert.equal(subscriptionPurchaseStatus({
    eventType: "checkout.session.completed",
    paymentStatus: "paid"
  }), "active");
});

test("subscription lifecycle events update access status", () => {
  assert.equal(subscriptionPurchaseStatus({
    eventType: "customer.subscription.updated",
    subscriptionStatus: "active"
  }), "active");
  assert.equal(subscriptionPurchaseStatus({
    eventType: "customer.subscription.updated",
    subscriptionStatus: "past_due"
  }), "past_due");
  assert.equal(subscriptionPurchaseStatus({
    eventType: "customer.subscription.deleted",
    subscriptionStatus: "canceled"
  }), "expired");
  assert.equal(subscriptionPurchaseStatus({
    eventType: "checkout.session.completed",
    paymentStatus: "unpaid"
  }), null);
});
