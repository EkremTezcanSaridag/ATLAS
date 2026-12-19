# Atlas — Kıymetli Madenler, Kripto, Borsa & Teknik Analiz Platformu

**Atlas**, kıymetli madenler (gram/çeyrek/yarım/tam/ons altın, gümüş, platin), kripto paralar, BIST ve ABD hisseleri için geliştirilmiş çok yıllık tarihsel veriye sahip tam teşekküllü (full-stack) finansal analiz ve portföy yönetim uygulamasıdır.

> Marka adını tek yerden değiştirmek için `src/lib/brand.ts` dosyasını düzenleyebilirsiniz.

## Özellikler

- **Piyasa Özeti (`/`):** Sol sabit çalışma alanı sidebar'ı, canlı izleme listesi, Gece/Gündüz tema geçişi, hızlı sembol arama, etkileşimli canlı grafik paneli, günün en çok yükselen/düşenleri, sıralanabilir piyasa tablosu ve hızlı varlık çevirici.
- **Grafik Stüdyosu (`/grafik`):**
  - **2010–2026 (10+ Yıl) derin tarihsel mum verileri**, `15dk`, `1S`, `4S`, `1G`, `1H`, `1A` zaman dilimleri ve `3A`, `1Y`, `3Y`, `5Y`, `10Y`, `TÜMÜ` geçmiş pencereleri.
  - **2'li Bölünmüş Ekran (Split View)** ve **% Kıyaslama (Compare Mode)**.
  - Teknik indikatörler: **EMA 20**, **SMA 200**, **Bollinger Bantları**, **Hacim**, **RSI (14)**, **MACD (12, 26, 9)** ve pivot kümeleme tabanlı **Algoritmik Otomatik Destek / Direnç (`Oto S/R`)**.
  - Çizim araçları: Trend çizgisi, Yatay destek/direnç, Işın, Bölge kutusu, Fibonacci geri çekilme, Metin notu, Cetvel (SQLite'ta kullanıcıya özel kalıcı kayıt).
- **Simülasyon & Hesaplama Araçları (`/araclar`):**
  - Çok yıllık verilerle **Düzenli Birikim (DCA) & "Alsaydım Ne Olurdu?"** simülatörü (ROI, CAGR, Max Drawdown, çoklu eğri grafiği).
  - **Kuyumcu Makas, İşçilik & Başa Baş (Break-Even)** analizörü.
  - **Pozisyon Boyutu & Risk / Ödül (R:R)** hesaplayıcı.
- **Portföy & Raporlama (`/portfoy`):** Çoklu varlık portföyü, **HHI Çeşitlilik & Risk Skoru (0–100)**, TÜFE enflasyon referanslı reel getiri, birikim hedefleri, işlem geçmişi, **CSV (Excel) indirme** ve yazdırılabilir **PDF rapor**.
- **Makro Ekonomi & Haberler (`/makro`):** TCMB/Fed faizleri, enflasyon, DXY, Brent, ekonomik takvim ve hibrit RSS haber akışı.
- **Canlı Fiyat Alarmları (`/alarmlar`):** Hedef üstü/altı alarm kurma, canlı otomatik tetikleme, sesli/masaüstü uyarı ve sunum testi için tek tık simülasyon.
- **Sistem Durumu & Güvenlik (`/ayarlar`, `/giris`, `/kayit`):** `scrypt` tuzlu şifre güvenliği, şifre değiştirme, SQLite aktif oturum yönetimi ve canlı veri/veritabanı teşhis paneli.

## Yerel Kurulum

```bash
npm install
npm run db:setup
npm run dev
```

Tarayıcıda `http://localhost:3000` adresini açın.

### Hazır Demo Hesabı
- **E-posta:** `demo@atlas.app`
- **Şifre:** `demo1234`

## GitHub Pages Yayınlama (Çift Modlu Mimari)

Bu depo hem yerel **Next.js API + Prisma/SQLite** modunda hem de **GitHub Pages statik modunda** çalışır:
- Statik derleme `PAGES_BASE_PATH=/ATLAS npm run build:pages` komutuyla `./out` klasörüne üretilip `gh-pages` dalına yayınlanır.
- GitHub deposunda **Settings → Pages → Build and deployment → Source: Deploy from a branch → Branch: `gh-pages` / `(root)`** seçmeniz yeterlidir.
- Statik modda canlı Binance verisi, 2010–2026 tarihsel grafikler, çizimler, DCA simülasyonu, portföy, alarmlar ve oturum sistemi tarayıcı içi veri motoru + `localStorage` ile eksiksiz çalışır.
