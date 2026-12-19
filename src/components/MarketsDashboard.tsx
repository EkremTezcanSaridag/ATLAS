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
  RefreshCw,
  Search,
  Sparkles,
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
  METAL: "border-gold-500/35 bg-gold-500/10 text-gold-300",
  CRYPTO: "border-violet-500/35 bg-violet-500/10 text-violet-300",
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

  // Quick converter state
  const [convAmount, setConvAmount] = useState("10000");
  const [convFrom, setConvFrom] = useState("TRY");
  const [convTo, setConvTo] = useState("GRAMALTIN");

  // Mini macro preview state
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

  // Bidirectional converter calculation in TRY basis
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
    { id: "FAVORITES", label: `Favoriler (${watchlist.length})` },
    { id: "METAL", label: CATEGORY_LABELS.METAL },
    { id: "CRYPTO", label: CATEGORY_LABELS.CRYPTO },
    { id: "BIST", label: CATEGORY_LABELS.BIST },
    { id: "US_STOCK", label: CATEGORY_LABELS.US_STOCK },
  ];

  return (
    <div className="space-y-6">
      {/* Top Hero Banner */}
      <section className="fw-card relative overflow-hidden p-5 sm:p-6">
        <div className="pointer-events-none absolute -right-24 -top-24 h-64 w-64 rounded-full bg-gold-400/10 blur-3xl" />
        <div className="relative flex flex-col justify-between gap-4 lg:flex-row lg:items-center">
          <div>
            <div className="inline-flex items-center gap-2 rounded-full border border-gold-400/35 bg-gold-400/10 px-3 py-1 text-[11px] font-semibold text-gold-300">
              <Sparkles className="h-3.5 w-3.5" />
              <span>Çoklu Piyasa & Çizilebilir Teknik Analiz Terminali</span>
            </div>
            <h1 className="mt-2.5 text-2xl font-bold tracking-tight text-white sm:text-3xl">
              Kıymetli Madenler, Kripto ve Hisseler{" "}
              <span className="text-gold-400">Tek Ekranda</span>
            </h1>
            <p className="mt-1.5 max-w-2xl text-sm text-slate-400">
              Canlı alış/satış makasını izleyin, mum grafikleri üzerinde trend ve Fibonacci
              çizimleri kaydedin, portföyünüzü yönetin ve hedef fiyat alarmları kurun.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2.5">
            <Link href="/grafik?symbol=GRAMALTIN" className="fw-btn-gold">
              <CandlestickChart className="h-4 w-4" />
              <span>Grafik Stüdyosunu Aç</span>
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
                <Briefcase className="h-4 w-4 text-gold-400" />
                <span>Demo Hesabıyla Dene</span>
              </button>
            ) : (
              <Link href="/portfoy" className="fw-btn-ghost">
                <Briefcase className="h-4 w-4 text-gold-400" />
                <span>Portföyüme Git</span>
              </Link>
            )}
          </div>
        </div>

        {/* FX Reference Mini Strip */}
        {snapshot ? (
          <div className="mt-5 flex flex-wrap items-center gap-4 border-t border-navy-800/90 pt-4 text-xs text-slate-400">
            <div className="flex items-center gap-2">
              <span className="font-semibold text-slate-300">USD / TRY:</span>
              <span className="font-mono font-semibold text-gold-300 tabular-nums">
                {formatNumber(snapshot.fx.usdTry, 2)} ₺
              </span>
              <span
                className={
                  snapshot.fx.usdTryChangePct >= 0 ? "text-emerald-400" : "text-rose-400"
                }
              >
                {formatPercent(snapshot.fx.usdTryChangePct)}
              </span>
            </div>
            <span className="text-navy-700">•</span>
            <div className="flex items-center gap-2">
              <span className="font-semibold text-slate-300">EUR / TRY:</span>
              <span className="font-mono font-semibold text-gold-300 tabular-nums">
                {formatNumber(snapshot.fx.eurTry, 2)} ₺
              </span>
              <span
                className={
                  snapshot.fx.eurTryChangePct >= 0 ? "text-emerald-400" : "text-rose-400"
                }
              >
                {formatPercent(snapshot.fx.eurTryChangePct)}
              </span>
            </div>
            <span className="text-navy-700">•</span>
            <div className="flex items-center gap-1.5">
              <span>Son güncelleme:</span>
              <span className="font-mono text-slate-200">
                {new Date(snapshot.updatedAt).toLocaleTimeString("tr-TR")}
              </span>
            </div>
          </div>
        ) : null}
      </section>

      {/* 6 KPI Sparkline Cards */}
      <section className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">
        {isLoadingMarkets && kpiCards.length === 0
          ? Array.from({ length: 6 }).map((_, idx) => (
              <div
                key={idx}
                className="fw-card h-28 animate-pulse bg-navy-900/60 p-4"
              />
            ))
          : kpiCards.map((q) => {
              const price = currency === "TRY" ? q.priceTRY : q.priceUSD;
              const isPos = q.changePct24h >= 0;
              return (
                <Link
                  key={q.symbol}
                  href={`/grafik?symbol=${encodeURIComponent(q.symbol)}`}
                  className="fw-card-hover group flex flex-col justify-between p-4"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="truncate text-xs font-semibold text-slate-400 group-hover:text-gold-300">
                        {q.name}
                      </p>
                      <p className="mt-1 font-mono text-lg font-bold text-white tabular-nums">
                        {formatPrice(price, currency, true)}
                      </p>
                    </div>
                    <span
                      className={`inline-flex shrink-0 items-center gap-0.5 rounded-lg px-2 py-0.5 font-mono text-[11px] font-semibold tabular-nums ${
                        isPos
                          ? "bg-emerald-500/15 text-emerald-400"
                          : "bg-rose-500/15 text-rose-400"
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
                    <span className="font-mono text-[10px] text-slate-500">
                      {q.shortCode} • Makas %{q.spreadPct.toFixed(2)}
                    </span>
                    <Sparkline data={q.sparkline} positive={isPos} width={84} height={24} />
                  </div>
                </Link>
              );
            })}
      </section>

      {/* Main Two-Column Workspace */}
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
        {/* Left: Live Multi-Asset Market Table */}
        <section className="fw-card overflow-hidden xl:col-span-8">
          <div className="border-b border-navy-800 p-4 sm:p-5">
            <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
              <div>
                <h2 className="text-lg font-bold text-white">Canlı Piyasalar</h2>
                <p className="text-xs text-slate-400">
                  Bir varlığa tıklayarak çizim araçlı teknik analiz grafiğini açabilirsiniz.
                </p>
              </div>
              <div className="flex items-center gap-2">
                <div className="relative flex-1 sm:w-64">
                  <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Ara: Gram, BTC, THYAO, NVDA..."
                    className="fw-input pl-9 py-2 text-xs"
                  />
                </div>
                <button
                  type="button"
                  onClick={handleManualRefresh}
                  className="fw-btn-ghost px-2.5 py-2"
                  title="Fiyatları Yenile"
                >
                  <RefreshCw
                    className={`h-4 w-4 ${isRefreshing ? "animate-spin text-gold-400" : ""}`}
                  />
                </button>
              </div>
            </div>

            {/* Category Filter Pills */}
            <div className="mt-4 flex flex-wrap gap-1.5">
              {tabs.map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveTab(tab.id)}
                  className={`rounded-full px-3.5 py-1.5 text-xs font-semibold transition ${
                    activeTab === tab.id
                      ? "bg-gold-400 text-navy-950"
                      : "border border-navy-700 bg-navy-950/70 text-slate-300 hover:border-gold-500/40 hover:text-gold-300"
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </div>

          {/* Responsive Table */}
          <div className="overflow-x-auto">
            <table className="w-full min-w-[680px] text-left text-sm">
              <thead>
                <tr className="border-b border-navy-800 bg-navy-950/60 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                  <th className="py-3 pl-4 pr-2">Varlık</th>
                  <th className="px-3 py-3 text-right">Alış</th>
                  <th className="px-3 py-3 text-right">Satış</th>
                  <th className="px-3 py-3 text-right">24s Değişim</th>
                  <th className="hidden px-3 py-3 text-right md:table-cell">Trend</th>
                  <th className="py-3 pl-2 pr-4 text-right">İşlem</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-navy-800/70">
                {filteredQuotes.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="py-12 text-center text-sm text-slate-400">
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
                        className="group transition-colors hover:bg-navy-850/75"
                      >
                        <td className="py-3 pl-4 pr-2">
                          <div className="flex items-center gap-2.5">
                            <button
                              type="button"
                              onClick={() => toggleWatchlist(q.symbol)}
                              className={`rounded-lg p-1 transition ${
                                isFav
                                  ? "text-gold-400"
                                  : "text-slate-600 hover:text-gold-300"
                              }`}
                              title={isFav ? "Favorilerden çıkar" : "Favorilere ekle"}
                            >
                              <Star
                                className="h-4 w-4"
                                fill={isFav ? "currentColor" : "none"}
                              />
                            </button>
                            <Link
                              href={`/grafik?symbol=${encodeURIComponent(q.symbol)}`}
                              className="min-w-0"
                            >
                              <div className="flex items-center gap-2">
                                <span className="font-semibold text-white group-hover:text-gold-300">
                                  {q.name}
                                </span>
                                <span
                                  className={`rounded-md border px-1.5 py-0.5 text-[10px] font-semibold ${
                                    CATEGORY_BADGE_STYLE[q.category]
                                  }`}
                                >
                                  {CATEGORY_SHORT[q.category]}
                                </span>
                              </div>
                              <p className="mt-0.5 font-mono text-[11px] text-slate-500">
                                {q.shortCode} • Makas %{q.spreadPct.toFixed(2)}
                              </p>
                            </Link>
                          </div>
                        </td>
                        <td className="px-3 py-3 text-right font-mono text-xs text-slate-300 tabular-nums sm:text-sm">
                          {formatPrice(buy, currency)}
                        </td>
                        <td className="px-3 py-3 text-right font-mono text-xs font-semibold text-gold-300 tabular-nums sm:text-sm">
                          {formatPrice(sell, currency)}
                        </td>
                        <td className="px-3 py-3 text-right">
                          <span
                            className={`inline-flex items-center justify-end rounded-lg px-2 py-1 font-mono text-xs font-semibold tabular-nums ${
                              isPos
                                ? "bg-emerald-500/15 text-emerald-400"
                                : "bg-rose-500/15 text-rose-400"
                            }`}
                          >
                            {isPos ? "▲" : "▼"} {formatPercent(q.changePct24h)}
                          </span>
                        </td>
                        <td className="hidden px-3 py-3 text-right md:table-cell">
                          <div className="inline-flex justify-end">
                            <Sparkline
                              data={q.sparkline}
                              positive={isPos}
                              width={82}
                              height={24}
                            />
                          </div>
                        </td>
                        <td className="py-3 pl-2 pr-4 text-right">
                          <div className="inline-flex items-center gap-1.5">
                            <Link
                              href={`/grafik?symbol=${encodeURIComponent(q.symbol)}`}
                              className="rounded-lg border border-navy-700 bg-navy-950/90 px-2.5 py-1.5 text-xs font-medium text-slate-200 transition hover:border-gold-400/60 hover:text-gold-300"
                              title="Grafik ve Çizim Stüdyosunda Aç"
                            >
                              <CandlestickChart className="h-3.5 w-3.5" />
                            </Link>
                            <Link
                              href={`/alarmlar?symbol=${encodeURIComponent(q.symbol)}`}
                              className="rounded-lg border border-navy-700 bg-navy-950/90 px-2.5 py-1.5 text-xs font-medium text-slate-200 transition hover:border-gold-400/60 hover:text-gold-300"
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

        {/* Right Sidebar: Quick Converter + Macro Briefing + Quick Actions */}
        <aside className="space-y-6 xl:col-span-4">
          {/* Quick Multi-Asset Converter */}
          <div className="fw-card p-5">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-white">Hızlı Varlık Çevirici</h3>
              <span className="rounded-full border border-gold-400/30 bg-gold-400/10 px-2.5 py-0.5 text-[10px] font-semibold text-gold-300">
                Anlık Kur
              </span>
            </div>
            <p className="mt-1 text-xs text-slate-400">
              TL, döviz, altın, kripto ve hisseler arasında anlık karşılık hesaplayın.
            </p>

            <div className="mt-4 space-y-3">
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-400">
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
                      className="rounded-lg border border-navy-700 bg-navy-950 px-2 py-1 text-[11px] font-medium text-slate-300 hover:border-gold-400/50 hover:text-gold-300"
                    >
                      {(Number(preset) / 1000).toLocaleString("tr-TR")} bin ₺
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-slate-400">
                  Kaynak Varlık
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
                  className="rounded-full border border-navy-700 bg-navy-950 p-2 text-gold-400 transition hover:border-gold-400/70 hover:bg-gold-400/10"
                  title="Yönü değiştir"
                >
                  <ArrowLeftRight className="h-4 w-4 rotate-90" />
                </button>
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-slate-400">
                  Hedef Varlık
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

              <div className="rounded-xl border border-gold-400/35 bg-navy-950/90 p-3.5">
                <p className="text-[11px] text-slate-400">Yaklaşık Karşılık</p>
                <p className="mt-1 font-mono text-xl font-bold text-gold-300 tabular-nums">
                  {formatNumber(convertedValue, convertedValue < 1 ? 6 : 3)}{" "}
                  <span className="text-xs font-semibold text-slate-300">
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

          {/* Daily Macro Briefing & Latest News Mini Card */}
          <div className="fw-card p-5">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Newspaper className="h-4 w-4 text-gold-400" />
                <h3 className="text-base font-bold text-white">Günün Makro Özeti</h3>
              </div>
              <Link
                href="/makro"
                className="text-xs font-semibold text-gold-400 hover:text-gold-300"
              >
                Tümünü Gör →
              </Link>
            </div>

            {macroPreview ? (
              <div className="mt-3 space-y-3">
                <ul className="space-y-2 text-xs leading-relaxed text-slate-300">
                  {macroPreview.dailyBriefing.bullets.map((b, i) => (
                    <li key={i} className="flex items-start gap-2">
                      <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-gold-400" />
                      <span>{b}</span>
                    </li>
                  ))}
                </ul>

                <div className="border-t border-navy-800 pt-3">
                  <p className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                    Öne Çıkan Haberler
                  </p>
                  <div className="space-y-2.5">
                    {macroPreview.news.slice(0, 3).map((item) => (
                      <Link
                        key={item.id}
                        href="/makro"
                        className="block rounded-xl border border-navy-800 bg-navy-950/70 p-3 transition hover:border-gold-500/40"
                      >
                        <p className="line-clamp-2 text-xs font-semibold text-slate-100">
                          {item.title}
                        </p>
                        <div className="mt-1.5 flex items-center justify-between text-[10px] text-slate-400">
                          <span>{item.source}</span>
                          <span>{formatRelativeTimeTR(item.publishedAt)}</span>
                        </div>
                      </Link>
                    ))}
                  </div>
                </div>
              </div>
            ) : (
              <p className="mt-3 text-xs text-slate-500">Makro özet yükleniyor...</p>
            )}
          </div>
        </aside>
      </div>
    </div>
  );
}
