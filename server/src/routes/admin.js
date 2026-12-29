import { Router } from "express";
import mongoose from "mongoose";
import Agent from "../models/Agent.js";
import AccountBilling from "../models/AccountBilling.js";
import Flow from "../models/Flow.js";
import KnowledgeBase from "../models/KnowledgeBase.js";
import Purchase from "../models/Purchase.js";
import RunLog from "../models/RunLog.js";
import Suite from "../models/Suite.js";
import User from "../models/User.js";
import { requireAdmin, requireAuth } from "../middleware/requireAuth.js";
import { morrowBillingConfig } from "../services/morrowBilling.js";
import { stripeConfigured } from "../services/stripeClient.js";

const router = Router();
router.use(requireAuth, requireAdmin);

function safeProviderBaseUrl() {
  try {
    const url = new URL(process.env.AI_BASE_URL || "https://api.openai.com/v1");
    return `${url.origin}${url.pathname.replace(/\/+$/, "")}`;
  } catch {
    return "Invalid URL";
  }
}

router.get("/summary", async (_req, res, next) => {
  try {
    const [users, activeUsers, knowledgeBases, flows, agents, suites, runs] = await Promise.all([
      User.countDocuments(),
      User.countDocuments({ status: "active" }),
      KnowledgeBase.countDocuments(),
      Flow.countDocuments(),
      Agent.countDocuments(),
      Suite.countDocuments(),
      RunLog.countDocuments()
    ]);
    return res.json({ counts: { users, activeUsers, knowledgeBases, flows, agents, suites, runs } });
  } catch (error) {
    return next(error);
  }
});

