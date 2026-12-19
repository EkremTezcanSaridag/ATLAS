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
  Sparkles,
  UserPlus,
} from "lucide-react";
import { useApp } from "@/components/AppProvider";
import { formatPercent, formatPrice } from "@/lib/format";

const NAV_ITEMS = [
  { href: "/", label: "Piyasalar", icon: Activity },
  { href: "/grafik", label: "Grafik Stüdyosu", icon: CandlestickChart },
  { href: "/portfoy", label: "Portföy", icon: Briefcase },
  { href: "/makro", label: "Makro & Haberler", icon: Newspaper },
  { href: "/alarmlar", label: "Alarmlar", icon: Bell },
];

const TICKER_SYMBOLS = [
  "GRAMALTIN",
  "CEYREK",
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
      ? { label: "Canlı API", dot: "bg-emerald-400" }
      : snapshot?.mode === "HYBRID"
        ? { label: "Hibrit Akış", dot: "bg-gold-400" }
        : { label: "Canlı Simülasyon", dot: "bg-sky-400" };

  return (
    <header className="sticky top-0 z-40 border-b border-navy-800/90 bg-navy-950/90 backdrop-blur-xl">
      {/* Main Header Bar */}
      <div className="mx-auto flex max-w-[1440px] flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6">
        {/* Brand */}
        <Link href="/" className="group flex items-center gap-2.5">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl border border-gold-400/50 bg-gradient-to-br from-gold-400/25 via-navy-850 to-navy-950 shadow-gold transition group-hover:border-gold-300">
            <Sparkles className="h-5 w-5 text-gold-400" />
          </div>
          <div className="leading-tight">
            <span className="text-lg font-bold tracking-tight text-white">
              FIN<span className="text-gold-400">WICK</span>
            </span>
            <p className="text-[10px] font-medium uppercase tracking-widest text-slate-400">
              Piyasa & Grafik Terminali
            </p>
          </div>
        </Link>

        {/* Center Pill Navigation */}
        <nav className="order-3 flex w-full items-center justify-start gap-1 overflow-x-auto pb-1 md:order-2 md:w-auto md:justify-center md:pb-0">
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
                className={`relative inline-flex shrink-0 items-center gap-1.5 rounded-full px-3.5 py-2 text-xs font-semibold transition sm:text-sm ${
                  isActive
                    ? "border border-gold-400/75 bg-gold-400/15 text-gold-300 shadow-gold"
                    : "border border-transparent text-slate-300 hover:border-navy-700 hover:bg-navy-900 hover:text-white"
                }`}
              >
                <Icon className="h-4 w-4" />
                <span>{item.label}</span>
                {showAlertBadge ? (
                  <span
                    className={`ml-0.5 inline-flex h-5 min-w-5 items-center justify-center rounded-full px-1.5 text-[10px] font-bold ${
                      triggeredAlertCount > 0
                        ? "bg-gold-400 text-navy-950"
                        : "bg-navy-700 text-slate-200"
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
        <div className="order-2 flex items-center gap-2 md:order-3">
          {/* Feed Mode Indicator */}
          <div
            className="hidden items-center gap-1.5 rounded-full border border-navy-700/80 bg-navy-900/90 px-2.5 py-1 text-[11px] font-medium text-slate-300 xl:flex"
            title="Hibrit piyasa veri kaynağı durumu"
          >
            <span className={`h-2 w-2 animate-pulse rounded-full ${modeBadge.dot}`} />
            <span>{modeBadge.label}</span>
          </div>

          {/* Currency Toggle */}
          <div className="flex items-center rounded-xl border border-navy-700 bg-navy-900 p-0.5 text-xs font-semibold">
            <button
              type="button"
              onClick={() => setCurrency("TRY")}
              className={`rounded-lg px-2.5 py-1 transition ${
                currency === "TRY"
                  ? "bg-gold-400 text-navy-950"
                  : "text-slate-400 hover:text-white"
              }`}
            >
              ₺ TRY
            </button>
            <button
              type="button"
              onClick={() => setCurrency("USD")}
              className={`rounded-lg px-2.5 py-1 transition ${
                currency === "USD"
                  ? "bg-gold-400 text-navy-950"
                  : "text-slate-400 hover:text-white"
              }`}
            >
              $ USD
            </button>
          </div>

          {/* Auth Controls */}
          {user ? (
            <div className="flex items-center gap-2">
              <div className="hidden items-center gap-2 rounded-xl border border-navy-700 bg-navy-900 px-3 py-1.5 sm:flex">
                <div className="flex h-6 w-6 items-center justify-center rounded-full bg-gold-400/20 text-xs font-bold text-gold-300">
                  {user.name.slice(0, 1).toUpperCase()}
                </div>
                <span className="max-w-[110px] truncate text-xs font-semibold text-slate-200">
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
              <Link href="/kayit" className="fw-btn-gold px-3 py-1.5 text-xs">
                <UserPlus className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">Kayıt Ol</span>
              </Link>
            </div>
          )}
        </div>
      </div>

      {/* Live Scrolling Ticker Bar */}
      <div className="overflow-hidden border-t border-navy-800/80 bg-navy-950/95 py-1.5">
        {tickerQuotes.length > 0 ? (
          <div className="animate-marquee flex items-center gap-6 px-4">
            {[...tickerQuotes, ...tickerQuotes].map((q, idx) => {
              const price = currency === "TRY" ? q.priceTRY : q.priceUSD;
              const isPos = q.changePct24h >= 0;
              return (
                <Link
                  key={`${q.symbol}-${idx}`}
                  href={`/grafik?symbol=${encodeURIComponent(q.symbol)}`}
                  className="flex shrink-0 items-center gap-2 text-xs transition hover:opacity-85"
                >
                  <span className="font-semibold text-gold-300">{q.shortCode}</span>
                  <span className="font-mono font-medium text-slate-100 tabular-nums">
                    {formatPrice(price, currency)}
                  </span>
                  <span
                    className={`font-mono text-[11px] font-semibold tabular-nums ${
                      isPos ? "text-emerald-400" : "text-rose-400"
                    }`}
                  >
                    {isPos ? "▲" : "▼"} {formatPercent(q.changePct24h)}
                  </span>
                  <span className="text-navy-700">|</span>
                </Link>
              );
            })}
          </div>
        ) : (
          <div className="px-6 text-xs text-slate-500">
            Canlı piyasa şeridi yükleniyor...
          </div>
        )}
      </div>
    </header>
  );
}
