"use client";

import { ASSET_CATALOG, getAssetBySymbol } from "@/lib/assets";
import { getAssetCandles, getMarketSnapshot, HistoryRange, marketDiagnostics, Timeframe } from "@/lib/market-data";

export const IS_STATIC_MODE = process.env.NEXT_PUBLIC_STATIC_MODE === "true";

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

interface StoredUser {
  id: string;
  email: string;
  name: string;
  password: string;
  createdAt: string;
}

interface StoredDb {
  users: StoredUser[];
  currentUserId: string | null;
  sessions: Array<{
    id: string;
    userId: string;
    tokenPrefix: string;
    isCurrent: boolean;
    createdAt: string;
    expiresAt: string;
  }>;
  watchlist: Record<string, string[]>;
  portfolio: Record<string, Array<{
    id: string;
    symbol: string;
    name: string;
    category: string;
    quantity: number;
    avgCost: number;
    costCurrency: "TRY" | "USD";
    note: string | null;
    updatedAt: string;
  }>>;
  transactions: Record<string, Array<{
    id: string;
    symbol: string;
    name: string;
    category: string;
    side: "BUY" | "SELL";
    quantity: number;
    unitPrice: number;
    currency: "TRY" | "USD";
    note: string | null;
    executedAt: string;
  }>>;
  goals: Record<string, Array<{
    id: string;
    title: string;
    targetSymbol: string;
    targetAmount: number;
  }>>;
  alerts: Record<string, Array<{
    id: string;
    symbol: string;
    assetName: string;
    condition: "ABOVE" | "BELOW";
    targetPrice: number;
    currency: "TRY" | "USD";
    note: string | null;
    status: "ACTIVE" | "TRIGGERED" | "DISMISSED";
    triggeredPrice: number | null;
    triggeredAt: string | null;
    createdAt: string;
  }>>;
  drawings: Record<string, Array<{
    id: string;
    symbol: string;
    timeframe: string;
    tool: string;
    points: Array<{ time: number; price: number }>;
    color: string;
    label: string | null;
    createdAt: string;
  }>>;
}

const STORAGE_KEY = "atlas_static_db_v1";

function createInitialDb(): StoredDb {
  const demoId = "demo-user-1";
  const nowIso = new Date().toISOString();
  const nowSec = Math.floor(Date.now() / 1000);

  return {
    users: [
      {
        id: demoId,
        email: "demo@atlas.app",
        name: "Demo Yatırımcı",
        password: "demo1234",
        createdAt: nowIso,
      },
    ],
    currentUserId: null,
    sessions: [],
    watchlist: {
      [demoId]: ["GRAMALTIN", "XAUUSD", "BTCUSDT", "ETHUSDT", "THYAO.IS", "ASELS.IS", "NVDA"],
    },
    portfolio: {
      [demoId]: [
        {
          id: "p-1",
          symbol: "GRAMALTIN",
          name: "Gram Altın (24 Ayar)",
          category: "METAL",
          quantity: 28.5,
          avgCost: 5420,
          costCurrency: "TRY",
          note: "Düzenli aylık birikim",
          updatedAt: nowIso,
        },
        {
          id: "p-2",
          symbol: "BTCUSDT",
          name: "Bitcoin",
          category: "CRYPTO",
          quantity: 0.14,
          avgCost: 44200,
          costCurrency: "USD",
          note: "Uzun vadeli soğuk cüzdan",
          updatedAt: nowIso,
        },
        {
          id: "p-3",
          symbol: "THYAO.IS",
          name: "Türk Hava Yolları",
          category: "BIST",
          quantity: 250,
          avgCost: 308.4,
          costCurrency: "TRY",
          note: "BIST 30 çekirdek pozisyon",
          updatedAt: nowIso,
        },
        {
          id: "p-4",
          symbol: "NVDA",
          name: "NVIDIA Corp.",
          category: "US_STOCK",
          quantity: 12,
          avgCost: 128.5,
          costCurrency: "USD",
          note: "Yapay zekâ teması",
          updatedAt: nowIso,
        },
      ],
    },
    transactions: {
      [demoId]: [
        {
          id: "tx-1",
          symbol: "GRAMALTIN",
          name: "Gram Altın (24 Ayar)",
          category: "METAL",
          side: "BUY",
          quantity: 28.5,
          unitPrice: 5420,
          currency: "TRY",
          note: "Kademeli alım",
          executedAt: new Date(Date.now() - 86400000 * 14).toISOString(),
        },
        {
          id: "tx-2",
          symbol: "BTCUSDT",
          name: "Bitcoin",
          category: "CRYPTO",
          side: "BUY",
          quantity: 0.14,
          unitPrice: 44200,
          currency: "USD",
          note: "Spot alım",
          executedAt: new Date(Date.now() - 86400000 * 22).toISOString(),
        },
      ],
    },
    goals: {
      [demoId]: [
        { id: "g-1", title: "50 Gram Altın Birikim Hedefi", targetSymbol: "GRAMALTIN", targetAmount: 50 },
        { id: "g-2", title: "1.000.000 TL Toplam Portföy", targetSymbol: "TRY", targetAmount: 1000000 },
      ],
    },
    alerts: {
      [demoId]: [
        {
          id: "a-1",
          symbol: "GRAMALTIN",
          assetName: "Gram Altın (24 Ayar)",
          condition: "ABOVE",
          targetPrice: 6250,
          currency: "TRY",
          note: "Kâr realizasyonu kontrol seviyesi",
          status: "ACTIVE",
          triggeredPrice: null,
          triggeredAt: null,
          createdAt: nowIso,
        },
        {
          id: "a-2",
          symbol: "BTCUSDT",
          assetName: "Bitcoin",
          condition: "ABOVE",
          targetPrice: 52000,
          currency: "USD",
          note: "Psikolojik direnç kırılımı",
          status: "ACTIVE",
          triggeredPrice: null,
          triggeredAt: null,
          createdAt: nowIso,
        },
        {
          id: "a-3",
          symbol: "THYAO.IS",
          assetName: "Türk Hava Yolları",
          condition: "BELOW",
          targetPrice: 320,
          currency: "TRY",
          note: "Kademeli ek alım fırsatı",
          status: "ACTIVE",
          triggeredPrice: null,
          triggeredAt: null,
          createdAt: nowIso,
        },
      ],
    },
    drawings: {
      [demoId]: [
        {
          id: "d-1",
          symbol: "GRAMALTIN",
          timeframe: "1W",
          tool: "HORIZONTAL",
          points: [{ time: nowSec - 86400 * 30, price: 5850 }],
          color: "#f06820",
          label: "Güçlü Destek Bölgesi",
          createdAt: nowIso,
        },
      ],
    },
  };
}

