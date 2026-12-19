"use client";

import React, { useMemo } from "react";
import { useApp } from "@/components/AppProvider";
import { useExternalMarketPulse } from "@/components/GlobalPulseAndTcmb";

export function FearGreedGauge() {
  const { snapshot } = useApp();
  const { pulse } = useExternalMarketPulse();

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

  const extFg = pulse?.fearGreed;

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
            <line
              x1="0"
              y1="0"
              x2="0"
              y2="-62"
              stroke="var(--text-primary)"
              strokeWidth="2.5"
              strokeLinecap="round"
            />
            <circle cx="0" cy="0" r="5" fill="var(--accent)" />
          </g>
        </svg>

        <div className="-mt-1 text-center">
          <p className="font-mono text-2xl font-bold text-ink tabular-nums">{score}</p>
          <p className={`text-xs font-bold ${colorClass}`}>
            {label} <span className="font-mono text-[10px] font-normal text-ink-faint">(Atlas Endeksi)</span>
          </p>
        </div>
      </div>

      {extFg ? (
        <div className="mt-3 border-t border-line pt-3">
          <div className="flex items-center justify-between text-[11px]">
            <span className="font-semibold text-ink-muted">Küresel Kripto F&G</span>
            <span className="font-mono font-bold text-ink tabular-nums">
              {extFg.value}{" "}
              <span
                className={`ml-1 rounded px-1.5 py-0.5 text-[9.5px] ${
                  extFg.value >= 55
                    ? "bg-up-soft text-up"
                    : extFg.value <= 44
                      ? "bg-down-soft text-down"
                      : "bg-subtle text-ink-muted"
                }`}
              >
                {extFg.labelTR}
              </span>
            </span>
          </div>
          {extFg.history7d.length > 0 ? (
            <div className="mt-2 grid grid-cols-7 items-end gap-1">
              {extFg.history7d.map((pt, i) => (
                <div key={i} className="flex flex-col items-center gap-0.5">
                  <div className="flex h-8 w-full items-end rounded bg-subtle/70 p-0.5">
                    <div
                      className={`w-full rounded-sm ${
                        pt.value >= 55
                          ? "bg-up"
                          : pt.value <= 44
                            ? "bg-down"
                            : "bg-[#eab308]"
                      }`}
                      style={{ height: `${Math.max(15, pt.value)}%` }}
                      title={`${pt.dateLabel}: ${pt.value}`}
                    />
                  </div>
                  <span className="font-mono text-[8.5px] text-ink-faint">{pt.dateLabel}</span>
                </div>
              ))}
            </div>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
