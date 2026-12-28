import mongoose from "mongoose";

const suiteSchema = new mongoose.Schema({
  owner: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true, index: true },
  name: { type: String, required: true, trim: true, maxlength: 100 },
  slug: { type: String, required: true, unique: true, lowercase: true },
  description: { type: String, trim: true, maxlength: 500, default: "" },
  brandColor: { type: String, match: /^#[0-9a-fA-F]{6}$/, default: "#345f55" },
  flows: [{ type: mongoose.Schema.Types.ObjectId, ref: "Flow" }],
  agents: [{ type: mongoose.Schema.Types.ObjectId, ref: "Agent" }],
  saleMode: { type: String, enum: ["free", "one_time", "subscription"], default: "free" },
  priceAmount: { type: Number, min: 0, default: 0 },
  currency: { type: String, enum: ["usd", "inr", "eur", "gbp"], default: "usd" },
  billingInterval: { type: String, enum: ["month", "year"], default: "month" },
  published: { type: Boolean, default: false }
}, { timestamps: true });

export default mongoose.model("Suite", suiteSchema);
