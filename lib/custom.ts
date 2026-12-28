import { sql } from "./db";
import { clean, cleanMultiline, isEmail } from "./http";
import { notifyCustomRequest } from "./notify";

const ALLOWED_TYPES = new Set(["image/png", "image/jpeg", "image/webp"]);
const MAX_FILE = 4 * 1024 * 1024;

export type CustomInput = {
  name: string;
  email: string;
  phone: string;
  quantity: number;
  engravingText: string;
  colorPreference: string;
  colorId: number | null;
  colorHex: string;
  matchName: string;
  matchHex: string;
  requestKind: string;
  neededBy: string;
  notes: string;
  fileName: string | null;
  fileType: string | null;
  fileBytes: Buffer | null;
};

export function parseCustomFields(fields: Record<string, unknown>): CustomInput | { error: string } {
  const name = clean(fields.name, 120);
  const email = clean(fields.email, 200).toLowerCase();
  const quantity = Number(fields.quantity);
  const engravingText = clean(fields.engraving_text, 40);
  const neededBy = clean(fields.needed_by, 20);
  if (!name || !isEmail(email) || !engravingText) return { error: "missing" };
  if (!Number.isInteger(quantity) || quantity < 1 || quantity > 100) return { error: "quantity" };
  if (neededBy && !/^\d{4}-\d{2}-\d{2}$/.test(neededBy)) return { error: "date" };
  return {
    name,
    email,
    phone: clean(fields.phone, 40),
    quantity,
    engravingText,
    colorPreference: clean(fields.color_preference, 80),
    colorId: Number.isInteger(Number(fields.color_id)) && Number(fields.color_id) > 0 ? Number(fields.color_id) : null,
    colorHex: clean(fields.color_hex, 7),
    matchName: clean(fields.match_name, 80),
    matchHex: clean(fields.match_hex, 7),
    requestKind: clean(fields.request_kind, 20) || "custom",
    neededBy,
    notes: cleanMultiline(fields.notes, 2000),
    fileName: null,
    fileType: null,
    fileBytes: null,
  };
}

export async function fileFromForm(form: FormData): Promise<Pick<CustomInput, "fileName" | "fileType" | "fileBytes"> | { error: string }> {
  const file = form.get("artwork");
  if (!file || typeof file === "string" || file.size === 0) {
    return { fileName: null, fileType: null, fileBytes: null };
  }
  if (file.size > MAX_FILE) return { error: "file too large" };
  if (!ALLOWED_TYPES.has(file.type)) return { error: "file type" };
  const bytes = Buffer.from(await file.arrayBuffer());
  const name = clean(file.name, 120) || "upload";
  return { fileName: name, fileType: file.type, fileBytes: bytes };
}

export async function saveCustomRequest(input: CustomInput): Promise<void> {
  await sql(
    `insert into custom_requests
      (name, email, phone, quantity, engraving_text, color_preference, color_id, color_hex, match_name, match_hex, request_kind, needed_by, notes, file_name, file_type, file_bytes)
     values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16)`,
    [
      input.name,
      input.email,
      input.phone || null,
      input.quantity,
      input.engravingText,
      input.colorPreference || null,
      input.colorId,
      input.colorHex || null,
      input.matchName || null,
      input.matchHex || null,
      input.requestKind || "custom",
      input.neededBy || null,
      input.notes || null,
      input.fileName,
      input.fileType,
      input.fileBytes,
    ],
  );
  try {
    await notifyCustomRequest({
      name: input.name,
      email: input.email,
      phone: input.phone,
      quantity: input.quantity,
      engravingText: input.engravingText,
      color: input.colorPreference,
      neededBy: input.neededBy,
      notes: input.notes,
    });
  } catch {
    console.error("owner email failed");
  }
}
