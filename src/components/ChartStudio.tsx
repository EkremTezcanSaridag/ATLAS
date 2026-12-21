"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import {
  ColorType,
  CrosshairMode,
  IChartApi,
  ISeriesApi,
  LineStyle,
  Logical,
  PriceScaleMode,
  UTCTimestamp,
  createChart,
} from "lightweight-charts";
import {
  BellPlus,
  Camera,
  CandlestickChart,
  Columns2,
  GitCompareArrows,
  Layers,
  LineChart,
  Maximize2,
  Minimize2,
  Minus,
  MousePointer2,
  MoveUpRight,
  Radar,
  RotateCcw,
  Ruler,
  SlidersHorizontal,
  Sparkles,
  Square,
  Star,
  Trash2,
  TrendingUp,
  Type,
  Undo2,
  X,
  ZoomIn,
  ZoomOut,
} from "lucide-react";
import { useApp } from "@/components/AppProvider";
import { OrderBookPanel } from "@/components/OrderBookPanel";
import { SecondaryChartPane } from "@/components/SecondaryChartPane";
import { ASSET_CATALOG, CATEGORY_LABELS, getAssetBySymbol } from "@/lib/assets";
import { formatCompactMoney, formatPercent, formatPrice } from "@/lib/format";
import {
  calculateBollingerBands,
  calculateEMA,
  calculateMACD,
  calculateRSI,
  calculateSMA,
  detectSupportResistance,
} from "@/lib/indicators";
import type { CandlePoint, HistoryRange, MarketQuote, Timeframe } from "@/lib/market-data";
import { fetchBrowserBinanceCandles } from "@/lib/binance-client";
import { apiFetch } from "@/lib/client-api";

type ChartStyle = "CANDLE" | "AREA" | "LINE";
type DrawingTool =
  | "CURSOR"
  | "TRENDLINE"
  | "HORIZONTAL"
  | "RAY"
  | "RECTANGLE"
  | "FIB"
  | "TEXT"
  | "MEASURE";

interface DrawingPoint {
  time: number;
  price: number;
}

interface StoredDrawing {
  id: string;
  symbol: string;
  timeframe: string;
  tool: Exclude<DrawingTool, "CURSOR" | "MEASURE">;
  points: DrawingPoint[];
  color: string;
  label?: string | null;
}

const TIMEFRAMES: Array<{ id: Timeframe; label: string }> = [
  { id: "1m", label: "1dk" },
  { id: "5m", label: "5dk" },
  { id: "15m", label: "15dk" },
  { id: "1H", label: "1S" },
  { id: "4H", label: "4S" },
  { id: "1D", label: "1G" },
  { id: "1W", label: "1H" },
  { id: "1M", label: "1A" },
];

const HISTORY_RANGES: Array<{ id: HistoryRange; label: string; autoTf?: Timeframe }> = [
  { id: "3M", label: "3A", autoTf: "1D" },
  { id: "1Y", label: "1Y", autoTf: "1D" },
  { id: "3Y", label: "3Y", autoTf: "1D" },
  { id: "5Y", label: "5Y", autoTf: "1W" },
  { id: "10Y", label: "10Y", autoTf: "1W" },
  { id: "MAX", label: "TÜMÜ", autoTf: "1M" },
];

const DRAWING_TOOLS: Array<{
  id: DrawingTool;
  label: string;
  hint: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  { id: "CURSOR", label: "İmleç", hint: "Grafiği kaydır ve yakınlaştır", icon: MousePointer2 },
  { id: "TRENDLINE", label: "Trend Çizgisi", hint: "2 nokta seçerek trend çiz", icon: TrendingUp },
  { id: "HORIZONTAL", label: "Yatay Seviye", hint: "1 tıkla destek / direnç çiz", icon: Minus },
  { id: "RAY", label: "Işın", hint: "2 noktadan ileriye uzanan ışın", icon: MoveUpRight },
  { id: "RECTANGLE", label: "Bölge Kutusu", hint: "2 köşe seçerek arz/talep bölgesi çiz", icon: Square },
  { id: "FIB", label: "Fibonacci", hint: "Dip ve tepe arasında Fibo seviyeleri", icon: SlidersHorizontal },
  { id: "TEXT", label: "Metin Notu", hint: "Grafik üzerine not ekle", icon: Type },
  { id: "MEASURE", label: "Cetvel", hint: "2 nokta arası % ve fiyat ölç", icon: Ruler },
];

const COLOR_SWATCHES = [
  "#f06820",
  "#16c784",
  "#ea3943",
  "#3b82f6",
  "#a855f7",
  "#94a3b8",
];

const FIB_LEVELS = [0, 0.236, 0.382, 0.5, 0.618, 0.786, 1];

