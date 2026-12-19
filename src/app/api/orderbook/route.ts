import { NextRequest, NextResponse } from "next/server";
import { getAssetBySymbol } from "@/lib/assets";
import { getMarketSnapshot } from "@/lib/market-data";

export const dynamic = "force-dynamic";

export interface OrderBookLevel {
  price: number;
  qty: number;
  total: number;
  depthPct: number;
}

export interface RecentTradeItem {
  id: string;
  price: number;
  qty: number;
  side: "BUY" | "SELL";
  timeLabel: string;
}

export interface OrderBookResponse {
  symbol: string;
  shortCode: string;
  currency: "TRY" | "USD";
  source: "BINANCE_LIVE" | "MARKET_DEPTH";
  midPrice: number;
  spreadValue: number;
  spreadPct: number;
  buyPressurePct: number;
  asks: OrderBookLevel[];
  bids: OrderBookLevel[];
  trades: RecentTradeItem[];
  updatedAt: string;
}

function seededRand(seed: number): number {
  const x = Math.sin(seed * 12.9898 + 78.233) * 43758.5453;
  return x - Math.floor(x);
}

function formatTradeTime(tsMs: number): string {
  return new Intl.DateTimeFormat("tr-TR", {
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  }).format(new Date(tsMs));
}

async function fetchWithTimeout(url: string, timeoutMs = 2400): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { signal: controller.signal, cache: "no-store" });
  } finally {
    clearTimeout(timer);
  }
}

