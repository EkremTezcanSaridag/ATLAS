import type { Metadata } from "next";
import "./globals.css";
import { getCurrentUser } from "@/lib/auth";
import { BRAND } from "@/lib/brand";
import { AppProvider } from "@/components/AppProvider";
import { AppShell } from "@/components/AppShell";

export const metadata: Metadata = {
  title: `${BRAND.name} — ${BRAND.tagline}`,
  description: BRAND.description,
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
    <html lang="tr">
      <body className="min-h-screen bg-app text-ink antialiased">
        <AppProvider initialUser={initialUser}>
          <AppShell>{children}</AppShell>
        </AppProvider>
      </body>
    </html>
  );
}
