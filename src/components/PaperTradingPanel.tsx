"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  ArrowDownRight,
  ArrowUpRight,
  CandlestickChart,
  RotateCcw,
  Sparkles,
  TrendingUp,
  Wallet,
} from "lucide-react";
import { useApp } from "@/components/AppProvider";
import { ASSET_CATALOG, CATEGORY_LABELS } from "@/lib/assets";
import { formatPercent, formatPrice, formatQuantity } from "@/lib/format";

interface PaperPosition {
  symbol: string;
  quantity: number;
  avgPriceTRY: number;
}

interface PaperTrade {
  id: string;
  symbol: string;
  shortCode: string;
  name: string;
  side: "BUY" | "SELL";
  quantity: number;
  priceTRY: number;
  totalTRY: number;
  realizedPnlTRY?: number;
  executedAt: string;
}

interface PaperAccountState {
  cashTRY: number;
  realizedPnlTRY: number;
  positions: PaperPosition[];
  trades: PaperTrade[];
}

const STORAGE_KEY = "atlas_paper_trading_v1";
const INITIAL_CASH_TRY = 100_000;

const DEFAULT_STATE: PaperAccountState = {
  cashTRY: INITIAL_CASH_TRY,
  realizedPnlTRY: 0,
  positions: [],
  trades: [],
};

