import mongoose from "mongoose";

const runLogSchema = new mongoose.Schema({
  owner: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true, index: true },
  suite: { type: mongoose.Schema.Types.ObjectId, ref: "Suite", default: null },
  assetType: { type: String, enum: ["flow", "agent"], required: true },
  assetId: { type: mongoose.Schema.Types.ObjectId, required: true },
  assetName: { type: String, required: true },
  input: { type: String, maxlength: 12000, default: "" },
  output: { type: String, maxlength: 20000, default: "" },
  promptTokens: { type: Number, default: 0 },
  completionTokens: { type: Number, default: 0 },
  status: { type: String, enum: ["success", "failed"], default: "success" }
}, { timestamps: true });

runLogSchema.index({ suite: 1, owner: 1, createdAt: -1 });

export default mongoose.model("RunLog", runLogSchema);
