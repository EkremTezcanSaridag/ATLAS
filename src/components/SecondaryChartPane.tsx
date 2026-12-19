"use client";

import React, { useEffect, useRef, useState } from "react";
import { ColorType, CrosshairMode, IChartApi, UTCTimestamp, createChart } from "lightweight-charts";
import { ASSET_CATALOG, CATEGORY_LABELS } from "@/lib/assets";
import { formatPercent, formatPrice } from "@/lib/format";
import { calculateEMA } from "@/lib/indicators";
import type { CandlePoint, HistoryRange, MarketQuote, Timeframe } from "@/lib/market-data";
import { apiFetch } from "@/lib/client-api";

interface SecondaryChartPaneProps {
  symbol: string;
  onChangeSymbol: (s: string) => void;
  timeframe: Timeframe;
  range: HistoryRange;
  currency: "TRY" | "USD";
  theme: "dark" | "light";
  quote?: MarketQuote;
}

export function SecondaryChartPane({
  symbol,
  onChangeSymbol,
  timeframe,
  range,
  currency,
  theme,
  quote,
}: SecondaryChartPaneProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [candles, setCandles] = useState<CandlePoint[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    setLoading(true);
    apiFetch(
      `/api/candles?symbol=${encodeURIComponent(symbol)}&tf=${encodeURIComponent(timeframe)}&range=${encodeURIComponent(range)}&currency=${currency}`,
      { cache: "no-store" }
    )
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (active && Array.isArray(d?.candles)) {
          setCandles(d.candles);
        }
      })
      .catch(() => {})
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [symbol, timeframe, range, currency]);

  useEffect(() => {
    const el = containerRef.current;
    if (!el || candles.length === 0) return;

    const isLight = theme === "light";
    const chart: IChartApi = createChart(el, {
      width: el.clientWidth || 420,
      height: el.clientHeight || 460,
      layout: {
        background: { type: ColorType.Solid, color: isLight ? "#ffffff" : "#111418" },
        textColor: isLight ? "#525b68" : "#8e96a3",
        fontFamily: "var(--font-jetbrains-mono), ui-monospace, monospace",
        fontSize: 11,
      },
      grid: {
        vertLines: { color: isLight ? "rgba(226, 229, 235, 0.85)" : "rgba(37, 42, 51, 0.6)" },
        horzLines: { color: isLight ? "rgba(226, 229, 235, 0.85)" : "rgba(37, 42, 51, 0.6)" },
      },
      crosshair: { mode: CrosshairMode.Normal },
      rightPriceScale: { borderColor: isLight ? "#e2e5eb" : "#252a33" },
      timeScale: {
        borderColor: isLight ? "#e2e5eb" : "#252a33",
        timeVisible:
          timeframe === "1m" ||
          timeframe === "5m" ||
          timeframe === "15m" ||
          timeframe === "1H" ||
          timeframe === "4H",
      },
    });

    const up = isLight ? "#0d9f6e" : "#16c784";
    const down = isLight ? "#dc2626" : "#ea3943";

    const series = chart.addCandlestickSeries({
      upColor: up,
      downColor: down,
      borderUpColor: up,
      borderDownColor: down,
      wickUpColor: up,
      wickDownColor: down,
    });
    series.setData(
      candles.map((c) => ({
        time: c.time as UTCTimestamp,
        open: c.open,
        high: c.high,
        low: c.low,
        close: c.close,
      }))
    );

    const ema20 = calculateEMA(candles, 20);
    if (ema20.length > 0) {
      const emaS = chart.addLineSeries({
        color: "#3b82f6",
        lineWidth: 1,
        priceLineVisible: false,
        lastValueVisible: false,
      });
      emaS.setData(ema20.map((p) => ({ time: p.time as UTCTimestamp, value: p.value })));
    }

    chart.timeScale().fitContent();

    const ro = new ResizeObserver((entries) => {
      const rect = entries[0]?.contentRect;
      if (!rect) return;
      chart.applyOptions({
        width: Math.max(260, Math.floor(rect.width)),
        height: Math.max(320, Math.floor(rect.height)),
      });
    });
    ro.observe(el);

    return () => {
      ro.disconnect();
      chart.remove();
    };
  }, [candles, theme, timeframe]);

  const price = quote ? (currency === "TRY" ? quote.priceTRY : quote.priceUSD) : 0;

  return (
    <div className="fw-card flex flex-col overflow-hidden">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line bg-subtle px-3 py-2">
        <select
          value={symbol}
          onChange={(e) => onChangeSymbol(e.target.value)}
          className="fw-input w-48 py-1 font-mono text-xs font-bold"
          aria-label="İkinci grafik varlığı"
        >
          {(["METAL", "CRYPTO", "BIST", "US_STOCK", "ETF_FUND", "INDEX_FX"] as const).map((cat) => (
            <optgroup key={cat} label={CATEGORY_LABELS[cat]}>
              {ASSET_CATALOG.filter((a) => a.category === cat).map((asset) => (
                <option key={asset.symbol} value={asset.symbol}>
                  {asset.shortCode} — {asset.name}
                </option>
              ))}
            </optgroup>
          ))}
        </select>
        {quote ? (
          <div className="flex items-center gap-2 font-mono text-xs tabular-nums">
            <span className="font-bold text-ink">{formatPrice(price, currency)}</span>
            <span className={quote.changePct24h >= 0 ? "text-up" : "text-down"}>
              {formatPercent(quote.changePct24h)}
            </span>
          </div>
        ) : null}
      </div>
      <div className="relative h-[460px] w-full bg-panel sm:h-[520px]">
        <div ref={containerRef} className="h-full w-full" />
        {loading ? (
          <div className="absolute inset-0 flex items-center justify-center bg-panel/80 font-mono text-xs text-ink-muted">
            İkinci grafik yükleniyor...
          </div>
        ) : null}
      </div>
    </div>
  );
}
