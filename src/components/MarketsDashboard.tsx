"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowLeftRight,
  BellPlus,
  Briefcase,
  CandlestickChart,
  Newspaper,
  Radio,
  RefreshCw,
  Search,
  Star,
  TrendingDown,
  TrendingUp,
} from "lucide-react";
import { useApp } from "@/components/AppProvider";
import { Sparkline } from "@/components/Sparkline";
import { AssetCategory, CATEGORY_LABELS } from "@/lib/assets";
import { formatNumber, formatPercent, formatPrice, formatRelativeTimeTR } from "@/lib/format";
import type { MacroOverviewResponse } from "@/lib/macro-news";

type FilterTab = "ALL" | "FAVORITES" | AssetCategory;

const KPI_SYMBOLS = ["GRAMALTIN", "XAUUSD", "BTCUSDT", "ETHUSDT", "THYAO.IS", "NVDA"];

const CATEGORY_BADGE_STYLE: Record<AssetCategory, string> = {
  METAL: "border-cyan-500/35 bg-cyan-500/10 text-cyan-300",
  CRYPTO: "border-indigo-500/35 bg-indigo-500/10 text-indigo-300",
  BIST: "border-sky-500/35 bg-sky-500/10 text-sky-300",
  US_STOCK: "border-emerald-500/35 bg-emerald-500/10 text-emerald-300",
};

const CATEGORY_SHORT: Record<AssetCategory, string> = {
  METAL: "Maden",
  CRYPTO: "Kripto",
  BIST: "BIST",
  US_STOCK: "ABD",
};

