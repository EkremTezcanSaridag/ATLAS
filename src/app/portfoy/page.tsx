"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Briefcase,
  CandlestickChart,
  Download,
  Lock,
  PlusCircle,
  Printer,
  ShieldCheck,
  Sparkles,
  Target,
  Trash2,
  Wallet,
} from "lucide-react";
import { useApp } from "@/components/AppProvider";
import { PaperTradingPanel } from "@/components/PaperTradingPanel";
import { ASSET_CATALOG, AssetCategory, CATEGORY_LABELS } from "@/lib/assets";
import {
  formatPercent,
  formatPrice,
  formatQuantity,
  formatRelativeTimeTR,
} from "@/lib/format";
import { apiFetch } from "@/lib/client-api";

interface PortfolioItemRow {
  id: string;
  symbol: string;
  name: string;
  category: AssetCategory;
  quantity: number;
  avgCost: number;
  costCurrency: "TRY" | "USD";
  note: string | null;
  updatedAt: string;
}

interface TransactionRow {
  id: string;
  symbol: string;
  name: string;
  category: string;
  side: "BUY" | "SELL";
  quantity: number;
  unitPrice: number;
  currency: "TRY" | "USD";
  note: string | null;
  executedAt: string;
}

interface GoalRow {
  id: string;
  title: string;
  targetSymbol: string;
  targetAmount: number;
}

const CAT_COLORS: Record<AssetCategory, string> = {
  METAL: "bg-[#f06820]",
  CRYPTO: "bg-[#6366f1]",
  BIST: "bg-[#0ea5e9]",
  US_STOCK: "bg-[#16c784]",
  ETF_FUND: "bg-[#ec4899]",
  INDEX_FX: "bg-[#eab308]",
};

const DIVIDEND_YIELDS_PCT: Record<string, number> = {
  "TUPRS.IS": 8.4,
  "FROTO.IS": 5.8,
  "TOASO.IS": 6.2,
  "DOAS.IS": 9.1,
  "EREGL.IS": 4.5,
  "BIMAS.IS": 2.9,
  "AKBNK.IS": 3.8,
  "GARAN.IS": 3.6,
  "ISCTR.IS": 3.4,
  "YKBNK.IS": 3.5,
  "KCHOL.IS": 3.1,
  "SAHOL.IS": 3.7,
  "THYAO.IS": 1.8,
  "ASELS.IS": 0.9,
  "ENKAI.IS": 3.2,
  "CCOLA.IS": 2.1,
  AAPL: 0.45,
  MSFT: 0.72,
  NVDA: 0.03,
  JPM: 2.3,
  V: 0.75,
  MA: 0.58,
  WMT: 1.3,
  COST: 0.55,
  KO: 3.1,
  JNJ: 3.2,
  XOM: 3.4,
};

