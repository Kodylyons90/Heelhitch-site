import { listColors, normalizeHex } from "@/lib/colors";
import { sql } from "@/lib/db";
import { clean, json, readJson, sameSite } from "@/lib/http";
import { ownerIdentity } from "@/lib/owner";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const owner = await ownerIdentity(request);
  if (!owner) return json({ error: "unauthorized" }, 401);
  if (!sameSite(request)) return json({ error: "forbidden" }, 403);
  const body = await readJson(request, 4000);
  if (!body) return json({ error: "invalid" }, 400);
  const action = clean(body.action, 20);

  if (action === "add") {
    const name = clean(body.name, 40);
    const hex = normalizeHex(body.hex);
    if (!name || !hex) return json({ error: "invalid" }, 400);
    const existing = await sql("select id from colors where lower(name) = lower($1)", [name]);
    if (existing.length) return json({ error: "exists" }, 409);
    await sql(
      "insert into colors (name, hex, available, sort_order) values ($1, $2, true, (select coalesce(max(sort_order), 0) + 1 from colors))",
      [name, hex],
    );
  } else if (action === "remove") {
    const id = Number(body.id);
    if (!Number.isInteger(id) || id < 1) return json({ error: "invalid" }, 400);
    await sql("delete from colors where id = $1", [id]);
  } else if (action === "availability") {
    const id = Number(body.id);
    const available = body.available === true;
    if (!Number.isInteger(id) || id < 1) return json({ error: "invalid" }, 400);
    await sql("update colors set available = $2 where id = $1", [id, available]);
  } else {
    return json({ error: "invalid" }, 400);
  }

  const colors = await listColors(false);
  return json({ colors });
}
