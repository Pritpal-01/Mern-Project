import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto";
import User from "../models/User.js";
import { hasActiveMorrowPlan } from "./morrowBilling.js";

function encryptionKey() {
  const key = Buffer.from(process.env.AI_KEY_ENCRYPTION_KEY || "", "base64");
  if (key.length !== 32) {
    const error = new Error("Set AI_KEY_ENCRYPTION_KEY to a base64-encoded 32-byte secret before saving OpenAI keys.");
    error.status = 503;
    throw error;
  }
  return key;
}

function configurationError() {
  const error = new Error("The saved OpenAI key cannot be decrypted. Verify AI_KEY_ENCRYPTION_KEY has not changed.");
  error.status = 503;
  return error;
}

async function fetchForKeyValidation(url, options) {
  try {
    return await fetch(url, { ...options, signal: AbortSignal.timeout(10000) });
  } catch (cause) {
    const error = new Error(cause.name === "TimeoutError"
      ? "The AI provider took too long to validate this key. Please try again."
      : "Could not reach the AI provider to validate this key. Check your connection and try again.");
    error.status = 503;
    throw error;
  }
}

function throwKeyValidationError(response) {
  if (response.status === 401) {
    const error = new Error("The AI provider returned HTTP 401. For OpenAI, use a secret key from platform.openai.com/api-keys; paste the complete key without quotes or a Bearer prefix, and make sure it has not been revoked.");
    error.status = 400;
    throw error;
  }
  if (response.status === 403) {
    const error = new Error("This API key does not have permission to use the configured model. Check its permissions.");
    error.status = 400;
    throw error;
  }
  const error = new Error(response.status === 429
    ? "The AI provider is rate-limiting key validation. Wait a moment and try again."
    : `The AI provider could not validate this key (HTTP ${response.status}). Check the provider settings and retry.`);
  error.status = response.status === 429 ? 429 : 502;
  throw error;
}

export async function validateOpenAiKey(apiKey) {
  const baseUrl = (process.env.AI_BASE_URL || "https://api.openai.com/v1").replace(/\/+$/, "");
  const headers = { Authorization: `Bearer ${apiKey}` };
  const modelsResponse = await fetchForKeyValidation(`${baseUrl}/models`, {
    method: "GET",
    headers
  });
  if (modelsResponse.ok) return;
  if (![401, 403, 404, 405].includes(modelsResponse.status)) {
    throwKeyValidationError(modelsResponse);
  }

  const completionResponse = await fetchForKeyValidation(`${baseUrl}/chat/completions`, {
    method: "POST",
    headers: { ...headers, "Content-Type": "application/json" },
    body: JSON.stringify({
      model: process.env.AI_MODEL || "gpt-4o-mini",
      messages: [{ role: "user", content: "Reply OK." }],
      temperature: 0,
      max_tokens: 1
    })
  });
  if (!completionResponse.ok) throwKeyValidationError(completionResponse);
}

export function encryptOpenAiKey(apiKey) {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", encryptionKey(), iv);
  const ciphertext = Buffer.concat([cipher.update(apiKey, "utf8"), cipher.final()]);
  return {
    openAiKeyCiphertext: ciphertext.toString("base64"),
    openAiKeyIv: iv.toString("base64"),
    openAiKeyAuthTag: cipher.getAuthTag().toString("base64")
  };
}

export function decryptOpenAiKey(user) {
  const parts = [user?.openAiKeyCiphertext, user?.openAiKeyIv, user?.openAiKeyAuthTag];
  if (!parts.some(Boolean)) return null;
  if (!parts.every(Boolean)) throw configurationError();

  const key = encryptionKey();
  try {
    const decipher = createDecipheriv("aes-256-gcm", key, Buffer.from(user.openAiKeyIv, "base64"));
    decipher.setAuthTag(Buffer.from(user.openAiKeyAuthTag, "base64"));
    return Buffer.concat([
      decipher.update(Buffer.from(user.openAiKeyCiphertext, "base64")),
      decipher.final()
    ]).toString("utf8");
  } catch {
    throw configurationError();
  }
}

export async function readUserOpenAiKey(userId) {
  const user = await User.findById(userId)
    .select("+openAiKeyCiphertext +openAiKeyIv +openAiKeyAuthTag");
  return decryptOpenAiKey(user);
}

export async function resolveUserAiCredential(userId, { allowFreeAllowance = false } = {}) {
  const personalKey = await readUserOpenAiKey(userId);
  if (personalKey) return { apiKey: personalKey, billingUserId: null };
  if (!process.env.AI_API_KEY) {
    const error = new Error("Save your own OpenAI key or ask the app administrator to configure AI_API_KEY.");
    error.status = 503;
    throw error;
  }
  const planActive = await hasActiveMorrowPlan(userId);
  if (!planActive && !allowFreeAllowance) {
    const error = new Error("Using the app's shared AI key requires an active Morrow subscription. Add your own key or view Plan & usage.");
    error.status = 402;
    throw error;
  }
  return {
    apiKey: process.env.AI_API_KEY,
    billingUserId: userId,
    billingMode: planActive ? "morrow" : "free"
  };
}