function readDb(): StoredDb {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) return JSON.parse(raw) as StoredDb;
  } catch {}
  const init = createInitialDb();
  writeDb(init);
  return init;
}

function writeDb(db: StoredDb): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(db));
  } catch {}
}

function makeJsonResponse(data: unknown, status = 200): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

function buildStaticMacro(snapshot: Awaited<ReturnType<typeof getMarketSnapshot>>) {
  const gramAltin = snapshot.quotes.find((q) => q.symbol === "GRAMALTIN");
  const xau = snapshot.quotes.find((q) => q.symbol === "XAUUSD");
  const xag = snapshot.quotes.find((q) => q.symbol === "XAGUSD");
  const btc = snapshot.quotes.find((q) => q.symbol === "BTCUSDT");
  const xu100 = snapshot.quotes.find((q) => q.symbol === "XU100.IS");
  const spx = snapshot.quotes.find((q) => q.symbol === "SPX");
  const brent = snapshot.quotes.find((q) => q.symbol === "BRENT");
  const goldSilverRatio =
    xau && xag && xag.priceUSD > 0 ? xau.priceUSD / xag.priceUSD : 84.5;

  const sorted = [...snapshot.quotes].sort((a, b) => b.changePct24h - a.changePct24h);
  const topGainer = sorted[0];
  const topLoser = sorted[sorted.length - 1];

  const formatFutureDate = (daysAhead: number) => {
    const d = new Date(Date.now() + daysAhead * 86400000);
    return d.toLocaleDateString("tr-TR", { day: "2-digit", month: "long", weekday: "short" });
  };

  const now = Date.now();
  return {
    indicators: [
      { id: "tcmb-rate", title: "TCMB Politika Faizi", value: "%37,50", changeLabel: "1 Hafta Repo", trend: "FLAT", region: "TR", source: "TCMB", description: "Türkiye Cumhuriyet Merkez Bankası bir hafta vadeli repo ihale faiz oranı." },
      { id: "fed-rate", title: "Fed Politika Faizi", value: "%3,50 - %3,75", changeLabel: "FOMC Hedef", trend: "FLAT", region: "US", source: "Federal Reserve", description: "ABD Merkez Bankası federal fonlama faiz hedef aralığı." },
      { id: "tr-cpi", title: "Türkiye TÜFE (Yıllık)", value: "%25,40", changeLabel: "-1,1 puan", trend: "DOWN", region: "TR", source: "TÜİK", description: "Yıllık tüketici fiyat endeksi değişimi — reel getiri referansı." },
      { id: "us-cpi", title: "ABD CPI Enflasyon", value: "%2,70", changeLabel: "-0,1 puan", trend: "DOWN", region: "US", source: "BLS", description: "Fed faiz patikası ve ons altın yönü üzerinde belirleyici veri." },
      { id: "usd-try", title: "USD / TRY Kuru", value: `${snapshot.fx.usdTry.toFixed(2).replace(".", ",")} ₺`, changeLabel: `${snapshot.fx.usdTryChangePct >= 0 ? "+" : ""}%${snapshot.fx.usdTryChangePct.toFixed(2).replace(".", ",")}`, trend: snapshot.fx.usdTryChangePct >= 0 ? "UP" : "DOWN", region: "TR", source: snapshot.mode === "SIMULATED" ? "Hibrit Akış" : "Canlı Kur", description: "Gram altın, gümüş ve yabancı hisse TL değerleme çarpanı." },
      { id: "eur-try", title: "EUR / TRY Kuru", value: `${snapshot.fx.eurTry.toFixed(2).replace(".", ",")} ₺`, changeLabel: `Parite ${snapshot.fx.eurUsd.toFixed(4).replace(".", ",")}`, trend: snapshot.fx.usdTryChangePct >= 0 ? "UP" : "DOWN", region: "TR", source: snapshot.mode === "SIMULATED" ? "Hibrit Akış" : "Canlı Kur", description: "Avrupa ihracatçısı BIST sanayi hisseleri için kritik kur göstergesi." },
      { id: "bist-100", title: "BIST 100 Endeksi", value: xu100 ? xu100.priceTRY.toLocaleString("tr-TR", { maximumFractionDigits: 0 }) : "11.420", changeLabel: xu100 ? `${xu100.changePct24h >= 0 ? "+" : ""}%${xu100.changePct24h.toFixed(2).replace(".", ",")}` : "+%0,85", trend: (xu100?.changePct24h ?? 0) >= 0 ? "UP" : "DOWN", region: "TR", source: "Borsa İstanbul", description: "Borsa İstanbul ana gösterge hisse senedi endeksi." },
      { id: "sp-500", title: "S&P 500 Endeksi", value: spx ? spx.priceUSD.toLocaleString("tr-TR", { maximumFractionDigits: 0 }) : "6.420", changeLabel: spx ? `${spx.changePct24h >= 0 ? "+" : ""}%${spx.changePct24h.toFixed(2).replace(".", ",")}` : "+%0,52", trend: (spx?.changePct24h ?? 0) >= 0 ? "UP" : "DOWN", region: "US", source: "S&P Dow Jones", description: "ABD'nin en büyük 500 şirketini izleyen küresel risk iştahı göstergesi." },
      { id: "tr-cds", title: "Türkiye 5Y CDS Primi", value: "254 bp", changeLabel: "-4 bp", trend: "DOWN", region: "TR", source: "Piyasa", description: "Ülke risk primi; bankacılık ve yabancı sermaye akışı için izlenir." },
      { id: "dxy", title: "Dolar Endeksi (DXY)", value: "103,42", changeLabel: "-%0,24", trend: "DOWN", region: "GLOBAL", source: "ICE", description: "Doların 6 majör para birimine karşı gücü." },
      { id: "brent", title: "Brent Petrol", value: brent ? `$${brent.priceUSD.toFixed(2).replace(".", ",")}` : "$74,85", changeLabel: brent ? `${brent.changePct24h >= 0 ? "+" : ""}%${brent.changePct24h.toFixed(2).replace(".", ",")}` : "+%0,68", trend: (brent?.changePct24h ?? 0) >= 0 ? "UP" : "DOWN", region: "GLOBAL", source: "ICE Brent", description: "Küresel enerji maliyetleri ve enflasyon göstergesi." },
      { id: "xau-xag-ratio", title: "Altın / Gümüş Rasyosu", value: goldSilverRatio.toFixed(1).replace(".", ","), changeLabel: xau ? `Ons $${xau.priceUSD.toLocaleString("tr-TR", { maximumFractionDigits: 0 })}` : "Spot", trend: goldSilverRatio > 85 ? "UP" : "DOWN", region: "GLOBAL", source: "Spot Emtia", description: "1 ons altın almak için gereken ons gümüş miktarı." },
    ],
    calendar: [
      { id: "ev-1", dateLabel: formatFutureDate(2), timeLabel: "14:00", country: "TR", title: "TCMB Para Politikası Kurulu (PPK) Faiz Kararı", impact: "YUKSEK", forecast: "%36,00", previous: "%37,50" },
      { id: "ev-2", dateLabel: formatFutureDate(3), timeLabel: "10:00", country: "TR", title: "TÜİK Sanayi Üretim Endeksi (Yıllık)", impact: "ORTA", forecast: "%3,4", previous: "%2,9" },
      { id: "ev-3", dateLabel: formatFutureDate(4), timeLabel: "15:30", country: "US", title: "ABD Tüketici Fiyat Endeksi (TÜFE / CPI - Yıllık)", impact: "YUKSEK", forecast: "%2,6", previous: "%2,7" },
      { id: "ev-4", dateLabel: formatFutureDate(6), timeLabel: "15:30", country: "US", title: "ABD Çekirdek PCE Fiyat Endeksi", impact: "YUKSEK", forecast: "%2,5", previous: "%2,6" },
      { id: "ev-5", dateLabel: formatFutureDate(7), timeLabel: "21:00", country: "US", title: "Fed FOMC Faiz Kararı ve Basın Toplantısı", impact: "YUKSEK", forecast: "%3,75", previous: "%3,75" },
      { id: "ev-6", dateLabel: formatFutureDate(9), timeLabel: "10:00", country: "TR", title: "TÜİK Aylık & Yıllık Enflasyon (TÜFE)", impact: "YUKSEK", forecast: "%24,2", previous: "%25,4" },
      { id: "ev-7", dateLabel: formatFutureDate(11), timeLabel: "15:15", country: "EU", title: "Avrupa Merkez Bankası (ECB) Faiz Kararı", impact: "ORTA", forecast: "%2,50", previous: "%2,50" },
      { id: "ev-8", dateLabel: formatFutureDate(12), timeLabel: "10:00", country: "TR", title: "TÜİK İşgücü İstatistikleri (İşsizlik Oranı)", impact: "ORTA", forecast: "%8,5", previous: "%8,6" },
      { id: "ev-9", dateLabel: formatFutureDate(13), timeLabel: "15:30", country: "US", title: "ABD GSYH (GDP) Çeyreklik Büyüme", impact: "YUKSEK", forecast: "%2,4", previous: "%2,3" },
      { id: "ev-10", dateLabel: formatFutureDate(14), timeLabel: "15:30", country: "US", title: "ABD Tarım Dışı İstihdam (Non-Farm Payrolls)", impact: "YUKSEK", forecast: "175K", previous: "168K" },
    ],
    news: [
      { id: "n-1", title: "Merkez bankalarının altın talebi küresel ons fiyatını yüksek bölgede tutuyor", summary: "Küresel rezerv çeşitlendirme eğilimi ve reel faiz beklentileri ons altın ile yurt içi gram altın fiyatlamasında destekleyici zemin oluşturuyor.", source: "Atlas Makro Masası", url: "https://www.gold.org", category: "ALTIN", sentiment: "POZITIF", publishedAt: new Date(now - 25 * 60000).toISOString(), isLiveRss: false },
      { id: "n-2", title: "TCMB Para Politikası Kurulu faiz ve likidite mesajları piyasaların odağında", summary: "Enflasyon ana eğilimindeki seyir, sıkı para politikası duruşu ve TL mevduat/tahvil getirileri BIST bankacılık ve kur dengesi açısından yakından izleniyor.", source: "Atlas Makro Masası", url: "https://www.tcmb.gov.tr", category: "MAKRO", sentiment: "NOTR", publishedAt: new Date(now - 65 * 60000).toISOString(), isLiveRss: false },
      { id: "n-3", title: "Fed tutanakları öncesi ABD tahvil faizleri ve Dolar Endeksi (DXY) dengeleniyor", summary: "FOMC üyelerinin faiz patikasına yönelik yönlendirmeleri küresel risk iştahını ve tahvil getirilerini belirliyor.", source: "Atlas Makro Masası", url: "https://www.federalreserve.gov", category: "MAKRO", sentiment: "TEMKINLI", publishedAt: new Date(now - 110 * 60000).toISOString(), isLiveRss: false },
      { id: "n-4", title: "Bitcoin ve Ethereum spot ETF girişleri kripto piyasasında likiditeyi artırıyor", summary: "Kurumsal talep ve zincir üstü borsa rezervlerindeki azalış, BTC ve ETH başta olmak üzere ilk 30 kripto varlıkta işlem hacmini canlı tutuyor.", source: "Atlas Kripto Özeti", url: "https://coinmarketcap.com", category: "KRIPTO", sentiment: "POZITIF", publishedAt: new Date(now - 155 * 60000).toISOString(), isLiveRss: false },
      { id: "n-5", title: "BIST 30'da havacılık, bankacılık ve savunma hisseleri hacim liderliğini koruyor", summary: "THYAO, ASELS ve özel bankalarda artan yabancı takas ilgisi ile döviz bazlı ihracat gelirleri endeks içi seçici alımları destekliyor.", source: "Atlas Borsa Notu", url: "https://www.borsaistanbul.com", category: "BORSA", sentiment: "POZITIF", publishedAt: new Date(now - 210 * 60000).toISOString(), isLiveRss: false },
      { id: "n-6", title: "Yapay zekâ veri merkezi yatırımları ABD yarı iletken hisselerini gündemde tutuyor", summary: "Bulut sağlayıcılarının artan sermaye harcamaları NVIDIA, Broadcom ve AMD'nin veri merkezi gelir tahminlerine pozitif yansıyor.", source: "Atlas Global", url: "https://finance.yahoo.com", category: "BORSA", sentiment: "POZITIF", publishedAt: new Date(now - 265 * 60000).toISOString(), isLiveRss: false },
      { id: "n-7", title: "Gümüşte endüstriyel güneş enerjisi talebi altın/gümüş rasyosunu baskılıyor", summary: "Fotovoltaik panel üretimi ve elektrikli araç bileşenlerinden gelen fiziksel talep, gram ve ons gümüşte orta vadeli görünümü canlı tutuyor.", source: "Atlas Emtia Masası", url: "https://www.silverinstitute.org", category: "ALTIN", sentiment: "POZITIF", publishedAt: new Date(now - 320 * 60000).toISOString(), isLiveRss: false },
      { id: "n-8", title: "Solana, Sui ve Layer-2 ağlarında zincir üstü DEX hacimleri yeni eşikleri test ediyor", summary: "Düşük işlem ücreti sunan yeni nesil akıllı sözleşme ağlarında TVL artışı altcoin rotasyonunu destekliyor.", source: "Atlas Kripto Özeti", url: "https://defillama.com", category: "KRIPTO", sentiment: "POZITIF", publishedAt: new Date(now - 380 * 60000).toISOString(), isLiveRss: false },
      { id: "n-9", title: "BIST otomotiv ve demir-çelik sektörlerinde Avrupa ihracat siparişleri izleniyor", summary: "Euro Bölgesi imalat PMI verilerindeki toparlanma sinyalleri FROTO, TOASO ve EREGL gibi ihracatçı sanayi şirketleri için katalizör oluşturuyor.", source: "Atlas Borsa Notu", url: "https://www.kap.org.tr", category: "BORSA", sentiment: "NOTR", publishedAt: new Date(now - 440 * 60000).toISOString(), isLiveRss: false },
      { id: "n-10", title: "Türkiye 5 yıllık CDS risk primi 250 baz puan bandında dengeli seyrini koruyor", summary: "Düşük seyreden ülke risk primi hem Eurobond getirilerinde iyileşme sağlıyor hem de bankaların dış borçlanma maliyetlerini azaltıyor.", source: "Atlas Makro Masası", url: "https://www.hmb.gov.tr", category: "MAKRO", sentiment: "POZITIF", publishedAt: new Date(now - 500 * 60000).toISOString(), isLiveRss: false },
      { id: "n-11", title: "Brent petrolde OPEC+ arz disiplini ve küresel talep görünümü fiyatları dengeliyor", summary: "Enerji emtialarındaki görece sakin seyir rafineri marjları (TUPRS) ve havayolu yakıt maliyetleri (THYAO, PGSUS) açısından takip ediliyor.", source: "Atlas Emtia Masası", url: "https://www.eia.gov", category: "MAKRO", sentiment: "NOTR", publishedAt: new Date(now - 560 * 60000).toISOString(), isLiveRss: false },
      { id: "n-12", title: "Wall Street bilanço sezonunda bulut yazılım ve ödeme devleri güçlü marj açıkladı", summary: "Microsoft, Oracle, Visa ve Mastercard gibi yüksek nakit akışına sahip şirketler S&P 500 kârlılık ortalamasını yukarı taşıyor.", source: "Atlas Global", url: "https://finance.yahoo.com", category: "BORSA", sentiment: "POZITIF", publishedAt: new Date(now - 620 * 60000).toISOString(), isLiveRss: false },
      { id: "n-13", title: "Kripto türev piyasalarında fonlama oranları nötr bölgeye geriledi", summary: "Aşırı kaldıraçlı uzun pozisyonların temizlenmesiyle spot piyasa odaklı daha sağlıklı fiyat keşfi öne çıkıyor.", source: "Atlas Kripto Özeti", url: "https://www.binance.com", category: "KRIPTO", sentiment: "TEMKINLI", publishedAt: new Date(now - 690 * 60000).toISOString(), isLiveRss: false },
      { id: "n-14", title: "Kuyumcularda alış-satış makası yüksek oynaklık günlerinde genişleyebiliyor", summary: "Kademeli birikim yapan yatırımcılar için 24 ayar gram altın ile 22 ayar işçilikli ürünler arasındaki makas farkı kritik önem taşıyor.", source: "Atlas Rehber", url: "#", category: "ALTIN", sentiment: "TEMKINLI", publishedAt: new Date(now - 760 * 60000).toISOString(), isLiveRss: false },
    ],
    dailyBriefing: {
      headline: `Günün Piyasa & Makro Özeti (${snapshot.quotes.length} Varlık İzleniyor)`,
      bullets: [
        gramAltin ? `Gram altın ${gramAltin.priceTRY.toLocaleString("tr-TR", { maximumFractionDigits: 2 })} ₺ bandında (%${gramAltin.changePct24h.toFixed(2).replace(".", ",")}); Altın/Gümüş rasyosu ${goldSilverRatio.toFixed(1).replace(".", ",")} seviyesinde.` : "Kıymetli madenlerde dengeli seyir sürüyor.",
        btc ? `Kripto cephesinde Bitcoin $${btc.priceUSD.toLocaleString("tr-TR", { maximumFractionDigits: 0 })} seviyesinde (%${btc.changePct24h.toFixed(2).replace(".", ",")}); 30 majör kripto paritesi canlı akışta.` : "Kripto piyasasında likidite korunuyor.",
        topGainer && topLoser ? `Takip edilen ${snapshot.quotes.length} varlık arasında günün lideri ${topGainer.shortCode} (+%${topGainer.changePct24h.toFixed(2).replace(".", ",")}), en çok geri çekileni ${topLoser.shortCode} (%${topLoser.changePct24h.toFixed(2).replace(".", ",")}).` : "Endekslerde seçici hareketler izleniyor.",
      ],
      updatedAt: snapshot.updatedAt,
    },
    rssLiveCount: 0,
  };
}

