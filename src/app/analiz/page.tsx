"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { Grid3X3, Network, Radar, TrendingDown, TrendingUp } from "lucide-react";
import { useApp } from "@/components/AppProvider";
import { formatCompactMoney, formatPercent, formatPrice } from "@/lib/format";
import { calculateEMA, calculateRSI, calculateSMA } from "@/lib/indicators";
import type { CandlePoint, MarketQuote } from "@/lib/market-data";
import { apiFetch } from "@/lib/client-api";

type AnalysisTab = "HEATMAP" | "CORRELATION" | "SCREENER";
type HeatmapGroup = "BIST" | "US_STOCK" | "CRYPTO" | "ETF_FUND" | "METAL_FX";
type ScreenerFilter = "ALL" | "OVERSOLD" | "OVERBOUGHT" | "GOLDEN" | "DEATH";

const CORR_SYMBOLS = [
  "GRAMALTIN",
  "XAUUSD",
  "BTCUSDT",
  "ETHUSDT",
  "XU100.IS",
  "SPX",
  "USDTRY",
  "THYAO.IS",
  "NVDA",
];

interface RectItem<T> {
  item: T;
  x: number;
  y: number;
  w: number;
  h: number;
}

/**
 * Recursive balanced binary-split Treemap layout (produces Finviz / TradingView-like near-square blocks).
 */
function layoutTreemap<T>(
  items: Array<{ item: T; weight: number }>,
  x: number,
  y: number,
  w: number,
  h: number
): RectItem<T>[] {
  if (items.length === 0 || w <= 0 || h <= 0) return [];
  if (items.length === 1) {
    return [{ item: items[0].item, x, y, w, h }];
  }

  const total = items.reduce((acc, it) => acc + it.weight, 0) || 1;
  let acc = 0;
  let splitIdx = 1;
  let bestDiff = Infinity;

  for (let i = 0; i < items.length - 1; i++) {
    acc += items[i].weight;
    const diff = Math.abs(acc - total / 2);
    if (diff < bestDiff) {
      bestDiff = diff;
      splitIdx = i + 1;
    }
  }

  const left = items.slice(0, splitIdx);
  const right = items.slice(splitIdx);
  const leftSum = left.reduce((s, it) => s + it.weight, 0);
  const ratio = leftSum / total;

  if (w >= h) {
    const lw = w * ratio;
    return [
      ...layoutTreemap(left, x, y, lw, h),
      ...layoutTreemap(right, x + lw, y, w - lw, h),
    ];
  } else {
    const lh = h * ratio;
    return [
      ...layoutTreemap(left, x, y, w, lh),
      ...layoutTreemap(right, x, y + lh, w, h - lh),
    ];
  }
}

function getHeatColor(pct: number): { bg: string; text: string } {
  if (pct >= 3.0) return { bg: "#15803d", text: "#ffffff" };
  if (pct >= 1.4) return { bg: "#166534", text: "#ecfdf5" };
  if (pct > 0.15) return { bg: "#14532d", text: "#d1fae5" };
  if (pct <= -3.0) return { bg: "#dc2626", text: "#ffffff" };
  if (pct <= -1.4) return { bg: "#b91c1c", text: "#fef2f2" };
  if (pct < -0.15) return { bg: "#7f1d1d", text: "#fee2e2" };
  return { bg: "#2b313c", text: "#e2e8f0" };
}

function pearsonCorrelation(a: number[], b: number[]): number {
  const n = Math.min(a.length, b.length);
  if (n < 5) return 0;
  let sumA = 0;
  let sumB = 0;
  for (let i = 0; i < n; i++) {
    sumA += a[i];
    sumB += b[i];
  }
  const meanA = sumA / n;
  const meanB = sumB / n;
  let num = 0;
  let denA = 0;
  let denB = 0;
  for (let i = 0; i < n; i++) {
    const da = a[i] - meanA;
    const db = b[i] - meanB;
    num += da * db;
    denA += da * da;
    denB += db * db;
  }
  const den = Math.sqrt(denA * denB);
  return den > 0 ? num / den : 0;
}

