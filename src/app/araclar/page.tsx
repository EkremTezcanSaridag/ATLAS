"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import { Calculator, RefreshCw, ShieldAlert, TrendingUp } from "lucide-react";
import { useApp } from "@/components/AppProvider";
import { ASSET_CATALOG, CATEGORY_LABELS } from "@/lib/assets";
import {
  formatCompactMoney,
  formatNumber,
  formatPercent,
  formatPrice,
  formatQuantity,
} from "@/lib/format";
import { apiFetch, type SimulationSeriesResult } from "@/lib/client-api";

type ToolTab = "DCA" | "RISK";
type ChartMetricMode = "VALUE" | "PERCENT";

const SERIES_COLORS = ["#f06820", "#16c784", "#3b82f6", "#a855f7"];

export default function ToolsStudioPage() {
  const { currency, quoteMap } = useApp();
  const [activeTab, setActiveTab] = useState<ToolTab>("DCA");

  // --- TAB 1: DCA / What-If Simulator ---
  const [simMode, setSimMode] = useState<"DCA" | "LUMP">("DCA");
  const [simYears, setSimYears] = useState<number>(5);
  const [simAmount, setSimAmount] = useState<string>("5000");
  const [simSymbols, setSimSymbols] = useState<string[]>([
    "GRAMALTIN",
    "BTCUSDT",
    "THYAO.IS",
    "NVDA",
  ]);
  const [simResults, setSimResults] = useState<SimulationSeriesResult[]>([]);
  const [simLoading, setSimLoading] = useState(false);
  const [chartMetric, setChartMetric] = useState<ChartMetricMode>("VALUE");
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);

  const runSimulation = useCallback(async () => {
    setSimLoading(true);
    try {
      const qs = new URLSearchParams({
        symbols: simSymbols.join(","),
        mode: simMode,
        years: String(simYears),
        amount: String(Math.max(100, Number(simAmount) || 5000)),
        currency,
      });
      const res = await apiFetch(`/api/simulate?${qs.toString()}`, { cache: "no-store" });
      if (res.ok) {
        const data = await res.json();
        setSimResults(data.results ?? []);
        setHoverIdx(null);
      }
    } finally {
      setSimLoading(false);
    }
  }, [simSymbols, simMode, simYears, simAmount, currency]);

  useEffect(() => {
    void runSimulation();
  }, [runSimulation]);

  const toggleSimSymbol = (sym: string) => {
    setSimSymbols((prev) => {
      if (prev.includes(sym)) {
        return prev.length > 1 ? prev.filter((s) => s !== sym) : prev;
      }
      if (prev.length >= 4) {
        return [...prev.slice(1), sym];
      }
      return [...prev, sym];
    });
  };

  // Build rich SVG comparison chart geometry with Y-axis, X-axis, % mode, and hover points
  const simChart = useMemo(() => {
    if (simResults.length === 0) return null;
    const basePoints = simResults[0]?.points ?? [];
    const pointCount = basePoints.length;
    if (pointCount < 2) return null;

    const w = 780;
    const h = 280;
    const padL = 66;
    const padR = 76;
    const padT = 18;
    const padB = 28;
    const plotW = w - padL - padR;
    const plotH = h - padT - padB;

    let minY = chartMetric === "VALUE" ? 0 : 0;
    let maxY = chartMetric === "VALUE" ? 0 : 10;

    for (const s of simResults) {
      for (const p of s.points) {
        const v =
          chartMetric === "VALUE"
            ? p.value
            : p.invested > 0
              ? ((p.value - p.invested) / p.invested) * 100
              : 0;
        if (v > maxY) maxY = v;
        if (v < minY) minY = v;
        if (chartMetric === "VALUE" && p.invested > maxY) maxY = p.invested;
      }
    }

    if (chartMetric === "PERCENT") {
      minY = Math.min(0, Math.floor(minY / 10) * 10 - 10);
      maxY = Math.max(20, Math.ceil(maxY / 10) * 10 + 10);
    } else {
      minY = 0;
      maxY = maxY > 0 ? maxY * 1.06 : 1;
    }

    const spanY = Math.max(1e-6, maxY - minY);
    const xAt = (i: number) => padL + (i / Math.max(1, pointCount - 1)) * plotW;
    const yAt = (val: number) => padT + plotH - ((val - minY) / spanY) * plotH;

    const lines = simResults.map((s, idx) => {
      const coords = s.points.map((p, i) => {
        const metricVal =
          chartMetric === "VALUE"
            ? p.value
            : p.invested > 0
              ? ((p.value - p.invested) / p.invested) * 100
              : 0;
        return {
          x: xAt(i),
          y: yAt(metricVal),
          value: p.value,
          invested: p.invested,
          pct: p.invested > 0 ? ((p.value - p.invested) / p.invested) * 100 : 0,
          time: p.time,
        };
      });
      const last = coords[coords.length - 1];
      return {
        symbol: s.symbol,
        shortCode: s.shortCode,
        name: s.name,
        roiPct: s.roiPct,
        finalValue: s.finalValue,
        color: SERIES_COLORS[idx % SERIES_COLORS.length],
        coords,
        polyline: coords.map((c) => `${c.x.toFixed(1)},${c.y.toFixed(1)}`).join(" "),
        endX: last?.x ?? padL + plotW,
        endY: last?.y ?? padT,
      };
    });

    const investedCoords = basePoints.map((p, i) => ({
      x: xAt(i),
      y: yAt(chartMetric === "VALUE" ? p.invested : 0),
    }));
    const investedPolyline = investedCoords
      .map((c) => `${c.x.toFixed(1)},${c.y.toFixed(1)}`)
      .join(" ");

    const yTicks = [0, 0.25, 0.5, 0.75, 1].map((frac) => {
      const val = minY + spanY * frac;
      return {
        y: yAt(val),
        label:
          chartMetric === "VALUE"
            ? val <= 0
              ? "0"
              : formatCompactMoney(val, currency)
            : `${val >= 0 ? "+" : ""}%${Math.round(val)}`,
      };
    });

    const xTickIndices: number[] = [];
    const tickCount = Math.min(6, pointCount);
    for (let t = 0; t < tickCount; t++) {
      xTickIndices.push(Math.round((t / Math.max(1, tickCount - 1)) * (pointCount - 1)));
    }
    const xTicks = xTickIndices.map((idx) => {
      const ts = basePoints[idx]?.time ?? 0;
      const d = new Date(ts * 1000);
      return {
        x: xAt(idx),
        label: d.toLocaleDateString("tr-TR", { month: "short", year: "2-digit" }),
      };
    });

    const startYr = new Date((basePoints[0]?.time ?? 0) * 1000).getFullYear();
    const endYr = new Date((basePoints[pointCount - 1]?.time ?? 0) * 1000).getFullYear();

    return {
      w,
      h,
      padL,
      padR,
      padT,
      padB,
      plotW,
      plotH,
      pointCount,
      lines,
      investedPolyline,
      yTicks,
      xTicks,
      startYr,
      endYr,
      basePoints,
    };
  }, [simResults, chartMetric, currency]);

  const activeHoverIdx =
    simChart && hoverIdx !== null
      ? Math.max(0, Math.min(simChart.pointCount - 1, hoverIdx))
      : null;

  const hoverDateLabel = useMemo(() => {
    if (!simChart || activeHoverIdx === null) return null;
    const ts = simChart.basePoints[activeHoverIdx]?.time ?? 0;
    return new Date(ts * 1000).toLocaleDateString("tr-TR", {
      month: "long",
      year: "numeric",
    });
  }, [simChart, activeHoverIdx]);

  // --- TAB 2: Position Size & Risk/Reward Calculator ---
  const [rrAsset, setRrAsset] = useState("GRAMALTIN");
  const [rrCapital, setRrCapital] = useState("250000");
  const [rrRiskPct, setRrRiskPct] = useState("2");
  const [rrEntry, setRrEntry] = useState("6000");
  const [rrStop, setRrStop] = useState("5760");
  const [rrTarget, setRrTarget] = useState("6650");

  const loadLiveIntoRR = (sym: string) => {
    setRrAsset(sym);
    const q = quoteMap.get(sym);
    if (!q) return;
    const p = currency === "TRY" ? q.priceTRY : q.priceUSD;
    setRrEntry(String(Math.round(p * 100) / 100));
    setRrStop(String(Math.round(p * 0.96 * 100) / 100));
    setRrTarget(String(Math.round(p * 1.1 * 100) / 100));
  };

  const rrCalc = useMemo(() => {
    const cap = Number(rrCapital) || 0;
    const riskP = Number(rrRiskPct) || 0;
    const entry = Number(rrEntry) || 0;
    const stop = Number(rrStop) || 0;
    const target = Number(rrTarget) || 0;

    const maxRiskAmount = (cap * riskP) / 100;
    const riskPerUnit = Math.abs(entry - stop);
    const rewardPerUnit = Math.abs(target - entry);
    const rrRatio = riskPerUnit > 0 ? rewardPerUnit / riskPerUnit : 0;
    const units = riskPerUnit > 0 ? maxRiskAmount / riskPerUnit : 0;
    const positionValue = units * entry;
    const expectedProfit = units * rewardPerUnit;
    const minWinRatePct = rrRatio > 0 ? (1 / (1 + rrRatio)) * 100 : 0;
    const isLong = target >= entry;

    return {
      maxRiskAmount,
      riskPerUnit,
      rewardPerUnit,
      rrRatio,
      units,
      positionValue,
      expectedProfit,
      minWinRatePct,
      isLong,
      valid: entry > 0 && riskPerUnit > 0 && rewardPerUnit > 0,
    };
  }, [rrCapital, rrRiskPct, rrEntry, rrStop, rrTarget]);

  return (
    <div className="space-y-4">
      {/* Header & Module Tabs */}
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-lg font-bold text-ink">Simülasyon & Hesaplama Araçları</h1>
          <p className="text-xs text-ink-muted">
            Çok yıllık tarihsel verilerle getiri simülasyonu ve pozisyon risk-ödül hesaplayıcı.
          </p>
        </div>

        <div className="flex flex-wrap gap-1.5">
          {[
            { id: "DCA" as const, label: "Alsaydım Ne Olurdu? (DCA)", icon: TrendingUp },
            { id: "RISK" as const, label: "Risk / Ödül (R:R)", icon: ShieldAlert },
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

      {/* TAB 1: DCA & WHAT-IF SIMULATOR */}
      {activeTab === "DCA" ? (
        <div className="space-y-4">
          <div className="fw-card p-4">
            <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
              <div className="space-y-3 lg:col-span-4">
                <div className="grid grid-cols-2 gap-2.5">
                  <div>
                    <label className="mb-1 block text-xs text-ink-muted">Yatırım Yöntemi</label>
                    <select
                      value={simMode}
                      onChange={(e) => setSimMode(e.target.value as "DCA" | "LUMP")}
                      className="fw-input text-xs"
                    >
                      <option value="DCA">Her Ay Düzenli (DCA)</option>
                      <option value="LUMP">Başlangıçta Tek Sefer</option>
                    </select>
                  </div>
                  <div>
                    <label className="mb-1 block text-xs text-ink-muted">Dönem</label>
                    <select
                      value={simYears}
                      onChange={(e) => setSimYears(Number(e.target.value))}
                      className="fw-input font-mono text-xs"
                    >
                      <option value={1}>Son 1 Yıl</option>
                      <option value={3}>Son 3 Yıl</option>
                      <option value={5}>Son 5 Yıl</option>
                      <option value={10}>Son 10 Yıl</option>
                    </select>
                  </div>
                </div>

                <div>
                  <label className="mb-1 block text-xs text-ink-muted">
                    {simMode === "DCA"
                      ? `Aylık Yatırım Tutarı (${currency})`
                      : `Başlangıç Tutarı (${currency})`}
                  </label>
                  <div className="flex gap-2">
                    <input
                      type="number"
                      min="100"
                      step="any"
                      value={simAmount}
                      onChange={(e) => setSimAmount(e.target.value)}
                      className="fw-input font-mono text-xs"
                    />
                    <button
                      type="button"
                      onClick={() => void runSimulation()}
                      className="fw-btn-primary shrink-0 px-3 text-xs"
                    >
                      <RefreshCw className={`h-3.5 w-3.5 ${simLoading ? "animate-spin" : ""}`} />
                      <span>Hesapla</span>
                    </button>
                  </div>
                </div>

                <div>
                  <p className="mb-1.5 text-xs text-ink-muted">
                    Kıyaslanacak Varlıklar (en fazla 4 adet):
                  </p>
                  <div className="flex flex-wrap gap-1.5">
                    {[
                      "GRAMALTIN",
                      "XAUUSD",
                      "XAGUSD",
                      "BTCUSDT",
                      "ETHUSDT",
                      "SOLUSDT",
                      "XU100.IS",
                      "SPX",
                      "USDTRY",
                      "THYAO.IS",
                      "ASELS.IS",
                      "GARAN.IS",
                      "FROTO.IS",
                      "TUPRS.IS",
                      "NVDA",
                      "AAPL",
                      "MSFT",
                      "TSLA",
                      "AMZN",
                    ].map((sym) => {
                      const asset = ASSET_CATALOG.find((a) => a.symbol === sym);
                      const selected = simSymbols.includes(sym);
                      return (
                        <button
                          key={sym}
                          type="button"
                          onClick={() => toggleSimSymbol(sym)}
                          className={`rounded-md border px-2 py-1 font-mono text-[11px] font-semibold transition ${
                            selected
                              ? "border-accent bg-accent-soft text-accent"
                              : "border-line bg-subtle text-ink-muted hover:text-ink"
                          }`}
                        >
                          {asset?.shortCode ?? sym}
                        </button>
                      );
                    })}
                  </div>
                  <div className="mt-2">
                    <select
                      value=""
                      onChange={(e) => {
                        if (e.target.value) toggleSimSymbol(e.target.value);
                      }}
                      aria-label="Katalogdan varlık ekle"
                      className="fw-input py-1.5 text-xs"
                    >
                      <option value="">
                        + Tüm {ASSET_CATALOG.length} varlıktan simülasyona ekle...
                      </option>
                      {(["METAL", "CRYPTO", "BIST", "US_STOCK", "ETF_FUND", "INDEX_FX"] as const).map((cat) => (
                        <optgroup key={cat} label={CATEGORY_LABELS[cat]}>
                          {ASSET_CATALOG.filter((a) => a.category === cat).map((a) => (
                            <option key={a.symbol} value={a.symbol}>
                              {a.shortCode} — {a.name} ({a.sector})
                            </option>
                          ))}
                        </optgroup>
                      ))}
                    </select>
                  </div>
                </div>
              </div>

              {/* Interactive Multi-Series Equity Curve with % Mode, Axes & Crosshair Tooltip */}
              <div className="flex flex-col rounded-md border border-line bg-subtle p-3.5 lg:col-span-8">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line pb-2.5 text-xs">
                  <div>
                    <span className="font-bold text-ink">
                      Birikim Değer Eğrisi ({simChart?.startYr ?? ""}–{simChart?.endYr ?? ""})
                    </span>
                    <span className="ml-2 font-mono text-[10px] text-ink-faint">
                      {hoverDateLabel
                        ? `Seçili Dönem: ${hoverDateLabel}`
                        : "Detay için grafik üzerinde gezinin"}
                    </span>
                  </div>

                  {/* Toggle: Value vs % ROI */}
                  <div className="flex items-center rounded-md border border-line bg-panel p-0.5 font-mono text-[10px] font-semibold">
                    <button
                      type="button"
                      onClick={() => setChartMetric("VALUE")}
                      className={`rounded px-2 py-0.5 transition ${
                        chartMetric === "VALUE"
                          ? "bg-accent text-white"
                          : "text-ink-faint hover:text-ink"
                      }`}
                    >
                      Tutar ({currency})
                    </button>
                    <button
                      type="button"
                      onClick={() => setChartMetric("PERCENT")}
                      className={`rounded px-2 py-0.5 transition ${
                        chartMetric === "PERCENT"
                          ? "bg-accent text-white"
                          : "text-ink-faint hover:text-ink"
                      }`}
                    >
                      Getiri (%)
                    </button>
                  </div>
                </div>

                {/* Live Readout Strip (shows final OR hovered month value + % for each asset) */}
                {simChart ? (
                  <div className="mt-2.5 grid grid-cols-2 gap-2 sm:grid-cols-4">
                    {simChart.lines.map((l) => {
                      const pt =
                        activeHoverIdx !== null
                          ? l.coords[activeHoverIdx]
                          : l.coords[l.coords.length - 1];
                      const pct = pt?.pct ?? l.roiPct;
                      const val = pt?.value ?? l.finalValue;
                      return (
                        <div
                          key={l.symbol}
                          className="rounded border border-line bg-panel px-2.5 py-1.5"
                        >
                          <div className="flex items-center justify-between gap-1">
                            <span className="inline-flex items-center gap-1.5 font-mono text-[11px] font-bold text-ink">
                              <span
                                className="h-2 w-2 rounded-sm"
                                style={{ backgroundColor: l.color }}
                              />
                              {l.shortCode}
                            </span>
                            <span
                              className={`font-mono text-[11px] font-bold tabular-nums ${
                                pct >= 0 ? "text-up" : "text-down"
                              }`}
                            >
                              {formatPercent(pct)}
                            </span>
                          </div>
                          <p className="mt-0.5 font-mono text-[11px] font-semibold text-ink-muted tabular-nums">
                            {formatPrice(val, currency, true)}
                          </p>
                        </div>
                      );
                    })}
                  </div>
                ) : null}

                {simChart ? (
                  <div className="relative mt-2 flex-1">
                    <svg
                      viewBox={`0 0 ${simChart.w} ${simChart.h}`}
                      className="h-64 w-full select-none"
                      onMouseLeave={() => setHoverIdx(null)}
                      onMouseMove={(e) => {
                        const rect = e.currentTarget.getBoundingClientRect();
                        const relX = ((e.clientX - rect.left) / rect.width) * simChart.w;
                        const norm = (relX - simChart.padL) / Math.max(1, simChart.plotW);
                        const idx = Math.round(
                          Math.max(0, Math.min(1, norm)) * (simChart.pointCount - 1)
                        );
                        setHoverIdx(idx);
                      }}
                    >
                      {/* Horizontal Y Grid + Labels */}
                      {simChart.yTicks.map((t, i) => (
                        <g key={i}>
                          <line
                            x1={simChart.padL}
                            y1={t.y}
                            x2={simChart.w - simChart.padR}
                            y2={t.y}
                            stroke="var(--border-line)"
                            strokeDasharray="3 3"
                          />
                          <text
                            x={simChart.padL - 8}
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

                      {/* X-Axis Year Labels */}
                      {simChart.xTicks.map((t, i) => (
                        <text
                          key={i}
                          x={t.x}
                          y={simChart.h - 8}
                          textAnchor="middle"
                          fill="var(--text-faint)"
                          fontSize="10"
                          fontFamily="monospace"
                        >
                          {t.label}
                        </text>
                      ))}

                      {/* Invested Principal / 0% Baseline */}
                      <polyline
                        fill="none"
                        stroke="var(--text-faint)"
                        strokeWidth="1.2"
                        strokeDasharray="5 4"
                        points={simChart.investedPolyline}
                      />

                      {/* Asset Equity Curves + End % Labels */}
                      {simChart.lines.map((l) => (
                        <g key={l.symbol}>
                          <polyline
                            fill="none"
                            stroke={l.color}
                            strokeWidth="2.2"
                            strokeLinejoin="round"
                            points={l.polyline}
                          />
                          <circle cx={l.endX} cy={l.endY} r="3.2" fill={l.color} />
                          <text
                            x={l.endX + 6}
                            y={l.endY + 3}
                            fill={l.color}
                            fontSize="10"
                            fontWeight="700"
                            fontFamily="monospace"
                          >
                            {l.roiPct >= 0 ? "+" : ""}
                            {Math.round(l.roiPct)}%
                          </text>
                        </g>
                      ))}

                      {/* Interactive Hover Crosshair & Points */}
                      {activeHoverIdx !== null ? (
                        <g>
                          <line
                            x1={simChart.lines[0].coords[activeHoverIdx].x}
                            y1={simChart.padT}
                            x2={simChart.lines[0].coords[activeHoverIdx].x}
                            y2={simChart.h - simChart.padB}
                            stroke="var(--accent)"
                            strokeWidth="1"
                            strokeDasharray="4 3"
                          />
                          {simChart.lines.map((l) => {
                            const pt = l.coords[activeHoverIdx];
                            return (
                              <circle
                                key={`hv-${l.symbol}`}
                                cx={pt.x}
                                cy={pt.y}
                                r="4.5"
                                fill={l.color}
                                stroke="var(--bg-panel)"
                                strokeWidth="1.8"
                              />
                            );
                          })}
                        </g>
                      ) : null}
                    </svg>

                    <div className="mt-1 flex flex-wrap items-center justify-between gap-2 font-mono text-[10px] text-ink-faint">
                      <span>
                        Kesikli çizgi:{" "}
                        {chartMetric === "VALUE"
                          ? `Yatırılan Anapara (${formatPrice(
                              simChart.basePoints[
                                activeHoverIdx ?? simChart.pointCount - 1
                              ]?.invested ?? 0,
                              currency,
                              true
                            )})`
                          : "%0 Başa Baş Çizgisi"}
                      </span>
                      <span>
                        {simMode === "DCA"
                          ? `${simChart.pointCount} ay düzenli alım`
                          : "Tek seferlik giriş"}
                      </span>
                    </div>
                  </div>
                ) : (
                  <div className="flex h-64 items-center justify-center font-mono text-xs text-ink-faint">
                    Simülasyon hesaplanıyor...
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* Detailed Quantitative Results Table */}
          <div className="fw-card overflow-hidden">
            <div className="border-b border-line p-4">
              <h2 className="text-sm font-bold text-ink">
                Karşılaştırmalı Performans Metrikleri ({simYears} Yıl ·{" "}
                {simMode === "DCA" ? "Aylık DCA" : "Tek Seferlik"})
              </h2>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[680px] text-left text-xs">
                <thead>
                  <tr className="border-b border-line bg-subtle/60 font-mono text-[10px] uppercase tracking-wider text-ink-faint">
                    <th className="py-2.5 pl-4">Varlık</th>
                    <th className="px-3 py-2.5 text-right">Toplam Yatırılan</th>
                    <th className="px-3 py-2.5 text-right">Bugünkü Değer</th>
                    <th className="px-3 py-2.5 text-right">Net Kâr / Zarar</th>
                    <th className="px-3 py-2.5 text-right">Toplam ROI (%)</th>
                    <th className="px-3 py-2.5 text-right">Yıllık CAGR</th>
                    <th className="px-3 py-2.5 text-right">Max Drawdown</th>
                    <th className="py-2.5 pr-4 text-right">Biriken Miktar</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line">
                  {simResults.map((row, idx) => (
                    <tr key={row.symbol} className="hover:bg-elevated/60">
                      <td className="py-3 pl-4">
                        <div className="flex items-center gap-2">
                          <span
                            className="h-2.5 w-2.5 rounded-sm"
                            style={{ backgroundColor: SERIES_COLORS[idx % SERIES_COLORS.length] }}
                          />
                          <div>
                            <p className="font-semibold text-ink">{row.name}</p>
                            <p className="font-mono text-[10px] text-ink-faint">{row.shortCode}</p>
                          </div>
                        </div>
                      </td>
                      <td className="px-3 py-3 text-right font-mono text-ink-muted tabular-nums">
                        {formatPrice(row.totalInvested, currency)}
                      </td>
                      <td className="px-3 py-3 text-right font-mono font-bold text-ink tabular-nums">
                        {formatPrice(row.finalValue, currency)}
                      </td>
                      <td className="px-3 py-3 text-right font-mono font-semibold tabular-nums">
                        <span className={row.profit >= 0 ? "text-up" : "text-down"}>
                          {row.profit >= 0 ? "+" : ""}
                          {formatPrice(row.profit, currency)}
                        </span>
                      </td>
                      <td className="px-3 py-3 text-right font-mono font-semibold tabular-nums">
                        <span
                          className={`rounded px-1.5 py-0.5 ${
                            row.roiPct >= 0 ? "bg-up-soft text-up" : "bg-down-soft text-down"
                          }`}
                        >
                          {formatPercent(row.roiPct)}
                        </span>
                      </td>
                      <td className="px-3 py-3 text-right font-mono text-ink tabular-nums">
                        {formatPercent(row.cagrPct)}
                      </td>
                      <td className="px-3 py-3 text-right font-mono text-down tabular-nums">
                        -%{formatNumber(row.maxDrawdownPct, 1)}
                      </td>
                      <td className="py-3 pr-4 text-right font-mono text-ink-muted tabular-nums">
                        {formatQuantity(row.unitsAccumulated)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      ) : null}

      {/* TAB 2: POSITION SIZE & RISK/REWARD CALCULATOR */}
      {activeTab === "RISK" ? (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
          <div className="fw-card space-y-3.5 p-4 lg:col-span-5">
            <div className="flex items-center gap-2 border-b border-line pb-2.5">
              <Calculator className="h-4 w-4 text-accent" />
              <h2 className="text-sm font-bold text-ink">İşlem Parametreleri</h2>
            </div>

            <div>
              <label className="mb-1 block text-xs text-ink-muted">
                Canlı Fiyattan Hızlı Doldur
              </label>
              <select
                value={rrAsset}
                onChange={(e) => loadLiveIntoRR(e.target.value)}
                className="fw-input text-xs"
              >
                {(["METAL", "CRYPTO", "BIST", "US_STOCK", "ETF_FUND", "INDEX_FX"] as const).map((cat) => (
                  <optgroup key={cat} label={CATEGORY_LABELS[cat]}>
                    {ASSET_CATALOG.filter((a) => a.category === cat).map((a) => (
                      <option key={a.symbol} value={a.symbol}>
                        {a.shortCode} — {a.name}
                      </option>
                    ))}
                  </optgroup>
                ))}
              </select>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="mb-1 block text-xs text-ink-muted">
                  Toplam Sermaye ({currency})
                </label>
                <input
                  type="number"
                  value={rrCapital}
                  onChange={(e) => setRrCapital(e.target.value)}
                  className="fw-input font-mono text-xs"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs text-ink-muted">İşlem Riski (%)</label>
                <input
                  type="number"
                  step="0.25"
                  min="0.1"
                  max="25"
                  value={rrRiskPct}
                  onChange={(e) => setRrRiskPct(e.target.value)}
                  className="fw-input font-mono text-xs"
                />
              </div>
            </div>

            <div className="grid grid-cols-3 gap-2.5">
              <div>
                <label className="mb-1 block text-xs text-ink-muted">Giriş</label>
                <input
                  type="number"
                  step="any"
                  value={rrEntry}
                  onChange={(e) => setRrEntry(e.target.value)}
                  className="fw-input font-mono text-xs"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs text-down">Stop-Loss</label>
                <input
                  type="number"
                  step="any"
                  value={rrStop}
                  onChange={(e) => setRrStop(e.target.value)}
                  className="fw-input font-mono text-xs"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs text-up">Hedef (TP)</label>
                <input
                  type="number"
                  step="any"
                  value={rrTarget}
                  onChange={(e) => setRrTarget(e.target.value)}
                  className="fw-input font-mono text-xs"
                />
              </div>
            </div>
          </div>

          <div className="fw-card p-5 lg:col-span-7">
            <h2 className="border-b border-line pb-2.5 text-sm font-bold text-ink">
              Risk Yönetimi & Pozisyon Çıktısı
            </h2>
            {rrCalc.valid ? (
              <div className="mt-4 space-y-4">
                <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                  <div className="rounded-md border border-line bg-subtle p-3.5">
                    <p className="font-mono text-[10px] text-ink-faint">RİSK / ÖDÜL (R:R)</p>
                    <p className="mt-1 font-mono text-2xl font-bold text-accent tabular-nums">
                      1 : {formatNumber(rrCalc.rrRatio, 2)}
                    </p>
                  </div>
                  <div className="rounded-md border border-line bg-subtle p-3.5">
                    <p className="font-mono text-[10px] text-ink-faint">ÖNERİLEN ADET</p>
                    <p className="mt-1 font-mono text-2xl font-bold text-ink tabular-nums">
                      {formatQuantity(rrCalc.units)}
                    </p>
                  </div>
                  <div className="rounded-md border border-line bg-subtle p-3.5">
                    <p className="font-mono text-[10px] text-ink-faint">POZİSYON BÜYÜKLÜĞÜ</p>
                    <p className="mt-1 font-mono text-xl font-bold text-ink tabular-nums">
                      {formatPrice(rrCalc.positionValue, currency)}
                    </p>
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                  <div className="rounded-md border border-down/30 bg-down-soft p-3">
                    <p className="text-[11px] text-down">Maksimum Zarar (Stop)</p>
                    <p className="mt-1 font-mono text-lg font-bold text-down tabular-nums">
                      -{formatPrice(rrCalc.maxRiskAmount, currency)}
                    </p>
                  </div>
                  <div className="rounded-md border border-up/30 bg-up-soft p-3">
                    <p className="text-[11px] text-up">Hedef Kâr (Take Profit)</p>
                    <p className="mt-1 font-mono text-lg font-bold text-up tabular-nums">
                      +{formatPrice(rrCalc.expectedProfit, currency)}
                    </p>
                  </div>
                  <div className="rounded-md border border-line bg-subtle p-3">
                    <p className="text-[11px] text-ink-muted">Başa Baş Kazanma Oranı</p>
                    <p className="mt-1 font-mono text-lg font-bold text-ink tabular-nums">
                      %{formatNumber(rrCalc.minWinRatePct, 1)}
                    </p>
                  </div>
                </div>

                <p className="text-xs leading-relaxed text-ink-muted">
                  Bu işlem kurgusunda <strong>1 : {formatNumber(rrCalc.rrRatio, 2)}</strong> risk/ödül
                  oranıyla uzun vadede kârlı kalmak için işlemlerinizin en az{" "}
                  <strong className="text-ink">%{formatNumber(rrCalc.minWinRatePct, 1)}</strong>{" "}
                  oranında hedefe ulaşması yeterlidir.
                </p>
              </div>
            ) : (
              <p className="py-10 text-center text-xs text-ink-faint">
                Geçerli giriş, stop-loss ve hedef fiyatları girin.
              </p>
            )}
          </div>
        </div>
      ) : null}
    </div>
  );
}
