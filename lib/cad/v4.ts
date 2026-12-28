import { access } from "node:fs/promises";
import path from "node:path";
import type {
  BuildInput,
  BuildResult,
  CadModel,
  CustomerParams,
  ParamField,
  ParamIssue,
  SafeRange,
  ValidationResult,
} from "./types";
import { REVIEW_LABEL } from "./types";

/** Base v4 values. Custom requests change only the customer-adjustable parameters. */
export const V4 = {
  T: 3,
  SAD_T: 3,
  LEG_T: 3,
  BR_T: 3.5,
  END_T: 2.5,
  CAP_T: 3,
  FIN_T: 3,
  CLEVIS_T: 3.5,
  PAD_T: 2.2,
  PAWL_T: 2.2,
  LATCH_ARM_T: 4.6,
  COLLAR: 12.7,
  COLLAR_D: 240,
  CW: 110,
  LEG_PRE: 2.4,
  RID_R: 0.8,
  BR_Z: 95,
  LEG_ZC: 66,
  HOOK_X: 48,
  SADDLE_W: 26,
  SLOT_DEPTH: 30.5,
  REACH: 40,
  LIP_H: 3.5,
  ANVIL_Z: 52,
  ENGRAVE_DEPTH: 0.6,
};

const WALLS = ["T", "SAD_T", "LEG_T", "BR_T", "END_T", "CAP_T", "FIN_T", "CLEVIS_T", "PAD_T", "PAWL_T", "LATCH_ARM_T"] as const;
const TEXT_OK = /^[A-Za-z0-9 .'-]{1,16}$/;
const PLACEMENTS = new Set(["", "plate", "front", "front plate", "flat face", "center"]);
const BUILDER = path.join(process.cwd(), "cad", "v4", "build_request.py");

export const V4_SCHEMA: ParamField[] = [
  {
    key: "collarDiameterMm",
    label: "Bag collar diameter",
    unit: "mm",
    required: true,
    howToMeasure: "Measure straight across the round top opening, from inside edge to inside edge. If the top is not round, say so and send a photo.",
  },
  {
    key: "collarThicknessMm",
    label: "Collar wall thickness",
    unit: "mm",
    required: true,
    howToMeasure: "Measure the padded rim where the clubs go in, from the inside face to the outside face.",
  },
  {
    key: "collarShape",
    label: "Collar shape",
    required: true,
    howToMeasure: "Say whether the bag top is round, flat, or another shape, and send a photo of the collar.",
  },
  {
    key: "slotWidthMm",
    label: "Heel slot width",
    unit: "mm",
    required: false,
    howToMeasure: "The open front of each heel saddle. The base width is 26 mm. Leave this blank to keep that width.",
  },
  {
    key: "slotDepthMm",
    label: "Heel slot depth",
    unit: "mm",
    required: false,
    howToMeasure: "How far the heel counter slides into the saddle. The base depth is 30.5 mm. Leave this blank to keep that depth.",
  },
  {
    key: "heelWidthMm",
    label: "Heel width",
    unit: "mm",
    required: false,
    howToMeasure: "Measure across the heel at the widest part of the heel counter. Shoe size is enough if you do not have a ruler.",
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
    howToMeasure: "Initials, a name, or short text for the flat front face. A logo can be uploaded instead of, or as well as, text.",
  },
  {
    key: "engraveDepthMm",
    label: "Engraving depth",
    unit: "mm",
    required: false,
    howToMeasure: "How deep the text or logo is cut into the flat front face. The allowed depth is 0.4 to 0.8 mm.",
  },
  {
    key: "engravingPlacement",
    label: "Engraving placement",
    required: false,
    howToMeasure: "Engraving goes on the flat front face, 56 mm wide and 68 mm tall. Say if you want it somewhere else.",
  },
  {
    key: "colorName",
    label: "Color",
    required: false,
    howToMeasure: "Choose a color from the current list, or ask for a color match.",
  },
];

export const V4_RANGES: SafeRange[] = [
  { key: "collarThicknessMm", min: 9.5, max: 18, note: "Collar wall thickness must be between 9.5 and 18 mm." },
  { key: "collarDiameterMm", min: 190, max: 300, note: "Collar diameter must be between 190 and 300 mm." },
  { key: "slotWidthMm", min: 22, max: 30, note: "Heel slot width must be between 22 and 30 mm." },
  { key: "slotDepthMm", min: 25, max: 36, note: "Heel slot depth must be between 25 and 36 mm." },
  { key: "engraveDepthMm", min: 0.4, max: 0.8, note: "Engraving depth must be between 0.4 and 0.8 mm." },
];

function sag(radius: number, x: number): number {
  return radius - Math.sqrt(Math.max(radius * radius - x * x, 0));
}

/** Collar clip is the v3C clip. Strain uses that beam model after the gap and diameter are set to the measured collar. */
export function fingerStrain(diameter: number, thickness: number): number | null {
  const radius = diameter / 2;
  const half = V4.CW / 2;
  if (diameter / 2 <= half + 1) return null;
  const rest = thickness - V4.LEG_PRE - V4.RID_R;
  const diffs: number[] = [];
  for (let i = 0; i < 56; i += 1) {
    const x = (half * i) / 55;
    diffs.push(sag(diameter / 2, x) - sag(radius, x));
  }
  const mismatch = Math.max(...diffs) - Math.min(...diffs);
  const delta = Math.max(thickness - rest + mismatch, 0);
  const a = thickness + V4.LEG_T / 2;
  const b = V4.BR_Z + V4.BR_T / 2 - V4.LEG_ZC;
  const il = V4.LEG_T ** 3 / 12;
  const ib = V4.BR_T ** 3 / 12;
  const compliance = b ** 3 / (3 * il) + (b * b * a) / ib;
  const forceOverE = delta / compliance;
  const leg = (forceOverE * b * V4.LEG_T) / 2 / il;
  const bridge = (forceOverE * b * V4.BR_T) / 2 / ib;
  return Math.max(leg, bridge);
}

function withDefaults(input: CustomerParams): CustomerParams {
  return {
    ...input,
    slotWidthMm: input.slotWidthMm ?? V4.SADDLE_W,
    slotDepthMm: input.slotDepthMm ?? V4.SLOT_DEPTH,
    engraveDepthMm: input.engraveDepthMm ?? V4.ENGRAVE_DEPTH,
    engravingPlacement: input.engravingPlacement || "front plate",
  };
}

function validate(input: CustomerParams): ValidationResult {
  const params = withDefaults(input);
  const issues: ParamIssue[] = [];
  const flags: string[] = [];
  for (const field of V4_SCHEMA) {
    if (!field.required) continue;
    const value = params[field.key];
    if (value == null || value === "") {
      issues.push({ key: field.key, message: `${field.label} is required. ${field.howToMeasure}` });
    }
  }
  for (const range of V4_RANGES) {
    const value = params[range.key];
    if (typeof value !== "number") continue;
    if (range.min != null && value < range.min) issues.push({ key: range.key, message: `${range.note} Received ${value}.` });
    if (range.max != null && value > range.max) issues.push({ key: range.key, message: `${range.note} Received ${value}.` });
  }
  if (params.collarShape && params.collarShape !== "round") {
    issues.push({
      key: "collarShape",
      message: "The collar clip is curved for a round bag top. A flat or other shape is flagged, and no file is generated.",
    });
  }
  if (params.engravingText && !TEXT_OK.test(params.engravingText)) {
    issues.push({
      key: "engravingText",
      message: "Engraving text must be 1 to 16 letters, numbers, spaces, periods, apostrophes, or hyphens.",
    });
  }
  const placement = (params.engravingPlacement || "").trim().toLowerCase();
  if (placement && !PLACEMENTS.has(placement)) {
    issues.push({
      key: "engravingPlacement",
      message: "Engraving goes only on the flat front face. Another placement is flagged, and no file is generated.",
    });
  }
  for (const key of WALLS) {
    if (V4[key] < 2) issues.push({ key: "wall", message: `Design wall ${key} is under 2 mm. No file was generated.` });
  }
  if (V4.LIP_H < 2) issues.push({ key: "wall", message: "The retention lip is under 2 mm. No file was generated." });
  const depth = params.engraveDepthMm ?? V4.ENGRAVE_DEPTH;
  if (V4.T - depth < 2) {
    issues.push({ key: "engraveDepthMm", message: "Engraving depth would leave the front plate under 2 mm." });
  }
  let strain: number | null = null;
  if (typeof params.collarDiameterMm === "number" && typeof params.collarThicknessMm === "number") {
    strain = fingerStrain(params.collarDiameterMm, params.collarThicknessMm);
    if (strain == null) issues.push({ key: "collarDiameterMm", message: "The collar diameter is too small for this clip width." });
    else if (strain > 0.03) {
      issues.push({
        key: "strain",
        message: `Finger strain would be ${(strain * 100).toFixed(2)}%, over the 3% limit. No file was generated.`,
      });
    }
  }
  if (typeof params.heelWidthMm === "number" && typeof params.slotWidthMm === "number" && params.heelWidthMm > params.slotWidthMm) {
    flags.push("Heel width is wider than the chosen slot. The request is saved for owner review.");
  }
  if (params.shoeSize) flags.push("Shoe size is saved for owner review. The latch still clamps heel counters from 6.6 to 18 mm.");
  if (issues.length) return { ok: false, issues, flags };
  return { ok: true, params, flags, strain };
}

export async function v4BuilderReady(): Promise<boolean> {
  try {
    await access(BUILDER);
    return true;
  } catch {
    return false;
  }
}

export async function v4Blocker(): Promise<string | null> {
  if (!(await v4BuilderReady())) {
    return "The v4 CadQuery build script is not in this app. It lives off-repo, so the generator is stubbed.";
  }
  return null;
}

async function build(input: BuildInput): Promise<BuildResult> {
  const checked = validate(input);
  if (!checked.ok) return { ok: false, modelId: "v4", blocked: false, issues: checked.issues, flags: checked.flags };
  const blocker = (await v4Blocker()) ?? "The v4 CadQuery script is present, but the server runner is not connected yet.";
  return {
    ok: false,
    modelId: "v4",
    blocked: true,
    flags: checked.flags,
    issues: [
      {
        key: "model",
        message: "Your measurements were saved. A print file is not ready yet. No file was generated.",
      },
    ],
  };
}

export const v4Model: CadModel = {
  id: "v4",
  label: "HeelHitch v4",
  schema: V4_SCHEMA,
  ranges: V4_RANGES,
  validate,
  build,
};
