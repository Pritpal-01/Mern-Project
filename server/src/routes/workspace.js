import { randomBytes } from "node:crypto";
import { Router } from "express";
import mongoose from "mongoose";
import Agent from "../models/Agent.js";
import Flow from "../models/Flow.js";
import KnowledgeBase from "../models/KnowledgeBase.js";
import RunLog from "../models/RunLog.js";
import Suite from "../models/Suite.js";
import User from "../models/User.js";
import { optionalAuth, requireAuth } from "../middleware/requireAuth.js";
import { uploadKnowledgeFile } from "../middleware/upload.js";
import { executeAgent, executeFlow } from "../services/aiExecution.js";
import { hasSuiteAccess } from "../services/marketAccess.js";
import {
  encryptOpenAiKey,
  readUserOpenAiKey,
  resolveUserAiCredential,
  validateOpenAiKey
} from "../services/userOpenAiKey.js";
import {
  hasActiveMorrowPlan,
  morrowBillingConfig,
  requireMorrowPlan
} from "../services/morrowBilling.js";
import {
  extractKnowledgeFile,
  MAX_KNOWLEDGEBASE_TEXT_BYTES,
  MAX_SOURCE_TEXT_CHARS
} from "../utils/extractKnowledgeFile.js";

const router = Router();
const idIsValid = (id) => mongoose.isValidObjectId(id);
const trim = (value) => typeof value === "string" ? value.trim() : "";

function knowledgeBaseSummary(item) {
  return {
    _id: item.id,
    name: item.name,
    description: item.description,
    documents: item.documents.map((document) => ({
      _id: document.id,
      title: document.title,
      createdAt: document.createdAt
    })),
    createdAt: item.createdAt,
    updatedAt: item.updatedAt
  };
}

function flowFields(input, mode) {
  if (!Array.isArray(input)) return [];
  if (input.length > 20) {
    const error = new Error("A Flow can have up to 20 input fields.");
    error.status = 400;
    throw error;
  }
  const fields = input.map((field) => ({
    name: trim(field.name),
    label: trim(field.label),
    required: field.required !== false
  }));
  if (mode === "form" && fields.some((field) =>
    !/^[a-zA-Z][a-zA-Z0-9_]{0,39}$/.test(field.name) || !field.label || field.label.length > 100
  )) {
    const error = new Error("Form fields need a short label and a key starting with a letter.");
    error.status = 400;
    throw error;
  }
  return fields;
}

function flowSteps(input, prompt, mode) {
  if (mode === "copilot") return [{ title: "Conversation", instructions: prompt }];
  const steps = Array.isArray(input) ? input : [{ title: "Generate", instructions: prompt }];
  if (!steps.length || steps.length > 10) {
    const error = new Error("A SmartForm needs between 1 and 10 AI steps.");
    error.status = 400;
    throw error;
  }
  const normalized = steps.map((step, index) => ({
    title: trim(step.title) || `Step ${index + 1}`,
    instructions: trim(step.instructions)
  }));
  if (normalized.some((step) => step.title.length > 100 || !step.instructions || step.instructions.length > 8000)) {
    const error = new Error("Each AI step needs a title and instructions (up to 8,000 characters).");
    error.status = 400;
    throw error;
  }
  return normalized;
}

function conversationStarters(input) {
  if (input === undefined) return [];
  if (!Array.isArray(input) || input.length > 4) {
    const error = new Error("A Copilot can have up to 4 conversation starters.");
    error.status = 400;
    throw error;
  }
  const starters = input.map(trim).filter(Boolean);
  if (starters.some((starter) => starter.length > 120)) {
    const error = new Error("Conversation starters must be 120 characters or fewer.");
    error.status = 400;
    throw error;
  }
  return starters;
}

