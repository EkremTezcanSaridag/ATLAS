import {
  ASSET_CATALOG,
  AssetCategory,
  AssetDefinition,
  FALLBACK_EURTRY,
  FALLBACK_USDTRY,
  FALLBACK_XAGUSD,
  FALLBACK_XAUUSD,
  TROY_OUNCE_GRAMS,
  getAssetBySymbol,
} from "@/lib/assets";

export type Timeframe = "15m" | "1H" | "4H" | "1D" | "1W";

export interface MarketQuote {
  symbol: string;
  shortCode: string;
  name: string;
  category: AssetCategory;
  nativeCurrency: "TRY" | "USD";
  unit: string;
  priceTRY: number;
  priceUSD: number;
  buyTRY: number;
  sellTRY: number;
  buyUSD: number;
  sellUSD: number;
  spreadPct: number;
  changePct24h: number;
  high24hTRY: number;
  low24hTRY: number;
  high24hUSD: number;
  low24hUSD: number;
  sparkline: number[];
  source: "LIVE" | "SIMULATED";
  description: string;
  updatedAt: string;
}

export interface MarketSnapshot {
  quotes: MarketQuote[];
  fx: {
    usdTry: number;
    eurTry: number;
    usdTryChangePct: number;
    eurTryChangePct: number;
  };
  mode: "LIVE" | "HYBRID" | "SIMULATED";
  liveCount: number;
  updatedAt: string;
}

export interface CandlePoint {
  time: number; // Unix timestamp in seconds
  open: number;
  high: number;
  low: number;
  close: number;
  volume: number;
}

// Deterministic pseudo-random helper for consistent simulation
function hashString(str: string): number {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0) / 4294967295;
}

function seededNoise(seed: number): number {
  const x = Math.sin(seed * 12.9898 + 78.233) * 43758.5453;
  return x - Math.floor(x);
}

// Live smooth drift so simulated prices gently tick every few seconds
function computeSimulatedDrift(symbol: string, volatility: number): {
  multiplier: number;
  changePct24h: number;
  sparkline: number[];
} {
  const seed = hashString(symbol) * 1000;
  const bucket = Math.floor(Date.now() / 4000); // ticks every 4 seconds
  const slowWave = Math.sin(bucket * 0.015 + seed) * volatility * 1.1;
  const fastWave = Math.sin(bucket * 0.27 + seed * 3.1) * volatility * 0.14;
  const microJitter = (seededNoise(bucket + seed) - 0.5) * volatility * 0.12;

  const multiplier = 1 + slowWave + fastWave + microJitter;
  const rawChangePct = (slowWave * 0.85 + Math.cos(seed) * volatility * 0.65) * 100;
  const changePct24h = Math.round(rawChangePct * 100) / 100;

  const sparkline: number[] = [];
  let walk = 1.0;
  for (let i = 0; i < 28; i++) {
    const stepSeed = seed * 13.7 + Math.floor(bucket / 12) + i * 2.13;
    const n1 = seededNoise(stepSeed) - 0.5;
    const n2 = seededNoise(stepSeed * 3.7 + 19.1) - 0.5;
    const drift = (rawChangePct / 100) / 28;
    const step = (n1 * 0.7 + n2 * 0.5) * volatility * 0.55 + drift;
    walk = Math.max(0.75, walk * (1 + step));
    sparkline.push(walk);
  }

  return { multiplier, changePct24h, sparkline };
}

interface RawLiveTicker {
  price: number;
  changePct24h: number;
  high24h?: number;
  low24h?: number;
}

let cachedSnapshot: { data: MarketSnapshot; expiresAt: number } | null = null;
const candleCache = new Map<string, { data: CandlePoint[]; source: "LIVE" | "SIMULATED"; expiresAt: number }>();

