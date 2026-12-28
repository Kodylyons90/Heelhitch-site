import Stripe from "stripe";

export const UNIT_CENTS = 2999;
export const SHIPPING_CENTS = 799;
export const MAX_QTY = 10;

export function stripeConfigured(): boolean {
  const key = process.env.STRIPE_SECRET_KEY?.trim() ?? "";
  const webhookSecret = process.env.STRIPE_WEBHOOK_SECRET?.trim() ?? "";
  return key !== "" && webhookSecret !== "";
}

export function getStripe(): Stripe | null {
  if (!stripeConfigured()) return null;
  const key = process.env.STRIPE_SECRET_KEY?.trim() ?? "";
  return new Stripe(key);
}

export function publicOrigin(request: Request): string {
  const configured = process.env.PUBLIC_APP_URL?.trim();
  if (configured) return configured.replace(/\/$/, "");
  const origin = request.headers.get("origin")?.trim() ?? "";
  if (/^https?:\/\/[^/]+$/i.test(origin)) return origin.replace(/\/$/, "");
  return new URL(request.url).origin;
}
