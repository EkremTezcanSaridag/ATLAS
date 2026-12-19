import { ASSET_CATALOG, FALLBACK_USDTRY } from "@/lib/assets";
import type { OrderBookResponse } from "@/app/api/orderbook/route";
import type { CandlePoint, MarketSnapshot, Timeframe } from "@/lib/market-data";

let binanceBrowserBlocked = false;

const BINANCE_INTERVAL: Record<Timeframe, string> = {
  "1m": "1m",
  "5m": "5m",
  "15m": "15m",
  "1H": "1h",
  "4H": "4h",
  "1D": "1d",
  "1W": "1w",
  "1M": "1M",
};

const USDTRY_HIST_ANCHORS: Array<[number, number]> = [
  [2017, 3.65],
  [2018, 5.25],
  [2019, 5.95],
  [2020, 7.45],
  [2021, 13.3],
  [2022, 18.7],
  [2023, 29.5],
  [2024, 35.3],
  [2025, 39.6],
  [2026, FALLBACK_USDTRY],
];

function interpFx(yearFloat: number, liveUsdTry: number): number {
  const nowYr = new Date().getUTCFullYear() + new Date().getUTCMonth() / 12;
  if (yearFloat >= nowYr - 0.25) return liveUsdTry;
  if (yearFloat <= USDTRY_HIST_ANCHORS[0][0]) {
    return USDTRY_HIST_ANCHORS[0][1] * (liveUsdTry / FALLBACK_USDTRY);
  }
  const last = USDTRY_HIST_ANCHORS[USDTRY_HIST_ANCHORS.length - 1];
  if (yearFloat >= last[0]) return liveUsdTry;
  for (let i = 0; i < USDTRY_HIST_ANCHORS.length - 1; i++) {
    const [y0, v0] = USDTRY_HIST_ANCHORS[i];
    const [y1, v1] = USDTRY_HIST_ANCHORS[i + 1];
    if (yearFloat >= y0 && yearFloat <= y1) {
      const t = (yearFloat - y0) / (y1 - y0);
      const base = v0 * Math.pow(v1 / v0, t);
      return Math.min(liveUsdTry, base * (liveUsdTry / FALLBACK_USDTRY));
    }
  }
  return liveUsdTry;
}

async function fetchBrowserJson<T>(url: string, timeoutMs = 2800): Promise<T | null> {
  if (typeof window === "undefined" || binanceBrowserBlocked) return null;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, { signal: controller.signal, cache: "no-store" });
    if (res.status === 451 || res.status === 403) {
      binanceBrowserBlocked = true;
      return null;
    }
    if (!res.ok) return null;
    return (await res.json()) as T;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

export async function hydrateSnapshotWithBrowserBinance(
  snapshot: MarketSnapshot
): Promise<MarketSnapshot> {
  if (typeof window === "undefined" || binanceBrowserBlocked) return snapshot;

  const binanceSymbols = ASSET_CATALOG.filter((a) => a.binanceSymbol).map((a) => a.binanceSymbol!);
  if (binanceSymbols.length === 0) return snapshot;

  // Quick probe on BTCUSDT first to detect US geo-block in 1 tiny call
  const probe = await fetchBrowserJson<{
    symbol: string;
    lastPrice: string;
    priceChangePercent: string;
    highPrice: string;
    lowPrice: string;
    quoteVolume: string;
  }>("https://api.binance.com/api/v3/ticker/24hr?symbol=BTCUSDT", 2200);

  if (!probe || !Number(probe.lastPrice)) return snapshot;

  const tickerMap = new Map<
    string,
    { price: number; changePct24h: number; high24h?: number; low24h?: number; volumeUSD?: number }
  >();
  tickerMap.set(probe.symbol, {
    price: Number(probe.lastPrice),
    changePct24h: Number(probe.priceChangePercent) || 0,
    high24h: Number(probe.highPrice) || undefined,
    low24h: Number(probe.lowPrice) || undefined,
    volumeUSD: Number(probe.quoteVolume) || undefined,
  });

  // Fetch all remaining Binance symbols in chunks of 20 (with individual fallback on bad symbol)
  const rest = binanceSymbols.filter((s) => s !== "BTCUSDT");
  const chunks: string[][] = [];
  for (let i = 0; i < rest.length; i += 20) {
    chunks.push(rest.slice(i, i + 20));
  }

  await Promise.allSettled(
    chunks.map(async (chunk) => {
      const encoded = encodeURIComponent(JSON.stringify(chunk));
      const rows = await fetchBrowserJson<
        Array<{
          symbol: string;
          lastPrice: string;
          priceChangePercent: string;
          highPrice: string;
          lowPrice: string;
          quoteVolume: string;
        }>
      >(`https://api.binance.com/api/v3/ticker/24hr?symbols=${encoded}`, 2600);

      if (Array.isArray(rows)) {
        for (const item of rows) {
          const p = Number(item.lastPrice);
          if (Number.isFinite(p) && p > 0) {
            tickerMap.set(item.symbol, {
              price: p,
              changePct24h: Number(item.priceChangePercent) || 0,
              high24h: Number(item.highPrice) || undefined,
              low24h: Number(item.lowPrice) || undefined,
              volumeUSD: Number(item.quoteVolume) || undefined,
            });
          }
        }
      }
    })
  );

  if (tickerMap.size === 0) return snapshot;

  const usdTry = snapshot.fx.usdTry;
  let liveCount = 0;

  const updatedQuotes = snapshot.quotes.map((q) => {
    const asset = ASSET_CATALOG.find((a) => a.symbol === q.symbol);
    const hit = asset?.binanceSymbol ? tickerMap.get(asset.binanceSymbol) : undefined;
    if (!hit) {
      if (q.source === "LIVE") liveCount++;
      return q;
    }

    liveCount++;
    const priceUSD = hit.price;
    const priceTRY = priceUSD * usdTry;
    const halfSpread = q.spreadPct / 200;
    const high24hUSD = hit.high24h ?? priceUSD * 1.02;
    const low24hUSD = hit.low24h ?? priceUSD * 0.98;
    const volUSD = hit.volumeUSD && hit.volumeUSD > 0 ? hit.volumeUSD : q.volume24hUSD;
    const lastSpark = q.sparkline[q.sparkline.length - 1] || 1;
    const sparkline = q.sparkline.map((v) => Math.round(((v / lastSpark) * priceTRY) * 1e6) / 1e6);

    return {
      ...q,
      priceUSD: Math.round(priceUSD * 1e6) / 1e6,
      priceTRY: Math.round(priceTRY * 1e6) / 1e6,
      buyUSD: Math.round(priceUSD * (1 - halfSpread) * 1e6) / 1e6,
      sellUSD: Math.round(priceUSD * (1 + halfSpread) * 1e6) / 1e6,
      buyTRY: Math.round(priceTRY * (1 - halfSpread) * 1e6) / 1e6,
      sellTRY: Math.round(priceTRY * (1 + halfSpread) * 1e6) / 1e6,
      changePct24h: Math.round(hit.changePct24h * 100) / 100,
      high24hUSD: Math.round(high24hUSD * 1e6) / 1e6,
      low24hUSD: Math.round(low24hUSD * 1e6) / 1e6,
      high24hTRY: Math.round(high24hUSD * usdTry * 1e6) / 1e6,
      low24hTRY: Math.round(low24hUSD * usdTry * 1e6) / 1e6,
      volume24hUSD: Math.round(volUSD),
      volume24hTRY: Math.round(volUSD * usdTry),
      sparkline,
      source: "LIVE" as const,
      updatedAt: new Date().toISOString(),
    };
  });

  return {
    ...snapshot,
    quotes: updatedQuotes,
    liveCount,
    mode: liveCount === updatedQuotes.length ? "LIVE" : liveCount > 0 ? "HYBRID" : "SIMULATED",
    updatedAt: new Date().toISOString(),
  };
}

