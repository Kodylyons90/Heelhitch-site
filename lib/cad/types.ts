/** Customer measurements the custom-design tool may ask for.
 *  Collar fit, engraving, and color stay shared. Slot width and depth are v4
 *  customer adjustments. Latch, pin, and ratchet geometry stay inside the model. */
export type CollarShape = "round" | "flat" | "other";

export type CustomerParams = {
  collarDiameterMm?: number;
  collarThicknessMm?: number;
  collarShape?: CollarShape;
  heelWidthMm?: number;
  shoeSize?: string;
  slotWidthMm?: number;
  slotDepthMm?: number;
  engravingText?: string;
  engravingPlacement?: string;
  engraveDepthMm?: number;
  colorName?: string;
  colorHex?: string;
};

export type ParamField = {
  key: keyof CustomerParams;
  label: string;
  unit?: string;
  required: boolean;
  howToMeasure: string;
};

export type SafeRange = {
  key: keyof CustomerParams;
  min?: number;
  max?: number;
  note: string;
};

export type ParamIssue = {
  key: string;
  message: string;
};

export type ValidationResult =
  | { ok: true; params: CustomerParams; flags: string[]; strain: number | null }
  | { ok: false; issues: ParamIssue[]; flags: string[] };

export type BuildInput = CustomerParams & {
  logoBytes?: Buffer | null;
  logoName?: string | null;
};

export type BuildResult =
  | {
      ok: true;
      modelId: string;
      stl: Buffer;
      step?: Buffer;
      strain: number | null;
      flags: string[];
      reviewLabel: string;
    }
  | {
      ok: false;
      modelId: string;
      blocked: boolean;
      issues: ParamIssue[];
      flags: string[];
    };

export type CadModel = {
  id: string;
  label: string;
  schema: ParamField[];
  ranges: SafeRange[];
  validate(input: CustomerParams): ValidationResult;
  build(input: BuildInput): Promise<BuildResult>;
};

export const REVIEW_LABEL =
  "Pending owner review. Not guaranteed to fit. Custom builds are quote requests, not priced orders.";
