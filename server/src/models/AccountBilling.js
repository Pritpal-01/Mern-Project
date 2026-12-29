import mongoose from "mongoose";

const accountBillingSchema = new mongoose.Schema({
  user: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true, unique: true, index: true },
  stripeCustomerId: { type: String, default: "" },
  stripeSubscriptionId: { type: String, default: "" },
  subscriptionStatus: {
    type: String,
    enum: ["inactive", "incomplete", "active", "trialing", "past_due", "canceled", "unpaid"],
    default: "inactive"
  },
  currentPeriodStart: { type: Date, default: null },
  currentPeriodEnd: { type: Date, default: null },
  freeTokensRemaining: { type: Number, min: 0, default: 0 },
  freeTokensPeriod: { type: String, default: "" },
  includedTokensRemaining: { type: Number, min: 0, default: 0 },
  topUpTokensRemaining: { type: Number, min: 0, default: 0 },
  lastRenewalInvoiceId: { type: String, default: "" },
  processedTopUpSessions: { type: [String], default: [] }
}, { timestamps: true });

accountBillingSchema.index({ stripeSubscriptionId: 1 });

export default mongoose.model("AccountBilling", accountBillingSchema);