export function ChartStudio() {
  const searchParams = useSearchParams();
  const router = useRouter();
  const {
    user,
    theme,
    currency,
    snapshot,
    quoteMap,
    watchlist,
    toggleWatchlist,
    refreshAlerts,
    pushToast,
  } = useApp();

  const initialSymbol = searchParams.get("symbol") || "GRAMALTIN";
  const [symbol, setSymbol] = useState(initialSymbol);
  const [timeframe, setTimeframe] = useState<Timeframe>("1W");
  const [historyRange, setHistoryRange] = useState<HistoryRange>("10Y");
  const [chartStyle, setChartStyle] = useState<ChartStyle>("CANDLE");
  const [isFullscreen, setIsFullscreen] = useState(false);

  // Split View & Quad View & Compare Mode
  const [splitView, setSplitView] = useState(false);
  const [quadView, setQuadView] = useState(false);
  const [splitSymbol, setSplitSymbol] = useState("XAUUSD");
  const [quadSymbol3, setQuadSymbol3] = useState("BTCUSDT");
  const [quadSymbol4, setQuadSymbol4] = useState("THYAO.IS");
  const [compareSymbol, setCompareSymbol] = useState<string>("");
  const [compareCandles, setCompareCandles] = useState<CandlePoint[]>([]);

  // Indicators & Auto Support/Resistance
  const [showEma20, setShowEma20] = useState(true);
  const [showSma200, setShowSma200] = useState(false);
  const [showBollinger, setShowBollinger] = useState(false);
  const [showVolume, setShowVolume] = useState(true);
  const [showRsi, setShowRsi] = useState(false);
  const [showMacd, setShowMacd] = useState(false);
  const [showAutoSR, setShowAutoSR] = useState(false);

  // Candles state
  const [candles, setCandles] = useState<CandlePoint[]>([]);
  const [candleSource, setCandleSource] = useState<"LIVE" | "SIMULATED">("SIMULATED");
  const [loadingCandles, setLoadingCandles] = useState(true);
  const [hoverOhlc, setHoverOhlc] = useState<CandlePoint | null>(null);

  // Drawing state
  const [activeTool, setActiveTool] = useState<DrawingTool>("CURSOR");
  const [drawColor, setDrawColor] = useState<string>("#f06820");
  const [drawings, setDrawings] = useState<StoredDrawing[]>([]);
  const [draftStart, setDraftStart] = useState<DrawingPoint | null>(null);
  const [cursorPoint, setCursorPoint] = useState<DrawingPoint | null>(null);
  const [measureBox, setMeasureBox] = useState<{ p1: DrawingPoint; p2: DrawingPoint } | null>(null);
  const [pendingTextPoint, setPendingTextPoint] = useState<DrawingPoint | null>(null);
  const [textInput, setTextInput] = useState("");
  const [viewportTick, setViewportTick] = useState(0);

  // Quick alert
  const [showQuickAlert, setShowQuickAlert] = useState(false);
  const [quickAlertTarget, setQuickAlertTarget] = useState("");
  const [quickAlertCondition, setQuickAlertCondition] = useState<"ABOVE" | "BELOW">("ABOVE");
  const [quickAlertNote, setQuickAlertNote] = useState("");
  const [savingAlert, setSavingAlert] = useState(false);

  // AI Technical Chart Analysis
  const [showAiPanel, setShowAiPanel] = useState(false);
  const [aiLoading, setAiLoading] = useState(false);
  const [aiResult, setAiResult] = useState<{
    text: string;
    rsi: number;
    ema20: number;
    trend: "YUKSELIS" | "DUSUS" | "YATAY";
  } | null>(null);

  const [railSearch, setRailSearch] = useState("");

  const mainContainerRef = useRef<HTMLDivElement | null>(null);
  const rsiContainerRef = useRef<HTMLDivElement | null>(null);
  const macdContainerRef = useRef<HTMLDivElement | null>(null);
  const chartRef = useRef<IChartApi | null>(null);
  const rsiChartRef = useRef<IChartApi | null>(null);
  const macdChartRef = useRef<IChartApi | null>(null);
  const mainSeriesRef = useRef<ISeriesApi<"Candlestick" | "Area" | "Line"> | null>(null);
  const candlesRef = useRef<CandlePoint[]>([]);
  const quoteMapRef = useRef(quoteMap);
  quoteMapRef.current = quoteMap;
  const usdTryRef = useRef(snapshot?.fx.usdTry ?? 51.35);
  if (snapshot?.fx.usdTry) usdTryRef.current = snapshot.fx.usdTry;
  const savedLogicalRangeRef = useRef<{ from: number; to: number } | null>(null);
  const [chartSize, setChartSize] = useState({ width: 800, height: 500 });

  useEffect(() => {
    const paramSym = searchParams.get("symbol");
    if (paramSym && paramSym !== symbol) {
      setSymbol(paramSym);
    }
  }, [searchParams, symbol]);

  const currentQuote: MarketQuote | undefined = quoteMap.get(symbol);

  // Fetch primary candles (prefer direct live Binance klines in browser for crypto to bypass Vercel US geo-block!)
  useEffect(() => {
    let active = true;
    setLoadingCandles(true);
    setDraftStart(null);
    setMeasureBox(null);
    setShowAiPanel(false);
    setAiResult(null);
    savedLogicalRangeRef.current = null;

    const load = async () => {
      try {
        const asset = getAssetBySymbol(symbol);
        if (asset?.binanceSymbol) {
          const liveList = await fetchBrowserBinanceCandles(
            asset.binanceSymbol,
            timeframe,
            currency,
            usdTryRef.current
          );
          if (liveList && liveList.length > 15 && active) {
            setCandles(liveList);
            candlesRef.current = liveList;
            setCandleSource("LIVE");
            setHoverOhlc(liveList[liveList.length - 1] ?? null);
            setLoadingCandles(false);
            return;
          }
        }

        const res = await apiFetch(
          `/api/candles?symbol=${encodeURIComponent(symbol)}&tf=${encodeURIComponent(timeframe)}&range=${encodeURIComponent(historyRange)}&currency=${currency}`,
          { cache: "no-store" }
        );
        const data = res.ok ? await res.json() : null;
        if (!active || !data) return;

        // If server returned SIMULATED for a Binance crypto asset, still try browser Binance klines
        if (data.source !== "LIVE" && asset?.binanceSymbol) {
          const liveList = await fetchBrowserBinanceCandles(
            asset.binanceSymbol,
            timeframe,
            currency,
            usdTryRef.current
          );
          if (liveList && liveList.length > 15 && active) {
            setCandles(liveList);
            candlesRef.current = liveList;
            setCandleSource("LIVE");
            setHoverOhlc(liveList[liveList.length - 1] ?? null);
            return;
          }
        }

        const list = Array.isArray(data.candles) ? (data.candles as CandlePoint[]) : [];
        setCandles(list);
        candlesRef.current = list;
        setCandleSource(data.source ?? "SIMULATED");
        setHoverOhlc(list[list.length - 1] ?? null);
      } catch {
        // ignore transient errors
      } finally {
        if (active) setLoadingCandles(false);
      }
    };

    void load();

    return () => {
      active = false;
    };
  }, [symbol, timeframe, historyRange, currency]);

  // Fetch comparison asset candles when Compare Mode is active
  useEffect(() => {
    if (!compareSymbol || compareSymbol === symbol) {
      setCompareCandles([]);
      return;
    }
    let active = true;
    apiFetch(
      `/api/candles?symbol=${encodeURIComponent(compareSymbol)}&tf=${encodeURIComponent(timeframe)}&range=${encodeURIComponent(historyRange)}&currency=${currency}`,
      { cache: "no-store" }
    )
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (active && Array.isArray(d?.candles)) {
          setCompareCandles(d.candles);
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [compareSymbol, symbol, timeframe, historyRange, currency]);

  // Load saved drawings
  useEffect(() => {
    let active = true;
    if (!user) {
      try {
        const raw = localStorage.getItem(`atlas_drawings_${symbol}`);
        setDrawings(raw ? (JSON.parse(raw) as StoredDrawing[]) : []);
      } catch {
        setDrawings([]);
      }
      return;
    }

    apiFetch(`/api/drawings?symbol=${encodeURIComponent(symbol)}`, { cache: "no-store" })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (!active || !data) return;
        setDrawings(Array.isArray(data.drawings) ? data.drawings : []);
      })
      .catch(() => {});

    return () => {
      active = false;
    };
  }, [symbol, user]);

  const detectedSR = useMemo(() => {
    if (!showAutoSR || candles.length < 30) return [];
    return detectSupportResistance(candles, 2);
  }, [showAutoSR, candles]);

  // Build charts
  useEffect(() => {
    const container = mainContainerRef.current;
    if (!container || candles.length === 0) return;

    const isLight = theme === "light";
    const bgHex = isLight ? "#ffffff" : "#111418";
    const textHex = isLight ? "#525b68" : "#8e96a3";
    const gridHex = isLight ? "rgba(226, 229, 235, 0.85)" : "rgba(37, 42, 51, 0.6)";
    const borderHex = isLight ? "#e2e5eb" : "#252a33";
    const labelBgHex = isLight ? "#111317" : "#252a33";
    const upHex = isLight ? "#0d9f6e" : "#16c784";
    const downHex = isLight ? "#dc2626" : "#ea3943";

    const width = container.clientWidth || 800;
    const height = container.clientHeight || 500;
    setChartSize({ width, height });

    const isCompareActive = Boolean(compareSymbol && compareCandles.length > 10);

    const chart = createChart(container, {
      width,
      height,
      layout: {
        background: { type: ColorType.Solid, color: bgHex },
        textColor: textHex,
        fontFamily: "var(--font-jetbrains-mono), ui-monospace, monospace",
        fontSize: 11,
      },
      grid: {
        vertLines: { color: gridHex },
        horzLines: { color: gridHex },
      },
      crosshair: {
        mode: CrosshairMode.Normal,
        vertLine: {
          color: "rgba(240, 104, 32, 0.45)",
          labelBackgroundColor: labelBgHex,
        },
        horzLine: {
          color: "rgba(240, 104, 32, 0.45)",
          labelBackgroundColor: labelBgHex,
        },
      },
      rightPriceScale: {
        borderColor: borderHex,
        mode: isCompareActive ? PriceScaleMode.Percentage : PriceScaleMode.Normal,
        scaleMargins: { top: 0.08, bottom: showVolume && !isCompareActive ? 0.22 : 0.08 },
      },
      timeScale: {
        borderColor: borderHex,
        timeVisible:
          timeframe === "1m" ||
          timeframe === "5m" ||
          timeframe === "15m" ||
          timeframe === "1H" ||
          timeframe === "4H",
        secondsVisible: false,
        rightOffset: 8,
        minBarSpacing: 1.5,
      },
      handleScroll: {
        mouseWheel: true,
        pressedMouseMove: true,
        horzTouchDrag: true,
        vertTouchDrag: false,
      },
      handleScale: {
        axisPressedMouseMove: true,
        mouseWheel: true,
        pinch: true,
      },
    });

    chartRef.current = chart;

    let mainSeries: ISeriesApi<"Candlestick" | "Area" | "Line">;
    if (chartStyle === "CANDLE" && !isCompareActive) {
      const s = chart.addCandlestickSeries({
        upColor: upHex,
        downColor: downHex,
        borderUpColor: upHex,
        borderDownColor: downHex,
        wickUpColor: upHex,
        wickDownColor: downHex,
      });
      s.setData(
        candles.map((c) => ({
          time: c.time as UTCTimestamp,
          open: c.open,
          high: c.high,
          low: c.low,
          close: c.close,
        }))
      );
      mainSeries = s;
    } else if (chartStyle === "AREA" && !isCompareActive) {
      const s = chart.addAreaSeries({
        lineColor: "#f06820",
        topColor: "rgba(240, 104, 32, 0.24)",
        bottomColor: "rgba(240, 104, 32, 0.01)",
        lineWidth: 2,
      });
      s.setData(candles.map((c) => ({ time: c.time as UTCTimestamp, value: c.close })));
      mainSeries = s;
    } else {
      const s = chart.addLineSeries({
        color: "#f06820",
        lineWidth: 2,
        title: quoteMapRef.current.get(symbol)?.shortCode ?? symbol,
      });
      s.setData(candles.map((c) => ({ time: c.time as UTCTimestamp, value: c.close })));
      mainSeries = s;
    }
    mainSeriesRef.current = mainSeries;

    // Compare Mode overlay line (Percentage scale)
    if (isCompareActive) {
      const cmpQuote = quoteMapRef.current.get(compareSymbol);
      const cmpSeries = chart.addLineSeries({
        color: "#3b82f6",
        lineWidth: 2,
        title: cmpQuote?.shortCode ?? compareSymbol,
      });
      cmpSeries.setData(
        compareCandles.map((c) => ({ time: c.time as UTCTimestamp, value: c.close }))
      );
    }

    // Algorithmic Auto Support & Resistance lines
    if (showAutoSR && !isCompareActive && detectedSR.length > 0) {
      for (const lvl of detectedSR) {
        mainSeries.createPriceLine({
          price: lvl.price,
          color: lvl.kind === "RESISTANCE" ? downHex : upHex,
          lineWidth: 1,
          lineStyle: LineStyle.Dashed,
          axisLabelVisible: true,
          title:
            lvl.kind === "RESISTANCE"
              ? `Oto Direnç (${lvl.touches}x)`
              : `Oto Destek (${lvl.touches}x)`,
        });
      }
    }

    // Volume
    if (showVolume && !isCompareActive) {
      const volSeries = chart.addHistogramSeries({
        priceFormat: { type: "volume" },
        priceScaleId: "",
      });
      volSeries.priceScale().applyOptions({ scaleMargins: { top: 0.82, bottom: 0 } });
      volSeries.setData(
        candles.map((c) => ({
          time: c.time as UTCTimestamp,
          value: c.volume,
          color:
            c.close >= c.open
              ? "rgba(22, 199, 132, 0.24)"
              : "rgba(234, 57, 67, 0.24)",
        }))
      );
    }

    if (showEma20 && !isCompareActive) {
      const ema20 = calculateEMA(candles, 20);
      const s = chart.addLineSeries({
        color: "#f06820",
        lineWidth: 1,
        priceLineVisible: false,
        lastValueVisible: false,
      });
      s.setData(ema20.map((p) => ({ time: p.time as UTCTimestamp, value: p.value })));
    }

    if (showSma200 && !isCompareActive) {
      const sma200 = calculateSMA(candles, 200);
      if (sma200.length > 0) {
        const s = chart.addLineSeries({
          color: "#3b82f6",
          lineWidth: 2,
          priceLineVisible: false,
          lastValueVisible: false,
        });
        s.setData(sma200.map((p) => ({ time: p.time as UTCTimestamp, value: p.value })));
      }
    }

    if (showBollinger && !isCompareActive) {
      const bb = calculateBollingerBands(candles, 20, 2);
      const u = chart.addLineSeries({
        color: "rgba(148, 163, 184, 0.7)",
        lineWidth: 1,
        lineStyle: LineStyle.Dashed,
        priceLineVisible: false,
        lastValueVisible: false,
      });
      const l = chart.addLineSeries({
        color: "rgba(148, 163, 184, 0.7)",
        lineWidth: 1,
        lineStyle: LineStyle.Dashed,
        priceLineVisible: false,
        lastValueVisible: false,
      });
      u.setData(bb.upper.map((p) => ({ time: p.time as UTCTimestamp, value: p.value })));
      l.setData(bb.lower.map((p) => ({ time: p.time as UTCTimestamp, value: p.value })));
    }

    if (savedLogicalRangeRef.current) {
      chart.timeScale().setVisibleLogicalRange(savedLogicalRangeRef.current);
    } else {
      chart.timeScale().fitContent();
    }

    const candleByTime = new Map(candles.map((c) => [c.time, c]));
    chart.subscribeCrosshairMove((param) => {
      if (param.time && typeof param.time === "number") {
        const hit = candleByTime.get(param.time);
        if (hit) setHoverOhlc(hit);
      }
    });

    const triggerOverlaySync = () => setViewportTick((t) => t + 1);
    chart.timeScale().subscribeVisibleLogicalRangeChange((range) => {
      if (range) {
        savedLogicalRangeRef.current = { from: range.from, to: range.to };
        rsiChartRef.current?.timeScale().setVisibleLogicalRange(range);
        macdChartRef.current?.timeScale().setVisibleLogicalRange(range);
      }
      triggerOverlaySync();
    });

    // RSI 14 Sub-Chart
    let rsiChart: IChartApi | null = null;
    if (showRsi && rsiContainerRef.current) {
      const rsiData = calculateRSI(candles, 14);
      rsiChart = createChart(rsiContainerRef.current, {
        width,
        height: 115,
        layout: { background: { type: ColorType.Solid, color: bgHex }, textColor: textHex, fontSize: 10 },
        grid: { vertLines: { color: gridHex }, horzLines: { color: gridHex } },
        rightPriceScale: { borderColor: borderHex },
        timeScale: { borderColor: borderHex, visible: false },
      });
      rsiChartRef.current = rsiChart;
      const rsiS = rsiChart.addLineSeries({ color: "#a855f7", lineWidth: 2 });
      rsiS.setData(rsiData.map((p) => ({ time: p.time as UTCTimestamp, value: p.value })));
      rsiS.createPriceLine({ price: 70, color: "rgba(234,57,67,0.5)", lineStyle: LineStyle.Dashed, lineWidth: 1, axisLabelVisible: true, title: "70" });
      rsiS.createPriceLine({ price: 30, color: "rgba(22,199,132,0.5)", lineStyle: LineStyle.Dashed, lineWidth: 1, axisLabelVisible: true, title: "30" });
      rsiChart.timeScale().fitContent();
    }

    // MACD (12, 26, 9) Sub-Chart
    let macdChart: IChartApi | null = null;
    if (showMacd && macdContainerRef.current) {
      const macdOut = calculateMACD(candles, 12, 26, 9);
      macdChart = createChart(macdContainerRef.current, {
        width,
        height: 115,
        layout: { background: { type: ColorType.Solid, color: bgHex }, textColor: textHex, fontSize: 10 },
        grid: { vertLines: { color: gridHex }, horzLines: { color: gridHex } },
        rightPriceScale: { borderColor: borderHex },
        timeScale: { borderColor: borderHex, visible: false },
      });
      macdChartRef.current = macdChart;

      const histS = macdChart.addHistogramSeries({ priceLineVisible: false, lastValueVisible: false });
      histS.setData(
        macdOut.histogram.map((h) => ({
          time: h.time as UTCTimestamp,
          value: h.value,
          color: h.color,
        }))
      );
      const macdS = macdChart.addLineSeries({ color: "#3b82f6", lineWidth: 1.5 as unknown as 2, priceLineVisible: false });
      macdS.setData(macdOut.macd.map((p) => ({ time: p.time as UTCTimestamp, value: p.value })));
      const sigS = macdChart.addLineSeries({ color: "#f06820", lineWidth: 1.5 as unknown as 2, priceLineVisible: false });
      sigS.setData(macdOut.signal.map((p) => ({ time: p.time as UTCTimestamp, value: p.value })));
      macdChart.timeScale().fitContent();
    }

    const ro = new ResizeObserver((entries) => {
      const rect = entries[0]?.contentRect;
      if (!rect) return;
      const w = Math.max(280, Math.floor(rect.width));
      const h = Math.max(320, Math.floor(rect.height));
      setChartSize({ width: w, height: h });
      chart.applyOptions({ width: w, height: h });
      rsiChart?.applyOptions({ width: w });
      macdChart?.applyOptions({ width: w });
      triggerOverlaySync();
    });
    ro.observe(container);

    return () => {
      ro.disconnect();
      chart.remove();
      chartRef.current = null;
      mainSeriesRef.current = null;
      if (rsiChart) {
        rsiChart.remove();
        rsiChartRef.current = null;
      }
      if (macdChart) {
        macdChart.remove();
        macdChartRef.current = null;
      }
    };
  }, [
    candles,
    compareCandles,
    compareSymbol,
    theme,
    chartStyle,
    showEma20,
    showSma200,
    showBollinger,
    showVolume,
    showRsi,
    showMacd,
    showAutoSR,
    detectedSR,
    timeframe,
    symbol,
  ]);

  // Smooth live last-bar tick WITHOUT tearing down the chart or resetting user zoom
  useEffect(() => {
    const series = mainSeriesRef.current;
    const list = candlesRef.current;
    if (!series || !currentQuote || list.length === 0 || compareSymbol) return;
    const livePrice = currency === "TRY" ? currentQuote.priceTRY : currentQuote.priceUSD;
    if (!Number.isFinite(livePrice) || livePrice <= 0) return;
    const last = list[list.length - 1];
    const updated: CandlePoint = {
      ...last,
      close: livePrice,
      high: Math.max(last.high, livePrice),
      low: Math.min(last.low, livePrice),
    };
    list[list.length - 1] = updated;
    try {
      if (chartStyle === "CANDLE") {
        series.update({
          time: updated.time as UTCTimestamp,
          open: updated.open,
          high: updated.high,
          low: updated.low,
          close: updated.close,
        });
      } else {
        series.update({
          time: updated.time as UTCTimestamp,
          value: updated.close,
        });
      }
      setViewportTick((t) => t + 1);
    } catch {}
  }, [currentQuote, currency, chartStyle, compareSymbol]);

  // ESC cancels active drawing draft or returns to cursor mode
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        if (pendingTextPoint) {
          setPendingTextPoint(null);
        } else if (draftStart) {
          setDraftStart(null);
          setCursorPoint(null);
        } else if (activeTool !== "CURSOR") {
          setActiveTool("CURSOR");
          setCursorPoint(null);
        }
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [draftStart, activeTool, pendingTextPoint]);

  const handleDownloadChartPng = useCallback(() => {
    const chart = chartRef.current;
    if (!chart) return;
    try {
      const canvas = chart.takeScreenshot();
      const url = canvas.toDataURL("image/png");
      const a = document.createElement("a");
      a.href = url;
      a.download = `atlas-${symbol.toLowerCase()}-${timeframe}.png`;
      a.click();
      pushToast({
        title: "Grafik Kaydedildi",
        message: `${symbol} (${timeframe}) PNG olarak indirildi.`,
        variant: "success",
      });
    } catch {}
  }, [symbol, timeframe, pushToast]);

  const handleZoom = useCallback((factor: number) => {
    const chart = chartRef.current;
    if (!chart) return;
    const ts = chart.timeScale();
    const cur = ts.getVisibleLogicalRange();
    if (!cur) return;
    const span = cur.to - cur.from;
    const nextSpan = Math.max(12, Math.min(candlesRef.current.length + 20, span * factor));
    const anchor = cur.to;
    const nextRange = { from: anchor - nextSpan, to: anchor };
    savedLogicalRangeRef.current = nextRange;
    ts.setVisibleLogicalRange(nextRange);
  }, []);

  const handleResetZoom = useCallback(() => {
    const chart = chartRef.current;
    if (!chart) return;
    savedLogicalRangeRef.current = null;
    chart.timeScale().fitContent();
  }, []);

  // Exact piecewise inverse mapping between chart logical index and candle timestamps.
  // Eliminates backward jumping across weekend gaps, non-uniform Yahoo bars, and right whitespace.
  const getPlotBounds = useCallback(() => {
    const chart = chartRef.current;
    let rightScaleW = 68;
    let bottomScaleH = 28;
    try {
      const psW = chart?.priceScale("right").width();
      if (typeof psW === "number" && psW > 20 && psW < chartSize.width - 60) {
        rightScaleW = psW;
      }
      const tsH = chart?.timeScale().height();
      if (typeof tsH === "number" && tsH > 12 && tsH < chartSize.height - 60) {
        bottomScaleH = tsH;
      }
    } catch {}
    return {
      plotW: Math.max(100, chartSize.width - rightScaleW),
      plotH: Math.max(100, chartSize.height - bottomScaleH),
    };
  }, [chartSize.width, chartSize.height]);

  const timeToLogicalIndex = useCallback((timeSec: number, list: CandlePoint[]): number => {
    const n = list.length;
    const firstT = list[0].time;
    const lastT = list[n - 1].time;
    const leftStep = Math.max(1, list[1].time - firstT);
    const rightStep = Math.max(1, lastT - list[n - 2].time);

    if (timeSec <= firstT) {
      return (timeSec - firstT) / leftStep;
    }
    if (timeSec >= lastT) {
      return n - 1 + (timeSec - lastT) / rightStep;
    }

    // Binary search for segment list[lo].time <= timeSec <= list[lo + 1].time
    let lo = 0;
    let hi = n - 1;
    while (lo + 1 < hi) {
      const mid = (lo + hi) >> 1;
      if (list[mid].time <= timeSec) lo = mid;
      else hi = mid;
    }
    const segSpan = Math.max(1, list[lo + 1].time - list[lo].time);
    return lo + (timeSec - list[lo].time) / segSpan;
  }, []);

  const logicalIndexToTime = useCallback((logical: number, list: CandlePoint[]): number => {
    const n = list.length;
    const firstT = list[0].time;
    const lastT = list[n - 1].time;
    const leftStep = Math.max(1, list[1].time - firstT);
    const rightStep = Math.max(1, lastT - list[n - 2].time);

    if (logical <= 0) {
      return Math.round(firstT + logical * leftStep);
    }
    if (logical >= n - 1) {
      return Math.round(lastT + (logical - (n - 1)) * rightStep);
    }

    const idx = Math.floor(logical);
    const frac = logical - idx;
    const segSpan = list[idx + 1].time - list[idx].time;
    return Math.round(list[idx].time + frac * segSpan);
  }, []);

  const getTimeScaleTransform = useCallback(
    (list: CandlePoint[]): { x0: number; barSpacing: number } | null => {
      const chart = chartRef.current;
      if (!chart || list.length < 2) return null;
      const ts = chart.timeScale();
      const span = list.length - 1;
      // lightweight-charts logicalToCoordinate() returns 0 for any non-integer index;
      // anchor strictly on exact integers 0 and span to derive the exact affine transform.
      const x0 = ts.logicalToCoordinate(0 as Logical);
      const xN = ts.logicalToCoordinate(span as Logical);
      if (x0 === null || xN === null || !Number.isFinite(x0) || !Number.isFinite(xN)) {
        return null;
      }
      const barSpacing = (xN - x0) / span;
      if (!Number.isFinite(barSpacing) || barSpacing <= 1e-6) return null;
      return { x0, barSpacing };
    },
    []
  );

  const pointToXY = useCallback(
    (pt: DrawingPoint): { x: number; y: number } | null => {
      const series = mainSeriesRef.current;
      const list = candlesRef.current;
      if (!series || list.length < 2) return null;

      const y = series.priceToCoordinate(pt.price);
      if (y === null || !Number.isFinite(y)) return null;

      const transform = getTimeScaleTransform(list);
      if (!transform) return null;

      const logical = timeToLogicalIndex(pt.time, list);
      const x = transform.x0 + logical * transform.barSpacing;
      if (!Number.isFinite(x)) return null;
      return { x, y };
    },
    [getTimeScaleTransform, timeToLogicalIndex]
  );

  const xyToPoint = useCallback(
    (x: number, y: number): DrawingPoint | null => {
      const series = mainSeriesRef.current;
      const list = candlesRef.current;
      if (!series || list.length < 2) return null;

      const { plotW, plotH } = getPlotBounds();
      const clampedX = Math.max(0, Math.min(plotW - 1, x));
      const clampedY = Math.max(0, Math.min(plotH - 1, y));

      const price = series.coordinateToPrice(clampedY);
      if (price === null || !Number.isFinite(price)) return null;

      const transform = getTimeScaleTransform(list);
      if (!transform) return null;

      const logical = (clampedX - transform.x0) / transform.barSpacing;
      if (!Number.isFinite(logical)) return null;

      const timeSec = logicalIndexToTime(logical, list);
      return { time: timeSec, price: Math.round(price * 10000) / 10000 };
    },
    [getPlotBounds, getTimeScaleTransform, logicalIndexToTime]
  );

  const persistDrawing = useCallback(
    async (
      tool: Exclude<DrawingTool, "CURSOR" | "MEASURE">,
      points: DrawingPoint[],
      label?: string
    ) => {
      const localItem: StoredDrawing = {
        id: `local-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        symbol,
        timeframe,
        tool,
        points,
        color: drawColor,
        label: label ?? null,
      };

      if (!user) {
        setDrawings((prev) => {
          const next = [...prev, localItem];
          try {
            localStorage.setItem(`atlas_drawings_${symbol}`, JSON.stringify(next));
          } catch {}
          return next;
        });
        return;
      }

      setDrawings((prev) => [...prev, localItem]);
      try {
        const res = await apiFetch("/api/drawings", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            symbol,
            timeframe,
            tool,
            points,
            color: drawColor,
            label: label ?? null,
          }),
        });
        if (res.ok) {
          const { drawing } = await res.json();
          setDrawings((prev) => prev.map((d) => (d.id === localItem.id ? drawing : d)));
        }
      } catch {}
    },
    [symbol, timeframe, drawColor, user]
  );

  const deleteDrawing = useCallback(
    async (id: string) => {
      setDrawings((prev) => {
        const next = prev.filter((d) => d.id !== id);
        if (!user) {
          try {
            localStorage.setItem(`atlas_drawings_${symbol}`, JSON.stringify(next));
          } catch {}
        }
        return next;
      });
      if (user && !id.startsWith("local-")) {
        await apiFetch(`/api/drawings/${id}`, { method: "DELETE" }).catch(() => {});
      }
    },
    [symbol, user]
  );

  const clearAllDrawings = useCallback(async () => {
    setDrawings([]);
    setDraftStart(null);
    setMeasureBox(null);
    if (!user) {
      try {
        localStorage.removeItem(`atlas_drawings_${symbol}`);
      } catch {}
      return;
    }
    await apiFetch(`/api/drawings?symbol=${encodeURIComponent(symbol)}`, {
      method: "DELETE",
    }).catch(() => {});
  }, [symbol, user]);

  const handleOverlayMouseMove = (e: React.MouseEvent<SVGSVGElement>) => {
    if (activeTool === "CURSOR") return;
    const rect = e.currentTarget.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;
    const { plotW, plotH } = getPlotBounds();
    if (x > plotW || y > plotH) {
      setCursorPoint(null);
      return;
    }
    setCursorPoint(xyToPoint(x, y));
  };

  const handleOverlayClick = async (e: React.MouseEvent<SVGSVGElement>) => {
    if (activeTool === "CURSOR") return;
    const rect = e.currentTarget.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;
    const { plotW, plotH } = getPlotBounds();
    if (x > plotW || y > plotH) return;

    const pt = xyToPoint(x, y);
    if (!pt) return;

    if (activeTool === "HORIZONTAL") {
      await persistDrawing("HORIZONTAL", [pt], `Seviye ${formatPrice(pt.price, currency)}`);
      setCursorPoint(null);
      setActiveTool("CURSOR");
      return;
    }
    if (activeTool === "TEXT") {
      setPendingTextPoint(pt);
      setTextInput("");
      return;
    }
    if (activeTool === "MEASURE") {
      if (!draftStart) {
        setDraftStart(pt);
        setMeasureBox(null);
      } else {
        setMeasureBox({ p1: draftStart, p2: pt });
        setDraftStart(null);
      }
      return;
    }
    if (!draftStart) {
      setDraftStart(pt);
    } else {
      await persistDrawing(activeTool, [draftStart, pt]);
      setDraftStart(null);
      setCursorPoint(null);
      setActiveTool("CURSOR");
    }
  };

  const handleConfirmText = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!pendingTextPoint || !textInput.trim()) return;
    await persistDrawing("TEXT", [pendingTextPoint], textInput.trim());
    setPendingTextPoint(null);
    setTextInput("");
    setActiveTool("CURSOR");
  };

  const handleQuickAlertSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) {
      pushToast({
        title: "Giriş Gerekli",
        message: "Alarm kurmak için giriş yapın veya Demo hesabını kullanın.",
        variant: "info",
      });
      router.push("/giris");
      return;
    }
    const num = Number(quickAlertTarget);
    if (!Number.isFinite(num) || num <= 0) return;

    setSavingAlert(true);
    try {
      const res = await apiFetch("/api/alerts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          symbol,
          condition: quickAlertCondition,
          targetPrice: num,
          currency,
          note: quickAlertNote.trim() || undefined,
        }),
      });
      if (res.ok) {
        await refreshAlerts();
        pushToast({
          title: "Alarm Kuruldu",
          message: `${currentQuote?.shortCode ?? symbol} için ${formatPrice(num, currency)} hedef alarmı aktif.`,
          variant: "success",
        });
        setShowQuickAlert(false);
        setQuickAlertNote("");
      }
    } finally {
      setSavingAlert(false);
    }
  };

  const tagFill = theme === "light" ? "rgba(255,255,255,0.95)" : "rgba(17,20,24,0.92)";
  const tagText = theme === "light" ? "#111317" : "#f1f3f5";

  const renderDrawingSvg = (
    item: {
      id: string;
      tool: Exclude<DrawingTool, "CURSOR" | "MEASURE">;
      points: DrawingPoint[];
      color: string;
      label?: string | null;
    },
    isPreview = false
  ) => {
    void viewportTick;
    if (compareSymbol) return null;

    if (item.tool === "HORIZONTAL" && item.points[0]) {
      const p = pointToXY(item.points[0]);
      if (!p) return null;
      return (
        <g key={item.id} opacity={isPreview ? 0.7 : 1}>
          <line x1={0} y1={p.y} x2={chartSize.width} y2={p.y} stroke={item.color} strokeWidth={1.6} strokeDasharray="6 4" />
          <rect x={10} y={p.y - 20} width={148} height={18} rx={4} fill={tagFill} stroke={item.color} strokeWidth={0.9} />
          <text x={16} y={p.y - 7} fill={item.color} fontSize={10} fontFamily="monospace" fontWeight={600}>
            {formatPrice(item.points[0].price, currency)}
          </text>
        </g>
      );
    }

    if (item.tool === "TEXT" && item.points[0]) {
      const p = pointToXY(item.points[0]);
      if (!p) return null;
      const txt = item.label || "Not";
      const boxW = Math.max(70, txt.length * 7 + 18);
      return (
        <g key={item.id}>
          <circle cx={p.x} cy={p.y} r={3.5} fill={item.color} />
          <rect x={p.x + 6} y={p.y - 22} width={boxW} height={22} rx={4} fill={tagFill} stroke={item.color} strokeWidth={1} />
          <text x={p.x + 14} y={p.y - 7} fill={tagText} fontSize={11} fontWeight={600}>{txt}</text>
        </g>
      );
    }

    if (item.points.length < 2) return null;
    const p1 = pointToXY(item.points[0]);
    const p2 = pointToXY(item.points[1]);
    if (!p1 || !p2) return null;

    if (item.tool === "TRENDLINE") {
      return (
        <g key={item.id} opacity={isPreview ? 0.75 : 1}>
          <line x1={p1.x} y1={p1.y} x2={p2.x} y2={p2.y} stroke={item.color} strokeWidth={2} strokeLinecap="round" />
          <circle cx={p1.x} cy={p1.y} r={3.5} fill={item.color} />
          <circle cx={p2.x} cy={p2.y} r={3.5} fill={item.color} />
        </g>
      );
    }

    if (item.tool === "RAY") {
      const dx = p2.x - p1.x;
      const dy = p2.y - p1.y;
      const len = Math.hypot(dx, dy) || 1;
      const scale = Math.max(chartSize.width, chartSize.height) * 2;
      return (
        <g key={item.id} opacity={isPreview ? 0.75 : 1}>
          <line x1={p1.x} y1={p1.y} x2={p1.x + (dx / len) * scale} y2={p1.y + (dy / len) * scale} stroke={item.color} strokeWidth={1.8} />
          <circle cx={p1.x} cy={p1.y} r={3.5} fill={item.color} />
          <circle cx={p2.x} cy={p2.y} r={3.5} fill={item.color} />
        </g>
      );
    }

    if (item.tool === "RECTANGLE") {
      return (
        <g key={item.id} opacity={isPreview ? 0.75 : 1}>
          <rect
            x={Math.min(p1.x, p2.x)}
            y={Math.min(p1.y, p2.y)}
            width={Math.abs(p2.x - p1.x)}
            height={Math.abs(p2.y - p1.y)}
            fill={item.color}
            fillOpacity={0.14}
            stroke={item.color}
            strokeWidth={1.5}
          />
          <circle cx={p1.x} cy={p1.y} r={3} fill={item.color} />
          <circle cx={p2.x} cy={p2.y} r={3} fill={item.color} />
        </g>
      );
    }

    if (item.tool === "FIB") {
      const leftX = Math.min(p1.x, p2.x);
      const rightX = Math.max(p1.x, p2.x, leftX + 120);
      const priceStart = item.points[0].price;
      const priceEnd = item.points[1].price;
      const priceDiff = priceStart - priceEnd;

      return (
        <g key={item.id} opacity={isPreview ? 0.75 : 1}>
          <line x1={p1.x} y1={p1.y} x2={p2.x} y2={p2.y} stroke={item.color} strokeWidth={1} strokeDasharray="4 4" opacity={0.7} />
          {FIB_LEVELS.map((lvl) => {
            const lvlPrice = priceEnd + priceDiff * lvl;
            const py = mainSeriesRef.current?.priceToCoordinate(lvlPrice);
            if (py === null || py === undefined) return null;
            return (
              <g key={lvl}>
                <line x1={leftX} y1={py} x2={rightX} y2={py} stroke={item.color} strokeWidth={lvl === 0.618 || lvl === 0.5 ? 1.5 : 1} opacity={lvl === 0.618 || lvl === 0.5 ? 0.95 : 0.6} />
                <text x={leftX + 4} y={py - 3} fill={item.color} fontSize={10} fontFamily="monospace" fontWeight={600}>
                  {(lvl * 100).toFixed(1)}% ({formatPrice(lvlPrice, currency)})
                </text>
              </g>
            );
          })}
        </g>
      );
    }
    return null;
  };

  const renderMeasureOverlay = () => {
    void viewportTick;
    const activePair =
      activeTool === "MEASURE" && draftStart && cursorPoint
        ? { p1: draftStart, p2: cursorPoint }
        : measureBox;
    if (!activePair) return null;
    const a = pointToXY(activePair.p1);
    const b = pointToXY(activePair.p2);
    if (!a || !b) return null;

    const diff = activePair.p2.price - activePair.p1.price;
    const pct = activePair.p1.price > 0 ? (diff / activePair.p1.price) * 100 : 0;
    const isUp = diff >= 0;
    const rx = Math.min(a.x, b.x);
    const ry = Math.min(a.y, b.y);
    const rw = Math.abs(b.x - a.x);
    const rh = Math.abs(b.y - a.y);

    return (
      <g>
        <rect x={rx} y={ry} width={rw} height={rh} fill={isUp ? "rgba(22,199,132,0.16)" : "rgba(234,57,67,0.16)"} stroke={isUp ? "#16c784" : "#ea3943"} strokeWidth={1.4} strokeDasharray="5 3" />
        <rect x={rx + rw / 2 - 82} y={ry - 34} width={164} height={28} rx={4} fill={tagFill} stroke={isUp ? "#16c784" : "#ea3943"} />
        <text x={rx + rw / 2} y={ry - 16} textAnchor="middle" fill={isUp ? "#16c784" : "#ea3943"} fontSize={11} fontFamily="monospace" fontWeight={700}>
          {isUp ? "+" : ""}
          {formatPrice(diff, currency)} ({formatPercent(pct)})
        </text>
      </g>
    );
  };

  const filteredRailAssets = useMemo(() => {
    const q = railSearch.trim().toLowerCase();
    const list = snapshot?.quotes ?? [];
    if (!q) return list;
    return list.filter(
      (item) =>
        item.symbol.toLowerCase().includes(q) ||
        item.shortCode.toLowerCase().includes(q) ||
        item.name.toLowerCase().includes(q) ||
        item.sector.toLowerCase().includes(q)
    );
  }, [snapshot, railSearch]);

  const currentAssetMeta = useMemo(() => getAssetBySymbol(symbol), [symbol]);

  const currentPriceDisplay = currentQuote
    ? currency === "TRY"
      ? currentQuote.priceTRY
      : currentQuote.priceUSD
    : hoverOhlc?.close ?? 0;

  const isFav = watchlist.includes(symbol);

  const dateSpanLabel = useMemo(() => {
    if (candles.length < 2) return "";
    const startYear = new Date(candles[0].time * 1000).getFullYear();
    const endYear = new Date(candles[candles.length - 1].time * 1000).getFullYear();
    return `${startYear}–${endYear} · ${candles.length} bar`;
  }, [candles]);

  const handleRunAiTechnical = async () => {
    if (candles.length < 20 || aiLoading) return;
    setShowAiPanel(true);
    setAiLoading(true);

    const lastCandle = candles[candles.length - 1];
    const rsiArr = calculateRSI(candles, 14);
    const emaArr = calculateEMA(candles, 20);
    const smaArr = calculateSMA(candles, Math.min(200, Math.max(30, candles.length - 2)));
    const srLevels = detectSupportResistance(candles);

    const lastRsi = rsiArr[rsiArr.length - 1]?.value ?? 50;
    const lastEma20 = emaArr[emaArr.length - 1]?.value ?? lastCandle.close;
    const lastSma = smaArr[smaArr.length - 1]?.value ?? lastCandle.close;
    const trend: "YUKSELIS" | "DUSUS" | "YATAY" =
      lastCandle.close > lastEma20 * 1.005
        ? "YUKSELIS"
        : lastCandle.close < lastEma20 * 0.995
          ? "DUSUS"
          : "YATAY";

    const supports = srLevels
      .filter((s) => s.kind === "SUPPORT")
      .slice(0, 2)
      .map((s) => formatPrice(s.price, currency))
      .join(", ");
    const resistances = srLevels
      .filter((s) => s.kind === "RESISTANCE")
      .slice(0, 2)
      .map((s) => formatPrice(s.price, currency))
      .join(", ");

    const context = [
      `Varlık: ${currentQuote?.name ?? symbol} (${currentQuote?.shortCode ?? symbol}, ${currentQuote?.sector ?? ""})`,
      `Zaman Dilimi: ${timeframe} (${historyRange}), Para Birimi: ${currency}`,
      `Güncel Fiyat: ${formatPrice(lastCandle.close, currency)}, 24s Değişim: ${formatPercent(currentQuote?.changePct24h ?? 0)}`,
      `RSI(14): ${lastRsi.toFixed(1)}, EMA(20): ${formatPrice(lastEma20, currency)}, Uzun Vade Ort.: ${formatPrice(lastSma, currency)}`,
      supports ? `Otomatik Destekler: ${supports}` : "",
      resistances ? `Otomatik Dirençler: ${resistances}` : "",
    ]
      .filter(Boolean)
      .join("\n");

    const fallbackText =
      `• Trend Görünümü: ${currentQuote?.shortCode ?? symbol} fiyatı (${formatPrice(lastCandle.close, currency)}), EMA 20 (${formatPrice(lastEma20, currency)}) ${
        trend === "YUKSELIS" ? "üzerinde pozitif trendde" : trend === "DUSUS" ? "altında baskı altında" : "civarında yatay dengede"
      } seyrediyor.\n` +
      `• Momentum (RSI 14): ${lastRsi.toFixed(1)} seviyesi ${
        lastRsi >= 70
          ? "aşırı alım bölgesine işaret ediyor; kısa vadeli kâr satışı izlenebilir."
          : lastRsi <= 30
            ? "aşırı satım bölgesinde; tepki alımı potansiyeli öne çıkıyor."
            : "dengeli ve sağlıklı bir momentum görünümü sunuyor."
      }\n` +
      `• Kritik Seviyeler: ${supports ? `Destek ${supports}` : "Yakın destek EMA 20"}${
        resistances ? ` · Direnç ${resistances}` : ""
      }.`;

    try {
      const res = await fetch("/api/ai", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          query:
            "Bu teknik grafik verilerini 3 kısa madde halinde Türkçe yorumla (1. Trend, 2. Momentum/RSI, 3. Kritik Destek-Direnç). Yatırım tavsiyesi verme, net ve anlaşılır yaz.",
          context,
        }),
      });
      if (res.ok) {
        const json = (await res.json()) as { text?: string };
        if (json?.text) {
          setAiResult({ text: json.text, rsi: lastRsi, ema20: lastEma20, trend });
          setAiLoading(false);
          return;
        }
      }
    } catch {
      // Fallback below
    }

    setAiResult({ text: fallbackText, rsi: lastRsi, ema20: lastEma20, trend });
    setAiLoading(false);
  };

  return (
    <div className={isFullscreen ? "fixed inset-0 z-50 flex flex-col bg-app p-3 sm:p-4" : "space-y-3"}>
      {/* Row 1: Primary Chart Controls */}
      <div className="fw-card flex flex-col gap-2.5 p-3">
        <div className="flex flex-wrap items-center justify-between gap-2.5">
          {/* Symbol + Price */}
          <div className="flex flex-wrap items-center gap-2.5">
            <select
              value={symbol}
              onChange={(e) => {
                const next = e.target.value;
                setSymbol(next);
                router.replace(`/grafik?symbol=${encodeURIComponent(next)}`, { scroll: false });
              }}
              className="fw-input w-52 py-1.5 font-mono text-xs font-bold"
              aria-label="Varlık seç"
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

            <div className="flex items-center gap-2">
              <div>
                <p className="font-mono text-base font-bold text-ink tabular-nums">
                  {formatPrice(currentPriceDisplay, currency)}
                </p>
                <div className="flex items-center gap-1.5 font-mono text-[10px]">
                  {currentQuote ? (
                    <span className={currentQuote.changePct24h >= 0 ? "text-up" : "text-down"}>
                      {formatPercent(currentQuote.changePct24h)}
                    </span>
                  ) : null}
                  {dateSpanLabel ? (
                    <>
                      <span className="text-line-strong">·</span>
                      <span className="text-ink-faint">{dateSpanLabel}</span>
                    </>
                  ) : null}
                </div>
              </div>
              <button
                type="button"
                onClick={() => toggleWatchlist(symbol)}
                className={`rounded-md border border-line p-1.5 transition ${
                  isFav
                    ? "border-accent/40 bg-accent-soft text-accent"
                    : "bg-subtle text-ink-faint hover:text-ink"
                }`}
                title="İzleme listesi"
              >
                <Star className="h-3.5 w-3.5" fill={isFav ? "currentColor" : "none"} />
              </button>
            </div>
          </div>

          {/* Right Toolbar: Split View, Compare, Quick Alert, Fullscreen */}
          <div className="flex flex-wrap items-center gap-1.5">
            {/* Compare Overlay Selector */}
            <div className="flex items-center gap-1 rounded-md border border-line bg-subtle px-2 py-1">
              <GitCompareArrows className="h-3.5 w-3.5 text-ink-muted" />
              <select
                value={compareSymbol}
                onChange={(e) => setCompareSymbol(e.target.value)}
                className="bg-transparent font-mono text-[11px] font-semibold text-ink outline-none"
                title="Başka bir varlıkla % getiri kıyasla"
              >
                <option value="">Kıyasla: Yok</option>
                {ASSET_CATALOG.filter((a) => a.symbol !== symbol).map((a) => (
                  <option key={a.symbol} value={a.symbol}>
                    vs {a.shortCode}
                  </option>
                ))}
              </select>
            </div>

            <button
              type="button"
              onClick={() => {
                setSplitView((v) => !v);
                setQuadView(false);
              }}
              className={`inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1.5 text-xs font-semibold transition ${
                splitView && !quadView
                  ? "border-accent bg-accent-soft text-accent"
                  : "border-line bg-subtle text-ink-muted hover:text-ink"
              }`}
              title="Yan yana 2 farklı grafiği takip et"
            >
              <Columns2 className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">2&apos;li</span>
            </button>

            <button
              type="button"
              onClick={() => {
                setQuadView((v) => !v);
                setSplitView(false);
              }}
              className={`inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1.5 text-xs font-semibold transition ${
                quadView
                  ? "border-accent bg-accent-soft text-accent"
                  : "border-line bg-subtle text-ink-muted hover:text-ink"
              }`}
              title="Aynı anda 4 farklı grafiği 2x2 düzende takip et"
            >
              <Layers className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">4&apos;lü</span>
            </button>

            <button
              type="button"
              onClick={() => void handleRunAiTechnical()}
              disabled={aiLoading || candles.length < 20}
              className="inline-flex items-center gap-1.5 rounded-md border border-accent/60 bg-accent-soft px-2.5 py-1.5 text-xs font-semibold text-accent transition hover:bg-accent hover:text-white disabled:opacity-50"
              title="Açık olan grafiğin RSI, EMA ve destek/dirençlerini Atlas AI ile yorumla"
            >
              <Sparkles className={`h-3.5 w-3.5 ${aiLoading ? "animate-spin" : ""}`} />
              <span>AI Yorumla</span>
            </button>

            <button
              type="button"
              onClick={() => {
                setQuickAlertTarget(String(Math.round(currentPriceDisplay * 1.02 * 100) / 100));
                setShowQuickAlert((v) => !v);
              }}
              className="fw-btn-primary px-2.5 py-1.5 text-xs"
            >
              <BellPlus className="h-3.5 w-3.5" />
              <span>Alarm Kur</span>
            </button>

            <button
              type="button"
              onClick={handleDownloadChartPng}
              className="fw-btn-ghost px-2 py-1.5"
              title="Grafiği PNG olarak indir"
            >
              <Camera className="h-3.5 w-3.5" />
            </button>

            <button
              type="button"
              onClick={() => setIsFullscreen((v) => !v)}
              className="fw-btn-ghost px-2 py-1.5"
              title="Tam Ekran"
            >
              {isFullscreen ? <Minimize2 className="h-3.5 w-3.5" /> : <Maximize2 className="h-3.5 w-3.5" />}
            </button>
          </div>
        </div>

        {/* Row 2: Timeframes + Deep History Ranges (3A–TÜMÜ 2010+) + Style + Indicators */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-line pt-2.5">
          <div className="flex flex-wrap items-center gap-2">
            {/* Candle Interval */}
            <div className="flex items-center rounded-md border border-line bg-subtle p-0.5 font-mono text-[11px] font-semibold">
              {TIMEFRAMES.map((tf) => (
                <button
                  key={tf.id}
                  type="button"
                  onClick={() => setTimeframe(tf.id)}
                  className={`rounded px-2 py-0.5 transition ${
                    timeframe === tf.id ? "bg-panel text-ink shadow-sm" : "text-ink-faint hover:text-ink"
                  }`}
                >
                  {tf.label}
                </button>
              ))}
            </div>

            {/* Deep History Range Buttons (3A -> TÜMÜ / 2010–2026) */}
            <div className="flex items-center rounded-md border border-line bg-subtle p-0.5 font-mono text-[11px] font-semibold">
              {HISTORY_RANGES.map((r) => (
                <button
                  key={r.id}
                  type="button"
                  onClick={() => {
                    setHistoryRange(r.id);
                    if (
                      (r.id === "5Y" || r.id === "10Y" || r.id === "MAX") &&
                      (timeframe === "1m" ||
                        timeframe === "5m" ||
                        timeframe === "15m" ||
                        timeframe === "1H" ||
                        timeframe === "4H")
                    ) {
                      setTimeframe(r.autoTf ?? "1W");
                    }
                  }}
                  className={`rounded px-2 py-0.5 transition ${
                    historyRange === r.id
                      ? "bg-accent text-white"
                      : "text-ink-faint hover:text-ink"
                  }`}
                  title={`Geçmiş veri penceresi: ${r.label}`}
                >
                  {r.label}
                </button>
              ))}
            </div>

            {/* Chart Style */}
            <div className="flex items-center rounded-md border border-line bg-subtle p-0.5">
              <button
                type="button"
                onClick={() => setChartStyle("CANDLE")}
                className={`rounded p-1 ${chartStyle === "CANDLE" ? "bg-panel text-accent" : "text-ink-faint hover:text-ink"}`}
                title="Mum"
              >
                <CandlestickChart className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={() => setChartStyle("AREA")}
                className={`rounded p-1 ${chartStyle === "AREA" ? "bg-panel text-accent" : "text-ink-faint hover:text-ink"}`}
                title="Alan"
              >
                <Layers className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={() => setChartStyle("LINE")}
                className={`rounded p-1 ${chartStyle === "LINE" ? "bg-panel text-accent" : "text-ink-faint hover:text-ink"}`}
                title="Çizgi"
              >
                <LineChart className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>

          {/* Technical Indicators + Auto S/R */}
          <div className="flex flex-wrap items-center gap-1">
            {[
              { label: "EMA 20", active: showEma20, toggle: () => setShowEma20((v) => !v) },
              { label: "SMA 200", active: showSma200, toggle: () => setShowSma200((v) => !v) },
              { label: "BB", active: showBollinger, toggle: () => setShowBollinger((v) => !v) },
              { label: "Hacim", active: showVolume, toggle: () => setShowVolume((v) => !v) },
              { label: "RSI", active: showRsi, toggle: () => setShowRsi((v) => !v) },
              { label: "MACD", active: showMacd, toggle: () => setShowMacd((v) => !v) },
            ].map((ind) => (
              <button
                key={ind.label}
                type="button"
                onClick={ind.toggle}
                className={`rounded border px-2 py-1 font-mono text-[10px] font-semibold transition ${
                  ind.active
                    ? "border-accent/50 bg-accent-soft text-accent"
                    : "border-line bg-subtle text-ink-muted hover:text-ink"
                }`}
              >
                {ind.label}
              </button>
            ))}

            <button
              type="button"
              onClick={() => setShowAutoSR((v) => !v)}
              className={`inline-flex items-center gap-1 rounded border px-2 py-1 font-mono text-[10px] font-semibold transition ${
                showAutoSR
                  ? "border-up/60 bg-up-soft text-up"
                  : "border-line bg-subtle text-ink-muted hover:text-ink"
              }`}
              title="Pivot kümeleme algoritmasıyla destek ve direnç seviyelerini otomatik bul"
            >
              <Radar className="h-3 w-3" />
              <span>Oto S/R</span>
            </button>
          </div>
        </div>

        {/* Row 3: Asset Fundamentals Strip (Sector, 24h Range, 52W Range, Volume, Market Cap, P/E) */}
        {currentQuote && !isFullscreen ? (
          <div className="flex flex-wrap items-center justify-between gap-x-5 gap-y-2 border-t border-line pt-2.5 text-[11px]">
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 font-mono tabular-nums">
              <span className="rounded bg-subtle px-1.5 py-0.5 text-[10px] font-semibold text-ink-muted">
                {currentQuote.sector}
              </span>
              <span className="text-ink-faint">
                24s:{" "}
                <strong className="text-ink">
                  {formatPrice(currency === "TRY" ? currentQuote.low24hTRY : currentQuote.low24hUSD, currency, true)}
                </strong>{" "}
                –{" "}
                <strong className="text-ink">
                  {formatPrice(currency === "TRY" ? currentQuote.high24hTRY : currentQuote.high24hUSD, currency, true)}
                </strong>
              </span>
              <span className="text-ink-faint">
                52H:{" "}
                <strong className="text-ink">
                  {formatPrice(currency === "TRY" ? currentQuote.low52wTRY : currentQuote.low52wUSD, currency, true)}
                </strong>{" "}
                –{" "}
                <strong className="text-ink">
                  {formatPrice(currency === "TRY" ? currentQuote.high52wTRY : currentQuote.high52wUSD, currency, true)}
                </strong>
              </span>
              <span className="text-ink-faint">
                Hacim:{" "}
                <strong className="text-ink">
                  {formatCompactMoney(
                    currency === "TRY" ? currentQuote.volume24hTRY : currentQuote.volume24hUSD,
                    currency
                  )}
                </strong>
              </span>
              {((currency === "TRY" ? currentQuote.marketCapTRY : currentQuote.marketCapUSD) ?? 0) > 0 ? (
                <span className="text-ink-faint">
                  PD:{" "}
                  <strong className="text-ink">
                    {formatCompactMoney(
                      (currency === "TRY" ? currentQuote.marketCapTRY : currentQuote.marketCapUSD) ?? 0,
                      currency
                    )}
                  </strong>
                </span>
              ) : null}
              {currentQuote.peRatio ? (
                <span className="text-ink-faint">
                  F/K: <strong className="text-accent">{currentQuote.peRatio.toFixed(1)}x</strong>
                </span>
              ) : null}
            </div>
            {currentAssetMeta?.description ? (
              <p className="hidden max-w-md truncate text-[11px] text-ink-faint xl:block">
                {currentAssetMeta.description}
              </p>
            ) : null}
          </div>
        ) : null}
      </div>

      {/* Inline Atlas AI Technical Analysis Panel */}
      {showAiPanel ? (
        <div className="fw-card border-accent/50 p-3.5">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line pb-2">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 text-xs font-bold text-accent">
                <Sparkles className="h-3.5 w-3.5" />
                Atlas AI Teknik Yorum — {currentQuote?.shortCode ?? symbol} ({timeframe})
              </span>
              {aiResult ? (
                <div className="flex items-center gap-1.5 font-mono text-[10px]">
                  <span
                    className={`rounded px-1.5 py-0.5 font-semibold ${
                      aiResult.trend === "YUKSELIS"
                        ? "bg-up-soft text-up"
                        : aiResult.trend === "DUSUS"
                          ? "bg-down-soft text-down"
                          : "bg-subtle text-ink-muted"
                    }`}
                  >
                    Trend: {aiResult.trend === "YUKSELIS" ? "Pozitif" : aiResult.trend === "DUSUS" ? "Negatif" : "Yatay"}
                  </span>
                  <span className="rounded bg-subtle px-1.5 py-0.5 text-ink-muted">
                    RSI(14): <strong className="text-ink">{aiResult.rsi.toFixed(1)}</strong>
                  </span>
                  <span className="rounded bg-subtle px-1.5 py-0.5 text-ink-muted">
                    EMA 20: <strong className="text-ink">{formatPrice(aiResult.ema20, currency)}</strong>
                  </span>
                </div>
              ) : null}
            </div>
            <button
              type="button"
              onClick={() => setShowAiPanel(false)}
              className="rounded p-1 text-ink-faint hover:bg-subtle hover:text-ink"
              aria-label="Kapat"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
          {aiLoading ? (
            <div className="mt-2.5 flex items-center gap-2 font-mono text-xs text-ink-muted">
              <Sparkles className="h-3.5 w-3.5 animate-pulse text-accent" />
              <span>Mum verileri, RSI, EMA ve destek/direnç seviyeleri analiz ediliyor...</span>
            </div>
          ) : aiResult ? (
            <p className="mt-2.5 whitespace-pre-line text-xs leading-relaxed text-ink">
              {aiResult.text}
            </p>
          ) : null}
        </div>
      ) : null}

      {/* Inline Quick Alert */}
      {showQuickAlert ? (
        <form onSubmit={handleQuickAlertSubmit} className="fw-card flex flex-wrap items-end gap-3 border-accent/50 p-3.5">
          <div className="min-w-[140px]">
            <label className="mb-1 block text-[11px] text-ink-muted">Koşul</label>
            <select
              value={quickAlertCondition}
              onChange={(e) => setQuickAlertCondition(e.target.value as "ABOVE" | "BELOW")}
              className="fw-input py-1.5 text-xs"
            >
              <option value="ABOVE">Fiyat üzerine (&ge;)</option>
              <option value="BELOW">Fiyat altına (&le;)</option>
            </select>
          </div>
          <div className="min-w-[140px]">
            <label className="mb-1 block text-[11px] text-ink-muted">Hedef ({currency})</label>
            <input
              type="number"
              step="any"
              required
              value={quickAlertTarget}
              onChange={(e) => setQuickAlertTarget(e.target.value)}
              className="fw-input py-1.5 font-mono text-xs"
            />
          </div>
          <div className="min-w-[160px] flex-1">
            <label className="mb-1 block text-[11px] text-ink-muted">Not</label>
            <input
              type="text"
              value={quickAlertNote}
              onChange={(e) => setQuickAlertNote(e.target.value)}
              placeholder="Örn. 10 yıllık direnç kırılımı"
              className="fw-input py-1.5 text-xs"
            />
          </div>
          <div className="flex items-center gap-1.5">
            <button type="submit" disabled={savingAlert} className="fw-btn-primary py-1.5 text-xs">
              {savingAlert ? "..." : "Kaydet"}
            </button>
            <button type="button" onClick={() => setShowQuickAlert(false)} className="fw-btn-ghost py-1.5 text-xs">
              İptal
            </button>
          </div>
        </form>
      ) : null}

      {/* Main Chart Area (Normal or 2-Pane Split View) */}
      <div className={`grid grid-cols-1 gap-3.5 ${isFullscreen ? "flex-1 lg:grid-cols-12" : "lg:grid-cols-12"}`}>
        {/* Primary Chart Card */}
        <div
          className={`fw-card flex flex-col overflow-hidden ${
            splitView || quadView ? "lg:col-span-6" : isFullscreen ? "lg:col-span-12" : "lg:col-span-9"
          }`}
        >
          {/* OHLC + Active Tool Readout */}
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line bg-subtle px-3.5 py-2 text-[11px]">
            <div className="flex flex-wrap items-center gap-2.5 font-mono tabular-nums">
              <span className="font-bold text-ink">
                {currentQuote?.shortCode ?? symbol} · {timeframe} ({historyRange})
              </span>
              {compareSymbol ? (
                <span className="rounded bg-blue-500/15 px-1.5 py-0.5 text-[10px] font-bold text-blue-400">
                  % Kıyaslama: {quoteMap.get(compareSymbol)?.shortCode ?? compareSymbol}
                </span>
              ) : hoverOhlc ? (
                <>
                  <span className="text-ink-faint">O: <strong className="text-ink">{formatPrice(hoverOhlc.open, currency)}</strong></span>
                  <span className="text-ink-faint">H: <strong className="text-up">{formatPrice(hoverOhlc.high, currency)}</strong></span>
                  <span className="text-ink-faint">L: <strong className="text-down">{formatPrice(hoverOhlc.low, currency)}</strong></span>
                  <span className="text-ink-faint">C: <strong className="text-ink">{formatPrice(hoverOhlc.close, currency)}</strong></span>
                </>
              ) : null}
            </div>
            <div className="flex items-center gap-1.5 text-ink-muted">
              <div className="flex items-center rounded border border-line bg-panel p-0.5">
                <button
                  type="button"
                  onClick={() => handleZoom(0.7)}
                  className="rounded p-1 text-ink-muted hover:bg-subtle hover:text-ink"
                  title="Yakınlaştır (+)"
                >
                  <ZoomIn className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => handleZoom(1.4)}
                  className="rounded p-1 text-ink-muted hover:bg-subtle hover:text-ink"
                  title="Uzaklaştır (-)"
                >
                  <ZoomOut className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  onClick={handleResetZoom}
                  className="rounded px-1.5 py-0.5 font-mono text-[10px] font-semibold text-ink-muted hover:bg-subtle hover:text-ink"
                  title="Grafiği Sığdır"
                >
                  <RotateCcw className="h-3 w-3" />
                </button>
              </div>
              <span className="font-mono text-[10px]">
                {candleSource === "LIVE" ? "CANLI" : "TARİHSEL HİBRİT"}
              </span>
              {activeTool !== "CURSOR" ? (
                <span className="rounded bg-accent-soft px-1.5 py-0.5 font-mono text-[10px] font-semibold text-accent">
                  {draftStart
                    ? "2. noktaya tıkla (İptal: ESC)"
                    : `${DRAWING_TOOLS.find((t) => t.id === activeTool)?.label ?? "Çizim"} · İptal: ESC`}
                </span>
              ) : null}
            </div>
          </div>

          <div className="flex flex-1 flex-col sm:flex-row">
            {/* Drawing Toolbar */}
            <div className="flex flex-row items-center gap-1 overflow-x-auto border-b border-line bg-subtle p-1.5 sm:w-12 sm:flex-col sm:overflow-visible sm:border-b-0 sm:border-r">
              {DRAWING_TOOLS.map((tool) => {
                const Icon = tool.icon;
                const active = activeTool === tool.id;
                return (
                  <button
                    key={tool.id}
                    type="button"
                    onClick={() => {
                      setActiveTool(tool.id);
                      setDraftStart(null);
                      if (tool.id !== "MEASURE") setMeasureBox(null);
                    }}
                    title={`${tool.label} — ${tool.hint}`}
                    className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-md border transition ${
                      active
                        ? "border-accent bg-accent-soft text-accent"
                        : "border-transparent text-ink-muted hover:bg-elevated hover:text-ink"
                    }`}
                  >
                    <Icon className="h-4 w-4" />
                  </button>
                );
              })}

              <div className="mx-1 h-5 w-px bg-line sm:my-1 sm:h-px sm:w-6" />

              <div className="flex flex-row gap-1 sm:grid sm:grid-cols-2">
                {COLOR_SWATCHES.map((hex) => (
                  <button
                    key={hex}
                    type="button"
                    onClick={() => setDrawColor(hex)}
                    className={`h-3.5 w-3.5 rounded-sm border transition ${
                      drawColor === hex ? "scale-110 border-ink" : "border-line"
                    }`}
                    style={{ backgroundColor: hex }}
                    title="Çizim rengi"
                  />
                ))}
              </div>

              <div className="mx-1 h-5 w-px bg-line sm:my-1 sm:h-px sm:w-6" />

              <button
                type="button"
                onClick={() => {
                  const last = drawings[drawings.length - 1];
                  if (last) void deleteDrawing(last.id);
                }}
                disabled={drawings.length === 0}
                title="Geri al"
                className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md text-ink-muted hover:bg-elevated hover:text-ink disabled:opacity-35"
              >
                <Undo2 className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={clearAllDrawings}
                disabled={drawings.length === 0 && !measureBox}
                title="Temizle"
                className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md text-ink-muted hover:bg-down-soft hover:text-down disabled:opacity-35"
              >
                <Trash2 className="h-4 w-4" />
              </button>
            </div>

            {/* Canvas + SVG Overlay */}
            <div className="relative flex flex-1 flex-col bg-panel">
              <div className={`relative w-full ${isFullscreen ? "min-h-[460px] flex-1" : "h-[460px] sm:h-[520px]"}`}>
                <div ref={mainContainerRef} className="h-full w-full" />

                {loadingCandles ? (
                  <div className="absolute inset-0 flex items-center justify-center bg-panel/80 font-mono text-xs text-ink-muted">
                    Tarihsel mum verileri yükleniyor...
                  </div>
                ) : null}

                <svg
                  width={chartSize.width}
                  height={chartSize.height}
                  onMouseMove={handleOverlayMouseMove}
                  onMouseLeave={() => setCursorPoint(null)}
                  onClick={handleOverlayClick}
                  onContextMenu={(e) => {
                    if (activeTool !== "CURSOR") {
                      e.preventDefault();
                      setDraftStart(null);
                      setCursorPoint(null);
                      setActiveTool("CURSOR");
                    }
                  }}
                  className={`absolute inset-0 z-10 ${
                    activeTool === "CURSOR"
                      ? "pointer-events-none"
                      : "pointer-events-auto cursor-crosshair"
                  }`}
                >
                  <defs>
                    <clipPath id="atlasPlotClip">
                      <rect x={0} y={0} width={getPlotBounds().plotW} height={getPlotBounds().plotH} />
                    </clipPath>
                  </defs>
                  <g clipPath="url(#atlasPlotClip)">
                    {drawings.map((d) => renderDrawingSvg(d, false))}

                    {draftStart &&
                    cursorPoint &&
                    activeTool !== "CURSOR" &&
                    activeTool !== "HORIZONTAL" &&
                    activeTool !== "TEXT" &&
                    activeTool !== "MEASURE"
                      ? renderDrawingSvg(
                          { id: "preview-draft", tool: activeTool, points: [draftStart, cursorPoint], color: drawColor },
                          true
                        )
                      : null}

                    {activeTool === "HORIZONTAL" && cursorPoint
                      ? renderDrawingSvg(
                          { id: "preview-horiz", tool: "HORIZONTAL", points: [cursorPoint], color: drawColor },
                          true
                        )
                      : null}

                    {renderMeasureOverlay()}
                  </g>
                </svg>

                {pendingTextPoint ? (
                  <form
                    onSubmit={handleConfirmText}
                    className="absolute left-1/2 top-6 z-20 flex w-72 -translate-x-1/2 items-center gap-2 rounded-lg border border-accent bg-panel p-2.5 shadow-xl"
                  >
                    <input
                      type="text"
                      autoFocus
                      value={textInput}
                      onChange={(e) => setTextInput(e.target.value)}
                      placeholder="Grafik notu yazın..."
                      className="fw-input py-1.5 text-xs"
                    />
                    <button type="submit" className="fw-btn-primary px-3 py-1.5 text-xs">Ekle</button>
                    <button type="button" onClick={() => setPendingTextPoint(null)} className="text-xs text-ink-faint">✕</button>
                  </form>
                ) : null}
              </div>

              {showRsi ? (
                <div className="border-t border-line">
                  <div className="flex items-center justify-between bg-subtle px-3 py-1 font-mono text-[10px] font-semibold text-ink-muted">
                    <span>RSI (14)</span>
                    <span className="text-ink-faint">70 / 30</span>
                  </div>
                  <div ref={rsiContainerRef} className="h-[115px] w-full" />
                </div>
              ) : null}

              {showMacd ? (
                <div className="border-t border-line">
                  <div className="flex items-center justify-between bg-subtle px-3 py-1 font-mono text-[10px] font-semibold text-ink-muted">
                    <span>MACD (12, 26, 9)</span>
                    <span className="text-ink-faint">Mavi: MACD · Turuncu: Sinyal</span>
                  </div>
                  <div ref={macdContainerRef} className="h-[115px] w-full" />
                </div>
              ) : null}
            </div>
          </div>
        </div>

        {/* Split View / Quad View Secondary Charts OR Right Rail */}
        {splitView || quadView ? (
          <>
            <div className="lg:col-span-6">
              <SecondaryChartPane
                symbol={splitSymbol}
                onChangeSymbol={setSplitSymbol}
                timeframe={timeframe}
                range={historyRange}
                currency={currency}
                theme={theme}
                quote={quoteMap.get(splitSymbol)}
              />
            </div>
            {quadView ? (
              <>
                <div className="lg:col-span-6">
                  <SecondaryChartPane
                    symbol={quadSymbol3}
                    onChangeSymbol={setQuadSymbol3}
                    timeframe={timeframe}
                    range={historyRange}
                    currency={currency}
                    theme={theme}
                    quote={quoteMap.get(quadSymbol3)}
                  />
                </div>
                <div className="lg:col-span-6">
                  <SecondaryChartPane
                    symbol={quadSymbol4}
                    onChangeSymbol={setQuadSymbol4}
                    timeframe={timeframe}
                    range={historyRange}
                    currency={currency}
                    theme={theme}
                    quote={quoteMap.get(quadSymbol4)}
                  />
                </div>
              </>
            ) : null}
          </>
        ) : !isFullscreen ? (
          <div className="space-y-3.5 lg:col-span-3">
            {/* Live Order Book & Recent Trades */}
            <OrderBookPanel symbol={symbol} currency={currency} />

            {/* Auto S/R Readout when active */}
            {showAutoSR && detectedSR.length > 0 ? (
              <div className="fw-card p-3.5">
                <p className="border-b border-line pb-2 font-mono text-[10px] font-bold uppercase tracking-wider text-up">
                  Algoritmik Destek / Direnç
                </p>
                <div className="mt-2 space-y-1.5 font-mono text-xs">
                  {detectedSR.map((lvl, idx) => (
                    <div key={idx} className="flex items-center justify-between">
                      <span className={lvl.kind === "RESISTANCE" ? "text-down" : "text-up"}>
                        {lvl.kind === "RESISTANCE" ? "Direnç" : "Destek"} ({lvl.touches}x)
                      </span>
                      <span className="font-semibold text-ink tabular-nums">
                        {formatPrice(lvl.price, currency)}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            ) : null}

            {/* Saved Drawings */}
            <div className="fw-card p-3.5">
              <div className="flex items-center justify-between border-b border-line pb-2">
                <h3 className="text-xs font-bold text-ink">Kayıtlı Çizimler ({drawings.length})</h3>
                <span className="font-mono text-[10px] text-ink-faint">{user ? "Kayıtlı" : "Misafir"}</span>
              </div>
              <div className="mt-2.5 max-h-44 space-y-1.5 overflow-y-auto pr-1">
                {drawings.length === 0 ? (
                  <p className="rounded-md border border-dashed border-line p-3 text-center text-xs text-ink-faint">
                    Henüz çizim yok.
                  </p>
                ) : (
                  drawings.map((d) => (
                    <div key={d.id} className="flex items-center justify-between gap-2 rounded-md border border-line bg-subtle px-2.5 py-2 text-xs">
                      <div className="flex min-w-0 items-center gap-2">
                        <span className="h-2.5 w-2.5 shrink-0 rounded-sm" style={{ backgroundColor: d.color }} />
                        <div className="min-w-0">
                          <p className="truncate font-semibold text-ink">
                            {d.label || DRAWING_TOOLS.find((t) => t.id === d.tool)?.label || d.tool}
                          </p>
                          <p className="font-mono text-[10px] text-ink-faint">
                            {d.points[0] ? formatPrice(d.points[0].price, currency) : ""}
                          </p>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => void deleteDrawing(d.id)}
                        className="rounded p-1 text-ink-faint hover:bg-down-soft hover:text-down"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  ))
                )}
              </div>
            </div>

            {/* Symbol Switcher */}
            <div className="fw-card p-3.5">
              <h3 className="text-xs font-bold text-ink">Sembol Geçişi</h3>
              <input
                type="text"
                value={railSearch}
                onChange={(e) => setRailSearch(e.target.value)}
                placeholder="Sembol ara..."
                className="fw-input mt-2 py-1.5 text-xs"
              />
              <div className="mt-2 max-h-[280px] space-y-0.5 overflow-y-auto pr-1">
                {filteredRailAssets.map((q) => {
                  const selected = q.symbol === symbol;
                  const price = currency === "TRY" ? q.priceTRY : q.priceUSD;
                  const isPos = q.changePct24h >= 0;
                  return (
                    <button
                      key={q.symbol}
                      type="button"
                      onClick={() => {
                        setSymbol(q.symbol);
                        router.replace(`/grafik?symbol=${encodeURIComponent(q.symbol)}`, { scroll: false });
                      }}
                      className={`flex w-full items-center justify-between rounded-md px-2 py-1.5 text-left text-xs transition ${
                        selected ? "bg-elevated ring-1 ring-accent/50" : "hover:bg-subtle"
                      }`}
                    >
                      <div className="min-w-0">
                        <p className="truncate font-mono font-bold text-ink">{q.shortCode}</p>
                        <p className="truncate text-[10px] text-ink-faint">{q.name}</p>
                      </div>
                      <div className="text-right font-mono tabular-nums">
                        <p className="text-[11px] font-semibold text-ink">{formatPrice(price, currency, true)}</p>
                        <p className={`text-[10px] ${isPos ? "text-up" : "text-down"}`}>{formatPercent(q.changePct24h)}</p>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        ) : null}
      </div>
    </div>
  );
}
