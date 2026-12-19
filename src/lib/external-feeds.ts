import {
  FALLBACK_CHFTRY,
  FALLBACK_EURTRY,
  FALLBACK_GBPTRY,
  FALLBACK_USDTRY,
} from "@/lib/assets";

export interface TcmbRateItem {
  code: string;
  nameTR: string;
  unit: number;
  forexBuying: number;
  forexSelling: number;
  banknoteBuying: number | null;
  banknoteSelling: number | null;
}

export interface CryptoGlobalPulse {
  totalMarketCapUSD: number;
  totalVolume24hUSD: number;
  btcDominance: number;
  ethDominance: number;
  marketCapChange24hPct: number;
  activeCryptos: number;
  isLive: boolean;
}

export interface FearGreedExternal {
  value: number;
  classification: string;
  labelTR: string;
  history7d: Array<{ value: number; dateLabel: string }>;
  isLive: boolean;
}

export interface ExternalMarketPulse {
  tcmb: {
    bulletinDate: string;
    isLive: boolean;
    rates: TcmbRateItem[];
  };
  cryptoGlobal: CryptoGlobalPulse;
  fearGreed: FearGreedExternal;
  updatedAt: string;
}

const TCMB_PRIORITY_CODES: Array<{ code: string; nameTR: string; fallbackRate: number; unit: number }> = [
  { code: "USD", nameTR: "ABD Doları", fallbackRate: FALLBACK_USDTRY, unit: 1 },
  { code: "EUR", nameTR: "Euro", fallbackRate: FALLBACK_EURTRY, unit: 1 },
  { code: "GBP", nameTR: "İngiliz Sterlini", fallbackRate: FALLBACK_GBPTRY, unit: 1 },
  { code: "CHF", nameTR: "İsviçre Frangı", fallbackRate: FALLBACK_CHFTRY, unit: 1 },
  { code: "JPY", nameTR: "100 Japon Yeni", fallbackRate: 33.45, unit: 100 },
  { code: "CAD", nameTR: "Kanada Doları", fallbackRate: 36.15, unit: 1 },
  { code: "AUD", nameTR: "Avustralya Doları", fallbackRate: 32.55, unit: 1 },
  { code: "SAR", nameTR: "Suudi Arabistan Riyali", fallbackRate: 13.68, unit: 1 },
  { code: "SEK", nameTR: "İsveç Kronu", fallbackRate: 4.68, unit: 1 },
  { code: "CNY", nameTR: "Çin Yuanı", fallbackRate: 7.09, unit: 1 },
];

let cachedPulse: { data: ExternalMarketPulse; expiresAt: number } | null = null;

async function fetchTextWithTimeout(url: string, timeoutMs = 2800): Promise<string | null> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      signal: controller.signal,
      headers: { "User-Agent": "Mozilla/5.0 (compatible; AtlasFinance/1.3)" },
      cache: "no-store",
    });
    if (!res.ok) return null;
    return await res.text();
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

async function fetchJsonWithTimeout<T>(url: string, timeoutMs = 2800): Promise<T | null> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      signal: controller.signal,
      headers: { Accept: "application/json", "User-Agent": "AtlasFinance/1.3" },
      cache: "no-store",
    });
    if (!res.ok) return null;
    return (await res.json()) as T;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

function extractXmlTag(block: string, tag: string): string {
  const m = block.match(new RegExp(`<${tag}>([\\s\\S]*?)<\\/${tag}>`, "i"));
  return m ? m[1].trim() : "";
}

async function fetchTcmbRates(): Promise<ExternalMarketPulse["tcmb"]> {
  const xml = await fetchTextWithTimeout("https://www.tcmb.gov.tr/kurlar/today.xml", 3000);
  const todayLabel = new Intl.DateTimeFormat("tr-TR", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  }).format(new Date());

  if (xml && xml.includes("<Currency")) {
    const dateAttr = xml.match(/Tarih="([^"]+)"/i)?.[1] ?? todayLabel;
    const blocks = xml.match(/<Currency[\s\S]*?<\/Currency>/gi) ?? [];
    const parsedMap = new Map<string, TcmbRateItem>();

    for (const block of blocks) {
      const codeMatch = block.match(/CurrencyCode="([A-Z]{3})"/i);
      if (!codeMatch) continue;
      const code = codeMatch[1].toUpperCase();
      const unit = Number(extractXmlTag(block, "Unit")) || 1;
      const fb = Number(extractXmlTag(block, "ForexBuying"));
      const fs = Number(extractXmlTag(block, "ForexSelling"));
      const bb = Number(extractXmlTag(block, "BanknoteBuying"));
      const bs = Number(extractXmlTag(block, "BanknoteSelling"));
      if (!Number.isFinite(fb) || fb <= 0) continue;

      const meta = TCMB_PRIORITY_CODES.find((c) => c.code === code);
      const rawName = extractXmlTag(block, "Isim");
      parsedMap.set(code, {
        code,
        nameTR: meta?.nameTR ?? (rawName || code),
        unit,
        forexBuying: fb,
        forexSelling: Number.isFinite(fs) && fs > 0 ? fs : fb * 1.002,
        banknoteBuying: Number.isFinite(bb) && bb > 0 ? bb : null,
        banknoteSelling: Number.isFinite(bs) && bs > 0 ? bs : null,
      });
    }

    const ordered = TCMB_PRIORITY_CODES.map((c) => parsedMap.get(c.code)).filter(
      (x): x is TcmbRateItem => Boolean(x)
    );

    if (ordered.length >= 4) {
      return {
        bulletinDate: dateAttr,
        isLive: true,
        rates: ordered,
      };
    }
  }

  return {
    bulletinDate: todayLabel,
    isLive: false,
    rates: TCMB_PRIORITY_CODES.map((c) => ({
      code: c.code,
      nameTR: c.nameTR,
      unit: c.unit,
      forexBuying: Number((c.fallbackRate * 0.9985).toFixed(4)),
      forexSelling: Number((c.fallbackRate * 1.0015).toFixed(4)),
      banknoteBuying: Number((c.fallbackRate * 0.9975).toFixed(4)),
      banknoteSelling: Number((c.fallbackRate * 1.003).toFixed(4)),
    })),
  };
}

