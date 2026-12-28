import { Router } from "express";
import mongoose from "mongoose";
import Agent from "../models/Agent.js";
import Flow from "../models/Flow.js";
import KnowledgeBase from "../models/KnowledgeBase.js";
import RunLog from "../models/RunLog.js";
import Suite from "../models/Suite.js";
import User from "../models/User.js";
import { requireAdmin, requireAuth } from "../middleware/requireAuth.js";

const router = Router();
router.use(requireAuth, requireAdmin);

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

router.get("/users", async (_req, res, next) => {
  try {
    const items = await User.find().select("name email role status createdAt").sort({ createdAt: -1 }).limit(250);
    return res.json({ items });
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