export function MarketsDashboard() {
  const router = useRouter();
  const {
    user,
    loginAsDemo,
    currency,
    snapshot,
    quoteMap,
    isLoadingMarkets,
    refreshMarkets,
    watchlist,
    toggleWatchlist,
  } = useApp();

  const [activeTab, setActiveTab] = useState<FilterTab>("ALL");
  const [searchQuery, setSearchQuery] = useState("");
  const [isRefreshing, setIsRefreshing] = useState(false);

  const [convAmount, setConvAmount] = useState("10000");
  const [convFrom, setConvFrom] = useState("TRY");
  const [convTo, setConvTo] = useState("GRAMALTIN");

  const [macroPreview, setMacroPreview] = useState<MacroOverviewResponse | null>(null);

  useEffect(() => {
    let active = true;
    fetch("/api/macro", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (active && d) setMacroPreview(d);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  const kpiCards = useMemo(() => {
    return KPI_SYMBOLS.map((sym) => quoteMap.get(sym)).filter(
      (q): q is NonNullable<typeof q> => Boolean(q)
    );
  }, [quoteMap]);

  const filteredQuotes = useMemo(() => {
    if (!snapshot) return [];
    const q = searchQuery.trim().toLowerCase();
    return snapshot.quotes.filter((item) => {
      if (activeTab === "FAVORITES" && !watchlist.includes(item.symbol)) return false;
      if (
        activeTab !== "ALL" &&
        activeTab !== "FAVORITES" &&
        item.category !== activeTab
      ) {
        return false;
      }
      if (!q) return true;
      return (
        item.symbol.toLowerCase().includes(q) ||
        item.shortCode.toLowerCase().includes(q) ||
        item.name.toLowerCase().includes(q)
      );
    });
  }, [snapshot, activeTab, watchlist, searchQuery]);

  const converterOptions = useMemo(() => {
    const base = [
      { id: "TRY", label: "Türk Lirası (₺ TRY)", priceTRY: 1 },
      {
        id: "USD",
        label: "ABD Doları ($ USD)",
        priceTRY: snapshot?.fx.usdTry ?? 42.85,
      },
      {
        id: "EUR",
        label: "Euro (€ EUR)",
        priceTRY: snapshot?.fx.eurTry ?? 46.4,
      },
    ];
    const assetOpts = (snapshot?.quotes ?? []).map((q) => ({
      id: q.symbol,
      label: `${q.shortCode} — ${q.name}`,
      priceTRY: q.priceTRY,
    }));
    return [...base, ...assetOpts];
  }, [snapshot]);

  const convertedValue = useMemo(() => {
    const amount = Number(convAmount);
    if (!Number.isFinite(amount) || amount <= 0) return 0;
    const fromOpt = converterOptions.find((o) => o.id === convFrom);
    const toOpt = converterOptions.find((o) => o.id === convTo);
    if (!fromOpt || !toOpt || toOpt.priceTRY <= 0) return 0;
    const inTry = amount * fromOpt.priceTRY;
    return inTry / toOpt.priceTRY;
  }, [convAmount, convFrom, convTo, converterOptions]);

  const handleManualRefresh = async () => {
    setIsRefreshing(true);
    await refreshMarkets(true);
    setTimeout(() => setIsRefreshing(false), 400);
  };

  const tabs: Array<{ id: FilterTab; label: string }> = [
    { id: "ALL", label: "Tümü" },
    { id: "FAVORITES", label: `İzleme Listesi (${watchlist.length})` },
    { id: "METAL", label: CATEGORY_LABELS.METAL },
    { id: "CRYPTO", label: CATEGORY_LABELS.CRYPTO },
    { id: "BIST", label: CATEGORY_LABELS.BIST },
    { id: "US_STOCK", label: CATEGORY_LABELS.US_STOCK },
  ];

  return (
    <div className="space-y-5">
      {/* Compact Institutional Terminal Header Bar */}
      <section className="fw-card relative overflow-hidden p-5">
        <div className="pointer-events-none absolute -right-20 -top-20 h-56 w-56 rounded-full bg-brand-600/15 blur-3xl" />
        <div className="relative flex flex-col justify-between gap-4 lg:flex-row lg:items-center">
          <div>
            <div className="inline-flex items-center gap-2 rounded-md border border-brand-400/30 bg-brand-500/10 px-2.5 py-1 font-mono text-[11px] font-semibold uppercase tracking-wider text-brand-300">
              <Radio className="h-3.5 w-3.5 text-brand-400" />
              <span>Multi-Asset Terminal • Emtia / Kripto / BIST / NASDAQ</span>
            </div>
            <h1 className="mt-2.5 text-2xl font-bold tracking-tight text-white sm:text-3xl">
              Piyasa Akışı ve{" "}
              <span className="bg-gradient-to-r from-brand-300 to-brand-600 bg-clip-text text-transparent">
                Teknik Analiz Masası
              </span>
            </h1>
            <p className="mt-1 max-w-2xl text-sm text-zinc-400">
              Kıymetli madenler, kripto ve hisseleri gerçek zamanlı takip edin; mum grafikleri
              üzerinde çizim yapın, portföy ve hedef alarmlarınızı tek merkezden yönetin.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2.5">
            <Link href="/grafik?symbol=GRAMALTIN" className="fw-btn-primary">
              <CandlestickChart className="h-4 w-4" />
              <span>Grafik Terminalini Aç</span>
            </Link>
            {!user ? (
              <button
                type="button"
                onClick={async () => {
                  const ok = await loginAsDemo();
                  if (ok) router.refresh();
                }}
                className="fw-btn-ghost"
              >
                <Briefcase className="h-4 w-4 text-brand-400" />
                <span>Demo Hesabıyla Dene</span>
              </button>
            ) : (
              <Link href="/portfoy" className="fw-btn-ghost">
                <Briefcase className="h-4 w-4 text-brand-400" />
                <span>Portföyüme Git</span>
              </Link>
            )}
          </div>
        </div>

        {/* FX Reference Strip */}
        {snapshot ? (
          <div className="mt-4 flex flex-wrap items-center gap-4 border-t border-carbon-800 pt-3.5 font-mono text-xs text-zinc-400">
            <div className="flex items-center gap-2">
              <span className="text-zinc-500">USD/TRY</span>
              <span className="font-semibold text-white tabular-nums">
                {formatNumber(snapshot.fx.usdTry, 2)} ₺
              </span>
              <span
                className={
                  snapshot.fx.usdTryChangePct >= 0 ? "text-[#00c087]" : "text-[#f6465d]"
                }
              >
                {formatPercent(snapshot.fx.usdTryChangePct)}
              </span>
            </div>
            <span className="text-carbon-700">|</span>
            <div className="flex items-center gap-2">
              <span className="text-zinc-500">EUR/TRY</span>
              <span className="font-semibold text-white tabular-nums">
                {formatNumber(snapshot.fx.eurTry, 2)} ₺
              </span>
              <span
                className={
                  snapshot.fx.eurTryChangePct >= 0 ? "text-[#00c087]" : "text-[#f6465d]"
                }
              >
                {formatPercent(snapshot.fx.eurTryChangePct)}
              </span>
            </div>
            <span className="text-carbon-700">|</span>
            <div className="flex items-center gap-1.5">
              <span className="text-zinc-500">SENKRON:</span>
              <span className="text-brand-300">
                {new Date(snapshot.updatedAt).toLocaleTimeString("tr-TR")}
              </span>
            </div>
          </div>
        ) : null}
      </section>

      {/* 6 KPI Sparkline Tiles */}
      <section className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">
        {isLoadingMarkets && kpiCards.length === 0
          ? Array.from({ length: 6 }).map((_, idx) => (
              <div key={idx} className="fw-card h-28 animate-pulse bg-carbon-900/60 p-4" />
            ))
          : kpiCards.map((q) => {
              const price = currency === "TRY" ? q.priceTRY : q.priceUSD;
              const isPos = q.changePct24h >= 0;
              return (
                <Link
                  key={q.symbol}
                  href={`/grafik?symbol=${encodeURIComponent(q.symbol)}`}
                  className="fw-card-hover group flex flex-col justify-between p-3.5"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="truncate text-[11px] font-semibold text-zinc-400 group-hover:text-brand-300">
                        {q.name}
                      </p>
                      <p className="mt-1 font-mono text-base font-bold text-white tabular-nums">
                        {formatPrice(price, currency, true)}
                      </p>
                    </div>
                    <span
                      className={`inline-flex shrink-0 items-center gap-0.5 rounded px-1.5 py-0.5 font-mono text-[10px] font-bold tabular-nums ${
                        isPos
                          ? "bg-[#00c087]/15 text-[#00c087]"
                          : "bg-[#f6465d]/15 text-[#f6465d]"
                      }`}
                    >
                      {isPos ? (
                        <TrendingUp className="h-3 w-3" />
                      ) : (
                        <TrendingDown className="h-3 w-3" />
                      )}
                      {formatPercent(q.changePct24h)}
                    </span>
                  </div>
                  <div className="mt-3 flex items-end justify-between">
                    <span className="font-mono text-[10px] text-zinc-500">
                      {q.shortCode} · %{q.spreadPct.toFixed(2)}
                    </span>
                    <Sparkline data={q.sparkline} positive={isPos} width={80} height={22} />
                  </div>
                </Link>
              );
            })}
      </section>

      {/* Main Two-Column Terminal Layout */}
      <div className="grid grid-cols-1 gap-5 xl:grid-cols-12">
        {/* Left: Live Market Screener Table */}
        <section className="fw-card overflow-hidden xl:col-span-8">
          <div className="border-b border-carbon-800 p-4">
            <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
              <div>
                <h2 className="text-base font-bold text-white">Piyasa Tarayıcı</h2>
                <p className="text-xs text-zinc-400">
                  Herhangi bir varlığa tıklayıp çizim araçlı grafik terminaline geçebilirsiniz.
                </p>
              </div>
              <div className="flex items-center gap-2">
                <div className="relative flex-1 sm:w-64">
                  <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-zinc-500" />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Ara: Gram, BTC, THYAO, NVDA..."
                    className="fw-input py-1.5 pl-8 text-xs"
                  />
                </div>
                <button
                  type="button"
                  onClick={handleManualRefresh}
                  className="fw-btn-ghost px-2.5 py-1.5"
                  title="Fiyatları Yenile"
                >
                  <RefreshCw
                    className={`h-3.5 w-3.5 ${isRefreshing ? "animate-spin text-brand-400" : ""}`}
                  />
                </button>
              </div>
            </div>

            {/* Category Tabs */}
            <div className="mt-3.5 flex flex-wrap gap-1.5">
              {tabs.map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveTab(tab.id)}
                  className={`rounded-md px-3 py-1.5 text-xs font-semibold transition ${
                    activeTab === tab.id
                      ? "bg-brand-600 text-white"
                      : "border border-carbon-700 bg-carbon-950 text-zinc-400 hover:border-brand-400/50 hover:text-zinc-100"
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full min-w-[680px] text-left text-sm">
              <thead>
                <tr className="border-b border-carbon-800 bg-carbon-950/70 font-mono text-[10px] font-semibold uppercase tracking-wider text-zinc-500">
                  <th className="py-2.5 pl-4 pr-2">Sembol / Varlık</th>
                  <th className="px-3 py-2.5 text-right">Alış</th>
                  <th className="px-3 py-2.5 text-right">Satış</th>
                  <th className="px-3 py-2.5 text-right">24s %</th>
                  <th className="hidden px-3 py-2.5 text-right md:table-cell">24s Grafik</th>
                  <th className="py-2.5 pl-2 pr-4 text-right">Aksiyon</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-carbon-800/80">
                {filteredQuotes.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="py-12 text-center text-xs text-zinc-500">
                      Aramanıza uygun varlık bulunamadı.
                    </td>
                  </tr>
                ) : (
                  filteredQuotes.map((q) => {
                    const buy = currency === "TRY" ? q.buyTRY : q.buyUSD;
                    const sell = currency === "TRY" ? q.sellTRY : q.sellUSD;
                    const isPos = q.changePct24h >= 0;
                    const isFav = watchlist.includes(q.symbol);

                    return (
                      <tr
                        key={q.symbol}
                        className="group transition-colors hover:bg-carbon-850/90"
                      >
                        <td className="py-2.5 pl-4 pr-2">
                          <div className="flex items-center gap-2.5">
                            <button
                              type="button"
                              onClick={() => toggleWatchlist(q.symbol)}
                              className={`rounded p-1 transition ${
                                isFav
                                  ? "text-brand-400"
                                  : "text-zinc-600 hover:text-brand-300"
                              }`}
                              title={isFav ? "İzleme listesinden çıkar" : "İzleme listesine ekle"}
                            >
                              <Star
                                className="h-3.5 w-3.5"
                                fill={isFav ? "currentColor" : "none"}
                              />
                            </button>
                            <Link
                              href={`/grafik?symbol=${encodeURIComponent(q.symbol)}`}
                              className="min-w-0"
                            >
                              <div className="flex items-center gap-2">
                                <span className="text-xs font-semibold text-zinc-100 group-hover:text-brand-300 sm:text-sm">
                                  {q.name}
                                </span>
                                <span
                                  className={`rounded border px-1.5 py-0.5 font-mono text-[9px] font-semibold uppercase ${
                                    CATEGORY_BADGE_STYLE[q.category]
                                  }`}
                                >
                                  {CATEGORY_SHORT[q.category]}
                                </span>
                              </div>
                              <p className="mt-0.5 font-mono text-[10px] text-zinc-500">
                                {q.shortCode} · Makas %{q.spreadPct.toFixed(2)}
                              </p>
                            </Link>
                          </div>
                        </td>
                        <td className="px-3 py-2.5 text-right font-mono text-xs text-zinc-300 tabular-nums">
                          {formatPrice(buy, currency)}
                        </td>
                        <td className="px-3 py-2.5 text-right font-mono text-xs font-semibold text-white tabular-nums">
                          {formatPrice(sell, currency)}
                        </td>
                        <td className="px-3 py-2.5 text-right">
                          <span
                            className={`inline-flex items-center justify-end rounded px-2 py-0.5 font-mono text-[11px] font-semibold tabular-nums ${
                              isPos
                                ? "bg-[#00c087]/15 text-[#00c087]"
                                : "bg-[#f6465d]/15 text-[#f6465d]"
                            }`}
                          >
                            {isPos ? "▲" : "▼"} {formatPercent(q.changePct24h)}
                          </span>
                        </td>
                        <td className="hidden px-3 py-2.5 text-right md:table-cell">
                          <div className="inline-flex justify-end">
                            <Sparkline
                              data={q.sparkline}
                              positive={isPos}
                              width={78}
                              height={22}
                            />
                          </div>
                        </td>
                        <td className="py-2.5 pl-2 pr-4 text-right">
                          <div className="inline-flex items-center gap-1.5">
                            <Link
                              href={`/grafik?symbol=${encodeURIComponent(q.symbol)}`}
                              className="rounded-md border border-carbon-700 bg-carbon-950 px-2 py-1.5 text-xs text-zinc-300 transition hover:border-brand-400 hover:text-brand-300"
                              title="Grafik Terminalinde Aç"
                            >
                              <CandlestickChart className="h-3.5 w-3.5" />
                            </Link>
                            <Link
                              href={`/alarmlar?symbol=${encodeURIComponent(q.symbol)}`}
                              className="rounded-md border border-carbon-700 bg-carbon-950 px-2 py-1.5 text-xs text-zinc-300 transition hover:border-brand-400 hover:text-brand-300"
                              title="Fiyat Alarmı Kur"
                            >
                              <BellPlus className="h-3.5 w-3.5" />
                            </Link>
                          </div>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </section>

        {/* Right Terminal Rail: Quick Converter + Macro Briefing */}
        <aside className="space-y-5 xl:col-span-4">
          {/* Quick Converter */}
          <div className="fw-card p-5">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-white">Hızlı Varlık Çevirici</h3>
              <span className="rounded border border-brand-400/30 bg-brand-500/10 px-2 py-0.5 font-mono text-[10px] font-semibold text-brand-300">
                ANLIK
              </span>
            </div>
            <p className="mt-1 text-xs text-zinc-400">
              TL, döviz, kıymetli maden, kripto ve hisse arası anlık dönüşüm.
            </p>

            <div className="mt-4 space-y-3">
              <div>
                <label className="mb-1 block text-xs font-medium text-zinc-400">
                  Miktar
                </label>
                <input
                  type="number"
                  min="0"
                  step="any"
                  value={convAmount}
                  onChange={(e) => setConvAmount(e.target.value)}
                  className="fw-input font-mono"
                />
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {["10000", "50000", "100000", "250000"].map((preset) => (
                    <button
                      key={preset}
                      type="button"
                      onClick={() => {
                        setConvFrom("TRY");
                        setConvAmount(preset);
                      }}
                      className="rounded border border-carbon-700 bg-carbon-950 px-2 py-1 font-mono text-[10px] text-zinc-300 hover:border-brand-400 hover:text-brand-300"
                    >
                      {(Number(preset) / 1000).toLocaleString("tr-TR")}K ₺
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-zinc-400">
                  Kaynak
                </label>
                <select
                  value={convFrom}
                  onChange={(e) => setConvFrom(e.target.value)}
                  className="fw-input"
                >
                  {converterOptions.map((o) => (
                    <option key={o.id} value={o.id}>
                      {o.label}
                    </option>
                  ))}
                </select>
              </div>

              <div className="flex justify-center">
                <button
                  type="button"
                  onClick={() => {
                    setConvFrom(convTo);
                    setConvTo(convFrom);
                  }}
                  className="rounded-lg border border-carbon-700 bg-carbon-950 p-1.5 text-brand-400 transition hover:border-brand-400 hover:bg-brand-500/10"
                  title="Yönü değiştir"
                >
                  <ArrowLeftRight className="h-4 w-4 rotate-90" />
                </button>
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-zinc-400">
                  Hedef
                </label>
                <select
                  value={convTo}
                  onChange={(e) => setConvTo(e.target.value)}
                  className="fw-input"
                >
                  {converterOptions.map((o) => (
                    <option key={o.id} value={o.id}>
                      {o.label}
                    </option>
                  ))}
                </select>
              </div>

              <div className="rounded-lg border border-brand-500/35 bg-carbon-950 p-3.5">
                <p className="font-mono text-[10px] uppercase tracking-wider text-zinc-500">
                  Hesaplanan Karşılık
                </p>
                <p className="mt-1 font-mono text-xl font-bold text-brand-300 tabular-nums">
                  {formatNumber(convertedValue, convertedValue < 1 ? 6 : 3)}{" "}
                  <span className="text-xs font-semibold text-zinc-400">
                    {convTo === "TRY"
                      ? "₺"
                      : convTo === "USD"
                        ? "$"
                        : convTo === "EUR"
                          ? "€"
                          : quoteMap.get(convTo)?.unit ?? convTo}
                  </span>
                </p>
              </div>
            </div>
          </div>

          {/* Macro Summary & Headlines */}
          <div className="fw-card p-5">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Newspaper className="h-4 w-4 text-brand-400" />
                <h3 className="text-sm font-bold text-white">Günün Makro Özeti</h3>
              </div>
              <Link
                href="/makro"
                className="text-xs font-semibold text-brand-400 hover:text-brand-300"
              >
                Tümü →
              </Link>
            </div>

            {macroPreview ? (
              <div className="mt-3 space-y-3">
                <ul className="space-y-2 text-xs leading-relaxed text-zinc-300">
                  {macroPreview.dailyBriefing.bullets.map((b, i) => (
                    <li key={i} className="flex items-start gap-2">
                      <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-brand-400" />
                      <span>{b}</span>
                    </li>
                  ))}
                </ul>

                <div className="border-t border-carbon-800 pt-3">
                  <p className="mb-2 font-mono text-[10px] font-semibold uppercase tracking-wider text-zinc-500">
                    Son Başlıklar
                  </p>
                  <div className="space-y-2">
                    {macroPreview.news.slice(0, 3).map((item) => (
                      <Link
                        key={item.id}
                        href="/makro"
                        className="block rounded-lg border border-carbon-800 bg-carbon-950 p-3 transition hover:border-brand-400/50"
                      >
                        <p className="line-clamp-2 text-xs font-semibold text-zinc-100">
                          {item.title}
                        </p>
                        <div className="mt-1.5 flex items-center justify-between text-[10px] text-zinc-500">
                          <span>{item.source}</span>
                          <span>{formatRelativeTimeTR(item.publishedAt)}</span>
                        </div>
                      </Link>
                    ))}
                  </div>
                </div>
              </div>
            ) : (
              <p className="mt-3 text-xs text-zinc-500">Makro veriler yükleniyor...</p>
            )}
          </div>
        </aside>
      </div>
    </div>
  );
}