function suitePricing(input) {
  const saleMode = ["free", "one_time", "subscription"].includes(input.saleMode) ? input.saleMode : "";
  const currency = ["usd", "inr", "eur", "gbp"].includes(input.currency) ? input.currency : "";
  const billingInterval = ["month", "year"].includes(input.billingInterval) ? input.billingInterval : "month";
  const priceAmount = saleMode === "free" ? 0 : Number(input.priceAmount);
  if (!saleMode || !currency || !Number.isSafeInteger(priceAmount) || (saleMode !== "free" && (priceAmount < 50 || priceAmount > 100000000))) {
    const error = new Error("Choose a valid sale type, currency, and price (at least 0.50 and no more than 1,000,000).");
    error.status = 400;
    throw error;
  }
  return { saleMode, priceAmount, currency, billingInterval };
}

async function ensureFreeAssetLimit(owner) {
  if (await hasActiveMorrowPlan(owner)) return;
  const [flows, agents] = await Promise.all([
    Flow.countDocuments({ owner }),
    Agent.countDocuments({ owner })
  ]);
  const limit = morrowBillingConfig().freeAssetLimit;
  if (flows + agents >= limit) {
    const error = new Error(`Free accounts can create up to ${limit} Flows and Agents combined. Subscribe to increase your limit.`);
    error.status = 402;
    throw error;
  }
}

async function ensureSellerCanSell(owner) {
  await requireMorrowPlan(owner);
  await resolveUserAiCredential(owner);
}

async function getOwnedKnowledgeBase(id, owner) {
  if (!id) return null;
  if (!idIsValid(id)) {
    const error = new Error("Knowledgebase selection is invalid.");
    error.status = 400;
    throw error;
  }
  const knowledgeBase = await KnowledgeBase.findOne({ _id: id, owner });
  if (!knowledgeBase) {
    const error = new Error("The selected knowledgebase was not found.");
    error.status = 404;
    throw error;
  }
  return knowledgeBase;
}

router.get("/public/suites/:slug", optionalAuth, async (req, res, next) => {
  try {
    const suite = await Suite.findOne({ slug: req.params.slug })
      .populate("owner", "name")
      .populate("flows", "name description mode fields conversationStarters inputPlaceholder")
      .populate("agents", "name description");
    if (!suite) return res.status(404).json({ message: "This published suite was not found." });
    const ownerView = req.userId && String(suite.owner._id) === req.userId;
    const entitledView = req.userId && suite.saleMode !== "free" && await hasSuiteAccess(suite, req.userId);
    if (!suite.published && !ownerView && !entitledView) return res.status(404).json({ message: "This published suite was not found." });
    return res.json({
      suite: {
        _id: suite.id,
        name: suite.name,
        description: suite.description,
        brandColor: suite.brandColor,
        sellerName: suite.owner.name,
        saleMode: suite.saleMode,
        priceAmount: suite.priceAmount,
        currency: suite.currency,
        billingInterval: suite.billingInterval,
        flows: suite.flows,
        agents: suite.agents
      }
    });
  } catch (error) {
    return next(error);
  }
});

router.use(requireAuth);

router.get("/workspace/openai-key", async (req, res, next) => {
  try {
    const apiKey = await readUserOpenAiKey(req.userId);
    return res.json({ configured: Boolean(apiKey), lastFour: apiKey ? apiKey.slice(-4) : "" });
  } catch (error) {
    return next(error);
  }
});

router.put("/workspace/openai-key", async (req, res, next) => {
  try {
    const apiKey = trim(req.body.apiKey);
    if (!apiKey || apiKey.length > 512) {
      return res.status(400).json({ message: "Enter an OpenAI API key up to 512 characters long." });
    }
    await validateOpenAiKey(apiKey);
    const encrypted = encryptOpenAiKey(apiKey);
    await User.updateOne({ _id: req.userId }, { $set: encrypted });
    return res.json({ configured: true, lastFour: apiKey.slice(-4) });
  } catch (error) {
    return next(error);
  }
});

