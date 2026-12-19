import { NextResponse } from "next/server";
import { getAssetCandles, HistoryRange, Timeframe } from "@/lib/market-data";

export const dynamic = "force-dynamic";

const ALLOWED_TF = new Set<Timeframe>(["1m", "5m", "15m", "1H", "4H", "1D", "1W", "1M"]);
const ALLOWED_RANGE = new Set<HistoryRange>(["3M", "1Y", "3Y", "5Y", "10Y", "MAX"]);

export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const symbol = searchParams.get("symbol") ?? "GRAMALTIN";
    const rawTf = (searchParams.get("tf") ?? "1D") as Timeframe;
    const tf: Timeframe = ALLOWED_TF.has(rawTf) ? rawTf : "1D";
    const rawRange = (searchParams.get("range") ?? "5Y") as HistoryRange;
    const range: HistoryRange = ALLOWED_RANGE.has(rawRange) ? rawRange : "5Y";
    const rawCurrency = searchParams.get("currency");
    const currency: "TRY" | "USD" = rawCurrency === "USD" ? "USD" : "TRY";

    const data = await getAssetCandles(symbol, tf, currency, range);
    return NextResponse.json(data);
  } catch (error) {
    console.error("Candles API error:", error);
    return NextResponse.json(
      { error: "Grafik mum verileri yüklenemedi." },
      { status: 500 }
    );
  }
}
