import mongoose from "mongoose";

const agentSchema = new mongoose.Schema({
  owner: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true, index: true },
  name: { type: String, required: true, trim: true, maxlength: 100 },
  description: { type: String, trim: true, maxlength: 500, default: "" },
  instructions: { type: String, required: true, trim: true, maxlength: 8000 },
  knowledgeBase: { type: mongoose.Schema.Types.ObjectId, ref: "KnowledgeBase", default: null },
  published: { type: Boolean, default: false }
}, { timestamps: true });

export default mongoose.model("Agent", agentSchema);
