# AGENTS.md — Atlas Yapay Zekâ Destekli Geliştirme Kuralları

Bu belge, **Atlas** projesinin yapay zekâ destekli kodlama (Google Antigravity) sürecinde izlenen mimari kuralları, tasarım prensiplerini, güvenlik sınırlarını ve doğrulama adımlarını tanımlar.

---

## 1. Proje Kapsamı ve Teknoloji Yığını
- **Framework:** Next.js 15 (App Router) + React 19 + TypeScript (strict)
- **Stil:** Tailwind CSS 3, semantik tasarım token'ları (`bg-app`, `bg-panel`, `bg-subtle`, `border-line`, `text-ink`, `text-accent`, `text-up`, `text-down`), koyu/açık tema desteği
- **Grafik Motoru:** TradingView `lightweight-charts` v4 + özel SVG çizim katmanı (`src/components/ChartStudio.tsx`)
- **Veritabanı & Auth:** Supabase (PostgreSQL 17, `eu-central-1`, e-posta doğrulamalı Auth, tüm 7 tabloda Row-Level Security aktif — bkz. `supabase/schema.sql`)
- **Yapay Zekâ:** Groq API (`llama-3.3-70b-versatile`) — sunucu taraflı `/api/ai` ve `/api/news-brief` üzerinden çalışır
- **Yayın Ortamı:** Vercel (`https://atlas-ckwz.vercel.app/`), GitHub `main` dalından otomatik dağıtım

---

## 2. Mimari ve Kodlama Kuralları
1. **Sunucu / İstemci Ayrımı & Gizlilik:**
   - `GROQ_API_KEY` (veya `groq`) yalnızca Next.js Route Handlers içinde (`src/app/api/ai/route.ts`, `src/app/api/news-brief/route.ts`) okunur; istemci koduna veya kullanıcı arayüzüne sızdırılmaz.
   - Kullanıcı verileri (`watchlist_items`, `portfolio_items`, `portfolio_transactions`, `savings_goals`, `price_alerts`, `chart_drawings`, `profiles`) Supabase RLS politikalarıyla (`(select auth.uid()) = user_id`) korunur.
2. **Hibrit Canlı Veri Mimarisi:**
   - Vercel ABD bölgelerinde `api.binance.com` IP kısıtlaması (HTTP 451) verebildiği için kripto fiyatları, mumları ve emir defteri tarayıcıdan doğrudan CORS ile (`src/lib/binance-client.ts`) senkronize edilir; sunucu tarafında CoinGecko + Yahoo Finance yedeklemesi (`src/lib/market-data.ts`) bulunur.
   - BIST, ABD hisseleri, ETF, emtia ve kurlar Yahoo Finance + TCMB Resmi XML (`src/lib/external-feeds.ts`) üzerinden çekilir.
3. **Grafik ve Çizim Hassasiyeti (`ChartStudio.tsx`):**
   - `lightweight-charts`'ın `logicalToCoordinate()` fonksiyonu tam sayı olmayan indekslerde `0` döndürdüğü için, koordinat dönüşümleri daima `0` ve `n - 1` tam sayı çapalarından türetilen affine dönüşüm (`getTimeScaleTransform`) + ikili arama (`timeToLogicalIndex` / `logicalIndexToTime`) ile yapılır.
   - Çizimler SVG `<clipPath>` ile plot alanına kırpılır; `ESC` / sağ tık iptal ve çizim sonrası otomatik `İmleç` dönüşü korunur.
4. **Haber Akışı Kalitesi (`src/lib/macro-news.ts`):**
   - 9 RSS kaynağından paralel çekilen haberler URL kara listesi, gürültü kara listesi (aktüel, spor, magazin, deprem vb.) ve finans beyaz listesi katmanlarından geçirilir.
   - `LiveNewsToast.tsx` yalnızca `sessionStorage` kaydında bulunmayan gerçekten yeni başlıklar geldiğinde bildirim gösterir.
5. **Hydration ve SSR Güvenliği:**
   - Saat/tarih tabanlı istemci durumları (ör. `WorldMarketSessions.tsx`) ilk SSR render'da rastgele veya anlık `new Date()` üretmez; `useEffect` içinde istemcide doldurulur (React hydration `#418` önlemi).
6. **Arayüz Dili ve Görünüm:**
   - Tüm arayüz metinleri doğal, sade ve tutarlı Türkçe ile yazılır; sayısal finansal verilerde `tabular-nums` ve `font-mono` kullanılır.
   - Demo sunum deneyimi için sol alttaki tek tık `Demo Aç` akışı her zaman çalışır durumda tutulur.

---

## 3. Uygulama İçi Sistem Prompt'ları ve YZ Entegrasyonu
Projede hem geliştirme aşamasında (kodlama ajanı olarak **Antigravity**) hem de çalışma zamanında (Groq **Llama 3.3**) sistem prompt'ları kullanılmıştır:
- **Atlas AI Sohbet, Grafik Teknik Yorumu & Portföy Röntgeni Sistem Prompt'u:** `src/app/api/ai/route.ts`
  - Canlı fiyat bağlamı (`marketContext`) enjekte edilir; modelin uydurma fiyat üretmemesi (halüsinasyon önleme) ve yalnızca sağlanan canlı verilere dayanarak kısa, yapılandırılmış Türkçe analiz vermesi zorunlu tutulur.
- **AI Haber Analizi Sistem Prompt'u:** `src/app/api/news-brief/route.ts`
  - Orijinal haber sayfasından çekilen özet ve paragrafları yapılandırılmış JSON şemasına (`detailedSummary`, `keyTakeaways`, `marketImpact`, `affectedSymbols`) dönüştürür; sonuçlar sunucu belleğinde önbelleklenerek token maliyeti azaltılır.

---

## 4. Geliştirme & Doğrulama Akışı (Her Değişiklikte)
1. **Tip Kontrolü:** `npx tsc --noEmit` sıfır hata vermelidir.
2. **Üretim Derlemesi:** `npm run build` tüm sayfaları ve API uçlarını hatasız derlemelidir.
3. **Canlı Doğrulama:** `git push origin main` sonrası Vercel dağıtımında hedef sayfalar tarayıcıda açılarak 0 konsol hatası ve görsel doğruluk kontrol edilir.
4. **Güvenlik Kontrolü:** `.env`, yerel `.db` dosyaları, `node_modules`, `.next` ve API anahtarları hiçbir zaman depoya veya teslim arşivine eklenmez.
