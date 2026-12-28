import { sql } from "@/lib/db";
import { ownerIdentity } from "@/lib/owner";

export const dynamic = "force-dynamic";

const KINDS = {
  stl: { column: "stl_bytes", type: "model/stl", name: "heelhitch_custom.stl" },
  step: { column: "step_bytes", type: "application/step", name: "heelhitch_custom.step" },
  collar: { column: "collar_bytes", typeColumn: "collar_type", nameColumn: "collar_name" },
  logo: { column: "logo_bytes", typeColumn: "logo_type", nameColumn: "logo_name" },
  reference: { column: "reference_bytes", typeColumn: "reference_type", nameColumn: "reference_name" },
} as const;

export async function GET(request: Request) {
  const owner = await ownerIdentity(request);
  if (!owner) return new Response("unauthorized", { status: 401, headers: { "cache-control": "private, no-store" } });
  const url = new URL(request.url);
  const id = Number(url.searchParams.get("id"));
  const kind = url.searchParams.get("kind") ?? "";
  if (!Number.isInteger(id) || id < 1 || (kind !== "json" && !(kind in KINDS))) {
    return new Response("not found", { status: 404 });
  }

  const rows = await sql<Record<string, unknown>>("select * from design_requests where id = $1", [id]);
  const row = rows[0];
  if (!row) return new Response("not found", { status: 404 });

  if (kind === "json") {
    const body = JSON.stringify(
      {
        collarDiameterMm: JSON.parse(String(row.params_json || "{}")).collarDiameterMm,
        collarThicknessMm: JSON.parse(String(row.params_json || "{}")).collarThicknessMm,
        engravingText: JSON.parse(String(row.params_json || "{}")).engravingText || "",
        logoPath: row.logo_bytes ? "logo-upload" : "",
        review: row.review_label,
      },
      null,
      2,
    );
    return new Response(body, {
      headers: {
        "content-type": "application/json",
        "content-disposition": `attachment; filename="heelhitch-design-${id}.json"`,
        "cache-control": "private, no-store",
      },
    });
  }

  const spec = KINDS[kind as keyof typeof KINDS];
  const bytes = row[spec.column];
  if (!bytes) return new Response("not found", { status: 404 });
  const fileType = "type" in spec ? spec.type : String(row[spec.typeColumn] || "application/octet-stream");
  const fileName = "name" in spec ? spec.name : String(row[spec.nameColumn] || "upload").replace(/"/g, "");
  return new Response(Buffer.from(bytes as Uint8Array), {
    headers: {
      "content-type": fileType,
      "content-disposition": `attachment; filename="${fileName}"`,
      "cache-control": "private, no-store",
      "x-content-type-options": "nosniff",
    },
  });
}
