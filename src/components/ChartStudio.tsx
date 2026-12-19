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
  UTCTimestamp,
  createChart,
} from "lightweight-charts";
import {
  BellPlus,
  CandlestickChart,
  Layers,
  LineChart,
  Maximize2,
  Minimize2,
  Minus,
  MousePointer2,
  MoveUpRight,
  Ruler,
  SlidersHorizontal,
  Square,
  Star,
  Trash2,
  TrendingUp,
  Type,
  Undo2,
} from "lucide-react";
import { useApp } from "@/components/AppProvider";
import { ASSET_CATALOG, CATEGORY_LABELS } from "@/lib/assets";
import { formatPercent, formatPrice } from "@/lib/format";
import {
  calculateBollingerBands,
  calculateEMA,
  calculateRSI,
} from "@/lib/indicators";
import type { CandlePoint, MarketQuote, Timeframe } from "@/lib/market-data";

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
  { id: "15m", label: "15dk" },
  { id: "1H", label: "1S" },
  { id: "4H", label: "4S" },
  { id: "1D", label: "1G" },
  { id: "1W", label: "1H" },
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
  "#f1c85b", // Gold
  "#34d399", // Emerald
  "#fb7185", // Rose
  "#38bdf8", // Sky
  "#a78bfa", // Violet
  "#e2e8f0", // Slate
];

const FIB_LEVELS = [0, 0.236, 0.382, 0.5, 0.618, 0.786, 1];

