export function subscriptionPurchaseStatus({ eventType, paymentStatus, subscriptionStatus }) {
  if (subscriptionStatus === "canceled" || subscriptionStatus === "incomplete_expired") return "expired";
  if (subscriptionStatus === "past_due" || subscriptionStatus === "unpaid") return "past_due";
  if (subscriptionStatus === "active" || subscriptionStatus === "trialing") return "active";
  if (eventType === "invoice.paid") return "active";
  if (
    ["checkout.session.completed", "checkout.session.async_payment_succeeded"].includes(eventType) &&
    ["paid", "no_payment_required"].includes(paymentStatus)
  ) return "active";
  return null;
}