router.delete("/workspace/openai-key", async (req, res, next) => {
  try {
    await User.updateOne({ _id: req.userId }, {
      $unset: {
        openAiKeyCiphertext: "",
        openAiKeyIv: "",
        openAiKeyAuthTag: ""
      }
    });
    return res.json({ configured: false, lastFour: "" });
  } catch (error) {
    return next(error);
  }
});

router.get("/public/suites/:slug/access", async (req, res, next) => {
  try {
    const suite = await Suite.findOne({ slug: req.params.slug });
    if (!suite) return res.status(404).json({ message: "This published suite was not found." });
    const isOwner = String(suite.owner) === req.userId;
    const hasAccess = (suite.published && suite.saleMode === "free") || isOwner || (suite.saleMode !== "free" && await hasSuiteAccess(suite, req.userId));
    return res.json({ hasAccess, owner: String(suite.owner) === req.userId });
  } catch (error) {
    return next(error);
  }
});

router.post("/public/suites/:slug/flows/:flowId/run", async (req, res, next) => {
  try {
    if (!idIsValid(req.params.flowId)) return res.status(400).json({ message: "Flow ID is invalid." });
    const suite = await Suite.findOne({ slug: req.params.slug });
    if (!suite || !suite.flows.some((id) => String(id) === req.params.flowId)) {
      return res.status(404).json({ message: "This Flow is not included in the published Suite." });
    }
    if (!suite.published && suite.saleMode === "free" && String(suite.owner) !== req.userId) {
      return res.status(404).json({ message: "This published Suite was not found." });
    }
    if (!await hasSuiteAccess(suite, req.userId)) return res.status(403).json({ message: "Purchase this Suite to run its tools." });
    if (suite.saleMode !== "free" && req.body?.sellerDataConsent !== true) {
      return res.status(400).json({ message: "Confirm the Suite data-sharing notice before running this tool." });
    }
    const flow = await Flow.findOne({ _id: req.params.flowId, owner: suite.owner }).populate("knowledgeBase");
    if (!flow) return res.status(404).json({ message: "Flow not found." });
    const credential = await resolveUserAiCredential(suite.owner);
    return res.json(await executeFlow(flow, req.body, req.userId, suite._id, credential));
  } catch (error) {
    return next(error);
  }
});

router.post("/public/suites/:slug/agents/:agentId/chat", async (req, res, next) => {
  try {
    if (!idIsValid(req.params.agentId)) return res.status(400).json({ message: "Agent ID is invalid." });
    const suite = await Suite.findOne({ slug: req.params.slug });
    if (!suite || !suite.agents.some((id) => String(id) === req.params.agentId)) {
      return res.status(404).json({ message: "This Agent is not included in the published Suite." });
    }
    if (!suite.published && suite.saleMode === "free" && String(suite.owner) !== req.userId) {
      return res.status(404).json({ message: "This published Suite was not found." });
    }
    if (!await hasSuiteAccess(suite, req.userId)) return res.status(403).json({ message: "Purchase this Suite to run its tools." });
    if (suite.saleMode !== "free" && req.body?.sellerDataConsent !== true) {
      return res.status(400).json({ message: "Confirm the Suite data-sharing notice before running this tool." });
    }
    const agent = await Agent.findOne({ _id: req.params.agentId, owner: suite.owner }).populate("knowledgeBase");
    if (!agent) return res.status(404).json({ message: "Agent not found." });
    const credential = await resolveUserAiCredential(suite.owner);
    return res.json(await executeAgent(agent, req.body, req.userId, suite._id, credential));
  } catch (error) {
    return next(error);
  }
});

