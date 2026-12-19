"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  CandlestickChart,
  GitCompareArrows,
  Plus,
  Trophy,
  X,
} from "lucide-react";
import { useApp } from "@/components/AppProvider";
import { ASSET_CATALOG, CATEGORY_LABELS } from "@/lib/assets";
import { formatPercent, formatPrice } from "@/lib/format";
import type { CandlePoint, HistoryRange } from "@/lib/market-data";
import { apiFetch } from "@/lib/client-api";

const LINE_COLORS = ["#f06820", "#16c784", "#38bdf8", "#a855f7"];

const PRESETS: Array<{ label: string; symbols: string[]; range: HistoryRange }> = [
  {
    label: "Altın vs BTC vs THYAO vs NVDA",
    symbols: ["GRAMALTIN", "BTCUSDT", "THYAO.IS", "NVDA"],
    range: "3Y",
  },
  {
    label: "BIST Devleri",
    symbols: ["THYAO.IS", "ASELS.IS", "GARAN.IS", "TUPRS.IS"],
    range: "3Y",
  },
  {
    label: "ABD Teknoloji",
    symbols: ["NVDA", "AAPL", "MSFT", "TSLA"],
    range: "3Y",
  },
  {
    label: "Kripto & Altın ETF",
    symbols: ["BTCUSDT", "ETHUSDT", "SOLUSDT", "GLD"],
    range: "1Y",
  },
];

const RANGES: Array<{ id: HistoryRange; label: string; tf: "1D" | "1W" }> = [
  { id: "3M", label: "3 Ay", tf: "1D" },
  { id: "1Y", label: "1 Yıl", tf: "1D" },
  { id: "3Y", label: "3 Yıl", tf: "1W" },
  { id: "5Y", label: "5 Yıl", tf: "1W" },
  { id: "10Y", label: "10 Yıl", tf: "1W" },
];

interface AssetSeriesData {
  symbol: string;
  shortCode: string;
  name: string;
  color: string;
  points: Array<{ time: number; price: number; pct: number }>;
  finalPct: number;
  multiplier: number;
  startPrice: number;
  endPrice: number;
  maxDrawdownPct: number;
  finalCapital: number;
}

