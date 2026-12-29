import assert from "node:assert/strict";
import test from "node:test";
import {
  decryptOpenAiKey,
  encryptOpenAiKey,
  validateOpenAiKey
} from "../src/services/userOpenAiKey.js";

test("creator OpenAI keys are encrypted and can be decrypted with the configured server secret", () => {
  const originalSecret = process.env.AI_KEY_ENCRYPTION_KEY;
  process.env.AI_KEY_ENCRYPTION_KEY = Buffer.alloc(32, 7).toString("base64");
  try {
    const apiKey = "sk-test-creator-private-key";
    const encrypted = encryptOpenAiKey(apiKey);

    assert.notEqual(encrypted.openAiKeyCiphertext, apiKey);
    assert.equal(decryptOpenAiKey(encrypted), apiKey);
    assert.equal(decryptOpenAiKey(null), null);
    assert.throws(
      () => decryptOpenAiKey({ ...encrypted, openAiKeyAuthTag: Buffer.alloc(16).toString("base64") }),
      (error) => error.status === 503
    );
  } finally {
    if (originalSecret === undefined) delete process.env.AI_KEY_ENCRYPTION_KEY;
    else process.env.AI_KEY_ENCRYPTION_KEY = originalSecret;
  }
});

test("creator OpenAI key encryption fails clearly without a 32-byte server secret", () => {
  const originalSecret = process.env.AI_KEY_ENCRYPTION_KEY;
  delete process.env.AI_KEY_ENCRYPTION_KEY;
  try {
    assert.throws(() => encryptOpenAiKey("sk-test"), (error) => error.status === 503);
  } finally {
    if (originalSecret !== undefined) process.env.AI_KEY_ENCRYPTION_KEY = originalSecret;
  }
});

test("valid API keys are checked against the configured provider without a generation request", async () => {
  const originalFetch = globalThis.fetch;
  const originalBaseUrl = process.env.AI_BASE_URL;
  process.env.AI_BASE_URL = "https://provider.example/v1/";
  try {
    globalThis.fetch = async (url, options) => {
      assert.equal(url, "https://provider.example/v1/models");
      assert.equal(options.headers.Authorization, "Bearer sk-test-key");
      assert.equal(options.method, "GET");
      return { ok: true, status: 200 };
    };

    await validateOpenAiKey("sk-test-key");
  } finally {
    globalThis.fetch = originalFetch;
    if (originalBaseUrl === undefined) delete process.env.AI_BASE_URL;
    else process.env.AI_BASE_URL = originalBaseUrl;
  }
});

test("valid API keys with restricted model listing are checked with a one-token test request", async () => {
  const originalFetch = globalThis.fetch;
  const originalBaseUrl = process.env.AI_BASE_URL;
  const originalModel = process.env.AI_MODEL;
  process.env.AI_BASE_URL = "https://provider.example/v1";
  process.env.AI_MODEL = "test-model";
  const requests = [];
  try {
    globalThis.fetch = async (url, options) => {
      requests.push({ url, options });
      return url.endsWith("/models")
        ? { ok: false, status: 403 }
        : { ok: true, status: 200 };
    };

    await validateOpenAiKey("sk-test-key");
    assert.equal(requests.length, 2);
    assert.equal(requests[1].url, "https://provider.example/v1/chat/completions");
    assert.equal(JSON.parse(requests[1].options.body).model, "test-model");
    assert.equal(JSON.parse(requests[1].options.body).max_tokens, 1);
  } finally {
    globalThis.fetch = originalFetch;
    if (originalBaseUrl === undefined) delete process.env.AI_BASE_URL;
    else process.env.AI_BASE_URL = originalBaseUrl;
    if (originalModel === undefined) delete process.env.AI_MODEL;
    else process.env.AI_MODEL = originalModel;
  }
});

test("rejected API keys return a clear validation error", async () => {
  const originalFetch = globalThis.fetch;
  try {
    globalThis.fetch = async () => ({ ok: false, status: 401 });

    await assert.rejects(
      () => validateOpenAiKey("sk-invalid-key"),
      (error) => error.status === 400 && /HTTP 401/.test(error.message)
    );
  } finally {
    globalThis.fetch = originalFetch;
  }
});
