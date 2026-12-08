import { NextResponse, type NextRequest } from "next/server";
import { loadIntegrationConfig, tiktokVerificationFile } from "@/server/integrations-config";

export const dynamic = "force-dynamic";

/**
 * Serves TikTok's URL-ownership file (e.g. /tiktokAbC123.txt, rewritten here by middleware).
 * The admin pastes the file name and contents in Manager → Settings → Platform apps.
 */
export async function GET(req: NextRequest) {
  await loadIntegrationConfig(true);
  const file = tiktokVerificationFile();
  const requested = req.nextUrl.searchParams.get("file");
  if (!file || requested !== file.name) return new NextResponse("Not found", { status: 404 });
  return new NextResponse(file.content, { headers: { "content-type": "text/plain; charset=utf-8", "cache-control": "no-store" } });
}