export function ChartStudio() {
  const searchParams = useSearchParams();
  const router = useRouter();
  const {
    user,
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
  const [timeframe, setTimeframe] = useState<Timeframe>("1D");
  const [chartStyle, setChartStyle] = useState<ChartStyle>("CANDLE");
  const [isFullscreen, setIsFullscreen] = useState(false);

  // Indicators
  const [showEma20, setShowEma20] = useState(true);
  const [showEma50, setShowEma50] = useState(false);
  const [showBollinger, setShowBollinger] = useState(false);
  const [showVolume, setShowVolume] = useState(true);
  const [showRsi, setShowRsi] = useState(false);

  // Market candle data
  const [candles, setCandles] = useState<CandlePoint[]>([]);
  const [candleSource, setCandleSource] = useState<"LIVE" | "SIMULATED">("SIMULATED");
  const [loadingCandles, setLoadingCandles] = useState(true);
  const [hoverOhlc, setHoverOhlc] = useState<CandlePoint | null>(null);

  // Drawing state
  const [activeTool, setActiveTool] = useState<DrawingTool>("CURSOR");
  const [drawColor, setDrawColor] = useState<string>("#f1c85b");
  const [drawings, setDrawings] = useState<StoredDrawing[]>([]);
  const [draftStart, setDraftStart] = useState<DrawingPoint | null>(null);
  const [cursorPoint, setCursorPoint] = useState<DrawingPoint | null>(null);
  const [measureBox, setMeasureBox] = useState<{
    p1: DrawingPoint;
    p2: DrawingPoint;
  } | null>(null);
  const [pendingTextPoint, setPendingTextPoint] = useState<DrawingPoint | null>(null);
  const [textInput, setTextInput] = useState("");
  const [viewportTick, setViewportTick] = useState(0);

  // Quick alert modal state
  const [showQuickAlert, setShowQuickAlert] = useState(false);
  const [quickAlertTarget, setQuickAlertTarget] = useState("");
  const [quickAlertCondition, setQuickAlertCondition] = useState<"ABOVE" | "BELOW">("ABOVE");
  const [quickAlertNote, setQuickAlertNote] = useState("");
  const [savingAlert, setSavingAlert] = useState(false);

  // Symbol search in right rail
  const [railSearch, setRailSearch] = useState("");

  // Chart refs
  const mainContainerRef = useRef<HTMLDivElement | null>(null);
  const rsiContainerRef = useRef<HTMLDivElement | null>(null);
  const chartRef = useRef<IChartApi | null>(null);
  const rsiChartRef = useRef<IChartApi | null>(null);
  const mainSeriesRef = useRef<ISeriesApi<"Candlestick" | "Area" | "Line"> | null>(null);
  const candlesRef = useRef<CandlePoint[]>([]);
  const [chartSize, setChartSize] = useState({ width: 800, height: 500 });

  useEffect(() => {
    const paramSym = searchParams.get("symbol");
    if (paramSym && paramSym !== symbol) {
      setSymbol(paramSym);
    }
  }, [searchParams, symbol]);

  const currentQuote: MarketQuote | undefined = quoteMap.get(symbol);

  // Fetch OHLCV candles whenever symbol, timeframe, or currency changes
  useEffect(() => {
    let active = true;
    setLoadingCandles(true);
    setDraftStart(null);
    setMeasureBox(null);

    fetch(
      `/api/candles?symbol=${encodeURIComponent(symbol)}&tf=${encodeURIComponent(timeframe)}&currency=${currency}`,
      { cache: "no-store" }
    )
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (!active || !data) return;
        const list = Array.isArray(data.candles) ? (data.candles as CandlePoint[]) : [];
        setCandles(list);
        candlesRef.current = list;
        setCandleSource(data.source ?? "SIMULATED");
        setHoverOhlc(list[list.length - 1] ?? null);
      })
      .catch(() => {})
      .finally(() => {
        if (active) setLoadingCandles(false);
      });

    return () => {
      active = false;
    };
  }, [symbol, timeframe, currency]);

  // Load saved drawings for current symbol
  useEffect(() => {
    let active = true;
    if (!user) {
      try {
        const raw = localStorage.getItem(`finwick_drawings_${symbol}`);
        setDrawings(raw ? (JSON.parse(raw) as StoredDrawing[]) : []);
      } catch {
        setDrawings([]);
      }
      return;
    }

    fetch(`/api/drawings?symbol=${encodeURIComponent(symbol)}`, { cache: "no-store" })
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

  // Build & update TradingView Lightweight Charts instance
  useEffect(() => {
    const container = mainContainerRef.current;
    if (!container || candles.length === 0) return;

    const width = container.clientWidth || 800;
    const height = container.clientHeight || 500;
    setChartSize({ width, height });

    const chart = createChart(container, {
      width,
      height,
      layout: {
        background: { type: ColorType.Solid, color: "#070d1b" },
        textColor: "#94a3b8",
        fontFamily: "var(--font-jetbrains-mono), ui-monospace, monospace",
        fontSize: 11,
      },
      grid: {
        vertLines: { color: "rgba(30, 46, 82, 0.45)" },
        horzLines: { color: "rgba(30, 46, 82, 0.45)" },
      },
      crosshair: {
        mode: CrosshairMode.Normal,
        vertLine: {
          color: "rgba(241, 200, 91, 0.45)",
          labelBackgroundColor: "#1a2849",
        },
        horzLine: {
          color: "rgba(241, 200, 91, 0.45)",
          labelBackgroundColor: "#1a2849",
        },
      },
      rightPriceScale: {
        borderColor: "rgba(36, 55, 97, 0.7)",
        scaleMargins: { top: 0.08, bottom: showVolume ? 0.22 : 0.08 },
      },
      timeScale: {
        borderColor: "rgba(36, 55, 97, 0.7)",
        timeVisible: timeframe === "15m" || timeframe === "1H" || timeframe === "4H",
        secondsVisible: false,
        rightOffset: 8,
      },
    });

    chartRef.current = chart;

    // Main price series
    let mainSeries: ISeriesApi<"Candlestick" | "Area" | "Line">;
    if (chartStyle === "CANDLE") {
      const s = chart.addCandlestickSeries({
        upColor: "#22c55e",
        downColor: "#f43f5e",
        borderUpColor: "#22c55e",
        borderDownColor: "#f43f5e",
        wickUpColor: "#34d399",
        wickDownColor: "#fb7185",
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
    } else if (chartStyle === "AREA") {
      const s = chart.addAreaSeries({
        lineColor: "#f1c85b",
        topColor: "rgba(241, 200, 91, 0.34)",
        bottomColor: "rgba(241, 200, 91, 0.01)",
        lineWidth: 2,
      });
      s.setData(
        candles.map((c) => ({
          time: c.time as UTCTimestamp,
          value: c.close,
        }))
      );
      mainSeries = s;
    } else {
      const s = chart.addLineSeries({
        color: "#f1c85b",
        lineWidth: 2,
      });
      s.setData(
        candles.map((c) => ({
          time: c.time as UTCTimestamp,
          value: c.close,
        }))
      );
      mainSeries = s;
    }
    mainSeriesRef.current = mainSeries;

    // Volume histogram
    if (showVolume) {
      const volSeries = chart.addHistogramSeries({
        priceFormat: { type: "volume" },
        priceScaleId: "",
      });
      volSeries.priceScale().applyOptions({
        scaleMargins: { top: 0.82, bottom: 0 },
      });
      volSeries.setData(
        candles.map((c) => ({
          time: c.time as UTCTimestamp,
          value: c.volume,
          color:
            c.close >= c.open
              ? "rgba(34, 197, 94, 0.28)"
              : "rgba(244, 63, 94, 0.28)",
        }))
      );
    }

    // EMA 20
    if (showEma20) {
      const ema20 = calculateEMA(candles, 20);
      const s = chart.addLineSeries({
        color: "#38bdf8",
        lineWidth: 1,
        priceLineVisible: false,
        lastValueVisible: false,
      });
      s.setData(ema20.map((p) => ({ time: p.time as UTCTimestamp, value: p.value })));
    }

    // EMA 50
    if (showEma50) {
      const ema50 = calculateEMA(candles, 50);
      const s = chart.addLineSeries({
        color: "#c084fc",
        lineWidth: 1,
        priceLineVisible: false,
        lastValueVisible: false,
      });
      s.setData(ema50.map((p) => ({ time: p.time as UTCTimestamp, value: p.value })));
    }

    // Bollinger Bands
    if (showBollinger) {
      const bb = calculateBollingerBands(candles, 20, 2);
      const upperS = chart.addLineSeries({
        color: "rgba(241, 200, 91, 0.65)",
        lineWidth: 1,
        lineStyle: LineStyle.Dashed,
        priceLineVisible: false,
        lastValueVisible: false,
      });
      const lowerS = chart.addLineSeries({
        color: "rgba(241, 200, 91, 0.65)",
        lineWidth: 1,
        lineStyle: LineStyle.Dashed,
        priceLineVisible: false,
        lastValueVisible: false,
      });
      upperS.setData(bb.upper.map((p) => ({ time: p.time as UTCTimestamp, value: p.value })));
      lowerS.setData(bb.lower.map((p) => ({ time: p.time as UTCTimestamp, value: p.value })));
    }

    chart.timeScale().fitContent();

    // Update OHLC header readout on hover
    const candleByTime = new Map(candles.map((c) => [c.time, c]));
    chart.subscribeCrosshairMove((param) => {
      if (param.time && typeof param.time === "number") {
        const hit = candleByTime.get(param.time);
        if (hit) setHoverOhlc(hit);
      }
    });

    // Re-project SVG drawings whenever user pans or zooms
    const triggerOverlaySync = () => setViewportTick((t) => t + 1);
    chart.timeScale().subscribeVisibleLogicalRangeChange((range) => {
      triggerOverlaySync();
      if (range && rsiChartRef.current) {
        rsiChartRef.current.timeScale().setVisibleLogicalRange(range);
      }
    });

    // RSI Lower Panel
    let rsiChart: IChartApi | null = null;
    if (showRsi && rsiContainerRef.current) {
      const rsiData = calculateRSI(candles, 14);
      rsiChart = createChart(rsiContainerRef.current, {
        width,
        height: 125,
        layout: {
          background: { type: ColorType.Solid, color: "#070d1b" },
          textColor: "#94a3b8",
          fontSize: 10,
        },
        grid: {
          vertLines: { color: "rgba(30, 46, 82, 0.35)" },
          horzLines: { color: "rgba(30, 46, 82, 0.35)" },
        },
        rightPriceScale: {
          borderColor: "rgba(36, 55, 97, 0.7)",
        },
        timeScale: {
          borderColor: "rgba(36, 55, 97, 0.7)",
          visible: false,
        },
      });
      rsiChartRef.current = rsiChart;

      const rsiSeries = rsiChart.addLineSeries({
        color: "#a78bfa",
        lineWidth: 2,
      });
      rsiSeries.setData(
        rsiData.map((p) => ({ time: p.time as UTCTimestamp, value: p.value }))
      );
      rsiSeries.createPriceLine({
        price: 70,
        color: "rgba(244, 63, 94, 0.55)",
        lineStyle: LineStyle.Dashed,
        lineWidth: 1,
        axisLabelVisible: true,
        title: "70",
      });
      rsiSeries.createPriceLine({
        price: 30,
        color: "rgba(34, 197, 94, 0.55)",
        lineStyle: LineStyle.Dashed,
        lineWidth: 1,
        axisLabelVisible: true,
        title: "30",
      });
      rsiChart.timeScale().fitContent();
    }

    const ro = new ResizeObserver((entries) => {
      const rect = entries[0]?.contentRect;
      if (!rect) return;
      const w = Math.max(300, Math.floor(rect.width));
      const h = Math.max(320, Math.floor(rect.height));
      setChartSize({ width: w, height: h });
      chart.applyOptions({ width: w, height: h });
      if (rsiChart) rsiChart.applyOptions({ width: w });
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
    };
  }, [
    candles,
    chartStyle,
    showEma20,
    showEma50,
    showBollinger,
    showVolume,
    showRsi,
    timeframe,
    isFullscreen,
  ]);

  // Coordinate projection helpers (data <-> screen pixel)
  const pointToXY = useCallback(
    (pt: DrawingPoint): { x: number; y: number } | null => {
      const chart = chartRef.current;
      const series = mainSeriesRef.current;
      const list = candlesRef.current;
      if (!chart || !series || list.length < 2) return null;

      const y = series.priceToCoordinate(pt.price);
      if (y === null) return null;

      let x = chart.timeScale().timeToCoordinate(pt.time as UTCTimestamp);
      if (x === null) {
        // Interpolate logical index when timestamp is between bars or outside visible bars
        const firstT = list[0].time;
        const lastT = list[list.length - 1].time;
        const step = (lastT - firstT) / Math.max(1, list.length - 1);
        if (step > 0) {
          const estLogical = (pt.time - firstT) / step;
          x = chart.timeScale().logicalToCoordinate(estLogical as Logical);
        }
      }
      if (x === null) return null;
      return { x, y };
    },
    []
  );

  const xyToPoint = useCallback((x: number, y: number): DrawingPoint | null => {
    const chart = chartRef.current;
    const series = mainSeriesRef.current;
    const list = candlesRef.current;
    if (!chart || !series || list.length < 2) return null;

    const price = series.coordinateToPrice(y);
    if (price === null || !Number.isFinite(price)) return null;

    const rawTime = chart.timeScale().coordinateToTime(x);
    let timeSec: number;
    if (typeof rawTime === "number") {
      timeSec = rawTime;
    } else {
      const logical = chart.timeScale().coordinateToLogical(x);
      if (logical === null) return null;
      const firstT = list[0].time;
      const lastT = list[list.length - 1].time;
      const step = (lastT - firstT) / Math.max(1, list.length - 1);
      timeSec = Math.round(firstT + logical * step);
    }

    return { time: timeSec, price: Math.round(price * 10000) / 10000 };
  }, []);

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
            localStorage.setItem(`finwick_drawings_${symbol}`, JSON.stringify(next));
          } catch {}
          return next;
        });
        return;
      }

      // Optimistic append then replace with DB ID
      setDrawings((prev) => [...prev, localItem]);
      try {
        const res = await fetch("/api/drawings", {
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
          setDrawings((prev) =>
            prev.map((d) => (d.id === localItem.id ? drawing : d))
          );
        }
      } catch {
        // keep optimistic local item
      }
    },
    [symbol, timeframe, drawColor, user]
  );

  const deleteDrawing = useCallback(
    async (id: string) => {
      setDrawings((prev) => {
        const next = prev.filter((d) => d.id !== id);
        if (!user) {
          try {
            localStorage.setItem(`finwick_drawings_${symbol}`, JSON.stringify(next));
          } catch {}
        }
        return next;
      });
      if (user && !id.startsWith("local-")) {
        await fetch(`/api/drawings/${id}`, { method: "DELETE" }).catch(() => {});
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
        localStorage.removeItem(`finwick_drawings_${symbol}`);
      } catch {}
      return;
    }
    await fetch(`/api/drawings?symbol=${encodeURIComponent(symbol)}`, {
      method: "DELETE",
    }).catch(() => {});
  }, [symbol, user]);

  const handleOverlayMouseMove = (e: React.MouseEvent<SVGSVGElement>) => {
    if (activeTool === "CURSOR") return;
    const rect = e.currentTarget.getBoundingClientRect();
    const pt = xyToPoint(e.clientX - rect.left, e.clientY - rect.top);
    setCursorPoint(pt);
  };

  const handleOverlayClick = async (e: React.MouseEvent<SVGSVGElement>) => {
    if (activeTool === "CURSOR") return;
    const rect = e.currentTarget.getBoundingClientRect();
    const pt = xyToPoint(e.clientX - rect.left, e.clientY - rect.top);
    if (!pt) return;

    if (activeTool === "HORIZONTAL") {
      await persistDrawing("HORIZONTAL", [pt], `Seviye ${formatPrice(pt.price, currency)}`);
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

    // Two-point tools: TRENDLINE, RAY, RECTANGLE, FIB
    if (!draftStart) {
      setDraftStart(pt);
    } else {
      await persistDrawing(activeTool, [draftStart, pt]);
      setDraftStart(null);
    }
  };

  const handleConfirmText = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!pendingTextPoint || !textInput.trim()) return;
    await persistDrawing("TEXT", [pendingTextPoint], textInput.trim());
    setPendingTextPoint(null);
    setTextInput("");
  };

  const handleQuickAlertSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) {
      pushToast({
        title: "Giriş Gerekli",
        message: "Fiyat alarmı kurmak için lütfen giriş yapın veya Demo hesabını kullanın.",
        variant: "info",
      });
      router.push("/giris");
      return;
    }
    const num = Number(quickAlertTarget);
    if (!Number.isFinite(num) || num <= 0) return;

    setSavingAlert(true);
    try {
      const res = await fetch("/api/alerts", {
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

  // Render helper for a single drawing shape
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
    // Depend on viewportTick so React re-projects cleanly on zoom/pan
    void viewportTick;

    if (item.tool === "HORIZONTAL" && item.points[0]) {
      const p = pointToXY(item.points[0]);
      if (!p) return null;
      return (
        <g key={item.id} opacity={isPreview ? 0.7 : 1}>
          <line
            x1={0}
            y1={p.y}
            x2={chartSize.width}
            y2={p.y}
            stroke={item.color}
            strokeWidth={1.6}
            strokeDasharray="6 4"
          />
          <rect
            x={10}
            y={p.y - 20}
            width={148}
            height={18}
            rx={4}
            fill="rgba(9,16,33,0.9)"
            stroke={item.color}
            strokeWidth={0.8}
          />
          <text
            x={16}
            y={p.y - 7}
            fill={item.color}
            fontSize={10}
            fontFamily="monospace"
            fontWeight={600}
          >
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
          <rect
            x={p.x + 6}
            y={p.y - 22}
            width={boxW}
            height={22}
            rx={6}
            fill="rgba(9,16,33,0.92)"
            stroke={item.color}
            strokeWidth={1}
          />
          <text x={p.x + 14} y={p.y - 7} fill="#f8fafc" fontSize={11} fontWeight={600}>
            {txt}
          </text>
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
          <line
            x1={p1.x}
            y1={p1.y}
            x2={p2.x}
            y2={p2.y}
            stroke={item.color}
            strokeWidth={2}
            strokeLinecap="round"
          />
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
      const ex = p1.x + (dx / len) * scale;
      const ey = p1.y + (dy / len) * scale;
      return (
        <g key={item.id} opacity={isPreview ? 0.75 : 1}>
          <line
            x1={p1.x}
            y1={p1.y}
            x2={ex}
            y2={ey}
            stroke={item.color}
            strokeWidth={1.8}
          />
          <circle cx={p1.x} cy={p1.y} r={3.5} fill={item.color} />
          <circle cx={p2.x} cy={p2.y} r={3.5} fill={item.color} />
        </g>
      );
    }

    if (item.tool === "RECTANGLE") {
      const rx = Math.min(p1.x, p2.x);
      const ry = Math.min(p1.y, p2.y);
      const rw = Math.abs(p2.x - p1.x);
      const rh = Math.abs(p2.y - p1.y);
      return (
        <g key={item.id} opacity={isPreview ? 0.75 : 1}>
          <rect
            x={rx}
            y={ry}
            width={rw}
            height={rh}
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
          <line
            x1={p1.x}
            y1={p1.y}
            x2={p2.x}
            y2={p2.y}
            stroke={item.color}
            strokeWidth={1}
            strokeDasharray="4 4"
            opacity={0.7}
          />
          {FIB_LEVELS.map((lvl) => {
            const lvlPrice = priceEnd + priceDiff * lvl;
            const py = mainSeriesRef.current?.priceToCoordinate(lvlPrice);
            if (py === null || py === undefined) return null;
            return (
              <g key={lvl}>
                <line
                  x1={leftX}
                  y1={py}
                  x2={rightX}
                  y2={py}
                  stroke={item.color}
                  strokeWidth={lvl === 0.618 || lvl === 0.5 ? 1.5 : 1}
                  opacity={lvl === 0.618 || lvl === 0.5 ? 0.95 : 0.6}
                />
                <text
                  x={leftX + 4}
                  y={py - 3}
                  fill={item.color}
                  fontSize={10}
                  fontFamily="monospace"
                  fontWeight={600}
                >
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

  // Render active Measure box (either live drag or finalized)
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
        <rect
          x={rx}
          y={ry}
          width={rw}
          height={rh}
          fill={isUp ? "rgba(34,197,94,0.16)" : "rgba(244,63,94,0.16)"}
          stroke={isUp ? "#34d399" : "#fb7185"}
          strokeWidth={1.4}
          strokeDasharray="5 3"
        />
        <rect
          x={rx + rw / 2 - 82}
          y={ry - 34}
          width={164}
          height={28}
          rx={6}
          fill="rgba(9,16,33,0.95)"
          stroke={isUp ? "#34d399" : "#fb7185"}
        />
        <text
          x={rx + rw / 2}
          y={ry - 16}
          textAnchor="middle"
          fill={isUp ? "#6ee7b7" : "#fda4af"}
          fontSize={11}
          fontFamily="monospace"
          fontWeight={700}
        >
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
        item.name.toLowerCase().includes(q)
    );
  }, [snapshot, railSearch]);

  const currentPriceDisplay = currentQuote
    ? currency === "TRY"
      ? currentQuote.priceTRY
      : currentQuote.priceUSD
    : hoverOhlc?.close ?? 0;

  const isFav = watchlist.includes(symbol);

  return (
    <div
      className={
        isFullscreen
          ? "fixed inset-0 z-50 flex flex-col bg-navy-950 p-3 sm:p-4"
          : "space-y-4"
      }
    >
      {/* Top Studio Toolbar */}
      <div className="fw-card flex flex-wrap items-center justify-between gap-3 p-3.5">
        <div className="flex flex-wrap items-center gap-3">
          {/* Symbol Selector */}
          <select
            value={symbol}
            onChange={(e) => {
              const next = e.target.value;
              setSymbol(next);
              router.replace(`/grafik?symbol=${encodeURIComponent(next)}`, {
                scroll: false,
              });
            }}
            className="fw-input w-56 py-2 font-semibold text-gold-300"
            aria-label="Varlık seç"
          >
            {(["METAL", "CRYPTO", "BIST", "US_STOCK"] as const).map((cat) => (
              <optgroup key={cat} label={CATEGORY_LABELS[cat]}>
                {ASSET_CATALOG.filter((a) => a.category === cat).map((asset) => (
                  <option key={asset.symbol} value={asset.symbol}>
                    {asset.shortCode} — {asset.name}
                  </option>
                ))}
              </optgroup>
            ))}
          </select>

          {/* Current Price & Change */}
          <div className="flex items-center gap-2.5">
            <div>
              <p className="font-mono text-lg font-bold text-white tabular-nums">
                {formatPrice(currentPriceDisplay, currency)}
              </p>
              <div className="flex items-center gap-2 text-[11px]">
                {currentQuote ? (
                  <span
                    className={`font-mono font-semibold ${
                      currentQuote.changePct24h >= 0
                        ? "text-emerald-400"
                        : "text-rose-400"
                    }`}
                  >
                    {currentQuote.changePct24h >= 0 ? "▲" : "▼"}{" "}
                    {formatPercent(currentQuote.changePct24h)}
                  </span>
                ) : null}
                <span className="text-slate-500">•</span>
                <span className="text-slate-400">
                  {candleSource === "LIVE" ? "Canlı Mumlar" : "Hibrit Mumlar"}
                </span>
              </div>
            </div>
            <button
              type="button"
              onClick={() => toggleWatchlist(symbol)}
              className={`rounded-xl border border-navy-700 p-2 transition ${
                isFav
                  ? "bg-gold-400/15 text-gold-400"
                  : "bg-navy-950 text-slate-400 hover:text-gold-300"
              }`}
              title={isFav ? "Favorilerden çıkar" : "Favorilere ekle"}
            >
              <Star className="h-4 w-4" fill={isFav ? "currentColor" : "none"} />
            </button>
          </div>
        </div>

        {/* Timeframe + Style + Indicators + Actions */}
        <div className="flex flex-wrap items-center gap-2">
          {/* Timeframes */}
          <div className="flex items-center rounded-xl border border-navy-700 bg-navy-950 p-0.5 text-xs font-semibold">
            {TIMEFRAMES.map((tf) => (
              <button
                key={tf.id}
                type="button"
                onClick={() => setTimeframe(tf.id)}
                className={`rounded-lg px-2.5 py-1.5 transition ${
                  timeframe === tf.id
                    ? "bg-gold-400 text-navy-950"
                    : "text-slate-400 hover:text-white"
                }`}
              >
                {tf.label}
              </button>
            ))}
          </div>

          {/* Chart Style */}
          <div className="flex items-center rounded-xl border border-navy-700 bg-navy-950 p-0.5 text-xs">
            <button
              type="button"
              onClick={() => setChartStyle("CANDLE")}
              className={`rounded-lg px-2 py-1.5 ${
                chartStyle === "CANDLE"
                  ? "bg-navy-700 text-gold-300"
                  : "text-slate-400 hover:text-white"
              }`}
              title="Mum Grafiği"
            >
              <CandlestickChart className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => setChartStyle("AREA")}
              className={`rounded-lg px-2 py-1.5 ${
                chartStyle === "AREA"
                  ? "bg-navy-700 text-gold-300"
                  : "text-slate-400 hover:text-white"
              }`}
              title="Alan Grafiği"
            >
              <Layers className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => setChartStyle("LINE")}
              className={`rounded-lg px-2 py-1.5 ${
                chartStyle === "LINE"
                  ? "bg-navy-700 text-gold-300"
                  : "text-slate-400 hover:text-white"
              }`}
              title="Çizgi Grafiği"
            >
              <LineChart className="h-4 w-4" />
            </button>
          </div>

          {/* Indicator Toggles */}
          <div className="flex flex-wrap items-center gap-1">
            {[
              { label: "EMA 20", active: showEma20, toggle: () => setShowEma20((v) => !v), color: "text-sky-300 border-sky-400/50 bg-sky-500/15" },
              { label: "EMA 50", active: showEma50, toggle: () => setShowEma50((v) => !v), color: "text-purple-300 border-purple-400/50 bg-purple-500/15" },
              { label: "BB", active: showBollinger, toggle: () => setShowBollinger((v) => !v), color: "text-gold-300 border-gold-400/50 bg-gold-500/15" },
              { label: "Hacim", active: showVolume, toggle: () => setShowVolume((v) => !v), color: "text-emerald-300 border-emerald-400/50 bg-emerald-500/15" },
              { label: "RSI 14", active: showRsi, toggle: () => setShowRsi((v) => !v), color: "text-violet-300 border-violet-400/50 bg-violet-500/15" },
            ].map((ind) => (
              <button
                key={ind.label}
                type="button"
                onClick={ind.toggle}
                className={`rounded-lg border px-2.5 py-1.5 text-[11px] font-semibold transition ${
                  ind.active
                    ? ind.color
                    : "border-navy-700 bg-navy-950 text-slate-400 hover:text-white"
                }`}
              >
                {ind.label}
              </button>
            ))}
          </div>

          {/* Quick Alert Button */}
          <button
            type="button"
            onClick={() => {
              setQuickAlertTarget(String(Math.round(currentPriceDisplay * 1.02 * 100) / 100));
              setShowQuickAlert((v) => !v);
            }}
            className="fw-btn-gold px-3 py-1.5 text-xs"
          >
            <BellPlus className="h-3.5 w-3.5" />
            <span>Alarm Kur</span>
          </button>

          {/* Fullscreen Toggle */}
          <button
            type="button"
            onClick={() => setIsFullscreen((v) => !v)}
            className="fw-btn-ghost px-2.5 py-1.5"
            title={isFullscreen ? "Tam Ekrandan Çık" : "Tam Ekran"}
          >
            {isFullscreen ? (
              <Minimize2 className="h-4 w-4" />
            ) : (
              <Maximize2 className="h-4 w-4" />
            )}
          </button>
        </div>
      </div>

      {/* Inline Quick Alert Bar */}
      {showQuickAlert ? (
        <form
          onSubmit={handleQuickAlertSubmit}
          className="fw-card flex flex-wrap items-end gap-3 border-gold-400/45 p-4"
        >
          <div className="min-w-[140px]">
            <label className="mb-1 block text-[11px] text-slate-400">Koşul</label>
            <select
              value={quickAlertCondition}
              onChange={(e) => setQuickAlertCondition(e.target.value as "ABOVE" | "BELOW")}
              className="fw-input py-2 text-xs"
            >
              <option value="ABOVE">Fiyat üzerine çıkarsa (&ge;)</option>
              <option value="BELOW">Fiyat altına düşerse (&le;)</option>
            </select>
          </div>
          <div className="min-w-[150px]">
            <label className="mb-1 block text-[11px] text-slate-400">
              Hedef Fiyat ({currency})
            </label>
            <input
              type="number"
              step="any"
              required
              value={quickAlertTarget}
              onChange={(e) => setQuickAlertTarget(e.target.value)}
              className="fw-input py-2 font-mono text-xs"
            />
          </div>
          <div className="min-w-[180px] flex-1">
            <label className="mb-1 block text-[11px] text-slate-400">Not (İsteğe bağlı)</label>
            <input
              type="text"
              value={quickAlertNote}
              onChange={(e) => setQuickAlertNote(e.target.value)}
              placeholder="Örn. Trend kırılım seviyesi"
              className="fw-input py-2 text-xs"
            />
          </div>
          <div className="flex items-center gap-2">
            <button type="submit" disabled={savingAlert} className="fw-btn-gold py-2 text-xs">
              {savingAlert ? "Kaydediliyor..." : "Alarmı Kaydet"}
            </button>
            <button
              type="button"
              onClick={() => setShowQuickAlert(false)}
              className="fw-btn-ghost py-2 text-xs"
            >
              İptal
            </button>
          </div>
        </form>
      ) : null}

      {/* Main Chart Workspace: Left Drawing Rail + Center Chart + Right Watchlist/Drawings */}
      <div className={`grid grid-cols-1 gap-4 ${isFullscreen ? "flex-1 lg:grid-cols-12" : "lg:grid-cols-12"}`}>
        {/* Center + Left Drawing Toolbar */}
        <div
          className={`fw-card flex flex-col overflow-hidden ${
            isFullscreen ? "lg:col-span-12" : "lg:col-span-9"
          }`}
        >
          {/* OHLC Readout & Active Drawing Status Strip */}
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-navy-800 bg-navy-950/70 px-4 py-2 text-[11px]">
            <div className="flex flex-wrap items-center gap-3 font-mono tabular-nums">
              <span className="font-bold text-gold-300">
                {currentQuote?.shortCode ?? symbol} • {timeframe}
              </span>
              {hoverOhlc ? (
                <>
                  <span className="text-slate-400">
                    A: <strong className="text-slate-100">{formatPrice(hoverOhlc.open, currency)}</strong>
                  </span>
                  <span className="text-slate-400">
                    Y: <strong className="text-emerald-400">{formatPrice(hoverOhlc.high, currency)}</strong>
                  </span>
                  <span className="text-slate-400">
                    D: <strong className="text-rose-400">{formatPrice(hoverOhlc.low, currency)}</strong>
                  </span>
                  <span className="text-slate-400">
                    K: <strong className="text-gold-300">{formatPrice(hoverOhlc.close, currency)}</strong>
                  </span>
                </>
              ) : null}
            </div>
            <div className="flex items-center gap-2 text-slate-400">
              <span>
                Aktif Araç:{" "}
                <strong className="text-gold-300">
                  {DRAWING_TOOLS.find((t) => t.id === activeTool)?.label}
                </strong>
              </span>
              {draftStart ? (
                <span className="rounded-md bg-gold-400/20 px-2 py-0.5 text-[10px] font-semibold text-gold-300">
                  2. noktaya tıklayın (İptal: İmleç)
                </span>
              ) : null}
            </div>
          </div>

          <div className="flex flex-1 flex-col sm:flex-row">
            {/* Left Vertical Drawing Toolbar (Goldwick / TradingView style) */}
            <div className="flex flex-row items-center gap-1.5 overflow-x-auto border-b border-navy-800 bg-navy-950/90 p-2 sm:w-14 sm:flex-col sm:overflow-visible sm:border-b-0 sm:border-r">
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
                    className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border transition ${
                      active
                        ? "border-gold-400 bg-gold-400/20 text-gold-300 shadow-gold"
                        : "border-transparent text-slate-400 hover:border-navy-700 hover:bg-navy-850 hover:text-white"
                    }`}
                  >
                    <Icon className="h-4 w-4" />
                  </button>
                );
              })}

              <div className="mx-1 h-5 w-px bg-navy-800 sm:my-1 sm:h-px sm:w-7" />

              {/* Color Swatches */}
              <div className="flex flex-row gap-1 sm:grid sm:grid-cols-2">
                {COLOR_SWATCHES.map((hex) => (
                  <button
                    key={hex}
                    type="button"
                    onClick={() => setDrawColor(hex)}
                    className={`h-4 w-4 rounded-full border transition ${
                      drawColor === hex ? "scale-110 border-white" : "border-navy-700"
                    }`}
                    style={{ backgroundColor: hex }}
                    title="Çizim rengi"
                  />
                ))}
              </div>

              <div className="mx-1 h-5 w-px bg-navy-800 sm:my-1 sm:h-px sm:w-7" />

              {/* Undo & Clear */}
              <button
                type="button"
                onClick={() => {
                  const last = drawings[drawings.length - 1];
                  if (last) void deleteDrawing(last.id);
                }}
                disabled={drawings.length === 0}
                title="Son çizimi geri al"
                className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-slate-400 transition hover:bg-navy-850 hover:text-white disabled:opacity-35"
              >
                <Undo2 className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={clearAllDrawings}
                disabled={drawings.length === 0 && !measureBox}
                title="Tüm çizimleri temizle"
                className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-slate-400 transition hover:bg-rose-500/15 hover:text-rose-400 disabled:opacity-35"
              >
                <Trash2 className="h-4 w-4" />
              </button>
            </div>

            {/* Chart Canvas + Interactive SVG Drawing Surface */}
            <div className="relative flex flex-1 flex-col bg-[#070d1b]">
              <div
                className={`relative w-full ${
                  isFullscreen ? "min-h-[460px] flex-1" : "h-[460px] sm:h-[520px]"
                }`}
              >
                <div ref={mainContainerRef} className="h-full w-full" />

                {loadingCandles ? (
                  <div className="absolute inset-0 flex items-center justify-center bg-navy-950/75 text-xs text-slate-300 backdrop-blur-sm">
                    Mum grafiği yükleniyor...
                  </div>
                ) : null}

                {/* Synchronized Interactive Drawing SVG Layer */}
                <svg
                  width={chartSize.width}
                  height={chartSize.height}
                  onMouseMove={handleOverlayMouseMove}
                  onClick={handleOverlayClick}
                  className={`absolute inset-0 z-10 ${
                    activeTool === "CURSOR"
                      ? "pointer-events-none"
                      : "pointer-events-auto cursor-crosshair"
                  }`}
                >
                  {drawings.map((d) => renderDrawingSvg(d, false))}

                  {/* Live Rubber-Band Preview */}
                  {draftStart &&
                  cursorPoint &&
                  activeTool !== "CURSOR" &&
                  activeTool !== "HORIZONTAL" &&
                  activeTool !== "TEXT" &&
                  activeTool !== "MEASURE"
                    ? renderDrawingSvg(
                        {
                          id: "preview-draft",
                          tool: activeTool,
                          points: [draftStart, cursorPoint],
                          color: drawColor,
                        },
                        true
                      )
                    : null}

                  {/* Live Horizontal Preview */}
                  {activeTool === "HORIZONTAL" && cursorPoint
                    ? renderDrawingSvg(
                        {
                          id: "preview-horiz",
                          tool: "HORIZONTAL",
                          points: [cursorPoint],
                          color: drawColor,
                        },
                        true
                      )
                    : null}

                  {renderMeasureOverlay()}
                </svg>

                {/* Inline Text Annotation Popover */}
                {pendingTextPoint ? (
                  <form
                    onSubmit={handleConfirmText}
                    className="absolute left-1/2 top-6 z-20 flex w-72 -translate-x-1/2 items-center gap-2 rounded-xl border border-gold-400/60 bg-navy-900/95 p-2.5 shadow-gold backdrop-blur-md"
                  >
                    <input
                      type="text"
                      autoFocus
                      value={textInput}
                      onChange={(e) => setTextInput(e.target.value)}
                      placeholder="Grafik notu yazın..."
                      className="fw-input py-1.5 text-xs"
                    />
                    <button type="submit" className="fw-btn-gold px-3 py-1.5 text-xs">
                      Ekle
                    </button>
                    <button
                      type="button"
                      onClick={() => setPendingTextPoint(null)}
                      className="text-xs text-slate-400 hover:text-white"
                    >
                      ✕
                    </button>
                  </form>
                ) : null}
              </div>

              {/* Optional Synchronized RSI (14) Sub-Panel */}
              {showRsi ? (
                <div className="border-t border-navy-800">
                  <div className="flex items-center justify-between bg-navy-950/70 px-3 py-1 text-[10px] font-semibold text-violet-300">
                    <span>RSI (14) Osilatörü</span>
                    <span className="text-slate-500">Aşırı Alım: 70 • Aşırı Satım: 30</span>
                  </div>
                  <div ref={rsiContainerRef} className="h-[125px] w-full" />
                </div>
              ) : null}
            </div>
          </div>
        </div>

        {/* Right Compact Rail: Saved Drawings + Fast Symbol Switcher */}
        {!isFullscreen ? (
          <div className="space-y-4 lg:col-span-3">
            {/* Saved Drawings Card */}
            <div className="fw-card p-4">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-bold text-white">
                  Kayıtlı Çizimler ({drawings.length})
                </h3>
                <span className="text-[10px] text-slate-400">
                  {user ? "SQLite Senkron" : "Yerel"}
                </span>
              </div>
              <p className="mt-1 text-[11px] text-slate-400">
                Soldaki araç çubuğundan trend, destek/direnç, bölge veya Fibonacci çizip
                kaydedebilirsiniz.
              </p>

              <div className="mt-3 max-h-48 space-y-1.5 overflow-y-auto pr-1">
                {drawings.length === 0 ? (
                  <p className="rounded-xl border border-dashed border-navy-700 p-3 text-center text-xs text-slate-500">
                    Bu grafikte henüz çizim yok.
                  </p>
                ) : (
                  drawings.map((d) => (
                    <div
                      key={d.id}
                      className="flex items-center justify-between gap-2 rounded-xl border border-navy-800 bg-navy-950/80 px-3 py-2 text-xs"
                    >
                      <div className="flex min-w-0 items-center gap-2">
                        <span
                          className="h-2.5 w-2.5 shrink-0 rounded-full"
                          style={{ backgroundColor: d.color }}
                        />
                        <div className="min-w-0">
                          <p className="truncate font-semibold text-slate-200">
                            {d.label || DRAWING_TOOLS.find((t) => t.id === d.tool)?.label || d.tool}
                          </p>
                          <p className="font-mono text-[10px] text-slate-500">
                            {d.points[0]
                              ? formatPrice(d.points[0].price, currency)
                              : ""}
                          </p>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => void deleteDrawing(d.id)}
                        className="rounded-md p-1 text-slate-500 hover:bg-rose-500/15 hover:text-rose-400"
                        title="Çizimi sil"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  ))
                )}
              </div>
            </div>

            {/* Fast Symbol Switcher Rail */}
            <div className="fw-card p-4">
              <h3 className="text-sm font-bold text-white">Hızlı Sembol Geçişi</h3>
              <input
                type="text"
                value={railSearch}
                onChange={(e) => setRailSearch(e.target.value)}
                placeholder="Sembol ara..."
                className="fw-input mt-2.5 py-1.5 text-xs"
              />
              <div className="mt-2.5 max-h-[300px] space-y-1 overflow-y-auto pr-1">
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
                        router.replace(`/grafik?symbol=${encodeURIComponent(q.symbol)}`, {
                          scroll: false,
                        });
                      }}
                      className={`flex w-full items-center justify-between rounded-xl px-2.5 py-2 text-left text-xs transition ${
                        selected
                          ? "border border-gold-400/50 bg-gold-400/10"
                          : "border border-transparent hover:bg-navy-850"
                      }`}
                    >
                      <div className="min-w-0">
                        <p className="truncate font-semibold text-white">{q.shortCode}</p>
                        <p className="truncate text-[10px] text-slate-400">{q.name}</p>
                      </div>
                      <div className="text-right font-mono tabular-nums">
                        <p className="text-[11px] font-semibold text-slate-100">
                          {formatPrice(price, currency, true)}
                        </p>
                        <p
                          className={`text-[10px] ${
                            isPos ? "text-emerald-400" : "text-rose-400"
                          }`}
                        >
                          {formatPercent(q.changePct24h)}
                        </p>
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
