import { sql } from "./db";
import { clean } from "./http";

export type ColorRow = {
  id: number;
  name: string;
  hex: string;
  available: boolean;
  sort_order: number;
};

const HEX = /^#[0-9A-Fa-f]{6}$/;

export function normalizeHex(value: unknown): string {
  const raw = clean(value, 7);
  if (!raw) return "";
  const hex = raw.startsWith("#") ? raw : `#${raw}`;
  return HEX.test(hex) ? hex.toUpperCase() : "";
}

export async function listColors(availableOnly: boolean): Promise<ColorRow[]> {
  if (availableOnly) {
    return sql<ColorRow>(
      "select id, name, hex, available, sort_order from colors where available = true order by sort_order, id",
    );
  }
  return sql<ColorRow>(
    "select id, name, hex, available, sort_order from colors order by sort_order, id",
  );
}

export async function availableColor(id: number): Promise<ColorRow | null> {
  if (!Number.isInteger(id) || id < 1) return null;
  const rows = await sql<ColorRow>(
    "select id, name, hex, available, sort_order from colors where id = $1 and available = true",
    [id],
  );
  return rows[0] ?? null;
}
