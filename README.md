# Atlas — Çoklu Varlık Piyasa, Teknik Analiz, Yapay Zekâ & Portföy Terminali

**Atlas**, kıymetli madenler & emtia, kripto paralar, Borsa İstanbul (BIST), ABD & global hisseler, global ETF'ler, TEFAS yatırım fonları ve döviz/endeksler dahil **416 gerçek finansal enstrümanı** tek bir modern terminal arayüzünde birleştiren tam yığın (full-stack) web uygulamasıdır.

- **Canlı Uygulama (Vercel):** [https://atlas-ckwz.vercel.app/](https://atlas-ckwz.vercel.app/)
- **Hazır Demo Hesabı:** Sol menüden tek tıkla **`Demo Aç`** veya `demo@atlas.app` / `demo1234`

---

## Temel Özellikler

### 1. Piyasa Özeti (`/`)
- **Dünya Borsaları Canlı Seans & Geri Sayım Şeridi:** BIST (İstanbul), NYSE/NASDAQ (New York), LSE (Londra), TSE (Tokyo) ve 7/24 Kripto piyasası için anlık yerel saat, açık/kapalı durumu ve açılış/kapanış geri sayımı.
- **Canlı Piyasa Genişliği (Market Breadth):** 416 varlık genelinde yükselen/düşen oranı çubuğu, toplam 24 saatlik hacim, günün lider sektörü ve canlı veri akış sayacı.
- **Öne Çıkan Canlı Grafik & Günün Hareketlileri:** Gram Altın, Ons Altın, Bitcoin, BIST 100, THYAO ve NVIDIA arasında hızlı geçiş; günün en çok yükselen/düşenleri.
- **416 Enstrümanlık Filtrelenebilir Piyasa Tablosu:** 6 ana kategori (`Kıymetli Maden & Emtia`, `Kripto Paralar`, `BIST Hisseleri`, `ABD & Global Hisseler`, `ETF & TEFAS Fonlar`, `Endeks & Döviz`), sektör filtresi, sütun bazlı sıralama, `TRY / USD` anlık para birimi dönüşümü ve favori izleme listesi.
- **Piyasa Duygusu & Küresel Nabız:** Atlas Korku & Açgözlülük göstergesi, gerçek `alternative.me` 7 günlük Kripto F&G grafiği, CoinGecko toplam kripto piyasa değeri & BTC/ETH dominansı, TCMB resmi döviz kurları özeti ve anlık varlık çevirici.

### 2. Grafik Stüdyosu (`/grafik`)
- **Derin Tarihsel Veri & Çoklu Periyot:** `2010–2026` arası 16 yıllık geçmiş pencereleri (`3A`, `1Y`, `3Y`, `5Y`, `10Y`, `TÜMÜ`) ve `1dk`, `5dk`, `15dk`, `1S`, `4S`, `1G`, `1H`, `1A` mum zaman dilimleri.
- **Çoklu Grafik & Kıyaslama:** Tek ekran, **2'li Bölünmüş Ekran**, **4'lü (2×2) Izgara Görünümü** ve aynı grafik üzerinde başka bir varlıkla `%` getiri kıyaslama (`vs Kıyasla`).
- **Teknik İndikatörler & Otomatik Destek/Direnç:** `EMA 20`, `SMA 200`, `Bollinger Bantları`, `Hacim`, `RSI (14)`, `MACD (12, 26, 9)` ve pivot kümeleme tabanlı **Algoritmik Destek / Direnç (`Oto S/R`)**.
- **Hassas Çizim Araçları & PNG Dışa Aktarım:** Trend çizgisi, Yatay destek/direnç, Işın, Bölge kutusu, Fibonacci geri çekilme, Metin notu ve Cetvel (parçalı ikili arama koordinat motoru sayesinde boşluk/hafta sonu kayması olmadan çalışır; `ESC` / sağ tık ile iptal, Supabase PostgreSQL'de kalıcı kayıt ve tek tıkla **PNG grafik indir**).
- **Canlı Emir Defteri (Order Book) & İşlem Akışı:** Grafiğin sağında anlık alış/satış kademeleri, yeşil/kırmızı **Alıcı/Satıcı Baskı Çubuğu** ve son gerçekleşen işlemler bandı (kripto paritelerde doğrudan canlı Binance derinliği).
- **Tek Tıkla "AI Yorumla":** Açık olan grafiğin canlı RSI(14), EMA(20) ve destek/direnç seviyelerini Groq LLM'e ileterek 3 maddelik Türkçe teknik özet üretir.

### 3. Piyasa Analizi (`/analiz`)
- **Finviz Tarzı Orantılı Treemap Isı Haritası:** Piyasa değeri ve hacim ağırlığına göre dinamik yerleşimli sektör blokları, `-3% / +3%` renk skalası, 5 kategori sekmesi ve üzerine gelindiğinde detaylı varlık bilgi çubuğu.
- **9×9 Korelasyon Matrisi:** Altın, Bitcoin, BIST 100, S&P 500, USD/TRY, THYAO ve NVIDIA arasındaki 1 yıllık Pearson korelasyon katsayıları.
- **Teknik Sinyal Tarayıcı:** Aşırı Satım (`RSI < 35`), Aşırı Alım (`RSI > 68`), Golden Cross ve Death Cross taraması.

### 4. Simülasyon & Araçlar (`/araclar`)
- **Alsaydım Ne Olurdu? (Düzenli Birikim / DCA Simülatörü):** 4 varlığa kadar aylık düzenli birikim karşılaştırması; **`Tutar (TRY/USD)`** ve **`Getiri (%)`** geçişli etkileşimli grafik, fare imleciyle tarih bazlı detay okuma, ROI, yıllık bileşik getiri (CAGR) ve maksimum düşüş (Max Drawdown).
- **Risk / Ödül (R:R) & Pozisyon Boyutlandırıcı:** Toplam sermaye, risk yüzdesi, giriş, zarar-kes (Stop-Loss) ve hedef fiyata göre ideal lot/adet ve risk/ödül oranı hesabı.

### 5. Makro Ekonomi & AI Haber Merkezi (`/makro`)
- **TCMB Resmi Döviz Kurları (XML):** Türkiye Cumhuriyet Merkez Bankası'ndan 10 para birimi için resmi Döviz Alış/Satış ve Efektif Alış/Satış tablosu.
- **Makro Göstergeler & Ekonomik Takvim:** TCMB/Fed politika faizleri, TR/ABD enflasyon, CDS, DXY, Brent, Altın/Gümüş rasyosu ve yaklaşan kritik ekonomik veri takvimi.
- **9 Kaynaklı Filtrelenmiş Finans RSS Akışı + Canlı Bildirim:** BloombergHT, Investing TR, Dünya, Ekonomim, AA Ekonomi, CoinDesk, Cointelegraph, Investing Emtia ve CNBC Finance akışları (URL ve anahtar kelime beyaz/kara listesiyle yalnızca gerçek finans haberleri süzülür; sol altta yalnızca yeni düşen son dakika haberleri bildirim olarak görünür).
- **Atlas AI Detaylı Haber Analizi:** Herhangi bir habere tıklandığında haber içi detay sayfası açılır; Groq AI haberi özetler, 3 öne çıkan maddeyi, piyasalara olası etkisini ve ilgili varlık grafik kısayollarını üretir.

### 6. Portföyüm & Sanal Borsa (`/portfoy`)
- **Sanal Borsa / Paper Trading (`100.000 ₺` Riskiz Simülatör):** Giriş gerektirmeden anında açılan `100.000 ₺` sanal nakit, 416 varlıkta canlı fiyatlarla AL/SAT emri (`%25 / %50 / %75 / %100` hızlı tutar butonları), anlık açık/gerçekleşen Kâr-Zarar, işlem geçmişi ve tek tıkla sıfırlama.
- **Kişisel Portföyüm:** Supabase PostgreSQL'de kalıcı pozisyon takibi, **HHI Çeşitlilik & Risk Skoru (0–100)**, TÜFE referanslı reel getiri, yıllık temettü projeksiyonu, birikim hedefleri, **CSV (Excel) dışa aktarma** ve yazdırılabilir **PDF rapor**.
- **Atlas AI Portföy Röntgeni:** Hem sanal hem kişisel portföyü analiz edip 100 üzerinden çeşitlendirme notu ve 3 somut iyileştirme önerisi çıkarır.

### 7. Canlı Fiyat Alarmları (`/alarmlar`) & Atlas AI Asistan
- **Fiyat Alarmları:** Hedef fiyat üstü/altı alarmlar, canlı piyasa fiyatıyla otomatik tetiklenme, sesli/tarayıcı bildirimi ve sunum testi için tek tık simülasyon.
- **Atlas AI 3D Yüzen Asistan:** Her sayfada sağ altta yer alan, 416 varlığın canlı verisini okuyabilen Groq LLM tabanlı Türkçe sohbet asistanı.
- **Klavye Kısayolu (`Ctrl + K`):** Tüm sayfalara ve 416 varlığa tek tuşla anında geçiş komutu paleti; Gece/Gündüz tema desteği ve 3D dönen coin geçiş animasyonu.

---

## Kullanılan Teknolojiler

| Katman | Teknoloji | Kullanım Amacı |
| --- | --- | --- |
| **Çatı & UI** | Next.js 15 (App Router), React 19, TypeScript | Sayfa yönlendirme, SSR/CSR hibrit mimari ve Sunucu API Route'ları |
| **Stil & İkonlar** | Tailwind CSS 3, Lucide React | Warm Graphite Dark / Porcelain Light çift temalı terminal tasarımı |
| **Grafik Motoru** | TradingView Lightweight Charts v4 + Özel SVG Katmanı | Mum/Alan/Çizgi grafikler, alt indikatör panelleri ve hassas çizim motoru |
| **Veritabanı & Kimlik** | Supabase PostgreSQL 17, Supabase Auth, Row-Level Security (RLS) | E-posta doğrulamalı bulut kullanıcı yönetimi ve kalıcı veri saklama |
| **Yapay Zekâ** | Groq LLM API (`/api/ai`, `/api/news-brief`) | Otomatik aktif model keşfi ile sohbet, teknik grafik ve haber analizi |
| **Canlı Veri Kaynakları** | Binance Public API, Yahoo Finance, CoinGecko, TCMB XML, Open ER-API, Alternative.me, 9 RSS | Çoklu kaynaklı hibrit fiyat, mum, emir defteri, kur ve haber akışı |
| **Doğrulama & Dağıtım** | Zod, Vercel Serverless Functions, GitHub CI/CD | Veri şema doğrulama ve `main` dalından otomatik canlı dağıtım |

---

## Sistem Mimarisi ve Nasıl Çalışır?

```mermaid
flowchart LR
    U["Kullanıcı Tarayıcısı (Next.js React UI)"]
    U -->|"Canlı Kripto Fiyat / Mum / Emir Defteri (CORS)"| BIN["Binance Public API"]
    U -->|"Auth (E-posta Doğrulama) & CRUD (RLS)"| SB["Supabase Auth + PostgreSQL 17"]
    U -->|"Piyasa / Mum / Makro / AI / Harici İstekler"| API["Next.js API Routes (Vercel Serverless)"]
    API --> YF["Yahoo Finance (BIST, ABD, ETF, Emtia)"]
    API --> CG["CoinGecko & Alternative.me (Global Kripto & F&G)"]
    API --> TCMB["TCMB Resmi XML & Open ER-API (Döviz)"]
    API --> RSS["9 Finans RSS Kaynağı (Filtreli)"]
    API --> GROQ["Groq LLM API (Atlas AI & Haber Analizi)"]
```

1. **Çok Kaynaklı Hibrit Piyasa Motoru (`src/lib/market-data.ts` & `src/lib/binance-client.ts`):**
   - Sunucu tarafı (`/api/markets`) **Yahoo Finance** (BIST, ABD, ETF, Emtia, Endeks), **CoinGecko Top 250** ve **Open ER-API** verilerini paralel ve zaman bütçeli olarak çekip 8 saniye önbellekler.
   - Vercel'in ABD sunucularında Binance'in bölge engeline (`HTTP 451`) takılmaması için tarayıcı tarafı (`binance-client.ts`), kullanıcı oturumunda doğrudan **Binance Public API** üzerinden 110 kripto paritesinin canlı fiyatını, mumlarını ve emir defterini senkronize eder.
2. **Güvenli Bulut Veritabanı & RLS (`src/lib/supabase-client.ts` & `src/lib/supabase-api-handler.ts`):**
   - `profiles`, `watchlist_items`, `portfolio_items`, `portfolio_transactions`, `savings_goals`, `price_alerts` ve `chart_drawings` tablolarının tamamında **PostgreSQL Row-Level Security (RLS)** etkindir. Her sorgu yalnızca `auth.uid() = user_id` koşulunu sağlayan satırlara erişebilir.
   - Yeni kullanıcılar kayıt olduğunda Supabase Auth üzerinden gerçek doğrulama e-postası gönderilir; hesap onaylandığında profil ve başlangıç izleme listesi otomatik oluşturulur.
3. **Yapay Zekâ Katmanı (`/api/ai` & `/api/news-brief`):**
   - Groq API anahtarı sunucu tarafında ortam değişkeni olarak saklanır (tarayıcıya sızdırılmaz). İstemciden gelen canlı piyasa metrikleri, RSI/EMA değerleri veya haber başlığı sunucuda Groq LLM'e bağlam olarak verilir ve yapılandırılmış Türkçe analiz döndürülür.
4. **Hassas Grafik Çizim Motoru (`src/components/ChartStudio.tsx`):**
   - Çizim noktaları pikseller yerine `(time, price)` verisi olarak saklanır. Grafik kaydırıldığında veya yakınlaştırıldığında parçalı ikili arama (`timeToLogicalIndex` / `logicalIndexToTime`) ile hafta sonu ve seans boşluklarında kayma olmadan gerçek koordinatlara yansıtılır.

---

## Proje Klasör Yapısı

```text
ATLAS/
├── AGENTS.md                     # YZ destekli kodlama kuralları ve geliştirme prensipleri
├── .env.example                  # Örnek ortam değişkenleri şablonu
├── supabase/
│   └── schema.sql                # Canlı Supabase PostgreSQL 17 tablo + RLS şeması
├── prisma/
│   ├── schema.prisma             # Referans ORM şeması
│   └── seed.ts                   # Örnek başlangıç verileri
└── src/
    ├── app/
    │   ├── page.tsx              # Piyasa Özeti (Ana Sayfa)
    │   ├── grafik/page.tsx       # Grafik Stüdyosu (Mum, İndikatör, Çizim, Emir Defteri, AI)
    │   ├── analiz/page.tsx       # Treemap Isı Haritası, Korelasyon Matrisi, Teknik Tarayıcı
    │   ├── araclar/page.tsx      # DCA Birikim Simülatörü & Risk/Ödül (R:R) Hesaplayıcı
    │   ├── makro/page.tsx        # TCMB Kurları, Makro Göstergeler, Takvim & AI Haber Detayı
    │   ├── portfoy/page.tsx      # 100.000 ₺ Sanal Borsa (Paper Trading) & Kişisel Portföy
    │   ├── alarmlar/page.tsx     # Canlı Fiyat Alarmları
    │   ├── ayarlar/page.tsx      # Sistem Teşhis, Tema/Birim & Hesap Güvenliği
    │   ├── ekip/page.tsx         # Geliştirme Ekibi
    │   ├── giris/ & kayit/       # Supabase Auth Giriş & E-posta Doğrulamalı Kayıt
    │   └── api/                  # markets, candles, external, orderbook, macro, ai, news-brief...
    ├── components/               # AppProvider, AppShell, ChartStudio, OrderBookPanel, PaperTradingPanel,
    │                             # MarketsDashboard, WorldMarketSessions, GlobalPulseAndTcmb,
    │                             # FearGreedGauge, AtlasAiWidget, LiveNewsToast, AtlasLogo
    └── lib/                      # assets.ts (416 varlık), market-data.ts, binance-client.ts,
                                  # external-feeds.ts, macro-news.ts, indicators.ts,
                                  # supabase-client.ts, supabase-api-handler.ts, format.ts
```

---

## Kurulum, Çalıştırma, Derleme ve Yayınlama

### Gereksinimler
- **Node.js 20+** (önerilen: Node.js 22 LTS)
- **npm 10+**
- **Supabase (PostgreSQL 17)** hesabı *(canlı veritabanı & kimlik doğrulama için; varsayılan demo bağlantı tanımlıdır)*
- **Groq API** anahtarı *(ücretsiz katman; Atlas AI ve AI haber analizi için)*

### 1. Kurulum ve Yerel Çalıştırma

```bash
# 1. Depoyu klonlayın (veya ZIP arşivini açın)
git clone https://github.com/EkremTezcanSaridag/ATLAS.git
cd ATLAS

# 2. Bağımlılıkları yükleyin
npm install

# 3. Ortam değişkenlerini ayarlayın (.env)
cp .env.example .env   # GROQ_API_KEY ve Supabase değerlerinizi girin

# 4. Geliştirme sunucusunu başlatın
npm run dev
```

Tarayıcıda `http://localhost:3000` adresini açın.

### 2. Ortam Değişkenleri (`.env.example` / Vercel Environment Variables)

`.env.example` dosyasındaki tüm değişkenler, ne işe yaradıkları ve nereden alınacakları:

| Değişken | Zorunlu | Ne İşe Yarar? | Nereden Alınır? |
| --- | --- | --- | --- |
| `GROQ_API_KEY` *(veya `groq`)* | Önerilen | Atlas AI sohbeti, Grafik AI Yorumu, Portföy Röntgeni ve AI Haber Özeti için sunucu taraflı LLM çağrıları | [Groq Console → API Keys](https://console.groq.com/keys) |
| `NEXT_PUBLIC_SUPABASE_URL` | Opsiyonel | Supabase PostgreSQL ve Auth uç noktası (boş bırakılırsa varsayılan proje URL'si kullanılır) | Supabase Dashboard → `Project Settings → API` |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | Opsiyonel | RLS (Row-Level Security) ile korunan genel istemci anahtarı | Supabase Dashboard → `Project Settings → API` |
| `DATABASE_URL` | Opsiyonel | Yalnızca yerel Prisma CLI şema araçları (`prisma db push` / `prisma/seed.ts`) çalıştırılacaksa kullanılır | Yerel dosya yolu (`file:./dev.db`) |

### 3. Veritabanı Kurulumu ve Örnek Veri (Seed)

1. [Supabase](https://supabase.com/) üzerinde yeni bir proje oluşturun.
2. SQL Editor içinde [`supabase/schema.sql`](supabase/schema.sql) dosyasını çalıştırarak 7 tabloyu (`profiles`, `watchlist_items`, `portfolio_items`, `portfolio_transactions`, `savings_goals`, `price_alerts`, `chart_drawings`), indeksleri ve Row-Level Security (RLS) politikalarını tek seferde oluşturun.
3. `Authentication → URL Configuration` altında **Site URL** olarak canlı alan adınızı (örn. `https://atlas-ckwz.vercel.app`) ve **Redirect URLs** olarak `https://atlas-ckwz.vercel.app/**` tanımlayın.
4. **Örnek Veri (Seed):**
   - Uygulamadaki sol alt **`Demo Aç`** (`demo@atlas.app` / `demo1234`) akışı ilk girişte 4 örnek portföy pozisyonu, izleme listesi, birikim hedefi, fiyat alarmları ve örnek grafik çizimini otomatik olarak Supabase'e yükler.
   - Referans yerel şema ve örnek veri dosyaları [`prisma/schema.prisma`](prisma/schema.prisma) ve [`prisma/seed.ts`](prisma/seed.ts) içinde yer alır (yerel Prisma kullanımı için `npm run db:setup`).

### 4. Derleme (Production Build) ve Prod Çalıştırma

```bash
# TypeScript tip kontrolü
npx tsc --noEmit

# Next.js üretim derlemesi
npm run build

# Derlenen uygulamayı yerelde production modunda çalıştırma
npm run start
```

### 5. Yayınlama (Deploy — Vercel)

1. GitHub deposunu [Vercel](https://vercel.com/) panelinden içe aktarın (**Framework Preset:** Next.js, **Build Command:** `npm run build`).
2. `Settings → Environment Variables` ekranında `GROQ_API_KEY` (veya `groq`) ve isteğe bağlı Supabase değişkenlerini tanımlayın.
3. `main` dalına yapılan her `git push` Vercel tarafından otomatik derlenip **`https://atlas-ckwz.vercel.app/`** adresinde canlıya alınır.

---

## Test ve Doğrulama

Projede derleme, tip güvenliği, kod kalitesi ve canlı uç nokta doğrulamaları şu komutlarla çalıştırılır:

```bash
# 1. TypeScript statik tip doğrulaması (0 hata beklenir)
npx tsc --noEmit

# 2. ESLint kod kalitesi kontrolü
npm run lint

# 3. Tam üretim derlemesi (tüm 29 sayfa ve API rotası derlenir)
npm run build

# 4. Sunucu çalışırken temel API sağlık doğrulaması
curl -s http://localhost:3000/api/system/status
curl -s http://localhost:3000/api/markets | head -c 300
curl -s http://localhost:3000/api/macro | head -c 300
```

---

## Bilinen Sorunlar ve Kısıtlar

- **Binance Bölge Kısıtı (HTTP 451):** Vercel ABD (`iad1`) sunucu IP'lerinden `api.binance.com` istekleri bölge kısıtına takılabilmektedir. Bu kısıt, kripto fiyat/mum/emir defteri verilerinin doğrudan istemci tarayıcısından CORS ile güncellenmesi (`src/lib/binance-client.ts`) ve sunucuda CoinGecko + Yahoo Finance yedeklemesi (`src/lib/market-data.ts`) ile aşılmıştır.
- **Ücretsiz Borsa Veri Gecikmesi ve Hız Sınırları:** Yahoo Finance üzerinden çekilen BIST ve küresel hisse verileri ücretsiz katmanda gecikmeli olabilir veya geçici hız sınırına (rate limit) takılabilir; bu durumlarda sistem kesintisiz çalışma için hibrit yedek fiyat/mum motoruna geçer ve kullanıcıya üst çubukta veri modunu (`CANLI` / `HİBRİT`) açıkça gösterir.
- **Supabase Ücretsiz E-posta Limiti:** Supabase ücretsiz katmanının dahili SMTP servisi saatlik doğrulama e-postası gönderim limitine sahiptir ve özel SMTP olmadan e-posta şablonu düzenlenemez. Bu nedenle `/kayit` ekranı varsayılan doğrulama bağlantısıyla tam uyumlu tasarlanmış, ayrıca anında inceleme için hazır **`Demo Aç`** (`demo@atlas.app` / `demo1234`) hesabı eklenmiştir.
- **Yapay Zekâ ve Finansal Uyarı:** Atlas AI yanıtları ücretsiz Groq API kotasına bağlıdır; tüm fiyat, grafik ve AI analizleri eğitim ve bilgilendirme amaçlıdır, yatırım tavsiyesi değildir.

---

## Nasıl Kullanılır? (Hızlı Sunum Rehberi)

1. **Ana Sayfa (`/`):** Dünya borsaları seans şeridini, 416 varlık genişliğini, `TRY/USD` geçişini, TCMB resmi kurlarını ve Kripto Küresel Nabzını gösterin; `Ctrl + K` ile hızlı aramayı açın.
2. **Grafik Stüdyosu (`/grafik`):** `BTCUSDT` veya `GRAMALTIN` üzerinde `1dk` / `1H` geçişini yapın, **Trend Çizgisi** veya **Fibonacci** çizin, sağda canlı akan **Emir Defteri**'ni gösterin ve **`AI Yorumla`** butonuna basın.
3. **Piyasa Analizi (`/analiz`):** **Finviz Treemap Isı Haritası**'nda `BIST`, `Kripto`, `ETF & Fonlar` arasında geçiş yapıp kutucukların üzerine gelin.
4. **Simülasyon (`/araclar`):** *Alsaydım Ne Olurdu?* grafiğinde **`Tutar`** ve **`Getiri (%)`** modları arasında geçiş yapın.
5. **Sanal Borsa & Portföy (`/portfoy`):** `100.000 ₺` sanal nakitle anlık bir alım yapın, **`Portföyümü AI İncele`** ile röntgen çıkarın; ardından sol alttan **`Demo Aç`** diyerek hazır 4 pozisyonlu kişisel portföyü ve **Fiyat Alarmları (`/alarmlar`)**'nı gösterin.
6. **Makro & Haberler (`/makro`) & Atlas AI:** Güncel bir finans haberine tıklayıp Groq AI detaylı analiz sayfasını açın, sağ alttaki 3D **Atlas AI** maskotuna anlık bir piyasa sorusu sorun.

---

## Ekip ve İş Bölümü

**Grup Adı:** Mehmet Muhammed Ekrem

| Ad Soyad | Bölüm | Üstlenilen Görevler |
| --- | --- | --- |
| **Ekrem Tezcan Sarıdağ** | Ön Yüz Yazılım Geliştirme | Proje mimarisi, hibrit canlı veri akışı, Supabase PostgreSQL/Auth entegrasyonu, Groq Atlas AI bağlantısı, Vercel yayını ve Grafik Stüdyosu geliştirme |
| **Mehmet Harman** | Ön Yüz Yazılım Geliştirme | Arayüz tasarımı, koyu/açık tema token sistemi, Piyasa Özeti dashboard, Treemap Isı Haritası, Korelasyon Matrisi ve duyarlı (responsive) düzenler |
| **Muhammed Hüseyin Yılmaz** | Ön Yüz Yazılım Geliştirme | Bileşen mimarisi, Portföy & Sanal Borsa (Paper Trading) arayüzü, Birikim Simülatörü, Fiyat Alarmları, Makro Haber akışı, test ve dokümantasyon |

---

> **Not:** Platformdaki fiyat, grafik ve yapay zekâ yorumları eğitim ve bilgilendirme amaçlıdır; yatırım tavsiyesi niteliği taşımaz.
