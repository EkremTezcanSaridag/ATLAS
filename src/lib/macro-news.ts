import { getMarketSnapshot } from "@/lib/market-data";

export type NewsCategory = "MAKRO" | "ALTIN" | "KRIPTO" | "BORSA";
export type NewsSentiment = "POZITIF" | "NOTR" | "TEMKINLI";

export interface MacroIndicator {
  id: string;
  title: string;
  value: string;
  changeLabel: string;
  trend: "UP" | "DOWN" | "FLAT";
  region: "TR" | "US" | "GLOBAL";
  source: string;
  description: string;
}

export interface EconomicEvent {
  id: string;
  dateLabel: string;
  timeLabel: string;
  country: "TR" | "US" | "EU";
  title: string;
  impact: "YUKSEK" | "ORTA";
  forecast: string;
  previous: string;
}

export interface NewsItem {
  id: string;
  title: string;
  summary: string;
  source: string;
  url: string;
  category: NewsCategory;
  sentiment: NewsSentiment;
  publishedAt: string;
  isLiveRss: boolean;
}

export interface MacroOverviewResponse {
  indicators: MacroIndicator[];
  calendar: EconomicEvent[];
  news: NewsItem[];
  dailyBriefing: {
    headline: string;
    bullets: string[];
    updatedAt: string;
  };
  rssLiveCount: number;
}

let cachedMacroNews: { items: NewsItem[]; liveCount: number; expiresAt: number } | null = null;

function stripCdataAndTags(raw: string): string {
  return raw
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1")
    .replace(/<[^>]+>/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/\s+/g, " ")
    .trim();
}

function classifyCategory(text: string): NewsCategory {
  const lower = text.toLowerCase();
  if (/altın|altin|gümüş|gumus|ons|gold|silver|emtia|kuyumcu|maden/.test(lower)) {
    return "ALTIN";
  }
  if (/bitcoin|btc|eth|kripto|crypto|solana|blockchain|binance|coin/.test(lower)) {
    return "KRIPTO";
  }
  if (/bist|borsa|hisse|nasdaq|s&p|thyao|nvidia|apple|bilanço|endeks/.test(lower)) {
    return "BORSA";
  }
  return "MAKRO";
}

function classifySentiment(text: string): NewsSentiment {
  const lower = text.toLowerCase();
  if (/rekor|yüksel|artış|ralli|güçlü|büyüme|iyimser|kazanç|rally|surge|gain/.test(lower)) {
    return "POZITIF";
  }
  if (/düşüş|gerile|risk|enflasyon baskı|satış|belirsiz|uyarı|drop|fall|fear/.test(lower)) {
    return "TEMKINLI";
  }
  return "NOTR";
}

function parseRssXml(xml: string, sourceName: string): NewsItem[] {
  const items: NewsItem[] = [];
  const itemMatches = xml.match(/<item[\s\S]*?<\/item>/gi) ?? [];

  for (let i = 0; i < Math.min(itemMatches.length, 8); i++) {
    const block = itemMatches[i];
    const titleMatch = block.match(/<title>([\s\S]*?)<\/title>/i);
    const linkMatch = block.match(/<link>([\s\S]*?)<\/link>/i);
    const descMatch = block.match(/<description>([\s\S]*?)<\/description>/i);
    const dateMatch = block.match(/<pubDate>([\s\S]*?)<\/pubDate>/i);

    const title = titleMatch ? stripCdataAndTags(titleMatch[1]) : "";
    if (!title || title.length < 12) continue;

    const summary = descMatch
      ? stripCdataAndTags(descMatch[1]).slice(0, 220)
      : "Güncel finans ve piyasa gelişmeleri.";
    const url = linkMatch ? stripCdataAndTags(linkMatch[1]) : "#";
    const parsedDate = dateMatch ? new Date(stripCdataAndTags(dateMatch[1])) : new Date();
    const publishedAt = Number.isNaN(parsedDate.getTime())
      ? new Date().toISOString()
      : parsedDate.toISOString();

    const fullText = `${title} ${summary}`;
    items.push({
      id: `rss-${sourceName}-${i}-${title.slice(0, 12)}`,
      title,
      summary,
      source: sourceName,
      url,
      category: classifyCategory(fullText),
      sentiment: classifySentiment(fullText),
      publishedAt,
      isLiveRss: true,
    });
  }

  return items;
}

async function fetchRssFeed(url: string, sourceName: string): Promise<NewsItem[]> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 2800);
  try {
    const res = await fetch(url, {
      signal: controller.signal,
      headers: { "User-Agent": "Mozilla/5.0 (compatible; FinWick/1.0)" },
      cache: "no-store",
    });
    if (!res.ok) return [];
    const text = await res.text();
    return parseRssXml(text, sourceName);
  } catch {
    return [];
  } finally {
    clearTimeout(timer);
  }
}

