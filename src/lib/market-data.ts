import {
  ASSET_CATALOG,
  AssetCategory,
  AssetDefinition,
  FALLBACK_CHFTRY,
  FALLBACK_EURTRY,
  FALLBACK_EURUSD,
  FALLBACK_GBPTRY,
  FALLBACK_USDTRY,
  FALLBACK_XAGUSD,
  FALLBACK_XAUUSD,
  TROY_OUNCE_GRAMS,
  getAssetBySymbol,
} from "@/lib/assets";

export type Timeframe = "1m" | "5m" | "15m" | "1H" | "4H" | "1D" | "1W" | "1M";
export type HistoryRange = "3M" | "1Y" | "3Y" | "5Y" | "10Y" | "MAX";

export interface MarketQuote {
  symbol: string;
  shortCode: string;
  name: string;
  category: AssetCategory;
  sector: string;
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
  high52wTRY: number;
  low52wTRY: number;
  high52wUSD: number;
  low52wUSD: number;
  volume24hUSD: number;
  volume24hTRY: number;
  marketCapUSD?: number;
  marketCapTRY?: number;
  peRatio?: number;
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
    gbpTry: number;
    chfTry: number;
    eurUsd: number;
    usdTryChangePct: number;
    eurTryChangePct: number;
  };
  mode: "LIVE" | "HYBRID" | "SIMULATED";
  liveCount: number;
  updatedAt: string;
}

export interface CandlePoint {
  time: number;
  open: number;
  high: number;
  low: number;
  close: number;
  volume: number;
}

const HISTORICAL_PROFILES: Record<string, Array<[number, number]>> = {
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
  INDEX_USD: [
    [2010, 0.19],
    [2013, 0.29],
    [2016, 0.36],
    [2018, 0.45],
    [2020, 0.59],
    [2021, 0.76],
    [2022, 0.64],
    [2023, 0.79],
    [2024, 0.91],
    [2025, 0.96],
    [2026, 1.00],
  ],
};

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
      if (v0 > 0 && v1 > 0) return v0 * Math.pow(v1 / v0, t);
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
  volumeUSD?: number;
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
let cachedCoinGeckoTickers: { data: Map<string, RawLiveTicker>; expiresAt: number } | null = null;
const candleCache = new Map<
  string,
  { data: CandlePoint[]; source: "LIVE" | "SIMULATED"; expiresAt: number }
>();

// US-friendly server-side crypto price feed (1 call = top 250 cryptos live!)
async function fetchCoinGeckoTickers(): Promise<Map<string, RawLiveTicker>> {
  const now = Date.now();
  if (cachedCoinGeckoTickers && cachedCoinGeckoTickers.expiresAt > now) {
    return cachedCoinGeckoTickers.data;
  }
  const result = new Map<string, RawLiveTicker>();
  try {
    const res = await fetchWithTimeout(
      "https://api.coingecko.com/api/v3/coins/markets?vs_currency=usd&order=market_cap_desc&per_page=250&page=1&sparkline=false",
      3200
    );
    if (!res.ok) return result;
    const rows = (await res.json()) as Array<{
      symbol?: string;
      current_price?: number;
      price_change_percentage_24h?: number;
      high_24h?: number;
      low_24h?: number;
      total_volume?: number;
    }>;
    if (Array.isArray(rows)) {
      for (const row of rows) {
        const sym = row.symbol?.toUpperCase();
        const price = row.current_price;
        if (!sym || !price || !Number.isFinite(price) || price <= 0) continue;
        const pair = `${sym}USDT`;
        if (!result.has(pair)) {
          result.set(pair, {
            price,
            changePct24h: Math.round((row.price_change_percentage_24h ?? 0) * 100) / 100,
            high24h: row.high_24h && Number.isFinite(row.high_24h) ? row.high_24h : undefined,
            low24h: row.low_24h && Number.isFinite(row.low_24h) ? row.low_24h : undefined,
            volumeUSD: row.total_volume && Number.isFinite(row.total_volume) ? row.total_volume : undefined,
          });
        }
      }
    }
    if (result.size > 0) {
      cachedCoinGeckoTickers = { data: result, expiresAt: now + 60_000 };
    }
  } catch {
    // Graceful fallback
  }
  return result;
}

async function fetchWithTimeout(url: string, timeoutMs = 3000): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, {
      signal: controller.signal,
      headers: { Accept: "application/json" },
      cache: "no-store",
    });
  } finally {
    clearTimeout(timer);
  }
}

