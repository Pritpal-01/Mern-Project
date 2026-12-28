import mongoose from "mongoose";

const documentSchema = new mongoose.Schema({
  title: { type: String, required: true, trim: true, maxlength: 160 },
  content: { type: String, required: true, maxlength: 500000 }
}, { timestamps: true });

const knowledgeBaseSchema = new mongoose.Schema({
  owner: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true, index: true },
  name: { type: String, required: true, trim: true, maxlength: 100 },
  description: { type: String, trim: true, maxlength: 500, default: "" },
  documents: { type: [documentSchema], default: [] }
}, { timestamps: true });

export default mongoose.model("KnowledgeBase", knowledgeBaseSchema);
