"use client";

import React, { useMemo } from "react";
import { useApp } from "@/components/AppProvider";

export function FearGreedGauge() {
  const { snapshot } = useApp();

  const { score, label, colorClass, needleDeg } = useMemo(() => {
    if (!snapshot || snapshot.quotes.length === 0) {
      return { score: 54, label: "Nötr", colorClass: "text-ink-muted", needleDeg: 7 };
    }
    let upCount = 0;
    let sumPct = 0;
    for (const q of snapshot.quotes) {
      if (q.changePct24h >= 0) upCount++;
      sumPct += q.changePct24h;
    }
    const breadth = upCount / snapshot.quotes.length; // 0..1
    const avgPct = sumPct / snapshot.quotes.length;
    const raw = Math.round(Math.max(8, Math.min(94, breadth * 65 + avgPct * 6 + 18)));

    let lbl = "Nötr";
    let cls = "text-ink-muted";
    if (raw <= 25) {
      lbl = "Aşırı Korku";
      cls = "text-down";
    } else if (raw <= 44) {
      lbl = "Korku";
      cls = "text-down";
    } else if (raw <= 56) {
      lbl = "Nötr";
      cls = "text-ink-muted";
    } else if (raw <= 75) {
      lbl = "Açgözlülük";
      cls = "text-up";
    } else {
      lbl = "Aşırı Açgözlülük";
      cls = "text-up";
    }

    const deg = -90 + (raw / 100) * 180;
    return { score: raw, label: lbl, colorClass: cls, needleDeg: deg };
  }, [snapshot]);

  return (
    <div className="fw-card p-4">
      <div className="flex items-center justify-between border-b border-line pb-2.5">
        <h3 className="text-sm font-bold text-ink">Piyasa Duygusu</h3>
        <span className="font-mono text-[10px] text-ink-faint">KORKU & AÇGÖZLÜLÜK</span>
      </div>

      <div className="mt-3 flex flex-col items-center">
        <svg viewBox="0 0 200 112" className="h-28 w-48" aria-label={`Piyasa duygusu skoru ${score}`}>
          <defs>
            <linearGradient id="fgArcGrad" x1="0%" y1="0%" x2="100%" y2="0%">
              <stop offset="0%" stopColor="#ea3943" />
              <stop offset="50%" stopColor="#eab308" />
              <stop offset="100%" stopColor="#16c784" />
            </linearGradient>
          </defs>
          <path
            d="M 20 96 A 80 80 0 0 1 180 96"
            fill="none"
            stroke="url(#fgArcGrad)"
            strokeWidth="14"
            strokeLinecap="round"
          />
          <g transform={`translate(100, 96) rotate(${needleDeg})`}>
            <line x1="0" y1="0" x2="0" y2="-62" stroke="var(--text-primary)" strokeWidth="2.5" strokeLinecap="round" />
            <circle cx="0" cy="0" r="5" fill="var(--accent)" />
          </g>
        </svg>

        <div className="-mt-1 text-center">
          <p className="font-mono text-2xl font-bold text-ink tabular-nums">{score}</p>
          <p className={`text-xs font-bold ${colorClass}`}>{label}</p>
        </div>
      </div>
    </div>
  );
}