export default function AnalysisPage() {
  const { currency, snapshot } = useApp();
  const [activeTab, setActiveTab] = useState<AnalysisTab>("HEATMAP");
  const [heatmapGroup, setHeatmapGroup] = useState<HeatmapGroup>("BIST");
  const [heatmapLimit, setHeatmapLimit] = useState<number>(42);
  const [hoveredQuote, setHoveredQuote] = useState<MarketQuote | null>(null);
  const [screenerFilter, setScreenerFilter] = useState<ScreenerFilter>("ALL");

  // Correlation matrix state
  const [corrMatrix, setCorrMatrix] = useState<number[][] | null>(null);
  const [corrLoading, setCorrLoading] = useState(false);

  // Technical screener state
  const [screenerRows, setScreenerRows] = useState<
    Array<{
      symbol: string;
      shortCode: string;
      name: string;
      sector: string;
      price: number;
      changePct24h: number;
      rsi14: number;
      ema20: number;
      sma200: number;
      signal: "OVERSOLD" | "OVERBOUGHT" | "GOLDEN" | "DEATH" | "NEUTRAL";
    }>
  >([]);
  const [screenerLoading, setScreenerLoading] = useState(false);

  // Treemap sector + tile layout
  const treemapSectors = useMemo(() => {
    if (!snapshot) return [];
    const filtered = snapshot.quotes.filter((q) =>
      heatmapGroup === "METAL_FX"
        ? q.category === "METAL" || q.category === "INDEX_FX"
        : q.category === heatmapGroup
    );

    const sortedBySize = [...filtered]
      .sort(
        (a, b) =>
          (b.marketCapUSD || b.volume24hUSD || 1) - (a.marketCapUSD || a.volume24hUSD || 1)
      )
      .slice(0, heatmapLimit);

    const bySector = new Map<string, MarketQuote[]>();
    for (const q of sortedBySize) {
      const arr = bySector.get(q.sector) ?? [];
      arr.push(q);
      bySector.set(q.sector, arr);
    }

    const sectorEntries = Array.from(bySector.entries())
      .map(([sector, items]) => {
        const sortedItems = [...items].sort(
          (a, b) =>
            (b.marketCapUSD || b.volume24hUSD || 1) - (a.marketCapUSD || a.volume24hUSD || 1)
        );
        const rawWeight = sortedItems.reduce(
          (sum, it) => sum + Math.pow(Math.max(it.marketCapUSD || it.volume24hUSD || 1e7, 1e7), 0.48),
          0
        );
        const avgChange =
          sortedItems.reduce((sum, it) => sum + it.changePct24h, 0) / Math.max(1, sortedItems.length);
        return { sector, items: sortedItems, weight: rawWeight, avgChange };
      })
      .sort((a, b) => b.weight - a.weight);

    const sectorRects = layoutTreemap(
      sectorEntries.map((s) => ({ item: s, weight: s.weight })),
      0,
      0,
      100,
      100
    );

    return sectorRects.map((sr) => {
      const tileRects = layoutTreemap(
        sr.item.items.map((q) => ({
          item: q,
          weight: Math.pow(Math.max(q.marketCapUSD || q.volume24hUSD || 1e7, 1e7), 0.48),
        })),
        0,
        0,
        100,
        100
      );
      return {
        sector: sr.item.sector,
        avgChange: sr.item.avgChange,
        x: sr.x,
        y: sr.y,
        w: sr.w,
        h: sr.h,
        tiles: tileRects,
      };
    });
  }, [snapshot, heatmapGroup, heatmapLimit]);

  const groupStats = useMemo(() => {
    if (!snapshot) return { total: 0, up: 0, down: 0 };
    const filtered = snapshot.quotes.filter((q) =>
      heatmapGroup === "METAL_FX"
        ? q.category === "METAL" || q.category === "INDEX_FX"
        : q.category === heatmapGroup
    );
    const up = filtered.filter((q) => q.changePct24h >= 0).length;
    return { total: filtered.length, up, down: filtered.length - up };
  }, [snapshot, heatmapGroup]);

  // Compute Correlation Matrix when tab is active
  useEffect(() => {
    if (activeTab !== "CORRELATION" || corrMatrix !== null) return;
    let active = true;
    setCorrLoading(true);

    Promise.all(
      CORR_SYMBOLS.map((sym) =>
        apiFetch(`/api/candles?symbol=${encodeURIComponent(sym)}&tf=1D&range=1Y&currency=USD`)
          .then((r) => (r.ok ? r.json() : null))
          .then((d) => (Array.isArray(d?.candles) ? (d.candles as CandlePoint[]) : []))
          .catch(() => [] as CandlePoint[])
      )
    )
      .then((allCandles) => {
        if (!active) return;
        const returns = allCandles.map((candles) => {
          const r: number[] = [];
          for (let i = 1; i < candles.length; i++) {
            const prev = candles[i - 1].close;
            if (prev > 0) r.push((candles[i].close - prev) / prev);
          }
          return r;
        });

        const matrix = CORR_SYMBOLS.map((_, i) =>
          CORR_SYMBOLS.map((__, j) => (i === j ? 1 : pearsonCorrelation(returns[i], returns[j])))
        );
        setCorrMatrix(matrix);
      })
      .finally(() => {
        if (active) setCorrLoading(false);
      });

    return () => {
      active = false;
    };
  }, [activeTab, corrMatrix]);

  // Compute Technical Screener when tab is active
  useEffect(() => {
    if (activeTab !== "SCREENER" || screenerRows.length > 0 || !snapshot) return;
    let active = true;
    setScreenerLoading(true);

    const targets = snapshot.quotes.slice(0, 60);
    Promise.all(
      targets.map(async (q) => {
        try {
          const res = await apiFetch(
            `/api/candles?symbol=${encodeURIComponent(q.symbol)}&tf=1D&range=1Y&currency=${currency}`
          );
          const data = res.ok ? await res.json() : null;
          const candles: CandlePoint[] = Array.isArray(data?.candles) ? data.candles : [];
          if (candles.length < 30) return null;

          const rsiArr = calculateRSI(candles, 14);
          const emaArr = calculateEMA(candles, 20);
          const smaArr = calculateSMA(candles, Math.min(200, candles.length - 1));
          const rsi14 = rsiArr[rsiArr.length - 1]?.value ?? 50;
          const ema20 = emaArr[emaArr.length - 1]?.value ?? candles[candles.length - 1].close;
          const sma200 = smaArr[smaArr.length - 1]?.value ?? ema20;

          let signal: "OVERSOLD" | "OVERBOUGHT" | "GOLDEN" | "DEATH" | "NEUTRAL" = "NEUTRAL";
          if (rsi14 < 30) signal = "OVERSOLD";
          else if (rsi14 > 70) signal = "OVERBOUGHT";
          else if (ema20 > sma200 * 1.01) signal = "GOLDEN";
          else if (ema20 < sma200 * 0.99) signal = "DEATH";

          return {
            symbol: q.symbol,
            shortCode: q.shortCode,
            name: q.name,
            sector: q.sector,
            price: currency === "TRY" ? q.priceTRY : q.priceUSD,
            changePct24h: q.changePct24h,
            rsi14,
            ema20,
            sma200,
            signal,
          };
        } catch {
          return null;
        }
      })
    )
      .then((rows) => {
        if (!active) return;
        setScreenerRows(rows.filter((r): r is NonNullable<typeof r> => Boolean(r)));
      })
      .finally(() => {
        if (active) setScreenerLoading(false);
      });

    return () => {
      active = false;
    };
  }, [activeTab, screenerRows.length, snapshot, currency]);

  const filteredScreener = useMemo(() => {
    if (screenerFilter === "ALL") return screenerRows;
    return screenerRows.filter((r) => r.signal === screenerFilter);
  }, [screenerRows, screenerFilter]);

  return (
    <div className="space-y-4">
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-lg font-bold text-ink">Piyasa Analizi & Tarayıcı</h1>
          <p className="text-xs text-ink-muted">
            Oransal sektör ısı haritası (Treemap), korelasyon matrisi ve teknik sinyal tarayıcısı.
          </p>
        </div>

        <div className="flex flex-wrap gap-1.5">
          {[
            { id: "HEATMAP" as const, label: "Sektör Isı Haritası", icon: Grid3X3 },
            { id: "CORRELATION" as const, label: "Korelasyon Matrisi", icon: Network },
            { id: "SCREENER" as const, label: "Teknik Tarayıcı", icon: Radar },
          ].map((t) => {
            const Icon = t.icon;
            const active = activeTab === t.id;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setActiveTab(t.id)}
                className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold transition ${
                  active
                    ? "bg-accent text-white"
                    : "border border-line bg-panel text-ink-muted hover:text-ink"
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                <span>{t.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* TAB 1: FINVIZ / TRADINGVIEW PROPORTIONAL TREEMAP HEATMAP */}
      {activeTab === "HEATMAP" ? (
        <div className="space-y-3">
          {/* Controls + Color Scale */}
          <div className="fw-card flex flex-wrap items-center justify-between gap-3 p-3.5">
            <div className="flex flex-wrap items-center gap-1.5">
              {(
                [
                  { id: "BIST", label: "BIST Hisseleri" },
                  { id: "US_STOCK", label: "Global Hisseler" },
                  { id: "CRYPTO", label: "Kripto" },
                  { id: "ETF_FUND", label: "ETF & Fonlar" },
                  { id: "METAL_FX", label: "Emtia & Endeks" },
                ] as const
              ).map((g) => (
                <button
                  key={g.id}
                  type="button"
                  onClick={() => {
                    setHeatmapGroup(g.id);
                    setHoveredQuote(null);
                  }}
                  className={`rounded-md px-3 py-1.5 text-xs font-semibold transition ${
                    heatmapGroup === g.id
                      ? "bg-accent text-white"
                      : "border border-line bg-subtle text-ink-muted hover:text-ink"
                  }`}
                >
                  {g.label}
                </button>
              ))}

              <div className="ml-1 flex items-center rounded-md border border-line bg-subtle p-0.5 font-mono text-[10px]">
                {[
                  { n: 32, label: "İlk 32" },
                  { n: 60, label: "İlk 60" },
                  { n: 120, label: "Tümü" },
                ].map((opt) => (
                  <button
                    key={opt.n}
                    type="button"
                    onClick={() => setHeatmapLimit(opt.n)}
                    className={`rounded px-2 py-1 font-semibold transition ${
                      heatmapLimit === opt.n
                        ? "bg-panel text-ink shadow-sm"
                        : "text-ink-faint hover:text-ink"
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Color Scale Legend */}
            <div className="flex items-center gap-1 font-mono text-[10px] text-ink-muted">
              <span className="rounded px-1.5 py-0.5 text-white" style={{ backgroundColor: "#dc2626" }}>
                -3%
              </span>
              <span className="rounded px-1.5 py-0.5 text-white" style={{ backgroundColor: "#b91c1c" }}>
                -1.5%
              </span>
              <span className="rounded px-1.5 py-0.5 text-white" style={{ backgroundColor: "#2b313c" }}>
                0%
              </span>
              <span className="rounded px-1.5 py-0.5 text-white" style={{ backgroundColor: "#166534" }}>
                +1.5%
              </span>
              <span className="rounded px-1.5 py-0.5 text-white" style={{ backgroundColor: "#15803d" }}>
                +3%
              </span>
            </div>
          </div>

          {/* Live Hover Inspector Bar */}
          <div className="fw-card flex flex-wrap items-center justify-between gap-3 px-4 py-2.5 text-xs">
            {hoveredQuote ? (
              <>
                <div className="flex flex-wrap items-center gap-2.5">
                  <span className="rounded bg-elevated px-2 py-0.5 font-mono font-bold text-ink">
                    {hoveredQuote.shortCode}
                  </span>
                  <span className="font-semibold text-ink">{hoveredQuote.name}</span>
                  <span className="rounded bg-subtle px-1.5 py-0.5 font-mono text-[10px] text-ink-muted">
                    {hoveredQuote.sector}
                  </span>
                </div>
                <div className="flex flex-wrap items-center gap-4 font-mono text-xs tabular-nums">
                  <span className="font-bold text-ink">
                    {formatPrice(
                      currency === "TRY" ? hoveredQuote.priceTRY : hoveredQuote.priceUSD,
                      currency
                    )}
                  </span>
                  <span
                    className={`rounded px-1.5 py-0.5 font-bold ${
                      hoveredQuote.changePct24h >= 0
                        ? "bg-up-soft text-up"
                        : "bg-down-soft text-down"
                    }`}
                  >
                    {formatPercent(hoveredQuote.changePct24h)}
                  </span>
                  <span className="text-ink-muted">
                    Hacim:{" "}
                    <strong className="text-ink">
                      {formatCompactMoney(
                        currency === "TRY" ? hoveredQuote.volume24hTRY : hoveredQuote.volume24hUSD,
                        currency
                      )}
                    </strong>
                  </span>
                  {(currency === "TRY" ? hoveredQuote.marketCapTRY : hoveredQuote.marketCapUSD) ? (
                    <span className="text-ink-muted">
                      PD:{" "}
                      <strong className="text-ink">
                        {formatCompactMoney(
                          currency === "TRY"
                            ? hoveredQuote.marketCapTRY
                            : hoveredQuote.marketCapUSD,
                          currency
                        )}
                      </strong>
                    </span>
                  ) : null}
                  {hoveredQuote.peRatio ? (
                    <span className="text-ink-muted">
                      F/K: <strong className="text-accent">{hoveredQuote.peRatio.toFixed(1)}x</strong>
                    </span>
                  ) : null}
                </div>
              </>
            ) : (
              <div className="flex w-full flex-wrap items-center justify-between gap-2 text-ink-muted">
                <span>
                  Detayları görmek için bir kutunun üzerine gel; grafiğini açmak için tıkla. Kutu
                  boyutu piyasa değerine/hacme göredir.
                </span>
                <div className="flex items-center gap-3 font-mono text-[11px]">
                  <span className="text-up">▲ {groupStats.up} Yükselen</span>
                  <span className="text-down">▼ {groupStats.down} Düşen</span>
                </div>
              </div>
            )}
          </div>

          {/* True Proportional Treemap Canvas */}
          <div className="fw-card overflow-hidden p-1.5">
            <div className="relative h-[560px] w-full overflow-hidden rounded-md bg-[#0b0d10] sm:h-[640px]">
              {treemapSectors.map((sec) => (
                <div
                  key={sec.sector}
                  style={{
                    left: `${sec.x}%`,
                    top: `${sec.y}%`,
                    width: `${sec.w}%`,
                    height: `${sec.h}%`,
                  }}
                  className="absolute flex flex-col border-[1.5px] border-[#0b0d10] bg-[#14171c]"
                >
                  {/* Crisp Sector Header Strip */}
                  <div className="flex h-5 shrink-0 items-center justify-between gap-1 overflow-hidden bg-[#0e1116] px-1.5 font-mono text-[9px] font-bold uppercase tracking-wider text-[#cbd5e1]">
                    <span className="truncate">{sec.sector}</span>
                    {sec.w > 14 ? (
                      <span className={sec.avgChange >= 0 ? "text-up" : "text-down"}>
                        {formatPercent(sec.avgChange)}
                      </span>
                    ) : null}
                  </div>

                  {/* Proportional Tiles inside Sector */}
                  <div className="relative flex-1">
                    {sec.tiles.map((tile) => {
                      const q = tile.item;
                      const heat = getHeatColor(q.changePct24h);
                      const absW = (sec.w * tile.w) / 100;
                      const absH = (sec.h * tile.h) / 100;
                      const isLarge = absW > 11 && absH > 12;
                      const isMedium = absW > 6.5 && absH > 7.5;
                      const isTiny = absW < 4.5 || absH < 5;

                      return (
                        <Link
                          key={q.symbol}
                          href={`/grafik?symbol=${encodeURIComponent(q.symbol)}`}
                          onMouseEnter={() => setHoveredQuote(q)}
                          onFocus={() => setHoveredQuote(q)}
                          style={{
                            left: `${tile.x}%`,
                            top: `${tile.y}%`,
                            width: `${tile.w}%`,
                            height: `${tile.h}%`,
                            backgroundColor: heat.bg,
                            color: heat.text,
                          }}
                          className="group absolute flex flex-col items-center justify-center overflow-hidden border border-[#0b0d10]/85 p-1 text-center transition duration-150 hover:z-20 hover:brightness-110 hover:ring-2 hover:ring-white/85"
                        >
                          <span
                            className={`truncate font-mono font-extrabold leading-none tracking-tight ${
                              isLarge
                                ? "text-sm sm:text-base"
                                : isMedium
                                  ? "text-[11px] sm:text-xs"
                                  : isTiny
                                    ? "text-[8px]"
                                    : "text-[10px]"
                            }`}
                          >
                            {q.shortCode}
                          </span>

                          {!isTiny ? (
                            <span
                              className={`mt-0.5 font-mono font-semibold tabular-nums leading-none opacity-95 ${
                                isLarge ? "text-xs" : "text-[9px]"
                              }`}
                            >
                              {formatPercent(q.changePct24h)}
                            </span>
                          ) : null}

                          {isLarge ? (
                            <span className="mt-1 hidden font-mono text-[10px] opacity-80 sm:inline">
                              {formatPrice(
                                currency === "TRY" ? q.priceTRY : q.priceUSD,
                                currency,
                                true
                              )}
                            </span>
                          ) : null}
                        </Link>
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      ) : null}

      {/* TAB 2: CORRELATION MATRIX */}
      {activeTab === "CORRELATION" ? (
        <div className="fw-card p-4">
          <div className="mb-3 border-b border-line pb-3">
            <h2 className="text-sm font-bold text-ink">
              1 Yıllık Günlük Getiri Korelasyon Matrisi (Pearson)
            </h2>
            <p className="mt-0.5 text-xs text-ink-muted">
              +1,00 tam pozitif eş yönlü hareketi, -1,00 tam ters yönlü hareketi gösterir. Düşük
              veya negatif korelasyonlu varlıklar portföy riskini azaltır.
            </p>
          </div>

          {corrLoading || !corrMatrix ? (
            <div className="py-12 text-center font-mono text-xs text-ink-faint">
              Korelasyon matrisi hesaplanıyor...
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[680px] border-collapse font-mono text-[11px]">
                <thead>
                  <tr>
                    <th className="p-2 text-left text-ink-faint">Varlık</th>
                    {CORR_SYMBOLS.map((sym) => (
                      <th key={sym} className="p-2 text-center text-ink-muted">
                        {sym.replace(".IS", "").replace("USDT", "")}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {CORR_SYMBOLS.map((rowSym, i) => (
                    <tr key={rowSym} className="border-t border-line">
                      <td className="p-2 font-bold text-ink">
                        {rowSym.replace(".IS", "").replace("USDT", "")}
                      </td>
                      {corrMatrix[i].map((val, j) => {
                        const cellCls =
                          i === j
                            ? "bg-elevated text-ink font-bold"
                            : val >= 0.5
                              ? "bg-up/25 text-up font-semibold"
                              : val >= 0.2
                                ? "bg-up-soft text-up"
                                : val <= -0.3
                                  ? "bg-down/25 text-down font-semibold"
                                  : val < 0
                                    ? "bg-down-soft text-down"
                                    : "bg-subtle text-ink-muted";
                        return (
                          <td key={`${rowSym}-${j}`} className="p-1 text-center">
                            <div className={`rounded py-1.5 tabular-nums ${cellCls}`}>
                              {val.toFixed(2)}
                            </div>
                          </td>
                        );
                      })}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      ) : null}

      {/* TAB 3: TECHNICAL SCREENER */}
      {activeTab === "SCREENER" ? (
        <div className="fw-card overflow-hidden">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line p-4">
            <div className="flex flex-wrap items-center gap-1.5">
              {(
                [
                  { id: "ALL", label: "Tümü" },
                  { id: "OVERSOLD", label: "RSI < 30 (Aşırı Satım)" },
                  { id: "OVERBOUGHT", label: "RSI > 70 (Aşırı Alım)" },
                  { id: "GOLDEN", label: "EMA20 > SMA200 (Yükseliş)" },
                  { id: "DEATH", label: "EMA20 < SMA200 (Düşüş)" },
                ] as const
              ).map((f) => (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => setScreenerFilter(f.id)}
                  className={`rounded-md px-2.5 py-1 text-xs font-semibold transition ${
                    screenerFilter === f.id
                      ? "bg-accent text-white"
                      : "border border-line bg-subtle text-ink-muted hover:text-ink"
                  }`}
                >
                  {f.label}
                </button>
              ))}
            </div>
            <span className="font-mono text-[11px] text-ink-faint">
              {filteredScreener.length} sinyal
            </span>
          </div>

          {screenerLoading ? (
            <div className="py-12 text-center font-mono text-xs text-ink-faint">
              Teknik indikatörler taranıyor...
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[680px] text-left text-xs">
                <thead>
                  <tr className="border-b border-line bg-subtle/60 font-mono text-[10px] font-semibold uppercase tracking-wider text-ink-faint">
                    <th className="py-2.5 pl-4">Varlık</th>
                    <th className="px-3 py-2.5 text-right">Fiyat</th>
                    <th className="px-3 py-2.5 text-right">24s %</th>
                    <th className="px-3 py-2.5 text-right">RSI (14)</th>
                    <th className="px-3 py-2.5 text-right">EMA 20 / SMA 200</th>
                    <th className="py-2.5 pr-4 text-right">Durum</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line">
                  {filteredScreener.map((row) => (
                    <tr key={row.symbol} className="hover:bg-elevated/60">
                      <td className="py-2.5 pl-4">
                        <Link
                          href={`/grafik?symbol=${encodeURIComponent(row.symbol)}`}
                          className="font-semibold text-ink hover:text-accent"
                        >
                          {row.shortCode} — {row.name}
                        </Link>
                        <p className="font-mono text-[10px] text-ink-faint">{row.sector}</p>
                      </td>
                      <td className="px-3 py-2.5 text-right font-mono font-semibold text-ink tabular-nums">
                        {formatPrice(row.price, currency)}
                      </td>
                      <td className="px-3 py-2.5 text-right font-mono tabular-nums">
                        <span className={row.changePct24h >= 0 ? "text-up" : "text-down"}>
                          {formatPercent(row.changePct24h)}
                        </span>
                      </td>
                      <td className="px-3 py-2.5 text-right font-mono tabular-nums">
                        <span
                          className={`rounded px-1.5 py-0.5 font-semibold ${
                            row.rsi14 < 30
                              ? "bg-up-soft text-up"
                              : row.rsi14 > 70
                                ? "bg-down-soft text-down"
                                : "text-ink-muted"
                          }`}
                        >
                          {row.rsi14.toFixed(1)}
                        </span>
                      </td>
                      <td className="px-3 py-2.5 text-right font-mono text-[11px] text-ink-muted tabular-nums">
                        {row.ema20 > row.sma200 ? (
                          <span className="inline-flex items-center gap-1 text-up">
                            <TrendingUp className="h-3 w-3" /> Üzerinde
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 text-down">
                            <TrendingDown className="h-3 w-3" /> Altında
                          </span>
                        )}
                      </td>
                      <td className="py-2.5 pr-4 text-right font-mono text-[10px] font-bold">
                        {row.signal === "OVERSOLD" ? (
                          <span className="rounded bg-up-soft px-2 py-0.5 text-up">AŞIRI SATIM</span>
                        ) : row.signal === "OVERBOUGHT" ? (
                          <span className="rounded bg-down-soft px-2 py-0.5 text-down">AŞIRI ALIM</span>
                        ) : row.signal === "GOLDEN" ? (
                          <span className="rounded bg-up-soft px-2 py-0.5 text-up">YÜKSELİŞ TRENDİ</span>
                        ) : row.signal === "DEATH" ? (
                          <span className="rounded bg-down-soft px-2 py-0.5 text-down">DÜŞÜŞ TRENDİ</span>
                        ) : (
                          <span className="rounded bg-subtle px-2 py-0.5 text-ink-faint">NÖTR</span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      ) : null}
    </div>
  );
}
