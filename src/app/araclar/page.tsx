"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import { Calculator, RefreshCw, Scale, ShieldAlert, TrendingUp } from "lucide-react";
import { useApp } from "@/components/AppProvider";
import { ASSET_CATALOG, CATEGORY_LABELS } from "@/lib/assets";
import { formatNumber, formatPercent, formatPrice, formatQuantity } from "@/lib/format";
import { apiFetch, type SimulationSeriesResult } from "@/lib/client-api";

type ToolTab = "DCA" | "SPREAD" | "RISK";

const SERIES_COLORS = ["#f06820", "#16c784", "#3b82f6", "#a855f7"];

const PHYSICAL_GOLD_SYMBOLS = [
  { symbol: "GRAMALTIN", fineGramsPerUnit: 0.995, defaultWorkmanship: 0.4 },
  { symbol: "CEYREK", fineGramsPerUnit: 1.6065, defaultWorkmanship: 1.5 },
  { symbol: "YARIM", fineGramsPerUnit: 3.213, defaultWorkmanship: 1.4 },
  { symbol: "TAM", fineGramsPerUnit: 6.426, defaultWorkmanship: 1.3 },
  { symbol: "ATA", fineGramsPerUnit: 6.6098, defaultWorkmanship: 1.1 },
  { symbol: "BILEZIK22", fineGramsPerUnit: 0.916, defaultWorkmanship: 4.5 },
];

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

  // Build SVG comparison chart geometry
  const simChart = useMemo(() => {
    if (simResults.length === 0) return null;
    const w = 760;
    const h = 230;
    const padX = 12;
    const padY = 16;

    let maxVal = 0;
    for (const s of simResults) {
      for (const p of s.points) {
        if (p.value > maxVal) maxVal = p.value;
        if (p.invested > maxVal) maxVal = p.invested;
      }
    }
    if (maxVal <= 0) return null;

    const lines = simResults.map((s, idx) => {
      const pts = s.points.map((p, i) => {
        const x = padX + (i / Math.max(1, s.points.length - 1)) * (w - padX * 2);
        const y = h - padY - (p.value / maxVal) * (h - padY * 2);
        return `${x.toFixed(1)},${y.toFixed(1)}`;
      });
      return {
        symbol: s.symbol,
        shortCode: s.shortCode,
        color: SERIES_COLORS[idx % SERIES_COLORS.length],
        polyline: pts.join(" "),
      };
    });

    const basePts = simResults[0].points.map((p, i) => {
      const x = padX + (i / Math.max(1, simResults[0].points.length - 1)) * (w - padX * 2);
      const y = h - padY - (p.invested / maxVal) * (h - padY * 2);
      return `${x.toFixed(1)},${y.toFixed(1)}`;
    });

    const startYr = new Date((simResults[0].points[0]?.time ?? 0) * 1000).getFullYear();
    const endYr = new Date(
      (simResults[0].points[simResults[0].points.length - 1]?.time ?? 0) * 1000
    ).getFullYear();

    return { w, h, lines, investedPolyline: basePts.join(" "), maxVal, startYr, endYr };
  }, [simResults]);

  // --- TAB 2: Gold Spread & Workmanship Analyzer ---
  const [goldBudget, setGoldBudget] = useState("100000");
  const [extraWorkmanshipPct, setExtraWorkmanshipPct] = useState("2");

  const goldAnalysis = useMemo(() => {
    const budget = Math.max(0, Number(goldBudget) || 0);
    const extraPct = Math.max(0, Number(extraWorkmanshipPct) || 0);

    return PHYSICAL_GOLD_SYMBOLS.map((cfg) => {
      const q = quoteMap.get(cfg.symbol);
      const sell = q ? q.sellTRY : 1;
      const buy = q ? q.buyTRY : 1;
      // Extra workmanship applies primarily on crafted jewelry (e.g. 22-ayar bilezik) or user custom addition
      const effectiveSell = sell * (1 + (cfg.symbol === "BILEZIK22" ? extraPct : extraPct * 0.25) / 100);
      const units = effectiveSell > 0 ? budget / effectiveSell : 0;
      const instantLiquidation = units * buy;
      const instantLoss = Math.max(0, budget - instantLiquidation);
      const breakEvenPct = instantLiquidation > 0 ? ((budget - instantLiquidation) / instantLiquidation) * 100 : 0;
      const fineGoldGrams = units * cfg.fineGramsPerUnit;

      return {
        symbol: cfg.symbol,
        name: q?.name ?? cfg.symbol,
        unit: q?.unit ?? "adet",
        buyTRY: buy,
        effectiveSellTRY: effectiveSell,
        units,
        instantLoss,
        breakEvenPct,
        fineGoldGrams,
      };
    });
  }, [goldBudget, extraWorkmanshipPct, quoteMap]);

  // --- TAB 3: Position Size & Risk/Reward Calculator ---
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
            Çok yıllık tarihsel verilerle getiri simülasyonu, kuyumcu makas/işçilik analizi ve
            risk-ödül hesaplayıcı.
          </p>
        </div>

        <div className="flex flex-wrap gap-1.5">
          {[
            { id: "DCA" as const, label: "Alsaydım Ne Olurdu? (DCA)", icon: TrendingUp },
            { id: "SPREAD" as const, label: "Makas & İşçilik Analizi", icon: Scale },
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
              <div className="space-y-3 lg:col-span-5">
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
                    Kıyaslanacak Varlıklar (en fazla 4 adet seçin):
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
                      <option value="">+ Tüm 113 varlıktan simülasyona ekle...</option>
                      {(["METAL", "CRYPTO", "BIST", "US_STOCK", "INDEX_FX"] as const).map((cat) => (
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

              {/* Multi-Series Equity Curve Chart */}
              <div className="rounded-md border border-line bg-subtle p-3.5 lg:col-span-7">
                <div className="flex flex-wrap items-center justify-between gap-2 pb-2 text-xs">
                  <span className="font-semibold text-ink">
                    Birikim Değer Eğrisi ({simChart?.startYr ?? ""}–{simChart?.endYr ?? ""})
                  </span>
                  <div className="flex flex-wrap items-center gap-3 font-mono text-[10px]">
                    {simChart?.lines.map((l) => (
                      <span key={l.symbol} className="inline-flex items-center gap-1 text-ink-muted">
                        <span className="h-2 w-2 rounded-sm" style={{ backgroundColor: l.color }} />
                        {l.shortCode}
                      </span>
                    ))}
                    <span className="inline-flex items-center gap-1 text-ink-faint">
                      <span className="h-0.5 w-3 border-t border-dashed border-ink-faint" />
                      Anapara
                    </span>
                  </div>
                </div>

                {simChart ? (
                  <svg
                    viewBox={`0 0 ${simChart.w} ${simChart.h}`}
                    className="h-56 w-full"
                    preserveAspectRatio="none"
                  >
                    {[0.25, 0.5, 0.75].map((r) => (
                      <line
                        key={r}
                        x1={0}
                        y1={simChart.h * r}
                        x2={simChart.w}
                        y2={simChart.h * r}
                        stroke="var(--border-line)"
                        strokeDasharray="3 3"
                      />
                    ))}
                    <polyline
                      fill="none"
                      stroke="var(--text-faint)"
                      strokeWidth="1.2"
                      strokeDasharray="5 4"
                      points={simChart.investedPolyline}
                    />
                    {simChart.lines.map((l) => (
                      <polyline
                        key={l.symbol}
                        fill="none"
                        stroke={l.color}
                        strokeWidth="2"
                        points={l.polyline}
                      />
                    ))}
                  </svg>
                ) : (
                  <div className="flex h-56 items-center justify-center font-mono text-xs text-ink-faint">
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
                    <th className="px-3 py-2.5 text-right">Toplam ROI</th>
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
                        <span className={row.roiPct >= 0 ? "text-up" : "text-down"}>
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

      {/* TAB 2: GOLD SPREAD & BREAK-EVEN ANALYZER */}
      {activeTab === "SPREAD" ? (
        <div className="space-y-4">
          <div className="fw-card grid grid-cols-1 gap-4 p-4 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-medium text-ink-muted">
                Yatırım Bütçesi (₺ TRY)
              </label>
              <input
                type="number"
                min="1000"
                step="1000"
                value={goldBudget}
                onChange={(e) => setGoldBudget(e.target.value)}
                className="fw-input font-mono"
              />
            </div>
            <div>
              <div className="mb-1 flex items-center justify-between text-xs text-ink-muted">
                <span>Ek Kuyumcu İşçilik Oranı (22 Ayar / Takı)</span>
                <strong className="font-mono text-accent">%{extraWorkmanshipPct}</strong>
              </div>
              <input
                type="range"
                min="0"
                max="15"
                step="0.5"
                value={extraWorkmanshipPct}
                onChange={(e) => setExtraWorkmanshipPct(e.target.value)}
                className="mt-2 w-full accent-[var(--accent)]"
              />
            </div>
          </div>

          <div className="fw-card overflow-hidden">
            <div className="border-b border-line p-4">
              <h2 className="text-sm font-bold text-ink">
                Fiziki Altın Türleri Makas, Has Altın ve Başa Baş (Break-Even) Karşılaştırması
              </h2>
              <p className="mt-0.5 text-xs text-ink-muted">
                Aynı bütçeyle bugün alıp hemen satsanız oluşacak anlık makas kaybı ve kâra geçmek
                için gereken minimum fiyat artışı.
              </p>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[680px] text-left text-xs">
                <thead>
                  <tr className="border-b border-line bg-subtle/60 font-mono text-[10px] uppercase tracking-wider text-ink-faint">
                    <th className="py-2.5 pl-4">Altın Türü</th>
                    <th className="px-3 py-2.5 text-right">Satış (İşçilikli)</th>
                    <th className="px-3 py-2.5 text-right">Geri Alış</th>
                    <th className="px-3 py-2.5 text-right">Alınan Miktar</th>
                    <th className="px-3 py-2.5 text-right">Has Altın (24A)</th>
                    <th className="px-3 py-2.5 text-right">Anlık Makas Kaybı</th>
                    <th className="py-2.5 pr-4 text-right">Başa Baş Eşiği</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line">
                  {goldAnalysis.map((row) => (
                    <tr key={row.symbol} className="hover:bg-elevated/60">
                      <td className="py-3 pl-4 font-semibold text-ink">{row.name}</td>
                      <td className="px-3 py-3 text-right font-mono text-ink tabular-nums">
                        {formatPrice(row.effectiveSellTRY, "TRY")}
                      </td>
                      <td className="px-3 py-3 text-right font-mono text-ink-muted tabular-nums">
                        {formatPrice(row.buyTRY, "TRY")}
                      </td>
                      <td className="px-3 py-3 text-right font-mono text-ink tabular-nums">
                        {formatNumber(row.units, 2)} {row.unit}
                      </td>
                      <td className="px-3 py-3 text-right font-mono font-semibold text-ink tabular-nums">
                        {formatNumber(row.fineGoldGrams, 2)} gr
                      </td>
                      <td className="px-3 py-3 text-right font-mono text-down tabular-nums">
                        -{formatPrice(row.instantLoss, "TRY")}
                      </td>
                      <td className="py-3 pr-4 text-right">
                        <span
                          className={`inline-block rounded px-2 py-0.5 font-mono text-[11px] font-bold ${
                            row.breakEvenPct <= 1.2
                              ? "bg-up-soft text-up"
                              : row.breakEvenPct <= 3
                                ? "bg-accent-soft text-accent"
                                : "bg-down-soft text-down"
                          }`}
                        >
                          +%{formatNumber(row.breakEvenPct, 2)}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      ) : null}

      {/* TAB 3: POSITION SIZE & RISK/REWARD CALCULATOR */}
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
                {(["METAL", "CRYPTO", "BIST", "US_STOCK", "INDEX_FX"] as const).map((cat) => (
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
