import { NextResponse } from "next/server";
import { getAssetCandles, HistoryRange } from "@/lib/market-data";

export const dynamic = "force-dynamic";

export interface SimulationSeriesResult {
  symbol: string;
  shortCode: string;
  name: string;
  totalInvested: number;
  finalValue: number;
  profit: number;
  roiPct: number;
  cagrPct: number;
  maxDrawdownPct: number;
  unitsAccumulated: number;
  points: Array<{ time: number; value: number; invested: number }>;
}

const ALLOWED_YEARS = new Map<number, HistoryRange>([
  [1, "1Y"],
  [3, "3Y"],
  [5, "5Y"],
  [10, "10Y"],
]);

export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const rawSymbols = (searchParams.get("symbols") ?? "GRAMALTIN,BTCUSDT,THYAO.IS,NVDA")
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean)
      .slice(0, 4);

    const mode = searchParams.get("mode") === "LUMP" ? "LUMP" : "DCA";
    const yearsNum = Number(searchParams.get("years") ?? "5");
    const years = ALLOWED_YEARS.has(yearsNum) ? yearsNum : 5;
    const range = ALLOWED_YEARS.get(years) ?? "5Y";
    const amount = Math.max(100, Math.min(10_000_000, Number(searchParams.get("amount") ?? "5000") || 5000));
    const currency: "TRY" | "USD" = searchParams.get("currency") === "USD" ? "USD" : "TRY";

    // Use monthly bars for clean DCA / Lump-sum simulation over 1Y–10Y
    const results: SimulationSeriesResult[] = await Promise.all(
      rawSymbols.map(async (sym) => {
        const { quote, candles } = await getAssetCandles(sym, "1M", currency, range);
        const monthsCount = Math.min(candles.length, years * 12);
        const slice = candles.slice(-Math.max(monthsCount, 6));

        let units = 0;
        let invested = 0;
        let peakVal = 0;
        let maxDrawdown = 0;
        const points: Array<{ time: number; value: number; invested: number }> = [];

        slice.forEach((bar, idx) => {
          const price = Math.max(bar.close, 0.0001);
          if (mode === "DCA") {
            units += amount / price;
            invested += amount;
          } else if (idx === 0) {
            units = amount / price;
            invested = amount;
          }

          const val = units * price;
          if (val > peakVal) peakVal = val;
          if (peakVal > 0) {
            const dd = ((peakVal - val) / peakVal) * 100;
            if (dd > maxDrawdown) maxDrawdown = dd;
          }

          points.push({
            time: bar.time,
            value: Math.round(val * 100) / 100,
            invested: Math.round(invested * 100) / 100,
          });
        });

        const finalValue = points[points.length - 1]?.value ?? 0;
        const profit = finalValue - invested;
        const roiPct = invested > 0 ? (profit / invested) * 100 : 0;
        const effYears = Math.max(0.5, slice.length / 12);
        const cagrPct =
          invested > 0 && finalValue > 0
            ? (Math.pow(finalValue / invested, 1 / effYears) - 1) * 100
            : 0;

        return {
          symbol: quote.symbol,
          shortCode: quote.shortCode,
          name: quote.name,
          totalInvested: Math.round(invested * 100) / 100,
          finalValue: Math.round(finalValue * 100) / 100,
          profit: Math.round(profit * 100) / 100,
          roiPct: Math.round(roiPct * 100) / 100,
          cagrPct: Math.round(cagrPct * 100) / 100,
          maxDrawdownPct: Math.round(maxDrawdown * 100) / 100,
          unitsAccumulated: Math.round(units * 10000) / 10000,
          points,
        };
      })
    );

    results.sort((a, b) => b.finalValue - a.finalValue);
    return NextResponse.json({ mode, years, amount, currency, results });
  } catch (error) {
    console.error("Simulate API error:", error);
    return NextResponse.json(
      { error: "Simülasyon hesaplanamadı." },
      { status: 500 }
    );
  }
}
