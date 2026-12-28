import { availableColor } from "@/lib/colors";
import { clientIp, json, readJson, sameSite } from "@/lib/http";
import { allow } from "@/lib/rate-limit";
import { getStripe, MAX_QTY, publicOrigin, SHIPPING_CENTS, UNIT_CENTS } from "@/lib/stripe";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  if (!sameSite(request)) return json({ error: "forbidden" }, 403);
  if (!(await allow(`checkout:${clientIp(request)}`, 8, 10 * 60 * 1000))) {
    return json({ error: "slow down" }, 429);
  }
  const body = await readJson(request, 2000);
  const quantity = Number(body?.quantity);
  if (!Number.isInteger(quantity) || quantity < 1 || quantity > MAX_QTY) {
    return json({ error: "quantity" }, 400);
  }
  if (body?.colorId === "other") return json({ quote: true }, 409);
  const color = await availableColor(Number(body?.colorId));
  if (!color) return json({ error: "color" }, 400);
  const stripe = getStripe();
  if (!stripe) return json({ openingSoon: true }, 409);
  const origin = publicOrigin(request);
  const session = await stripe.checkout.sessions.create({
    mode: "payment",
    submit_type: "pay",
    billing_address_collection: "auto",
    shipping_address_collection: { allowed_countries: ["US"] },
    phone_number_collection: { enabled: false },
    line_items: [
      {
        quantity,
        price_data: {
          currency: "usd",
          unit_amount: UNIT_CENTS,
          product_data: {
            name: "HeelHitch pre-order",
            description: `Pre-order in ${color.name}. Ships in 2027. Charged now. Refundable on request.`,
          },
        },
      },
      {
        quantity: 1,
        price_data: {
          currency: "usd",
          unit_amount: SHIPPING_CENTS,
          product_data: { name: "US shipping", description: "Flat US shipping" },
        },
      },
    ],
    metadata: {
      quantity: String(quantity),
      kind: "preorder",
      color_name: color.name,
      color_hex: color.hex,
    },
    success_url: `${origin}/thanks.html?preorder=1`,
    cancel_url: `${origin}/#preorder`,
  });
  if (!session.url) return json({ error: "checkout" }, 502);
  return json({ url: session.url });
}
