import Purchase from "../models/Purchase.js";

export async function hasSuiteAccess(suite, buyerId) {
  if (String(suite.owner?._id || suite.owner) === String(buyerId) || suite.saleMode === "free") return true;
  return Boolean(await Purchase.exists({
    buyer: buyerId,
    suite: suite._id,
    status: "active",
    $or: [{ currentPeriodEnd: null }, { currentPeriodEnd: { $gt: new Date() } }]
  }));
}