router.get("/overview", async (_req, res, next) => {
  try {
    const now = new Date();
    const since = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
    const freeTokenPeriod = `${now.getUTCFullYear()}-${String(now.getUTCMonth() + 1).padStart(2, "0")}`;
    const config = morrowBillingConfig();
    const [
      users,
      activeUsers,
      suspendedUsers,
      knowledgeBases,
      flows,
      agents,
      suites,
      publishedSuites,
      paidSuites,
      runs,
      purchases,
      buyers,
      sellers,
      billingStatuses,
      purchaseStatuses,
      tokenBalances,
      dailyRuns,
      recentUsers,
      recentPurchases,
      recentRuns
    ] = await Promise.all([
      User.countDocuments(),
      User.countDocuments({ status: "active" }),
      User.countDocuments({ status: "suspended" }),
      KnowledgeBase.countDocuments(),
      Flow.countDocuments(),
      Agent.countDocuments(),
      Suite.countDocuments(),
      Suite.countDocuments({ published: true }),
      Suite.countDocuments({ saleMode: { $in: ["one_time", "subscription"] } }),
      RunLog.countDocuments(),
      Purchase.countDocuments(),
      Purchase.distinct("buyer", { status: "active" }),
      Purchase.distinct("seller", { status: "active" }),
      AccountBilling.aggregate([
        { $group: {
          _id: "$subscriptionStatus",
          count: { $sum: 1 },
          includedTokensRemaining: { $sum: "$includedTokensRemaining" },
          topUpTokensRemaining: { $sum: "$topUpTokensRemaining" },
          freeTokensRemaining: { $sum: {
            $cond: [{ $eq: ["$freeTokensPeriod", freeTokenPeriod] }, "$freeTokensRemaining", 0]
          } }
        } }
      ]),
      Purchase.aggregate([{ $group: { _id: "$status", count: { $sum: 1 } } }]),
      AccountBilling.aggregate([{
        $group: {
          _id: null,
          freeTokensRemaining: { $sum: {
            $cond: [{ $eq: ["$freeTokensPeriod", freeTokenPeriod] }, "$freeTokensRemaining", 0]
          } },
          includedTokensRemaining: { $sum: "$includedTokensRemaining" },
          topUpTokensRemaining: { $sum: "$topUpTokensRemaining" }
        }
      }]),
      RunLog.aggregate([
        { $match: { createdAt: { $gte: since } } },
        { $group: {
          _id: { $dateToString: { format: "%Y-%m-%d", date: "$createdAt", timezone: "UTC" } },
          runs: { $sum: 1 },
          promptTokens: { $sum: "$promptTokens" },
          completionTokens: { $sum: "$completionTokens" }
        } },
        { $sort: { _id: 1 } }
      ]),
      User.find().select("name email role status createdAt").sort({ createdAt: -1 }).limit(8),
      Purchase.find()
        .select("buyer seller suite status saleMode createdAt currentPeriodEnd")
        .populate("buyer", "name email")
        .populate("seller", "name email")
        .populate("suite", "name saleMode currency priceAmount billingInterval")
        .sort({ createdAt: -1 })
        .limit(10),
      RunLog.find()
        .select("owner suite assetName assetType status promptTokens completionTokens createdAt")
        .populate("owner", "name email")
        .populate("suite", "name")
        .sort({ createdAt: -1 })
        .limit(10)
    ]);
    const billing = Object.fromEntries(billingStatuses.map((item) => [item._id || "inactive", {
      accounts: item.count,
      includedTokensRemaining: item.includedTokensRemaining,
      topUpTokensRemaining: item.topUpTokensRemaining,
      freeTokensRemaining: item.freeTokensRemaining
    }]));
    const purchaseStatusCounts = Object.fromEntries(purchaseStatuses.map((item) => [item._id, item.count]));
    const balances = tokenBalances[0] || {
      freeTokensRemaining: 0,
      includedTokensRemaining: 0,
      topUpTokensRemaining: 0
    };
    const encryptionKey = Buffer.from(process.env.AI_KEY_ENCRYPTION_KEY || "", "base64");
    const platformFeePercent = Number(process.env.STRIPE_PLATFORM_FEE_PERCENT || 10);

    return res.json({
      generatedAt: now,
      counts: {
        users,
        activeUsers,
        suspendedUsers,
        knowledgeBases,
        flows,
        agents,
        suites,
        publishedSuites,
        paidSuites,
        runs,
        purchases,
        uniqueBuyers: buyers.length,
        uniqueSellers: sellers.length
      },
      billing: {
        subscriptionsByStatus: billing,
        purchasesByStatus: purchaseStatusCounts,
        tokenBalances: balances
      },
      activity: {
        lastSevenDays: dailyRuns,
        recentRuns: recentRuns.map((run) => ({
          _id: run.id,
          owner: run.owner ? { name: run.owner.name, email: run.owner.email } : null,
          suite: run.suite ? { name: run.suite.name } : null,
          assetName: run.assetName,
          assetType: run.assetType,
          status: run.status,
          tokens: (run.promptTokens || 0) + (run.completionTokens || 0),
          createdAt: run.createdAt
        }))
      },
      recentUsers,
      recentPurchases: recentPurchases.map((purchase) => ({
        _id: purchase.id,
        buyer: purchase.buyer ? { name: purchase.buyer.name, email: purchase.buyer.email } : null,
        seller: purchase.seller ? { name: purchase.seller.name, email: purchase.seller.email } : null,
        suite: purchase.suite,
        status: purchase.status,
        saleMode: purchase.saleMode,
        createdAt: purchase.createdAt,
        currentPeriodEnd: purchase.currentPeriodEnd
      })),
      configuration: {
        ai: {
          sharedKeyConfigured: Boolean(process.env.AI_API_KEY),
          personalKeyEncryptionConfigured: encryptionKey.length === 32,
          providerBaseUrl: safeProviderBaseUrl(),
          model: process.env.AI_MODEL || "gpt-4o-mini"
        },
        stripe: {
          secretKeyConfigured: stripeConfigured(),
          webhookConfigured: Boolean(process.env.STRIPE_WEBHOOK_SECRET),
          connectCountry: (process.env.STRIPE_CONNECT_COUNTRY || "US").toUpperCase(),
          platformFeePercent: Number.isFinite(platformFeePercent) ? platformFeePercent : null
        },
        plans: {
          monthlyPriceCents: config.planPriceCents,
          monthlyIncludedTokens: config.includedTokens,
          topUpPriceCents: config.topUpPriceCents,
          topUpTokens: config.topUpTokens,
          freeMonthlyTokens: config.freeMonthlyTokens,
          freeAssetLimit: config.freeAssetLimit
        }
      }
    });
  } catch (error) {
    return next(error);
  }
});