function getCuratedFallbackNews(): NewsItem[] {
  const now = Date.now();
  return [
    {
      id: "curated-1",
      title: "Merkez bankalarının altın talebi küresel ons fiyatını yüksek bölgede tutuyor",
      summary:
        "Küresel rezerv çeşitlendirme eğilimi ve reel faiz beklentileri ons altın ile yurt içi gram altın fiyatlamasında destekleyici zemin oluşturuyor.",
      source: "FinWick Makro Masası",
      url: "https://www.gold.org",
      category: "ALTIN",
      sentiment: "POZITIF",
      publishedAt: new Date(now - 1000 * 60 * 35).toISOString(),
      isLiveRss: false,
    },
    {
      id: "curated-2",
      title: "TCMB Para Politikası Kurulu faiz ve likidite mesajları piyasaların odağında",
      summary:
        "Enflasyon ana eğilimindeki seyir, sıkı para politikası duruşu ve TL mevduat/tahvil getirileri BIST bankacılık ve kur dengesi açısından yakından izleniyor.",
      source: "FinWick Makro Masası",
      url: "https://www.tcmb.gov.tr",
      category: "MAKRO",
      sentiment: "NOTR",
      publishedAt: new Date(now - 1000 * 60 * 80).toISOString(),
      isLiveRss: false,
    },
    {
      id: "curated-3",
      title: "Fed tutanakları öncesi ABD tahvil faizleri ve Dolar Endeksi (DXY) dengeleniyor",
      summary:
        "ABD enflasyon ve istihdam verilerinin ardından FOMC üyelerinin faiz patikasına yönelik yönlendirmeleri riskli varlıklarda yön arayışını belirliyor.",
      source: "FinWick Makro Masası",
      url: "https://www.federalreserve.gov",
      category: "MAKRO",
      sentiment: "TEMKINLI",
      publishedAt: new Date(now - 1000 * 60 * 140).toISOString(),
      isLiveRss: false,
    },
    {
      id: "curated-4",
      title: "Bitcoin ve Ethereum spot ETF girişleri kripto piyasasında likiditeyi artırıyor",
      summary:
        "Kurumsal talep ve zincir üstü borsa rezervlerindeki azalış, BTC başta olmak üzere büyük piyasa değerli kripto varlıklarda volatiliteyi canlı tutuyor.",
      source: "FinWick Kripto Özeti",
      url: "https://coinmarketcap.com",
      category: "KRIPTO",
      sentiment: "POZITIF",
      publishedAt: new Date(now - 1000 * 60 * 195).toISOString(),
      isLiveRss: false,
    },
    {
      id: "curated-5",
      title: "BIST 30'da havacılık ve savunma hisseleri bilanço beklentileriyle öne çıkıyor",
      summary:
        "Yabancı takas oranı ve ihracat ağırlıklı şirketlerin döviz bazlı gelir yapısı, endeks genelinde seçici hisse hareketlerini destekliyor.",
      source: "FinWick Borsa Notu",
      url: "https://www.borsaistanbul.com",
      category: "BORSA",
      sentiment: "POZITIF",
      publishedAt: new Date(now - 1000 * 60 * 260).toISOString(),
      isLiveRss: false,
    },
    {
      id: "curated-6",
      title: "Yapay zekâ veri merkezi yatırımları ABD yarı iletken hisselerini gündemde tutuyor",
      summary:
        "Bulut sağlayıcılarının artan sermaye harcamaları NVIDIA ve büyük teknoloji şirketlerinin kârlılık tahminlerine pozitif yansıyor.",
      source: "FinWick Global",
      url: "https://finance.yahoo.com",
      category: "BORSA",
      sentiment: "POZITIF",
      publishedAt: new Date(now - 1000 * 60 * 320).toISOString(),
      isLiveRss: false,
    },
    {
      id: "curated-7",
      title: "Gümüşte endüstriyel güneş enerjisi talebi altın/gümüş rasyosunu baskılıyor",
      summary:
        "Fotovoltaik panel üretimi ve elektrikli araç bileşenlerinden gelen fiziksel talep, gram ve ons gümüşte orta vadeli görünümü canlı tutuyor.",
      source: "FinWick Emtia Masası",
      url: "https://www.silverinstitute.org",
      category: "ALTIN",
      sentiment: "POZITIF",
      publishedAt: new Date(now - 1000 * 60 * 410).toISOString(),
      isLiveRss: false,
    },
    {
      id: "curated-8",
      title: "Kuyumcularda alış-satış makası yüksek oynaklık günlerinde genişleyebiliyor",
      summary:
        "Kısa vadeli al-sat yerine kademeli birikim yapan yatırımcılar için 24 ayar gram altın ile 22 ayar işçilikli ürünler arasındaki makas farkı kritik önem taşıyor.",
      source: "FinWick Rehber",
      url: "#",
      category: "ALTIN",
      sentiment: "TEMKINLI",
      publishedAt: new Date(now - 1000 * 60 * 520).toISOString(),
      isLiveRss: false,
    },
  ];
}

