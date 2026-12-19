import type { Metadata } from "next";
import "./globals.css";
import { BRAND } from "@/lib/brand";
import { AppProvider } from "@/components/AppProvider";
import { AppShell } from "@/components/AppShell";

export const metadata: Metadata = {
  title: `${BRAND.name} — ${BRAND.tagline}`,
  description: BRAND.description,
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="tr">
      <body className="min-h-screen bg-app text-ink antialiased">
        <AppProvider initialUser={null}>
          <AppShell>{children}</AppShell>
        </AppProvider>
      </body>
    </html>
  );
}