export async function fetchBrowserBinanceCandles(
  binanceSymbol: string,
  timeframe: Timeframe,
  currency: "TRY" | "USD",
  usdTry: number
): Promise<CandlePoint[] | null> {
  const interval = BINANCE_INTERVAL[timeframe];
  const limit = timeframe === "1D" || timeframe === "1W" || timeframe === "1M" ? 1000 : 360;
  const rows = await fetchBrowserJson<Array<Array<string | number>>>(
    `https://api.binance.com/api/v3/klines?symbol=${encodeURIComponent(binanceSymbol)}&interval=${interval}&limit=${limit}`,
    3000
  );
  if (!Array.isArray(rows) || rows.length < 15) return null;

  const parsed: CandlePoint[] = rows
    .map((row) => {
      const ts = Math.floor(Number(row[0]) / 1000);
      const dt = new Date(ts * 1000);
      const yr = dt.getUTCFullYear() + dt.getUTCMonth() / 12;
      const fx = currency === "TRY" ? interpFx(yr, usdTry) : 1;
      return {
        time: ts,
        open: Math.round(Number(row[1]) * fx * 1e6) / 1e6,
        high: Math.round(Number(row[2]) * fx * 1e6) / 1e6,
        low: Math.round(Number(row[3]) * fx * 1e6) / 1e6,
        close: Math.round(Number(row[4]) * fx * 1e6) / 1e6,
        volume: Math.round(Number(row[5]) || 0),
      };
    })
    .filter((c) => Number.isFinite(c.close) && c.close > 0);

  return parsed.length >= 15 ? parsed : null;
}

export async function fetchBrowserBinanceOrderBook(
  binanceSymbol: string,
  symbol: string,
  shortCode: string,
  currency: "TRY" | "USD",
  usdTry: number
): Promise<OrderBookResponse | null> {
  const [depthJson, tradesJson] = await Promise.all([
    fetchBrowserJson<{ asks?: Array<[string, string]>; bids?: Array<[string, string]> }>(
      `https://api.binance.com/api/v3/depth?symbol=${encodeURIComponent(binanceSymbol)}&limit=10`,
      2200
    ),
    fetchBrowserJson<
      Array<{ id: number; price: string; qty: string; time: number; isBuyerMaker: boolean }>
    >(
      `https://api.binance.com/api/v3/trades?symbol=${encodeURIComponent(binanceSymbol)}&limit=14`,
      2200
    ),
  ]);

  const rawAsks = depthJson?.asks ?? [];
  const rawBids = depthJson?.bids ?? [];
  if (rawAsks.length === 0 || rawBids.length === 0) return null;

  const mult = currency === "TRY" ? usdTry : 1;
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
    .reverse();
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

  const trades = Array.isArray(tradesJson)
    ? tradesJson
        .slice(-14)
        .reverse()
        .map((t) => ({
          id: String(t.id),
          price: Number(t.price) * mult,
          qty: Number(t.qty),
          side: (t.isBuyerMaker ? "SELL" : "BUY") as "BUY" | "SELL",
          timeLabel: new Intl.DateTimeFormat("tr-TR", {
            hour: "2-digit",
            minute: "2-digit",
            second: "2-digit",
          }).format(new Date(t.time)),
        }))
    : [];

  return {
    symbol,
    shortCode,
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
}