function buildUpcomingCalendar(): EconomicEvent[] {
  const formatFutureDate = (daysAhead: number) => {
    const d = new Date(Date.now() + daysAhead * 86400000);
    return d.toLocaleDateString("tr-TR", { day: "2-digit", month: "long", weekday: "short" });
  };

  return [
    {
      id: "ev-1",
      dateLabel: formatFutureDate(2),
      timeLabel: "14:00",
      country: "TR",
      title: "TCMB Para Politikası Kurulu (PPK) Faiz Kararı",
      impact: "YUKSEK",
      forecast: "%36,00",
      previous: "%37,50",
    },
    {
      id: "ev-2",
      dateLabel: formatFutureDate(4),
      timeLabel: "15:30",
      country: "US",
      title: "ABD Tüketici Fiyat Endeksi (TÜFE / CPI - Yıllık)",
      impact: "YUKSEK",
      forecast: "%2,6",
      previous: "%2,7",
    },
    {
      id: "ev-3",
      dateLabel: formatFutureDate(7),
      timeLabel: "21:00",
      country: "US",
      title: "Fed FOMC Faiz Kararı ve Powell Basın Toplantısı",
      impact: "YUKSEK",
      forecast: "%3,75",
      previous: "%3,75",
    },
    {
      id: "ev-4",
      dateLabel: formatFutureDate(9),
      timeLabel: "10:00",
      country: "TR",
      title: "TÜİK Aylık & Yıllık Enflasyon (TÜFE) Açıklaması",
      impact: "YUKSEK",
      forecast: "%24,2",
      previous: "%25,4",
    },
    {
      id: "ev-5",
      dateLabel: formatFutureDate(11),
      timeLabel: "15:15",
      country: "EU",
      title: "Avrupa Merkez Bankası (ECB) Faiz Kararı",
      impact: "ORTA",
      forecast: "%2,50",
      previous: "%2,50",
    },
    {
      id: "ev-6",
      dateLabel: formatFutureDate(14),
      timeLabel: "15:30",
      country: "US",
      title: "ABD Tarım Dışı İstihdam (Non-Farm Payrolls)",
      impact: "YUKSEK",
      forecast: "175K",
      previous: "168K",
    },
  ];
}

