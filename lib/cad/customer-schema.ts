import type { CustomerParams, ParamField, ParamIssue, SafeRange } from "./types";

/** Measurements a customer can take. Not tied to hook or latch geometry. */
export const CUSTOMER_SCHEMA: ParamField[] = [
  {
    key: "collarDiameterMm",
    label: "Bag collar diameter",
    unit: "mm",
    required: true,
    howToMeasure:
      "Measure straight across the round top opening of the bag, from inside edge to inside edge. If the top is not round, say so and send a photo.",
  },
  {
    key: "collarThicknessMm",
    label: "Collar wall thickness",
    unit: "mm",
    required: true,
    howToMeasure:
      "Measure the padded rim where the clubs go in, from the inside face to the outside face. The allowed range is 9.5 to 18 mm.",
  },
  {
    key: "collarShape",
    label: "Collar shape",
    required: true,
    howToMeasure: "Say whether the bag top is round, flat, or another shape, and send a photo of the collar.",
  },
  {
    key: "heelWidthMm",
    label: "Heel width",
    unit: "mm",
    required: false,
    howToMeasure:
      "Measure across the heel of the shoe, at the widest part of the heel counter. Shoe size is enough if you do not have a ruler.",
  },
  {
    key: "shoeSize",
    label: "Shoe size",
    required: false,
    howToMeasure: "Give the size printed in the shoe, and say whether it is a men's or women's size.",
  },
  {
    key: "engravingText",
    label: "Engraving text",
    required: false,
    howToMeasure: "Initials, a name, or short text. A logo can be uploaded instead of, or as well as, text.",
  },
  {
    key: "engravingPlacement",
    label: "Engraving placement",
    required: false,
    howToMeasure: "The supported face is the flat plate in the center of the clip. Say if you want the text or logo somewhere else.",
  },
  {
    key: "colorName",
    label: "Color",
    required: false,
    howToMeasure: "Choose a color from the current list, or ask for a color match.",
  },
];

/** Broad customer ranges. The active model applies its own tighter checks. */
export const CUSTOMER_RANGES: SafeRange[] = [
  {
    key: "collarDiameterMm",
    min: 200,
    max: 280,
    note: "The clip is designed for round bag tops from about 200 to 280 mm across.",
  },
  {
    key: "collarThicknessMm",
    min: 9.5,
    max: 16,
    note: "The clip is designed for a collar wall of about 9.5 to 16 mm.",
  },
];

export function readCustomerParams(input: Record<string, unknown>): CustomerParams {
  const num = (value: unknown) => {
    const n = typeof value === "number" ? value : typeof value === "string" && value.trim() ? Number(value) : NaN;
    return Number.isFinite(n) ? n : undefined;
  };
  const text = (value: unknown, max: number) =>
    typeof value === "string" ? value.replace(/\s+/g, " ").trim().slice(0, max) : "";
  const shape = text(input.collarShape, 12);
  return {
    collarDiameterMm: num(input.collarDiameterMm),
    collarThicknessMm: num(input.collarThicknessMm),
    collarShape: shape === "round" || shape === "flat" || shape === "other" ? shape : undefined,
    heelWidthMm: num(input.heelWidthMm),
    shoeSize: text(input.shoeSize, 20) || undefined,
    slotWidthMm: num(input.slotWidthMm),
    slotDepthMm: num(input.slotDepthMm),
    engravingText: text(input.engravingText, 40) || undefined,
    engravingPlacement: text(input.engravingPlacement, 40) || undefined,
    engraveDepthMm: num(input.engraveDepthMm),
    colorName: text(input.colorName, 40) || undefined,
    colorHex: text(input.colorHex, 7) || undefined,
  };
}

export function customerIssues(params: CustomerParams): ParamIssue[] {
  const issues: ParamIssue[] = [];
  for (const field of CUSTOMER_SCHEMA) {
    if (!field.required) continue;
    const value = params[field.key];
    if (value == null || value === "") {
      issues.push({ key: field.key, message: `${field.label} is required. ${field.howToMeasure}` });
    }
  }
  for (const range of CUSTOMER_RANGES) {
    const value = params[range.key];
    if (typeof value !== "number") continue;
    if (range.min != null && value < range.min) {
      issues.push({ key: range.key, message: `${range.note} Received ${value}.` });
    }
    if (range.max != null && value > range.max) {
      issues.push({ key: range.key, message: `${range.note} Received ${value}.` });
    }
  }
  if (params.engravingText && params.engravingText.length > 40) {
    issues.push({ key: "engravingText", message: "Engraving text is limited to 40 characters." });
  }
  return issues;
}
