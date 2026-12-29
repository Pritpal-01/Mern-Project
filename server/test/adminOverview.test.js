import assert from "node:assert/strict";
import test from "node:test";
import cookieParser from "cookie-parser";
import express from "express";
import jwt from "jsonwebtoken";
import AccountBilling from "../src/models/AccountBilling.js";
import Agent from "../src/models/Agent.js";
import Flow from "../src/models/Flow.js";
import KnowledgeBase from "../src/models/KnowledgeBase.js";
import Purchase from "../src/models/Purchase.js";
import RunLog from "../src/models/RunLog.js";
import Suite from "../src/models/Suite.js";
import User from "../src/models/User.js";
import adminRoutes from "../src/routes/admin.js";

function queryResult(value) {
  const query = {};
  for (const method of ["select", "sort", "limit", "populate", "lean"]) {
    query[method] = () => query;
  }
  query.then = (resolve, reject) => Promise.resolve(value).then(resolve, reject);
  return query;
}

test("admin overview reports operational details without returning secrets or run contents", async (t) => {
  const models = [AccountBilling, Agent, Flow, KnowledgeBase, Purchase, RunLog, Suite, User];
  const originals = new Map();
  for (const model of models) {
    originals.set(model, {
      countDocuments: model.countDocuments,
      aggregate: model.aggregate,
      distinct: model.distinct,
      find: model.find,
      findOne: model.findOne,
      findById: model.findById
    });
  }
  const env = {
    JWT_SECRET: process.env.JWT_SECRET,
    AI_API_KEY: process.env.AI_API_KEY,
    AI_KEY_ENCRYPTION_KEY: process.env.AI_KEY_ENCRYPTION_KEY,
    AI_BASE_URL: process.env.AI_BASE_URL,
    AI_MODEL: process.env.AI_MODEL,
    STRIPE_SECRET_KEY: process.env.STRIPE_SECRET_KEY,
    STRIPE_WEBHOOK_SECRET: process.env.STRIPE_WEBHOOK_SECRET
  };
  const secret = "never-return-this-shared-key";
  let billingPipelines = [];
  process.env.JWT_SECRET = "admin-overview-test-secret";
  process.env.AI_API_KEY = secret;
  process.env.AI_KEY_ENCRYPTION_KEY = Buffer.alloc(32, 4).toString("base64");
  process.env.AI_BASE_URL = "https://provider-user:provider-password@provider.example/v1?token=never-return-this-url-token";
  process.env.AI_MODEL = "test-model";
  process.env.STRIPE_SECRET_KEY = "stripe-configured";
  process.env.STRIPE_WEBHOOK_SECRET = "webhook-configured";

  User.findById = () => queryResult({
    _id: "507f1f77bcf86cd799439011",
    id: "507f1f77bcf86cd799439011",
    name: "Admin User",
    email: "admin@example.com",
    role: "admin",
    status: "active",
    createdAt: new Date(),
    updatedAt: new Date()
  });
  User.countDocuments = async (filter = {}) => filter.status === "active" ? 8 : filter.status === "suspended" ? 1 : 9;
  User.find = () => queryResult([{ _id: "user-1", name: "Recent User", email: "user@example.com", role: "user", status: "active", createdAt: new Date() }]);
  for (const model of [KnowledgeBase, Flow, Agent, Suite, RunLog, Purchase]) {
    model.countDocuments = async () => 2;
  }
  Suite.countDocuments = async (filter = {}) => filter.published === true ? 1 : filter.saleMode ? 1 : 2;
  Purchase.distinct = async () => ["buyer-1"];
  Purchase.aggregate = async () => [{ _id: "active", count: 2 }];
  Purchase.find = () => queryResult([{
    id: "purchase-1",
    buyer: { name: "Buyer", email: "buyer@example.com", toString: () => "507f1f77bcf86cd799439011" },
    seller: { name: "Seller", email: "seller@example.com" },
    suite: { name: "Suite", saleMode: "one_time", currency: "usd", priceAmount: 500 },
    status: "active",
    saleMode: "one_time",
    createdAt: new Date()
  }]);
  AccountBilling.aggregate = async (pipeline) => {
    billingPipelines.push(pipeline);
    return pipeline[0].$group._id === "$subscriptionStatus"
      ? [{ _id: "active", count: 2, includedTokensRemaining: 800, topUpTokensRemaining: 200, freeTokensRemaining: 100 }]
      : [{ _id: null, includedTokensRemaining: 800, topUpTokensRemaining: 200, freeTokensRemaining: 100 }];
  };
  AccountBilling.findOne = () => queryResult({
    subscriptionStatus: "active",
    currentPeriodStart: new Date("2026-12-01T00:00:00Z"),
    currentPeriodEnd: new Date("2027-01-01T00:00:00Z"),
    freeTokensPeriod: `${new Date().getUTCFullYear()}-${String(new Date().getUTCMonth() + 1).padStart(2, "0")}`,
    freeTokensRemaining: 100,
    includedTokensRemaining: 800,
    topUpTokensRemaining: 200
  });
  RunLog.aggregate = async () => [{ _id: "2026-12-28", runs: 2, promptTokens: 10, completionTokens: 5 }];
  RunLog.find = () => queryResult([{
    id: "run-1",
    owner: { name: "Buyer", email: "buyer@example.com" },
    suite: { name: "Suite" },
    assetName: "Flow",
    assetType: "flow",
    status: "success",
    promptTokens: 10,
    completionTokens: 5,
    input: "private user input",
    output: "private model output",
    createdAt: new Date()
  }]);

  const app = express();
  app.use(cookieParser());
  app.use("/api/admin", adminRoutes);
  app.use((error, _req, res, _next) => res.status(error.status || 500).json({ message: error.message }));
  const server = app.listen(0, "127.0.0.1");
  await new Promise((resolve) => server.once("listening", resolve));
  t.after(async () => {
    await new Promise((resolve, reject) => server.close((error) => error ? reject(error) : resolve()));
    for (const [model, methods] of originals) {
      for (const [method, original] of Object.entries(methods)) model[method] = original;
    }
    for (const [key, value] of Object.entries(env)) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
  });

  const token = jwt.sign({ sub: "507f1f77bcf86cd799439011" }, process.env.JWT_SECRET);
  const response = await fetch(`http://127.0.0.1:${server.address().port}/api/admin/overview`, {
    headers: { Cookie: `session=${token}` }
  });
  assert.equal(response.status, 200);
  const overview = await response.json();
  assert.equal(overview.counts.users, 9);
  assert.equal(overview.counts.publishedSuites, 1);
  assert.equal(overview.billing.tokenBalances.includedTokensRemaining, 800);
  assert.equal(overview.activity.recentRuns[0].tokens, 15);
  assert.equal(overview.activity.recentRuns[0].input, undefined);
  assert.equal(overview.activity.recentRuns[0].output, undefined);
  assert.equal(overview.recentPurchases[0].suite.priceAmount, 500);
  assert.equal(overview.configuration.ai.sharedKeyConfigured, true);
  assert.equal(overview.configuration.ai.providerBaseUrl, "https://provider.example/v1");
  assert.equal(JSON.stringify(billingPipelines).includes("freeTokensPeriod"), true);
  assert.equal(JSON.stringify(overview).includes(secret), false);
  assert.equal(JSON.stringify(overview).includes("provider-password"), false);
  assert.equal(JSON.stringify(overview).includes("never-return-this-url-token"), false);

  const userResponse = await fetch(`http://127.0.0.1:${server.address().port}/api/admin/users/507f1f77bcf86cd799439011`, {
    headers: { Cookie: `session=${token}` }
  });
  assert.equal(userResponse.status, 200);
  const userDetails = (await userResponse.json()).item;
  assert.equal(userDetails.user.email, "admin@example.com");
  assert.equal(userDetails.billing.subscriptionStatus, "active");
  assert.equal(userDetails.billing.freeTokensRemaining, 100);
  assert.deepEqual(userDetails.assets, { knowledgeBases: 2, flows: 2, agents: 2, suites: 2 });
  assert.equal(userDetails.recentRuns[0].tokens, 15);
  assert.equal(userDetails.recentRuns[0].input, undefined);
  assert.equal(userDetails.recentRuns[0].output, undefined);
  assert.equal(userDetails.recentPurchases[0].role, "Buyer");
  assert.equal(JSON.stringify(userDetails).includes(secret), false);
});
