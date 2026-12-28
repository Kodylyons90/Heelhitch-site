import type { CustomerParams, ParamIssue } from "./types";

/** v3C design values. Customer requests change only collar gap and collar diameter. */
const DESIGN = {
  T: 3,
  SAD_T: 3,
  LEG_T: 3,
  BR_T: 3.5,
  LEAF_T: 2,
  SHELF_T: 3,
  END_T: 2.5,
  PAD_T: 4,
  FIN: 3,
  CAP_T: 3,
  COLLAR: 12.7,
  COLLAR_D: 240,
  CW: 110,
  LEG_PRE: 2.4,
  RID_R: 0.8,
  BR_Z: 95,
  LEG_ZC: 66,
  NF: 5,
  SLOT_W: 2,
};

export const ENGRAVE_DEPTH_MM = 0.6;
export const MIN_WALL_MM = 2;
export const MAX_STRAIN = 0.03;
export const TEXT_OK = /^[A-Za-z0-9 .'-]{1,16}$/;
export const PLATE_PLACEMENTS = new Set(["", "plate", "center", "flat face", "plate center"]);

const WALL_KEYS = ["T", "SAD_T", "LEG_T", "BR_T", "LEAF_T", "SHELF_T", "END_T", "PAD_T", "FIN", "CAP_T"] as const;

function sag(radius: number, x: number): number {
  return radius - Math.sqrt(Math.max(radius * radius - x * x, 0));
}

/** README beam model. Collar gap and diameter are the rebuilt values. */
export function fingerStrain(diameter: number, thickness: number): number | null {
  const collarD = diameter;
  const collar = thickness;
  const radius = collarD / 2;
  const half = DESIGN.CW / 2;
  if (diameter / 2 <= half + 1) return null;
  const rest = collar - DESIGN.LEG_PRE - DESIGN.RID_R;
  const diffs: number[] = [];
  for (let i = 0; i < 56; i += 1) {
    const x = (half * i) / 55;
    diffs.push(sag(diameter / 2, x) - sag(radius, x));
  }
  const mismatch = Math.max(...diffs) - Math.min(...diffs);
  const delta = Math.max(thickness - rest + mismatch, 0);
  const a = collar + DESIGN.LEG_T / 2;
  const b = DESIGN.BR_Z + DESIGN.BR_T / 2 - DESIGN.LEG_ZC;
  const il = DESIGN.LEG_T ** 3 / 12;
  const ib = DESIGN.BR_T ** 3 / 12;
  const compliance = b ** 3 / (3 * il) + (b * b * a) / ib;
  const forceOverE = delta / compliance;
  const leg = (forceOverE * b * DESIGN.LEG_T) / 2 / il;
  const bridge = (forceOverE * b * DESIGN.BR_T) / 2 / ib;
  return Math.max(leg, bridge);
}

export function v3cIssues(params: CustomerParams): ParamIssue[] {
  const issues: ParamIssue[] = [];
  if (params.collarShape && params.collarShape !== "round") {
    issues.push({
      key: "collarShape",
      message: "This HeelHitch clip is curved for a round bag collar. A flat or other shape is flagged, and no file is generated.",
    });
  }
  if (params.engravingText && !TEXT_OK.test(params.engravingText)) {
    issues.push({
      key: "engravingText",
      message: "Engraving text must be 1 to 16 letters, numbers, spaces, periods, apostrophes, or hyphens.",
    });
  }
  const placement = (params.engravingPlacement || "").trim().toLowerCase();
  if (placement && !PLATE_PLACEMENTS.has(placement)) {
    issues.push({
      key: "engravingPlacement",
      message: "Engraving is cut only into the flat plate face. Another placement is flagged, and no file is generated.",
    });
  }
  for (const key of WALL_KEYS) {
    if (DESIGN[key] < MIN_WALL_MM) {
      issues.push({ key: "wall", message: `Design wall ${key} is under 2 mm. No file was generated.` });
    }
  }
  if (DESIGN.T - ENGRAVE_DEPTH_MM < MIN_WALL_MM) {
    issues.push({ key: "engraving", message: "Engraving depth would leave the plate wall under 2 mm." });
  }
  if (typeof params.collarDiameterMm === "number" && typeof params.collarThicknessMm === "number") {
    const strain = fingerStrain(params.collarDiameterMm, params.collarThicknessMm);
    if (strain == null) {
      issues.push({ key: "collarDiameterMm", message: "The collar diameter is too small for this clip width." });
    } else if (strain > MAX_STRAIN) {
      issues.push({
        key: "strain",
        message: `Finger strain would be ${(strain * 100).toFixed(2)}%, over the 3% limit. No file was generated.`,
      });
    }
  }
  return issues;
}

export function v3cFlags(params: CustomerParams): string[] {
  const flags: string[] = [];
  if (typeof params.heelWidthMm === "number" && (params.heelWidthMm < 50 || params.heelWidthMm > 100)) {
    flags.push("Heel width is outside the usual range this hook was drawn for. The heel hooks were not changed. Owner review is required.");
  }
  if (params.shoeSize) {
    flags.push("Shoe size is saved for owner review. The heel hooks stay at the base-model size.");
  }
  return flags;
}
