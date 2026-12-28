import { sql } from "@/lib/db";
import { clean, cleanMultiline, clientIp, isEmail, json, readJson, sameSite } from "@/lib/http";
import { allow } from "@/lib/rate-limit";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  if (!sameSite(request)) return json({ error: "forbidden" }, 403);
  if (!(await allow(`contact:${clientIp(request)}`, 6, 10 * 60 * 1000))) {
    return json({ error: "slow down" }, 429);
  }
  const body = await readJson(request);
  if (!body) return json({ error: "invalid" }, 400);
  const email = clean(body.email, 200).toLowerCase();
  const question = cleanMultiline(body.question, 1000);
  if (!isEmail(email) || question.length < 2) return json({ error: "invalid" }, 400);
  await sql(
    "insert into contact_requests (email, question, source) values ($1, $2, $3)",
    [email, question, "chat-fallback"],
  );
  return json({ ok: true });
}