router.get("/workspace/summary", async (req, res, next) => {
  try {
    const owner = req.userId;
    const [knowledgeBases, flows, agents, suites, runs, recentRuns] = await Promise.all([
      KnowledgeBase.countDocuments({ owner }),
      Flow.countDocuments({ owner }),
      Agent.countDocuments({ owner }),
      Suite.countDocuments({ owner }),
      RunLog.countDocuments({ owner }),
      RunLog.find({ owner }).sort({ createdAt: -1 }).limit(5).select("assetType assetName status createdAt")
    ]);
    return res.json({ counts: { knowledgeBases, flows, agents, suites, runs }, recentRuns });
  } catch (error) {
    return next(error);
  }
});

router.get("/knowledge", async (req, res, next) => {
  try {
    const items = await KnowledgeBase.find({ owner: req.userId })
      .select("-documents.content")
      .sort({ updatedAt: -1 });
    return res.json({ items });
  } catch (error) {
    return next(error);
  }
});

router.post("/knowledge", async (req, res, next) => {
  try {
    const name = trim(req.body.name);
    const description = trim(req.body.description);
    if (!name || name.length > 100) return res.status(400).json({ message: "Enter a knowledgebase name under 100 characters." });
    const item = await KnowledgeBase.create({ owner: req.userId, name, description });
    return res.status(201).json({ item });
  } catch (error) {
    return next(error);
  }
});

router.post("/knowledge/:id/documents", uploadKnowledgeFile, async (req, res, next) => {
  try {
    if (!idIsValid(req.params.id)) return res.status(400).json({ message: "Knowledgebase ID is invalid." });
    const extracted = req.file ? await extractKnowledgeFile(req.file) : null;
    const title = trim(req.body.title) || extracted?.title || "";
    const content = (extracted?.content ?? trim(req.body.content));
    if (!title || title.length > 160 || !content || content.length > MAX_SOURCE_TEXT_CHARS) {
      return res.status(400).json({ message: "Enter a source title and text between 1 and 500,000 characters." });
    }
    const sourceBytes = Buffer.byteLength(content, "utf8");
    if (sourceBytes > MAX_KNOWLEDGEBASE_TEXT_BYTES) {
      return res.status(413).json({ message: "The extracted text is too large to store in one source." });
    }
    const item = await KnowledgeBase.findOne({ _id: req.params.id, owner: req.userId });
    if (!item) return res.status(404).json({ message: "Knowledgebase not found." });
    if (item.documents.length >= 100) return res.status(400).json({ message: "A knowledgebase can contain up to 100 text sources." });
    const existingBytes = item.documents.reduce((total, document) => total + Buffer.byteLength(document.content, "utf8"), 0);
    if (existingBytes + sourceBytes > MAX_KNOWLEDGEBASE_TEXT_BYTES) {
      return res.status(413).json({ message: "This knowledgebase can store up to 8 MB of extracted text. Delete a source or create another knowledgebase." });
    }
    item.documents.push({ title, content });
    await item.save();
    return res.status(201).json({ item: knowledgeBaseSummary(item) });
  } catch (error) {
    return next(error);
  }
});

router.delete("/knowledge/:id", async (req, res, next) => {
  try {
    if (!idIsValid(req.params.id)) return res.status(400).json({ message: "Knowledgebase ID is invalid." });
    const item = await KnowledgeBase.findOneAndDelete({ _id: req.params.id, owner: req.userId });
    if (!item) return res.status(404).json({ message: "Knowledgebase not found." });
    await Promise.all([
      Flow.updateMany({ owner: req.userId, knowledgeBase: item.id }, { $set: { knowledgeBase: null } }),
      Agent.updateMany({ owner: req.userId, knowledgeBase: item.id }, { $set: { knowledgeBase: null } })
    ]);
    return res.json({ message: "Knowledgebase deleted." });
  } catch (error) {
    return next(error);
  }
});

router.get("/flows", async (req, res, next) => {
  try {
    const items = await Flow.find({ owner: req.userId }).populate("knowledgeBase", "name").sort({ updatedAt: -1 });
    return res.json({ items });
  } catch (error) {
    return next(error);
  }
});

