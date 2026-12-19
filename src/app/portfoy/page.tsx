"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Briefcase,
  CandlestickChart,
  Lock,
  PieChart,
  PlusCircle,
  Target,
  Terminal,
  Trash2,
  TrendingDown,
  TrendingUp,
} from "lucide-react";
import { useApp } from "@/components/AppProvider";
import { ASSET_CATALOG, AssetCategory, CATEGORY_LABELS } from "@/lib/assets";
import {
  formatPercent,
  formatPrice,
  formatQuantity,
  formatRelativeTimeTR,
} from "@/lib/format";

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
  METAL: "bg-cyan-400",
  CRYPTO: "bg-indigo-400",
  BIST: "bg-blue-500",
  US_STOCK: "bg-emerald-400",
};

export default function PortfolioPage() {
  const router = useRouter();
  const { user, loginAsDemo, currency, snapshot, quoteMap, pushToast } = useApp();

  const [items, setItems] = useState<PortfolioItemRow[]>([]);
  const [transactions, setTransactions] = useState<TransactionRow[]>([]);
  const [goals, setGoals] = useState<GoalRow[]>([]);
  const [loading, setLoading] = useState(true);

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
      const res = await fetch("/api/portfolio", { cache: "no-store" });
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

      return {
        ...item,
        quote: q,
        currentVal,
        totalCost,
        pnl,
        pnlPct,
        valueTRY,
      };
    });
  }, [items, quoteMap, currency, usdTry]);

  const summary = useMemo(() => {
    let totalValue = 0;
    let totalCost = 0;
    let totalValueTRY = 0;
    const byCategory: Record<AssetCategory, number> = {
      METAL: 0,
      CRYPTO: 0,
      BIST: 0,
      US_STOCK: 0,
    };

    for (const row of enrichedItems) {
      totalValue += row.currentVal;
      totalCost += row.totalCost;
      totalValueTRY += row.valueTRY;
      byCategory[row.category] = (byCategory[row.category] ?? 0) + row.currentVal;
    }

    const totalPnl = totalValue - totalCost;
    const totalPnlPct = totalCost > 0 ? (totalPnl / totalCost) * 100 : 0;
    return { totalValue, totalCost, totalPnl, totalPnlPct, totalValueTRY, byCategory };
  }, [enrichedItems]);

  const handleAddPosition = async (e: React.FormEvent) => {
    e.preventDefault();
    const qtyNum = Number(quantity);
    const costNum = Number(avgCost);
    if (!Number.isFinite(qtyNum) || qtyNum <= 0) return;
    if (!Number.isFinite(costNum) || costNum < 0) return;

    setSubmitting(true);
    try {
      const res = await fetch("/api/portfolio", {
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
        message: "Varlık pozisyonunuz kaydedildi ve işlem günlüğüne eklendi.",
        variant: "success",
      });
    } finally {
      setSubmitting(false);
    }
  };

  const handleDeletePosition = async (id: string) => {
    const res = await fetch(`/api/portfolio/${id}`, { method: "DELETE" });
    if (res.ok) {
      await loadPortfolio();
      pushToast({
        title: "Pozisyon Kapatıldı",
        message: "Varlık portföyden kaldırıldı ve satış olarak işlendi.",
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
      const res = await fetch("/api/goals", {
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
          title: "Birikim Hedefi Eklendi",
          message: "Hedef ilerlemeniz canlı portföyünüzle otomatik izlenecek.",
          variant: "success",
        });
      }
    } finally {
      setSavingGoal(false);
    }
  };

  const handleDeleteGoal = async (id: string) => {
    await fetch(`/api/goals/${id}`, { method: "DELETE" });
    await loadPortfolio();
  };

  if (!user) {
    return (
      <div className="mx-auto max-w-xl py-12">
        <div className="fw-card p-8 text-center">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-xl border border-brand-400/40 bg-brand-600/15 shadow-brand">
            <Lock className="h-7 w-7 text-brand-400" />
          </div>
          <h1 className="mt-4 text-2xl font-bold text-white">Kişisel Portföy Takibi</h1>
          <p className="mt-2 text-sm text-zinc-400">
            Altın, kripto, BIST ve ABD hisselerinizi tek portföyde takip etmek, anlık kâr/zarar
            analizi yapmak ve birikim hedefleri oluşturmak için hesabınıza giriş yapın.
          </p>
          <div className="mt-6 flex flex-wrap justify-center gap-3">
            <button
              type="button"
              onClick={async () => {
                const ok = await loginAsDemo();
                if (ok) router.refresh();
              }}
              className="fw-btn-primary"
            >
              <Terminal className="h-4 w-4" />
              <span>Demo Hesabıyla İncele</span>
            </button>
            <Link href="/giris" className="fw-btn-ghost">
              Giriş Yap
            </Link>
            <Link href="/kayit" className="fw-btn-ghost">
              Yeni Hesap Aç
            </Link>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
        <div>
          <div className="flex items-center gap-2">
            <Briefcase className="h-5 w-5 text-brand-400" />
            <h1 className="text-2xl font-bold text-white">Portföyüm</h1>
          </div>
          <p className="mt-1 text-xs text-zinc-400">
            Tüm varlıklarınız güncel piyasa geri alış fiyatlarıyla anlık değerlenir ve SQLite
            veritabanında saklanır.
          </p>
        </div>
      </div>

      {/* Summary KPI Row */}
      <section className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-4">
        <div className="fw-card p-5">
          <p className="font-mono text-[11px] uppercase tracking-wider text-zinc-500">
            Toplam Portföy Değeri
          </p>
          <p className="mt-2 font-mono text-2xl font-bold text-brand-300 tabular-nums">
            {formatPrice(summary.totalValue, currency)}
          </p>
          <p className="mt-1 font-mono text-[11px] text-zinc-500">
            {currency === "TRY"
              ? `≈ ${formatPrice(summary.totalValue / usdTry, "USD")}`
              : `≈ ${formatPrice(summary.totalValue * usdTry, "TRY")}`}
          </p>
        </div>

        <div className="fw-card p-5">
          <p className="font-mono text-[11px] uppercase tracking-wider text-zinc-500">
            Toplam Maliyet
          </p>
          <p className="mt-2 font-mono text-2xl font-bold text-white tabular-nums">
            {formatPrice(summary.totalCost, currency)}
          </p>
          <p className="mt-1 text-[11px] text-zinc-500">Ağırlıklı ortalama alış maliyeti</p>
        </div>

        <div className="fw-card p-5">
          <p className="font-mono text-[11px] uppercase tracking-wider text-zinc-500">
            Net Kâr / Zarar
          </p>
          <p
            className={`mt-2 font-mono text-2xl font-bold tabular-nums ${
              summary.totalPnl >= 0 ? "text-[#00c087]" : "text-[#f6465d]"
            }`}
          >
            {summary.totalPnl >= 0 ? "+" : ""}
            {formatPrice(summary.totalPnl, currency)}
          </p>
          <span
            className={`mt-1 inline-flex items-center gap-1 font-mono text-xs font-semibold ${
              summary.totalPnl >= 0 ? "text-[#00c087]" : "text-[#f6465d]"
            }`}
          >
            {summary.totalPnl >= 0 ? (
              <TrendingUp className="h-3.5 w-3.5" />
            ) : (
              <TrendingDown className="h-3.5 w-3.5" />
            )}
            {formatPercent(summary.totalPnlPct)}
          </span>
        </div>

        <div className="fw-card p-5">
          <div className="flex items-center justify-between">
            <p className="font-mono text-[11px] uppercase tracking-wider text-zinc-500">
              Varlık Dağılımı
            </p>
            <PieChart className="h-4 w-4 text-brand-400" />
          </div>
          <div className="mt-3 flex h-2.5 w-full overflow-hidden rounded-full bg-carbon-950">
            {(["METAL", "CRYPTO", "BIST", "US_STOCK"] as AssetCategory[]).map((cat) => {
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
          <div className="mt-2.5 grid grid-cols-2 gap-1 font-mono text-[10px] text-zinc-400">
            {(["METAL", "CRYPTO", "BIST", "US_STOCK"] as AssetCategory[]).map((cat) => {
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

      {/* Main Content */}
      <div className="grid grid-cols-1 gap-5 xl:grid-cols-12">
        <div className="space-y-5 xl:col-span-4">
          <form onSubmit={handleAddPosition} className="fw-card p-5">
            <div className="flex items-center gap-2">
              <PlusCircle className="h-4 w-4 text-brand-400" />
              <h2 className="text-sm font-bold text-white">Portföye Varlık Ekle</h2>
            </div>

            <div className="mt-4 space-y-3">
              <div>
                <label className="mb-1 block text-xs text-zinc-400">Varlık</label>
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
                  className="fw-input"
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
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block text-xs text-zinc-400">Miktar</label>
                  <input
                    type="number"
                    step="any"
                    min="0"
                    required
                    value={quantity}
                    onChange={(e) => setQuantity(e.target.value)}
                    placeholder="Örn. 10"
                    className="fw-input font-mono"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs text-zinc-400">Maliyet Birimi</label>
                  <select
                    value={costCurrency}
                    onChange={(e) => setCostCurrency(e.target.value as "TRY" | "USD")}
                    className="fw-input"
                  >
                    <option value="TRY">₺ TRY</option>
                    <option value="USD">$ USD</option>
                  </select>
                </div>
              </div>

              <div>
                <div className="mb-1 flex items-center justify-between">
                  <label className="text-xs text-zinc-400">
                    Birim Alış Maliyeti ({costCurrency})
                  </label>
                  <button
                    type="button"
                    onClick={() => {
                      const q = quoteMap.get(symbol);
                      if (q) {
                        const p = costCurrency === "TRY" ? q.sellTRY : q.sellUSD;
                        setAvgCost(String(Math.round(p * 100) / 100));
                      }
                    }}
                    className="text-[11px] font-semibold text-brand-400 hover:text-brand-300"
                  >
                    Güncel Fiyatı Doldur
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
                  className="fw-input font-mono"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs text-zinc-400">Not (İsteğe bağlı)</label>
                <input
                  type="text"
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  placeholder="Örn. Kademeli alım"
                  className="fw-input"
                />
              </div>

              <button type="submit" disabled={submitting} className="fw-btn-primary w-full">
                {submitting ? "Ekleniyor..." : "Portföye Ekle"}
              </button>
            </div>
          </form>

          {/* Savings Goals Card */}
          <div className="fw-card p-5">
            <div className="flex items-center gap-2">
              <Target className="h-4 w-4 text-brand-400" />
              <h2 className="text-sm font-bold text-white">Birikim Hedeflerim</h2>
            </div>
            <p className="mt-1 text-xs text-zinc-400">
              Altın gramı, Bitcoin veya toplam TL birikim hedeflerinizi canlı izleyin.
            </p>

            <div className="mt-4 space-y-3">
              {goals.map((g) => {
                let currentAmt = 0;
                if (g.targetSymbol === "TRY") {
                  currentAmt = summary.totalValueTRY;
                } else if (g.targetSymbol === "USD") {
                  currentAmt = summary.totalValueTRY / usdTry;
                } else {
                  currentAmt = items
                    .filter((i) => i.symbol === g.targetSymbol)
                    .reduce((acc, i) => acc + i.quantity, 0);
                }
                const pct = Math.min(100, (currentAmt / Math.max(g.targetAmount, 0.0001)) * 100);
                return (
                  <div
                    key={g.id}
                    className="rounded-lg border border-carbon-800 bg-carbon-950 p-3.5"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <p className="text-xs font-semibold text-white">{g.title}</p>
                        <p className="mt-0.5 font-mono text-[11px] text-zinc-400">
                          {formatQuantity(currentAmt)} / {formatQuantity(g.targetAmount)}{" "}
                          {g.targetSymbol}
                        </p>
                      </div>
                      <div className="flex items-center gap-2">
                        <span className="font-mono text-xs font-bold text-brand-300">
                          %{pct.toFixed(1)}
                        </span>
                        <button
                          type="button"
                          onClick={() => void handleDeleteGoal(g.id)}
                          className="text-zinc-500 hover:text-[#f6465d]"
                          title="Hedefi sil"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                    <div className="mt-2.5 h-1.5 w-full overflow-hidden rounded-full bg-carbon-800">
                      <div
                        className="h-full rounded-full bg-gradient-to-r from-brand-600 to-brand-400 transition-all"
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                  </div>
                );
              })}

              <form onSubmit={handleAddGoal} className="space-y-2 border-t border-carbon-800 pt-3">
                <input
                  type="text"
                  required
                  value={goalTitle}
                  onChange={(e) => setGoalTitle(e.target.value)}
                  placeholder="Yeni hedef adı (Örn. 100 Gr Altın)"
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
                    placeholder="Hedef"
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

        {/* Right: Positions Table + Transactions */}
        <div className="space-y-5 xl:col-span-8">
          <div className="fw-card overflow-hidden">
            <div className="border-b border-carbon-800 p-4">
              <h2 className="text-sm font-bold text-white">
                Açık Pozisyonlar ({enrichedItems.length})
              </h2>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[640px] text-left text-sm">
                <thead>
                  <tr className="border-b border-carbon-800 bg-carbon-950/70 font-mono text-[10px] font-semibold uppercase tracking-wider text-zinc-500">
                    <th className="py-2.5 pl-4">Varlık</th>
                    <th className="px-3 py-2.5 text-right">Miktar</th>
                    <th className="px-3 py-2.5 text-right">Ort. Maliyet</th>
                    <th className="px-3 py-2.5 text-right">Güncel Değer</th>
                    <th className="px-3 py-2.5 text-right">Kâr / Zarar</th>
                    <th className="py-2.5 pr-4 text-right">İşlem</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-carbon-800/80">
                  {loading ? (
                    <tr>
                      <td colSpan={6} className="py-10 text-center text-xs text-zinc-500">
                        Portföy yükleniyor...
                      </td>
                    </tr>
                  ) : enrichedItems.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="py-10 text-center text-xs text-zinc-400">
                        Henüz portföyünüze varlık eklemediniz. Soldaki formdan ilk pozisyonunuzu
                        ekleyebilirsiniz.
                      </td>
                    </tr>
                  ) : (
                    enrichedItems.map((row) => {
                      const isPos = row.pnl >= 0;
                      return (
                        <tr key={row.id} className="hover:bg-carbon-850/90">
                          <td className="py-3 pl-4">
                            <p className="text-xs font-semibold text-white sm:text-sm">{row.name}</p>
                            <p className="font-mono text-[10px] text-zinc-500">
                              {row.symbol}
                              {row.note ? ` · ${row.note}` : ""}
                            </p>
                          </td>
                          <td className="px-3 py-3 text-right font-mono text-xs text-zinc-200 tabular-nums">
                            {formatQuantity(row.quantity)}
                          </td>
                          <td className="px-3 py-3 text-right font-mono text-xs text-zinc-400 tabular-nums">
                            {formatPrice(row.avgCost, row.costCurrency)}
                          </td>
                          <td className="px-3 py-3 text-right font-mono text-xs font-semibold text-white tabular-nums">
                            {formatPrice(row.currentVal, currency)}
                          </td>
                          <td className="px-3 py-3 text-right font-mono text-xs tabular-nums">
                            <div className={isPos ? "text-[#00c087]" : "text-[#f6465d]"}>
                              <p className="font-semibold">
                                {isPos ? "+" : ""}
                                {formatPrice(row.pnl, currency)}
                              </p>
                              <p className="text-[11px]">{formatPercent(row.pnlPct)}</p>
                            </div>
                          </td>
                          <td className="py-3 pr-4 text-right">
                            <div className="inline-flex items-center gap-1.5">
                              <Link
                                href={`/grafik?symbol=${encodeURIComponent(row.symbol)}`}
                                className="rounded-md border border-carbon-700 bg-carbon-950 p-1.5 text-zinc-300 hover:border-brand-400 hover:text-brand-300"
                                title="Grafikte Aç"
                              >
                                <CandlestickChart className="h-3.5 w-3.5" />
                              </Link>
                              <button
                                type="button"
                                onClick={() => void handleDeletePosition(row.id)}
                                className="rounded-md border border-carbon-700 bg-carbon-950 p-1.5 text-zinc-400 hover:border-[#f6465d]/60 hover:text-[#f6465d]"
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

          <div className="fw-card p-5">
            <h2 className="text-sm font-bold text-white">Son İşlem Geçmişi</h2>
            <div className="mt-3 space-y-2">
              {transactions.length === 0 ? (
                <p className="text-xs text-zinc-500">Henüz kayıtlı işlem yok.</p>
              ) : (
                transactions.slice(0, 10).map((tx) => (
                  <div
                    key={tx.id}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-carbon-800 bg-carbon-950 px-3.5 py-2.5 text-xs"
                  >
                    <div className="flex items-center gap-2.5">
                      <span
                        className={`rounded px-2 py-0.5 font-mono text-[10px] font-bold ${
                          tx.side === "BUY"
                            ? "bg-[#00c087]/15 text-[#00c087]"
                            : "bg-[#f6465d]/15 text-[#f6465d]"
                        }`}
                      >
                        {tx.side === "BUY" ? "ALIM" : "SATIM"}
                      </span>
                      <div>
                        <span className="font-semibold text-white">{tx.name}</span>
                        <span className="ml-2 font-mono text-zinc-400">
                          {formatQuantity(tx.quantity)} ×{" "}
                          {formatPrice(tx.unitPrice, tx.currency)}
                        </span>
                      </div>
                    </div>
                    <span className="text-[11px] text-zinc-500">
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