async function fetchWithTimeout(url: string, timeoutMs = 2800): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, {
      signal: controller.signal,
      headers: {
        "User-Agent": "Mozilla/5.0 (compatible; FinWick/1.0)",
        Accept: "application/json",
      },
      cache: "no-store",
    });
  } finally {
    clearTimeout(timer);
  }
}

async function fetchBinanceTickers(): Promise<Map<string, RawLiveTicker>> {
  const result = new Map<string, RawLiveTicker>();
  const symbols = ASSET_CATALOG.filter((a) => a.binanceSymbol).map((a) => a.binanceSymbol!);
  if (symbols.length === 0) return result;

  try {
    const encoded = encodeURIComponent(JSON.stringify(symbols));
    const res = await fetchWithTimeout(
      `https://api.binance.com/api/v3/ticker/24hr?symbols=${encoded}`,
      2800
    );
    if (!res.ok) return result;
    const json = (await res.json()) as Array<{
      symbol: string;
      lastPrice: string;
      priceChangePercent: string;
      highPrice: string;
      lowPrice: string;
    }>;

    for (const item of json) {
      const price = Number(item.lastPrice);
      if (Number.isFinite(price) && price > 0) {
        result.set(item.symbol, {
          price,
          changePct24h: Number(item.priceChangePercent) || 0,
          high24h: Number(item.highPrice) || undefined,
          low24h: Number(item.lowPrice) || undefined,
        });
      }
    }
  } catch {
    // Graceful fallback handled by caller
  }
  return result;
}

async function fetchYahooSingle(yahooSymbol: string): Promise<RawLiveTicker | null> {
  try {
    const res = await fetchWithTimeout(
      `https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(yahooSymbol)}?range=1d&interval=15m`,
      2600
    );
    if (!res.ok) return null;
    const json = (await res.json()) as {
      chart?: {
        result?: Array<{
          meta?: {
            regularMarketPrice?: number;
            chartPreviousClose?: number;
            previousClose?: number;
            regularMarketDayHigh?: number;
            regularMarketDayLow?: number;
          };
        }>;
      };
    };
    const meta = json?.chart?.result?.[0]?.meta;
    const price = meta?.regularMarketPrice;
    if (!price || !Number.isFinite(price)) return null;

    const prev = meta?.chartPreviousClose ?? meta?.previousClose ?? price;
    const changePct24h = prev > 0 ? ((price - prev) / prev) * 100 : 0;

    return {
      price,
      changePct24h: Math.round(changePct24h * 100) / 100,
      high24h: meta?.regularMarketDayHigh,
      low24h: meta?.regularMarketDayLow,
    };
  } catch {
    return null;
  }
}

async function fetchYahooTickers(): Promise<Map<string, RawLiveTicker>> {
  const result = new Map<string, RawLiveTicker>();
  const symbols = [
    "USDTRY=X",
    "EURTRY=X",
    ...ASSET_CATALOG.filter((a) => a.yahooSymbol && !a.binanceSymbol).map((a) => a.yahooSymbol!),
  ];

  // Probe USDTRY first; if unreachable (e.g. offline sandbox), skip all remaining calls immediately
  const probe = await fetchYahooSingle("USDTRY=X");
  if (!probe) return result;
  result.set("USDTRY=X", probe);

  const rest = symbols.filter((s) => s !== "USDTRY=X");
  const settled = await Promise.allSettled(
    rest.map(async (sym) => ({ sym, data: await fetchYahooSingle(sym) }))
  );
  for (const item of settled) {
    if (item.status === "fulfilled" && item.value.data) {
      result.set(item.value.sym, item.value.data);
    }
  }
  return result;
}

