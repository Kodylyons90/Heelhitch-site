import { validateParameters, REVIEW_LABEL } from "@/lib/cad";
import { readCustomerParams } from "@/lib/cad/customer-schema";
import { clientIp, json, readJson, sameSite } from "@/lib/http";
import { allow } from "@/lib/rate-limit";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  if (!sameSite(request)) return json({ error: "forbidden" }, 403);
  if (!(await allow(`cad:${clientIp(request)}`, 20, 10 * 60 * 1000))) {
    return json({ error: "slow down" }, 429);
  }
  const body = await readJson(request, 4000);
  if (!body) return json({ error: "invalid" }, 400);
  const checked = validateParameters(readCustomerParams(body));
  if (!checked.ok) return json({ ok: false, issues: checked.issues, flags: checked.flags, reviewLabel: REVIEW_LABEL }, 400);
  return json({ ok: true, strain: checked.strain, flags: checked.flags, reviewLabel: REVIEW_LABEL });
}
