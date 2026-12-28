import jwt from "jsonwebtoken";
import User from "../models/User.js";

export async function requireAuth(req, res, next) {
  const token = req.cookies?.session;
  if (!token) return res.status(401).json({ message: "Please sign in." });

  let payload;
  try {
    payload = jwt.verify(token, process.env.JWT_SECRET);
  } catch {
    return res.status(401).json({ message: "Your session has expired. Please sign in again." });
  }

  try {
    const user = await User.findById(payload.sub);
    if (!user || user.status !== "active") {
      return res.status(401).json({ message: "Your account is unavailable. Please contact an administrator." });
    }
    req.user = user;
    req.userId = user.id;
    return next();
  } catch (error) {
    return next(error);
  }
}

export async function optionalAuth(req, _res, next) {
  const token = req.cookies?.session;
  if (!token) return next();

  let payload;
  try {
    payload = jwt.verify(token, process.env.JWT_SECRET);
  } catch {
    return next();
  }

  try {
    const user = await User.findById(payload.sub);
    if (user?.status === "active") {
      req.user = user;
      req.userId = user.id;
    }
    return next();
  } catch (error) {
    return next(error);
  }
}

export function requireAdmin(req, res, next) {
  if (req.user?.role !== "admin") {
    return res.status(403).json({ message: "Administrator access is required." });
  }
  return next();
}