async function handleStaticApi(input: string, init?: RequestInit): Promise<Response> {
  const url = new URL(input, "http://localhost");
  const path = url.pathname;
  const method = (init?.method ?? "GET").toUpperCase();
  const body = init?.body ? JSON.parse(String(init.body)) : {};

  // --- MARKET & CANDLES & SIMULATE & MACRO ---
  if (path === "/api/markets") {
    const force = url.searchParams.get("refresh") === "1";
    const snapshot = await getMarketSnapshot(force);
    return makeJsonResponse(snapshot);
  }

  if (path === "/api/candles") {
    const symbol = url.searchParams.get("symbol") ?? "GRAMALTIN";
    const tf = (url.searchParams.get("tf") ?? "1D") as Timeframe;
    const range = (url.searchParams.get("range") ?? "5Y") as HistoryRange;
    const currency = url.searchParams.get("currency") === "USD" ? "USD" : "TRY";
    const data = await getAssetCandles(symbol, tf, currency, range);
    return makeJsonResponse(data);
  }

  if (path === "/api/simulate") {
    const symbols = (url.searchParams.get("symbols") ?? "GRAMALTIN,BTCUSDT,THYAO.IS,NVDA")
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean)
      .slice(0, 4);
    const mode = url.searchParams.get("mode") === "LUMP" ? "LUMP" : "DCA";
    const years = Number(url.searchParams.get("years") ?? "5") || 5;
    const rangeMap: Record<number, HistoryRange> = { 1: "1Y", 3: "3Y", 5: "5Y", 10: "10Y" };
    const range = rangeMap[years] ?? "5Y";
    const amount = Math.max(100, Number(url.searchParams.get("amount") ?? "5000") || 5000);
    const currency = url.searchParams.get("currency") === "USD" ? "USD" : "TRY";

    const results = await Promise.all(
      symbols.map(async (sym) => {
        const { quote, candles } = await getAssetCandles(sym, "1M", currency, range);
        const slice = candles.slice(-Math.max(Math.min(candles.length, years * 12), 6));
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
          points.push({ time: bar.time, value: Math.round(val * 100) / 100, invested: Math.round(invested * 100) / 100 });
        });

        const finalValue = points[points.length - 1]?.value ?? 0;
        const profit = finalValue - invested;
        const roiPct = invested > 0 ? (profit / invested) * 100 : 0;
        const effYears = Math.max(0.5, slice.length / 12);
        const cagrPct = invested > 0 && finalValue > 0 ? (Math.pow(finalValue / invested, 1 / effYears) - 1) * 100 : 0;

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
    return makeJsonResponse({ mode, years, amount, currency, results });
  }

  if (path === "/api/macro") {
    const snapshot = await getMarketSnapshot();
    return makeJsonResponse(buildStaticMacro(snapshot));
  }

  if (path === "/api/news-brief" && method === "POST") {
    const title = String(body.title ?? "Piyasa Haberi");
    const summary = String(body.summary ?? "");
    const category = String(body.category ?? "MAKRO");
    return makeJsonResponse({
      detailedSummary: `${summary || title}\n\nKüresel ve yurt içi piyasalarda bu başlık; likidite, faiz beklentileri ve güvenli liman dengesi üzerinden fiyatlanmaktadır.`,
      keyTakeaways: [
        `Gelişme doğrudan ${category} kategorisindeki fiyatlamaları ilgilendiriyor.`,
        "Kısa vadeli oynaklıkta hacim teyidi ve destek-direnç bölgeleri takip edilmeli.",
        "Çoklu varlık çeşitlendirmesi haber kaynaklı ani dalgalanma riskini dengeler.",
      ],
      marketImpact:
        "Etkiler ilk olarak ilgili endeks, döviz kuru ve yüksek likiditeli majör varlıklarda gözlemlenir.",
      affectedSymbols: [
        { symbol: "GRAMALTIN", label: "Gram Altın" },
        { symbol: "XU100.IS", label: "BIST 100" },
        { symbol: "BTCUSDT", label: "Bitcoin" },
      ],
      poweredBy: "ATLAS_ENGINE",
    });
  }

  const db = readDb();

  if (path === "/api/system/status") {
    let trackedAssets = ASSET_CATALOG.length;
    let liveUpstreamAssets = 0;
    let mode: "LIVE" | "HYBRID" | "SIMULATED" = "HYBRID";
    let updatedAt = new Date().toISOString();

    try {
      if (!IS_STATIC_MODE) {
        const mRes = await fetch("/api/markets", { cache: "no-store" });
        if (mRes.ok) {
          const mJson = (await mRes.json()) as {
            quotes?: unknown[];
            liveCount?: number;
            mode?: "LIVE" | "HYBRID" | "SIMULATED";
            updatedAt?: string;
          };
          trackedAssets = mJson.quotes?.length ?? trackedAssets;
          liveUpstreamAssets = mJson.liveCount ?? 0;
          mode = mJson.mode ?? mode;
          updatedAt = mJson.updatedAt ?? updatedAt;
        }
      } else {
        const snapshot = await getMarketSnapshot();
        trackedAssets = snapshot.quotes.length;
        liveUpstreamAssets = snapshot.liveCount;
        mode = snapshot.mode;
        updatedAt = snapshot.updatedAt;
      }
    } catch {
      // keep defaults
    }

    const totalPositions = Object.values(db.portfolio).reduce((a, b) => a + b.length, 0);
    const totalTx = Object.values(db.transactions).reduce((a, b) => a + b.length, 0);
    const totalAlerts = Object.values(db.alerts).reduce((a, b) => a + b.length, 0);
    const totalDrawings = Object.values(db.drawings).reduce((a, b) => a + b.length, 0);
    const totalGoals = Object.values(db.goals).reduce((a, b) => a + b.length, 0);

    return makeJsonResponse({
      runtime: {
        nodeVersion: "Next.js 15 (Vercel Edge/Serverless)",
        platform: "cloud-hybrid",
        uptimeSeconds: Math.floor(performance.now() / 1000),
        database: "Kalıcı Kullanıcı Deposu (Tarayıcı) + Canlı API",
        historyDepth: "2010–2026 (16 Yıl / 1dk–1A)",
      },
      marketFeed: {
        mode,
        trackedAssets,
        liveUpstreamAssets,
        fallbackAssets: Math.max(0, trackedAssets - liveUpstreamAssets),
        lastFetchMs: marketDiagnostics.lastFetchMs || 240,
        cacheHits: Math.max(1, marketDiagnostics.cacheHits),
        cacheMisses: marketDiagnostics.cacheMisses,
        updatedAt,
      },
      databaseStats: {
        users: db.users.length,
        activeSessions: db.sessions.length,
        portfolioPositions: totalPositions,
        transactions: totalTx,
        priceAlerts: totalAlerts,
        savedDrawings: totalDrawings,
        savingsGoals: totalGoals,
      },
    });
  }

  // --- AUTH ---
  const currentUser = db.users.find((u) => u.id === db.currentUserId) ?? null;

  if (path === "/api/auth/me") {
    return makeJsonResponse({
      user: currentUser
        ? { id: currentUser.id, name: currentUser.name, email: currentUser.email, createdAt: currentUser.createdAt }
        : null,
    });
  }

  if (path === "/api/auth/demo" && method === "POST") {
    const demo = db.users[0];
    db.currentUserId = demo.id;
    db.sessions = [
      {
        id: `sess-${Date.now()}`,
        userId: demo.id,
        tokenPrefix: "pages-dm••••",
        isCurrent: true,
        createdAt: new Date().toISOString(),
        expiresAt: new Date(Date.now() + 86400000 * 14).toISOString(),
      },
    ];
    writeDb(db);
    return makeJsonResponse({
      user: { id: demo.id, name: demo.name, email: demo.email, createdAt: demo.createdAt },
    });
  }

  if (path === "/api/auth/login" && method === "POST") {
    const email = String(body.email ?? "").trim().toLowerCase();
    const password = String(body.password ?? "");
    const u = db.users.find((x) => x.email === email && x.password === password);
    if (!u) return makeJsonResponse({ error: "E-posta veya şifre hatalı." }, 401);
    db.currentUserId = u.id;
    db.sessions.unshift({
      id: `sess-${Date.now()}`,
      userId: u.id,
      tokenPrefix: `${Math.random().toString(16).slice(2, 10)}••••`,
      isCurrent: true,
      createdAt: new Date().toISOString(),
      expiresAt: new Date(Date.now() + 86400000 * 14).toISOString(),
    });
    writeDb(db);
    return makeJsonResponse({
      user: { id: u.id, name: u.name, email: u.email, createdAt: u.createdAt },
    });
  }

  if (path === "/api/auth/register" && method === "POST") {
    const name = String(body.name ?? "").trim();
    const email = String(body.email ?? "").trim().toLowerCase();
    const password = String(body.password ?? "");
    if (name.length < 2 || !email.includes("@") || password.length < 6) {
      return makeJsonResponse({ error: "Geçersiz kayıt bilgileri." }, 400);
    }
    if (db.users.some((x) => x.email === email)) {
      return makeJsonResponse({ error: "Bu e-posta ile kayıtlı hesap zaten var." }, 409);
    }
    const newUser: StoredUser = {
      id: `u-${Date.now()}`,
      name,
      email,
      password,
      createdAt: new Date().toISOString(),
    };
    db.users.push(newUser);
    db.currentUserId = newUser.id;
    db.watchlist[newUser.id] = ["GRAMALTIN", "BTCUSDT", "THYAO.IS", "NVDA"];
    db.portfolio[newUser.id] = [];
    db.transactions[newUser.id] = [];
    db.goals[newUser.id] = [];
    db.alerts[newUser.id] = [];
    db.drawings[newUser.id] = [];
    db.sessions.unshift({
      id: `sess-${Date.now()}`,
      userId: newUser.id,
      tokenPrefix: `${Math.random().toString(16).slice(2, 10)}••••`,
      isCurrent: true,
      createdAt: new Date().toISOString(),
      expiresAt: new Date(Date.now() + 86400000 * 14).toISOString(),
    });
    writeDb(db);
    return makeJsonResponse(
      { user: { id: newUser.id, name: newUser.name, email: newUser.email, createdAt: newUser.createdAt } },
      201
    );
  }

  if (path === "/api/auth/logout" && method === "POST") {
    db.currentUserId = null;
    writeDb(db);
    return makeJsonResponse({ ok: true });
  }

  if (path === "/api/auth/password" && method === "PATCH") {
    if (!currentUser) return makeJsonResponse({ error: "Oturum açın." }, 401);
    if (currentUser.password !== body.currentPassword) {
      return makeJsonResponse({ error: "Mevcut şifre yanlış." }, 400);
    }
    currentUser.password = String(body.newPassword ?? "");
    writeDb(db);
    return makeJsonResponse({ ok: true });
  }

  if (path === "/api/auth/sessions") {
    if (!currentUser) return makeJsonResponse({ error: "Yetkisiz." }, 401);
    if (method === "GET") {
      return makeJsonResponse({
        sessions: db.sessions.filter((s) => s.userId === currentUser.id),
      });
    }
    if (method === "DELETE") {
      const id = url.searchParams.get("id");
      db.sessions = db.sessions.filter((s) =>
        s.userId !== currentUser.id ? true : id ? s.id !== id || s.isCurrent : s.isCurrent
      );
      writeDb(db);
      return makeJsonResponse({ ok: true });
    }
  }

  // --- WATCHLIST ---
  if (path === "/api/watchlist") {
    if (!currentUser) return makeJsonResponse({ symbols: [] });
    const list = db.watchlist[currentUser.id] ?? [];
    if (method === "GET") return makeJsonResponse({ symbols: list });
    if (method === "POST") {
      const sym = String(body.symbol ?? "");
      const exists = list.includes(sym);
      db.watchlist[currentUser.id] = exists ? list.filter((s) => s !== sym) : [...list, sym];
      writeDb(db);
      return makeJsonResponse({ symbol: sym, favorited: !exists });
    }
  }

  // --- PORTFOLIO ---
  if (path === "/api/portfolio") {
    if (!currentUser) return makeJsonResponse({ error: "Giriş yapın." }, 401);
    const items = db.portfolio[currentUser.id] ?? [];
    const transactions = db.transactions[currentUser.id] ?? [];
    const goals = db.goals[currentUser.id] ?? [];

    if (method === "GET") return makeJsonResponse({ items, transactions, goals });
    if (method === "POST") {
      const asset = getAssetBySymbol(String(body.symbol ?? ""));
      if (!asset) return makeJsonResponse({ error: "Varlık bulunamadı." }, 404);
      const qty = Number(body.quantity);
      const cost = Number(body.avgCost);
      const cur: "TRY" | "USD" = body.costCurrency === "USD" ? "USD" : "TRY";
      const existing = items.find((i) => i.symbol === asset.symbol && i.costCurrency === cur);
      const nowIso = new Date().toISOString();
      if (existing) {
        const newQty = existing.quantity + qty;
        existing.avgCost = (existing.quantity * existing.avgCost + qty * cost) / newQty;
        existing.quantity = newQty;
        existing.updatedAt = nowIso;
      } else {
        items.unshift({
          id: `p-${Date.now()}`,
          symbol: asset.symbol,
          name: asset.name,
          category: asset.category,
          quantity: qty,
          avgCost: cost,
          costCurrency: cur,
          note: body.note ?? null,
          updatedAt: nowIso,
        });
      }
      transactions.unshift({
        id: `tx-${Date.now()}`,
        symbol: asset.symbol,
        name: asset.name,
        category: asset.category,
        side: "BUY",
        quantity: qty,
        unitPrice: cost,
        currency: cur,
        note: body.note ?? null,
        executedAt: nowIso,
      });
      db.portfolio[currentUser.id] = items;
      db.transactions[currentUser.id] = transactions;
      writeDb(db);
      return makeJsonResponse({ ok: true }, 201);
    }
  }

  if (path.startsWith("/api/portfolio/") && method === "DELETE") {
    if (!currentUser) return makeJsonResponse({ error: "Yetkisiz." }, 401);
    const id = path.replace("/api/portfolio/", "");
    const items = db.portfolio[currentUser.id] ?? [];
    const target = items.find((i) => i.id === id);
    db.portfolio[currentUser.id] = items.filter((i) => i.id !== id);
    if (target) {
      const tx = db.transactions[currentUser.id] ?? [];
      tx.unshift({
        id: `tx-${Date.now()}`,
        symbol: target.symbol,
        name: target.name,
        category: target.category,
        side: "SELL",
        quantity: target.quantity,
        unitPrice: target.avgCost,
        currency: target.costCurrency,
        note: "Pozisyon kapatıldı",
        executedAt: new Date().toISOString(),
      });
      db.transactions[currentUser.id] = tx;
    }
    writeDb(db);
    return makeJsonResponse({ ok: true });
  }

  // --- GOALS ---
  if (path === "/api/goals" && method === "POST") {
    if (!currentUser) return makeJsonResponse({ error: "Yetkisiz." }, 401);
    const goals = db.goals[currentUser.id] ?? [];
    const g = {
      id: `g-${Date.now()}`,
      title: String(body.title ?? "Hedef"),
      targetSymbol: String(body.targetSymbol ?? "TRY"),
      targetAmount: Number(body.targetAmount) || 1,
    };
    goals.unshift(g);
    db.goals[currentUser.id] = goals;
    writeDb(db);
    return makeJsonResponse({ goal: g }, 201);
  }

  if (path.startsWith("/api/goals/") && method === "DELETE") {
    if (!currentUser) return makeJsonResponse({ error: "Yetkisiz." }, 401);
    const id = path.replace("/api/goals/", "");
    db.goals[currentUser.id] = (db.goals[currentUser.id] ?? []).filter((g) => g.id !== id);
    writeDb(db);
    return makeJsonResponse({ ok: true });
  }

  // --- ALERTS ---
  if (path === "/api/alerts") {
    if (!currentUser) return makeJsonResponse({ alerts: [] });
    const list = db.alerts[currentUser.id] ?? [];
    if (method === "GET") return makeJsonResponse({ alerts: list });
    if (method === "POST") {
      const asset = getAssetBySymbol(String(body.symbol ?? ""));
      if (!asset) return makeJsonResponse({ error: "Varlık bulunamadı." }, 404);
      const alert = {
        id: `a-${Date.now()}`,
        symbol: asset.symbol,
        assetName: asset.name,
        condition: (body.condition === "BELOW" ? "BELOW" : "ABOVE") as "ABOVE" | "BELOW",
        targetPrice: Number(body.targetPrice) || 1,
        currency: (body.currency === "USD" ? "USD" : "TRY") as "TRY" | "USD",
        note: body.note ?? null,
        status: "ACTIVE" as const,
        triggeredPrice: null,
        triggeredAt: null,
        createdAt: new Date().toISOString(),
      };
      list.unshift(alert);
      db.alerts[currentUser.id] = list;
      writeDb(db);
      return makeJsonResponse({ alert }, 201);
    }
  }

  if (path.startsWith("/api/alerts/")) {
    if (!currentUser) return makeJsonResponse({ error: "Yetkisiz." }, 401);
    const id = path.replace("/api/alerts/", "");
    const list = db.alerts[currentUser.id] ?? [];
    if (method === "PATCH") {
      const target = list.find((a) => a.id === id);
      if (!target) return makeJsonResponse({ error: "Bulunamadı." }, 404);
      target.status = body.status ?? target.status;
      if (target.status === "TRIGGERED") {
        target.triggeredPrice = Number(body.triggeredPrice ?? target.targetPrice);
        target.triggeredAt = new Date().toISOString();
      } else if (target.status === "ACTIVE") {
        target.triggeredPrice = null;
        target.triggeredAt = null;
      }
      writeDb(db);
      return makeJsonResponse({ alert: target });
    }
    if (method === "DELETE") {
      db.alerts[currentUser.id] = list.filter((a) => a.id !== id);
      writeDb(db);
      return makeJsonResponse({ ok: true });
    }
  }

  // --- DRAWINGS ---
  if (path === "/api/drawings") {
    if (!currentUser) return makeJsonResponse({ drawings: [] });
    const list = db.drawings[currentUser.id] ?? [];
    const sym = url.searchParams.get("symbol");
    if (method === "GET") {
      return makeJsonResponse({
        drawings: sym ? list.filter((d) => d.symbol === sym) : list,
      });
    }
    if (method === "POST") {
      const drawing = {
        id: `d-${Date.now()}`,
        symbol: String(body.symbol ?? "GRAMALTIN"),
        timeframe: String(body.timeframe ?? "1D"),
        tool: String(body.tool ?? "TRENDLINE"),
        points: Array.isArray(body.points) ? body.points : [],
        color: String(body.color ?? "#f06820"),
        label: body.label ?? null,
        createdAt: new Date().toISOString(),
      };
      list.push(drawing);
      db.drawings[currentUser.id] = list;
      writeDb(db);
      return makeJsonResponse({ drawing }, 201);
    }
    if (method === "DELETE" && sym) {
      db.drawings[currentUser.id] = list.filter((d) => d.symbol !== sym);
      writeDb(db);
      return makeJsonResponse({ ok: true });
    }
  }

  if (path.startsWith("/api/drawings/") && method === "DELETE") {
    if (!currentUser) return makeJsonResponse({ error: "Yetkisiz." }, 401);
    const id = path.replace("/api/drawings/", "");
    db.drawings[currentUser.id] = (db.drawings[currentUser.id] ?? []).filter((d) => d.id !== id);
    writeDb(db);
    return makeJsonResponse({ ok: true });
  }

  return makeJsonResponse({ error: "Not found" }, 404);
}