export async function getMarketSnapshot(forceRefresh = false): Promise<MarketSnapshot> {
  const now = Date.now();
  if (!forceRefresh && cachedSnapshot && cachedSnapshot.expiresAt > now) {
    return cachedSnapshot.data;
  }

  // Fetch Binance and Yahoo in parallel
  const [binanceMap, yahooMap] = await Promise.all([
    fetchBinanceTickers(),
    fetchYahooTickers(),
  ]);

  const usdTryLive = yahooMap.get("USDTRY=X");
  const eurTryLive = yahooMap.get("EURTRY=X");
  const usdDrift = computeSimulatedDrift("USDTRY", 0.003);
  const eurDrift = computeSimulatedDrift("EURTRY", 0.0035);

  const usdTry = usdTryLive ? usdTryLive.price : round2(FALLBACK_USDTRY * usdDrift.multiplier);
  const eurTry = eurTryLive ? eurTryLive.price : round2(FALLBACK_EURTRY * eurDrift.multiplier);
  const usdTryChangePct = usdTryLive ? usdTryLive.changePct24h : usdDrift.changePct24h;
  const eurTryChangePct = eurTryLive ? eurTryLive.changePct24h : eurDrift.changePct24h;

  // Determine live/fallback XAUUSD & XAGUSD first so Turkish gold & silver derive accurately
  const xauLive = yahooMap.get("GC=F") ?? binanceMap.get("PAXGUSDT");
  const xauDrift = computeSimulatedDrift("XAUUSD", 0.01);
  const xauPriceUSD = xauLive ? xauLive.price : round2(FALLBACK_XAUUSD * xauDrift.multiplier);
  const xauChangePct = xauLive ? xauLive.changePct24h : xauDrift.changePct24h;
  const xauSource: "LIVE" | "SIMULATED" = xauLive ? "LIVE" : "SIMULATED";

  const xagLive = yahooMap.get("SI=F");
  const xagDrift = computeSimulatedDrift("XAGUSD", 0.019);
  const xagPriceUSD = xagLive ? xagLive.price : round2(FALLBACK_XAGUSD * xagDrift.multiplier);
  const xagChangePct = xagLive ? xagLive.changePct24h : xagDrift.changePct24h;
  const xagSource: "LIVE" | "SIMULATED" = xagLive ? "LIVE" : "SIMULATED";

  const gramGoldTRY = (xauPriceUSD / TROY_OUNCE_GRAMS) * usdTry;
  const gramSilverTRY = (xagPriceUSD / TROY_OUNCE_GRAMS) * usdTry;

  const updatedAt = new Date().toISOString();
  let liveCount = 0;

  const quotes: MarketQuote[] = ASSET_CATALOG.map((asset: AssetDefinition) => {
    const sim = computeSimulatedDrift(asset.symbol, asset.volatility);
    let priceNative = asset.basePriceNative * sim.multiplier;
    let changePct24h = sim.changePct24h;
    let highNative: number | undefined;
    let lowNative: number | undefined;
    let source: "LIVE" | "SIMULATED" = "SIMULATED";

    if (asset.derivedFromGoldGram) {
      priceNative = gramGoldTRY * asset.derivedFromGoldGram;
      changePct24h = round2(xauChangePct + usdTryChangePct * 0.75);
      source = xauSource === "LIVE" && usdTryLive ? "LIVE" : "SIMULATED";
    } else if (asset.derivedFromSilverGram) {
      priceNative = gramSilverTRY;
      changePct24h = round2(xagChangePct + usdTryChangePct * 0.75);
      source = xagSource === "LIVE" && usdTryLive ? "LIVE" : "SIMULATED";
    } else if (asset.symbol === "XAUUSD") {
      priceNative = xauPriceUSD;
      changePct24h = xauChangePct;
      highNative = xauLive?.high24h;
      lowNative = xauLive?.low24h;
      source = xauSource;
    } else if (asset.symbol === "XAGUSD") {
      priceNative = xagPriceUSD;
      changePct24h = xagChangePct;
      highNative = xagLive?.high24h;
      lowNative = xagLive?.low24h;
      source = xagSource;
    } else {
      const binanceHit = asset.binanceSymbol ? binanceMap.get(asset.binanceSymbol) : undefined;
      const yahooHit = asset.yahooSymbol ? yahooMap.get(asset.yahooSymbol) : undefined;
      const hit = binanceHit ?? yahooHit;
      if (hit) {
        priceNative = hit.price;
        changePct24h = hit.changePct24h;
        highNative = hit.high24h;
        lowNative = hit.low24h;
        source = "LIVE";
      }
    }

    if (source === "LIVE") liveCount++;

    const priceTRY = asset.nativeCurrency === "TRY" ? priceNative : priceNative * usdTry;
    const priceUSD = asset.nativeCurrency === "USD" ? priceNative : priceNative / usdTry;

    const halfSpread = asset.spreadPct / 200;
    const buyTRY = priceTRY * (1 - halfSpread);
    const sellTRY = priceTRY * (1 + halfSpread);
    const buyUSD = priceUSD * (1 - halfSpread);
    const sellUSD = priceUSD * (1 + halfSpread);

    const estHighNative = highNative ?? priceNative * (1 + asset.volatility * 0.9);
    const estLowNative = lowNative ?? priceNative * (1 - asset.volatility * 0.85);
    const high24hTRY = asset.nativeCurrency === "TRY" ? estHighNative : estHighNative * usdTry;
    const low24hTRY = asset.nativeCurrency === "TRY" ? estLowNative : estLowNative * usdTry;
    const high24hUSD = asset.nativeCurrency === "USD" ? estHighNative : estHighNative / usdTry;
    const low24hUSD = asset.nativeCurrency === "USD" ? estLowNative : estLowNative / usdTry;

    // Scale sparkline around final priceTRY so shapes look natural
    const lastSpark = sim.sparkline[sim.sparkline.length - 1] || 1;
    const sparkline = sim.sparkline.map((v) => round4((v / lastSpark) * priceTRY));

    return {
      symbol: asset.symbol,
      shortCode: asset.shortCode,
      name: asset.name,
      category: asset.category,
      nativeCurrency: asset.nativeCurrency,
      unit: asset.unit,
      priceTRY: round4(priceTRY),
      priceUSD: round4(priceUSD),
      buyTRY: round4(buyTRY),
      sellTRY: round4(sellTRY),
      buyUSD: round4(buyUSD),
      sellUSD: round4(sellUSD),
      spreadPct: asset.spreadPct,
      changePct24h: round2(changePct24h),
      high24hTRY: round4(high24hTRY),
      low24hTRY: round4(low24hTRY),
      high24hUSD: round4(high24hUSD),
      low24hUSD: round4(low24hUSD),
      sparkline,
      source,
      description: asset.description,
      updatedAt,
    };
  });

  const mode: "LIVE" | "HYBRID" | "SIMULATED" =
    liveCount === quotes.length ? "LIVE" : liveCount > 0 ? "HYBRID" : "SIMULATED";

  const snapshot: MarketSnapshot = {
    quotes,
    fx: {
      usdTry: round4(usdTry),
      eurTry: round4(eurTry),
      usdTryChangePct: round2(usdTryChangePct),
      eurTryChangePct: round2(eurTryChangePct),
    },
    mode,
    liveCount,
    updatedAt,
  };

  // Cache for 8 seconds so polling ticks stay responsive without hammering upstream
  cachedSnapshot = { data: snapshot, expiresAt: now + 8000 };
  return snapshot;
}

