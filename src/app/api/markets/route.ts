import { NextResponse } from "next/server";
import { getMarketSnapshot } from "@/lib/market-data";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const force = searchParams.get("refresh") === "1";
    const snapshot = await getMarketSnapshot(force);
    return NextResponse.json(snapshot);
  } catch (error) {
    console.error("Markets API error:", error);
    return NextResponse.json(
      { error: "Piyasa verileri alınamadı." },
      { status: 500 }
    );
  }
}
