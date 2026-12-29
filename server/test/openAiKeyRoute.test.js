import assert from "node:assert/strict";
import test from "node:test";
import cookieParser from "cookie-parser";
import express from "express";
import jwt from "jsonwebtoken";
import User from "../src/models/User.js";
import workspaceRoutes from "../src/routes/workspace.js";

async function setupRouteTest(t, providerStatus) {
  const originalFetch = globalThis.fetch;
  const originalFindById = User.findById;
  const originalUpdateOne = User.updateOne;
  const originalJwtSecret = process.env.JWT_SECRET;
  const originalEncryptionKey = process.env.AI_KEY_ENCRYPTION_KEY;
  const originalBaseUrl = process.env.AI_BASE_URL;
  const jwtSecret = "route-test-secret";
  const userId = "507f1f77bcf86cd799439011";
  let savedKey;
  let updateCalled = false;

  process.env.JWT_SECRET = jwtSecret;
  process.env.AI_KEY_ENCRYPTION_KEY = Buffer.alloc(32, 9).toString("base64");
  process.env.AI_BASE_URL = "https://provider.test/v1";
  User.findById = async () => ({ id: userId, status: "active" });
  User.updateOne = async (_filter, update) => {
    updateCalled = true;
    savedKey = update.$set;
    return { matchedCount: 1, modifiedCount: 1 };
  };
  globalThis.fetch = async (url, options) => {
    if (String(url).startsWith("http://127.0.0.1:")) return originalFetch(url, options);
    assert.equal(options.headers.Authorization, "Bearer sk-test-key-1234");
    if (url === "https://provider.test/v1/models") {
      return { ok: providerStatus.models === 200, status: providerStatus.models };
    }
    assert.equal(url, "https://provider.test/v1/chat/completions");
    return { ok: providerStatus.completion === 200, status: providerStatus.completion };
  };

  const app = express();
  app.use(express.json());
  app.use(cookieParser());
  app.use("/api", workspaceRoutes);
  app.use((error, _req, res, _next) => {
    res.status(error.status || 500).json({ message: error.message });
  });
  const server = app.listen(0, "127.0.0.1");
  await new Promise((resolve) => server.once("listening", resolve));
  t.after(async () => {
    await new Promise((resolve, reject) => server.close((error) => error ? reject(error) : resolve()));
    globalThis.fetch = originalFetch;
    User.findById = originalFindById;
    User.updateOne = originalUpdateOne;
    if (originalJwtSecret === undefined) delete process.env.JWT_SECRET;
    else process.env.JWT_SECRET = originalJwtSecret;
    if (originalEncryptionKey === undefined) delete process.env.AI_KEY_ENCRYPTION_KEY;
    else process.env.AI_KEY_ENCRYPTION_KEY = originalEncryptionKey;
    if (originalBaseUrl === undefined) delete process.env.AI_BASE_URL;
    else process.env.AI_BASE_URL = originalBaseUrl;
  });

  const token = jwt.sign({ sub: userId }, jwtSecret);
  const response = await originalFetch(`http://127.0.0.1:${server.address().port}/api/workspace/openai-key`, {
    method: "PUT",
    headers: {
      "Content-Type": "application/json",
      Cookie: `session=${token}`
    },
    body: JSON.stringify({ apiKey: "sk-test-key-1234" })
  });
  return { response, getSavedKey: () => savedKey, wasUpdateCalled: () => updateCalled };
}

test("valid personal key is validated and encrypted before it is saved", async (t) => {
  const { response, getSavedKey, wasUpdateCalled } = await setupRouteTest(t, { models: 200, completion: 200 });
  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), { configured: true, lastFour: "1234" });
  assert.equal(wasUpdateCalled(), true);
  assert.notEqual(getSavedKey().openAiKeyCiphertext, "sk-test-key-1234");
});

test("rejected personal key is not saved and returns an actionable error", async (t) => {
  const { response, wasUpdateCalled } = await setupRouteTest(t, { models: 401, completion: 401 });
  assert.equal(response.status, 400);
  assert.match((await response.json()).message, /HTTP 401/);
  assert.equal(wasUpdateCalled(), false);
});

test("key with restricted model listing is saved when a test completion succeeds", async (t) => {
  const { response, wasUpdateCalled } = await setupRouteTest(t, { models: 403, completion: 200 });
  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), { configured: true, lastFour: "1234" });
  assert.equal(wasUpdateCalled(), true);
});
