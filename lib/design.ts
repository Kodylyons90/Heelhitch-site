import { randomBytes, timingSafeEqual } from "node:crypto";
import { sql } from "./db";
import { clean, isEmail } from "./http";
import { REVIEW_LABEL } from "./cad/types";
import type { CustomerParams, ParamIssue } from "./cad/types";

const ALLOWED_TYPES = new Set(["image/png", "image/jpeg", "image/webp"]);
const MAX_FILE = 4 * 1024 * 1024;

export type Upload = {
  fileName: string;
  fileType: string;
  fileBytes: Buffer;
};

export type DesignRecord = {
  name: string;
  email: string;
  status: string;
  modelId: string;
  params: CustomerParams;
  issues: ParamIssue[];
  flags: string[];
  strain: number | null;
  collar: Upload | null;
  logo: Upload | null;
  reference: Upload | null;
  stl: Buffer | null;
  step: Buffer | null;
};

export function readDesignContact(form: FormData): { name: string; email: string } | { error: string } {
  const name = clean(form.get("name"), 120);
  const email = clean(form.get("email"), 200).toLowerCase();
  if (!name || !isEmail(email)) return { error: "missing" };
  return { name, email };
}

export async function readUpload(form: FormData, field: string): Promise<Upload | null | { error: string }> {
  const file = form.get(field);
  if (!file || typeof file === "string" || file.size === 0) return null;
  if (file.size > MAX_FILE) return { error: "file too large" };
  if (!ALLOWED_TYPES.has(file.type)) return { error: "file type" };
  return {
    fileName: clean(file.name, 120) || "upload",
    fileType: file.type,
    fileBytes: Buffer.from(await file.arrayBuffer()),
  };
}

export function newPreviewToken(): string {
  return randomBytes(24).toString("hex");
}

export function tokensMatch(stored: string, given: string): boolean {
  const a = Buffer.from(stored);
  const b = Buffer.from(given);
  return a.length === b.length && a.length > 0 && timingSafeEqual(a, b);
}

export async function saveDesignRequest(record: DesignRecord): Promise<{ id: number; previewToken: string }> {
  const previewToken = newPreviewToken();
  const rows = await sql<{ id: number }>(
    `insert into design_requests
      (name, email, status, model_id, params_json, issues_json, flags_json, strain, review_label, preview_token,
       collar_name, collar_type, collar_bytes, logo_name, logo_type, logo_bytes,
       reference_name, reference_type, reference_bytes, stl_bytes, step_bytes)
     values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20,$21)
     returning id`,
    [
      record.name,
      record.email,
      record.status,
      record.modelId,
      JSON.stringify(record.params),
      JSON.stringify(record.issues),
      JSON.stringify(record.flags),
      record.strain,
      REVIEW_LABEL,
      previewToken,
      record.collar?.fileName ?? null,
      record.collar?.fileType ?? null,
      record.collar?.fileBytes ?? null,
      record.logo?.fileName ?? null,
      record.logo?.fileType ?? null,
      record.logo?.fileBytes ?? null,
      record.reference?.fileName ?? null,
      record.reference?.fileType ?? null,
      record.reference?.fileBytes ?? null,
      record.stl,
      record.step,
    ],
  );
  return { id: Number(rows[0]?.id), previewToken };
}

export async function saveChatUpload(sessionId: string, upload: Upload): Promise<number> {
  const rows = await sql<{ id: number }>(
    "insert into chat_uploads (session_id, file_name, file_type, file_bytes) values ($1, $2, $3, $4) returning id",
    [sessionId, upload.fileName, upload.fileType, upload.fileBytes],
  );
  return Number(rows[0]?.id);
}
