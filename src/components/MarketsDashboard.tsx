"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  ArrowLeftRight,
  ArrowUpRight,
  BellPlus,
  CandlestickChart,
  Flame,
  Layers,
  RefreshCw,
  Search,
  Star,
  TrendingUp,
} from "lucide-react";
import { useApp } from "@/components/AppProvider";
import { FearGreedGauge } from "@/components/FearGreedGauge";
import { CryptoGlobalPulseCard, TcmbOfficialRatesCard } from "@/components/GlobalPulseAndTcmb";
import { Sparkline } from "@/components/Sparkline";
import { WorldMarketSessions } from "@/components/WorldMarketSessions";
import { ASSET_CATALOG, AssetCategory, CATEGORY_LABELS } from "@/lib/assets";
import {
  formatCompactMoney,
  formatNumber,
  formatPercent,
  formatPrice,
  formatRelativeTimeTR,
} from "@/lib/format";
import type { MacroOverviewResponse } from "@/lib/macro-news";
import type { CandlePoint } from "@/lib/market-data";
import { apiFetch } from "@/lib/client-api";

type FilterTab = "ALL" | "FAVORITES" | AssetCategory;
type SortKey = "default" | "price" | "change" | "volume" | "marketCap";

const SPOTLIGHT_SYMBOLS = [
  { symbol: "GRAMALTIN", label: "Gram Altın" },
  { symbol: "XAUUSD", label: "Ons Altın" },
  { symbol: "BTCUSDT", label: "Bitcoin" },
  { symbol: "XU100.IS", label: "BIST 100" },
  { symbol: "THYAO.IS", label: "THYAO" },
  { symbol: "NVDA", label: "NVIDIA" },
];

const CATEGORY_SHORT: Record<AssetCategory, string> = {
  METAL: "Maden",
  CRYPTO: "Kripto",
  BIST: "BIST",
  US_STOCK: "Global",
  ETF_FUND: "ETF/Fon",
  INDEX_FX: "Endeks/Kur",
};