// Chunked Binance Public API fetch (works in BOTH browser CORS and server!)
async function fetchBinanceTickers(): Promise<Map<string, RawLiveTicker>> {
  const result = new Map<string, RawLiveTicker>();
  const symbols = ASSET_CATALOG.filter((a) => a.binanceSymbol).map((a) => a.binanceSymbol!);
  if (symbols.length === 0) return result;

  const chunks: string[][] = [];
  for (let i = 0; i < symbols.length; i += 10) {
    chunks.push(symbols.slice(i, i + 10));
  }

  const settled = await Promise.allSettled(
    chunks.map(async (chunk) => {
      const encoded = encodeURIComponent(JSON.stringify(chunk));
      const res = await fetchWithTimeout(
        `https://api.binance.com/api/v3/ticker/24hr?symbols=${encoded}`,
        3200
      );
      if (res.ok) {
        return (await res.json()) as Array<{
          symbol: string;
          lastPrice: string;
          priceChangePercent: string;
          highPrice: string;
          lowPrice: string;
          quoteVolume: string;
        }>;
      }
      // If one symbol in a batch is invalid/delisted, retry valid ones individually
      const indiv = await Promise.allSettled(
        chunk.map(async (sym) => {
          const r = await fetchWithTimeout(
            `https://api.binance.com/api/v3/ticker/24hr?symbol=${encodeURIComponent(sym)}`,
            2000
          );
          if (!r.ok) return null;
          return (await r.json()) as {
            symbol: string;
            lastPrice: string;
            priceChangePercent: string;
            highPrice: string;
            lowPrice: string;
            quoteVolume: string;
          };
        })
      );
      return indiv
        .map((x) => (x.status === "fulfilled" ? x.value : null))
        .filter((x): x is NonNullable<typeof x> => Boolean(x));
    })
  );

  for (const s of settled) {
    if (s.status !== "fulfilled") continue;
    for (const item of s.value) {
      const price = Number(item.lastPrice);
      if (Number.isFinite(price) && price > 0) {
        result.set(item.symbol, {
          price,
          changePct24h: Number(item.priceChangePercent) || 0,
          high24h: Number(item.highPrice) || undefined,
          low24h: Number(item.lowPrice) || undefined,
          volumeUSD: Number(item.quoteVolume) || undefined,
        });
      }
    }
  }
  return result;
}

