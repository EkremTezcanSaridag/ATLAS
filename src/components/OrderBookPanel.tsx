"use client";

import React, { useEffect, useState } from "react";
import { Activity, BookOpen } from "lucide-react";
import type { OrderBookResponse } from "@/app/api/orderbook/route";
import { useApp } from "@/components/AppProvider";
import { getAssetBySymbol } from "@/lib/assets";
import { fetchBrowserBinanceOrderBook } from "@/lib/binance-client";
import { formatNumber, formatPrice } from "@/lib/format";

interface OrderBookPanelProps {
  symbol: string;
  currency: "TRY" | "USD";
}

function formatQtyCompact(qty: number): string {
  if (qty >= 10_000) return `${(qty / 1000).toFixed(1)}K`;
  if (qty >= 100) return formatNumber(qty, 1);
  if (qty >= 1) return formatNumber(qty, 2);
  return formatNumber(qty, 4);
}

export function OrderBookPanel({ symbol, currency }: OrderBookPanelProps) {
  const { snapshot } = useApp();
  const usdTry = snapshot?.fx.usdTry ?? 51.35;
  const [tab, setTab] = useState<"BOOK" | "TRADES">("BOOK");
  const [data, setData] = useState<OrderBookResponse | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    setLoading(true);

    const load = async () => {
      try {
        const asset = getAssetBySymbol(symbol);
        if (asset?.binanceSymbol) {
          const liveBook = await fetchBrowserBinanceOrderBook(
            asset.binanceSymbol,
            asset.symbol,
            asset.shortCode,
            currency,
            usdTry
          );
          if (liveBook && active) {
            setData(liveBook);
            setLoading(false);
            return;
          }
        }
        const res = await fetch(
          `/api/orderbook?symbol=${encodeURIComponent(symbol)}&currency=${currency}`,
          { cache: "no-store" }
        );
        if (!res.ok) return;
        const json = (await res.json()) as OrderBookResponse;
        if (active) {
          setData(json);
          setLoading(false);
        }
      } catch {
        if (active) setLoading(false);
      }
    };

    void load();
    const timer = setInterval(() => void load(), 4500);
    return () => {
      active = false;
      clearInterval(timer);
    };
  }, [symbol, currency, usdTry]);

  const buyPct = data?.buyPressurePct ?? 50;
  const sellPct = 100 - buyPct;

  return (
    <div className="fw-card overflow-hidden p-3">
      <div className="flex items-center justify-between gap-2 border-b border-line pb-2">
        <div className="flex items-center rounded-md border border-line bg-subtle p-0.5 text-[10px] font-semibold">
          <button
            type="button"
            onClick={() => setTab("BOOK")}
            className={`inline-flex items-center gap-1 rounded px-2 py-0.5 transition ${
              tab === "BOOK" ? "bg-panel text-ink shadow-sm" : "text-ink-faint hover:text-ink"
            }`}
          >
            <BookOpen className="h-3 w-3" />
            <span>Emir Defteri</span>
          </button>
          <button
            type="button"
            onClick={() => setTab("TRADES")}
            className={`inline-flex items-center gap-1 rounded px-2 py-0.5 transition ${
              tab === "TRADES" ? "bg-panel text-ink shadow-sm" : "text-ink-faint hover:text-ink"
            }`}
          >
            <Activity className="h-3 w-3" />
            <span>İşlemler</span>
          </button>
        </div>

        <span
          className={`rounded px-1.5 py-0.5 font-mono text-[9px] font-semibold ${
            data?.source === "BINANCE_LIVE"
              ? "bg-up-soft text-up"
              : "bg-subtle text-ink-faint"
          }`}
        >
          {data?.source === "BINANCE_LIVE" ? "CANLI" : "DERİNLİK"}
        </span>
      </div>

      {/* Buyer / Seller Pressure Meter */}
      <div className="mt-2.5">
        <div className="mb-1 flex items-center justify-between font-mono text-[10px] tabular-nums">
          <span className="font-semibold text-up">Alıcı %{buyPct}</span>
          <span className="text-ink-faint">Emir Baskısı</span>
          <span className="font-semibold text-down">Satıcı %{sellPct}</span>
        </div>
        <div className="flex h-1.5 w-full overflow-hidden rounded-full bg-subtle">
          <div className="bg-up transition-all duration-300" style={{ width: `${buyPct}%` }} />
          <div className="bg-down transition-all duration-300" style={{ width: `${sellPct}%` }} />
        </div>
      </div>

      {loading && !data ? (
        <div className="mt-3 space-y-1.5">
          {Array.from({ length: 8 }).map((_, i) => (
            <div key={i} className="h-4 animate-pulse rounded bg-subtle" />
          ))}
        </div>
      ) : !data ? (
        <p className="py-6 text-center text-xs text-ink-faint">Derinlik verisi bekleniyor...</p>
      ) : tab === "BOOK" ? (
        <div className="mt-2.5 font-mono text-[10.5px] tabular-nums">
          <div className="mb-1 flex items-center justify-between text-[9.5px] uppercase text-ink-faint">
            <span>Fiyat ({currency})</span>
            <span>Miktar</span>
          </div>

          {/* Asks (Sell Orders - Red) */}
          <div className="space-y-0.5">
            {data.asks.slice(-6).map((lvl, idx) => (
              <div
                key={`ask-${idx}`}
                className="relative flex items-center justify-between overflow-hidden rounded px-1.5 py-0.5"
              >
                <div
                  className="pointer-events-none absolute inset-y-0 right-0 bg-down/15 transition-all duration-300"
                  style={{ width: `${Math.min(100, lvl.depthPct)}%` }}
                />
                <span className="relative z-10 font-semibold text-down">
                  {formatPrice(lvl.price, currency, true)}
                </span>
                <span className="relative z-10 text-ink-muted">{formatQtyCompact(lvl.qty)}</span>
              </div>
            ))}
          </div>

          {/* Mid Spread Divider */}
          <div className="my-1.5 flex items-center justify-between rounded border border-line bg-subtle px-2 py-1">
            <span className="font-bold text-ink">
              {formatPrice(data.midPrice, currency)}
            </span>
            <span className="text-[9.5px] text-ink-faint">
              Makas %{data.spreadPct.toFixed(2)}
            </span>
          </div>

          {/* Bids (Buy Orders - Green) */}
          <div className="space-y-0.5">
            {data.bids.slice(0, 6).map((lvl, idx) => (
              <div
                key={`bid-${idx}`}
                className="relative flex items-center justify-between overflow-hidden rounded px-1.5 py-0.5"
              >
                <div
                  className="pointer-events-none absolute inset-y-0 right-0 bg-up/15 transition-all duration-300"
                  style={{ width: `${Math.min(100, lvl.depthPct)}%` }}
                />
                <span className="relative z-10 font-semibold text-up">
                  {formatPrice(lvl.price, currency, true)}
                </span>
                <span className="relative z-10 text-ink-muted">{formatQtyCompact(lvl.qty)}</span>
              </div>
            ))}
          </div>
        </div>
      ) : (
        <div className="mt-2.5 font-mono text-[10.5px] tabular-nums">
          <div className="mb-1 grid grid-cols-3 text-[9.5px] uppercase text-ink-faint">
            <span>Fiyat</span>
            <span className="text-right">Miktar</span>
            <span className="text-right">Saat</span>
          </div>
          <div className="max-h-[248px] space-y-0.5 overflow-y-auto pr-0.5">
            {data.trades.map((tr) => (
              <div
                key={tr.id}
                className="grid grid-cols-3 rounded px-1 py-0.5 hover:bg-subtle/70"
              >
                <span className={`font-semibold ${tr.side === "BUY" ? "text-up" : "text-down"}`}>
                  {formatPrice(tr.price, currency, true)}
                </span>
                <span className="text-right text-ink-muted">{formatQtyCompact(tr.qty)}</span>
                <span className="text-right text-ink-faint">{tr.timeLabel}</span>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