export function PaperTradingPanel() {
  const { currency, snapshot, quoteMap, pushToast } = useApp();
  const usdTry = snapshot?.fx.usdTry ?? 51.35;

  const [account, setAccount] = useState<PaperAccountState>(DEFAULT_STATE);
  const [hydrated, setHydrated] = useState(false);

  const [side, setSide] = useState<"BUY" | "SELL">("BUY");
  const [symbol, setSymbol] = useState("GRAMALTIN");
  const [orderAmountTRY, setOrderAmountTRY] = useState("25000");

  // AI Portfolio X-Ray state
  const [aiLoading, setAiLoading] = useState(false);
  const [aiReview, setAiReview] = useState<{ score: number; text: string } | null>(null);

  useEffect(() => {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as PaperAccountState;
        if (typeof parsed?.cashTRY === "number" && Array.isArray(parsed?.positions)) {
          setAccount(parsed);
        }
      }
    } catch {
      // ignore invalid storage
    } finally {
      setHydrated(true);
    }
  }, []);

  useEffect(() => {
    if (!hydrated) return;
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(account));
    } catch {
      // ignore storage quota errors
    }
  }, [account, hydrated]);

  const activeQuote = quoteMap.get(symbol);
  const activePosition = account.positions.find((p) => p.symbol === symbol);
  const execPriceTRY = activeQuote
    ? side === "BUY"
      ? activeQuote.sellTRY
      : activeQuote.buyTRY
    : 0;

  const enrichedPositions = useMemo(() => {
    return account.positions.map((pos) => {
      const q = quoteMap.get(pos.symbol);
      const meta = ASSET_CATALOG.find((a) => a.symbol === pos.symbol);
      const livePriceTRY = q?.buyTRY ?? pos.avgPriceTRY;
      const valueTRY = pos.quantity * livePriceTRY;
      const costTRY = pos.quantity * pos.avgPriceTRY;
      const pnlTRY = valueTRY - costTRY;
      const pnlPct = costTRY > 0 ? (pnlTRY / costTRY) * 100 : 0;
      return {
        ...pos,
        shortCode: q?.shortCode ?? meta?.shortCode ?? pos.symbol,
        name: q?.name ?? meta?.name ?? pos.symbol,
        sector: q?.sector ?? meta?.sector ?? "Genel",
        category: q?.category ?? meta?.category ?? "BIST",
        livePriceTRY,
        valueTRY,
        costTRY,
        pnlTRY,
        pnlPct,
      };
    });
  }, [account.positions, quoteMap]);

  const positionsValueTRY = enrichedPositions.reduce((s, p) => s + p.valueTRY, 0);
  const unrealizedPnlTRY = enrichedPositions.reduce((s, p) => s + p.pnlTRY, 0);
  const totalEquityTRY = account.cashTRY + positionsValueTRY;
  const totalReturnTRY = totalEquityTRY - INITIAL_CASH_TRY;
  const totalReturnPct = (totalReturnTRY / INITIAL_CASH_TRY) * 100;

  const toDisp = (tryVal: number) => (currency === "TRY" ? tryVal : tryVal / usdTry);

  const parsedAmountTRY = Math.max(0, Number(orderAmountTRY) || 0);
  const estUnits = execPriceTRY > 0 ? parsedAmountTRY / execPriceTRY : 0;

  const applyPctPreset = (pct: number) => {
    if (side === "BUY") {
      setOrderAmountTRY(String(Math.floor(account.cashTRY * pct)));
    } else if (activePosition && activeQuote) {
      const posVal = activePosition.quantity * activeQuote.buyTRY;
      setOrderAmountTRY(String(Math.floor(posVal * pct * 100) / 100));
    }
  };

  const handleExecuteOrder = (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeQuote || execPriceTRY <= 0) {
      pushToast({
        title: "Fiyat Bekleniyor",
        message: "Canlı piyasa fiyatı yüklenince tekrar deneyin.",
        variant: "error",
      });
      return;
    }

    if (parsedAmountTRY <= 0) return;

    if (side === "BUY") {
      if (parsedAmountTRY > account.cashTRY + 0.01) {
        pushToast({
          title: "Yetersiz Sanal Nakit",
          message: `Kullanılabilir bakiyeniz ${formatPrice(toDisp(account.cashTRY), currency)}.`,
          variant: "error",
        });
        return;
      }

      const spendTRY = Math.min(parsedAmountTRY, account.cashTRY);
      const qtyBought = spendTRY / execPriceTRY;

      setAccount((prev) => {
        const existing = prev.positions.find((p) => p.symbol === symbol);
        let nextPositions: PaperPosition[];
        if (existing) {
          const totalQty = existing.quantity + qtyBought;
          const nextAvg =
            (existing.quantity * existing.avgPriceTRY + qtyBought * execPriceTRY) / totalQty;
          nextPositions = prev.positions.map((p) =>
            p.symbol === symbol ? { ...p, quantity: totalQty, avgPriceTRY: nextAvg } : p
          );
        } else {
          nextPositions = [
            ...prev.positions,
            { symbol, quantity: qtyBought, avgPriceTRY: execPriceTRY },
          ];
        }

        const trade: PaperTrade = {
          id: `pt-${Date.now()}`,
          symbol,
          shortCode: activeQuote.shortCode,
          name: activeQuote.name,
          side: "BUY",
          quantity: qtyBought,
          priceTRY: execPriceTRY,
          totalTRY: spendTRY,
          executedAt: new Date().toISOString(),
        };

        return {
          ...prev,
          cashTRY: Math.max(0, prev.cashTRY - spendTRY),
          positions: nextPositions,
          trades: [trade, ...prev.trades].slice(0, 60),
        };
      });

      pushToast({
        title: `Sanal Alım Gerçekleşti (${activeQuote.shortCode})`,
        message: `${formatQuantity(qtyBought)} birim · ${formatPrice(toDisp(spendTRY), currency)}`,
        variant: "success",
      });
    } else {
      if (!activePosition || activePosition.quantity <= 0) {
        pushToast({
          title: "Açık Pozisyon Yok",
          message: `Portföyünüzde satılacak ${activeQuote.shortCode} pozisyonu bulunmuyor.`,
          variant: "error",
        });
        return;
      }

      const maxSellValueTRY = activePosition.quantity * execPriceTRY;
      const sellValueTRY = Math.min(parsedAmountTRY, maxSellValueTRY);
      const qtySold =
        parsedAmountTRY >= maxSellValueTRY * 0.995
          ? activePosition.quantity
          : sellValueTRY / execPriceTRY;
      const proceedsTRY = qtySold * execPriceTRY;
      const costBasisTRY = qtySold * activePosition.avgPriceTRY;
      const realizedPnl = proceedsTRY - costBasisTRY;

      setAccount((prev) => {
        const nextPositions = prev.positions
          .map((p) =>
            p.symbol === symbol ? { ...p, quantity: p.quantity - qtySold } : p
          )
          .filter((p) => p.quantity > 1e-8);

        const trade: PaperTrade = {
          id: `pt-${Date.now()}`,
          symbol,
          shortCode: activeQuote.shortCode,
          name: activeQuote.name,
          side: "SELL",
          quantity: qtySold,
          priceTRY: execPriceTRY,
          totalTRY: proceedsTRY,
          realizedPnlTRY: realizedPnl,
          executedAt: new Date().toISOString(),
        };

        return {
          ...prev,
          cashTRY: prev.cashTRY + proceedsTRY,
          realizedPnlTRY: prev.realizedPnlTRY + realizedPnl,
          positions: nextPositions,
          trades: [trade, ...prev.trades].slice(0, 60),
        };
      });

      pushToast({
        title: `Sanal Satış Gerçekleşti (${activeQuote.shortCode})`,
        message: `Net K/Z: ${realizedPnl >= 0 ? "+" : ""}${formatPrice(toDisp(realizedPnl), currency)}`,
        variant: realizedPnl >= 0 ? "success" : "info",
      });
    }
  };

  const handleResetAccount = () => {
    setAccount(DEFAULT_STATE);
    setAiReview(null);
    pushToast({
      title: "Sanal Hesap Sıfırlandı",
      message: "100.000 ₺ başlangıç bakiyesi yeniden tanımlandı.",
      variant: "info",
    });
  };

  const handleRunAiReview = async () => {
    if (aiLoading) return;
    setAiLoading(true);

    const catWeights = new Map<string, number>();
    for (const p of enrichedPositions) {
      catWeights.set(p.category, (catWeights.get(p.category) ?? 0) + p.valueTRY);
    }
    const uniqueCats = catWeights.size;
    const cashRatio = totalEquityTRY > 0 ? (account.cashTRY / totalEquityTRY) * 100 : 100;
    const score =
      enrichedPositions.length === 0
        ? 35
        : Math.min(
            96,
            Math.round(40 + uniqueCats * 14 + Math.min(20, enrichedPositions.length * 4) + (cashRatio >= 10 && cashRatio <= 45 ? 10 : 0))
          );

    const holdingsSummary =
      enrichedPositions.length > 0
        ? enrichedPositions
            .map(
              (p) =>
                `${p.shortCode} (${p.sector}): ${formatPrice(p.valueTRY, "TRY", true)}, K/Z=${formatPercent(p.pnlPct)}`
            )
            .join("; ")
        : "Henüz açık pozisyon yok (%100 nakit).";

    const context = [
      `Sanal Borsa Hesabı — Başlangıç: 100.000 ₺, Güncel Toplam: ${formatPrice(totalEquityTRY, "TRY")} (${formatPercent(totalReturnPct)})`,
      `Nakit Oranı: %${cashRatio.toFixed(0)} (${formatPrice(account.cashTRY, "TRY")})`,
      `Açık Pozisyonlar: ${holdingsSummary}`,
      `Hesaplanan Çeşitlendirme Notu: ${score}/100`,
    ].join("\n");

    const fallbackText =
      enrichedPositions.length === 0
        ? "• Şu an %100 nakit pozisyondasın; risk sıfır ancak enflasyona karşı getiri üretilmiyor.\n• İlk adım olarak 3 farklı sınıftan (ör. Altın + BIST/ABD Hisse + Kripto) kademeli pozisyon açarak çeşitlendirme kurabilirsin.\n• Nakit tamponunu %20 civarında tutmak düşüşlerde fırsat yakalamayı kolaylaştırır."
        : `• Portföyünde ${enrichedPositions.length} açık pozisyon ve %${cashRatio.toFixed(0)} nakit tamponu bulunuyor; toplam getiri ${formatPercent(totalReturnPct)}.\n• ${uniqueCats >= 3 ? "Farklı varlık sınıflarına yayılımın dengeli görünüyor." : "Varlıkların sınırlı kategoride yoğunlaşmış; altın veya global ETF eklemek riski azaltabilir."}\n• Zarar-kes ve kademeli kâr al seviyelerini önceden belirlemek sanal portföy performansını istikrarlı kılar.`;

    try {
      const res = await fetch("/api/ai", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          query:
            "Bu sanal borsa portföyünün röntgenini çek: risk dağılımını değerlendir ve 3 kısa, net Türkçe geliştirme önerisi ver. Yatırım tavsiyesi olmadığını ima etmeden eğitici ve anlaşılır yaz.",
          context,
        }),
      });
      if (res.ok) {
        const json = (await res.json()) as { text?: string };
        if (json?.text) {
          setAiReview({ score, text: json.text });
          setAiLoading(false);
          return;
        }
      }
    } catch {
      // Fallback below
    }

    setAiReview({ score, text: fallbackText });
    setAiLoading(false);
  };

  return (
    <div className="space-y-4">
      {/* Top Action Bar */}
      <div className="fw-card flex flex-wrap items-center justify-between gap-3 p-4">
        <div className="flex items-center gap-2.5">
          <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-accent-soft text-accent">
            <Wallet className="h-5 w-5" />
          </div>
          <div>
            <h2 className="text-sm font-bold text-ink">
              Sanal Borsa (Paper Trading) — 100.000 ₺ Riskiz Simülatör
            </h2>
            <p className="text-xs text-ink-muted">
              416 varlıkta gerçek canlı fiyatlarla tek tıkla al/sat yapın, kâr-zararınızı anlık izleyin.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => void handleRunAiReview()}
            disabled={aiLoading}
            className="inline-flex items-center gap-1.5 rounded-md border border-accent/60 bg-accent-soft px-3 py-1.5 text-xs font-semibold text-accent transition hover:bg-accent hover:text-white"
          >
            <Sparkles className={`h-3.5 w-3.5 ${aiLoading ? "animate-spin" : ""}`} />
            <span>Portföyümü AI İncele</span>
          </button>
          <button
            type="button"
            onClick={handleResetAccount}
            className="fw-btn-ghost py-1.5 text-xs"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            <span>100.000 ₺ Sıfırla</span>
          </button>
        </div>
      </div>

      {/* AI X-Ray Card */}
      {aiReview ? (
        <div className="fw-card border-accent/50 p-4">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line pb-2.5">
            <div className="flex items-center gap-2">
              <Sparkles className="h-4 w-4 text-accent" />
              <span className="text-xs font-bold text-ink">Atlas AI Portföy Röntgeni</span>
            </div>
            <span className="rounded bg-accent-soft px-2 py-0.5 font-mono text-xs font-bold text-accent">
              Çeşitlendirme Notu: {aiReview.score}/100
            </span>
          </div>
          <p className="mt-2.5 whitespace-pre-line text-xs leading-relaxed text-ink">
            {aiReview.text}
          </p>
        </div>
      ) : null}

      {/* KPI Strip */}
      <section className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <div className="fw-card p-4">
          <p className="font-mono text-[10px] uppercase tracking-wider text-ink-faint">
            Toplam Sanal Varlık
          </p>
          <p className="mt-1 font-mono text-2xl font-bold text-ink tabular-nums">
            {formatPrice(toDisp(totalEquityTRY), currency)}
          </p>
          <p
            className={`mt-1 font-mono text-[11px] font-semibold tabular-nums ${
              totalReturnTRY >= 0 ? "text-up" : "text-down"
            }`}
          >
            {totalReturnTRY >= 0 ? "+" : ""}
            {formatPrice(toDisp(totalReturnTRY), currency)} ({formatPercent(totalReturnPct)})
          </p>
        </div>

        <div className="fw-card p-4">
          <p className="font-mono text-[10px] uppercase tracking-wider text-ink-faint">
            Kullanılabilir Nakit
          </p>
          <p className="mt-1 font-mono text-2xl font-bold text-ink tabular-nums">
            {formatPrice(toDisp(account.cashTRY), currency)}
          </p>
          <p className="mt-1 font-mono text-[11px] text-ink-faint tabular-nums">
            Oran: %{totalEquityTRY > 0 ? Math.round((account.cashTRY / totalEquityTRY) * 100) : 100}
          </p>
        </div>

        <div className="fw-card p-4">
          <p className="font-mono text-[10px] uppercase tracking-wider text-ink-faint">
            Açık Pozisyon K/Z
          </p>
          <p
            className={`mt-1 font-mono text-2xl font-bold tabular-nums ${
              unrealizedPnlTRY >= 0 ? "text-up" : "text-down"
            }`}
          >
            {unrealizedPnlTRY >= 0 ? "+" : ""}
            {formatPrice(toDisp(unrealizedPnlTRY), currency)}
          </p>
          <p className="mt-1 font-mono text-[11px] text-ink-faint">
            {enrichedPositions.length} açık pozisyon · {formatPrice(toDisp(positionsValueTRY), currency, true)}
          </p>
        </div>

        <div className="fw-card p-4">
          <p className="font-mono text-[10px] uppercase tracking-wider text-ink-faint">
            Gerçekleşen K/Z
          </p>
          <p
            className={`mt-1 font-mono text-2xl font-bold tabular-nums ${
              account.realizedPnlTRY >= 0 ? "text-up" : "text-down"
            }`}
          >
            {account.realizedPnlTRY >= 0 ? "+" : ""}
            {formatPrice(toDisp(account.realizedPnlTRY), currency)}
          </p>
          <p className="mt-1 font-mono text-[11px] text-ink-faint">
            Toplam {account.trades.length} gerçekleşen emir
          </p>
        </div>
      </section>

      {/* Main Split: Order Ticket (4) + Open Positions & Trade History (8) */}
      <div className="grid grid-cols-1 gap-4 xl:grid-cols-12">
        {/* Instant Order Ticket */}
        <form onSubmit={handleExecuteOrder} className="fw-card space-y-3.5 p-4 xl:col-span-4">
          <div className="grid grid-cols-2 gap-1 rounded-md border border-line bg-subtle p-1">
            <button
              type="button"
              onClick={() => setSide("BUY")}
              className={`inline-flex items-center justify-center gap-1 rounded py-1.5 text-xs font-bold transition ${
                side === "BUY" ? "bg-up text-white shadow-sm" : "text-ink-muted hover:text-ink"
              }`}
            >
              <ArrowUpRight className="h-3.5 w-3.5" />
              <span>AL</span>
            </button>
            <button
              type="button"
              onClick={() => setSide("SELL")}
              className={`inline-flex items-center justify-center gap-1 rounded py-1.5 text-xs font-bold transition ${
                side === "SELL" ? "bg-down text-white shadow-sm" : "text-ink-muted hover:text-ink"
              }`}
            >
              <ArrowDownRight className="h-3.5 w-3.5" />
              <span>SAT</span>
            </button>
          </div>

          <div>
            <label className="mb-1 block text-xs text-ink-muted">Varlık Seç (416 Enstrüman)</label>
            <select
              value={symbol}
              onChange={(e) => setSymbol(e.target.value)}
              className="fw-input text-xs font-semibold"
            >
              {(["METAL", "CRYPTO", "BIST", "US_STOCK", "ETF_FUND", "INDEX_FX"] as const).map(
                (cat) => (
                  <optgroup key={cat} label={CATEGORY_LABELS[cat]}>
                    {ASSET_CATALOG.filter((a) => a.category === cat).map((a) => (
                      <option key={a.symbol} value={a.symbol}>
                        {a.shortCode} — {a.name}
                      </option>
                    ))}
                  </optgroup>
                )
              )}
            </select>
          </div>

          <div className="flex items-center justify-between rounded-md border border-line bg-subtle px-3 py-2 font-mono text-xs">
            <span className="text-ink-faint">
              {side === "BUY" ? "Canlı Alış Fiyatı" : "Canlı Satış Fiyatı"}
            </span>
            <span className="font-bold text-ink tabular-nums">
              {execPriceTRY > 0 ? formatPrice(toDisp(execPriceTRY), currency) : "Yükleniyor..."}
            </span>
          </div>

          <div>
            <div className="mb-1 flex items-center justify-between text-xs">
              <label className="text-ink-muted">Emir Tutarı (₺)</label>
              <span className="font-mono text-[10px] text-ink-faint">
                {side === "BUY"
                  ? `Nakit: ${formatPrice(account.cashTRY, "TRY", true)}`
                  : activePosition && activeQuote
                    ? `Eldeki: ${formatPrice(activePosition.quantity * activeQuote.buyTRY, "TRY", true)}`
                    : "Pozisyon yok"}
              </span>
            </div>
            <input
              type="number"
              min="10"
              step="any"
              required
              value={orderAmountTRY}
              onChange={(e) => setOrderAmountTRY(e.target.value)}
              className="fw-input font-mono text-sm font-bold"
            />
            <div className="mt-1.5 grid grid-cols-4 gap-1">
              {[0.25, 0.5, 0.75, 1].map((pct) => (
                <button
                  key={pct}
                  type="button"
                  onClick={() => applyPctPreset(pct)}
                  className="rounded border border-line bg-subtle py-1 font-mono text-[10px] font-semibold text-ink-muted hover:border-accent hover:text-ink"
                >
                  %{pct * 100}
                </button>
              ))}
            </div>
          </div>

          <div className="rounded-md border border-line bg-subtle/60 px-3 py-2 font-mono text-[11px]">
            <div className="flex items-center justify-between">
              <span className="text-ink-faint">Tahmini Miktar</span>
              <strong className="text-ink tabular-nums">
                {formatQuantity(estUnits)} {activeQuote?.unit ?? "birim"}
              </strong>
            </div>
          </div>

          <button
            type="submit"
            disabled={!activeQuote || parsedAmountTRY <= 0}
            className={`w-full rounded-md py-2.5 text-xs font-bold text-white transition disabled:opacity-50 ${
              side === "BUY" ? "bg-up hover:opacity-90" : "bg-down hover:opacity-90"
            }`}
          >
            {side === "BUY"
              ? `${activeQuote?.shortCode ?? symbol} AL (${formatPrice(toDisp(parsedAmountTRY), currency)})`
              : `${activeQuote?.shortCode ?? symbol} SAT`}
          </button>
        </form>

        {/* Right: Open Positions + Recent Trades */}
        <div className="space-y-4 xl:col-span-8">
          <div className="fw-card overflow-hidden">
            <div className="flex items-center justify-between border-b border-line px-4 py-3">
              <div className="flex items-center gap-2">
                <TrendingUp className="h-4 w-4 text-accent" />
                <h3 className="text-sm font-bold text-ink">
                  Açık Sanal Pozisyonlar ({enrichedPositions.length})
                </h3>
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full min-w-[620px] text-left text-xs">
                <thead>
                  <tr className="border-b border-line bg-subtle/60 font-mono text-[10px] uppercase text-ink-faint">
                    <th className="py-2 pl-4 pr-2">Varlık</th>
                    <th className="px-2.5 py-2 text-right">Miktar</th>
                    <th className="px-2.5 py-2 text-right">Ort. Maliyet</th>
                    <th className="px-2.5 py-2 text-right">Canlı Fiyat</th>
                    <th className="px-2.5 py-2 text-right">Değer</th>
                    <th className="px-2.5 py-2 text-right">Kâr / Zarar</th>
                    <th className="py-2 pl-2 pr-4 text-right">İşlem</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line font-mono tabular-nums">
                  {enrichedPositions.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="py-8 text-center font-sans text-xs text-ink-faint">
                        Henüz açık sanal pozisyonun yok. Soldan ilk emrini verip 100.000 ₺ ile
                        başlayabilirsin!
                      </td>
                    </tr>
                  ) : (
                    enrichedPositions.map((p) => (
                      <tr key={p.symbol} className="hover:bg-subtle/50">
                        <td className="py-2.5 pl-4 pr-2 font-sans">
                          <p className="font-semibold text-ink">{p.name}</p>
                          <p className="font-mono text-[10px] text-ink-faint">
                            {p.shortCode} · {p.sector}
                          </p>
                        </td>
                        <td className="px-2.5 py-2.5 text-right text-ink">
                          {formatQuantity(p.quantity)}
                        </td>
                        <td className="px-2.5 py-2.5 text-right text-ink-muted">
                          {formatPrice(toDisp(p.avgPriceTRY), currency)}
                        </td>
                        <td className="px-2.5 py-2.5 text-right text-ink">
                          {formatPrice(toDisp(p.livePriceTRY), currency)}
                        </td>
                        <td className="px-2.5 py-2.5 text-right font-bold text-ink">
                          {formatPrice(toDisp(p.valueTRY), currency)}
                        </td>
                        <td className="px-2.5 py-2.5 text-right">
                          <span
                            className={`inline-block rounded px-1.5 py-0.5 font-semibold ${
                              p.pnlTRY >= 0 ? "bg-up-soft text-up" : "bg-down-soft text-down"
                            }`}
                          >
                            {p.pnlTRY >= 0 ? "+" : ""}
                            {formatPrice(toDisp(p.pnlTRY), currency, true)} ({formatPercent(p.pnlPct)})
                          </span>
                        </td>
                        <td className="py-2.5 pl-2 pr-4 text-right">
                          <div className="inline-flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => {
                                setSymbol(p.symbol);
                                setSide("SELL");
                                setOrderAmountTRY(String(Math.floor(p.valueTRY * 100) / 100));
                              }}
                              className="rounded border border-down/50 bg-down-soft px-2 py-1 font-sans text-[10px] font-bold text-down hover:bg-down hover:text-white"
                            >
                              Sat
                            </button>
                            <Link
                              href={`/grafik?symbol=${encodeURIComponent(p.symbol)}`}
                              className="rounded border border-line bg-subtle p-1 text-ink-muted hover:text-ink"
                              title="Grafikte Aç"
                            >
                              <CandlestickChart className="h-3.5 w-3.5" />
                            </Link>
                          </div>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>

          {/* Paper Trade Log */}
          {account.trades.length > 0 ? (
            <div className="fw-card overflow-hidden">
              <div className="border-b border-line px-4 py-2.5">
                <h3 className="text-xs font-bold text-ink">
                  Sanal İşlem Geçmişi ({account.trades.length})
                </h3>
              </div>
              <div className="max-h-56 divide-y divide-line overflow-y-auto px-4">
                {account.trades.slice(0, 15).map((t) => (
                  <div
                    key={t.id}
                    className="flex flex-wrap items-center justify-between gap-2 py-2 font-mono text-[11px]"
                  >
                    <div className="flex items-center gap-2">
                      <span
                        className={`rounded px-1.5 py-0.5 text-[9.5px] font-bold ${
                          t.side === "BUY" ? "bg-up-soft text-up" : "bg-down-soft text-down"
                        }`}
                      >
                        {t.side === "BUY" ? "ALIM" : "SATIM"}
                      </span>
                      <span className="font-bold text-ink">{t.shortCode}</span>
                      <span className="text-ink-muted">
                        {formatQuantity(t.quantity)} × {formatPrice(toDisp(t.priceTRY), currency)}
                      </span>
                    </div>
                    <div className="flex items-center gap-2.5 tabular-nums">
                      <span className="font-semibold text-ink">
                        {formatPrice(toDisp(t.totalTRY), currency)}
                      </span>
                      {typeof t.realizedPnlTRY === "number" ? (
                        <span
                          className={`text-[10px] font-bold ${
                            t.realizedPnlTRY >= 0 ? "text-up" : "text-down"
                          }`}
                        >
                          {t.realizedPnlTRY >= 0 ? "+" : ""}
                          {formatPrice(toDisp(t.realizedPnlTRY), currency, true)}
                        </span>
                      ) : null}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          ) : null}
        </div>
      </div>
    </div>
  );
}
