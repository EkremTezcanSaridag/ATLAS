"use client";

import React, { Suspense, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  Activity,
  Bell,
  Briefcase,
  Calculator,
  CandlestickChart,
  LogIn,
  LogOut,
  Menu,
  Moon,
  Newspaper,
  Radar,
  Search,
  Settings2,
  Sun,
  Users,
  X,
} from "lucide-react";
import { useApp } from "@/components/AppProvider";
import { AtlasAiWidget } from "@/components/AtlasAiWidget";
import { AtlasCoinMark } from "@/components/AtlasLogo";
import { LiveNewsToast } from "@/components/LiveNewsToast";
import { RouteTransitionLoader } from "@/components/RouteTransitionLoader";
import { ASSET_CATALOG } from "@/lib/assets";
import { BRAND } from "@/lib/brand";
import { formatNumber, formatPercent, formatPrice } from "@/lib/format";

const NAV_GROUPS = [
  {
    title: "PİYASA & ANALİZ",
    items: [
      { href: "/", label: "Piyasa Özeti", icon: Activity },
      { href: "/grafik", label: "Grafik Stüdyosu", icon: CandlestickChart },
      { href: "/analiz", label: "Piyasa Analizi", icon: Radar },
      { href: "/araclar", label: "Simülasyon & Araçlar", icon: Calculator },
      { href: "/makro", label: "Makro & Haberler", icon: Newspaper },
    ],
  },
  {
    title: "HESAP & SİSTEM",
    items: [
      { href: "/portfoy", label: "Portföyüm", icon: Briefcase },
      { href: "/alarmlar", label: "Fiyat Alarmları", icon: Bell },
      { href: "/ayarlar", label: "Sistem & Ayarlar", icon: Settings2 },
      { href: "/ekip", label: "Ekip", icon: Users },
    ],
  },
];

const TICKER_SYMBOLS = [
  "GRAMALTIN",
  "XAUUSD",
  "GRAMGUMUS",
  "XU100.IS",
  "SPX",
  "BTCUSDT",
  "ETHUSDT",
  "SOLUSDT",
  "XRPUSDT",
  "AVAXUSDT",
  "THYAO.IS",
  "ASELS.IS",
  "GARAN.IS",
  "FROTO.IS",
  "NVDA",
  "AAPL",
  "TSLA",
];

