import type { Metadata } from "next";
import "./globals.css";
import { getCurrentUser } from "@/lib/auth";
import { AppProvider } from "@/components/AppProvider";
import { Navbar } from "@/components/Navbar";

export const metadata: Metadata = {
  title: "FinWick — Kıymetli Madenler, Kripto, Borsa & Teknik Grafik Terminali",
  description:
    "Altın, gümüş, kripto paralar, BIST ve ABD hisseleri için canlı fiyat takibi, çizilebilir teknik analiz grafikleri, portföy yönetimi, makro haberler ve fiyat alarmları.",
};

export default async function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const user = await getCurrentUser();
  const initialUser = user
    ? {
        id: user.id,
        name: user.name,
        email: user.email,
        createdAt: user.createdAt.toISOString(),
      }
    : null;

  return (
    <html lang="tr" className="dark">
      <body className="min-h-screen bg-navy-950 text-slate-100 antialiased">
        <AppProvider initialUser={initialUser}>
          <div className="flex min-h-screen flex-col">
            <Navbar />
            <main className="mx-auto w-full max-w-[1440px] flex-1 px-4 py-6 sm:px-6">
              {children}
            </main>
            <footer className="mt-12 border-t border-navy-800/80 bg-navy-950/80 py-6">
              <div className="mx-auto flex max-w-[1440px] flex-col items-center justify-between gap-3 px-4 text-xs text-slate-500 sm:flex-row sm:px-6">
                <p>
                  <span className="font-semibold text-gold-400">FinWick</span> — Üniversite
                  Projesi • Kıymetli Madenler, Kripto, Hisseler & Teknik Grafik Terminali
                </p>
                <p>
                  Bu platformda yer alan fiyat, grafik ve makro veriler bilgilendirme amaçlıdır;
                  yatırım tavsiyesi niteliği taşımaz.
                </p>
              </div>
            </footer>
          </div>
        </AppProvider>
      </body>
    </html>
  );
}