export default function ComparePage() {
  const { currency, quoteMap } = useApp();
  const [selectedSymbols, setSelectedSymbols] = useState<string[]>([
    "GRAMALTIN",
    "BTCUSDT",
    "THYAO.IS",
    "NVDA",
  ]);
  const [range, setRange] = useState<HistoryRange>("3Y");
  const [baseCapital, setBaseCapital] = useState<number>(100_000);
  const [addSymbol, setAddSymbol] = useState<string>("ASELS.IS");

  const [rawSeries, setRawSeries] = useState<Record<string, CandlePoint[]>>({});
  const [loading, setLoading] = useState(true);
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);

  const selectedKey = selectedSymbols.join(",");
  const tf = RANGES.find((r) => r.id === range)?.tf ?? "1W";

  useEffect(() => {
    let active = true;
    setLoading(true);
    setHoverIdx(null);

    const syms = selectedKey.split(",").filter(Boolean);
    Promise.all(
      syms.map(async (sym) => {
        try {
          const res = await apiFetch(
            `/api/candles?symbol=${encodeURIComponent(sym)}&tf=${tf}&range=${range}&currency=${currency}`,
            { cache: "no-store" }
          );
          if (!res.ok) return [sym, [] as CandlePoint[]] as const;
          const json = (await res.json()) as { candles?: CandlePoint[] };
          return [sym, Array.isArray(json.candles) ? json.candles : []] as const;
        } catch {
          return [sym, [] as CandlePoint[]] as const;
        }
      })
    )
      .then((entries) => {
        if (!active) return;
        const map: Record<string, CandlePoint[]> = {};
        for (const [sym, candles] of entries) {
          map[sym] = candles;
        }
        setRawSeries(map);
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [selectedKey, range, tf, currency]);

  // Normalize all selected assets to common length & 0% baseline
  const { seriesList, sampleCount, dateLabels } = useMemo(() => {
    const validCounts = selectedSymbols
      .map((s) => rawSeries[s]?.length ?? 0)
      .filter((n) => n >= 2);
    if (validCounts.length === 0) {
      return { seriesList: [] as AssetSeriesData[], sampleCount: 0, dateLabels: [] as string[] };
    }

    const N = Math.min(90, Math.min(...validCounts));
    const list: AssetSeriesData[] = [];
    let refTimes: number[] = [];

    selectedSymbols.forEach((sym, idx) => {
      const candles = rawSeries[sym];
      if (!candles || candles.length < 2) return;

      const sampled: CandlePoint[] = [];
      for (let i = 0; i < N; i++) {
        const srcIdx = Math.round((i / Math.max(1, N - 1)) * (candles.length - 1));
        sampled.push(candles[srcIdx]);
      }

      if (refTimes.length === 0) {
        refTimes = sampled.map((c) => c.time);
      }

      const startPrice = sampled[0].close || 1;
      const endPrice = sampled[sampled.length - 1].close || startPrice;
      let peak = startPrice;
      let maxDD = 0;

      const points = sampled.map((c) => {
        if (c.close > peak) peak = c.close;
        const dd = peak > 0 ? ((c.close - peak) / peak) * 100 : 0;
        if (dd < maxDD) maxDD = dd;
        return {
          time: c.time,
          price: c.close,
          pct: ((c.close - startPrice) / startPrice) * 100,
        };
      });

      const finalPct = points[points.length - 1]?.pct ?? 0;
      const multiplier = startPrice > 0 ? endPrice / startPrice : 1;
      const meta = ASSET_CATALOG.find((a) => a.symbol === sym);
      const q = quoteMap.get(sym);

      list.push({
        symbol: sym,
        shortCode: q?.shortCode ?? meta?.shortCode ?? sym,
        name: q?.name ?? meta?.name ?? sym,
        color: LINE_COLORS[idx % LINE_COLORS.length],
        points,
        finalPct,
        multiplier,
        startPrice,
        endPrice,
        maxDrawdownPct: maxDD,
        finalCapital: baseCapital * multiplier,
      });
    });

    const labels = refTimes.map((t) =>
      new Intl.DateTimeFormat("tr-TR", { month: "short", year: "2-digit" }).format(
        new Date(t * 1000)
      )
    );

    return { seriesList: list, sampleCount: N, dateLabels: labels };
  }, [selectedSymbols, rawSeries, quoteMap, baseCapital]);

  const sortedByReturn = useMemo(
    () => [...seriesList].sort((a, b) => b.finalPct - a.finalPct),
    [seriesList]
  );
  const winner = sortedByReturn[0] ?? null;

  // Chart SVG Geometry
  const chart = useMemo(() => {
    if (seriesList.length === 0 || sampleCount < 2) return null;
    const W = 780;
    const H = 300;
    const padL = 62;
    const padR = 88;
    const padT = 18;
    const padB = 34;
    const plotW = W - padL - padR;
    const plotH = H - padT - padB;

    let minPct = 0;
    let maxPct = 0;
    for (const s of seriesList) {
      for (const p of s.points) {
        if (p.pct < minPct) minPct = p.pct;
        if (p.pct > maxPct) maxPct = p.pct;
      }
    }
    const padSpan = Math.max(8, (maxPct - minPct) * 0.12);
    minPct -= padSpan;
    maxPct += padSpan;
    const span = maxPct - minPct || 1;

    const toX = (i: number) => padL + (i / Math.max(1, sampleCount - 1)) * plotW;
    const toY = (pct: number) => padT + plotH - ((pct - minPct) / span) * plotH;

    const yTicks = [0, 0.25, 0.5, 0.75, 1].map((t) => {
      const pct = minPct + t * span;
      return { y: toY(pct), label: `${pct >= 0 ? "+" : ""}${Math.round(pct)}%` };
    });

    const xTicks = [0, 0.25, 0.5, 0.75, 1].map((t) => {
      const idx = Math.min(sampleCount - 1, Math.round(t * (sampleCount - 1)));
      return { x: toX(idx), label: dateLabels[idx] ?? "" };
    });

    const zeroY = toY(0);

    const rawCurves = seriesList.map((s) => {
      const pts = s.points.map((p, i) => `${toX(i).toFixed(1)},${toY(p.pct).toFixed(1)}`).join(" ");
      const last = s.points[s.points.length - 1];
      const endY = toY(last?.pct ?? 0);
      return {
        ...s,
        svgPoints: pts,
        endX: toX(s.points.length - 1),
        endY,
        labelY: endY,
      };
    });

    // De-overlap right-edge % labels vertically (minimum 14px separation)
    const byY = [...rawCurves].sort((a, b) => a.labelY - b.labelY);
    for (let i = 1; i < byY.length; i++) {
      if (byY[i].labelY - byY[i - 1].labelY < 14) {
        byY[i].labelY = byY[i - 1].labelY + 14;
      }
    }
    for (let i = byY.length - 1; i >= 0; i--) {
      if (byY[i].labelY > H - padB) {
        byY[i].labelY = H - padB;
        if (i > 0 && byY[i].labelY - byY[i - 1].labelY < 14) {
          byY[i - 1].labelY = byY[i].labelY - 14;
        }
      }
    }
    const curves = rawCurves;

    return { W, H, padL, padR, padT, padB, plotW, plotH, toX, toY, yTicks, xTicks, zeroY, curves };
  }, [seriesList, sampleCount, dateLabels]);

  const handleAddAsset = () => {
    if (!addSymbol || selectedSymbols.includes(addSymbol) || selectedSymbols.length >= 4) return;
    setSelectedSymbols((prev) => [...prev, addSymbol]);
  };

  const handleRemoveAsset = (sym: string) => {
    if (selectedSymbols.length <= 2) return;
    setSelectedSymbols((prev) => prev.filter((s) => s !== sym));
  };

  const activeIdx = hoverIdx !== null ? hoverIdx : Math.max(0, sampleCount - 1);

  return (
    <div className="space-y-4">
      {/* Header + Quick Presets */}
      <section className="fw-card p-4 sm:p-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <div className="flex items-center gap-2">
              <GitCompareArrows className="h-5 w-5 text-accent" />
              <h1 className="text-lg font-bold text-ink">
                Varlık Kıyaslama — Hangisi Daha Çok Kazandırdı?
              </h1>
            </div>
            <p className="mt-0.5 text-xs text-ink-muted">
              2 ila 4 varlığı aynı %0 başlangıç çizgisinden üst üste bindirerek tarihsel performans
              yarışı yapın.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            {PRESETS.map((p) => (
              <button
                key={p.label}
                type="button"
                onClick={() => {
                  setSelectedSymbols(p.symbols);
                  setRange(p.range);
                }}
                className="rounded-md border border-line bg-subtle px-2.5 py-1 text-[11px] font-semibold text-ink-muted transition hover:border-accent hover:text-ink"
              >
                {p.label}
              </button>
            ))}
          </div>
        </div>

        {/* Selected Asset Chips + Add Asset + Range + Base Capital */}
        <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-line pt-3.5">
          <div className="flex flex-wrap items-center gap-2">
            {selectedSymbols.map((sym, idx) => {
              const meta = ASSET_CATALOG.find((a) => a.symbol === sym);
              const color = LINE_COLORS[idx % LINE_COLORS.length];
              return (
                <div
                  key={sym}
                  className="flex items-center gap-1.5 rounded-md border border-line-strong bg-subtle px-2.5 py-1 text-xs"
                >
                  <span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: color }} />
                  <span className="font-mono font-bold text-ink">{meta?.shortCode ?? sym}</span>
                  <span className="hidden text-[11px] text-ink-muted sm:inline">
                    {meta?.name}
                  </span>
                  {selectedSymbols.length > 2 ? (
                    <button
                      type="button"
                      onClick={() => handleRemoveAsset(sym)}
                      className="ml-0.5 rounded p-0.5 text-ink-faint hover:bg-panel hover:text-down"
                      title="Kaldır"
                    >
                      <X className="h-3 w-3" />
                    </button>
                  ) : null}
                </div>
              );
            })}

            {selectedSymbols.length < 4 ? (
              <div className="flex items-center gap-1">
                <select
                  value={addSymbol}
                  onChange={(e) => setAddSymbol(e.target.value)}
                  className="fw-input w-44 py-1 text-xs"
                  aria-label="Kıyaslanacak varlık ekle"
                >
                  {(["METAL", "CRYPTO", "BIST", "US_STOCK", "ETF_FUND", "INDEX_FX"] as const).map(
                    (cat) => (
                      <optgroup key={cat} label={CATEGORY_LABELS[cat]}>
                        {ASSET_CATALOG.filter(
                          (a) => a.category === cat && !selectedSymbols.includes(a.symbol)
                        ).map((a) => (
                          <option key={a.symbol} value={a.symbol}>
                            {a.shortCode} — {a.name}
                          </option>
                        ))}
                      </optgroup>
                    )
                  )}
                </select>
                <button
                  type="button"
                  onClick={handleAddAsset}
                  className="fw-btn-primary px-2.5 py-1 text-xs"
                >
                  <Plus className="h-3.5 w-3.5" />
                  <span>Ekle</span>
                </button>
              </div>
            ) : null}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="flex items-center gap-1.5 rounded-md border border-line bg-subtle px-2 py-1 text-xs">
              <span className="font-mono text-[10px] text-ink-faint">BAŞLANGIÇ:</span>
              <input
                type="number"
                min={1000}
                step={10000}
                value={baseCapital}
                onChange={(e) => setBaseCapital(Math.max(1000, Number(e.target.value) || 10000))}
                className="w-24 bg-transparent font-mono text-xs font-bold text-ink outline-none"
              />
              <span className="font-mono text-[10px] text-ink-muted">{currency}</span>
            </div>

            <div className="flex items-center rounded-md border border-line bg-subtle p-0.5 font-mono text-[11px] font-semibold">
              {RANGES.map((r) => (
                <button
                  key={r.id}
                  type="button"
                  onClick={() => setRange(r.id)}
                  className={`rounded px-2.5 py-1 transition ${
                    range === r.id ? "bg-accent text-white" : "text-ink-faint hover:text-ink"
                  }`}
                >
                  {r.label}
                </button>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* Top Winner + Asset Return Cards */}
      {seriesList.length > 0 ? (
        <section className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {sortedByReturn.map((s, rank) => {
            const pt = s.points[activeIdx] ?? s.points[s.points.length - 1];
            const pct = pt?.pct ?? s.finalPct;
            const valNow = baseCapital * (1 + pct / 100);
            const isChampion = rank === 0;
            return (
              <div
                key={s.symbol}
                className={`fw-card p-3.5 ${isChampion ? "border-accent/60" : ""}`}
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5 min-w-0">
                    <span
                      className="h-2.5 w-2.5 shrink-0 rounded-full"
                      style={{ backgroundColor: s.color }}
                    />
                    <span className="font-mono text-xs font-bold text-ink">{s.shortCode}</span>
                    <span className="truncate text-[11px] text-ink-faint">{s.name}</span>
                  </div>
                  {isChampion ? (
                    <span className="inline-flex shrink-0 items-center gap-1 rounded bg-accent-soft px-1.5 py-0.5 font-mono text-[9px] font-bold text-accent">
                      <Trophy className="h-2.5 w-2.5" />
                      LİDER
                    </span>
                  ) : null}
                </div>
                <div className="mt-2 flex items-baseline justify-between font-mono tabular-nums">
                  <span
                    className={`text-xl font-bold ${pct >= 0 ? "text-up" : "text-down"}`}
                  >
                    {formatPercent(pct)}
                  </span>
                  <span className="text-xs font-semibold text-ink-muted">
                    {(1 + pct / 100).toFixed(2)}x
                  </span>
                </div>
                <p className="mt-1 font-mono text-[11px] text-ink-muted tabular-nums">
                  {formatPrice(baseCapital, currency, true)} →{" "}
                  <strong className="text-ink">{formatPrice(valNow, currency, true)}</strong>
                </p>
              </div>
            );
          })}
        </section>
      ) : null}

      {/* Normalized %0 Multi-Line Interactive Chart */}
      <section className="fw-card p-4">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2 border-b border-line pb-2.5">
          <div>
            <h2 className="text-sm font-bold text-ink">
              Normalize Getiri Yarışı (%0 Başlangıç Bazlı)
            </h2>
            <p className="font-mono text-[10px] text-ink-faint">
              Tarih: {dateLabels[activeIdx] ?? "—"} · Grafiğin üzerinde gezerek dönemsel getirileri
              inceleyin
            </p>
          </div>
          {winner ? (
            <div className="rounded-md border border-accent/40 bg-accent-soft/40 px-2.5 py-1 font-mono text-[11px] text-ink">
              Dönem Lideri: <strong className="text-accent">{winner.shortCode}</strong> (
              {formatPercent(winner.finalPct)})
            </div>
          ) : null}
        </div>

        {loading ? (
          <div className="flex h-[300px] items-center justify-center font-mono text-xs text-ink-faint">
            Tarihsel veriler karşılaştırılıyor...
          </div>
        ) : chart ? (
          <svg
            viewBox={`0 0 ${chart.W} ${chart.H}`}
            className="h-[300px] w-full select-none"
            onMouseLeave={() => setHoverIdx(null)}
            onMouseMove={(e) => {
              const rect = e.currentTarget.getBoundingClientRect();
              const xSvg = ((e.clientX - rect.left) / rect.width) * chart.W;
              const ratio = Math.max(0, Math.min(1, (xSvg - chart.padL) / chart.plotW));
              setHoverIdx(Math.round(ratio * (sampleCount - 1)));
            }}
          >
            {/* Horizontal grid lines */}
            {chart.yTicks.map((t, i) => (
              <g key={i}>
                <line
                  x1={chart.padL}
                  y1={t.y}
                  x2={chart.W - chart.padR}
                  y2={t.y}
                  stroke="var(--border-line)"
                  strokeDasharray="3 3"
                />
                <text
                  x={chart.padL - 8}
                  y={t.y + 3}
                  textAnchor="end"
                  fill="var(--text-faint)"
                  fontSize="10"
                  fontFamily="monospace"
                >
                  {t.label}
                </text>
              </g>
            ))}

            {/* 0% Baseline */}
            <line
              x1={chart.padL}
              y1={chart.zeroY}
              x2={chart.W - chart.padR}
              y2={chart.zeroY}
              stroke="var(--text-muted)"
              strokeWidth="1"
              strokeDasharray="5 4"
              opacity={0.7}
            />

            {/* X-axis labels */}
            {chart.xTicks.map((t, i) => (
              <text
                key={i}
                x={t.x}
                y={chart.H - 8}
                textAnchor="middle"
                fill="var(--text-faint)"
                fontSize="10"
                fontFamily="monospace"
              >
                {t.label}
              </text>
            ))}

            {/* Curves + end badges */}
            {chart.curves.map((c) => (
              <g key={c.symbol}>
                <polyline
                  fill="none"
                  stroke={c.color}
                  strokeWidth="2.4"
                  strokeLinejoin="round"
                  points={c.svgPoints}
                />
                <circle cx={c.endX} cy={c.endY} r="3.5" fill={c.color} />
                <text
                  x={c.endX + 7}
                  y={c.labelY + 3.5}
                  fill={c.color}
                  fontSize="10.5"
                  fontWeight="700"
                  fontFamily="monospace"
                >
                  {c.shortCode} {c.finalPct >= 0 ? "+" : ""}
                  {c.finalPct.toFixed(0)}%
                </text>
              </g>
            ))}

            {/* Hover crosshair */}
            {hoverIdx !== null ? (
              <g>
                <line
                  x1={chart.toX(hoverIdx)}
                  y1={chart.padT}
                  x2={chart.toX(hoverIdx)}
                  y2={chart.H - chart.padB}
                  stroke="var(--accent)"
                  strokeWidth="1"
                  strokeDasharray="3 3"
                />
                {chart.curves.map((c) => {
                  const pt = c.points[hoverIdx];
                  if (!pt) return null;
                  return (
                    <circle
                      key={`h-${c.symbol}`}
                      cx={chart.toX(hoverIdx)}
                      cy={chart.toY(pt.pct)}
                      r="4.5"
                      fill={c.color}
                      stroke="var(--bg-panel)"
                      strokeWidth="1.5"
                    />
                  );
                })}
              </g>
            ) : null}
          </svg>
        ) : null}
      </section>

      {/* Detailed Side-by-Side Comparison Table */}
      <section className="fw-card overflow-hidden">
        <div className="border-b border-line px-4 py-3">
          <h2 className="text-sm font-bold text-ink">Detaylı Performans Karşılaştırması</h2>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[700px] text-left text-xs">
            <thead>
              <tr className="border-b border-line bg-subtle/60 font-mono text-[10px] uppercase text-ink-faint">
                <th className="py-2.5 pl-4 pr-2">Varlık</th>
                <th className="px-3 py-2.5 text-right">Dönem Başı</th>
                <th className="px-3 py-2.5 text-right">Güncel Fiyat</th>
                <th className="px-3 py-2.5 text-right">Toplam Getiri</th>
                <th className="px-3 py-2.5 text-right">Çarpan</th>
                <th className="px-3 py-2.5 text-right">
                  {formatPrice(baseCapital, currency, true)} Sonucu
                </th>
                <th className="px-3 py-2.5 text-right">Maks. Düşüş</th>
                <th className="py-2.5 pl-2 pr-4 text-right">Grafik</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line font-mono tabular-nums">
              {sortedByReturn.map((s) => (
                <tr key={s.symbol} className="hover:bg-subtle/60">
                  <td className="py-2.5 pl-4 pr-2 font-sans">
                    <div className="flex items-center gap-2">
                      <span
                        className="h-2.5 w-2.5 rounded-full"
                        style={{ backgroundColor: s.color }}
                      />
                      <div>
                        <p className="font-semibold text-ink">{s.name}</p>
                        <p className="font-mono text-[10px] text-ink-faint">{s.shortCode}</p>
                      </div>
                    </div>
                  </td>
                  <td className="px-3 py-2.5 text-right text-ink-muted">
                    {formatPrice(s.startPrice, currency)}
                  </td>
                  <td className="px-3 py-2.5 text-right font-semibold text-ink">
                    {formatPrice(s.endPrice, currency)}
                  </td>
                  <td className="px-3 py-2.5 text-right">
                    <span
                      className={`rounded px-1.5 py-0.5 font-semibold ${
                        s.finalPct >= 0 ? "bg-up-soft text-up" : "bg-down-soft text-down"
                      }`}
                    >
                      {formatPercent(s.finalPct)}
                    </span>
                  </td>
                  <td className="px-3 py-2.5 text-right text-ink">{s.multiplier.toFixed(2)}x</td>
                  <td className="px-3 py-2.5 text-right font-bold text-ink">
                    {formatPrice(s.finalCapital, currency)}
                  </td>
                  <td className="px-3 py-2.5 text-right text-down">
                    {s.maxDrawdownPct.toFixed(1)}%
                  </td>
                  <td className="py-2.5 pl-2 pr-4 text-right">
                    <Link
                      href={`/grafik?symbol=${encodeURIComponent(s.symbol)}`}
                      className="inline-flex items-center gap-1 rounded border border-line bg-subtle px-2 py-1 font-sans text-[11px] font-semibold text-ink-muted hover:border-accent hover:text-accent"
                    >
                      <CandlestickChart className="h-3 w-3" />
                      <span>Aç</span>
                    </Link>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