function BrandLogo() {
  return (
    <Link href="/" className="group flex items-center gap-2.5">
      <AtlasCoinMark
        size={28}
        className="transition-transform duration-500 group-hover:[transform:perspective(400px)_rotateY(180deg)]"
      />
      <div className="leading-none">
        <span className="text-[15px] font-bold tracking-tight text-ink">
          {BRAND.name}
        </span>
        <span className="ml-1.5 font-mono text-[10px] font-medium text-ink-faint">
          v{BRAND.version}
        </span>
      </div>
    </Link>
  );
}

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const {
    user,
    logout,
    loginAsDemo,
    theme,
    toggleTheme,
    currency,
    setCurrency,
    snapshot,
    quoteMap,
    watchlist,
    triggeredAlertCount,
    activeAlertCount,
  } = useApp();

  const [mobileOpen, setMobileOpen] = useState(false);
  const [quickSearch, setQuickSearch] = useState("");
  const [searchFocused, setSearchFocused] = useState(false);
  const [cmdOpen, setCmdOpen] = useState(false);
  const [cmdQuery, setCmdQuery] = useState("");

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setCmdOpen((v) => !v);
        setCmdQuery("");
      } else if (e.key === "Escape") {
        setCmdOpen(false);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  const cmdPages = useMemo(() => {
    const q = cmdQuery.trim().toLowerCase();
    const allPages = NAV_GROUPS.flatMap((g) => g.items);
    if (!q) return allPages;
    return allPages.filter(
      (p) => p.label.toLowerCase().includes(q) || p.href.toLowerCase().includes(q)
    );
  }, [cmdQuery]);

  const cmdAssets = useMemo(() => {
    const q = cmdQuery.trim().toLowerCase();
    const list = snapshot?.quotes ?? [];
    if (!q) return list.slice(0, 8);
    return list
      .filter(
        (item) =>
          item.symbol.toLowerCase().includes(q) ||
          item.shortCode.toLowerCase().includes(q) ||
          item.name.toLowerCase().includes(q) ||
          item.sector.toLowerCase().includes(q)
      )
      .slice(0, 10);
  }, [cmdQuery, snapshot]);

  const searchResults = useMemo(() => {
    const q = quickSearch.trim().toLowerCase();
    if (!q || !snapshot) return [];
    return snapshot.quotes
      .filter(
        (item) =>
          item.symbol.toLowerCase().includes(q) ||
          item.shortCode.toLowerCase().includes(q) ||
          item.name.toLowerCase().includes(q) ||
          item.sector.toLowerCase().includes(q)
      )
      .slice(0, 10);
  }, [quickSearch, snapshot]);

  const sidebarWatchQuotes = useMemo(() => {
    return watchlist
      .slice(0, 5)
      .map((sym) => quoteMap.get(sym))
      .filter((q): q is NonNullable<typeof q> => Boolean(q));
  }, [watchlist, quoteMap]);

  const tickerQuotes = useMemo(() => {
    return TICKER_SYMBOLS.map((sym) => quoteMap.get(sym)).filter(
      (q): q is NonNullable<typeof q> => Boolean(q)
    );
  }, [quoteMap]);

  const sidebarContent = (
    <div className="flex h-full flex-col bg-panel">
      <div className="flex h-12 shrink-0 items-center justify-between border-b border-line px-4">
        <BrandLogo />
        <button
          type="button"
          onClick={() => setMobileOpen(false)}
          className="rounded p-1 text-ink-muted hover:text-ink lg:hidden"
          aria-label="Menüyü kapat"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      <div className="flex-1 space-y-5 overflow-y-auto px-3 py-4">
        {NAV_GROUPS.map((group) => (
          <div key={group.title}>
            <p className="mb-1.5 px-2.5 font-mono text-[10px] font-semibold tracking-wider text-ink-faint">
              {group.title}
            </p>
            <nav className="space-y-0.5">
              {group.items.map((item) => {
                const isActive =
                  item.href === "/"
                    ? pathname === "/"
                    : pathname === item.href || pathname.startsWith(`${item.href}/`);
                const Icon = item.icon;
                const badgeCount =
                  item.href === "/alarmlar"
                    ? triggeredAlertCount > 0
                      ? triggeredAlertCount
                      : activeAlertCount
                    : 0;

                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    onClick={() => setMobileOpen(false)}
                    className={`group flex items-center justify-between rounded-md px-2.5 py-2 text-[13px] font-medium transition ${
                      isActive
                        ? "bg-elevated font-semibold text-ink"
                        : "text-ink-muted hover:bg-subtle hover:text-ink"
                    }`}
                  >
                    <span className="flex items-center gap-2.5">
                      <span
                        className={`h-4 w-0.5 rounded-full transition ${
                          isActive ? "bg-accent" : "bg-transparent"
                        }`}
                      />
                      <Icon
                        className={`h-4 w-4 ${
                          isActive ? "text-accent" : "text-ink-faint group-hover:text-ink-muted"
                        }`}
                      />
                      <span>{item.label}</span>
                    </span>
                    {badgeCount > 0 ? (
                      <span
                        className={`rounded px-1.5 py-0.5 font-mono text-[10px] font-bold ${
                          triggeredAlertCount > 0
                            ? "bg-accent text-white"
                            : "bg-subtle text-ink-muted"
                        }`}
                      >
                        {badgeCount}
                      </span>
                    ) : null}
                  </Link>
                );
              })}
            </nav>
          </div>
        ))}

        {/* Live Watchlist */}
        <div className="border-t border-line pt-4">
          <div className="mb-2 flex items-center justify-between px-2.5">
            <span className="font-mono text-[10px] font-semibold tracking-wider text-ink-faint">
              İZLEME LİSTESİ
            </span>
            <span className="font-mono text-[10px] text-ink-faint">{watchlist.length}</span>
          </div>
          <div className="space-y-0.5">
            {sidebarWatchQuotes.length === 0 ? (
              <p className="px-2.5 text-[11px] text-ink-faint">Yükleniyor...</p>
            ) : (
              sidebarWatchQuotes.map((q) => {
                const p = currency === "TRY" ? q.priceTRY : q.priceUSD;
                const pos = q.changePct24h >= 0;
                return (
                  <Link
                    key={q.symbol}
                    href={`/grafik?symbol=${encodeURIComponent(q.symbol)}`}
                    onClick={() => setMobileOpen(false)}
                    className="flex items-center justify-between rounded-md px-2.5 py-1.5 text-xs transition hover:bg-subtle"
                  >
                    <div className="min-w-0">
                      <p className="truncate font-mono text-[11px] font-semibold text-ink">
                        {q.shortCode}
                      </p>
                      <p className="truncate text-[10px] text-ink-faint">{q.name}</p>
                    </div>
                    <div className="text-right font-mono tabular-nums">
                      <p className="text-[11px] font-medium text-ink">
                        {formatPrice(p, currency, true)}
                      </p>
                      <p className={`text-[10px] ${pos ? "text-up" : "text-down"}`}>
                        {formatPercent(q.changePct24h)}
                      </p>
                    </div>
                  </Link>
                );
              })
            )}
          </div>
        </div>
      </div>

      {/* Bottom Theme + User Controls */}
      <div className="shrink-0 space-y-2 border-t border-line p-3">
        <button
          type="button"
          onClick={toggleTheme}
          className="flex w-full items-center justify-between rounded-md border border-line bg-subtle px-3 py-1.5 text-xs font-medium text-ink-muted transition hover:border-line-strong hover:text-ink"
        >
          <span className="flex items-center gap-2">
            {theme === "dark" ? (
              <Sun className="h-3.5 w-3.5 text-accent" />
            ) : (
              <Moon className="h-3.5 w-3.5 text-accent" />
            )}
            <span>{theme === "dark" ? "Açık Tema" : "Koyu Tema"}</span>
          </span>
          <span className="font-mono text-[10px] text-ink-faint">
            {theme === "dark" ? "GÜNDÜZ" : "GECE"}
          </span>
        </button>

        {user ? (
          <div className="flex items-center justify-between rounded-md border border-line bg-elevated px-2.5 py-2">
            <div className="flex min-w-0 items-center gap-2">
              <div className="flex h-6 w-6 shrink-0 items-center justify-center rounded bg-accent-soft font-mono text-[11px] font-bold text-accent">
                {user.name.slice(0, 1).toUpperCase()}
              </div>
              <div className="min-w-0">
                <p className="truncate text-xs font-semibold text-ink">{user.name}</p>
                <p className="truncate text-[10px] text-ink-faint">{user.email}</p>
              </div>
            </div>
            <button
              type="button"
              onClick={async () => {
                await logout();
                router.refresh();
              }}
              className="rounded p-1 text-ink-faint hover:bg-subtle hover:text-ink"
              title="Çıkış Yap"
            >
              <LogOut className="h-3.5 w-3.5" />
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-2 gap-1.5">
            <Link
              href="/giris"
              onClick={() => setMobileOpen(false)}
              className="fw-btn-ghost py-1.5 text-xs"
            >
              <LogIn className="h-3.5 w-3.5" />
              <span>Giriş</span>
            </Link>
            <button
              type="button"
              onClick={async () => {
                const ok = await loginAsDemo();
                setMobileOpen(false);
                if (ok) router.refresh();
              }}
              className="fw-btn-primary py-1.5 text-xs"
            >
              Demo Aç
            </button>
          </div>
        )}
      </div>
    </div>
  );

  return (
    <div className="flex min-h-screen bg-app text-ink">
      <Suspense fallback={null}>
        <RouteTransitionLoader />
      </Suspense>
      <aside className="sticky top-0 hidden h-screen w-[236px] shrink-0 border-r border-line lg:block print:hidden">
        {sidebarContent}
      </aside>

      {mobileOpen ? (
        <div className="fixed inset-0 z-50 flex lg:hidden print:hidden">
          <div className="fixed inset-0 bg-black/60" onClick={() => setMobileOpen(false)} />
          <aside className="relative z-10 h-full w-64 border-r border-line">
            {sidebarContent}
          </aside>
        </div>
      ) : null}

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 border-b border-line bg-panel/95 backdrop-blur-md print:hidden">
          <div className="flex h-12 items-center justify-between gap-3 px-4">
            <div className="flex flex-1 items-center gap-3">
              <button
                type="button"
                onClick={() => setMobileOpen(true)}
                className="rounded-md border border-line p-1.5 text-ink-muted hover:text-ink lg:hidden"
                aria-label="Menüyü aç"
              >
                <Menu className="h-4 w-4" />
              </button>

              <div className="relative w-full max-w-xs">
                <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-ink-faint" />
                <input
                  type="text"
                  value={quickSearch}
                  onFocus={() => setSearchFocused(true)}
                  onBlur={() => setTimeout(() => setSearchFocused(false), 180)}
                  onChange={(e) => setQuickSearch(e.target.value)}
                  placeholder={`${ASSET_CATALOG.length} varlıkta ara (BTC, THYAO, NVDA, BIST100)...`}
                  className="w-full rounded-md border border-line bg-subtle py-1.5 pl-8 pr-3 text-xs text-ink placeholder-ink-faint outline-none focus:border-accent"
                />
                {searchFocused && searchResults.length > 0 ? (
                  <div className="absolute left-0 right-0 top-full z-40 mt-1 max-h-80 overflow-y-auto rounded-lg border border-line-strong bg-panel shadow-xl">
                    {searchResults.map((item) => {
                      const p = currency === "TRY" ? item.priceTRY : item.priceUSD;
                      const pos = item.changePct24h >= 0;
                      return (
                        <button
                          key={item.symbol}
                          type="button"
                          onMouseDown={(e) => {
                            e.preventDefault();
                            setQuickSearch("");
                            setSearchFocused(false);
                            router.push(`/grafik?symbol=${encodeURIComponent(item.symbol)}`);
                          }}
                          className="flex w-full items-center justify-between gap-2 px-3 py-2 text-left text-xs hover:bg-elevated"
                        >
                          <div className="min-w-0">
                            <div className="flex items-center gap-1.5">
                              <span className="font-mono font-bold text-ink">{item.shortCode}</span>
                              <span className="truncate text-ink-muted">{item.name}</span>
                            </div>
                            <p className="font-mono text-[10px] text-ink-faint">{item.sector}</p>
                          </div>
                          <div className="shrink-0 text-right font-mono tabular-nums">
                            <span className="text-ink">{formatPrice(p, currency)}</span>
                            <span className={`ml-2 ${pos ? "text-up" : "text-down"}`}>
                              {formatPercent(item.changePct24h)}
                            </span>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                ) : null}
              </div>
            </div>

            <div className="flex items-center gap-3">
              {snapshot ? (
                <div className="hidden items-center gap-3 font-mono text-[11px] text-ink-muted xl:flex">
                  <span>
                    USD/TRY{" "}
                    <strong className="text-ink tabular-nums">
                      {formatNumber(snapshot.fx.usdTry, 2)}
                    </strong>
                  </span>
                  <span className="text-line-strong">|</span>
                  <span>
                    EUR/TRY{" "}
                    <strong className="text-ink tabular-nums">
                      {formatNumber(snapshot.fx.eurTry, 2)}
                    </strong>
                  </span>
                  <span className="text-line-strong">|</span>
                  <Link
                    href="/ayarlar"
                    className="inline-flex items-center gap-1.5 text-[10px] uppercase tracking-wider text-ink-faint hover:text-ink"
                  >
                    <span
                      className={`h-1.5 w-1.5 rounded-full ${
                        snapshot.mode === "LIVE" ? "bg-up" : "bg-accent"
                      }`}
                    />
                    {snapshot.mode === "LIVE"
                      ? "Canlı"
                      : snapshot.mode === "HYBRID"
                        ? "Hibrit"
                        : "Simülasyon"}
                  </Link>
                </div>
              ) : null}

              <div className="flex items-center rounded-md border border-line bg-subtle p-0.5 font-mono text-[11px] font-semibold">
                <button
                  type="button"
                  onClick={() => setCurrency("TRY")}
                  className={`rounded px-2 py-0.5 transition ${
                    currency === "TRY"
                      ? "bg-panel text-ink shadow-sm"
                      : "text-ink-faint hover:text-ink"
                  }`}
                >
                  TRY
                </button>
                <button
                  type="button"
                  onClick={() => setCurrency("USD")}
                  className={`rounded px-2 py-0.5 transition ${
                    currency === "USD"
                      ? "bg-panel text-ink shadow-sm"
                      : "text-ink-faint hover:text-ink"
                  }`}
                >
                  USD
                </button>
              </div>
            </div>
          </div>

          <div className="overflow-hidden border-t border-line bg-subtle/70 py-1">
            {tickerQuotes.length > 0 ? (
              <div className="animate-marquee flex items-center gap-5 px-4">
                {[...tickerQuotes, ...tickerQuotes].map((q, idx) => {
                  const p = currency === "TRY" ? q.priceTRY : q.priceUSD;
                  const pos = q.changePct24h >= 0;
                  return (
                    <Link
                      key={`${q.symbol}-${idx}`}
                      href={`/grafik?symbol=${encodeURIComponent(q.symbol)}`}
                      className="flex shrink-0 items-center gap-1.5 font-mono text-[11px] hover:opacity-80"
                    >
                      <span className="font-semibold text-ink">{q.shortCode}</span>
                      <span className="text-ink-muted tabular-nums">
                        {formatPrice(p, currency)}
                      </span>
                      <span className={pos ? "text-up" : "text-down"}>
                        {formatPercent(q.changePct24h)}
                      </span>
                    </Link>
                  );
                })}
              </div>
            ) : (
              <div className="px-4 font-mono text-[10px] text-ink-faint">Veriler yükleniyor...</div>
            )}
          </div>
        </header>

        <main className="mx-auto w-full max-w-[1360px] flex-1 p-4 sm:p-5">
          {children}
        </main>

        <footer className="mt-8 border-t border-line px-5 py-4 print:hidden">
          <div className="mx-auto flex max-w-[1360px] flex-col items-center justify-between gap-2 text-[11px] text-ink-faint sm:flex-row">
            <div className="flex flex-wrap items-center gap-2.5">
              <span>
                {BRAND.name} — {BRAND.tagline}
              </span>
              <span className="text-line-strong">·</span>
              <Link
                href="/ekip"
                className="inline-flex items-center gap-1 font-medium text-ink-muted transition hover:text-accent"
              >
                <Users className="h-3 w-3" />
                <span>Ekip</span>
              </Link>
            </div>
            <span>Kısayol: Ctrl+K · Veriler bilgilendirme amaçlıdır.</span>
          </div>
        </footer>
      </div>

      <LiveNewsToast />
      <AtlasAiWidget />

      {cmdOpen ? (
        <div
          className="fixed inset-0 z-50 flex items-start justify-center bg-black/60 p-4 pt-20 backdrop-blur-[2px]"
          onClick={() => setCmdOpen(false)}
        >
          <div
            className="w-full max-w-lg overflow-hidden rounded-xl border border-line-strong bg-panel shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center gap-2 border-b border-line px-3.5 py-2.5">
              <Search className="h-4 w-4 text-accent" />
              <input
                type="text"
                autoFocus
                value={cmdQuery}
                onChange={(e) => setCmdQuery(e.target.value)}
                placeholder="Sembol, şirket, sektör veya sayfa ara..."
                className="w-full bg-transparent text-sm text-ink placeholder-ink-faint outline-none"
              />
              <kbd className="rounded border border-line bg-subtle px-1.5 py-0.5 font-mono text-[10px] text-ink-faint">
                ESC
              </kbd>
            </div>
            <div className="max-h-80 overflow-y-auto p-2">
              {cmdPages.length > 0 ? (
                <div className="mb-2 border-b border-line pb-2">
                  <p className="px-2 py-1 font-mono text-[10px] font-semibold uppercase tracking-wider text-ink-faint">
                    Sayfalar ({cmdPages.length})
                  </p>
                  <div className="grid grid-cols-2 gap-1">
                    {cmdPages.map((p) => {
                      const Icon = p.icon;
                      return (
                        <button
                          key={p.href}
                          type="button"
                          onClick={() => {
                            setCmdOpen(false);
                            router.push(p.href);
                          }}
                          className="flex items-center gap-2 rounded-md px-2.5 py-1.5 text-left text-xs text-ink-muted hover:bg-elevated hover:text-ink"
                        >
                          <Icon className="h-3.5 w-3.5 text-accent" />
                          <span className="truncate font-medium">{p.label}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              ) : null}

              <p className="px-2 py-1 font-mono text-[10px] font-semibold uppercase tracking-wider text-ink-faint">
                Varlıklar ({cmdAssets.length})
              </p>
              {cmdAssets.map((item) => {
                const p = currency === "TRY" ? item.priceTRY : item.priceUSD;
                const pos = item.changePct24h >= 0;
                return (
                  <button
                    key={item.symbol}
                    type="button"
                    onClick={() => {
                      setCmdOpen(false);
                      router.push(`/grafik?symbol=${encodeURIComponent(item.symbol)}`);
                    }}
                    className="flex w-full items-center justify-between rounded-md px-2.5 py-2 text-left text-xs hover:bg-elevated"
                  >
                    <div>
                      <span className="font-mono font-bold text-ink">{item.shortCode}</span>
                      <span className="ml-2 text-ink-muted">{item.name}</span>
                      <span className="ml-2 font-mono text-[10px] text-ink-faint">
                        {item.sector}
                      </span>
                    </div>
                    <div className="font-mono tabular-nums">
                      <span className="text-ink">{formatPrice(p, currency)}</span>
                      <span className={`ml-2 ${pos ? "text-up" : "text-down"}`}>
                        {formatPercent(item.changePct24h)}
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
