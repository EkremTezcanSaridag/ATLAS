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

export type Timeframe = "15m" | "1H" | "4H" | "1D" | "1W" | "1M";
export type HistoryRange = "3M" | "1Y" | "3Y" | "5Y" | "10Y" | "MAX";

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

// Historical yearly anchor multipliers (relative to current 2026 price = 1.0)
// Allows realistic 10–16 year back-history (2010 -> 2026) even when offline/simulated
const HISTORICAL_PROFILES: Record<string, Array<[number, number]>> = {
  // Turkish TRY Gold / Metals (reflects both global gold + USD/TRY secular trend)
  METAL_TRY: [
    [2010, 0.011],
    [2012, 0.016],
    [2014, 0.015],
    [2016, 0.022],
    [2018, 0.036],
    [2019, 0.048],
    [2020, 0.075],
    [2021, 0.130],
    [2022, 0.182],
    [2023, 0.325],
    [2024, 0.495],
    [2025, 0.780],
    [2026, 1.000],
  ],
  // Global USD Gold / Silver / Platinum
  METAL_USD: [
    [2010, 0.28],
    [2012, 0.38],
    [2015, 0.26],
    [2018, 0.29],
    [2019, 0.34],
    [2020, 0.43],
    [2021, 0.41],
    [2022, 0.42],
    [2023, 0.47],
    [2024, 0.62],
    [2025, 0.84],
    [2026, 1.00],
  ],
  // Crypto (realistic multi-cycle bull/bear structure from 2015 -> 2026)
  CRYPTO: [
    [2015, 0.004],
    [2017, 0.145],
    [2018, 0.038],
    [2019, 0.074],
    [2020, 0.295],
    [2021, 0.560],
    [2022, 0.175],
    [2023, 0.430],
    [2024, 0.780],
    [2025, 0.910],
    [2026, 1.000],
  ],
  // BIST TRY equities (secular inflation + post-2021 rally)
  BIST: [
    [2010, 0.018],
    [2013, 0.026],
    [2016, 0.032],
    [2018, 0.045],
    [2020, 0.068],
    [2021, 0.115],
    [2022, 0.340],
    [2023, 0.560],
    [2024, 0.740],
    [2025, 0.880],
    [2026, 1.000],
  ],
  // US Tech / Large-Cap equities (USD)
  US_STOCK: [
    [2010, 0.06],
    [2013, 0.11],
    [2016, 0.18],
    [2018, 0.27],
    [2019, 0.34],
    [2020, 0.49],
    [2021, 0.64],
    [2022, 0.46],
    [2023, 0.68],
    [2024, 0.84],
    [2025, 0.93],
    [2026, 1.00],
  ],
};

// USD/TRY historical anchor for converting TRY <-> USD candles accurately in simulation
const USDTRY_ANCHORS: Array<[number, number]> = [
  [2010, 1.52],
  [2012, 1.80],
  [2014, 2.20],
  [2016, 3.05],
  [2018, 5.25],
  [2019, 5.95],
  [2020, 7.45],
  [2021, 13.30],
  [2022, 18.70],
  [2023, 29.50],
  [2024, 35.30],
  [2025, 39.60],
  [2026, FALLBACK_USDTRY],
];

function interpolateProfile(anchors: Array<[number, number]>, yearFloat: number): number {
  if (yearFloat <= anchors[0][0]) return anchors[0][1];
  const last = anchors[anchors.length - 1];
  if (yearFloat >= last[0]) return last[1];

  for (let i = 0; i < anchors.length - 1; i++) {
    const [y0, v0] = anchors[i];
    const [y1, v1] = anchors[i + 1];
    if (yearFloat >= y0 && yearFloat <= y1) {
      const t = (yearFloat - y0) / (y1 - y0);
      // Exponential interpolation feels natural for multi-year financial compounding
      if (v0 > 0 && v1 > 0) {
        return v0 * Math.pow(v1 / v0, t);
      }
      return v0 + (v1 - v0) * t;
    }
  }
  return last[1];
}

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

