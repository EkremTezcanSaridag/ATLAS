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
    .replace(/&#(\d+);/g, (_, dec) => String.fromCharCode(Number(dec)))
    .replace(/&#x([0-9a-f]+);/gi, (_, hex) => String.fromCharCode(parseInt(hex, 16)))
    .replace(/&amp;/g, "&")
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&nbsp;/g, " ")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/\s+/g, " ")
    .trim();
}

function classifyCategory(text: string): NewsCategory {
  const lower = text.toLowerCase();
  if (/(?:gram|ons|çeyrek|spot|cumhuriyet)?\s*altın(?:\s+(?:fiyat|ons|gram|rekor|piyasa|yatırım|rezerv|yüksel|düş|ralli|talep)|da\s+(?:tarihi|rekor|yüksel|düş|fiyat))|gümüş|gumus|\bons\b|\bgold\b|\bsilver\b|emtia|kuyumcu|maden|petrol|brent/.test(lower)) {
    return "ALTIN";
  }
  if (/bitcoin|\bbtc\b|\beth\b|ethereum|kripto|crypto|solana|blockchain|binance|altcoin|dogecoin|ripple|\bxrp\b/.test(lower)) {
    return "KRIPTO";
  }
  if (/\bbist\b|borsa|hisse|nasdaq|s&p|thyao|nvidia|apple|bilanço|endeks|temettü|halka arz/.test(lower)) {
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
    const contentMatch = block.match(/<content:encoded>([\s\S]*?)<\/content:encoded>/i);
    const dateMatch = block.match(/<pubDate>([\s\S]*?)<\/pubDate>/i);

    const title = titleMatch ? stripCdataAndTags(titleMatch[1]) : "";
    if (!title || title.length < 12) continue;

    const rawDesc = descMatch ? stripCdataAndTags(descMatch[1]) : "";
    const rawContent = contentMatch ? stripCdataAndTags(contentMatch[1]) : "";
    const bestText = rawDesc.length >= 30 ? rawDesc : rawContent.length >= 30 ? rawContent : "";
    const summary = bestText
      ? bestText.slice(0, 260)
      : `${sourceName} son dakika haberi — detaylı AI özeti ve piyasa etkisi için habere tıklayın.`;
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
      headers: { "User-Agent": "Mozilla/5.0 (compatible; AtlasFinance/1.2)" },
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
      source: "Atlas Makro Masası",
      url: "https://www.gold.org",
      category: "ALTIN",
      sentiment: "POZITIF",
      publishedAt: new Date(now - 1000 * 60 * 25).toISOString(),
      isLiveRss: false,
    },
    {
      id: "curated-2",
      title: "TCMB Para Politikası Kurulu faiz ve likidite mesajları piyasaların odağında",
      summary:
        "Enflasyon ana eğilimindeki seyir, sıkı para politikası duruşu ve TL mevduat/tahvil getirileri BIST bankacılık ve kur dengesi açısından yakından izleniyor.",
      source: "Atlas Makro Masası",
      url: "https://www.tcmb.gov.tr",
      category: "MAKRO",
      sentiment: "NOTR",
      publishedAt: new Date(now - 1000 * 60 * 65).toISOString(),
      isLiveRss: false,
    },
    {
      id: "curated-3",
      title: "Fed tutanakları öncesi ABD tahvil faizleri ve Dolar Endeksi (DXY) dengeleniyor",
      summary:
        "ABD enflasyon ve istihdam verilerinin ardından FOMC üyelerinin faiz patikasına yönelik yönlendirmeleri riskli varlıklarda yön arayışını belirliyor.",
      source: "Atlas Makro Masası",
      url: "https://www.federalreserve.gov",
      category: "MAKRO",
      sentiment: "TEMKINLI",
      publishedAt: new Date(now - 1000 * 60 * 110).toISOString(),
      isLiveRss: false,
    },
    {
      id: "curated-4",
      title: "Bitcoin ve Ethereum spot ETF girişleri kripto piyasasında likiditeyi artırıyor",
      summary:
        "Kurumsal talep ve zincir üstü borsa rezervlerindeki azalış, BTC ve ETH başta olmak üzere ilk 30 kripto varlıkta işlem hacmini canlı tutuyor.",
      source: "Atlas Kripto Özeti",
      url: "https://coinmarketcap.com",
      category: "KRIPTO",
      sentiment: "POZITIF",
      publishedAt: new Date(now - 1000 * 60 * 155).toISOString(),
      isLiveRss: false,
    },
    {
      id: "curated-5",
      title: "BIST 30'da havacılık, bankacılık ve savunma hisseleri hacim liderliğini koruyor",
      summary:
        "THYAO, ASELS ve özel bankalarda artan yabancı takas ilgisi ile döviz bazlı ihracat gelirleri endeks içi seçici alımları destekliyor.",
      source: "Atlas Borsa Notu",
      url: "https://www.borsaistanbul.com",
      category: "BORSA",
      sentiment: "POZITIF",
      publishedAt: new Date(now - 1000 * 60 * 210).toISOString(),
      isLiveRss: false,
    },
    {
      id: "curated-6",
      title: "Yapay zekâ veri merkezi yatırımları ABD yarı iletken hisselerini gündemde tutuyor",
      summary:
        "Bulut sağlayıcılarının artan sermaye harcamaları NVIDIA, Broadcom ve AMD'nin veri merkezi gelir tahminlerine pozitif yansıyor.",
      source: "Atlas Global",
      url: "https://finance.yahoo.com",
      category: "BORSA",
      sentiment: "POZITIF",
      publishedAt: new Date(now - 1000 * 60 * 265).toISOString(),
      isLiveRss: false,
    },
    {
      id: "curated-7",
      title: "Gümüşte endüstriyel güneş enerjisi talebi altın/gümüş rasyosunu baskılıyor",
      summary:
        "Fotovoltaik panel üretimi ve elektrikli araç bileşenlerinden gelen fiziksel talep, gram ve ons gümüşte orta vadeli görünümü canlı tutuyor.",
      source: "Atlas Emtia Masası",
      url: "https://www.silverinstitute.org",
      category: "ALTIN",
      sentiment: "POZITIF",
      publishedAt: new Date(now - 1000 * 60 * 320).toISOString(),
      isLiveRss: false,
    },
    {
      id: "curated-8",
      title: "Solana, Sui ve Layer-2 ağlarında zincir üstü DEX hacimleri yeni eşikleri test ediyor",
      summary:
        "Düşük işlem ücreti sunan yeni nesil akıllı sözleşme ağlarında kilitli toplam değer (TVL) artışı altcoin rotasyonunu destekliyor.",
      source: "Atlas Kripto Özeti",
      url: "https://defillama.com",
      category: "KRIPTO",
      sentiment: "POZITIF",
      publishedAt: new Date(now - 1000 * 60 * 380).toISOString(),
      isLiveRss: false,
    },
    {
      id: "curated-9",
      title: "BIST otomotiv ve demir-çelik sektörlerinde Avrupa ihracat siparişleri izleniyor",
      summary:
        "Euro Bölgesi imalat PMI verilerindeki toparlanma sinyalleri FROTO, TOASO ve EREGL gibi ihracatçı sanayi şirketleri için katalizör oluşturuyor.",
      source: "Atlas Borsa Notu",
      url: "https://www.kap.org.tr",
      category: "BORSA",
      sentiment: "NOTR",
      publishedAt: new Date(now - 1000 * 60 * 440).toISOString(),
      isLiveRss: false,
    },
    {
      id: "curated-10",
      title: "Türkiye 5 yıllık CDS risk primi 250 baz puan bandında dengeli seyrini koruyor",
      summary:
        "Düşük seyreden ülke risk primi hem Eurobond getirilerinde iyileşme sağlıyor hem de bankacılık sektörünün dış borçlanma maliyetlerini azaltıyor.",
      source: "Atlas Makro Masası",
      url: "https://www.hmb.gov.tr",
      category: "MAKRO",
      sentiment: "POZITIF",
      publishedAt: new Date(now - 1000 * 60 * 500).toISOString(),
      isLiveRss: false,
    },
    {
      id: "curated-11",
      title: "Brent petrolde OPEC+ arz disiplini ve küresel talep görünümü fiyatları dengeliyor",
      summary:
        "Enerji emtialarındaki görece sakin seyir rafineri marjları (TUPRS) ve havayolu yakıt maliyetleri (THYAO, PGSUS) açısından yakından takip ediliyor.",
      source: "Atlas Emtia Masası",
      url: "https://www.eia.gov",
      category: "MAKRO",
      sentiment: "NOTR",
      publishedAt: new Date(now - 1000 * 60 * 560).toISOString(),
      isLiveRss: false,
    },
    {
      id: "curated-12",
      title: "Wall Street bilanço sezonunda bulut yazılım ve ödeme devleri güçlü marj açıkladı",
      summary:
        "Microsoft, Oracle, Visa ve Mastercard gibi yüksek nakit akışına sahip şirketler S&P 500 kârlılık ortalamasını yukarı taşıyor.",
      source: "Atlas Global",
      url: "https://finance.yahoo.com",
      category: "BORSA",
      sentiment: "POZITIF",
      publishedAt: new Date(now - 1000 * 60 * 620).toISOString(),
      isLiveRss: false,
    },
    {
      id: "curated-13",
      title: "Kripto türev piyasalarında fonlama oranları nötr bölgeye geriledi",
      summary:
        "Aşırı kaldıraçlı uzun pozisyonların temizlenmesiyle spot piyasa odaklı daha sağlıklı fiyat keşfi öne çıkıyor; yatırımcılar destek bölgelerini izliyor.",
      source: "Atlas Kripto Özeti",
      url: "https://www.binance.com",
      category: "KRIPTO",
      sentiment: "TEMKINLI",
      publishedAt: new Date(now - 1000 * 60 * 690).toISOString(),
      isLiveRss: false,
    },
    {
      id: "curated-14",
      title: "Kuyumcularda alış-satış makası yüksek oynaklık günlerinde genişleyebiliyor",
      summary:
        "Kısa vadeli al-sat yerine kademeli birikim yapan yatırımcılar için 24 ayar gram altın ile 22 ayar işçilikli ürünler arasındaki makas farkı kritik önem taşıyor.",
      source: "Atlas Rehber",
      url: "#",
      category: "ALTIN",
      sentiment: "TEMKINLI",
      publishedAt: new Date(now - 1000 * 60 * 760).toISOString(),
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
      dateLabel: formatFutureDate(3),
      timeLabel: "10:00",
      country: "TR",
      title: "TÜİK Sanayi Üretim Endeksi (Yıllık)",
      impact: "ORTA",
      forecast: "%3,4",
      previous: "%2,9",
    },
    {
      id: "ev-3",
      dateLabel: formatFutureDate(4),
      timeLabel: "15:30",
      country: "US",
      title: "ABD Tüketici Fiyat Endeksi (TÜFE / CPI - Yıllık)",
      impact: "YUKSEK",
      forecast: "%2,6",
      previous: "%2,7",
    },
    {
      id: "ev-4",
      dateLabel: formatFutureDate(6),
      timeLabel: "15:30",
      country: "US",
      title: "ABD Çekirdek PCE Fiyat Endeksi (Fed Enflasyon Göstergesi)",
      impact: "YUKSEK",
      forecast: "%2,5",
      previous: "%2,6",
    },
    {
      id: "ev-5",
      dateLabel: formatFutureDate(7),
      timeLabel: "21:00",
      country: "US",
      title: "Fed FOMC Faiz Kararı ve Basın Toplantısı",
      impact: "YUKSEK",
      forecast: "%3,75",
      previous: "%3,75",
    },
    {
      id: "ev-6",
      dateLabel: formatFutureDate(9),
      timeLabel: "10:00",
      country: "TR",
      title: "TÜİK Aylık & Yıllık Enflasyon (TÜFE) Açıklaması",
      impact: "YUKSEK",
      forecast: "%24,2",
      previous: "%25,4",
    },
    {
      id: "ev-7",
      dateLabel: formatFutureDate(11),
      timeLabel: "15:15",
      country: "EU",
      title: "Avrupa Merkez Bankası (ECB) Faiz Kararı",
      impact: "ORTA",
      forecast: "%2,50",
      previous: "%2,50",
    },
    {
      id: "ev-8",
      dateLabel: formatFutureDate(12),
      timeLabel: "10:00",
      country: "TR",
      title: "TÜİK İşgücü İstatistikleri (İşsizlik Oranı)",
      impact: "ORTA",
      forecast: "%8,5",
      previous: "%8,6",
    },
    {
      id: "ev-9",
      dateLabel: formatFutureDate(13),
      timeLabel: "15:30",
      country: "US",
      title: "ABD GSYH (GDP) Çeyreklik Büyüme (Yıllıklandırılmış)",
      impact: "YUKSEK",
      forecast: "%2,4",
      previous: "%2,3",
    },
    {
      id: "ev-10",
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
      fetchRssFeed("https://www.dunya.com/rss", "Dünya"),
      fetchRssFeed("https://www.ekonomim.com/rss", "Ekonomim"),
      fetchRssFeed("https://www.aa.com.tr/tr/rss/default?cat=ekonomi", "AA Ekonomi"),
      fetchRssFeed("https://www.coindesk.com/arc/outboundfeeds/rss/", "CoinDesk"),
      fetchRssFeed("https://cointelegraph.com/rss", "Cointelegraph"),
      fetchRssFeed("https://tr.investing.com/rss/news_14.rss", "Investing Emtia"),
      fetchRssFeed(
        "https://search.cnbc.com/rs/search/combinedcms/view.xml?partnerId=wrss01&id=10000664",
        "CNBC Finance"
      ),
    ]);
    const seenTitles = new Set<string>();
    const nonFinanceUrl =
      /\/(spor|magazin|yasam|kultur|sanat|gundem|egitim|saglik|seyahat|otomobil|sektorler\/otomotiv|yemek|astroloji|teknoloji-hayat)\//i;
    const nonFinanceNoise =
      /aktüel|katalog|a101|a-101|\bbim\b|bim'de|şok market|migros|indirim|fırsat ürün|kampanya ürün|deprem|süper lig|milli takım|kaptan|hayatını kaybetti|vefat|galatasaray|fenerbahçe|beşiktaş|trabzonspor|\bmaç\b|transfer|cinayet|trafik kazası|hava durumu|kar yağışı|sağanak|magazin|dizi|burç|astroloji|imsakiye|ehliyet|ösym|\byks\b|\bkpss\b|okullar tatil|güvenlik testi|özcan deniz/i;
    const financeWhitelist =
      /borsa|\bbist\b|hisse|gram altın|ons altın|çeyrek altın|altın fiyat|altında|gümüş|gumus|\bons\b|dolar|euro|\bkur\b|tcmb|\bfed\b|\becb\b|faiz|enflasyon|tüfe|üfe|bitcoin|\bbtc\b|\beth\b|ethereum|kripto|crypto|solana|petrol|brent|emtia|ekonomi|piyasa|yatırım|tefas|\betf\b|bilanço|temettü|halka arz|endeks|nasdaq|s&p|wall street|tahvil|\bcds\b|merkez bankası|ihracat|ithalat|cari|gsyh|\bgdp\b|istihdam|resesyon|banka|mevduat|kredi|gold|silver|stock|market|inflation|rate|treasury|yield|\boil\b|earnings|nvidia|apple|tesla|microsoft|thyao|asels|garan|tüpraş|döviz|parite|kuyum/i;
    const liveItems: NewsItem[] = [];
    for (const item of feeds.flat()) {
      if (nonFinanceUrl.test(item.url)) continue;
      const text = `${item.title} ${item.summary}`;
      if (nonFinanceNoise.test(text)) continue;
      if (!financeWhitelist.test(text)) continue;
      const key = item.title.toLowerCase().slice(0, 48);
      if (seenTitles.has(key)) continue;
      seenTitles.add(key);
      liveItems.push(item);
    }
    rssLiveCount = liveItems.length;
    const fallback = getCuratedFallbackNews();

    const combined =
      liveItems.length >= 10 ? liveItems.slice(0, 30) : [...liveItems, ...fallback].slice(0, 22);
    combined.sort(
      (a, b) => new Date(b.publishedAt).getTime() - new Date(a.publishedAt).getTime()
    );
    news = combined;
    cachedMacroNews = { items: news, liveCount: rssLiveCount, expiresAt: now + 180000 };
  }

  const gramAltin = snapshot.quotes.find((q) => q.symbol === "GRAMALTIN");
  const xau = snapshot.quotes.find((q) => q.symbol === "XAUUSD");
  const xag = snapshot.quotes.find((q) => q.symbol === "XAGUSD");
  const btc = snapshot.quotes.find((q) => q.symbol === "BTCUSDT");
  const xu100 = snapshot.quotes.find((q) => q.symbol === "XU100.IS");
  const spx = snapshot.quotes.find((q) => q.symbol === "SPX");
  const brent = snapshot.quotes.find((q) => q.symbol === "BRENT");

  const goldSilverRatio =
    xau && xag && xag.priceUSD > 0 ? xau.priceUSD / xag.priceUSD : 84.5;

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
      id: "eur-try",
      title: "EUR / TRY Kuru",
      value: `${snapshot.fx.eurTry.toFixed(2).replace(".", ",")} ₺`,
      changeLabel: `Parite ${snapshot.fx.eurUsd.toFixed(4).replace(".", ",")}`,
      trend: snapshot.fx.usdTryChangePct >= 0 ? "UP" : "DOWN",
      region: "TR",
      source: snapshot.mode === "SIMULATED" ? "Hibrit Akış" : "Canlı Kur",
      description: "Avrupa ihracatçısı BIST sanayi hisseleri için kritik kur göstergesi.",
    },
    {
      id: "bist-100",
      title: "BIST 100 Endeksi",
      value: xu100
        ? xu100.priceTRY.toLocaleString("tr-TR", { maximumFractionDigits: 0 })
        : "11.420",
      changeLabel: xu100
        ? `${xu100.changePct24h >= 0 ? "+" : ""}%${xu100.changePct24h.toFixed(2).replace(".", ",")}`
        : "+%0,85",
      trend: (xu100?.changePct24h ?? 0) >= 0 ? "UP" : "DOWN",
      region: "TR",
      source: "Borsa İstanbul",
      description: "Borsa İstanbul ana gösterge hisse senedi endeksi.",
    },
    {
      id: "sp-500",
      title: "S&P 500 Endeksi",
      value: spx
        ? spx.priceUSD.toLocaleString("tr-TR", { maximumFractionDigits: 0 })
        : "6.420",
      changeLabel: spx
        ? `${spx.changePct24h >= 0 ? "+" : ""}%${spx.changePct24h.toFixed(2).replace(".", ",")}`
        : "+%0,52",
      trend: (spx?.changePct24h ?? 0) >= 0 ? "UP" : "DOWN",
      region: "US",
      source: "S&P Dow Jones",
      description: "ABD'nin en büyük 500 şirketini izleyen küresel risk iştahı göstergesi.",
    },
    {
      id: "tr-cds",
      title: "Türkiye 5Y CDS Primi",
      value: "254 bp",
      changeLabel: "-4 bp",
      trend: "DOWN",
      region: "TR",
      source: "Piyasa",
      description: "Ülke risk primi; düşük seyri yabancı sermaye akışı ve bankacılık çarpanlarını destekler.",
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
      value: brent ? `$${brent.priceUSD.toFixed(2).replace(".", ",")}` : "$74,85",
      changeLabel: brent
        ? `${brent.changePct24h >= 0 ? "+" : ""}%${brent.changePct24h.toFixed(2).replace(".", ",")}`
        : "+%0,68",
      trend: (brent?.changePct24h ?? 0) >= 0 ? "UP" : "DOWN",
      region: "GLOBAL",
      source: "ICE Brent",
      description: "Küresel enerji maliyetleri ve enflasyon beklentilerinin öncü emtia göstergesi.",
    },
    {
      id: "xau-xag-ratio",
      title: "Altın / Gümüş Rasyosu",
      value: goldSilverRatio.toFixed(1).replace(".", ","),
      changeLabel: xau ? `Ons $${xau.priceUSD.toLocaleString("tr-TR", { maximumFractionDigits: 0 })}` : "Spot",
      trend: goldSilverRatio > 85 ? "UP" : "DOWN",
      region: "GLOBAL",
      source: "Spot Emtia",
      description: "1 ons altın almak için gereken ons gümüş miktarı; tarihsel ortalama 65-75 bandındadır.",
    },
  ];

  const dailyBriefing = {
    headline: `Günün Piyasa & Makro Özeti (${snapshot.quotes.length} Varlık İzleniyor)`,
    bullets: [
      gramAltin
        ? `Gram altın ${gramAltin.priceTRY.toLocaleString("tr-TR", { maximumFractionDigits: 2 })} ₺ bandında (%${gramAltin.changePct24h.toFixed(2).replace(".", ",")}); Altın/Gümüş rasyosu ${goldSilverRatio.toFixed(1).replace(".", ",")} seviyesinde.`
        : "Kıymetli madenlerde ons ve kur kaynaklı dengeli seyir sürüyor.",
      btc
        ? `Kripto cephesinde Bitcoin $${btc.priceUSD.toLocaleString("tr-TR", { maximumFractionDigits: 0 })} seviyesinde (%${btc.changePct24h.toFixed(2).replace(".", ",")}); ${snapshot.quotes.filter((q) => q.category === "CRYPTO").length} kripto paritesi canlı akışla takip ediliyor.`
        : "Kripto piyasasında majör varlıklarda likidite korunuyor.",
      topGainer && topLoser
        ? `Takip edilen ${snapshot.quotes.length} varlık arasında günün lideri ${topGainer.shortCode} (+%${topGainer.changePct24h.toFixed(2).replace(".", ",")}), en çok geri çekileni ${topLoser.shortCode} (%${topLoser.changePct24h.toFixed(2).replace(".", ",")}).`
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
