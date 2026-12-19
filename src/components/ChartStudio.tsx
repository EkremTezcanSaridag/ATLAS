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
  "#f06820", // Signal Orange
  "#16c784", // Up Green
  "#ea3943", // Down Red
  "#3b82f6", // Cobalt
  "#a855f7", // Violet
  "#94a3b8", // Slate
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
  const [timeframe, setTimeframe] = useState<Timeframe>("1D");
  const [chartStyle, setChartStyle] = useState<ChartStyle>("CANDLE");
  const [isFullscreen, setIsFullscreen] = useState(false);

  const [showEma20, setShowEma20] = useState(true);
  const [showEma50, setShowEma50] = useState(false);
  const [showBollinger, setShowBollinger] = useState(false);
  const [showVolume, setShowVolume] = useState(true);
  const [showRsi, setShowRsi] = useState(false);

  const [candles, setCandles] = useState<CandlePoint[]>([]);
  const [candleSource, setCandleSource] = useState<"LIVE" | "SIMULATED">("SIMULATED");
  const [loadingCandles, setLoadingCandles] = useState(true);
  const [hoverOhlc, setHoverOhlc] = useState<CandlePoint | null>(null);

  const [activeTool, setActiveTool] = useState<DrawingTool>("CURSOR");
  const [drawColor, setDrawColor] = useState<string>("#f06820");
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

  const [showQuickAlert, setShowQuickAlert] = useState(false);
  const [quickAlertTarget, setQuickAlertTarget] = useState("");
  const [quickAlertCondition, setQuickAlertCondition] = useState<"ABOVE" | "BELOW">("ABOVE");
  const [quickAlertNote, setQuickAlertNote] = useState("");
  const [savingAlert, setSavingAlert] = useState(false);

  const [railSearch, setRailSearch] = useState("");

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

  // Build & sync TradingView Lightweight Charts with active theme (Dark / Light)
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
        scaleMargins: { top: 0.08, bottom: showVolume ? 0.22 : 0.08 },
      },
      timeScale: {
        borderColor: borderHex,
        timeVisible: timeframe === "15m" || timeframe === "1H" || timeframe === "4H",
        secondsVisible: false,
        rightOffset: 8,
      },
    });

    chartRef.current = chart;

    let mainSeries: ISeriesApi<"Candlestick" | "Area" | "Line">;
    if (chartStyle === "CANDLE") {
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
    } else if (chartStyle === "AREA") {
      const s = chart.addAreaSeries({
        lineColor: "#f06820",
        topColor: "rgba(240, 104, 32, 0.24)",
        bottomColor: "rgba(240, 104, 32, 0.01)",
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
        color: "#f06820",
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
              ? "rgba(22, 199, 132, 0.24)"
              : "rgba(234, 57, 67, 0.24)",
        }))
      );
    }

    if (showEma20) {
      const ema20 = calculateEMA(candles, 20);
      const s = chart.addLineSeries({
        color: "#f06820",
        lineWidth: 1,
        priceLineVisible: false,
        lastValueVisible: false,
      });
      s.setData(ema20.map((p) => ({ time: p.time as UTCTimestamp, value: p.value })));
    }

    if (showEma50) {
      const ema50 = calculateEMA(candles, 50);
      const s = chart.addLineSeries({
        color: "#3b82f6",
        lineWidth: 1,
        priceLineVisible: false,
        lastValueVisible: false,
      });
      s.setData(ema50.map((p) => ({ time: p.time as UTCTimestamp, value: p.value })));
    }

    if (showBollinger) {
      const bb = calculateBollingerBands(candles, 20, 2);
      const upperS = chart.addLineSeries({
        color: "rgba(148, 163, 184, 0.7)",
        lineWidth: 1,
        lineStyle: LineStyle.Dashed,
        priceLineVisible: false,
        lastValueVisible: false,
      });
      const lowerS = chart.addLineSeries({
        color: "rgba(148, 163, 184, 0.7)",
        lineWidth: 1,
        lineStyle: LineStyle.Dashed,
        priceLineVisible: false,
        lastValueVisible: false,
      });
      upperS.setData(bb.upper.map((p) => ({ time: p.time as UTCTimestamp, value: p.value })));
      lowerS.setData(bb.lower.map((p) => ({ time: p.time as UTCTimestamp, value: p.value })));
    }

    chart.timeScale().fitContent();

    const candleByTime = new Map(candles.map((c) => [c.time, c]));
    chart.subscribeCrosshairMove((param) => {
      if (param.time && typeof param.time === "number") {
        const hit = candleByTime.get(param.time);
        if (hit) setHoverOhlc(hit);
      }
    });

    const triggerOverlaySync = () => setViewportTick((t) => t + 1);
    chart.timeScale().subscribeVisibleLogicalRangeChange((range) => {
      triggerOverlaySync();
      if (range && rsiChartRef.current) {
        rsiChartRef.current.timeScale().setVisibleLogicalRange(range);
      }
    });

    let rsiChart: IChartApi | null = null;
    if (showRsi && rsiContainerRef.current) {
      const rsiData = calculateRSI(candles, 14);
      rsiChart = createChart(rsiContainerRef.current, {
        width,
        height: 120,
        layout: {
          background: { type: ColorType.Solid, color: bgHex },
          textColor: textHex,
          fontSize: 10,
        },
        grid: {
          vertLines: { color: gridHex },
          horzLines: { color: gridHex },
        },
        rightPriceScale: { borderColor: borderHex },
        timeScale: { borderColor: borderHex, visible: false },
      });
      rsiChartRef.current = rsiChart;

      const rsiSeries = rsiChart.addLineSeries({
        color: "#a855f7",
        lineWidth: 2,
      });
      rsiSeries.setData(
        rsiData.map((p) => ({ time: p.time as UTCTimestamp, value: p.value }))
      );
      rsiSeries.createPriceLine({
        price: 70,
        color: "rgba(234, 57, 67, 0.55)",
        lineStyle: LineStyle.Dashed,
        lineWidth: 1,
        axisLabelVisible: true,
        title: "70",
      });
      rsiSeries.createPriceLine({
        price: 30,
        color: "rgba(22, 199, 132, 0.55)",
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
    theme,
    chartStyle,
    showEma20,
    showEma50,
    showBollinger,
    showVolume,
    showRsi,
    timeframe,
    isFullscreen,
  ]);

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
            fill={tagFill}
            stroke={item.color}
            strokeWidth={0.9}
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
            rx={4}
            fill={tagFill}
            stroke={item.color}
            strokeWidth={1}
          />
          <text x={p.x + 14} y={p.y - 7} fill={tagText} fontSize={11} fontWeight={600}>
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
          <line x1={p1.x} y1={p1.y} x2={ex} y2={ey} stroke={item.color} strokeWidth={1.8} />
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
          fill={isUp ? "rgba(22,199,132,0.16)" : "rgba(234,57,67,0.16)"}
          stroke={isUp ? "#16c784" : "#ea3943"}
          strokeWidth={1.4}
          strokeDasharray="5 3"
        />
        <rect
          x={rx + rw / 2 - 82}
          y={ry - 34}
          width={164}
          height={28}
          rx={4}
          fill={tagFill}
          stroke={isUp ? "#16c784" : "#ea3943"}
        />
        <text
          x={rx + rw / 2}
          y={ry - 16}
          textAnchor="middle"
          fill={isUp ? "#16c784" : "#ea3943"}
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
          ? "fixed inset-0 z-50 flex flex-col bg-app p-3 sm:p-4"
          : "space-y-3"
      }
    >
      {/* Top Studio Control Bar */}
      <div className="fw-card flex flex-wrap items-center justify-between gap-3 p-3">
        <div className="flex flex-wrap items-center gap-3">
          <select
            value={symbol}
            onChange={(e) => {
              const next = e.target.value;
              setSymbol(next);
              router.replace(`/grafik?symbol=${encodeURIComponent(next)}`, {
                scroll: false,
              });
            }}
            className="fw-input w-56 py-1.5 font-mono text-xs font-bold"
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

          <div className="flex items-center gap-2.5">
            <div>
              <p className="font-mono text-base font-bold text-ink tabular-nums sm:text-lg">
                {formatPrice(currentPriceDisplay, currency)}
              </p>
              <div className="flex items-center gap-2 text-[11px]">
                {currentQuote ? (
                  <span
                    className={`font-mono font-semibold ${
                      currentQuote.changePct24h >= 0 ? "text-up" : "text-down"
                    }`}
                  >
                    {formatPercent(currentQuote.changePct24h)}
                  </span>
                ) : null}
                <span className="text-line-strong">|</span>
                <span className="font-mono text-[10px] text-ink-faint">
                  {candleSource === "LIVE" ? "CANLI" : "HİBRİT"}
                </span>
              </div>
            </div>
            <button
              type="button"
              onClick={() => toggleWatchlist(symbol)}
              className={`rounded-md border border-line p-1.5 transition ${
                isFav
                  ? "bg-accent-soft text-accent border-accent/40"
                  : "bg-subtle text-ink-faint hover:text-ink"
              }`}
              title={isFav ? "İzleme listesinden çıkar" : "İzleme listesine ekle"}
            >
              <Star className="h-4 w-4" fill={isFav ? "currentColor" : "none"} />
            </button>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center rounded-md border border-line bg-subtle p-0.5 font-mono text-[11px] font-semibold">
            {TIMEFRAMES.map((tf) => (
              <button
                key={tf.id}
                type="button"
                onClick={() => setTimeframe(tf.id)}
                className={`rounded px-2 py-1 transition ${
                  timeframe === tf.id
                    ? "bg-panel text-ink shadow-sm"
                    : "text-ink-faint hover:text-ink"
                }`}
              >
                {tf.label}
              </button>
            ))}
          </div>

          <div className="flex items-center rounded-md border border-line bg-subtle p-0.5">
            <button
              type="button"
              onClick={() => setChartStyle("CANDLE")}
              className={`rounded px-2 py-1 ${
                chartStyle === "CANDLE"
                  ? "bg-panel text-accent shadow-sm"
                  : "text-ink-faint hover:text-ink"
              }`}
              title="Mum Grafiği"
            >
              <CandlestickChart className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => setChartStyle("AREA")}
              className={`rounded px-2 py-1 ${
                chartStyle === "AREA"
                  ? "bg-panel text-accent shadow-sm"
                  : "text-ink-faint hover:text-ink"
              }`}
              title="Alan Grafiği"
            >
              <Layers className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => setChartStyle("LINE")}
              className={`rounded px-2 py-1 ${
                chartStyle === "LINE"
                  ? "bg-panel text-accent shadow-sm"
                  : "text-ink-faint hover:text-ink"
              }`}
              title="Çizgi Grafiği"
            >
              <LineChart className="h-4 w-4" />
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-1">
            {[
              { label: "EMA 20", active: showEma20, toggle: () => setShowEma20((v) => !v) },
              { label: "EMA 50", active: showEma50, toggle: () => setShowEma50((v) => !v) },
              { label: "BB", active: showBollinger, toggle: () => setShowBollinger((v) => !v) },
              { label: "Hacim", active: showVolume, toggle: () => setShowVolume((v) => !v) },
              { label: "RSI 14", active: showRsi, toggle: () => setShowRsi((v) => !v) },
            ].map((ind) => (
              <button
                key={ind.label}
                type="button"
                onClick={ind.toggle}
                className={`rounded-md border px-2 py-1 font-mono text-[11px] font-semibold transition ${
                  ind.active
                    ? "border-accent/50 bg-accent-soft text-accent"
                    : "border-line bg-subtle text-ink-muted hover:text-ink"
                }`}
              >
                {ind.label}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={() => {
              setQuickAlertTarget(String(Math.round(currentPriceDisplay * 1.02 * 100) / 100));
              setShowQuickAlert((v) => !v);
            }}
            className="fw-btn-primary px-3 py-1.5 text-xs"
          >
            <BellPlus className="h-3.5 w-3.5" />
            <span>Alarm Kur</span>
          </button>

          <button
            type="button"
            onClick={() => setIsFullscreen((v) => !v)}
            className="fw-btn-ghost px-2 py-1.5"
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

      {showQuickAlert ? (
        <form
          onSubmit={handleQuickAlertSubmit}
          className="fw-card flex flex-wrap items-end gap-3 border-accent/50 p-4"
        >
          <div className="min-w-[140px]">
            <label className="mb-1 block text-[11px] text-ink-muted">Koşul</label>
            <select
              value={quickAlertCondition}
              onChange={(e) => setQuickAlertCondition(e.target.value as "ABOVE" | "BELOW")}
              className="fw-input py-1.5 text-xs"
            >
              <option value="ABOVE">Fiyat üzerine çıkarsa (&ge;)</option>
              <option value="BELOW">Fiyat altına düşerse (&le;)</option>
            </select>
          </div>
          <div className="min-w-[150px]">
            <label className="mb-1 block text-[11px] text-ink-muted">
              Hedef Fiyat ({currency})
            </label>
            <input
              type="number"
              step="any"
              required
              value={quickAlertTarget}
              onChange={(e) => setQuickAlertTarget(e.target.value)}
              className="fw-input py-1.5 font-mono text-xs"
            />
          </div>
          <div className="min-w-[180px] flex-1">
            <label className="mb-1 block text-[11px] text-ink-muted">Not</label>
            <input
              type="text"
              value={quickAlertNote}
              onChange={(e) => setQuickAlertNote(e.target.value)}
              placeholder="Örn. Direnç kırılım seviyesi"
              className="fw-input py-1.5 text-xs"
            />
          </div>
          <div className="flex items-center gap-2">
            <button type="submit" disabled={savingAlert} className="fw-btn-primary py-1.5 text-xs">
              {savingAlert ? "Kaydediliyor..." : "Kaydet"}
            </button>
            <button
              type="button"
              onClick={() => setShowQuickAlert(false)}
              className="fw-btn-ghost py-1.5 text-xs"
            >
              İptal
            </button>
          </div>
        </form>
      ) : null}

      {/* Main Chart Workspace */}
      <div className={`grid grid-cols-1 gap-3.5 ${isFullscreen ? "flex-1 lg:grid-cols-12" : "lg:grid-cols-12"}`}>
        <div
          className={`fw-card flex flex-col overflow-hidden ${
            isFullscreen ? "lg:col-span-12" : "lg:col-span-9"
          }`}
        >
          {/* OHLC Readout */}
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line bg-subtle px-4 py-2 text-[11px]">
            <div className="flex flex-wrap items-center gap-3 font-mono tabular-nums">
              <span className="font-bold text-ink">
                {currentQuote?.shortCode ?? symbol} · {timeframe}
              </span>
              {hoverOhlc ? (
                <>
                  <span className="text-ink-faint">
                    O: <strong className="text-ink">{formatPrice(hoverOhlc.open, currency)}</strong>
                  </span>
                  <span className="text-ink-faint">
                    H: <strong className="text-up">{formatPrice(hoverOhlc.high, currency)}</strong>
                  </span>
                  <span className="text-ink-faint">
                    L: <strong className="text-down">{formatPrice(hoverOhlc.low, currency)}</strong>
                  </span>
                  <span className="text-ink-faint">
                    C: <strong className="text-ink">{formatPrice(hoverOhlc.close, currency)}</strong>
                  </span>
                </>
              ) : null}
            </div>
            <div className="flex items-center gap-2 text-ink-muted">
              <span>
                Araç:{" "}
                <strong className="text-accent">
                  {DRAWING_TOOLS.find((t) => t.id === activeTool)?.label}
                </strong>
              </span>
              {draftStart ? (
                <span className="rounded bg-accent-soft px-2 py-0.5 font-mono text-[10px] font-semibold text-accent">
                  2. noktaya tıkla
                </span>
              ) : null}
            </div>
          </div>

          <div className="flex flex-1 flex-col sm:flex-row">
            {/* Left Vertical Drawing Toolbar */}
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
                title="Son çizimi geri al"
                className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md text-ink-muted hover:bg-elevated hover:text-ink disabled:opacity-35"
              >
                <Undo2 className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={clearAllDrawings}
                disabled={drawings.length === 0 && !measureBox}
                title="Tüm çizimleri temizle"
                className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md text-ink-muted hover:bg-down-soft hover:text-down disabled:opacity-35"
              >
                <Trash2 className="h-4 w-4" />
              </button>
            </div>

            {/* Chart Canvas + SVG Overlay */}
            <div className="relative flex flex-1 flex-col bg-panel">
              <div
                className={`relative w-full ${
                  isFullscreen ? "min-h-[460px] flex-1" : "h-[460px] sm:h-[520px]"
                }`}
              >
                <div ref={mainContainerRef} className="h-full w-full" />

                {loadingCandles ? (
                  <div className="absolute inset-0 flex items-center justify-center bg-panel/80 font-mono text-xs text-ink-muted">
                    Mum grafiği yükleniyor...
                  </div>
                ) : null}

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
                    <button type="submit" className="fw-btn-primary px-3 py-1.5 text-xs">
                      Ekle
                    </button>
                    <button
                      type="button"
                      onClick={() => setPendingTextPoint(null)}
                      className="text-xs text-ink-faint hover:text-ink"
                    >
                      ✕
                    </button>
                  </form>
                ) : null}
              </div>

              {showRsi ? (
                <div className="border-t border-line">
                  <div className="flex items-center justify-between bg-subtle px-3 py-1 font-mono text-[10px] font-semibold text-ink-muted">
                    <span>RSI (14) Osilatörü</span>
                    <span className="text-ink-faint">Aşırı Alım: 70 · Aşırı Satım: 30</span>
                  </div>
                  <div ref={rsiContainerRef} className="h-[120px] w-full" />
                </div>
              ) : null}
            </div>
          </div>
        </div>

        {/* Right Rail: Saved Drawings + Symbol Switcher */}
        {!isFullscreen ? (
          <div className="space-y-3.5 lg:col-span-3">
            <div className="fw-card p-3.5">
              <div className="flex items-center justify-between border-b border-line pb-2">
                <h3 className="text-xs font-bold text-ink">
                  Kayıtlı Çizimler ({drawings.length})
                </h3>
                <span className="font-mono text-[10px] text-ink-faint">
                  {user ? "SQLite" : "Yerel"}
                </span>
              </div>

              <div className="mt-2.5 max-h-48 space-y-1.5 overflow-y-auto pr-1">
                {drawings.length === 0 ? (
                  <p className="rounded-md border border-dashed border-line p-3 text-center text-xs text-ink-faint">
                    Henüz çizim eklenmedi.
                  </p>
                ) : (
                  drawings.map((d) => (
                    <div
                      key={d.id}
                      className="flex items-center justify-between gap-2 rounded-md border border-line bg-subtle px-2.5 py-2 text-xs"
                    >
                      <div className="flex min-w-0 items-center gap-2">
                        <span
                          className="h-2.5 w-2.5 shrink-0 rounded-sm"
                          style={{ backgroundColor: d.color }}
                        />
                        <div className="min-w-0">
                          <p className="truncate font-semibold text-ink">
                            {d.label || DRAWING_TOOLS.find((t) => t.id === d.tool)?.label || d.tool}
                          </p>
                          <p className="font-mono text-[10px] text-ink-faint">
                            {d.points[0]
                              ? formatPrice(d.points[0].price, currency)
                              : ""}
                          </p>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => void deleteDrawing(d.id)}
                        className="rounded p-1 text-ink-faint hover:bg-down-soft hover:text-down"
                        title="Çizimi sil"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  ))
                )}
              </div>
            </div>

            <div className="fw-card p-3.5">
              <h3 className="text-xs font-bold text-ink">Sembol Geçişi</h3>
              <input
                type="text"
                value={railSearch}
                onChange={(e) => setRailSearch(e.target.value)}
                placeholder="Sembol ara..."
                className="fw-input mt-2 py-1.5 text-xs"
              />
              <div className="mt-2 max-h-[310px] space-y-0.5 overflow-y-auto pr-1">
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
                      className={`flex w-full items-center justify-between rounded-md px-2 py-1.5 text-left text-xs transition ${
                        selected
                          ? "bg-elevated ring-1 ring-accent/50"
                          : "hover:bg-subtle"
                      }`}
                    >
                      <div className="min-w-0">
                        <p className="truncate font-mono font-bold text-ink">{q.shortCode}</p>
                        <p className="truncate text-[10px] text-ink-faint">{q.name}</p>
                      </div>
                      <div className="text-right font-mono tabular-nums">
                        <p className="text-[11px] font-semibold text-ink">
                          {formatPrice(price, currency, true)}
                        </p>
                        <p className={`text-[10px] ${isPos ? "text-up" : "text-down"}`}>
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
