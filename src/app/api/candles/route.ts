import { NextResponse } from "next/server";
import { getAssetCandles, Timeframe } from "@/lib/market-data";

export const dynamic = "force-dynamic";

const ALLOWED_TF = new Set<Timeframe>(["15m", "1H", "4H", "1D", "1W"]);

export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const symbol = searchParams.get("symbol") ?? "GRAMALTIN";
    const rawTf = (searchParams.get("tf") ?? "1D") as Timeframe;
    const tf: Timeframe = ALLOWED_TF.has(rawTf) ? rawTf : "1D";
    const rawCurrency = searchParams.get("currency");
    const currency: "TRY" | "USD" = rawCurrency === "USD" ? "USD" : "TRY";

    const data = await getAssetCandles(symbol, tf, currency);
    return NextResponse.json(data);
  } catch (error) {
    console.error("Candles API error:", error);
    return NextResponse.json(
      { error: "Grafik mum verileri yüklenemedi." },
      { status: 500 }
    );
  }
}