const TF_SECONDS: Record<Timeframe, number> = {
  "15m": 15 * 60,
  "1H": 60 * 60,
  "4H": 4 * 60 * 60,
  "1D": 24 * 60 * 60,
  "1W": 7 * 24 * 60 * 60,
};

const BINANCE_TF: Record<Timeframe, string> = {
  "15m": "15m",
  "1H": "1h",
  "4H": "4h",
  "1D": "1d",
  "1W": "1w",
};

const YAHOO_TF: Record<Timeframe, { range: string; interval: string }> = {
  "15m": { range: "5d", interval: "15m" },
  "1H": { range: "1mo", interval: "60m" },
  "4H": { range: "3mo", interval: "60m" },
  "1D": { range: "1y", interval: "1d" },
  "1W": { range: "5y", interval: "1wk" },
};

function generateRealisticCandles(
  symbol: string,
  timeframe: Timeframe,
  targetClose: number,
  volatility: number,
  count = 160
): CandlePoint[] {
  const stepSec = TF_SECONDS[timeframe];
  const nowSec = Math.floor(Date.now() / 1000);
  const alignedEnd = Math.floor(nowSec / stepSec) * stepSec;
  const seedBase = hashString(`${symbol}:${timeframe}`) * 5000;

  // Scale volatility by timeframe relative to 1D
  const tfScale = Math.sqrt(stepSec / 86400);
  const barVol = Math.max(0.0025, volatility * tfScale * 0.85);

  // Build normalized random walk backward/forward then anchor exact final close to targetClose
  const rawCloses: number[] = [100];
  for (let i = 1; i < count; i++) {
    const r1 = seededNoise(seedBase + i * 1.37) - 0.49;
    const r2 = seededNoise(seedBase + i * 7.91) - 0.5;
    const trend = Math.sin((i / count) * Math.PI * 2.4 + seedBase) * barVol * 0.28;
    const ret = (r1 + r2 * 0.6) * barVol * 1.45 + trend;
    const next = Math.max(20, rawCloses[i - 1] * (1 + ret));
    rawCloses.push(next);
  }

  const scaleFactor = targetClose / rawCloses[rawCloses.length - 1];
  const candles: CandlePoint[] = [];

  for (let i = 0; i < count; i++) {
    const time = alignedEnd - (count - 1 - i) * stepSec;
    const close = rawCloses[i] * scaleFactor;
    const open = i === 0 ? close * (1 - barVol * 0.2) : rawCloses[i - 1] * scaleFactor;
    const wickUp = Math.abs(seededNoise(seedBase + i * 3.31)) * barVol * 0.75;
    const wickDown = Math.abs(seededNoise(seedBase + i * 5.77)) * barVol * 0.75;
    const high = Math.max(open, close) * (1 + wickUp);
    const low = Math.min(open, close) * (1 - wickDown);
    const bodyMove = Math.abs(close - open) / Math.max(open, 0.0001);
    const baseVol = 1200 + seededNoise(seedBase + i * 11.1) * 4500;
    const volume = Math.round(baseVol * (1 + (bodyMove / barVol) * 1.6));

    candles.push({
      time,
      open: round4(open),
      high: round4(high),
      low: round4(low),
      close: round4(close),
      volume,
    });
  }

  return candles;
}