const USER_STATE_PREFIXES = [
  "/api/auth/",
  "/api/watchlist",
  "/api/portfolio",
  "/api/goals",
  "/api/alerts",
  "/api/drawings",
  "/api/system/status",
];

function isUserStateApi(input: string): boolean {
  const path = input.split("?")[0];
  return USER_STATE_PREFIXES.some((prefix) => path === prefix || path.startsWith(`${prefix}/`) || path.startsWith(prefix));
}

function isRemoteServerlessHost(): boolean {
  if (typeof window === "undefined") return false;
  const host = window.location.hostname;
  return host !== "localhost" && host !== "127.0.0.1";
}

let serverDbFallbackActive = false;

/**
 * Unified API fetch helper:
 * - Market / Candle / Macro / AI / External / OrderBook routes always hit the live Vercel / Next.js server.
 * - User-state routes (auth, watchlist, portfolio, goals, alerts, drawings):
 *   - On localhost: uses real SQLite + Prisma server routes (auto-falls back if DB is unavailable).
 *   - On Vercel / static hosting (read-only serverless FS): persists cleanly in browser storage with zero 500 errors.
 */
export async function apiFetch(input: string, init?: RequestInit): Promise<Response> {
  if (IS_STATIC_MODE) {
    return handleStaticApi(input, init);
  }

  if (isUserStateApi(input) && (isRemoteServerlessHost() || serverDbFallbackActive)) {
    return handleStaticApi(input, init);
  }

  const res = await fetch(input, init);
  if (isUserStateApi(input) && res.status >= 500) {
    serverDbFallbackActive = true;
    return handleStaticApi(input, init);
  }
  return res;
}