function computeSimulatedDrift(symbol: string, volatility: number): {
  multiplier: number;
  changePct24h: number;
  sparkline: number[];
} {
  const seed = hashString(symbol) * 1000;
  const bucket = Math.floor(Date.now() / 4000);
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
    const drift = rawChangePct / 100 / 28;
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

export const marketDiagnostics = {
  lastFetchMs: 0,
  cacheHits: 0,
  cacheMisses: 0,
  lastMode: "SIMULATED" as "LIVE" | "HYBRID" | "SIMULATED",
  lastLiveCount: 0,
  lastUpdatedAt: new Date().toISOString(),
};

let cachedSnapshot: { data: MarketSnapshot; expiresAt: number } | null = null;
const candleCache = new Map<
  string,
  { data: CandlePoint[]; source: "LIVE" | "SIMULATED"; expiresAt: number }
>();

async function fetchWithTimeout(url: string, timeoutMs = 2800): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, {
      signal: controller.signal,
      headers: {
        "User-Agent": "Mozilla/5.0 (compatible; AtlasFinance/1.2)",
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
    // fallback handled gracefully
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
  if (typeof window !== "undefined") return result; // Avoid browser CORS errors in static mode
  const symbols = [
    "USDTRY=X",
    "EURTRY=X",
    ...ASSET_CATALOG.filter((a) => a.yahooSymbol && !a.binanceSymbol).map((a) => a.yahooSymbol!),
  ];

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
    marketDiagnostics.cacheHits++;
    return cachedSnapshot.data;
  }

  marketDiagnostics.cacheMisses++;
  const t0 = Date.now();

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

  marketDiagnostics.lastFetchMs = Date.now() - t0;
  marketDiagnostics.lastMode = mode;
  marketDiagnostics.lastLiveCount = liveCount;
  marketDiagnostics.lastUpdatedAt = updatedAt;

  cachedSnapshot = { data: snapshot, expiresAt: now + 8000 };
  return snapshot;
}

const TF_SECONDS: Record<Timeframe, number> = {
  "15m": 15 * 60,
  "1H": 60 * 60,
  "4H": 4 * 60 * 60,
  "1D": 24 * 60 * 60,
  "1W": 7 * 24 * 60 * 60,
  "1M": 30 * 24 * 60 * 60,
};

const BINANCE_TF: Record<Timeframe, string> = {
  "15m": "15m",
  "1H": "1h",
  "4H": "4h",
  "1D": "1d",
  "1W": "1w",
  "1M": "1M",
};

const RANGE_DAYS: Record<HistoryRange, number> = {
  "3M": 95,
  "1Y": 365,
  "3Y": 365 * 3,
  "5Y": 365 * 5,
  "10Y": 365 * 10,
  MAX: 365 * 16, // Back to 2010!
};

function resolveYahooParams(
  timeframe: Timeframe,
  range: HistoryRange
): { range: string; interval: string } {
  if (timeframe === "15m") return { range: "5d", interval: "15m" };
  if (timeframe === "1H") return { range: "2mo", interval: "60m" };
  if (timeframe === "4H") return { range: "6mo", interval: "60m" };
  if (timeframe === "1M") {
    return { range: range === "3M" || range === "1Y" ? "5y" : "max", interval: "1mo" };
  }
  if (timeframe === "1W") {
    const r = range === "3M" || range === "1Y" ? "3y" : range === "3Y" ? "5y" : range === "5Y" ? "5y" : range === "10Y" ? "10y" : "max";
    return { range: r, interval: "1wk" };
  }
  // 1D
  const rMap: Record<HistoryRange, string> = {
    "3M": "3mo",
    "1Y": "1y",
    "3Y": "5y",
    "5Y": "5y",
    "10Y": "10y",
    MAX: "max",
  };
  return { range: rMap[range], interval: "1d" };
}

function getProfileForAsset(asset: AssetDefinition, currency: "TRY" | "USD"): Array<[number, number]> {
  if (asset.category === "CRYPTO") {
    if (currency === "TRY") {
      // Combine Crypto USD curve with USD/TRY historical curve
      return HISTORICAL_PROFILES.CRYPTO.map(([yr, mult]) => {
        const fxAtYr = interpolateProfile(USDTRY_ANCHORS, yr);
        const fxRatio = fxAtYr / FALLBACK_USDTRY;
        return [yr, mult * fxRatio];
      });
    }
    return HISTORICAL_PROFILES.CRYPTO;
  }

  if (asset.category === "METAL") {
    return currency === "TRY" ? HISTORICAL_PROFILES.METAL_TRY : HISTORICAL_PROFILES.METAL_USD;
  }

  if (asset.category === "BIST") {
    if (currency === "USD") {
      return HISTORICAL_PROFILES.BIST.map(([yr, mult]) => {
        const fxAtYr = interpolateProfile(USDTRY_ANCHORS, yr);
        return [yr, mult / (fxAtYr / FALLBACK_USDTRY)];
      });
    }
    return HISTORICAL_PROFILES.BIST;
  }

  // US_STOCK
  if (currency === "TRY") {
    return HISTORICAL_PROFILES.US_STOCK.map(([yr, mult]) => {
      const fxAtYr = interpolateProfile(USDTRY_ANCHORS, yr);
      return [yr, mult * (fxAtYr / FALLBACK_USDTRY)];
    });
  }
  return HISTORICAL_PROFILES.US_STOCK;
}

function generateDeepHistoricalCandles(
  asset: AssetDefinition,
  timeframe: Timeframe,
  range: HistoryRange,
  currency: "TRY" | "USD",
  targetClose: number
): CandlePoint[] {
  const stepSec = TF_SECONDS[timeframe];
  const nowSec = Math.floor(Date.now() / 1000);
  const alignedEnd = Math.floor(nowSec / stepSec) * stepSec;

  // Determine bar count based on requested range and timeframe (capped cleanly for fast rendering)
  const desiredDays = RANGE_DAYS[range];
  let count: number;
  if (timeframe === "15m") count = 240;
  else if (timeframe === "1H") count = 320;
  else if (timeframe === "4H") count = 420;
  else if (timeframe === "1D") count = Math.min(2600, Math.max(90, Math.round(desiredDays)));
  else if (timeframe === "1W") count = Math.min(840, Math.max(80, Math.round(desiredDays / 7)));
  else count = Math.min(200, Math.max(36, Math.round(desiredDays / 30))); // 1M -> up to 16 years!

  // Crypto didn't trade before 2015 in most retail markets
  const minEpoch = asset.category === "CRYPTO"
    ? Math.floor(new Date("2015-01-01T00:00:00Z").getTime() / 1000)
    : Math.floor(new Date("2010-01-01T00:00:00Z").getTime() / 1000);

  const maxPossibleBars = Math.max(24, Math.floor((alignedEnd - minEpoch) / stepSec));
  count = Math.min(count, maxPossibleBars);

  const profile = getProfileForAsset(asset, currency);
  const seedBase = hashString(`${asset.symbol}:${timeframe}:hist`) * 9000;
  const tfScale = Math.sqrt(stepSec / 86400);
  const barVol = Math.max(0.003, Math.min(0.11, asset.volatility * tfScale * 0.85));

  // First build stationary mean-reverting cyclical noise so prices fluctuate organically AROUND the historical anchor curve
  const noiseCurve: number[] = [];
  let dev = 0;
  for (let i = 0; i < count; i++) {
    const r1 = seededNoise(seedBase + i * 1.73) - 0.5;
    const r2 = seededNoise(seedBase + i * 5.29 + 17) - 0.5;
    const shock = (r1 * 0.75 + r2 * 0.45) * barVol * 2.1;
    // Ornstein-Uhlenbeck mean reversion keeps multi-year trajectory faithful to historical anchors
    dev = dev * 0.94 + shock;
    dev = Math.max(-0.28, Math.min(0.28, dev));
    noiseCurve.push(dev);
  }
  const endDev = noiseCurve[count - 1];

  const rawCloses: number[] = [];
  const timestamps: number[] = [];

  for (let i = 0; i < count; i++) {
    const time = alignedEnd - (count - 1 - i) * stepSec;
    timestamps.push(time);
    const dt = new Date(time * 1000);
    const yearFloat = dt.getUTCFullYear() + dt.getUTCMonth() / 12 + dt.getUTCDate() / 365;
    const anchorMult = interpolateProfile(profile, yearFloat);
    const adjustedDev = noiseCurve[i] - endDev * (i / Math.max(1, count - 1));
    rawCloses.push(Math.max(0.0001, anchorMult * Math.exp(adjustedDev)));
  }

  const scaleFactor = targetClose / rawCloses[rawCloses.length - 1];
  const candles: CandlePoint[] = [];

  for (let i = 0; i < count; i++) {
    const time = timestamps[i];
    const close = rawCloses[i] * scaleFactor;
    const open = i === 0 ? close * (1 - barVol * 0.18) : rawCloses[i - 1] * scaleFactor;
    const wickUp = Math.abs(seededNoise(seedBase + i * 3.31)) * barVol * 0.78;
    const wickDown = Math.abs(seededNoise(seedBase + i * 6.17)) * barVol * 0.78;
    const high = Math.max(open, close) * (1 + wickUp);
    const low = Math.min(open, close) * (1 - wickDown);
    const bodyMove = Math.abs(close - open) / Math.max(open, 0.0001);
    const baseVol = 1500 + seededNoise(seedBase + i * 11.3) * 5200;
    const volume = Math.round(baseVol * (1 + (bodyMove / Math.max(barVol, 0.001)) * 1.4));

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
  currency: "TRY" | "USD" = "TRY",
  range: HistoryRange = "5Y"
): Promise<{
  quote: MarketQuote;
  candles: CandlePoint[];
  source: "LIVE" | "SIMULATED";
  currency: "TRY" | "USD";
  timeframe: Timeframe;
  range: HistoryRange;
}> {
  const snapshot = await getMarketSnapshot();
  const asset = getAssetBySymbol(symbol) ?? ASSET_CATALOG[0];
  const quote =
    snapshot.quotes.find((q) => q.symbol === asset.symbol) ?? snapshot.quotes[0];

  const cacheKey = `${asset.symbol}:${timeframe}:${currency}:${range}`;
  const now = Date.now();
  const cached = candleCache.get(cacheKey);
  if (cached && cached.expiresAt > now) {
    return { quote, candles: cached.data, source: cached.source, currency, timeframe, range };
  }

  const usdTry = snapshot.fx.usdTry;
  let liveCandles: CandlePoint[] | null = null;

  // 1. Try Binance Klines (up to 1000 bars — covers 2017->2026 on 1W/1M and ~3Y on 1D)
  if (asset.binanceSymbol) {
    try {
      const interval = BINANCE_TF[timeframe];
      const limit = timeframe === "1D" || timeframe === "1W" || timeframe === "1M" ? 1000 : 300;
      const res = await fetchWithTimeout(
        `https://api.binance.com/api/v3/klines?symbol=${asset.binanceSymbol}&interval=${interval}&limit=${limit}`,
        3000
      );
      if (res.ok) {
        const rows = (await res.json()) as Array<Array<string | number>>;
        const parsed: CandlePoint[] = rows
          .map((row) => {
            const ts = Math.floor(Number(row[0]) / 1000);
            const dt = new Date(ts * 1000);
            const yr = dt.getUTCFullYear() + dt.getUTCMonth() / 12;
            const fxMult =
              currency === "TRY"
                ? Math.min(usdTry, interpolateProfile(USDTRY_ANCHORS, yr) * (usdTry / FALLBACK_USDTRY))
                : 1;
            return {
              time: ts,
              open: round4(Number(row[1]) * fxMult),
              high: round4(Number(row[2]) * fxMult),
              low: round4(Number(row[3]) * fxMult),
              close: round4(Number(row[4]) * fxMult),
              volume: Math.round(Number(row[5]) || 0),
            };
          })
          .filter((c) => Number.isFinite(c.close) && c.close > 0);
        if (parsed.length > 20) {
          liveCandles = parsed;
        }
      }
    } catch {
      // fallback below
    }
  }

  // 2. Try Yahoo Finance deep historical range (up to 10y / max -> 2005-2026!)
  const yahooSym =
    asset.yahooSymbol ??
    (asset.derivedFromGoldGram ? "GC=F" : asset.derivedFromSilverGram ? "SI=F" : undefined);

  if (!liveCandles && yahooSym && typeof window === "undefined") {
    try {
      const { range: yRange, interval: yInterval } = resolveYahooParams(timeframe, range);
      const res = await fetchWithTimeout(
        `https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(yahooSym)}?range=${yRange}&interval=${yInterval}`,
        3200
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

            const dt = new Date(ts[i] * 1000);
            const yr = dt.getUTCFullYear() + dt.getUTCMonth() / 12;
            const histFx = interpolateProfile(USDTRY_ANCHORS, yr) * (usdTry / FALLBACK_USDTRY);

            let factor = 1;
            if (asset.derivedFromGoldGram) {
              factor =
                (asset.derivedFromGoldGram / TROY_OUNCE_GRAMS) *
                (currency === "TRY" ? histFx : 1);
            } else if (asset.derivedFromSilverGram) {
              factor = (1 / TROY_OUNCE_GRAMS) * (currency === "TRY" ? histFx : 1);
            } else if (asset.nativeCurrency === "TRY" && currency === "USD") {
              factor = 1 / histFx;
            } else if (asset.nativeCurrency === "USD" && currency === "TRY") {
              factor = histFx;
            }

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
    generateDeepHistoricalCandles(asset, timeframe, range, currency, targetClose);
  const source: "LIVE" | "SIMULATED" = liveCandles ? "LIVE" : "SIMULATED";

  candleCache.set(cacheKey, { data: candles, source, expiresAt: now + 60000 });
  return { quote, candles, source, currency, timeframe, range };
}

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

function round4(n: number): number {
  return Math.round(n * 10000) / 10000;
}