export async function getMacroOverview(): Promise<MacroOverviewResponse> {
  const snapshot = await getMarketSnapshot();

  const now = Date.now();
  let news: NewsItem[] = [];
  let rssLiveCount = 0;

  if (cachedMacroNews && cachedMacroNews.expiresAt > now) {
    news = cachedMacroNews.items;
    rssLiveCount = cachedMacroNews.liveCount;
  } else {
    const feeds = await Promise.all([
      fetchRssFeed("https://www.bloomberght.com/rss", "BloombergHT"),
      fetchRssFeed("https://tr.investing.com/rss/news.rss", "Investing TR"),
      fetchRssFeed("https://www.coindesk.com/arc/outboundfeeds/rss/", "CoinDesk"),
    ]);
    const liveItems = feeds.flat();
    rssLiveCount = liveItems.length;
    const fallback = getCuratedFallbackNews();

    // Combine live RSS with fallback if fewer than 6 live items arrived
    const combined = liveItems.length >= 6 ? liveItems.slice(0, 14) : [...liveItems, ...fallback].slice(0, 12);
    combined.sort(
      (a, b) => new Date(b.publishedAt).getTime() - new Date(a.publishedAt).getTime()
    );
    news = combined;
    cachedMacroNews = { items: news, liveCount: rssLiveCount, expiresAt: now + 180000 };
  }

  const gramAltin = snapshot.quotes.find((q) => q.symbol === "GRAMALTIN");
  const xau = snapshot.quotes.find((q) => q.symbol === "XAUUSD");
  const btc = snapshot.quotes.find((q) => q.symbol === "BTCUSDT");

  const sortedByMove = [...snapshot.quotes].sort((a, b) => b.changePct24h - a.changePct24h);
  const topGainer = sortedByMove[0];
  const topLoser = sortedByMove[sortedByMove.length - 1];

  const indicators: MacroIndicator[] = [
    {
      id: "tcmb-rate",
      title: "TCMB Politika Faizi",
      value: "%37,50",
      changeLabel: "1 Hafta Repo",
      trend: "FLAT",
      region: "TR",
      source: "TCMB",
      description: "Türkiye Cumhuriyet Merkez Bankası bir hafta vadeli repo ihale faiz oranı.",
    },
    {
      id: "fed-rate",
      title: "Fed Politika Faizi",
      value: "%3,50 - %3,75",
      changeLabel: "FOMC Hedef Aralığı",
      trend: "FLAT",
      region: "US",
      source: "Federal Reserve",
      description: "ABD Merkez Bankası federal fonlama faiz hedef aralığı.",
    },
    {
      id: "tr-cpi",
      title: "Türkiye TÜFE (Yıllık)",
      value: "%25,40",
      changeLabel: "-1,1 puan",
      trend: "DOWN",
      region: "TR",
      source: "TÜİK",
      description: "Yıllık tüketici fiyat endeksi değişimi — reel getiri hesaplamalarının referansı.",
    },
    {
      id: "us-cpi",
      title: "ABD CPI Enflasyon",
      value: "%2,70",
      changeLabel: "-0,1 puan",
      trend: "DOWN",
      region: "US",
      source: "BLS",
      description: "Fed faiz patikası ve ons altın yönü üzerinde en belirleyici ABD verisi.",
    },
    {
      id: "usd-try",
      title: "USD / TRY Kuru",
      value: `${snapshot.fx.usdTry.toFixed(2).replace(".", ",")} ₺`,
      changeLabel: `${snapshot.fx.usdTryChangePct >= 0 ? "+" : ""}%${snapshot.fx.usdTryChangePct.toFixed(2).replace(".", ",")}`,
      trend: snapshot.fx.usdTryChangePct >= 0 ? "UP" : "DOWN",
      region: "TR",
      source: snapshot.mode === "SIMULATED" ? "Hibrit Akış" : "Canlı Kur",
      description: "Yurt içi gram altın, gümüş ve yabancı hisse TL değerlemesinin ana çarpanı.",
    },
    {
      id: "dxy",
      title: "Dolar Endeksi (DXY)",
      value: "103,42",
      changeLabel: "-%0,24",
      trend: "DOWN",
      region: "GLOBAL",
      source: "ICE",
      description: "Doların 6 majör para birimine karşı gücü; altın ve kripto ile genelde ters korelasyonludur.",
    },
    {
      id: "brent",
      title: "Brent Petrol",
      value: "$74,85",
      changeLabel: "+%0,68",
      trend: "UP",
      region: "GLOBAL",
      source: "ICE Brent",
      description: "Küresel enerji maliyetleri ve enflasyon beklentilerinin öncü emtia göstergesi.",
    },
    {
      id: "xau-macro",
      title: "Ons Altın (XAU/USD)",
      value: xau ? `$${xau.priceUSD.toLocaleString("tr-TR", { maximumFractionDigits: 2 })}` : "$4.360",
      changeLabel: xau ? `${xau.changePct24h >= 0 ? "+" : ""}%${xau.changePct24h.toFixed(2).replace(".", ",")}` : "+%0,45",
      trend: (xau?.changePct24h ?? 0) >= 0 ? "UP" : "DOWN",
      region: "GLOBAL",
      source: "Spot Emtia",
      description: "Küresel güvenli liman talebinin ve reel faiz beklentilerinin barometresi.",
    },
  ];

  const dailyBriefing = {
    headline: "Günün Piyasa & Makro Özeti",
    bullets: [
      gramAltin
        ? `Gram altın ${gramAltin.priceTRY.toLocaleString("tr-TR", { maximumFractionDigits: 2 })} ₺ bandında (%${gramAltin.changePct24h.toFixed(2).replace(".", ",")}); ons altın ve USD/TRY dengesi izleniyor.`
        : "Kıymetli madenlerde ons ve kur kaynaklı dengeli seyir sürüyor.",
      btc
        ? `Kripto cephesinde Bitcoin $${btc.priceUSD.toLocaleString("tr-TR", { maximumFractionDigits: 0 })} seviyesinde (%${btc.changePct24h.toFixed(2).replace(".", ",")}) işlem görüyor.`
        : "Kripto piyasasında majör varlıklarda likidite korunuyor.",
      topGainer && topLoser
        ? `Takip edilen varlıklar arasında günün öne çıkan yükseleni ${topGainer.shortCode} (+%${topGainer.changePct24h.toFixed(2).replace(".", ",")}), en çok geri çekileni ${topLoser.shortCode} (%${topLoser.changePct24h.toFixed(2).replace(".", ",")}).`
        : "BIST ve ABD endekslerinde seçici hisse bazlı hareketler izleniyor.",
    ],
    updatedAt: snapshot.updatedAt,
  };

  return {
    indicators,
    calendar: buildUpcomingCalendar(),
    news,
    dailyBriefing,
    rssLiveCount,
  };
}
