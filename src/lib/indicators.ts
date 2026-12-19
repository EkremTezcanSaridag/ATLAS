import type { CandlePoint } from "@/lib/market-data";

export interface LinePoint {
  time: number;
  value: number;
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

function round2(v: number): number {
  return Math.round(v * 100) / 100;
}

function round4(v: number): number {
  return Math.round(v * 10000) / 10000;
}
