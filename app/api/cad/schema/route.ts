import { generatorStatus, parameterSchema, REVIEW_LABEL } from "@/lib/cad";
import { json } from "@/lib/http";

export const dynamic = "force-dynamic";

export async function GET() {
  const generator = await generatorStatus();
  return json({ ...parameterSchema(), reviewLabel: REVIEW_LABEL, generator });
}