router.post("/flows", async (req, res, next) => {
  try {
    const name = trim(req.body.name);
    const prompt = trim(req.body.prompt);
    const description = trim(req.body.description);
    const mode = req.body.mode === "copilot" ? "copilot" : "form";
    if (!name || name.length > 100 || !prompt || prompt.length > 8000) {
      return res.status(400).json({ message: "A flow name and instructions (up to 8,000 characters) are required." });
    }
    await ensureFreeAssetLimit(req.userId);
    const knowledgeBase = await getOwnedKnowledgeBase(req.body.knowledgeBaseId, req.userId);
    const fields = flowFields(req.body.fields, mode);
    const steps = flowSteps(req.body.steps, prompt, mode);
    const starters = mode === "copilot" ? conversationStarters(req.body.conversationStarters) : [];
    const inputPlaceholder = mode === "copilot" && trim(req.body.inputPlaceholder)
      ? trim(req.body.inputPlaceholder).slice(0, 100)
      : "Ask a question…";
    const item = await Flow.create({
      owner: req.userId, name, prompt: steps[0].instructions, description, mode, fields, steps,
      conversationStarters: starters, inputPlaceholder,
      knowledgeBase: knowledgeBase?._id || null,
      published: Boolean(req.body.published)
    });
    return res.status(201).json({ item });
  } catch (error) {
    return next(error);
  }
});

router.patch("/flows/:id", async (req, res, next) => {
  try {
    if (!idIsValid(req.params.id)) return res.status(400).json({ message: "Flow ID is invalid." });
    const item = await Flow.findOne({ _id: req.params.id, owner: req.userId });
    if (!item) return res.status(404).json({ message: "Flow not found." });
    const name = trim(req.body.name);
    const prompt = trim(req.body.prompt);
    const mode = req.body.mode === "copilot" ? "copilot" : "form";
    if (!name || name.length > 100 || !prompt || prompt.length > 8000) {
      return res.status(400).json({ message: "A flow name and instructions (up to 8,000 characters) are required." });
    }
    const knowledgeBase = await getOwnedKnowledgeBase(req.body.knowledgeBaseId, req.userId);
    const fields = flowFields(req.body.fields, mode);
    const steps = flowSteps(req.body.steps, prompt, mode);
    item.name = name;
    item.description = trim(req.body.description);
    item.mode = mode;
    item.prompt = steps[0].instructions;
    item.steps = steps;
    item.fields = fields;
    item.conversationStarters = mode === "copilot" ? conversationStarters(req.body.conversationStarters) : [];
    item.inputPlaceholder = mode === "copilot" && trim(req.body.inputPlaceholder)
      ? trim(req.body.inputPlaceholder).slice(0, 100)
      : "Ask a question…";
    item.knowledgeBase = knowledgeBase?._id || null;
    await item.save();
    return res.json({ item });
  } catch (error) {
    return next(error);
  }
});

router.delete("/flows/:id", async (req, res, next) => {
  try {
    if (!idIsValid(req.params.id)) return res.status(400).json({ message: "Flow ID is invalid." });
    const item = await Flow.findOneAndDelete({ _id: req.params.id, owner: req.userId });
    if (!item) return res.status(404).json({ message: "Flow not found." });
    await Suite.updateMany({ owner: req.userId }, { $pull: { flows: item._id } });
    return res.json({ message: "Flow deleted." });
  } catch (error) {
    return next(error);
  }
});

router.post("/flows/:id/run", async (req, res, next) => {
  try {
    if (!idIsValid(req.params.id)) return res.status(400).json({ message: "Flow ID is invalid." });
    const flow = await Flow.findOne({ _id: req.params.id, owner: req.userId }).populate("knowledgeBase");
    if (!flow) return res.status(404).json({ message: "Flow not found." });
    const credential = await resolveUserAiCredential(req.userId, { allowFreeAllowance: true });
    const result = await executeFlow(flow, req.body, req.userId, null, credential);
    return res.json(result);
  } catch (error) {
    return next(error);
  }
});

