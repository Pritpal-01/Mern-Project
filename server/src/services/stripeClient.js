import Stripe from "stripe";

let client;

export function getStripe() {
  if (!process.env.STRIPE_SECRET_KEY) {
    const error = new Error("Stripe billing is not configured. Add STRIPE_SECRET_KEY to server/.env.");
    error.status = 503;
    throw error;
  }
  if (!client) client = new Stripe(process.env.STRIPE_SECRET_KEY);
  return client;
}

export function stripeConfigured() {
  return Boolean(process.env.STRIPE_SECRET_KEY);
}
