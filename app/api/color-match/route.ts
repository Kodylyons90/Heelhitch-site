import { sql } from "@/lib/db";
import { clean, cleanMultiline, clientIp, isEmail, json, sameSite } from "@/lib/http";
import { normalizeHex } from "@/lib/colors";
import { allow } from "@/lib/rate-limit";

export const dynamic = "force-dynamic";

const ALLOWED = new Set(["image/png", "image/jpeg", "image/webp"]);

export async function POST(request: Request) {
  if (!sameSite(request)) return json({ error: "forbidden" }, 403);
  if (!(await allow(`match:${clientIp(request)}`, 6, 10 * 60 * 1000))) {
    return json({ error: "slow down" }, 429);
  }
  const length = Number(request.headers.get("content-length") ?? "0");
  if (length > 5 * 1024 * 1024) return json({ error: "too large" }, 413);
  const form = await request.formData();
  if (clean(form.get("bot-field"), 80)) return json({ ok: true });
  const name = clean(form.get("name"), 120);
  const email = clean(form.get("email"), 200).toLowerCase();
  const quantity = Number(form.get("quantity"));
  const matchName = clean(form.get("match_name"), 80);
  const matchHex = normalizeHex(form.get("match_hex"));
  const notes = cleanMultiline(form.get("notes"), 2000);
  const source = clean(form.get("source"), 20) === "custom" ? "custom" : "preorder";
  if (!name || !isEmail(email) || !Number.isInteger(quantity) || quantity < 1 || quantity > 100) {
    return json({ error: "invalid" }, 400);
  }
  const file = form.get("photo");
  let fileName: string | null = null;
  let fileType: string | null = null;
  let fileBytes: Buffer | null = null;
  if (file && typeof file !== "string" && file.size > 0) {
    if (file.size > 4 * 1024 * 1024 || !ALLOWED.has(file.type)) return json({ error: "file" }, 400);
    fileName = clean(file.name, 120) || "color-photo";
    fileType = file.type;
    fileBytes = Buffer.from(await file.arrayBuffer());
  }
  if (!matchName && !matchHex && !fileBytes) return json({ error: "color" }, 400);
  await sql(
    `insert into color_match_requests
      (name, email, quantity, source, match_name, match_hex, notes, file_name, file_type, file_bytes)
     values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)`,
    [name, email, quantity, source, matchName || null, matchHex || null, notes || null, fileName, fileType, fileBytes],
  );
  return json({ ok: true, quote: true });
}
