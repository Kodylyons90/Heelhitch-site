import { sql } from "@/lib/db";
import { getStripe } from "@/lib/stripe";
import type Stripe from "stripe";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const stripe = getStripe();
  const secret = process.env.STRIPE_WEBHOOK_SECRET?.trim() ?? "";
  if (!stripe || !secret) return new Response("webhook not configured", { status: 503 });
  const signature = request.headers.get("stripe-signature");
  if (!signature) return new Response("missing signature", { status: 400 });
  const payload = await request.text();
  let event: Stripe.Event;
  try {
    event = stripe.webhooks.constructEvent(payload, signature, secret);
  } catch {
    return new Response("invalid signature", { status: 400 });
  }
  if (event.type === "checkout.session.completed") {
    const session = event.data.object as Stripe.Checkout.Session;
    if (session.payment_status === "paid" || session.status === "complete") {
      await saveOrder(stripe, session.id);
    }
  }
  return new Response("ok", { status: 200 });
}

async function saveOrder(stripe: NonNullable<ReturnType<typeof getStripe>>, sessionId: string) {
  const session = await stripe.checkout.sessions.retrieve(sessionId);
  const shipping = session.collected_information?.shipping_details;
  const address = shipping?.address;
  const quantity = Number(session.metadata?.quantity ?? "1");
  await sql(
    `insert into orders (
      stripe_session_id, name, email, shipping_name, shipping_line1, shipping_line2,
      shipping_city, shipping_state, shipping_postal_code, shipping_country, quantity, amount_cents, currency,
      color_name, color_hex
    ) values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15)
    on conflict (stripe_session_id) do nothing`,
    [
      session.id,
      session.customer_details?.name ?? shipping?.name ?? null,
      session.customer_details?.email ?? session.customer_email ?? null,
      shipping?.name ?? null,
      address?.line1 ?? null,
      address?.line2 ?? null,
      address?.city ?? null,
      address?.state ?? null,
      address?.postal_code ?? null,
      address?.country ?? null,
      Number.isInteger(quantity) && quantity > 0 ? quantity : 1,
      session.amount_total ?? 0,
      session.currency ?? "usd",
      session.metadata?.color_name ?? null,
      session.metadata?.color_hex ?? null,
    ],
  );
}
