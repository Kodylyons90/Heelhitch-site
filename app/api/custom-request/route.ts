import { availableColor, normalizeHex } from "@/lib/colors";
import { fileFromForm, parseCustomFields, saveCustomRequest } from "@/lib/custom";
import { clean, clientIp, json, sameSite } from "@/lib/http";
import { allow } from "@/lib/rate-limit";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  if (!sameSite(request)) return json({ error: "forbidden" }, 403);
  if (!(await allow(`custom:${clientIp(request)}`, 6, 10 * 60 * 1000))) {
    return json({ error: "slow down" }, 429);
  }
  const length = Number(request.headers.get("content-length") ?? "0");
  if (length > 5 * 1024 * 1024) return json({ error: "too large" }, 413);
  const form = await request.formData();
  if (clean(form.get("bot-field"), 80)) return json({ ok: true });
  const colorChoice = clean(form.get("color_id"), 20);
  const parsed = parseCustomFields({
    name: form.get("name"),
    email: form.get("email"),
    phone: form.get("phone"),
    quantity: form.get("quantity"),
    engraving_text: form.get("engraving_text"),
    color_preference: form.get("color_preference"),
    color_id: colorChoice,
    match_name: form.get("match_name"),
    match_hex: form.get("match_hex"),
    needed_by: form.get("needed_by"),
    notes: form.get("notes"),
  });
  if ("error" in parsed) return json({ error: parsed.error }, 400);
  const file = await fileFromForm(form);
  if ("error" in file) return json({ error: file.error }, 400);

  if (colorChoice === "other") {
    const matchHex = normalizeHex(form.get("match_hex"));
    if (!parsed.matchName && !matchHex && !file.fileBytes) return json({ error: "color" }, 400);
    parsed.colorPreference = "Other / match my color";
    parsed.colorId = null;
    parsed.colorHex = matchHex;
    parsed.matchHex = matchHex;
    parsed.requestKind = "color-match";
  } else {
    const color = await availableColor(Number(colorChoice));
    if (!color) return json({ error: "color" }, 400);
    parsed.colorPreference = color.name;
    parsed.colorId = color.id;
    parsed.colorHex = color.hex;
    parsed.requestKind = "custom";
  }

  await saveCustomRequest({ ...parsed, ...file });
  return json({ ok: true });
}
