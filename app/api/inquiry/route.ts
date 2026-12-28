import { sql } from "@/lib/db";
import { clean, cleanMultiline, isEmail, json, readJson, sameSite, clientIp } from "@/lib/http";
import { allow } from "@/lib/rate-limit";

export const dynamic = "force-dynamic";

const TYPES = new Set(["wholesale", "club-logo", "event-gift"]);

export async function POST(request: Request) {
  if (!sameSite(request)) return json({ error: "forbidden" }, 403);
  if (!(await allow(`inquiry:${clientIp(request)}`, 6, 10 * 60 * 1000))) {
    return json({ error: "slow down" }, 429);
  }
  const body = await readJson(request);
  if (!body) return json({ error: "invalid" }, 400);
  if (clean(body["bot-field"], 80)) return json({ ok: true });
  const inquiryType = clean(body.inquiry_type, 40);
  const name = clean(body.name, 120);
  const email = clean(body.email, 200).toLowerCase();
  if (!TYPES.has(inquiryType) || !name || !isEmail(email)) return json({ error: "invalid" }, 400);
  const quantityRaw = clean(String(body.quantity ?? ""), 8);
  const quantity = quantityRaw ? Number(quantityRaw) : null;
  await sql(
    `insert into inquiries (inquiry_type, name, email, organization, event_date, quantity, message)
     values ($1, $2, $3, $4, $5, $6, $7)`,
    [
      inquiryType,
      name,
      email,
      clean(body.organization, 160) || null,
      clean(body.event_date, 20) || null,
      quantity && Number.isInteger(quantity) && quantity > 0 && quantity <= 10000 ? quantity : null,
      cleanMultiline(body.message, 2000) || null,
    ],
  );
  return json({ ok: true });
}
