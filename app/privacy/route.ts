import { htmlPage } from "@/lib/pages";

export const dynamic = "force-dynamic";

export async function GET() {
  return htmlPage("privacy.html");
}
