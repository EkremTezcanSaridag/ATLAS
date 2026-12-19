import type { CandlePoint } from "@/lib/market-data";

export interface LinePoint {
  time: number;
  value: number;
}

export interface MacdOutput {
  macd: LinePoint[];
  signal: LinePoint[];
  histogram: Array<{ time: number; value: number; color: string }>;
}

export interface DetectedLevel {
  price: number;
  kind: "SUPPORT" | "RESISTANCE";
  touches: number;
}

export function calculateEMA(candles: CandlePoint[], period: number): LinePoint[] {
  if (candles.length < period) return [];
  const k = 2 / (period + 1);
  const result: LinePoint[] = [];

  let sum = 0;
  for (let i = 0; i < period; i++) {
    sum += candles[i].close;
  }
  let prevEma = sum / period;
  result.push({ time: candles[period - 1].time, value: round4(prevEma) });

  for (let i = period; i < candles.length; i++) {
    prevEma = candles[i].close * k + prevEma * (1 - k);
    result.push({ time: candles[i].time, value: round4(prevEma) });
  }
  return result;
}

export function calculateSMA(candles: CandlePoint[], period: number): LinePoint[] {
  if (candles.length < period) return [];
  const result: LinePoint[] = [];
  let windowSum = 0;

  for (let i = 0; i < candles.length; i++) {
    windowSum += candles[i].close;
    if (i >= period) {
      windowSum -= candles[i - period].close;
    }
    if (i >= period - 1) {
      result.push({
        time: candles[i].time,
        value: round4(windowSum / period),
      });
    }
  }
  return result;
}

export function calculateBollingerBands(
  candles: CandlePoint[],
  period = 20,
  stdDevMult = 2
): { upper: LinePoint[]; middle: LinePoint[]; lower: LinePoint[] } {
  const upper: LinePoint[] = [];
  const middle: LinePoint[] = [];
  const lower: LinePoint[] = [];
  if (candles.length < period) return { upper, middle, lower };

  for (let i = period - 1; i < candles.length; i++) {
    let sum = 0;
    for (let j = i - period + 1; j <= i; j++) {
      sum += candles[j].close;
    }
    const mean = sum / period;
    let sqSum = 0;
    for (let j = i - period + 1; j <= i; j++) {
      const diff = candles[j].close - mean;
      sqSum += diff * diff;
    }
    const std = Math.sqrt(sqSum / period);
    const time = candles[i].time;
    middle.push({ time, value: round4(mean) });
    upper.push({ time, value: round4(mean + stdDevMult * std) });
    lower.push({ time, value: round4(mean - stdDevMult * std) });
  }

  return { upper, middle, lower };
}

export function calculateRSI(candles: CandlePoint[], period = 14): LinePoint[] {
  if (candles.length <= period) return [];
  const result: LinePoint[] = [];

  let gains = 0;
  let losses = 0;
  for (let i = 1; i <= period; i++) {
    const delta = candles[i].close - candles[i - 1].close;
    if (delta >= 0) gains += delta;
    else losses -= delta;
  }

  let avgGain = gains / period;
  let avgLoss = losses / period;
  const firstRsi = avgLoss === 0 ? 100 : 100 - 100 / (1 + avgGain / avgLoss);
  result.push({ time: candles[period].time, value: round2(firstRsi) });

  for (let i = period + 1; i < candles.length; i++) {
    const delta = candles[i].close - candles[i - 1].close;
    const gain = delta > 0 ? delta : 0;
    const loss = delta < 0 ? -delta : 0;
    avgGain = (avgGain * (period - 1) + gain) / period;
    avgLoss = (avgLoss * (period - 1) + loss) / period;
    const rsi = avgLoss === 0 ? 100 : 100 - 100 / (1 + avgGain / avgLoss);
    result.push({ time: candles[i].time, value: round2(rsi) });
  }

  return result;
}

