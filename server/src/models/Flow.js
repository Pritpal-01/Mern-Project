import mongoose from "mongoose";

const fieldSchema = new mongoose.Schema({
  name: { type: String, required: true, match: /^[a-zA-Z][a-zA-Z0-9_]*$/, maxlength: 40 },
  label: { type: String, required: true, trim: true, maxlength: 100 },
  required: { type: Boolean, default: true }
}, { _id: false });

const stepSchema = new mongoose.Schema({
  title: { type: String, required: true, trim: true, maxlength: 100 },
  instructions: { type: String, required: true, trim: true, maxlength: 8000 }
}, { _id: false });

const flowSchema = new mongoose.Schema({
  owner: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true, index: true },
  name: { type: String, required: true, trim: true, maxlength: 100 },
  description: { type: String, trim: true, maxlength: 500, default: "" },
  mode: { type: String, enum: ["form", "copilot"], default: "form" },
  prompt: { type: String, required: true, trim: true, maxlength: 8000 },
  steps: { type: [stepSchema], default: [] },
  fields: { type: [fieldSchema], default: [] },
  conversationStarters: { type: [{ type: String, trim: true, maxlength: 120 }], default: [] },
  inputPlaceholder: { type: String, trim: true, maxlength: 100, default: "Ask a question…" },
  knowledgeBase: { type: mongoose.Schema.Types.ObjectId, ref: "KnowledgeBase", default: null },
  published: { type: Boolean, default: false }
}, { timestamps: true });

export default mongoose.model("Flow", flowSchema);
