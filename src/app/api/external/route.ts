import { NextResponse } from "next/server";
import { getExternalMarketPulse } from "@/lib/external-feeds";

export const dynamic = "force-dynamic";

export async function GET() {
  const pulse = await getExternalMarketPulse();
  return NextResponse.json(pulse, {
    headers: { "Cache-Control": "no-store" },
  });
}