export default function PortfolioPage() {
  const router = useRouter();
  const { user, loginAsDemo, currency, snapshot, quoteMap, pushToast } = useApp();

  const [items, setItems] = useState<PortfolioItemRow[]>([]);
  const [transactions, setTransactions] = useState<TransactionRow[]>([]);
  const [goals, setGoals] = useState<GoalRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [portMode, setPortMode] = useState<"PAPER" | "PERSONAL">("PAPER");
  const [aiPortfolioLoading, setAiPortfolioLoading] = useState(false);
  const [aiPortfolioReport, setAiPortfolioReport] = useState<string | null>(null);

  useEffect(() => {
    if (user) setPortMode("PERSONAL");
  }, [user]);

  const [symbol, setSymbol] = useState("GRAMALTIN");
  const [quantity, setQuantity] = useState("5");
  const [avgCost, setAvgCost] = useState("");
  const [costCurrency, setCostCurrency] = useState<"TRY" | "USD">("TRY");
  const [note, setNote] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const [goalTitle, setGoalTitle] = useState("");
  const [goalSymbol, setGoalSymbol] = useState("GRAMALTIN");
  const [goalAmount, setGoalAmount] = useState("50");
  const [savingGoal, setSavingGoal] = useState(false);

  const loadPortfolio = useCallback(async () => {
    if (!user) {
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      const res = await apiFetch("/api/portfolio", { cache: "no-store" });
      if (res.ok) {
        const data = await res.json();
        setItems(data.items ?? []);
        setTransactions(data.transactions ?? []);
        setGoals(data.goals ?? []);
      }
    } finally {
      setLoading(false);
    }
  }, [user]);

  useEffect(() => {
    void loadPortfolio();
  }, [loadPortfolio]);

  const usdTry = snapshot?.fx.usdTry ?? 42.85;

  const enrichedItems = useMemo(() => {
    return items.map((item) => {
      const q = quoteMap.get(item.symbol);
      const unitMarketTRY = q ? q.buyTRY : item.costCurrency === "TRY" ? item.avgCost : item.avgCost * usdTry;
      const unitMarketUSD = q ? q.buyUSD : item.costCurrency === "USD" ? item.avgCost : item.avgCost / usdTry;

      const unitCostTRY = item.costCurrency === "TRY" ? item.avgCost : item.avgCost * usdTry;
      const unitCostUSD = item.costCurrency === "USD" ? item.avgCost : item.avgCost / usdTry;

      const currentVal = (currency === "TRY" ? unitMarketTRY : unitMarketUSD) * item.quantity;
      const totalCost = (currency === "TRY" ? unitCostTRY : unitCostUSD) * item.quantity;
      const pnl = currentVal - totalCost;
      const pnlPct = totalCost > 0 ? (pnl / totalCost) * 100 : 0;

      const valueTRY = unitMarketTRY * item.quantity;
      const costTRY = unitCostTRY * item.quantity;

      return {
        ...item,
        quote: q,
        currentVal,
        totalCost,
        pnl,
        pnlPct,
        valueTRY,
        costTRY,
      };
    });
  }, [items, quoteMap, currency, usdTry]);

  const summary = useMemo(() => {
    let totalValue = 0;
    let totalCost = 0;
    let totalValueTRY = 0;
    let totalCostTRY = 0;
    const byCategory: Record<AssetCategory, number> = {
      METAL: 0,
      CRYPTO: 0,
      BIST: 0,
      US_STOCK: 0,
      ETF_FUND: 0,
      INDEX_FX: 0,
    };

    for (const row of enrichedItems) {
      totalValue += row.currentVal;
      totalCost += row.totalCost;
      totalValueTRY += row.valueTRY;
      totalCostTRY += row.costTRY;
      byCategory[row.category] = (byCategory[row.category] ?? 0) + row.currentVal;
    }

    const totalPnl = totalValue - totalCost;
    const totalPnlPct = totalCost > 0 ? (totalPnl / totalCost) * 100 : 0;

    // Herfindahl-Hirschman Index (HHI) diversification score across the 6 asset classes
    let hhi = 0;
    let dominantCat: AssetCategory = "METAL";
    let dominantWeight = 0;
    const cats: AssetCategory[] = ["METAL", "CRYPTO", "BIST", "US_STOCK", "ETF_FUND", "INDEX_FX"];
    for (const c of cats) {
      const w = totalValue > 0 ? byCategory[c] / totalValue : 0;
      hhi += w * w;
      if (w > dominantWeight) {
        dominantWeight = w;
        dominantCat = c;
      }
    }
    // 5-category perfect equal split has HHI = 0.20 -> score 100; single category has HHI = 1.0 -> score 0
    const diversityScore =
      totalValue > 0 ? Math.round(Math.max(0, Math.min(100, ((1 - hhi) / 0.8) * 100))) : 0;

    // Estimate real return adjusted against 3-month prorated inflation (~6.3% quarterly benchmark) & USD
    const nominalTRYReturnPct =
      totalCostTRY > 0 ? ((totalValueTRY - totalCostTRY) / totalCostTRY) * 100 : 0;
    const quarterlyCpiBenchmark = 6.35; // 25.4% annual CPI / 4
    const realReturnPct =
      ((1 + nominalTRYReturnPct / 100) / (1 + quarterlyCpiBenchmark / 100) - 1) * 100;

    return {
      totalValue,
      totalCost,
      totalPnl,
      totalPnlPct,
      totalValueTRY,
      byCategory,
      diversityScore,
      dominantCat,
      dominantWeightPct: Math.round(dominantWeight * 100),
      realReturnPct,
      annualDividend: enrichedItems.reduce((acc, row) => {
        const y = DIVIDEND_YIELDS_PCT[row.symbol] ?? 0;
        return acc + (row.currentVal * y) / 100;
      }, 0),
    };
  }, [enrichedItems]);

  const handleExportCsv = () => {
    const header = [
      "Sembol",
      "Varlik",
      "Kategori",
      "Miktar",
      "Ortalama Maliyet",
      "Maliyet Birimi",
      `Guncel Deger (${currency})`,
      `Kar/Zarar (${currency})`,
      "Kar/Zarar (%)",
    ];
    const rows = enrichedItems.map((r) => [
      r.symbol,
      `"${r.name.replace(/"/g, '""')}"`,
      r.category,
      r.quantity,
      r.avgCost,
      r.costCurrency,
      r.currentVal.toFixed(2),
      r.pnl.toFixed(2),
      r.pnlPct.toFixed(2),
    ]);
    const csv = "\uFEFF" + [header.join(";"), ...rows.map((r) => r.join(";"))].join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `atlas-portfoy-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    pushToast({
      title: "CSV İndirildi",
      message: "Portföy tablonuz Excel uyumlu UTF-8 CSV formatında indirildi.",
      variant: "success",
    });
  };

  const handleAddPosition = async (e: React.FormEvent) => {
    e.preventDefault();
    const qtyNum = Number(quantity);
    const costNum = Number(avgCost);
    if (!Number.isFinite(qtyNum) || qtyNum <= 0) return;
    if (!Number.isFinite(costNum) || costNum < 0) return;

    setSubmitting(true);
    try {
      const res = await apiFetch("/api/portfolio", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          symbol,
          quantity: qtyNum,
          avgCost: costNum,
          costCurrency,
          note: note.trim() || undefined,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        pushToast({
          title: "Eklenemedi",
          message: data.error ?? "Bir hata oluştu.",
          variant: "error",
        });
        return;
      }
      setNote("");
      setAvgCost("");
      await loadPortfolio();
      pushToast({
        title: "Portföy Güncellendi",
        message: "Pozisyon kaydedildi ve işlem geçmişine eklendi.",
        variant: "success",
      });
    } finally {
      setSubmitting(false);
    }
  };

  const handleDeletePosition = async (id: string) => {
    const res = await apiFetch(`/api/portfolio/${id}`, { method: "DELETE" });
    if (res.ok) {
      await loadPortfolio();
      pushToast({
        title: "Pozisyon Kapatıldı",
        message: "Varlık portföyden kaldırıldı.",
        variant: "info",
      });
    }
  };

  const handleAddGoal = async (e: React.FormEvent) => {
    e.preventDefault();
    const amt = Number(goalAmount);
    if (!goalTitle.trim() || !Number.isFinite(amt) || amt <= 0) return;
    setSavingGoal(true);
    try {
      const res = await apiFetch("/api/goals", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: goalTitle.trim(),
          targetSymbol: goalSymbol,
          targetAmount: amt,
        }),
      });
      if (res.ok) {
        setGoalTitle("");
        await loadPortfolio();
        pushToast({
          title: "Hedef Eklendi",
          message: "Birikim hedefiniz portföyle senkronlandı.",
          variant: "success",
        });
      }
    } finally {
      setSavingGoal(false);
    }
  };

  const handleDeleteGoal = async (id: string) => {
    await apiFetch(`/api/goals/${id}`, { method: "DELETE" });
    await loadPortfolio();
  };

  const handleRunPersonalAiReview = async () => {
    if (aiPortfolioLoading) return;
    setAiPortfolioLoading(true);
    const context = [
      `Toplam Portföy: ${formatPrice(summary.totalValue, currency)}, Net K/Z: ${formatPercent(summary.totalPnlPct)}`,
      `HHI Çeşitlilik Puanı: ${summary.diversityScore}/100, En Yüksek Ağırlık: ${CATEGORY_LABELS[summary.dominantCat]} (%${summary.dominantWeightPct})`,
      `Pozisyonlar: ${enrichedItems.map((r) => `${r.symbol} (${formatPercent(r.pnlPct)})`).join(", ") || "Yok"}`,
    ].join("\n");

    const fallback =
      `• Çeşitlendirme Karnesi: Portföyün ${summary.diversityScore}/100 puan alıyor; en yüksek yoğunluk ${CATEGORY_LABELS[summary.dominantCat]} (%${summary.dominantWeightPct}) tarafında.\n` +
      `• Performans Özeti: Toplam nominal getirin ${formatPercent(summary.totalPnlPct)}, tahmini enflasyon sonrası reel getirin ${formatPercent(summary.realReturnPct)}.\n` +
      `• Geliştirme Önerisi: Tek bir varlık sınıfı %50 üzerindeyse altın, global ETF veya farklı sektörlerden hisselerle dengeleme yapılabilir.`;

    try {
      const res = await fetch("/api/ai", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          query:
            "Bu kişisel portföyün dağılımını, riskini ve getirisini 3 kısa maddede Türkçe yorumla. Somut çeşitlendirme önerileri sun.",
          context,
        }),
      });
      if (res.ok) {
        const json = (await res.json()) as { text?: string };
        if (json?.text) {
          setAiPortfolioReport(json.text);
          setAiPortfolioLoading(false);
          return;
        }
      }
    } catch {
      // fallback below
    }
    setAiPortfolioReport(fallback);
    setAiPortfolioLoading(false);
  };

  const modeSwitcher = (
    <div className="fw-card flex flex-wrap items-center justify-between gap-3 p-3 print:hidden">
      <div className="flex items-center gap-1.5">
        <button
          type="button"
          onClick={() => setPortMode("PAPER")}
          className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-bold transition ${
            portMode === "PAPER"
              ? "bg-accent text-white"
              : "border border-line bg-subtle text-ink-muted hover:text-ink"
          }`}
        >
          <Wallet className="h-3.5 w-3.5" />
          <span>Sanal Borsa (100.000 ₺)</span>
        </button>
        <button
          type="button"
          onClick={() => setPortMode("PERSONAL")}
          className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-bold transition ${
            portMode === "PERSONAL"
              ? "bg-accent text-white"
              : "border border-line bg-subtle text-ink-muted hover:text-ink"
          }`}
        >
          <Briefcase className="h-3.5 w-3.5" />
          <span>Kişisel Portföyüm</span>
        </button>
      </div>
      <span className="font-mono text-[10px] text-ink-faint">
        {portMode === "PAPER"
          ? "Riskiz canlı al/sat simülatörü · Giriş gerektirmez"
          : user
            ? `Hesap: ${user.name}`
            : "Kişisel kayıtlar için giriş / demo gerekli"}
      </span>
    </div>
  );

  if (portMode === "PAPER") {
    return (
      <div className="space-y-4">
        {modeSwitcher}
        <PaperTradingPanel />
      </div>
    );
  }

  if (!user) {
    return (
      <div className="space-y-4">
        {modeSwitcher}
        <div className="mx-auto max-w-lg py-6">
          <div className="fw-card p-7 text-center">
            <Lock className="mx-auto h-7 w-7 text-accent" />
            <h1 className="mt-3 text-xl font-bold text-ink">Kişisel Portföy Takibi</h1>
            <p className="mt-1.5 text-xs leading-relaxed text-ink-muted">
              Altın, kripto, BIST, ETF ve ABD hisselerinizi kalıcı portföyde takip etmek,
              risk/çeşitlilik skorunu görmek ve Excel/PDF rapor almak için giriş yapın.
            </p>
            <div className="mt-5 flex flex-wrap justify-center gap-2">
              <button
                type="button"
                onClick={async () => {
                  const ok = await loginAsDemo();
                  if (ok) router.refresh();
                }}
                className="fw-btn-primary"
              >
                Demo Hesabıyla İncele
              </button>
              <Link href="/giris" className="fw-btn-ghost">
                Giriş Yap
              </Link>
            </div>
          </div>
        </div>
      </div>
    );
  }

  const riskLabel =
    summary.diversityScore >= 70
      ? { text: "Dengeli Dağılım", cls: "text-up bg-up-soft" }
      : summary.diversityScore >= 40
        ? { text: "Orta Yoğunlaşma", cls: "text-accent bg-accent-soft" }
        : { text: "Yüksek Yoğunlaşma", cls: "text-down bg-down-soft" };

  return (
    <div className="space-y-4">
      {modeSwitcher}

      {/* Header + Export Buttons */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-lg font-bold text-ink">Kişisel Portföyüm</h1>
          <p className="text-xs text-ink-muted">
            Anlık geri alış değerlemesi, HHI çeşitlilik puanı ve AI portföy karnesi.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2 print:hidden">
          <button
            type="button"
            onClick={() => void handleRunPersonalAiReview()}
            disabled={aiPortfolioLoading}
            className="inline-flex items-center gap-1.5 rounded-md border border-accent/60 bg-accent-soft px-3 py-1.5 text-xs font-semibold text-accent transition hover:bg-accent hover:text-white"
          >
            <Sparkles className={`h-3.5 w-3.5 ${aiPortfolioLoading ? "animate-spin" : ""}`} />
            <span>Portföyümü AI İncele</span>
          </button>
          <button
            type="button"
            onClick={handleExportCsv}
            disabled={enrichedItems.length === 0}
            className="fw-btn-ghost py-1.5 text-xs"
          >
            <Download className="h-3.5 w-3.5 text-accent" />
            <span>CSV (Excel) İndir</span>
          </button>
          <button
            type="button"
            onClick={() => window.print()}
            className="fw-btn-ghost py-1.5 text-xs"
          >
            <Printer className="h-3.5 w-3.5" />
            <span>PDF / Yazdır</span>
          </button>
        </div>
      </div>

      {aiPortfolioReport ? (
        <div className="fw-card border-accent/50 p-4">
          <div className="flex items-center justify-between border-b border-line pb-2">
            <span className="inline-flex items-center gap-1.5 text-xs font-bold text-accent">
              <Sparkles className="h-3.5 w-3.5" />
              Atlas AI Portföy Röntgeni
            </span>
            <span className="font-mono text-[11px] font-bold text-ink">
              Çeşitlilik: {summary.diversityScore}/100
            </span>
          </div>
          <p className="mt-2 whitespace-pre-line text-xs leading-relaxed text-ink">
            {aiPortfolioReport}
          </p>
        </div>
      ) : null}

      {/* KPI Strip */}
      <section className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-4">
        <div className="fw-card p-4">
          <p className="font-mono text-[10px] uppercase tracking-wider text-ink-faint">
            Toplam Değer
          </p>
          <p className="mt-1.5 font-mono text-2xl font-bold text-ink tabular-nums">
            {formatPrice(summary.totalValue, currency)}
          </p>
          <p className="mt-1 font-mono text-[11px] text-ink-faint">
            {currency === "TRY"
              ? `≈ ${formatPrice(summary.totalValue / usdTry, "USD")}`
              : `≈ ${formatPrice(summary.totalValue * usdTry, "TRY")}`}
          </p>
        </div>

        <div className="fw-card p-4">
          <p className="font-mono text-[10px] uppercase tracking-wider text-ink-faint">
            Net Kâr / Zarar
          </p>
          <p
            className={`mt-1.5 font-mono text-2xl font-bold tabular-nums ${
              summary.totalPnl >= 0 ? "text-up" : "text-down"
            }`}
          >
            {summary.totalPnl >= 0 ? "+" : ""}
            {formatPrice(summary.totalPnl, currency)}
          </p>
          <p className="mt-1 font-mono text-[11px] text-ink-muted">
            Nominal:{" "}
            <strong className={summary.totalPnl >= 0 ? "text-up" : "text-down"}>
              {formatPercent(summary.totalPnlPct)}
            </strong>{" "}
            · Reel (TÜFE):{" "}
            <strong className={summary.realReturnPct >= 0 ? "text-up" : "text-down"}>
              {formatPercent(summary.realReturnPct)}
            </strong>
          </p>
        </div>

        <div className="fw-card p-4">
          <div className="flex items-center justify-between">
            <p className="font-mono text-[10px] uppercase tracking-wider text-ink-faint">
              Çeşitlilik Skoru (HHI)
            </p>
            <ShieldCheck className="h-4 w-4 text-accent" />
          </div>
          <div className="mt-1.5 flex items-baseline gap-2">
            <span className="font-mono text-2xl font-bold text-ink tabular-nums">
              {summary.diversityScore}
              <span className="text-xs font-normal text-ink-faint">/100</span>
            </span>
            <span className={`rounded px-1.5 py-0.5 font-mono text-[10px] font-semibold ${riskLabel.cls}`}>
              {riskLabel.text}
            </span>
          </div>
          <p className="mt-1 text-[11px] text-ink-faint">
            En yüksek ağırlık: {CATEGORY_LABELS[summary.dominantCat]} (%{summary.dominantWeightPct})
          </p>
        </div>

        <div className="fw-card p-4">
          <p className="font-mono text-[10px] uppercase tracking-wider text-ink-faint">
            Varlık Dağılımı
          </p>
          <div className="mt-2.5 flex h-2.5 w-full overflow-hidden rounded-full bg-subtle">
            {(["METAL", "CRYPTO", "BIST", "US_STOCK", "ETF_FUND", "INDEX_FX"] as AssetCategory[]).map((cat) => {
              const pct =
                summary.totalValue > 0 ? (summary.byCategory[cat] / summary.totalValue) * 100 : 0;
              if (pct <= 0) return null;
              return (
                <div
                  key={cat}
                  className={CAT_COLORS[cat]}
                  style={{ width: `${pct}%` }}
                  title={`${CATEGORY_LABELS[cat]}: %${pct.toFixed(1)}`}
                />
              );
            })}
          </div>
          <div className="mt-2.5 grid grid-cols-2 gap-1 font-mono text-[10px] text-ink-muted">
            {(["METAL", "CRYPTO", "BIST", "US_STOCK", "ETF_FUND", "INDEX_FX"] as AssetCategory[]).map((cat) => {
              const pct =
                summary.totalValue > 0 ? (summary.byCategory[cat] / summary.totalValue) * 100 : 0;
              return (
                <div key={cat} className="flex items-center gap-1.5">
                  <span className={`h-2 w-2 rounded-sm ${CAT_COLORS[cat]}`} />
                  <span className="truncate">
                    {CATEGORY_LABELS[cat].split(" ")[0]} %{pct.toFixed(0)}
                  </span>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-12">
        {/* Left: Add Position + Goals */}
        <div className="space-y-4 xl:col-span-4 print:hidden">
          <form onSubmit={handleAddPosition} className="fw-card p-4">
            <div className="flex items-center gap-2 border-b border-line pb-2.5">
              <PlusCircle className="h-4 w-4 text-accent" />
              <h2 className="text-sm font-bold text-ink">Varlık Ekle</h2>
            </div>

            <div className="mt-3 space-y-3">
              <div>
                <label className="mb-1 block text-xs text-ink-muted">Varlık</label>
                <select
                  value={symbol}
                  onChange={(e) => {
                    const sym = e.target.value;
                    setSymbol(sym);
                    const q = quoteMap.get(sym);
                    if (q) {
                      setCostCurrency(q.nativeCurrency);
                      setAvgCost(
                        String(
                          Math.round(
                            (q.nativeCurrency === "TRY" ? q.sellTRY : q.sellUSD) * 100
                          ) / 100
                        )
                      );
                    }
                  }}
                  className="fw-input text-xs"
                >
                  {(["METAL", "CRYPTO", "BIST", "US_STOCK", "ETF_FUND", "INDEX_FX"] as const).map((cat) => (
                    <optgroup key={cat} label={CATEGORY_LABELS[cat]}>
                      {ASSET_CATALOG.filter((a) => a.category === cat).map((asset) => (
                        <option key={asset.symbol} value={asset.symbol}>
                          {asset.shortCode} — {asset.name}
                        </option>
                      ))}
                    </optgroup>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="mb-1 block text-xs text-ink-muted">Miktar</label>
                  <input
                    type="number"
                    step="any"
                    min="0"
                    required
                    value={quantity}
                    onChange={(e) => setQuantity(e.target.value)}
                    className="fw-input font-mono text-xs"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs text-ink-muted">Birim</label>
                  <select
                    value={costCurrency}
                    onChange={(e) => setCostCurrency(e.target.value as "TRY" | "USD")}
                    className="fw-input text-xs"
                  >
                    <option value="TRY">₺ TRY</option>
                    <option value="USD">$ USD</option>
                  </select>
                </div>
              </div>

              <div>
                <div className="mb-1 flex items-center justify-between">
                  <label className="text-xs text-ink-muted">Birim Maliyet ({costCurrency})</label>
                  <button
                    type="button"
                    onClick={() => {
                      const q = quoteMap.get(symbol);
                      if (q) {
                        const p = costCurrency === "TRY" ? q.sellTRY : q.sellUSD;
                        setAvgCost(String(Math.round(p * 100) / 100));
                      }
                    }}
                    className="text-[11px] font-semibold text-accent hover:text-accent-hover"
                  >
                    Güncel fiyatı doldur
                  </button>
                </div>
                <input
                  type="number"
                  step="any"
                  min="0"
                  required
                  value={avgCost}
                  onChange={(e) => setAvgCost(e.target.value)}
                  placeholder="Örn. 5850"
                  className="fw-input font-mono text-xs"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs text-ink-muted">Not</label>
                <input
                  type="text"
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  placeholder="İsteğe bağlı"
                  className="fw-input text-xs"
                />
              </div>

              <button type="submit" disabled={submitting} className="fw-btn-primary w-full">
                {submitting ? "Ekleniyor..." : "Portföye Ekle"}
              </button>
            </div>
          </form>

          <div className="fw-card p-4">
            <div className="flex items-center gap-2 border-b border-line pb-2.5">
              <Target className="h-4 w-4 text-accent" />
              <h2 className="text-sm font-bold text-ink">Birikim Hedeflerim</h2>
            </div>

            <div className="mt-3 space-y-2.5">
              {goals.map((g) => {
                let currentAmt = 0;
                if (g.targetSymbol === "TRY") currentAmt = summary.totalValueTRY;
                else if (g.targetSymbol === "USD") currentAmt = summary.totalValueTRY / usdTry;
                else {
                  currentAmt = items
                    .filter((i) => i.symbol === g.targetSymbol)
                    .reduce((acc, i) => acc + i.quantity, 0);
                }
                const pct = Math.min(100, (currentAmt / Math.max(g.targetAmount, 0.0001)) * 100);
                return (
                  <div key={g.id} className="rounded-md border border-line bg-subtle p-3">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <p className="text-xs font-semibold text-ink">{g.title}</p>
                        <p className="mt-0.5 font-mono text-[10px] text-ink-faint">
                          {formatQuantity(currentAmt)} / {formatQuantity(g.targetAmount)}{" "}
                          {g.targetSymbol}
                        </p>
                      </div>
                      <div className="flex items-center gap-2">
                        <span className="font-mono text-xs font-bold text-accent">
                          %{pct.toFixed(1)}
                        </span>
                        <button
                          type="button"
                          onClick={() => void handleDeleteGoal(g.id)}
                          className="text-ink-faint hover:text-down"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                    <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-elevated">
                      <div
                        className="h-full rounded-full bg-accent transition-all"
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                  </div>
                );
              })}

              <form onSubmit={handleAddGoal} className="space-y-2 border-t border-line pt-3">
                <input
                  type="text"
                  required
                  value={goalTitle}
                  onChange={(e) => setGoalTitle(e.target.value)}
                  placeholder="Yeni hedef (Örn. 100 Gr Altın)"
                  className="fw-input py-1.5 text-xs"
                />
                <div className="grid grid-cols-2 gap-2">
                  <select
                    value={goalSymbol}
                    onChange={(e) => setGoalSymbol(e.target.value)}
                    className="fw-input py-1.5 text-xs"
                  >
                    <option value="TRY">Toplam ₺ TRY</option>
                    <option value="USD">Toplam $ USD</option>
                    <option value="GRAMALTIN">Gram Altın</option>
                    <option value="BTCUSDT">Bitcoin (BTC)</option>
                    <option value="ETHUSDT">Ethereum (ETH)</option>
                  </select>
                  <input
                    type="number"
                    step="any"
                    min="0"
                    required
                    value={goalAmount}
                    onChange={(e) => setGoalAmount(e.target.value)}
                    className="fw-input py-1.5 font-mono text-xs"
                  />
                </div>
                <button type="submit" disabled={savingGoal} className="fw-btn-ghost w-full py-1.5 text-xs">
                  {savingGoal ? "Kaydediliyor..." : "Hedef Ekle"}
                </button>
              </form>
            </div>
          </div>
        </div>

        {/* Right: Positions + Transactions */}
        <div className="space-y-4 xl:col-span-8 print:col-span-12">
          <div className="fw-card overflow-hidden">
            <div className="border-b border-line p-4">
              <h2 className="text-sm font-bold text-ink">
                Açık Pozisyonlar ({enrichedItems.length})
              </h2>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[620px] text-left text-xs">
                <thead>
                  <tr className="border-b border-line bg-subtle/60 font-mono text-[10px] font-semibold uppercase tracking-wider text-ink-faint">
                    <th className="py-2.5 pl-4">Varlık</th>
                    <th className="px-3 py-2.5 text-right">Miktar</th>
                    <th className="px-3 py-2.5 text-right">Ort. Maliyet</th>
                    <th className="px-3 py-2.5 text-right">Güncel Değer</th>
                    <th className="px-3 py-2.5 text-right">Kâr / Zarar</th>
                    <th className="py-2.5 pr-4 text-right print:hidden">İşlem</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line">
                  {loading ? (
                    <tr>
                      <td colSpan={6} className="py-10 text-center text-ink-faint">Yükleniyor...</td>
                    </tr>
                  ) : enrichedItems.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="py-10 text-center text-ink-muted">Henüz pozisyon eklemediniz.</td>
                    </tr>
                  ) : (
                    enrichedItems.map((row) => {
                      const isPos = row.pnl >= 0;
                      return (
                        <tr key={row.id} className="hover:bg-elevated/70">
                          <td className="py-3 pl-4">
                            <p className="font-semibold text-ink">{row.name}</p>
                            <p className="font-mono text-[10px] text-ink-faint">
                              {row.symbol}
                              {row.note ? ` · ${row.note}` : ""}
                            </p>
                          </td>
                          <td className="px-3 py-3 text-right font-mono text-ink tabular-nums">
                            {formatQuantity(row.quantity)}
                          </td>
                          <td className="px-3 py-3 text-right font-mono text-ink-muted tabular-nums">
                            {formatPrice(row.avgCost, row.costCurrency)}
                          </td>
                          <td className="px-3 py-3 text-right font-mono font-semibold text-ink tabular-nums">
                            {formatPrice(row.currentVal, currency)}
                          </td>
                          <td className="px-3 py-3 text-right font-mono tabular-nums">
                            <div className={isPos ? "text-up" : "text-down"}>
                              <p className="font-semibold">
                                {isPos ? "+" : ""}
                                {formatPrice(row.pnl, currency)}
                              </p>
                              <p className="text-[10px]">{formatPercent(row.pnlPct)}</p>
                            </div>
                          </td>
                          <td className="py-3 pr-4 text-right print:hidden">
                            <div className="inline-flex items-center gap-1">
                              <Link
                                href={`/grafik?symbol=${encodeURIComponent(row.symbol)}`}
                                className="rounded border border-line bg-subtle p-1.5 text-ink-muted hover:border-line-strong hover:text-ink"
                                title="Grafikte Aç"
                              >
                                <CandlestickChart className="h-3.5 w-3.5" />
                              </Link>
                              <button
                                type="button"
                                onClick={() => void handleDeletePosition(row.id)}
                                className="rounded border border-line bg-subtle p-1.5 text-ink-muted hover:border-down/60 hover:text-down"
                                title="Pozisyonu Kapat"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>

          <div className="fw-card p-4">
            <div className="flex items-center justify-between border-b border-line pb-2.5">
              <h2 className="text-sm font-bold text-ink">Temettü & Pasif Gelir Projeksiyonu</h2>
              <span className="font-mono text-[10px] text-ink-faint">YILLIK TAHMİN</span>
            </div>
            <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-3">
              <div className="rounded-md border border-line bg-subtle p-3">
                <p className="font-mono text-[10px] text-ink-faint">YILLIK TEMETTÜ</p>
                <p className="mt-1 font-mono text-lg font-bold text-up tabular-nums">
                  {formatPrice(summary.annualDividend, currency)}
                </p>
              </div>
              <div className="rounded-md border border-line bg-subtle p-3">
                <p className="font-mono text-[10px] text-ink-faint">AYLIK ORTALAMA</p>
                <p className="mt-1 font-mono text-lg font-bold text-ink tabular-nums">
                  {formatPrice(summary.annualDividend / 12, currency)}
                </p>
              </div>
              <div className="rounded-md border border-line bg-subtle p-3">
                <p className="font-mono text-[10px] text-ink-faint">PORTFÖY VERİMİ</p>
                <p className="mt-1 font-mono text-lg font-bold text-accent tabular-nums">
                  %
                  {summary.totalValue > 0
                    ? ((summary.annualDividend / summary.totalValue) * 100).toFixed(2)
                    : "0.00"}
                </p>
              </div>
            </div>
          </div>

          <div className="fw-card p-4">
            <h2 className="border-b border-line pb-2.5 text-sm font-bold text-ink">
              Son İşlem Geçmişi
            </h2>
            <div className="mt-2.5 divide-y divide-line">
              {transactions.length === 0 ? (
                <p className="py-4 text-xs text-ink-faint">Henüz işlem yok.</p>
              ) : (
                transactions.slice(0, 10).map((tx) => (
                  <div
                    key={tx.id}
                    className="flex flex-wrap items-center justify-between gap-2 py-2.5 text-xs"
                  >
                    <div className="flex items-center gap-2.5">
                      <span
                        className={`rounded px-1.5 py-0.5 font-mono text-[10px] font-bold ${
                          tx.side === "BUY" ? "bg-up-soft text-up" : "bg-down-soft text-down"
                        }`}
                      >
                        {tx.side === "BUY" ? "ALIM" : "SATIM"}
                      </span>
                      <span className="font-semibold text-ink">{tx.name}</span>
                      <span className="font-mono text-ink-muted">
                        {formatQuantity(tx.quantity)} × {formatPrice(tx.unitPrice, tx.currency)}
                      </span>
                    </div>
                    <span className="text-[11px] text-ink-faint">
                      {formatRelativeTimeTR(tx.executedAt)}
                    </span>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