export async function GET(request: NextRequest) {
  const { searchParams } = new URL(request.url);
  const symbol = searchParams.get("symbol") ?? "GRAMALTIN";
  const currency: "TRY" | "USD" = searchParams.get("currency") === "USD" ? "USD" : "TRY";

  const asset = getAssetBySymbol(symbol);
  const snapshot = await getMarketSnapshot();
  const quote =
    snapshot.quotes.find((q) => q.symbol === (asset?.symbol ?? symbol)) ?? snapshot.quotes[0];
  const usdTry = snapshot.fx.usdTry;

  // 1. Live Binance Order Book + Recent Trades for crypto assets
  if (asset?.binanceSymbol) {
    try {
      const [depthRes, tradesRes] = await Promise.all([
        fetchWithTimeout(
          `https://api.binance.com/api/v3/depth?symbol=${encodeURIComponent(asset.binanceSymbol)}&limit=10`,
          2400
        ),
        fetchWithTimeout(
          `https://api.binance.com/api/v3/trades?symbol=${encodeURIComponent(asset.binanceSymbol)}&limit=14`,
          2400
        ),
      ]);

      if (depthRes.ok) {
        const depthJson = (await depthRes.json()) as {
          asks?: Array<[string, string]>;
          bids?: Array<[string, string]>;
        };
        const rawAsks = depthJson.asks ?? [];
        const rawBids = depthJson.bids ?? [];
        const mult = currency === "TRY" ? usdTry : 1;

        if (rawAsks.length > 0 && rawBids.length > 0) {
          let askCum = 0;
          const asksAsc = rawAsks.slice(0, 9).map(([pStr, qStr]) => {
            const price = Number(pStr) * mult;
            const qty = Number(qStr);
            askCum += qty;
            return { price, qty, total: askCum, depthPct: 0 };
          });

          let bidCum = 0;
          const bidsDesc = rawBids.slice(0, 9).map(([pStr, qStr]) => {
            const price = Number(pStr) * mult;
            const qty = Number(qStr);
            bidCum += qty;
            return { price, qty, total: bidCum, depthPct: 0 };
          });

          const maxCum = Math.max(askCum, bidCum, 0.000001);
          const asks = asksAsc
            .map((a) => ({ ...a, depthPct: Math.round((a.total / maxCum) * 100) }))
            .reverse(); // highest ask on top, lowest ask right above spread
          const bids = bidsDesc.map((b) => ({
            ...b,
            depthPct: Math.round((b.total / maxCum) * 100),
          }));

          const bestAsk = asksAsc[0].price;
          const bestBid = bidsDesc[0].price;
          const midPrice = (bestAsk + bestBid) / 2;
          const spreadValue = Math.max(0, bestAsk - bestBid);
          const spreadPct = midPrice > 0 ? (spreadValue / midPrice) * 100 : 0;
          const buyPressurePct = Math.round((bidCum / Math.max(bidCum + askCum, 0.000001)) * 100);

          let trades: RecentTradeItem[] = [];
          if (tradesRes.ok) {
            const rawTrades = (await tradesRes.json()) as Array<{
              id: number;
              price: string;
              qty: string;
              time: number;
              isBuyerMaker: boolean;
            }>;
            trades = rawTrades
              .slice(-14)
              .reverse()
              .map((t) => ({
                id: String(t.id),
                price: Number(t.price) * mult,
                qty: Number(t.qty),
                side: t.isBuyerMaker ? "SELL" : "BUY",
                timeLabel: formatTradeTime(t.time),
              }));
          }

          const payload: OrderBookResponse = {
            symbol: quote.symbol,
            shortCode: quote.shortCode,
            currency,
            source: "BINANCE_LIVE",
            midPrice,
            spreadValue,
            spreadPct,
            buyPressurePct,
            asks,
            bids,
            trades,
            updatedAt: new Date().toISOString(),
          };
          return NextResponse.json(payload, { headers: { "Cache-Control": "no-store" } });
        }
      }
    } catch {
      // Fallback to anchored market depth below
    }
  }

  // 2. Live-price anchored synthetic depth for BIST, US, Metals, ETFs, FX
  const midPrice = currency === "TRY" ? quote.priceTRY : quote.priceUSD;
  const halfSpread = midPrice * (Math.max(quote.spreadPct, 0.04) / 200);
  const tickStep = Math.max(midPrice * 0.0006, halfSpread * 0.65);
  const bucket = Math.floor(Date.now() / 3500);
  const symSeed = quote.symbol.split("").reduce((acc, ch) => acc + ch.charCodeAt(0) * 17, 0);

  const momentumBias = Math.max(-0.22, Math.min(0.22, quote.changePct24h / 18));
  const baseQtyScale =
    midPrice > 50000 ? 0.45 : midPrice > 1000 ? 8 : midPrice > 50 ? 180 : 1400;

  let askCum = 0;
  const asksAsc: OrderBookLevel[] = [];
  for (let i = 0; i < 9; i++) {
    const r = seededRand(symSeed + bucket * 13 + i * 7 + 1);
    const price = midPrice + halfSpread + i * tickStep;
    const qty = Math.max(0.01, (0.35 + r * 2.1) * baseQtyScale * (1 - momentumBias));
    askCum += qty;
    asksAsc.push({ price, qty, total: askCum, depthPct: 0 });
  }

  let bidCum = 0;
  const bidsDesc: OrderBookLevel[] = [];
  for (let i = 0; i < 9; i++) {
    const r = seededRand(symSeed + bucket * 19 + i * 11 + 5);
    const price = Math.max(0.00001, midPrice - halfSpread - i * tickStep);
    const qty = Math.max(0.01, (0.35 + r * 2.1) * baseQtyScale * (1 + momentumBias));
    bidCum += qty;
    bidsDesc.push({ price, qty, total: bidCum, depthPct: 0 });
  }

  const maxCum = Math.max(askCum, bidCum, 0.0001);
  const asks = asksAsc
    .map((a) => ({ ...a, depthPct: Math.round((a.total / maxCum) * 100) }))
    .reverse();
  const bids = bidsDesc.map((b) => ({
    ...b,
    depthPct: Math.round((b.total / maxCum) * 100),
  }));

  const nowMs = Date.now();
  const trades: RecentTradeItem[] = Array.from({ length: 14 }, (_, idx) => {
    const rSide = seededRand(symSeed + bucket * 23 + idx * 5);
    const side: "BUY" | "SELL" = rSide < 0.5 + momentumBias * 0.6 ? "BUY" : "SELL";
    const rPrice = seededRand(symSeed + bucket * 31 + idx * 9);
    const price =
      side === "BUY"
        ? midPrice + halfSpread * (0.4 + rPrice * 0.9)
        : Math.max(0.00001, midPrice - halfSpread * (0.4 + rPrice * 0.9));
    const qty = Math.max(0.01, (0.15 + seededRand(symSeed + bucket * 41 + idx * 13) * 1.4) * baseQtyScale);
    return {
      id: `${bucket}-${idx}`,
      price,
      qty,
      side,
      timeLabel: formatTradeTime(nowMs - idx * 3800),
    };
  });

  const bestAsk = asksAsc[0].price;
  const bestBid = bidsDesc[0].price;
  const spreadValue = Math.max(0, bestAsk - bestBid);
  const spreadPct = midPrice > 0 ? (spreadValue / midPrice) * 100 : quote.spreadPct;
  const buyPressurePct = Math.round((bidCum / Math.max(bidCum + askCum, 0.0001)) * 100);

  const payload: OrderBookResponse = {
    symbol: quote.symbol,
    shortCode: quote.shortCode,
    currency,
    source: "MARKET_DEPTH",
    midPrice,
    spreadValue,
    spreadPct,
    buyPressurePct,
    asks,
    bids,
    trades,
    updatedAt: new Date().toISOString(),
  };

  return NextResponse.json(payload, { headers: { "Cache-Control": "no-store" } });
}
