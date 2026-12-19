"use client";

import React from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  Activity,
  Bell,
  Briefcase,
  CandlestickChart,
  LogIn,
  LogOut,
  Newspaper,
  Terminal,
  UserPlus,
} from "lucide-react";
import { useApp } from "@/components/AppProvider";
import { formatPercent, formatPrice } from "@/lib/format";

const NAV_ITEMS = [
  { href: "/", label: "Piyasalar", icon: Activity },
  { href: "/grafik", label: "Grafik Terminali", icon: CandlestickChart },
  { href: "/portfoy", label: "Portföy", icon: Briefcase },
  { href: "/makro", label: "Makro & Haberler", icon: Newspaper },
  { href: "/alarmlar", label: "Alarmlar", icon: Bell },
];

const TICKER_SYMBOLS = [
  "GRAMALTIN",
  "XAUUSD",
  "GRAMGUMUS",
  "BTCUSDT",
  "ETHUSDT",
  "SOLUSDT",
  "THYAO.IS",
  "ASELS.IS",
  "TUPRS.IS",
  "NVDA",
  "AAPL",
  "MSFT",
];

export function Navbar() {
  const pathname = usePathname();
  const router = useRouter();
  const {
    user,
    logout,
    currency,
    setCurrency,
    snapshot,
    quoteMap,
    triggeredAlertCount,
    activeAlertCount,
  } = useApp();

  const tickerQuotes = TICKER_SYMBOLS.map((sym) => quoteMap.get(sym)).filter(
    (q): q is NonNullable<typeof q> => Boolean(q)
  );

  const modeBadge =
    snapshot?.mode === "LIVE"
      ? { label: "LIVE API", dot: "bg-[#00c087]" }
      : snapshot?.mode === "HYBRID"
        ? { label: "HİBRİT AKIŞ", dot: "bg-brand-400" }
        : { label: "SİMÜLASYON", dot: "bg-sky-400" };

  return (
    <header className="sticky top-0 z-40 border-b border-carbon-800 bg-carbon-950/95 backdrop-blur-xl">
      {/* Top Compact Live Ticker Strip (Terminal style) */}
      <div className="overflow-hidden border-b border-carbon-800/90 bg-[#07090d] py-1">
        {tickerQuotes.length > 0 ? (
          <div className="animate-marquee flex items-center gap-5 px-4">
            {[...tickerQuotes, ...tickerQuotes].map((q, idx) => {
              const price = currency === "TRY" ? q.priceTRY : q.priceUSD;
              const isPos = q.changePct24h >= 0;
              return (
                <Link
                  key={`${q.symbol}-${idx}`}
                  href={`/grafik?symbol=${encodeURIComponent(q.symbol)}`}
                  className="flex shrink-0 items-center gap-2 text-[11px] transition hover:opacity-80"
                >
                  <span className="font-mono font-bold text-zinc-200">{q.shortCode}</span>
                  <span className="font-mono font-medium text-zinc-300 tabular-nums">
                    {formatPrice(price, currency)}
                  </span>
                  <span
                    className={`font-mono font-semibold tabular-nums ${
                      isPos ? "text-[#00c087]" : "text-[#f6465d]"
                    }`}
                  >
                    {isPos ? "+" : ""}
                    {formatPercent(q.changePct24h).replace(/^\+/, "")}
                  </span>
                  <span className="text-carbon-700">/</span>
                </Link>
              );
            })}
          </div>
        ) : (
          <div className="px-6 font-mono text-[11px] text-zinc-500">
            Piyasa akışı başlatılıyor...
          </div>
        )}
      </div>

      {/* Main Terminal Navigation Bar */}
      <div className="mx-auto flex max-w-[1440px] flex-wrap items-center justify-between gap-3 px-4 sm:px-6">
        {/* Brand */}
        <Link href="/" className="group flex items-center gap-2.5 py-3">
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-gradient-to-br from-brand-600 to-brand-400 text-white shadow-brand">
            <Terminal className="h-4 w-4" />
          </div>
          <div className="flex items-baseline gap-1.5">
            <span className="font-mono text-base font-extrabold tracking-tight text-white">
              FIN<span className="text-brand-400">WICK</span>
            </span>
            <span className="hidden rounded border border-carbon-700 bg-carbon-900 px-1.5 py-0.5 font-mono text-[9px] font-semibold uppercase tracking-widest text-zinc-400 sm:inline">
              PRO
            </span>
          </div>
        </Link>

        {/* Underline Tab Navigation (TradingView / Goldwick style — no pill buttons) */}
        <nav className="order-3 flex w-full items-center gap-1 overflow-x-auto md:order-2 md:w-auto">
          {NAV_ITEMS.map((item) => {
            const isActive =
              item.href === "/"
                ? pathname === "/"
                : pathname === item.href || pathname.startsWith(`${item.href}/`);
            const Icon = item.icon;
            const showAlertBadge =
              item.href === "/alarmlar" && (triggeredAlertCount > 0 || activeAlertCount > 0);

            return (
              <Link
                key={item.href}
                href={item.href}
                className={`relative inline-flex shrink-0 items-center gap-1.5 border-b-2 px-3 py-3.5 text-xs font-semibold transition sm:text-[13px] ${
                  isActive
                    ? "border-brand-400 text-white"
                    : "border-transparent text-zinc-400 hover:border-carbon-700 hover:text-zinc-100"
                }`}
              >
                <Icon className={`h-3.5 w-3.5 ${isActive ? "text-brand-400" : ""}`} />
                <span>{item.label}</span>
                {showAlertBadge ? (
                  <span
                    className={`ml-0.5 inline-flex h-4 min-w-4 items-center justify-center rounded px-1 font-mono text-[10px] font-bold ${
                      triggeredAlertCount > 0
                        ? "bg-brand-500 text-carbon-950"
                        : "bg-carbon-800 text-zinc-300"
                    }`}
                  >
                    {triggeredAlertCount > 0 ? triggeredAlertCount : activeAlertCount}
                  </span>
                ) : null}
              </Link>
            );
          })}
        </nav>

        {/* Right Controls */}
        <div className="order-2 flex items-center gap-2 py-2.5 md:order-3">
          {/* Feed Mode Indicator */}
          <div
            className="hidden items-center gap-1.5 rounded-md border border-carbon-700 bg-carbon-900 px-2 py-1 font-mono text-[10px] font-semibold tracking-wider text-zinc-400 xl:flex"
            title="Hibrit piyasa veri kaynağı durumu"
          >
            <span className={`h-1.5 w-1.5 animate-pulse rounded-full ${modeBadge.dot}`} />
            <span>{modeBadge.label}</span>
          </div>

          {/* Currency Switcher */}
          <div className="flex items-center rounded-lg border border-carbon-700 bg-carbon-900 p-0.5 font-mono text-[11px] font-semibold">
            <button
              type="button"
              onClick={() => setCurrency("TRY")}
              className={`rounded-md px-2 py-1 transition ${
                currency === "TRY"
                  ? "bg-brand-600 text-white"
                  : "text-zinc-400 hover:text-white"
              }`}
            >
              TRY
            </button>
            <button
              type="button"
              onClick={() => setCurrency("USD")}
              className={`rounded-md px-2 py-1 transition ${
                currency === "USD"
                  ? "bg-brand-600 text-white"
                  : "text-zinc-400 hover:text-white"
              }`}
            >
              USD
            </button>
          </div>

          {/* Auth Controls */}
          {user ? (
            <div className="flex items-center gap-2">
              <div className="hidden items-center gap-2 rounded-lg border border-carbon-700 bg-carbon-900 px-2.5 py-1.5 sm:flex">
                <div className="flex h-5 w-5 items-center justify-center rounded bg-brand-600/25 font-mono text-[11px] font-bold text-brand-300">
                  {user.name.slice(0, 1).toUpperCase()}
                </div>
                <span className="max-w-[110px] truncate text-xs font-semibold text-zinc-200">
                  {user.name}
                </span>
              </div>
              <button
                type="button"
                onClick={async () => {
                  await logout();
                  router.refresh();
                }}
                className="fw-btn-ghost px-2.5 py-1.5 text-xs"
                title="Çıkış Yap"
              >
                <LogOut className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">Çıkış</span>
              </button>
            </div>
          ) : (
            <div className="flex items-center gap-1.5">
              <Link href="/giris" className="fw-btn-ghost px-3 py-1.5 text-xs">
                <LogIn className="h-3.5 w-3.5" />
                <span>Giriş</span>
              </Link>
              <Link href="/kayit" className="fw-btn-primary px-3 py-1.5 text-xs">
                <UserPlus className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">Kayıt Ol</span>
              </Link>
            </div>
          )}
        </div>
      </div>
    </header>
  );
}
