import { sql } from "@/lib/db";
import { tokensMatch } from "@/lib/design";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const url = new URL(request.url);
  const id = Number(url.searchParams.get("id"));
  const token = url.searchParams.get("token") ?? "";
  if (!Number.isInteger(id) || id < 1 || token.length < 16) return new Response("not found", { status: 404 });
  const rows = await sql<{ preview_token: string; stl_bytes: Buffer | Uint8Array | null; status: string }>(
    "select preview_token, stl_bytes, status from design_requests where id = $1",
    [id],
  );
  const row = rows[0];
  if (!row?.stl_bytes || row.status !== "pending_review" || !tokensMatch(row.preview_token, token)) {
    return new Response("not found", { status: 404 });
  }
  return new Response(Buffer.from(row.stl_bytes), {
    headers: {
      "content-type": "model/stl",
      "cache-control": "private, no-store",
      "x-content-type-options": "nosniff",
    },
  });
}