export async function getAssetCandles(
  symbol: string,
  timeframe: Timeframe = "1D",
  currency: "TRY" | "USD" = "TRY"
): Promise<{
  quote: MarketQuote;
  candles: CandlePoint[];
  source: "LIVE" | "SIMULATED";
  currency: "TRY" | "USD";
}> {
  const snapshot = await getMarketSnapshot();
  const asset = getAssetBySymbol(symbol) ?? ASSET_CATALOG[0];
  const quote =
    snapshot.quotes.find((q) => q.symbol === asset.symbol) ?? snapshot.quotes[0];

  const cacheKey = `${asset.symbol}:${timeframe}:${currency}`;
  const now = Date.now();
  const cached = candleCache.get(cacheKey);
  if (cached && cached.expiresAt > now) {
    return { quote, candles: cached.data, source: cached.source, currency };
  }

  const usdTry = snapshot.fx.usdTry;
  let liveCandles: CandlePoint[] | null = null;

  // 1. Try Binance Klines for crypto (or PAXG for gold proxy)
  if (asset.binanceSymbol) {
    try {
      const interval = BINANCE_TF[timeframe];
      const res = await fetchWithTimeout(
        `https://api.binance.com/api/v3/klines?symbol=${asset.binanceSymbol}&interval=${interval}&limit=160`,
        2800
      );
      if (res.ok) {
        const rows = (await res.json()) as Array<Array<string | number>>;
        const mult = currency === "TRY" ? usdTry : 1;
        const parsed: CandlePoint[] = rows
          .map((row) => ({
            time: Math.floor(Number(row[0]) / 1000),
            open: round4(Number(row[1]) * mult),
            high: round4(Number(row[2]) * mult),
            low: round4(Number(row[3]) * mult),
            close: round4(Number(row[4]) * mult),
            volume: Math.round(Number(row[5]) || 0),
          }))
          .filter((c) => Number.isFinite(c.close) && c.close > 0);
        if (parsed.length > 20) {
          liveCandles = parsed;
        }
      }
    } catch {
      // fallback below
    }
  }

  // 2. Try Yahoo Finance candles for stocks & metals
  const yahooSym = asset.yahooSymbol ?? (asset.derivedFromGoldGram ? "GC=F" : asset.derivedFromSilverGram ? "SI=F" : undefined);
  if (!liveCandles && yahooSym) {
    try {
      const { range, interval } = YAHOO_TF[timeframe];
      const res = await fetchWithTimeout(
        `https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(yahooSym)}?range=${range}&interval=${interval}`,
        2800
      );
      if (res.ok) {
        const json = (await res.json()) as {
          chart?: {
            result?: Array<{
              timestamp?: number[];
              indicators?: {
                quote?: Array<{
                  open?: Array<number | null>;
                  high?: Array<number | null>;
                  low?: Array<number | null>;
                  close?: Array<number | null>;
                  volume?: Array<number | null>;
                }>;
              };
            }>;
          };
        };
        const r = json?.chart?.result?.[0];
        const ts = r?.timestamp ?? [];
        const q = r?.indicators?.quote?.[0];
        if (q && ts.length > 20) {
          let factor = 1;
          if (asset.derivedFromGoldGram) {
            // Yahoo GC=F is USD/oz -> convert to gram TRY or USD
            factor =
              (asset.derivedFromGoldGram / TROY_OUNCE_GRAMS) *
              (currency === "TRY" ? usdTry : 1);
          } else if (asset.derivedFromSilverGram) {
            factor = (1 / TROY_OUNCE_GRAMS) * (currency === "TRY" ? usdTry : 1);
          } else if (asset.nativeCurrency === "TRY" && currency === "USD") {
            factor = 1 / usdTry;
          } else if (asset.nativeCurrency === "USD" && currency === "TRY") {
            factor = usdTry;
          }

          const seen = new Set<number>();
          const parsed: CandlePoint[] = [];
          for (let i = 0; i < ts.length; i++) {
            const o = q.open?.[i];
            const h = q.high?.[i];
            const l = q.low?.[i];
            const c = q.close?.[i];
            if (o == null || h == null || l == null || c == null) continue;
            if (seen.has(ts[i])) continue;
            seen.add(ts[i]);
            parsed.push({
              time: ts[i],
              open: round4(o * factor),
              high: round4(h * factor),
              low: round4(l * factor),
              close: round4(c * factor),
              volume: Math.round(q.volume?.[i] ?? 0),
            });
          }
          if (parsed.length > 20) {
            liveCandles = parsed;
          }
        }
      }
    } catch {
      // fallback below
    }
  }

  const targetClose = currency === "TRY" ? quote.priceTRY : quote.priceUSD;
  const candles =
    liveCandles ??
    generateRealisticCandles(asset.symbol, timeframe, targetClose, asset.volatility, 160);
  const source: "LIVE" | "SIMULATED" = liveCandles ? "LIVE" : "SIMULATED";

  candleCache.set(cacheKey, { data: candles, source, expiresAt: now + 45000 });
  return { quote, candles, source, currency };
}

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

function round4(n: number): number {
  return Math.round(n * 10000) / 10000;
}
