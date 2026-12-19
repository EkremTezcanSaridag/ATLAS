# FinWick — Kıymetli Madenler, Kripto, Borsa & Teknik Grafik Terminali

**FinWick**, kıymetli madenler (gram/çeyrek/yarım/tam/ons altın, gümüş, platin), kripto paralar, BIST ve ABD hisseleri için geliştirilmiş tam teşekküllü (full-stack) bir finansal takip, teknik analiz ve portföy yönetim platformudur.

## Öne Çıkan Özellikler

- **Çoklu Piyasa Takibi (`/`)**: Kıymetli madenler, kripto, BIST ve ABD hisseleri için alış/satış makası, 24s değişim, mini trend grafikleri (sparkline), canlı akan fiyat bandı, TRY/USD görünüm geçişi ve çift yönlü hızlı varlık çevirici.
- **Grafik Stüdyosu & Çizim Araçları (`/grafik`)**: TradingView `lightweight-charts` tabanlı mum/alan/çizgi grafikleri, çoklu zaman dilimleri (`15dk`, `1S`, `4S`, `1G`, `1H`), teknik indikatörler (`EMA 20`, `EMA 50`, `Bollinger Bantları`, `Hacim`, `RSI 14`) ve etkileşimli çizim araçları (**Trend Çizgisi**, **Yatay Destek/Direnç**, **Işın**, **Bölge Kutusu**, **Fibonacci Geri Çekilme**, **Metin Notu**, **Ölçüm Cetveli**). Çizimler giriş yapan kullanıcılar için SQLite veritabanına kaydedilir.
- **Portföy & Birikim Hedefleri (`/portfoy`)**: Çoklu varlık portföy yönetimi, ağırlıklı ortalama maliyet, anlık kâr/zarar, kategori dağılımı, birikim hedefleri ve alım/satım işlem günlüğü.
- **Günlük Makro Veriler & Haberler (`/makro`)**: TCMB/Fed faizleri, enflasyon, DXY, Brent petrol, yaklaşan ekonomik takvim ve kategori/duygu filtreli hibrit finans haber akışı.
- **Canlı Fiyat Alarmları (`/alarmlar`)**: Hedef fiyat üstü/altı alarm oluşturma, canlı fiyat akışında otomatik tetikleme, uygulama içi bildirim, Web Audio sesli uyarı, tarayıcı masaüstü bildirimi ve sunum/test için anlık simülasyon.
- **Kullanıcı Giriş Sistemi (`/giris`, `/kayit`)**: `scrypt` tuzlu şifre özetleme, sunucu taraflı HTTP-only oturum çerezleri ve tek tıkla denenebilir demo hesabı (`demo@finwick.app` / `demo1234`).

## Teknoloji Yığını

- **Frontend & Backend:** Next.js 15 (App Router), React 19, TypeScript, Tailwind CSS
- **Grafik Motoru:** TradingView `lightweight-charts` + senkronize etkileşimli SVG çizim katmanı
- **Veritabanı & ORM:** SQLite + Prisma ORM
- **Veri Akışı:** Hibrit mimari (Binance & Yahoo Finance canlı API + RSS haberler; erişim/limit hatasında otomatik gerçekçi simülasyon yedeği)

## Yerel Kurulum ve Çalıştırma

```bash
npm install
npm run db:setup
npm run dev
```

Tarayıcıda `http://localhost:3000` adresini açın.

### Demo Hesabı
- **E-posta:** `demo@finwick.app`
- **Şifre:** `demo1234`