router.get("/agents", async (req, res, next) => {
  try {
    const items = await Agent.find({ owner: req.userId }).populate("knowledgeBase", "name").sort({ updatedAt: -1 });
    return res.json({ items });
  } catch (error) {
    return next(error);
  }
});

router.post("/agents", async (req, res, next) => {
  try {
    const name = trim(req.body.name);
    const instructions = trim(req.body.instructions);
    if (!name || name.length > 100 || !instructions || instructions.length > 8000) {
      return res.status(400).json({ message: "An agent name and instructions (up to 8,000 characters) are required." });
    }
    await ensureFreeAssetLimit(req.userId);
    const knowledgeBase = await getOwnedKnowledgeBase(req.body.knowledgeBaseId, req.userId);
    const item = await Agent.create({
      owner: req.userId, name, instructions, description: trim(req.body.description),
      knowledgeBase: knowledgeBase?._id || null,
      published: Boolean(req.body.published)
    });
    return res.status(201).json({ item });
  } catch (error) {
    return next(error);
  }
});

router.patch("/agents/:id", async (req, res, next) => {
  try {
    if (!idIsValid(req.params.id)) return res.status(400).json({ message: "Agent ID is invalid." });
    const item = await Agent.findOne({ _id: req.params.id, owner: req.userId });
    if (!item) return res.status(404).json({ message: "Agent not found." });
    const name = trim(req.body.name);
    const instructions = trim(req.body.instructions);
    if (!name || name.length > 100 || !instructions || instructions.length > 8000) {
      return res.status(400).json({ message: "An agent name and instructions (up to 8,000 characters) are required." });
    }
    const knowledgeBase = await getOwnedKnowledgeBase(req.body.knowledgeBaseId, req.userId);
    item.name = name;
    item.description = trim(req.body.description);
    item.instructions = instructions;
    item.knowledgeBase = knowledgeBase?._id || null;
    await item.save();
    return res.json({ item });
  } catch (error) {
    return next(error);
  }
});

router.delete("/agents/:id", async (req, res, next) => {
  try {
    if (!idIsValid(req.params.id)) return res.status(400).json({ message: "Agent ID is invalid." });
    const item = await Agent.findOneAndDelete({ _id: req.params.id, owner: req.userId });
    if (!item) return res.status(404).json({ message: "Agent not found." });
    await Suite.updateMany({ owner: req.userId }, { $pull: { agents: item._id } });
    return res.json({ message: "Agent deleted." });
  } catch (error) {
    return next(error);
  }
});

router.post("/agents/:id/chat", async (req, res, next) => {
  try {
    if (!idIsValid(req.params.id)) return res.status(400).json({ message: "Agent ID is invalid." });
    const agent = await Agent.findOne({ _id: req.params.id, owner: req.userId }).populate("knowledgeBase");
    if (!agent) return res.status(404).json({ message: "Agent not found." });
    const credential = await resolveUserAiCredential(req.userId, { allowFreeAllowance: true });
    const result = await executeAgent(agent, req.body, req.userId, null, credential);
    return res.json(result);
  } catch (error) {
    return next(error);
  }
});

router.get("/suites", async (req, res, next) => {
  try {
    const items = await Suite.find({ owner: req.userId })
      .populate("flows", "name description mode")
      .populate("agents", "name description")
      .sort({ updatedAt: -1 });
    return res.json({ items });
  } catch (error) {
    return next(error);
  }
});

