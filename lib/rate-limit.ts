import { sql } from "./db";

export async function allow(bucket: string, limit: number, windowMs: number): Promise<boolean> {
  const rows = await sql<{ hits: number; window_start: Date | string }>(
    "select hits, window_start from rate_limits where bucket = $1",
    [bucket],
  );
  const now = Date.now();
  const current = rows[0];
  const started = current ? new Date(current.window_start).getTime() : 0;
  if (!current || now - started > windowMs) {
    await sql(
      `insert into rate_limits (bucket, hits, window_start) values ($1, 1, now())
       on conflict (bucket) do update set hits = 1, window_start = now()`,
      [bucket],
    );
    return true;
  }
  if (current.hits >= limit) return false;
  await sql("update rate_limits set hits = hits + 1 where bucket = $1", [bucket]);
  return true;
}
