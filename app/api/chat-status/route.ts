import { listColors } from "@/lib/colors";
import { json } from "@/lib/http";

export const dynamic = "force-dynamic";

export async function GET() {
  const colors = await listColors(true);
  return json({
    ai: (process.env.XAI_API_KEY?.trim() ?? "") !== "",
    colors: colors.map((color) => color.name),
  });
}