router.post("/suites", async (req, res, next) => {
  try {
    const name = trim(req.body.name);
    if (!name || name.length > 100) return res.status(400).json({ message: "Enter a suite name under 100 characters." });
    const pricing = suitePricing(req.body);
    if (pricing.saleMode !== "free") await ensureSellerCanSell(req.userId);
    const flowIds = Array.isArray(req.body.flowIds) ? [...new Set(req.body.flowIds)] : [];
    const agentIds = Array.isArray(req.body.agentIds) ? [...new Set(req.body.agentIds)] : [];
    if ([...flowIds, ...agentIds].some((id) => !idIsValid(id))) return res.status(400).json({ message: "An asset selection is invalid." });
    const [flows, agents] = await Promise.all([
      Flow.find({ owner: req.userId, _id: { $in: flowIds } }).select("_id"),
      Agent.find({ owner: req.userId, _id: { $in: agentIds } }).select("_id")
    ]);
    if (flows.length !== flowIds.length || agents.length !== agentIds.length) {
      return res.status(400).json({ message: "Suites can only include assets from your workspace." });
    }
    const slug = `${name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 48) || "suite"}-${randomBytes(3).toString("hex")}`;
    const item = await Suite.create({
      owner: req.userId, name, slug, description: trim(req.body.description),
      brandColor: /^#[0-9a-fA-F]{6}$/.test(req.body.brandColor) ? req.body.brandColor : "#345f55",
      flows: flowIds, agents: agentIds, ...pricing, published: Boolean(req.body.published)
    });
    return res.status(201).json({ item });
  } catch (error) {
    return next(error);
  }
});

router.patch("/suites/:id", async (req, res, next) => {
  try {
    if (!idIsValid(req.params.id)) return res.status(400).json({ message: "Suite ID is invalid." });
    const item = await Suite.findOne({ _id: req.params.id, owner: req.userId });
    if (!item) return res.status(404).json({ message: "Suite not found." });
    if (typeof req.body.published === "boolean" && Object.keys(req.body).length === 1) {
      if (req.body.published && item.saleMode !== "free") await ensureSellerCanSell(req.userId);
      item.published = req.body.published;
    } else {
      const name = trim(req.body.name);
      if (!name || name.length > 100) return res.status(400).json({ message: "Enter a Suite name under 100 characters." });
      const pricing = suitePricing(req.body);
      const flowIds = Array.isArray(req.body.flowIds) ? [...new Set(req.body.flowIds)] : [];
      const agentIds = Array.isArray(req.body.agentIds) ? [...new Set(req.body.agentIds)] : [];
      if ([...flowIds, ...agentIds].some((id) => !idIsValid(id))) return res.status(400).json({ message: "An asset selection is invalid." });
      const [flows, agents] = await Promise.all([
        Flow.find({ owner: req.userId, _id: { $in: flowIds } }).select("_id"),
        Agent.find({ owner: req.userId, _id: { $in: agentIds } }).select("_id")
      ]);
      if (flows.length !== flowIds.length || agents.length !== agentIds.length) {
        return res.status(400).json({ message: "Suites can only include assets from your workspace." });
      }
      if (pricing.saleMode !== "free") await ensureSellerCanSell(req.userId);
      item.name = name;
      item.description = trim(req.body.description);
      item.brandColor = /^#[0-9a-fA-F]{6}$/.test(req.body.brandColor) ? req.body.brandColor : item.brandColor;
      item.flows = flowIds;
      item.agents = agentIds;
      Object.assign(item, pricing);
    }
    await item.save();
    return res.json({ item });
  } catch (error) {
    return next(error);
  }
});

router.delete("/suites/:id", async (req, res, next) => {
  try {
    if (!idIsValid(req.params.id)) return res.status(400).json({ message: "Suite ID is invalid." });
    const item = await Suite.findOneAndDelete({ _id: req.params.id, owner: req.userId });
    if (!item) return res.status(404).json({ message: "Suite not found." });
    return res.json({ message: "Suite deleted." });
  } catch (error) {
    return next(error);
  }
});

router.get("/runs", async (req, res, next) => {
  try {
    const items = await RunLog.find({ owner: req.userId }).sort({ createdAt: -1 }).limit(100);
    return res.json({ items });
  } catch (error) {
    return next(error);
  }
});

export default router;
