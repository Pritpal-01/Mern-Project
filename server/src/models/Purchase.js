import mongoose from "mongoose";

const purchaseSchema = new mongoose.Schema({
  buyer: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true, index: true },
  seller: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true, index: true },
  suite: { type: mongoose.Schema.Types.ObjectId, ref: "Suite", required: true, index: true },
  status: { type: String, enum: ["pending", "active", "past_due", "canceled", "expired", "failed", "refunded"], default: "pending", index: true },
  saleMode: { type: String, enum: ["one_time", "subscription"], required: true },
  stripeCheckoutSessionId: { type: String, unique: true, sparse: true },
  stripeSubscriptionId: { type: String, index: true, sparse: true },
  stripePaymentIntentId: { type: String, default: "" },
  stripeCustomerId: { type: String, default: "" },
  cancelAtPeriodEnd: { type: Boolean, default: false },
  currentPeriodEnd: { type: Date, default: null }
}, { timestamps: true });

purchaseSchema.index({ buyer: 1, suite: 1, status: 1 });

export default mongoose.model("Purchase", purchaseSchema);