router.get("/users", async (_req, res, next) => {
  try {
    const items = await User.find().select("name email role status createdAt").sort({ createdAt: -1 }).limit(250);
    return res.json({ items });
  } catch (error) {
    return next(error);
  }
});

router.get("/users/:id", async (req, res, next) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) return res.status(400).json({ message: "User ID is invalid." });
    const user = await User.findById(req.params.id).select("name email role status createdAt updatedAt");
    if (!user) return res.status(404).json({ message: "User not found." });

    const [billing, knowledgeBases, flows, agents, suites, recentRuns, recentPurchases] = await Promise.all([
      AccountBilling.findOne({ user: user._id }).select("subscriptionStatus currentPeriodStart currentPeriodEnd freeTokensRemaining freeTokensPeriod includedTokensRemaining topUpTokensRemaining"),
      KnowledgeBase.countDocuments({ owner: user._id }),
      Flow.countDocuments({ owner: user._id }),
      Agent.countDocuments({ owner: user._id }),
      Suite.countDocuments({ owner: user._id }),
      RunLog.find({ owner: user._id })
        .select("assetName assetType status promptTokens completionTokens createdAt")
        .sort({ createdAt: -1 })
        .limit(10)
        .lean(),
      Purchase.find({ $or: [{ buyer: user._id }, { seller: user._id }] })
        .select("buyer seller suite status saleMode createdAt currentPeriodEnd")
        .populate("suite", "name")
        .sort({ createdAt: -1 })
        .limit(10)
        .lean()
    ]);
    const now = new Date();
    const freeTokensPeriod = `${now.getUTCFullYear()}-${String(now.getUTCMonth() + 1).padStart(2, "0")}`;

    return res.json({
      item: {
        user: {
          id: user.id,
          name: user.name,
          email: user.email,
          role: user.role,
          status: user.status,
          createdAt: user.createdAt,
          updatedAt: user.updatedAt
        },
        billing: {
          subscriptionStatus: billing?.subscriptionStatus || "inactive",
          currentPeriodStart: billing?.currentPeriodStart || null,
          currentPeriodEnd: billing?.currentPeriodEnd || null,
          freeTokensRemaining: billing?.freeTokensPeriod === freeTokensPeriod ? billing.freeTokensRemaining : 0,
          includedTokensRemaining: billing?.includedTokensRemaining || 0,
          topUpTokensRemaining: billing?.topUpTokensRemaining || 0
        },
        assets: { knowledgeBases, flows, agents, suites },
        recentRuns: recentRuns.map((run) => ({
          _id: run._id,
          assetName: run.assetName,
          assetType: run.assetType,
          status: run.status,
          tokens: (run.promptTokens || 0) + (run.completionTokens || 0),
          createdAt: run.createdAt
        })),
        recentPurchases: recentPurchases.map((purchase) => ({
          _id: purchase._id,
          role: purchase.buyer?.toString() === user.id ? "Buyer" : "Seller",
          suiteName: purchase.suite?.name || "Deleted Suite",
          status: purchase.status,
          saleMode: purchase.saleMode,
          createdAt: purchase.createdAt,
          currentPeriodEnd: purchase.currentPeriodEnd
        }))
      }
    });
  } catch (error) {
    return next(error);
  }
});

router.patch("/users/:id", async (req, res, next) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) return res.status(400).json({ message: "User ID is invalid." });
    const { role, status } = req.body;
    if (!["user", "admin"].includes(role) || !["active", "suspended"].includes(status)) {
      return res.status(400).json({ message: "Choose a valid user role and account status." });
    }
    const target = await User.findById(req.params.id);
    if (!target) return res.status(404).json({ message: "User not found." });
    if (target.id === req.userId && (role !== "admin" || status !== "active")) {
      return res.status(400).json({ message: "You cannot remove your own administrator access or suspend your own account." });
    }
    if (target.role === "admin" && (role !== "admin" || status !== "active")) {
      const activeAdmins = await User.countDocuments({ role: "admin", status: "active" });
      if (activeAdmins <= 1) return res.status(409).json({ message: "The workspace must keep at least one active administrator." });
    }
    target.role = role;
    target.status = status;
    await target.save();
    return res.json({ item: { id: target.id, name: target.name, email: target.email, role: target.role, status: target.status } });
  } catch (error) {
    return next(error);
  }
});

export default router;
