import { json } from "@/lib/http";
import { stripeConfigured } from "@/lib/stripe";

export const dynamic = "force-dynamic";

export async function GET() {
  return json({ available: stripeConfigured() });
}
