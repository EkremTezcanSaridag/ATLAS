"use client";

import React, { useEffect, useState } from "react";
import { Clock, Globe2 } from "lucide-react";

interface ExchangeDef {
  id: string;
  name: string;
  city: string;
  tz: string;
  alwaysOpen?: boolean;
  openMin: number; // minutes from midnight local
  closeMin: number;
}

const EXCHANGES: ExchangeDef[] = [
  { id: "BIST", name: "BIST", city: "İstanbul", tz: "Europe/Istanbul", openMin: 10 * 60, closeMin: 18 * 60 },
  { id: "NYSE", name: "NYSE / NASDAQ", city: "New York", tz: "America/New_York", openMin: 9 * 60 + 30, closeMin: 16 * 60 },
  { id: "LSE", name: "LSE", city: "Londra", tz: "Europe/London", openMin: 8 * 60, closeMin: 16 * 60 + 30 },
  { id: "TSE", name: "TSE", city: "Tokyo", tz: "Asia/Tokyo", openMin: 9 * 60, closeMin: 15 * 60 },
  { id: "CRYPTO", name: "Kripto", city: "Küresel", tz: "UTC", alwaysOpen: true, openMin: 0, closeMin: 1440 },
];

interface SessionStatus {
  id: string;
  name: string;
  city: string;
  localTime: string;
  isOpen: boolean;
  countdown: string;
}

function formatDurationTR(totalMinutes: number): string {
  const mins = Math.max(1, Math.round(totalMinutes));
  const days = Math.floor(mins / 1440);
  const hours = Math.floor((mins % 1440) / 60);
  const remMin = mins % 60;
  if (days > 0) return `${days}g ${hours}s`;
  if (hours > 0) return `${hours}s ${remMin}dk`;
  return `${remMin}dk`;
}

function getLocalParts(now: Date, tz: string): { weekday: number; hour: number; minute: number; localTime: string } {
  const fmt = new Intl.DateTimeFormat("en-US", {
    timeZone: tz,
    weekday: "short",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  });
  const parts = fmt.formatToParts(now);
  const wdStr = parts.find((p) => p.type === "weekday")?.value ?? "Mon";
  const hourRaw = Number(parts.find((p) => p.type === "hour")?.value ?? "0");
  const hour = hourRaw === 24 ? 0 : hourRaw;
  const minute = Number(parts.find((p) => p.type === "minute")?.value ?? "0");
  const wdMap: Record<string, number> = { Sun: 0, Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6 };
  const localTime = `${String(hour).padStart(2, "0")}:${String(minute).padStart(2, "0")}`;
  return { weekday: wdMap[wdStr] ?? 1, hour, minute, localTime };
}

function computeStatuses(now: Date): SessionStatus[] {
  return EXCHANGES.map((ex) => {
    const { weekday, hour, minute, localTime } = getLocalParts(now, ex.tz);
    if (ex.alwaysOpen) {
      return {
        id: ex.id,
        name: ex.name,
        city: ex.city,
        localTime: "7/24",
        isOpen: true,
        countdown: "Kesintisiz Açık",
      };
    }

    const nowMin = hour * 60 + minute;
    const isWeekday = weekday >= 1 && weekday <= 5;
    const isOpen = isWeekday && nowMin >= ex.openMin && nowMin < ex.closeMin;

    if (isOpen) {
      return {
        id: ex.id,
        name: ex.name,
        city: ex.city,
        localTime,
        isOpen: true,
        countdown: `Kapanışa ${formatDurationTR(ex.closeMin - nowMin)}`,
      };
    }

    // Calculate minutes until next weekday open
    let daysAhead = 0;
    if (isWeekday && nowMin < ex.openMin) {
      daysAhead = 0;
    } else if (weekday === 5) {
      daysAhead = 3; // Fri after close -> Mon
    } else if (weekday === 6) {
      daysAhead = 2; // Sat -> Mon
    } else if (weekday === 0) {
      daysAhead = 1; // Sun -> Mon
    } else {
      daysAhead = 1; // Mon-Thu after close -> tomorrow
    }

    const minsUntilOpen = daysAhead * 1440 + ex.openMin - nowMin;
    return {
      id: ex.id,
      name: ex.name,
      city: ex.city,
      localTime,
      isOpen: false,
      countdown: `Açılışa ${formatDurationTR(minsUntilOpen)}`,
    };
  });
}

export function WorldMarketSessions() {
  const [statuses, setStatuses] = useState<SessionStatus[]>([]);

  useEffect(() => {
    setStatuses(computeStatuses(new Date()));
    const id = setInterval(() => setStatuses(computeStatuses(new Date())), 30_000);
    return () => clearInterval(id);
  }, []);

  return (
    <section className="fw-card px-3.5 py-2.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 font-mono text-[10px] font-semibold uppercase tracking-wider text-ink-faint">
          <Globe2 className="h-3.5 w-3.5 text-accent" />
          <span>Dünya Borsaları Seans Durumu</span>
        </div>

        <div className="grid w-full grid-cols-2 gap-2 sm:grid-cols-3 lg:flex lg:w-auto lg:flex-1 lg:items-center lg:justify-end lg:gap-2.5">
          {statuses.map((s) => (
            <div
              key={s.id}
              className="flex items-center justify-between gap-2 rounded-md border border-line bg-subtle/70 px-2.5 py-1.5 text-[11px] lg:justify-start"
            >
              <div className="flex items-center gap-1.5">
                <span
                  className={`h-2 w-2 shrink-0 rounded-full ${
                    s.isOpen ? "bg-up shadow-[0_0_6px_rgba(22,199,132,0.8)]" : "bg-ink-faint/50"
                  }`}
                />
                <div className="leading-tight">
                  <div className="flex items-center gap-1.5">
                    <span className="font-bold text-ink">{s.name}</span>
                    <span className="font-mono text-[10px] text-ink-faint tabular-nums">
                      {s.localTime}
                    </span>
                  </div>
                  <p
                    className={`flex items-center gap-1 font-mono text-[9.5px] ${
                      s.isOpen ? "text-up" : "text-ink-muted"
                    }`}
                  >
                    <Clock className="h-2.5 w-2.5" />
                    <span>{s.countdown}</span>
                  </p>
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