// Free CORS-enabled live FX rates (works on BOTH GitHub Pages browser & server!)
async function fetchLiveFxRates(): Promise<{
  usdTry?: number;
  eurTry?: number;
  gbpTry?: number;
  chfTry?: number;
  eurUsd?: number;
  extraTRY?: Record<string, number>;
} | null> {
  try {
    const res = await fetchWithTimeout("https://open.er-api.com/v6/latest/USD", 2800);
    if (!res.ok) return null;
    const json = (await res.json()) as { rates?: Record<string, number> };
    const r = json?.rates;
    if (!r || !r.TRY || !r.EUR) return null;
    const extraTRY: Record<string, number> = {};
    if (r.JPY) extraTRY.JPYTRY = (r.TRY / r.JPY) * 100;
    if (r.CAD) extraTRY.CADTRY = r.TRY / r.CAD;
    if (r.AUD) extraTRY.AUDTRY = r.TRY / r.AUD;
    if (r.SAR) extraTRY.SARTRY = r.TRY / r.SAR;
    if (r.SEK) extraTRY.SEKTRY = r.TRY / r.SEK;
    return {
      usdTry: r.TRY,
      eurTry: r.TRY / r.EUR,
      gbpTry: r.GBP ? r.TRY / r.GBP : undefined,
      chfTry: r.CHF ? r.TRY / r.CHF : undefined,
      eurUsd: 1 / r.EUR,
      extraTRY,
    };
  } catch {
    return null;
  }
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
            regularMarketVolume?: number;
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

  const probe = await fetchYahooSingle("USDTRY=X");
  if (!probe) return result;
  result.set("USDTRY=X", probe);

  const priorityCryptoYahoo = ASSET_CATALOG.filter(
    (a) => a.category === "CRYPTO" && a.yahooSymbol
  ).map((a) => a.yahooSymbol!);

  const nonCryptoYahoo = ASSET_CATALOG.filter(
    (a) => a.yahooSymbol && !a.binanceSymbol && a.yahooSymbol !== "USDTRY=X"
  ).map((a) => a.yahooSymbol!);

  // Put top crypto Yahoo pairs (BTC-USD, ETH-USD, SOL-USD, etc.) FIRST so they NEVER miss the budget on Vercel US
  const symbols = Array.from(new Set([...priorityCryptoYahoo, ...nonCryptoYahoo]));

  // Controlled batching with a 3.8s total budget so /api/markets always stays fast
  const deadline = Date.now() + 3800;
  const BATCH_SIZE = 55;
  for (let i = 0; i < symbols.length; i += BATCH_SIZE) {
    if (Date.now() > deadline) break;
    const batch = symbols.slice(i, i + BATCH_SIZE);
    const settled = await Promise.allSettled(
      batch.map(async (sym) => ({ sym, data: await fetchYahooSingle(sym) }))
    );
    for (const item of settled) {
      if (item.status === "fulfilled" && item.value.data) {
        result.set(item.value.sym, item.value.data);
      }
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

  const [binanceMap, coinGeckoMap, yahooMap, openFx] = await Promise.all([
    fetchBinanceTickers(),
    fetchCoinGeckoTickers(),
    fetchYahooTickers(),
    fetchLiveFxRates(),
  ]);

  const usdDrift = computeSimulatedDrift("USDTRY", 0.003);
  const eurDrift = computeSimulatedDrift("EURTRY", 0.0035);
  const gbpDrift = computeSimulatedDrift("GBPTRY", 0.004);
  const chfDrift = computeSimulatedDrift("CHFTRY", 0.0035);
  const eurUsdDrift = computeSimulatedDrift("EURUSD", 0.003);

  const usdTryLive = yahooMap.get("USDTRY=X")?.price ?? openFx?.usdTry;
  const eurTryLive = yahooMap.get("EURTRY=X")?.price ?? openFx?.eurTry;
  const gbpTryLive = yahooMap.get("GBPTRY=X")?.price ?? openFx?.gbpTry;
  const chfTryLive = yahooMap.get("CHFTRY=X")?.price ?? openFx?.chfTry;
  const eurUsdLive = yahooMap.get("EURUSD=X")?.price ?? openFx?.eurUsd;

  const usdTry = usdTryLive ?? round4(FALLBACK_USDTRY * usdDrift.multiplier);
  const eurTry = eurTryLive ?? round4(FALLBACK_EURTRY * eurDrift.multiplier);
  const gbpTry = gbpTryLive ?? round4(FALLBACK_GBPTRY * gbpDrift.multiplier);
  const chfTry = chfTryLive ?? round4(FALLBACK_CHFTRY * chfDrift.multiplier);
  const eurUsd = eurUsdLive ?? round4(FALLBACK_EURUSD * eurUsdDrift.multiplier);

  const usdTryChangePct = yahooMap.get("USDTRY=X")?.changePct24h ?? usdDrift.changePct24h;
  const eurTryChangePct = yahooMap.get("EURTRY=X")?.changePct24h ?? eurDrift.changePct24h;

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
    let volume24hUSD = asset.baseVolume24hUSD * (0.85 + seededNoise(hashString(asset.symbol) * 55) * 0.35);
    let source: "LIVE" | "SIMULATED" = "SIMULATED";

    if (asset.fxCode) {
      if (asset.fxCode === "USDTRY") {
        priceNative = usdTry;
        changePct24h = usdTryChangePct;
        source = usdTryLive ? "LIVE" : "SIMULATED";
      } else if (asset.fxCode === "EURTRY") {
        priceNative = eurTry;
        changePct24h = eurTryChangePct;
        source = eurTryLive ? "LIVE" : "SIMULATED";
      } else if (asset.fxCode === "GBPTRY") {
        priceNative = gbpTry;
        changePct24h = yahooMap.get("GBPTRY=X")?.changePct24h ?? gbpDrift.changePct24h;
        source = gbpTryLive ? "LIVE" : "SIMULATED";
      } else if (asset.fxCode === "CHFTRY") {
        priceNative = chfTry;
        changePct24h = yahooMap.get("CHFTRY=X")?.changePct24h ?? chfDrift.changePct24h;
        source = chfTryLive ? "LIVE" : "SIMULATED";
      } else if (asset.fxCode === "EURUSD") {
        priceNative = eurUsd;
        changePct24h = yahooMap.get("EURUSD=X")?.changePct24h ?? eurUsdDrift.changePct24h;
        source = eurUsdLive ? "LIVE" : "SIMULATED";
      }
    } else if (asset.derivedFromGoldGram) {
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
    } else if (openFx?.extraTRY && openFx.extraTRY[asset.symbol]) {
      priceNative = round4(openFx.extraTRY[asset.symbol]);
      changePct24h = usdTryChangePct;
      source = "LIVE";
    } else {
      const binanceHit = asset.binanceSymbol ? binanceMap.get(asset.binanceSymbol) : undefined;
      const coinGeckoHit = asset.binanceSymbol ? coinGeckoMap.get(asset.binanceSymbol) : undefined;
      const yahooHit = asset.yahooSymbol ? yahooMap.get(asset.yahooSymbol) : undefined;
      const hit = binanceHit ?? coinGeckoHit ?? yahooHit;
      if (hit) {
        priceNative = hit.price;
        changePct24h = hit.changePct24h;
        highNative = hit.high24h;
        lowNative = hit.low24h;
        if (hit.volumeUSD && hit.volumeUSD > 0) volume24hUSD = hit.volumeUSD;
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

    // 52-week realistic band around current price
    const spanUp = Math.min(0.45, Math.max(0.08, asset.volatility * 11));
    const spanDown = Math.min(0.55, Math.max(0.12, asset.volatility * 14));
    const high52wTRY = priceTRY * (1 + spanUp);
    const low52wTRY = priceTRY * (1 - spanDown);
    const high52wUSD = priceUSD * (1 + spanUp);
    const low52wUSD = priceUSD * (1 - spanDown);

    const lastSpark = sim.sparkline[sim.sparkline.length - 1] || 1;
    const sparkline = sim.sparkline.map((v) => round6((v / lastSpark) * priceTRY));

    return {
      symbol: asset.symbol,
      shortCode: asset.shortCode,
      name: asset.name,
      category: asset.category,
      sector: asset.sector,
      nativeCurrency: asset.nativeCurrency,
      unit: asset.unit,
      priceTRY: round6(priceTRY),
      priceUSD: round6(priceUSD),
      buyTRY: round6(buyTRY),
      sellTRY: round6(sellTRY),
      buyUSD: round6(buyUSD),
      sellUSD: round6(sellUSD),
      spreadPct: asset.spreadPct,
      changePct24h: round2(changePct24h),
      high24hTRY: round6(high24hTRY),
      low24hTRY: round6(low24hTRY),
      high24hUSD: round6(high24hUSD),
      low24hUSD: round6(low24hUSD),
      high52wTRY: round6(high52wTRY),
      low52wTRY: round6(low52wTRY),
      high52wUSD: round6(high52wUSD),
      low52wUSD: round6(low52wUSD),
      volume24hUSD: Math.round(volume24hUSD),
      volume24hTRY: Math.round(volume24hUSD * usdTry),
      marketCapUSD: asset.marketCapUSD,
      marketCapTRY: asset.marketCapUSD ? Math.round(asset.marketCapUSD * usdTry) : undefined,
      peRatio: asset.peRatio,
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
      gbpTry: round4(gbpTry),
      chfTry: round4(chfTry),
      eurUsd: round4(eurUsd),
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
  "1m": 60,
  "5m": 5 * 60,
  "15m": 15 * 60,
  "1H": 60 * 60,
  "4H": 4 * 60 * 60,
  "1D": 24 * 60 * 60,
  "1W": 7 * 24 * 60 * 60,
  "1M": 30 * 24 * 60 * 60,
};

const BINANCE_TF: Record<Timeframe, string> = {
  "1m": "1m",
  "5m": "5m",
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
  MAX: 365 * 16,
};

function resolveYahooParams(
  timeframe: Timeframe,
  range: HistoryRange
): { range: string; interval: string } {
  if (timeframe === "1m") return { range: "1d", interval: "1m" };
  if (timeframe === "5m") return { range: "5d", interval: "5m" };
  if (timeframe === "15m") return { range: "5d", interval: "15m" };
  if (timeframe === "1H") return { range: "2mo", interval: "60m" };
  if (timeframe === "4H") return { range: "6mo", interval: "60m" };
  if (timeframe === "1M") {
    return { range: range === "3M" || range === "1Y" ? "5y" : "max", interval: "1mo" };
  }
  if (timeframe === "1W") {
    const r =
      range === "3M" || range === "1Y"
        ? "3y"
        : range === "3Y" || range === "5Y"
          ? "5y"
          : range === "10Y"
            ? "10y"
            : "max";
    return { range: r, interval: "1wk" };
  }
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

function getProfileForAsset(
  asset: AssetDefinition,
  currency: "TRY" | "USD"
): Array<[number, number]> {
  if (asset.category === "INDEX_FX") {
    if (asset.fxCode === "EURUSD") {
      return [
        [2010, 1.24],
        [2013, 1.23],
        [2016, 1.03],
        [2018, 1.09],
        [2020, 1.06],
        [2022, 0.97],
        [2024, 1.0],
        [2026, 1.0],
      ];
    }
    if (asset.fxCode) {
      return USDTRY_ANCHORS.map(([yr, fx]) => [yr, fx / FALLBACK_USDTRY]);
    }
    if (asset.nativeCurrency === "TRY") {
      return HISTORICAL_PROFILES.BIST;
    }
    return HISTORICAL_PROFILES.INDEX_USD;
  }

  if (asset.category === "CRYPTO") {
    if (currency === "TRY") {
      return HISTORICAL_PROFILES.CRYPTO.map(([yr, mult]) => {
        const fxAtYr = interpolateProfile(USDTRY_ANCHORS, yr);
        return [yr, mult * (fxAtYr / FALLBACK_USDTRY)];
      });
    }
    return HISTORICAL_PROFILES.CRYPTO;
  }

  if (asset.category === "METAL") {
    return currency === "TRY" ? HISTORICAL_PROFILES.METAL_TRY : HISTORICAL_PROFILES.METAL_USD;
  }

  if (asset.category === "BIST" || (asset.category === "ETF_FUND" && asset.nativeCurrency === "TRY")) {
    if (currency === "USD") {
      return HISTORICAL_PROFILES.BIST.map(([yr, mult]) => {
        const fxAtYr = interpolateProfile(USDTRY_ANCHORS, yr);
        return [yr, mult / (fxAtYr / FALLBACK_USDTRY)];
      });
    }
    return HISTORICAL_PROFILES.BIST;
  }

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

  const desiredDays = RANGE_DAYS[range];
  let count: number;
  if (timeframe === "1m") count = 240;
  else if (timeframe === "5m") count = 240;
  else if (timeframe === "15m") count = 240;
  else if (timeframe === "1H") count = 320;
  else if (timeframe === "4H") count = 420;
  else if (timeframe === "1D") count = Math.min(2600, Math.max(90, Math.round(desiredDays)));
  else if (timeframe === "1W") count = Math.min(840, Math.max(80, Math.round(desiredDays / 7)));
  else count = Math.min(200, Math.max(36, Math.round(desiredDays / 30)));

  const minEpoch =
    asset.category === "CRYPTO"
      ? Math.floor(new Date("2015-01-01T00:00:00Z").getTime() / 1000)
      : Math.floor(new Date("2010-01-01T00:00:00Z").getTime() / 1000);

  const maxPossibleBars = Math.max(24, Math.floor((alignedEnd - minEpoch) / stepSec));
  count = Math.min(count, maxPossibleBars);

  const profile = getProfileForAsset(asset, currency);
  const seedBase = hashString(`${asset.symbol}:${timeframe}:hist`) * 9000;
  const tfScale = Math.sqrt(stepSec / 86400);
  const barVol = Math.max(0.003, Math.min(0.11, asset.volatility * tfScale * 0.85));

  const noiseCurve: number[] = [];
  let dev = 0;
  for (let i = 0; i < count; i++) {
    const r1 = seededNoise(seedBase + i * 1.73) - 0.5;
    const r2 = seededNoise(seedBase + i * 5.29 + 17) - 0.5;
    const shock = (r1 * 0.75 + r2 * 0.45) * barVol * 2.1;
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
    rawCloses.push(Math.max(1e-8, anchorMult * Math.exp(adjustedDev)));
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
    const bodyMove = Math.abs(close - open) / Math.max(open, 1e-8);
    const baseVol = 1500 + seededNoise(seedBase + i * 11.3) * 5200;
    const volume = Math.round(baseVol * (1 + (bodyMove / Math.max(barVol, 0.001)) * 1.4));

    candles.push({
      time,
      open: round6(open),
      high: round6(high),
      low: round6(low),
      close: round6(close),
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
              open: round6(Number(row[1]) * fxMult),
              high: round6(Number(row[2]) * fxMult),
              low: round6(Number(row[3]) * fxMult),
              close: round6(Number(row[4]) * fxMult),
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

  const yahooSym =
    asset.yahooSymbol ??
    (asset.category === "CRYPTO"
      ? `${asset.shortCode}-USD`
      : asset.derivedFromGoldGram
        ? "GC=F"
        : asset.derivedFromSilverGram
          ? "SI=F"
          : undefined);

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

            const nowSec = Math.floor(Date.now() / 1000);
            const dt = new Date(ts[i] * 1000);
            const yr = dt.getUTCFullYear() + dt.getUTCMonth() / 12;
            const histFx =
              nowSec - ts[i] < 90 * 86400
                ? usdTry
                : interpolateProfile(USDTRY_ANCHORS, yr) * (usdTry / FALLBACK_USDTRY);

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
              open: round6(o * factor),
              high: round6(h * factor),
              low: round6(l * factor),
              close: round6(c * factor),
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

function round6(n: number): number {
  return Math.round(n * 1000000) / 1000000;
}
