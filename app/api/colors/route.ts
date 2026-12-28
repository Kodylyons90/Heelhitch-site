import { listColors } from "@/lib/colors";
import { json } from "@/lib/http";

export const dynamic = "force-dynamic";

export async function GET() {
  const colors = await listColors(true);
  return json({
    colors: colors.map((color) => ({ id: color.id, name: color.name, hex: color.hex })),
    other: { id: "other", name: "Other / match my color" },
  });
}