export function calculateMACD(
  candles: CandlePoint[],
  fastPeriod = 12,
  slowPeriod = 26,
  signalPeriod = 9
): MacdOutput {
  if (candles.length < slowPeriod + signalPeriod) {
    return { macd: [], signal: [], histogram: [] };
  }

  const fast = calculateEMA(candles, fastPeriod);
  const slow = calculateEMA(candles, slowPeriod);
  const fastMap = new Map(fast.map((p) => [p.time, p.value]));

  const macdLine: LinePoint[] = [];
  for (const s of slow) {
    const f = fastMap.get(s.time);
    if (f !== undefined) {
      macdLine.push({ time: s.time, value: round4(f - s.value) });
    }
  }

  if (macdLine.length < signalPeriod) {
    return { macd: macdLine, signal: [], histogram: [] };
  }

  // Compute EMA of MACD line for signal
  const k = 2 / (signalPeriod + 1);
  let sum = 0;
  for (let i = 0; i < signalPeriod; i++) sum += macdLine[i].value;
  let prevSig = sum / signalPeriod;

  const signalLine: LinePoint[] = [
    { time: macdLine[signalPeriod - 1].time, value: round4(prevSig) },
  ];
  const histogram: Array<{ time: number; value: number; color: string }> = [];

  for (let i = signalPeriod; i < macdLine.length; i++) {
    prevSig = macdLine[i].value * k + prevSig * (1 - k);
    const sigVal = round4(prevSig);
    const histVal = round4(macdLine[i].value - sigVal);
    signalLine.push({ time: macdLine[i].time, value: sigVal });
    histogram.push({
      time: macdLine[i].time,
      value: histVal,
      color: histVal >= 0 ? "rgba(22, 199, 132, 0.55)" : "rgba(234, 57, 67, 0.55)",
    });
  }

  return { macd: macdLine, signal: signalLine, histogram };
}

/**
 * Pivot-swing clustering algorithm to detect key Support & Resistance levels
 * over the recent window of candles.
 */
export function detectSupportResistance(
  candles: CandlePoint[],
  maxPerSide = 2
): DetectedLevel[] {
  if (candles.length < 30) return [];
  // Analyze the most recent 240 bars for actionable levels
  const slice = candles.slice(-240);
  const lastClose = slice[slice.length - 1].close;
  const lookback = 4;

  const pivots: number[] = [];
  for (let i = lookback; i < slice.length - lookback; i++) {
    let isHigh = true;
    let isLow = true;
    for (let j = i - lookback; j <= i + lookback; j++) {
      if (j === i) continue;
      if (slice[j].high >= slice[i].high) isHigh = false;
      if (slice[j].low <= slice[i].low) isLow = false;
    }
    if (isHigh) pivots.push(slice[i].high);
    if (isLow) pivots.push(slice[i].low);
  }

  if (pivots.length === 0) return [];

  // Cluster pivots within 2.2% band
  const sorted = [...pivots].sort((a, b) => a - b);
  const clusters: Array<{ sum: number; count: number }> = [];

  for (const price of sorted) {
    const last = clusters[clusters.length - 1];
    if (last && Math.abs(price - last.sum / last.count) / Math.max(price, 0.0001) <= 0.022) {
      last.sum += price;
      last.count += 1;
    } else {
      clusters.push({ sum: price, count: 1 });
    }
  }

  const levels = clusters.map((c) => {
    const avg = round2(c.sum / c.count);
    return {
      price: avg,
      kind: (avg >= lastClose ? "RESISTANCE" : "SUPPORT") as "SUPPORT" | "RESISTANCE",
      touches: c.count,
      distPct: Math.abs(avg - lastClose) / Math.max(lastClose, 0.0001),
    };
  });

  // Prioritize levels with more touches and meaningful distance (>1.2% away)
  const supports = levels
    .filter((l) => l.kind === "SUPPORT" && l.distPct > 0.012)
    .sort((a, b) => b.touches - a.touches || a.distPct - b.distPct)
    .slice(0, maxPerSide)
    .map(({ price, kind, touches }) => ({ price, kind, touches }));

  const resistances = levels
    .filter((l) => l.kind === "RESISTANCE" && l.distPct > 0.012)
    .sort((a, b) => b.touches - a.touches || a.distPct - b.distPct)
    .slice(0, maxPerSide)
    .map(({ price, kind, touches }) => ({ price, kind, touches }));

  return [...resistances, ...supports];
}

function round2(v: number): number {
  return Math.round(v * 100) / 100;
}

function round4(v: number): number {
  return Math.round(v * 10000) / 10000;
}
