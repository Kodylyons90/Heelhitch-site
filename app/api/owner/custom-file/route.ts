import { sql } from "@/lib/db";
import { ownerIdentity } from "@/lib/owner";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const owner = await ownerIdentity(request);
  if (!owner) return new Response("unauthorized", { status: 401, headers: { "cache-control": "private, no-store" } });
  const id = Number(new URL(request.url).searchParams.get("id"));
  if (!Number.isInteger(id) || id < 1) return new Response("not found", { status: 404 });
  const rows = await sql<{ file_name: string | null; file_type: string | null; file_bytes: Buffer | Uint8Array | null }>(
    "select file_name, file_type, file_bytes from custom_requests where id = $1",
    [id],
  );
  const row = rows[0];
  if (!row?.file_bytes || !row.file_type) return new Response("not found", { status: 404 });
  const bytes = Buffer.from(row.file_bytes);
  return new Response(bytes, {
    headers: {
      "content-type": row.file_type,
      "content-disposition": `attachment; filename="${(row.file_name ?? "upload").replace(/"/g, "")}"`,
      "cache-control": "private, no-store",
      "x-content-type-options": "nosniff",
    },
  });
}
