import { sql } from "@/lib/db";
import { clean, isEmail, json, readJson, sameSite, clientIp } from "@/lib/http";
import { allow } from "@/lib/rate-limit";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  if (!sameSite(request)) return json({ error: "forbidden" }, 403);
  if (!(await allow(`waitlist:${clientIp(request)}`, 8, 10 * 60 * 1000))) {
    return json({ error: "slow down" }, 429);
  }
  const body = await readJson(request);
  if (!body) return json({ error: "invalid" }, 400);
  if (clean(body["bot-field"], 80)) return json({ ok: true });
  const email = clean(body.email, 200).toLowerCase();
  if (!isEmail(email)) return json({ error: "email" }, 400);
  await sql(
    "insert into waitlist_signups (email, bag_type, bag_model) values ($1, $2, $3)",
    [email, clean(body.bag_type, 40) || null, clean(body.bag_model, 80) || null],
  );
  return json({ ok: true });
}
