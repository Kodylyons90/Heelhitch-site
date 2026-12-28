import { v3cModel } from "./v3c";
import { v4Blocker, v4BuilderReady, v4Model } from "./v4";
import type { BuildInput, BuildResult, CadModel, CustomerParams, ValidationResult } from "./types";
import { REVIEW_LABEL } from "./types";

/** v4 is the active HeelHitch. v3c stays registered so the old builder can be compared, not used for new requests. */
export const ACTIVE_MODEL_ID = "v4";

const MODELS: Record<string, CadModel> = {
  v3c: v3cModel,
  v4: v4Model,
};

export function activeModel(): CadModel {
  const model = MODELS[ACTIVE_MODEL_ID];
  if (!model) throw new Error(`CAD model ${ACTIVE_MODEL_ID} is not registered`);
  return model;
}

export function parameterSchema() {
  const model = activeModel();
  return { modelId: model.id, label: model.label, fields: model.schema, ranges: model.ranges };
}

export function validateParameters(input: CustomerParams): ValidationResult {
  return activeModel().validate(input);
}

export async function buildModel(input: BuildInput): Promise<BuildResult> {
  return activeModel().build(input);
}

export async function generatorStatus(): Promise<{ ready: boolean; blocker: string | null }> {
  if (ACTIVE_MODEL_ID !== "v4") return { ready: false, blocker: "The active model has no generator status." };
  const ready = await v4BuilderReady();
  return { ready, blocker: ready ? null : await v4Blocker() };
}

export { REVIEW_LABEL };
export type { CustomerParams, CadModel, BuildResult, ValidationResult };