export function MarketsDashboard() {
  const {
    currency,
    snapshot,
    quoteMap,
    isLoadingMarkets,
    refreshMarkets,
    watchlist,
    toggleWatchlist,
  } = useApp();

  // Spotlight live chart
  const [spotSymbol, setSpotSymbol] = useState("GRAMALTIN");
  const [spotCandles, setSpotCandles] = useState<CandlePoint[]>([]);
  const [moversTab, setMoversTab] = useState<"GAINERS" | "LOSERS">("GAINERS");

  // Screener state
  const [activeTab, setActiveTab] = useState<FilterTab>("ALL");
  const [selectedSector, setSelectedSector] = useState<string>("ALL");
  const [searchQuery, setSearchQuery] = useState("");
  const [sortBy, setSortBy] = useState<SortKey>("default");
  const [sortDir, setSortDir] = useState<"desc" | "asc">("desc");
  const [showAllRows, setShowAllRows] = useState(false);
  const [isRefreshing, setIsRefreshing] = useState(false);

  // Quick converter
  const [convAmount, setConvAmount] = useState("10000");
  const [convFrom, setConvFrom] = useState("TRY");
  const [convTo, setConvTo] = useState("GRAMALTIN");

  // Macro preview
  const [macroPreview, setMacroPreview] = useState<MacroOverviewResponse | null>(null);

  useEffect(() => {
    let active = true;
    apiFetch(
      `/api/candles?symbol=${encodeURIComponent(spotSymbol)}&tf=1H&currency=${currency}`,
      { cache: "no-store" }
    )
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (active && d?.candles) {
          setSpotCandles((d.candles as CandlePoint[]).slice(-72));
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [spotSymbol, currency]);

  useEffect(() => {
    let active = true;
    apiFetch("/api/macro", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (active && d) setMacroPreview(d);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  const spotQuote = quoteMap.get(spotSymbol);
  const spotPrice = spotQuote
    ? currency === "TRY"
      ? spotQuote.priceTRY
      : spotQuote.priceUSD
    : 0;
  const spotPos = (spotQuote?.changePct24h ?? 0) >= 0;

  // Compute crisp SVG path for spotlight chart
  const spotSvg = useMemo(() => {
    if (spotCandles.length < 2) return null;
    const w = 640;
    const h = 152;
    const padX = 4;
    const padY = 10;
    const vals = spotCandles.map((c) => c.close);
    let min = vals[0];
    let max = vals[0];
    for (const v of vals) {
      if (v < min) min = v;
      if (v > max) max = v;
    }
    const range = max - min || 1;
    const coords = vals.map((v, i) => {
      const x = padX + (i / (vals.length - 1)) * (w - padX * 2);
      const y = h - padY - ((v - min) / range) * (h - padY * 2);
      return [x, y] as const;
    });
    const line = coords.map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`).join(" ");
    const area = `${padX},${h} ${line} ${(w - padX).toFixed(1)},${h}`;
    return { w, h, line, area, min, max };
  }, [spotCandles]);

  // Top movers
  const moversList = useMemo(() => {
    if (!snapshot) return [];
    const sorted = [...snapshot.quotes].sort((a, b) =>
      moversTab === "GAINERS"
        ? b.changePct24h - a.changePct24h
        : a.changePct24h - b.changePct24h
    );
    return sorted.slice(0, 5);
  }, [snapshot, moversTab]);

  // Available sectors for current category tab
  const availableSectors = useMemo(() => {
    if (!snapshot) return [];
    const set = new Set<string>();
    for (const item of snapshot.quotes) {
      if (activeTab === "FAVORITES" && !watchlist.includes(item.symbol)) continue;
      if (activeTab !== "ALL" && activeTab !== "FAVORITES" && item.category !== activeTab) continue;
      if (item.sector) set.add(item.sector);
    }
    return Array.from(set).sort((a, b) => a.localeCompare(b, "tr"));
  }, [snapshot, activeTab, watchlist]);

  // Category counts for tab pills
  const categoryCounts = useMemo(() => {
    const counts: Record<AssetCategory, number> = {
      METAL: 0,
      CRYPTO: 0,
      BIST: 0,
      US_STOCK: 0,
      ETF_FUND: 0,
      INDEX_FX: 0,
    };
    if (snapshot) {
      for (const q of snapshot.quotes) {
        counts[q.category] = (counts[q.category] ?? 0) + 1;
      }
    }
    return counts;
  }, [snapshot]);

  // Filtered & sorted table rows
  const filteredQuotes = useMemo(() => {
    if (!snapshot) return [];
    const q = searchQuery.trim().toLowerCase();
    const list = snapshot.quotes.filter((item) => {
      if (activeTab === "FAVORITES" && !watchlist.includes(item.symbol)) return false;
      if (
        activeTab !== "ALL" &&
        activeTab !== "FAVORITES" &&
        item.category !== activeTab
      ) {
        return false;
      }
      if (selectedSector !== "ALL" && item.sector !== selectedSector) {
        return false;
      }
      if (!q) return true;
      return (
        item.symbol.toLowerCase().includes(q) ||
        item.shortCode.toLowerCase().includes(q) ||
        item.name.toLowerCase().includes(q) ||
        item.sector.toLowerCase().includes(q)
      );
    });

    if (sortBy === "default") return list;
    return [...list].sort((a, b) => {
      let av = 0;
      let bv = 0;
      if (sortBy === "price") {
        av = currency === "TRY" ? a.priceTRY : a.priceUSD;
        bv = currency === "TRY" ? b.priceTRY : b.priceUSD;
      } else if (sortBy === "change") {
        av = a.changePct24h;
        bv = b.changePct24h;
      } else if (sortBy === "volume") {
        av = currency === "TRY" ? a.volume24hTRY : a.volume24hUSD;
        bv = currency === "TRY" ? b.volume24hTRY : b.volume24hUSD;
      } else if (sortBy === "marketCap") {
        av = (currency === "TRY" ? a.marketCapTRY : a.marketCapUSD) ?? 0;
        bv = (currency === "TRY" ? b.marketCapTRY : b.marketCapUSD) ?? 0;
      }
      return sortDir === "desc" ? bv - av : av - bv;
    });
  }, [snapshot, activeTab, selectedSector, watchlist, searchQuery, sortBy, sortDir, currency]);

  const visibleQuotes = useMemo(() => {
    if (showAllRows || searchQuery.trim().length > 0 || activeTab !== "ALL" || selectedSector !== "ALL") {
      return filteredQuotes;
    }
    return filteredQuotes.slice(0, 30);
  }, [filteredQuotes, showAllRows, searchQuery, activeTab, selectedSector]);

  const toggleSort = (key: SortKey) => {
    if (sortBy === key) {
      setSortDir((d) => (d === "desc" ? "asc" : "desc"));
    } else {
      setSortBy(key);
      setSortDir("desc");
    }
  };

  // Converter options
  const converterOptions = useMemo(() => {
    const base = [
      { id: "TRY", label: "Türk Lirası (TRY)", priceTRY: 1 },
      { id: "USD", label: "ABD Doları (USD)", priceTRY: snapshot?.fx.usdTry ?? 42.85 },
      { id: "EUR", label: "Euro (EUR)", priceTRY: snapshot?.fx.eurTry ?? 46.4 },
      { id: "GBP", label: "İngiliz Sterlini (GBP)", priceTRY: snapshot?.fx.gbpTry ?? 54.5 },
      { id: "CHF", label: "İsviçre Frangı (CHF)", priceTRY: snapshot?.fx.chfTry ?? 48.2 },
    ];
    const assets = (snapshot?.quotes ?? []).map((q) => ({
      id: q.symbol,
      label: `${q.shortCode} — ${q.name}`,
      priceTRY: q.priceTRY,
    }));
    return [...base, ...assets];
  }, [snapshot]);

  const convertedValue = useMemo(() => {
    const amount = Number(convAmount);
    if (!Number.isFinite(amount) || amount <= 0) return 0;
    const f = converterOptions.find((o) => o.id === convFrom);
    const t = converterOptions.find((o) => o.id === convTo);
    if (!f || !t || t.priceTRY <= 0) return 0;
    return (amount * f.priceTRY) / t.priceTRY;
  }, [convAmount, convFrom, convTo, converterOptions]);

  const handleManualRefresh = async () => {
    setIsRefreshing(true);
    await refreshMarkets(true);
    setTimeout(() => setIsRefreshing(false), 400);
  };

  const catalogCategoryCounts = useMemo(() => {
    const counts: Record<AssetCategory, number> = {
      METAL: 0,
      CRYPTO: 0,
      BIST: 0,
      US_STOCK: 0,
      ETF_FUND: 0,
      INDEX_FX: 0,
    };
    for (const a of ASSET_CATALOG) {
      counts[a.category] = (counts[a.category] ?? 0) + 1;
    }
    return counts;
  }, []);

  const marketBreadth = useMemo(() => {
    const list = snapshot?.quotes ?? [];
    if (list.length === 0) return null;
    let upCount = 0;
    let downCount = 0;
    let sumPct = 0;
    let totalVol = 0;
    const sectorStats = new Map<string, { sum: number; count: number }>();

    for (const q of list) {
      if (q.changePct24h >= 0) upCount++;
      else downCount++;
      sumPct += q.changePct24h;
      totalVol += currency === "TRY" ? q.volume24hTRY : q.volume24hUSD;
      const cur = sectorStats.get(q.sector) ?? { sum: 0, count: 0 };
      cur.sum += q.changePct24h;
      cur.count += 1;
      sectorStats.set(q.sector, cur);
    }

    let topSector: { name: string; avg: number; count: number } | null = null;
    for (const [name, stat] of sectorStats.entries()) {
      if (stat.count < 2) continue;
      const avg = stat.sum / stat.count;
      if (!topSector || avg > topSector.avg) {
        topSector = { name, avg, count: stat.count };
      }
    }

    const total = list.length;
    const upPct = Math.round((upCount / total) * 100);
    const downPct = 100 - upPct;

    return {
      total,
      upCount,
      downCount,
      upPct,
      downPct,
      avgChange: sumPct / total,
      totalVol,
      topSector,
      liveCount: snapshot?.liveCount ?? 0,
    };
  }, [snapshot, currency]);

  const totalCount = snapshot?.quotes.length ?? ASSET_CATALOG.length;

  const tabs: Array<{ id: FilterTab; label: string }> = [
    { id: "ALL", label: `Tümü (${totalCount})` },
    { id: "FAVORITES", label: `İzleme (${watchlist.length})` },
    { id: "METAL", label: `${CATEGORY_LABELS.METAL} (${categoryCounts.METAL || catalogCategoryCounts.METAL})` },
    { id: "CRYPTO", label: `${CATEGORY_LABELS.CRYPTO} (${categoryCounts.CRYPTO || catalogCategoryCounts.CRYPTO})` },
    { id: "BIST", label: `${CATEGORY_LABELS.BIST} (${categoryCounts.BIST || catalogCategoryCounts.BIST})` },
    { id: "US_STOCK", label: `${CATEGORY_LABELS.US_STOCK} (${categoryCounts.US_STOCK || catalogCategoryCounts.US_STOCK})` },
    { id: "ETF_FUND", label: `${CATEGORY_LABELS.ETF_FUND} (${categoryCounts.ETF_FUND || catalogCategoryCounts.ETF_FUND})` },
    { id: "INDEX_FX", label: `${CATEGORY_LABELS.INDEX_FX} (${categoryCounts.INDEX_FX || catalogCategoryCounts.INDEX_FX})` },
  ];

  return (
    <div className="space-y-4">
      {/* Row -1: World Market Sessions Live Strip */}
      <WorldMarketSessions />

      {/* Row 0: Live Market Breadth Strip (Canlı Piyasa Genişliği) */}
      <section className="fw-card grid grid-cols-1 divide-y divide-line sm:grid-cols-2 sm:divide-y-0 lg:grid-cols-12 lg:divide-x">
        <div className="flex flex-col justify-center gap-1.5 px-4 py-3 lg:col-span-5">
          <div className="flex items-center justify-between text-[10px] font-mono">
            <span className="flex items-center gap-1.5 font-semibold uppercase tracking-wider text-ink-faint">
              <TrendingUp className="h-3.5 w-3.5 text-accent" />
              Piyasa Genişliği
            </span>
            <Link
              href="/analiz"
              className="font-semibold text-accent hover:text-accent-hover"
            >
              Isı Haritası →
            </Link>
          </div>
          {marketBreadth ? (
            <>
              <div className="flex h-2 w-full overflow-hidden rounded-full bg-subtle">
                <div
                  className="bg-up transition-all duration-500"
                  style={{ width: `${marketBreadth.upPct}%` }}
                />
                <div
                  className="bg-down transition-all duration-500"
                  style={{ width: `${marketBreadth.downPct}%` }}
                />
              </div>
              <div className="flex items-center justify-between font-mono text-[11px] tabular-nums">
                <span className="font-semibold text-up">
                  ▲ {marketBreadth.upCount} Yükselen (%{marketBreadth.upPct})
                </span>
                <span className="font-semibold text-down">
                  ▼ {marketBreadth.downCount} Düşen (%{marketBreadth.downPct})
                </span>
              </div>
            </>
          ) : (
            <div className="h-6 animate-pulse rounded bg-subtle" />
          )}
        </div>

        <div className="flex flex-col justify-center px-4 py-3 lg:col-span-3">
          <p className="font-mono text-[10px] font-semibold uppercase tracking-wider text-ink-faint">
            Toplam 24s Hacim
          </p>
          <div className="mt-1 flex items-baseline gap-2 font-mono tabular-nums">
            <span className="text-base font-bold text-ink">
              {marketBreadth ? formatCompactMoney(marketBreadth.totalVol, currency) : "—"}
            </span>
            {marketBreadth ? (
              <span
                className={`rounded px-1.5 py-0.5 text-[10px] font-semibold ${
                  marketBreadth.avgChange >= 0
                    ? "bg-up-soft text-up"
                    : "bg-down-soft text-down"
                }`}
              >
                Ort. {formatPercent(marketBreadth.avgChange)}
              </span>
            ) : null}
          </div>
        </div>

        <div className="flex flex-col justify-center px-4 py-3 lg:col-span-2">
          <p className="flex items-center gap-1 font-mono text-[10px] font-semibold uppercase tracking-wider text-ink-faint">
            <Flame className="h-3 w-3 text-accent" />
            Lider Sektör
          </p>
          {marketBreadth?.topSector ? (
            <div className="mt-1 min-w-0">
              <p className="truncate text-xs font-bold text-ink" title={marketBreadth.topSector.name}>
                {marketBreadth.topSector.name}
              </p>
              <p
                className={`font-mono text-[11px] font-semibold tabular-nums ${
                  marketBreadth.topSector.avg >= 0 ? "text-up" : "text-down"
                }`}
              >
                {formatPercent(marketBreadth.topSector.avg)}{" "}
                <span className="text-[10px] font-normal text-ink-faint">
                  ({marketBreadth.topSector.count} varlık)
                </span>
              </p>
            </div>
          ) : (
            <p className="mt-1 font-mono text-xs text-ink-faint">—</p>
          )}
        </div>

        <div className="flex flex-col justify-center px-4 py-3 lg:col-span-2">
          <p className="flex items-center gap-1 font-mono text-[10px] font-semibold uppercase tracking-wider text-ink-faint">
            <Layers className="h-3 w-3 text-accent" />
            Aktif Evren
          </p>
          <div className="mt-1 flex items-baseline justify-between gap-2 font-mono tabular-nums">
            <span className="text-base font-bold text-ink">{totalCount}</span>
            <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-up">
              <span className="h-1.5 w-1.5 rounded-full bg-up" />
              {marketBreadth?.liveCount ?? 0} canlı
            </span>
          </div>
        </div>
      </section>

      {/* Row 1: Featured Live Chart Spotlight (8) + Top Movers (4) — Pure Data, No SaaS Hero */}
      <div className="grid grid-cols-1 gap-4 xl:grid-cols-12">
        {/* Featured Live Asset Panel */}
        <section className="fw-card flex flex-col justify-between p-4 xl:col-span-8">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line pb-3">
            <div className="flex flex-wrap items-center gap-1">
              {SPOTLIGHT_SYMBOLS.map((item) => {
                const active = item.symbol === spotSymbol;
                return (
                  <button
                    key={item.symbol}
                    type="button"
                    onClick={() => setSpotSymbol(item.symbol)}
                    className={`rounded-md px-2.5 py-1 text-xs font-semibold transition ${
                      active
                        ? "bg-elevated text-ink ring-1 ring-line-strong"
                        : "text-ink-muted hover:text-ink"
                    }`}
                  >
                    {item.label}
                  </button>
                );
              })}
            </div>

            <Link
              href={`/grafik?symbol=${encodeURIComponent(spotSymbol)}`}
              className="inline-flex items-center gap-1 text-xs font-semibold text-accent hover:text-accent-hover"
            >
              <span>Tam Grafik & Çizim</span>
              <ArrowUpRight className="h-3.5 w-3.5" />
            </Link>
          </div>

          <div className="mt-3.5 flex flex-wrap items-end justify-between gap-4">
            <div>
              <div className="flex items-center gap-2">
                <h1 className="text-base font-bold text-ink">
                  {spotQuote?.name ?? "Yükleniyor..."}
                </h1>
                <span className="font-mono text-xs text-ink-faint">
                  {spotQuote?.shortCode}
                </span>
              </div>
              <div className="mt-1 flex items-baseline gap-2.5">
                <span className="font-mono text-2xl font-bold tracking-tight text-ink tabular-nums sm:text-3xl">
                  {formatPrice(spotPrice, currency)}
                </span>
                {spotQuote ? (
                  <span
                    className={`rounded px-1.5 py-0.5 font-mono text-xs font-semibold tabular-nums ${
                      spotPos ? "bg-up-soft text-up" : "bg-down-soft text-down"
                    }`}
                  >
                    {formatPercent(spotQuote.changePct24h)}
                  </span>
                ) : null}
              </div>
            </div>

            {spotQuote ? (
              <div className="grid grid-cols-2 gap-x-4 gap-y-2 font-mono text-[11px] tabular-nums sm:grid-cols-5">
                <div>
                  <p className="text-ink-faint">ALIŞ</p>
                  <p className="mt-0.5 font-semibold text-ink">
                    {formatPrice(
                      currency === "TRY" ? spotQuote.buyTRY : spotQuote.buyUSD,
                      currency
                    )}
                  </p>
                </div>
                <div>
                  <p className="text-ink-faint">SATIŞ</p>
                  <p className="mt-0.5 font-semibold text-ink">
                    {formatPrice(
                      currency === "TRY" ? spotQuote.sellTRY : spotQuote.sellUSD,
                      currency
                    )}
                  </p>
                </div>
                <div>
                  <p className="text-ink-faint">24S HACİM</p>
                  <p className="mt-0.5 font-semibold text-ink">
                    {formatCompactMoney(
                      currency === "TRY" ? spotQuote.volume24hTRY : spotQuote.volume24hUSD,
                      currency
                    )}
                  </p>
                </div>
                <div>
                  <p className="text-ink-faint">52H ARALIK</p>
                  <p className="mt-0.5 font-semibold text-ink-muted">
                    {formatPrice(
                      currency === "TRY" ? spotQuote.low52wTRY : spotQuote.low52wUSD,
                      currency,
                      true
                    )}{" "}
                    –{" "}
                    {formatPrice(
                      currency === "TRY" ? spotQuote.high52wTRY : spotQuote.high52wUSD,
                      currency,
                      true
                    )}
                  </p>
                </div>
                <div>
                  <p className="text-ink-faint">
                    {spotQuote.peRatio ? "F/K ORANI" : "MAKAS"}
                  </p>
                  <p className="mt-0.5 font-semibold text-ink-muted">
                    {spotQuote.peRatio
                      ? `${spotQuote.peRatio.toFixed(1)}x`
                      : `%${spotQuote.spreadPct.toFixed(2)}`}
                  </p>
                </div>
              </div>
            ) : null}
          </div>

          {/* Crisp SVG Price Action Curve */}
          <div className="mt-3 rounded-md border border-line bg-subtle/60 p-2">
            {spotSvg ? (
              <svg
                viewBox={`0 0 ${spotSvg.w} ${spotSvg.h}`}
                className="h-36 w-full"
                preserveAspectRatio="none"
              >
                <defs>
                  <linearGradient id="spotGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop
                      offset="0%"
                      stopColor={spotPos ? "var(--color-up)" : "var(--color-down)"}
                      stopOpacity="0.18"
                    />
                    <stop
                      offset="100%"
                      stopColor={spotPos ? "var(--color-up)" : "var(--color-down)"}
                      stopOpacity="0.0"
                    />
                  </linearGradient>
                </defs>
                <line
                  x1="0"
                  y1={spotSvg.h * 0.25}
                  x2={spotSvg.w}
                  y2={spotSvg.h * 0.25}
                  stroke="var(--border-line)"
                  strokeDasharray="3 3"
                />
                <line
                  x1="0"
                  y1={spotSvg.h * 0.5}
                  x2={spotSvg.w}
                  y2={spotSvg.h * 0.5}
                  stroke="var(--border-line)"
                  strokeDasharray="3 3"
                />
                <line
                  x1="0"
                  y1={spotSvg.h * 0.75}
                  x2={spotSvg.w}
                  y2={spotSvg.h * 0.75}
                  stroke="var(--border-line)"
                  strokeDasharray="3 3"
                />
                <polygon points={spotSvg.area} fill="url(#spotGrad)" />
                <polyline
                  fill="none"
                  stroke={spotPos ? "var(--color-up)" : "var(--color-down)"}
                  strokeWidth="1.8"
                  points={spotSvg.line}
                />
              </svg>
            ) : (
              <div className="flex h-36 items-center justify-center font-mono text-xs text-ink-faint">
                Grafik verisi hazırlanıyor...
              </div>
            )}
          </div>
        </section>

        {/* Top Movers Panel */}
        <section className="fw-card flex flex-col p-4 xl:col-span-4">
          <div className="flex items-center justify-between border-b border-line pb-3">
            <h2 className="text-sm font-bold text-ink">Günün Hareketlileri</h2>
            <div className="flex rounded-md border border-line bg-subtle p-0.5 text-[11px] font-semibold">
              <button
                type="button"
                onClick={() => setMoversTab("GAINERS")}
                className={`rounded px-2 py-0.5 transition ${
                  moversTab === "GAINERS"
                    ? "bg-panel text-up shadow-sm"
                    : "text-ink-faint hover:text-ink"
                }`}
              >
                Yükselenler
              </button>
              <button
                type="button"
                onClick={() => setMoversTab("LOSERS")}
                className={`rounded px-2 py-0.5 transition ${
                  moversTab === "LOSERS"
                    ? "bg-panel text-down shadow-sm"
                    : "text-ink-faint hover:text-ink"
                }`}
              >
                Düşenler
              </button>
            </div>
          </div>

          <div className="mt-2 flex-1 divide-y divide-line">
            {isLoadingMarkets && moversList.length === 0 ? (
              <p className="py-10 text-center text-xs text-ink-faint">Yükleniyor...</p>
            ) : (
              moversList.map((q) => {
                const p = currency === "TRY" ? q.priceTRY : q.priceUSD;
                const pos = q.changePct24h >= 0;
                return (
                  <Link
                    key={q.symbol}
                    href={`/grafik?symbol=${encodeURIComponent(q.symbol)}`}
                    className="flex items-center justify-between py-2.5 text-xs transition hover:bg-subtle/60 -mx-2 px-2 rounded"
                  >
                    <div className="min-w-0">
                      <p className="truncate font-semibold text-ink">{q.name}</p>
                      <p className="font-mono text-[10px] text-ink-faint">
                        {q.shortCode} · {CATEGORY_SHORT[q.category]}
                      </p>
                    </div>
                    <div className="text-right font-mono tabular-nums">
                      <p className="font-semibold text-ink">
                        {formatPrice(p, currency, true)}
                      </p>
                      <p className={`text-[11px] font-semibold ${pos ? "text-up" : "text-down"}`}>
                        {formatPercent(q.changePct24h)}
                      </p>
                    </div>
                  </Link>
                );
              })
            )}
          </div>
        </section>
      </div>

      {/* Row 2: Market Table (8) + Converter & Macro Headlines (4) */}
      <div className="grid grid-cols-1 gap-4 xl:grid-cols-12">
        {/* Market Table */}
        <section className="fw-card overflow-hidden xl:col-span-8">
          <div className="space-y-3 border-b border-line p-4">
            <div className="flex flex-wrap items-center gap-1.5">
              {tabs.map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => {
                    setActiveTab(tab.id);
                    setSelectedSector("ALL");
                    setShowAllRows(false);
                  }}
                  className={`rounded-md px-2.5 py-1 text-xs font-semibold transition ${
                    activeTab === tab.id
                      ? "bg-accent text-white"
                      : "border border-line bg-subtle text-ink-muted hover:border-line-strong hover:text-ink"
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-1 flex-wrap items-center gap-2">
                <div className="relative min-w-[180px] flex-1 sm:max-w-xs">
                  <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-ink-faint" />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Sembol, şirket veya sektör ara..."
                    className="fw-input py-1.5 pl-8 text-xs"
                  />
                </div>
                {availableSectors.length > 1 ? (
                  <select
                    value={selectedSector}
                    onChange={(e) => setSelectedSector(e.target.value)}
                    aria-label="Sektör filtresi"
                    className="fw-input w-44 py-1.5 text-xs"
                  >
                    <option value="ALL">Tüm Sektörler ({availableSectors.length})</option>
                    {availableSectors.map((sec) => (
                      <option key={sec} value={sec}>
                        {sec}
                      </option>
                    ))}
                  </select>
                ) : null}
              </div>

              <div className="flex items-center gap-2">
                <span className="font-mono text-[10px] text-ink-faint">
                  {filteredQuotes.length} sonuç
                  {snapshot && snapshot.liveCount > 0 ? ` · ${snapshot.liveCount} canlı` : ""}
                </span>
                <button
                  type="button"
                  onClick={handleManualRefresh}
                  className="fw-btn-ghost px-2 py-1.5"
                  title="Yenile"
                >
                  <RefreshCw
                    className={`h-3.5 w-3.5 ${isRefreshing ? "animate-spin text-accent" : ""}`}
                  />
                </button>
              </div>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full min-w-[780px] text-left text-xs">
              <thead>
                <tr className="border-b border-line bg-subtle/60 font-mono text-[10px] font-semibold uppercase tracking-wider text-ink-faint">
                  <th className="py-2.5 pl-4 pr-2">Varlık / Sektör</th>
                  <th className="px-2.5 py-2.5 text-right">Alış</th>
                  <th className="px-2.5 py-2.5 text-right">
                    <button
                      type="button"
                      onClick={() => toggleSort("price")}
                      className="hover:text-ink"
                    >
                      Satış {sortBy === "price" ? (sortDir === "desc" ? "↓" : "↑") : ""}
                    </button>
                  </th>
                  <th className="px-2.5 py-2.5 text-right">
                    <button
                      type="button"
                      onClick={() => toggleSort("change")}
                      className="hover:text-ink"
                    >
                      24s % {sortBy === "change" ? (sortDir === "desc" ? "↓" : "↑") : ""}
                    </button>
                  </th>
                  <th className="hidden px-2.5 py-2.5 text-right sm:table-cell">
                    <button
                      type="button"
                      onClick={() => toggleSort("volume")}
                      className="hover:text-ink"
                    >
                      24s Hacim {sortBy === "volume" ? (sortDir === "desc" ? "↓" : "↑") : ""}
                    </button>
                  </th>
                  <th className="hidden px-2.5 py-2.5 text-right lg:table-cell">
                    <button
                      type="button"
                      onClick={() => toggleSort("marketCap")}
                      className="hover:text-ink"
                    >
                      Piyasa Değeri / F/K{" "}
                      {sortBy === "marketCap" ? (sortDir === "desc" ? "↓" : "↑") : ""}
                    </button>
                  </th>
                  <th className="hidden px-2.5 py-2.5 text-right md:table-cell">Trend</th>
                  <th className="py-2.5 pl-2 pr-4 text-right">İşlem</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {visibleQuotes.length === 0 ? (
                  <tr>
                    <td colSpan={8} className="py-10 text-center text-ink-faint">
                      Eşleşen varlık bulunamadı.
                    </td>
                  </tr>
                ) : (
                  visibleQuotes.map((q) => {
                    const buy = currency === "TRY" ? q.buyTRY : q.buyUSD;
                    const sell = currency === "TRY" ? q.sellTRY : q.sellUSD;
                    const vol = currency === "TRY" ? q.volume24hTRY : q.volume24hUSD;
                    const mcap = (currency === "TRY" ? q.marketCapTRY : q.marketCapUSD) ?? 0;
                    const isPos = q.changePct24h >= 0;
                    const isFav = watchlist.includes(q.symbol);

                    return (
                      <tr
                        key={q.symbol}
                        className="group transition-colors hover:bg-elevated/70"
                      >
                        <td className="py-2.5 pl-4 pr-2">
                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() => toggleWatchlist(q.symbol)}
                              className={`p-0.5 transition ${
                                isFav
                                  ? "text-accent"
                                  : "text-ink-faint/50 hover:text-ink-muted"
                              }`}
                              title={isFav ? "İzlemeden çıkar" : "İzlemeye ekle"}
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
                              <div className="flex items-center gap-1.5">
                                <span className="truncate font-semibold text-ink group-hover:text-accent">
                                  {q.name}
                                </span>
                                <span className="shrink-0 rounded bg-subtle px-1.5 py-0.5 font-mono text-[9px] font-semibold uppercase text-ink-muted">
                                  {CATEGORY_SHORT[q.category]}
                                </span>
                                {q.source === "LIVE" ? (
                                  <span
                                    className="h-1.5 w-1.5 shrink-0 rounded-full bg-up"
                                    title="Canlı veri akışı"
                                  />
                                ) : null}
                              </div>
                              <p className="font-mono text-[10px] text-ink-faint">
                                {q.shortCode} · {q.sector} · Makas %{q.spreadPct.toFixed(2)}
                              </p>
                            </Link>
                          </div>
                        </td>
                        <td className="px-2.5 py-2.5 text-right font-mono text-ink-muted tabular-nums">
                          {formatPrice(buy, currency)}
                        </td>
                        <td className="px-2.5 py-2.5 text-right font-mono font-semibold text-ink tabular-nums">
                          {formatPrice(sell, currency)}
                        </td>
                        <td className="px-2.5 py-2.5 text-right">
                          <span
                            className={`inline-block rounded px-1.5 py-0.5 font-mono text-[11px] font-semibold tabular-nums ${
                              isPos ? "bg-up-soft text-up" : "bg-down-soft text-down"
                            }`}
                          >
                            {formatPercent(q.changePct24h)}
                          </span>
                        </td>
                        <td className="hidden px-2.5 py-2.5 text-right font-mono text-[11px] text-ink-muted tabular-nums sm:table-cell">
                          {formatCompactMoney(vol, currency)}
                        </td>
                        <td className="hidden px-2.5 py-2.5 text-right font-mono tabular-nums lg:table-cell">
                          {mcap > 0 ? (
                            <div>
                              <p className="text-[11px] font-medium text-ink">
                                {formatCompactMoney(mcap, currency)}
                              </p>
                              {q.peRatio ? (
                                <p className="text-[10px] text-ink-faint">
                                  F/K {q.peRatio.toFixed(1)}x
                                </p>
                              ) : null}
                            </div>
                          ) : (
                            <span className="text-[10px] text-ink-faint">—</span>
                          )}
                        </td>
                        <td className="hidden px-2.5 py-2.5 text-right md:table-cell">
                          <div className="inline-flex justify-end">
                            <Sparkline
                              data={q.sparkline}
                              positive={isPos}
                              width={68}
                              height={20}
                            />
                          </div>
                        </td>
                        <td className="py-2.5 pl-2 pr-4 text-right">
                          <div className="inline-flex items-center gap-1">
                            <Link
                              href={`/grafik?symbol=${encodeURIComponent(q.symbol)}`}
                              className="rounded border border-line bg-subtle p-1.5 text-ink-muted hover:border-line-strong hover:text-ink"
                              title="Grafik Stüdyosunda Aç"
                            >
                              <CandlestickChart className="h-3.5 w-3.5" />
                            </Link>
                            <Link
                              href={`/alarmlar?symbol=${encodeURIComponent(q.symbol)}`}
                              className="rounded border border-line bg-subtle p-1.5 text-ink-muted hover:border-line-strong hover:text-ink"
                              title="Alarm Kur"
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

          {activeTab === "ALL" &&
          selectedSector === "ALL" &&
          searchQuery.trim().length === 0 &&
          filteredQuotes.length > 30 ? (
            <div className="flex items-center justify-between border-t border-line bg-subtle/40 px-4 py-2.5">
              <span className="font-mono text-[11px] text-ink-faint">
                Gösterilen: {visibleQuotes.length} / {filteredQuotes.length} varlık
              </span>
              <button
                type="button"
                onClick={() => setShowAllRows((v) => !v)}
                className="rounded-md border border-line-strong bg-panel px-3 py-1 text-xs font-semibold text-ink transition hover:border-accent hover:text-accent"
              >
                {showAllRows
                  ? "İlk 30 Varlığı Göster"
                  : `Tüm ${filteredQuotes.length} Varlığı Göster`}
              </button>
            </div>
          ) : null}
        </section>

        {/* Right Column: Fear & Greed + Crypto Pulse + TCMB + Converter + Latest Headlines */}
        <aside className="space-y-4 xl:col-span-4">
          <FearGreedGauge />
          <CryptoGlobalPulseCard />
          <TcmbOfficialRatesCard compact />

          <div className="fw-card p-4">
            <div className="flex items-center justify-between border-b border-line pb-2.5">
              <h3 className="text-sm font-bold text-ink">Varlık Çevirici</h3>
              <span className="font-mono text-[10px] text-ink-faint">ANLIK KUR</span>
            </div>

            <div className="mt-3 space-y-2.5">
              <div>
                <label className="mb-1 block text-[11px] text-ink-muted">Miktar</label>
                <input
                  type="number"
                  min="0"
                  step="any"
                  value={convAmount}
                  onChange={(e) => setConvAmount(e.target.value)}
                  className="fw-input font-mono text-xs"
                />
                <div className="mt-1.5 flex gap-1">
                  {["10000", "50000", "100000", "250000"].map((preset) => (
                    <button
                      key={preset}
                      type="button"
                      onClick={() => {
                        setConvFrom("TRY");
                        setConvAmount(preset);
                      }}
                      className="flex-1 rounded border border-line bg-subtle py-1 font-mono text-[10px] text-ink-muted hover:border-line-strong hover:text-ink"
                    >
                      {(Number(preset) / 1000).toLocaleString("tr-TR")}K
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-[1fr_auto_1fr] items-end gap-1.5">
                <div>
                  <label className="mb-1 block text-[11px] text-ink-muted">Kaynak</label>
                  <select
                    value={convFrom}
                    onChange={(e) => setConvFrom(e.target.value)}
                    className="fw-input px-2 py-1.5 text-xs"
                  >
                    {converterOptions.map((o) => (
                      <option key={o.id} value={o.id}>
                        {o.label}
                      </option>
                    ))}
                  </select>
                </div>

                <button
                  type="button"
                  onClick={() => {
                    setConvFrom(convTo);
                    setConvTo(convFrom);
                  }}
                  className="mb-0.5 rounded-md border border-line bg-subtle p-1.5 text-ink-muted hover:border-line-strong hover:text-ink"
                  title="Değiştir"
                >
                  <ArrowLeftRight className="h-3.5 w-3.5" />
                </button>

                <div>
                  <label className="mb-1 block text-[11px] text-ink-muted">Hedef</label>
                  <select
                    value={convTo}
                    onChange={(e) => setConvTo(e.target.value)}
                    className="fw-input px-2 py-1.5 text-xs"
                  >
                    {converterOptions.map((o) => (
                      <option key={o.id} value={o.id}>
                        {o.label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="rounded-md border border-line bg-subtle p-3">
                <p className="font-mono text-[10px] text-ink-faint">KARŞILIK</p>
                <p className="mt-0.5 font-mono text-lg font-bold text-ink tabular-nums">
                  {formatNumber(convertedValue, convertedValue < 1 ? 6 : 3)}{" "}
                  <span className="text-xs font-medium text-ink-muted">
                    {convTo === "TRY"
                      ? "₺"
                      : convTo === "USD"
                        ? "$"
                        : convTo === "EUR"
                          ? "€"
                          : convTo === "GBP"
                            ? "£"
                            : convTo === "CHF"
                              ? "CHF"
                              : quoteMap.get(convTo)?.unit ?? convTo}
                  </span>
                </p>
              </div>
            </div>
          </div>

          <div className="fw-card p-4">
            <div className="flex items-center justify-between border-b border-line pb-2.5">
              <h3 className="text-sm font-bold text-ink">Makro & Haberler</h3>
              <Link href="/makro" className="text-xs font-semibold text-accent hover:text-accent-hover">
                Tümü →
              </Link>
            </div>
            {macroPreview ? (
              <div className="mt-2.5 divide-y divide-line">
                {macroPreview.news.slice(0, 4).map((item) => (
                  <Link
                    key={item.id}
                    href={`/makro?haber=${encodeURIComponent(item.id)}`}
                    className="block py-2.5 transition hover:opacity-85"
                  >
                    <div className="flex items-center justify-between text-[10px] text-ink-faint">
                      <span className="font-mono font-semibold text-accent">
                        {item.category}
                      </span>
                      <span>{formatRelativeTimeTR(item.publishedAt)}</span>
                    </div>
                    <p className="mt-1 line-clamp-2 text-xs font-medium leading-snug text-ink">
                      {item.title}
                    </p>
                  </Link>
                ))}
              </div>
            ) : (
              <p className="py-6 text-center text-xs text-ink-faint">Yükleniyor...</p>
            )}
          </div>
        </aside>
      </div>
    </div>
  );
}
