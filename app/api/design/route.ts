import { activeModel, buildModel, validateParameters, REVIEW_LABEL } from "@/lib/cad";
import { readCustomerParams } from "@/lib/cad/customer-schema";
import { availableColor } from "@/lib/colors";
import { readDesignContact, readUpload, saveDesignRequest } from "@/lib/design";
import { clean, clientIp, json, sameSite } from "@/lib/http";
import { allow } from "@/lib/rate-limit";

export const dynamic = "force-dynamic";
export const maxDuration = 120;

export async function POST(request: Request) {
  if (!sameSite(request)) return json({ error: "forbidden" }, 403);
  if (!(await allow(`design:${clientIp(request)}`, 4, 10 * 60 * 1000))) {
    return json({ error: "slow down" }, 429);
  }
  const length = Number(request.headers.get("content-length") ?? "0");
  if (length > 14 * 1024 * 1024) return json({ error: "too large" }, 413);
  const form = await request.formData();
  if (clean(form.get("bot-field"), 80)) return json({ ok: true });
  const contact = readDesignContact(form);
  if ("error" in contact) return json({ error: contact.error }, 400);

  const colorId = clean(form.get("color_id"), 20);
  const color = colorId && colorId !== "other" ? await availableColor(Number(colorId)) : null;
  if (colorId && colorId !== "other" && !color) return json({ error: "color" }, 400);

  const params = readCustomerParams({
    collarDiameterMm: form.get("collarDiameterMm"),
    collarThicknessMm: form.get("collarThicknessMm"),
    collarShape: form.get("collarShape"),
    heelWidthMm: form.get("heelWidthMm"),
    shoeSize: form.get("shoeSize"),
    slotWidthMm: form.get("slotWidthMm"),
    slotDepthMm: form.get("slotDepthMm"),
    engravingText: form.get("engravingText"),
    engravingPlacement: form.get("engravingPlacement") || "front plate",
    engraveDepthMm: form.get("engraveDepthMm"),
    colorName: color?.name ?? (colorId === "other" ? "Other / match my color" : ""),
    colorHex: color?.hex ?? "",
  });

  const collar = await readUpload(form, "collar");
  const logo = await readUpload(form, "logo");
  const reference = await readUpload(form, "reference");
  if (collar && "error" in collar) return json({ error: collar.error }, 400);
  if (logo && "error" in logo) return json({ error: logo.error }, 400);
  if (reference && "error" in reference) return json({ error: reference.error }, 400);
  if (!params.engravingText && !logo) {
    return json({ error: "engraving", issues: [{ key: "engravingText", message: "Add engraving text or a logo image." }] }, 400);
  }

  const checked = validateParameters(params);
  if (!checked.ok) {
    const saved = await saveDesignRequest({
      ...contact,
      status: "rejected",
      modelId: activeModel().id,
      params,
      issues: checked.issues,
      flags: checked.flags,
      strain: null,
      collar,
      logo,
      reference,
      stl: null,
      step: null,
    });
    return json({
      ok: false,
      id: saved.id,
      issues: checked.issues,
      flags: checked.flags,
      reviewLabel: REVIEW_LABEL,
      quote: true,
    }, 400);
  }

  const built = await buildModel({ ...checked.params, logoBytes: logo?.fileBytes ?? null, logoName: logo?.fileName ?? null });
  if (!built.ok) {
    const status = built.blocked ? "awaiting_build" : "rejected";
    const saved = await saveDesignRequest({
      ...contact,
      status,
      modelId: built.modelId,
      params: checked.params,
      issues: built.issues,
      flags: built.flags,
      strain: checked.strain,
      collar,
      logo,
      reference,
      stl: null,
      step: null,
    });
    return json({
      ok: false,
      blocked: built.blocked,
      id: saved.id,
      issues: built.issues,
      flags: built.flags,
      reviewLabel: REVIEW_LABEL,
      quote: true,
    }, built.blocked ? 503 : 400);
  }

  const saved = await saveDesignRequest({
    ...contact,
    status: "pending_review",
    modelId: built.modelId,
    params: checked.params,
    issues: [],
    flags: built.flags,
    strain: built.strain,
    collar,
    logo,
    reference,
    stl: built.stl,
    step: built.step ?? null,
  });
  return json({
    ok: true,
    id: saved.id,
    previewToken: saved.previewToken,
    strain: built.strain,
    flags: built.flags,
    reviewLabel: built.reviewLabel,
    quote: true,
    colorHex: checked.params.colorHex || "#1C1C1C",
  });
}