async function fetchCryptoGlobal(): Promise<CryptoGlobalPulse> {
  const json = await fetchJsonWithTimeout<{
    data?: {
      total_market_cap?: { usd?: number };
      total_volume?: { usd?: number };
      market_cap_percentage?: { btc?: number; eth?: number };
      market_cap_change_percentage_24h_usd?: number;
      active_cryptocurrencies?: number;
    };
  }>("https://api.coingecko.com/api/v3/global", 2800);

  const d = json?.data;
  const mcap = d?.total_market_cap?.usd;
  const vol = d?.total_volume?.usd;
  const btcDom = d?.market_cap_percentage?.btc;
  const ethDom = d?.market_cap_percentage?.eth;

  if (mcap && Number.isFinite(mcap) && btcDom && Number.isFinite(btcDom)) {
    return {
      totalMarketCapUSD: mcap,
      totalVolume24hUSD: vol && Number.isFinite(vol) ? vol : mcap * 0.045,
      btcDominance: Math.round(btcDom * 100) / 100,
      ethDominance: ethDom && Number.isFinite(ethDom) ? Math.round(ethDom * 100) / 100 : 12.4,
      marketCapChange24hPct:
        Math.round((d?.market_cap_change_percentage_24h_usd ?? 0) * 100) / 100,
      activeCryptos: d?.active_cryptocurrencies ?? 14800,
      isLive: true,
    };
  }

  return {
    totalMarketCapUSD: 3_380_000_000_000,
    totalVolume24hUSD: 142_000_000_000,
    btcDominance: 57.4,
    ethDominance: 12.8,
    marketCapChange24hPct: 1.45,
    activeCryptos: 15200,
    isLive: false,
  };
}

function classifyFearGreedTR(value: number): string {
  if (value <= 24) return "Aşırı Korku";
  if (value <= 44) return "Korku";
  if (value <= 55) return "Nötr";
  if (value <= 74) return "Açgözlülük";
  return "Aşırı Açgözlülük";
}

async function fetchExternalFearGreed(): Promise<FearGreedExternal> {
  const json = await fetchJsonWithTimeout<{
    data?: Array<{
      value: string;
      value_classification: string;
      timestamp: string;
    }>;
  }>("https://api.alternative.me/fng/?limit=7", 2800);

  const arr = json?.data;
  if (Array.isArray(arr) && arr.length > 0) {
    const latest = arr[0];
    const val = Math.max(0, Math.min(100, Number(latest.value) || 50));
    const history7d = arr
      .slice(0, 7)
      .reverse()
      .map((item) => {
        const ts = Number(item.timestamp) * 1000;
        const d = Number.isFinite(ts) ? new Date(ts) : new Date();
        return {
          value: Number(item.value) || 50,
          dateLabel: new Intl.DateTimeFormat("tr-TR", {
            day: "2-digit",
            month: "short",
          }).format(d),
        };
      });

    return {
      value: val,
      classification: latest.value_classification || "Neutral",
      labelTR: classifyFearGreedTR(val),
      history7d,
      isLive: true,
    };
  }

  return {
    value: 58,
    classification: "Greed",
    labelTR: "Açgözlülük",
    history7d: [
      { value: 52, dateLabel: "6g" },
      { value: 55, dateLabel: "5g" },
      { value: 54, dateLabel: "4g" },
      { value: 57, dateLabel: "3g" },
      { value: 60, dateLabel: "2g" },
      { value: 56, dateLabel: "Dün" },
      { value: 58, dateLabel: "Bugün" },
    ],
    isLive: false,
  };
}

export async function getExternalMarketPulse(): Promise<ExternalMarketPulse> {
  const now = Date.now();
  if (cachedPulse && cachedPulse.expiresAt > now) {
    return cachedPulse.data;
  }

  const [tcmb, cryptoGlobal, fearGreed] = await Promise.all([
    fetchTcmbRates(),
    fetchCryptoGlobal(),
    fetchExternalFearGreed(),
  ]);

  const data: ExternalMarketPulse = {
    tcmb,
    cryptoGlobal,
    fearGreed,
    updatedAt: new Date().toISOString(),
  };

  cachedPulse = {
    data,
    expiresAt: now + 300_000, // 5 min cache
  };
  return data;
}
