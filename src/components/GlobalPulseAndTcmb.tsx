"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { Coins, Landmark, RefreshCw } from "lucide-react";
import { useApp } from "@/components/AppProvider";
import type { ExternalMarketPulse } from "@/lib/external-feeds";
import { formatCompactMoney, formatNumber, formatPercent } from "@/lib/format";

let clientPulseCache: { data: ExternalMarketPulse; expiresAt: number } | null = null;

export function useExternalMarketPulse() {
  const [pulse, setPulse] = useState<ExternalMarketPulse | null>(
    () => (clientPulseCache && clientPulseCache.expiresAt > Date.now() ? clientPulseCache.data : null)
  );
  const [loading, setLoading] = useState(!pulse);

  const reload = async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/external", { cache: "no-store" });
      if (res.ok) {
        const json = (await res.json()) as ExternalMarketPulse;
        clientPulseCache = { data: json, expiresAt: Date.now() + 180_000 };
        setPulse(json);
      }
    } catch {
      // Keep previous value
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (!pulse) {
      void reload();
    }
  }, [pulse]);

  return { pulse, loading, reload };
}

export function CryptoGlobalPulseCard() {
  const { currency, snapshot } = useApp();
  const { pulse, loading } = useExternalMarketPulse();
  const usdTry = snapshot?.fx.usdTry ?? 51.35;

  const cg = pulse?.cryptoGlobal;
  const mcap = cg ? (currency === "TRY" ? cg.totalMarketCapUSD * usdTry : cg.totalMarketCapUSD) : 0;
  const vol = cg ? (currency === "TRY" ? cg.totalVolume24hUSD * usdTry : cg.totalVolume24hUSD) : 0;
  const altDom = cg ? Math.max(0, 100 - cg.btcDominance - cg.ethDominance) : 30;

  return (
    <div className="fw-card p-4">
      <div className="flex items-center justify-between border-b border-line pb-2.5">
        <div className="flex items-center gap-1.5">
          <Coins className="h-4 w-4 text-accent" />
          <h3 className="text-sm font-bold text-ink">Kripto Küresel Nabız</h3>
        </div>
        <span
          className={`rounded px-1.5 py-0.5 font-mono text-[9px] font-semibold ${
            cg?.isLive ? "bg-up-soft text-up" : "bg-subtle text-ink-faint"
          }`}
        >
          {cg?.isLive ? "COINGECKO CANLI" : "KÜRESEL"}
        </span>
      </div>

      {loading && !cg ? (
        <div className="mt-3 space-y-2">
          <div className="h-8 animate-pulse rounded bg-subtle" />
          <div className="h-4 animate-pulse rounded bg-subtle" />
        </div>
      ) : cg ? (
        <div className="mt-3 space-y-3">
          <div className="grid grid-cols-2 gap-2.5">
            <div className="rounded-md border border-line bg-subtle/60 p-2.5">
              <p className="font-mono text-[9.5px] uppercase text-ink-faint">Toplam Piyasa Değeri</p>
              <p className="mt-0.5 font-mono text-sm font-bold text-ink tabular-nums">
                {formatCompactMoney(mcap, currency)}
              </p>
              <p
                className={`font-mono text-[10px] font-semibold tabular-nums ${
                  cg.marketCapChange24hPct >= 0 ? "text-up" : "text-down"
                }`}
              >
                {formatPercent(cg.marketCapChange24hPct)} (24s)
              </p>
            </div>

            <div className="rounded-md border border-line bg-subtle/60 p-2.5">
              <p className="font-mono text-[9.5px] uppercase text-ink-faint">24s Küresel Hacim</p>
              <p className="mt-0.5 font-mono text-sm font-bold text-ink tabular-nums">
                {formatCompactMoney(vol, currency)}
              </p>
              <p className="font-mono text-[10px] text-ink-faint tabular-nums">
                {cg.activeCryptos.toLocaleString("tr-TR")} aktif coin
              </p>
            </div>
          </div>

          <div>
            <div className="mb-1 flex items-center justify-between font-mono text-[10px]">
              <span className="font-semibold text-ink">
                BTC Dom. <span className="text-accent">%{cg.btcDominance.toFixed(1)}</span>
              </span>
              <span className="text-ink-muted">
                ETH <span className="font-semibold text-[#6366f1]">%{cg.ethDominance.toFixed(1)}</span>
              </span>
              <span className="text-ink-faint">Diğer %{altDom.toFixed(1)}</span>
            </div>
            <div className="flex h-2 w-full overflow-hidden rounded-full bg-subtle">
              <div className="bg-accent" style={{ width: `${cg.btcDominance}%` }} />
              <div className="bg-[#6366f1]" style={{ width: `${cg.ethDominance}%` }} />
              <div className="bg-[#16c784]" style={{ width: `${altDom}%` }} />
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}

export function TcmbOfficialRatesCard({ compact = false }: { compact?: boolean }) {
  const { pulse, loading, reload } = useExternalMarketPulse();
  const tcmb = pulse?.tcmb;
  const rows = compact ? (tcmb?.rates.slice(0, 5) ?? []) : (tcmb?.rates ?? []);

  return (
    <div className="fw-card p-4">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line pb-2.5">
        <div className="flex items-center gap-2">
          <Landmark className="h-4 w-4 text-accent" />
          <div>
            <h3 className="text-sm font-bold text-ink">TCMB Resmi Döviz Kurları</h3>
            <p className="font-mono text-[10px] text-ink-faint">
              Türkiye Cumhuriyet Merkez Bankası · Bülten: {tcmb?.bulletinDate ?? "—"}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1.5">
          <span
            className={`rounded px-1.5 py-0.5 font-mono text-[9px] font-semibold ${
              tcmb?.isLive ? "bg-up-soft text-up" : "bg-subtle text-ink-faint"
            }`}
          >
            {tcmb?.isLive ? "TCMB XML CANLI" : "REFERANS"}
          </span>
          {compact ? (
            <Link
              href="/makro"
              className="text-[11px] font-semibold text-accent hover:text-accent-hover"
            >
              Tümü →
            </Link>
          ) : (
            <button
              type="button"
              onClick={() => void reload()}
              className="rounded border border-line bg-subtle p-1 text-ink-muted hover:text-ink"
              title="TCMB Kurlarını Yenile"
            >
              <RefreshCw className={`h-3 w-3 ${loading ? "animate-spin text-accent" : ""}`} />
            </button>
          )}
        </div>
      </div>

      {loading && rows.length === 0 ? (
        <div className="mt-3 space-y-2">
          <div className="h-6 animate-pulse rounded bg-subtle" />
          <div className="h-6 animate-pulse rounded bg-subtle" />
          <div className="h-6 animate-pulse rounded bg-subtle" />
        </div>
      ) : (
        <div className="mt-2.5 overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-line font-mono text-[10px] uppercase text-ink-faint">
                <th className="py-1.5 pr-2">Döviz</th>
                <th className="px-2 py-1.5 text-right">Döviz Alış</th>
                <th className="px-2 py-1.5 text-right">Döviz Satış</th>
                {!compact ? (
                  <>
                    <th className="hidden px-2 py-1.5 text-right sm:table-cell">Efektif Alış</th>
                    <th className="hidden pl-2 py-1.5 text-right sm:table-cell">Efektif Satış</th>
                  </>
                ) : null}
              </tr>
            </thead>
            <tbody className="divide-y divide-line font-mono tabular-nums">
              {rows.map((r) => (
                <tr key={r.code} className="hover:bg-subtle/60">
                  <td className="py-2 pr-2 font-sans">
                    <span className="font-mono font-bold text-ink">{r.code}</span>
                    {r.unit > 1 ? (
                      <span className="ml-1 font-mono text-[10px] text-ink-faint">({r.unit})</span>
                    ) : null}
                    <span className="ml-1.5 text-[11px] text-ink-muted">{r.nameTR}</span>
                  </td>
                  <td className="px-2 py-2 text-right text-ink-muted">
                    {formatNumber(r.forexBuying, 4)} ₺
                  </td>
                  <td className="px-2 py-2 text-right font-semibold text-ink">
                    {formatNumber(r.forexSelling, 4)} ₺
                  </td>
                  {!compact ? (
                    <>
                      <td className="hidden px-2 py-2 text-right text-ink-muted sm:table-cell">
                        {r.banknoteBuying ? `${formatNumber(r.banknoteBuying, 4)} ₺` : "—"}
                      </td>
                      <td className="hidden pl-2 py-2 text-right text-ink-muted sm:table-cell">
                        {r.banknoteSelling ? `${formatNumber(r.banknoteSelling, 4)} ₺` : "—"}
                      </td>
                    </>
                  ) : null}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
