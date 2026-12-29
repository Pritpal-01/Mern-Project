import assert from "node:assert/strict";
import test from "node:test";
import RunLog from "../src/models/RunLog.js";
import { callModel, executeFlow } from "../src/services/aiExecution.js";

test("shared Suite execution preserves SmartForm validation and records runs for the customer", async () => {
  const originalFetch = globalThis.fetch;
  const originalCreate = RunLog.create;
  let recordedRun;
  let providerCalls = 0;
  try {
    globalThis.fetch = async (_url, options) => {
      providerCalls += 1;
      assert.equal(options.headers.Authorization, "Bearer creator-test-key");
      const request = JSON.parse(options.body);
      assert.match(request.messages[0].content, /Write for Launch/);
      return {
        ok: true,
        json: async () => ({
          choices: [{ message: { content: "AI draft" } }],
          usage: { prompt_tokens: 4, completion_tokens: 3 }
        })
      };
    };
    RunLog.create = async (entry) => { recordedRun = entry; return entry; };

    const flow = {
      id: "flow-id",
      name: "Launch draft",
      mode: "form",
      prompt: "Write a draft",
      fields: [{ name: "topic", label: "Topic", required: true }],
      steps: [{ title: "Draft", instructions: "Write for {{topic}}" }],
      knowledgeBase: null
    };
    const result = await executeFlow(flow, { values: { topic: "Launch" } }, "buyer-id", "suite-id", { apiKey: "creator-test-key", billingUserId: null });

    assert.equal(result.output, "AI draft");
    assert.equal(result.usage.promptTokens, 4);
    assert.equal(recordedRun.owner, "buyer-id");
    assert.equal(recordedRun.suite, "suite-id");
    assert.equal(recordedRun.assetType, "flow");
    await assert.rejects(() => executeFlow(flow, { values: {} }, "buyer-id", null, { apiKey: "creator-test-key", billingUserId: null }), (error) => error.status === 400);
    await assert.rejects(() => callModel([], { apiKey: "", billingUserId: null }), (error) => error.status === 409);
    assert.equal(providerCalls, 1);
  } finally {
    globalThis.fetch = originalFetch;
    RunLog.create = originalCreate;
  }
});
