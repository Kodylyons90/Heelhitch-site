import { readFile } from "node:fs/promises";
import path from "node:path";

export async function htmlPage(name: string, status = 200): Promise<Response> {
  const file = path.join(process.cwd(), "content", name);
  const html = await readFile(file, "utf8");
  return new Response(html, {
    status,
    headers: {
      "content-type": "text/html; charset=utf-8",
      "cache-control": "no-store",
    },
  });
}
