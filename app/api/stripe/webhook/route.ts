import { sql } from "@/lib/db";
import { notifyPaidOrder } from "@/lib/notify";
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
  const savedQuantity = Number.isInteger(quantity) && quantity > 0 ? quantity : 1;
  const name = session.customer_details?.name ?? shipping?.name ?? null;
  const email = session.customer_details?.email ?? session.customer_email ?? null;
  const amountCents = session.amount_total ?? 0;
  const currency = session.currency ?? "usd";
  const color = session.metadata?.color_name ?? null;
  const inserted = await sql<{ id: number }>(
    `insert into orders (
      stripe_session_id, name, email, shipping_name, shipping_line1, shipping_line2,
      shipping_city, shipping_state, shipping_postal_code, shipping_country, quantity, amount_cents, currency,
      color_name, color_hex
    ) values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15)
    on conflict (stripe_session_id) do nothing
    returning id`,
    [
      session.id,
      name,
      email,
      shipping?.name ?? null,
      address?.line1 ?? null,
      address?.line2 ?? null,
      address?.city ?? null,
      address?.state ?? null,
      address?.postal_code ?? null,
      address?.country ?? null,
      savedQuantity,
      amountCents,
      currency,
      color,
      session.metadata?.color_hex ?? null,
    ],
  );
  if (!inserted[0]) return;
  try {
    await notifyPaidOrder({
      name,
      email,
      shippingName: shipping?.name ?? null,
      shippingLine1: address?.line1 ?? null,
      shippingLine2: address?.line2 ?? null,
      shippingCity: address?.city ?? null,
      shippingState: address?.state ?? null,
      shippingPostalCode: address?.postal_code ?? null,
      shippingCountry: address?.country ?? null,
      quantity: savedQuantity,
      color,
      amountCents,
      currency,
    });
  } catch {
    console.error("owner email failed");
  }
}
