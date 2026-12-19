"use client";

import React, { Suspense, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import {
  Bell,
  BellRing,
  CheckCircle2,
  Lock,
  RotateCcw,
  Sparkles,
  Trash2,
  Volume2,
  VolumeX,
  Zap,
} from "lucide-react";
import { useApp } from "@/components/AppProvider";
import { ASSET_CATALOG, CATEGORY_LABELS } from "@/lib/assets";
import { formatPercent, formatPrice, formatRelativeTimeTR } from "@/lib/format";

function AlertsContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const {
    user,
    loginAsDemo,
    currency,
    quoteMap,
    alerts,
    refreshAlerts,
    soundEnabled,
    setSoundEnabled,
    pushToast,
  } = useApp();

  const initialSym = searchParams.get("symbol") || "GRAMALTIN";
  const [symbol, setSymbol] = useState(initialSym);
  const [condition, setCondition] = useState<"ABOVE" | "BELOW">("ABOVE");
  const [alertCurrency, setAlertCurrency] = useState<"TRY" | "USD">(currency);
  const [targetPrice, setTargetPrice] = useState("");
  const [note, setNote] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [notifPerm, setNotifPerm] = useState<string>("default");

  useEffect(() => {
    if (typeof window !== "undefined" && "Notification" in window) {
      setNotifPerm(Notification.permission);
    }
  }, []);

  const selectedQuote = quoteMap.get(symbol);
  const currentSelectedPrice = selectedQuote
    ? alertCurrency === "TRY"
      ? selectedQuote.priceTRY
      : selectedQuote.priceUSD
    : 0;

  useEffect(() => {
    if (!targetPrice && currentSelectedPrice > 0) {
      setTargetPrice(String(Math.round(currentSelectedPrice * 1.02 * 100) / 100));
    }
  }, [currentSelectedPrice, targetPrice]);

  const applyPresetOffset = (pct: number) => {
    if (currentSelectedPrice <= 0) return;
    setCondition(pct >= 0 ? "ABOVE" : "BELOW");
    const val = currentSelectedPrice * (1 + pct / 100);
    setTargetPrice(String(Math.round(val * 100) / 100));
  };

  const handleCreateAlert = async (e: React.FormEvent) => {
    e.preventDefault();
    const num = Number(targetPrice);
    if (!Number.isFinite(num) || num <= 0) return;

    setSubmitting(true);
    try {
      const res = await fetch("/api/alerts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          symbol,
          condition,
          targetPrice: num,
          currency: alertCurrency,
          note: note.trim() || undefined,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        pushToast({
          title: "Alarm Eklenemedi",
          message: data.error ?? "Bir hata oluştu.",
          variant: "error",
        });
        return;
      }
      setNote("");
      await refreshAlerts();
      pushToast({
        title: "Fiyat Alarmı Aktif",
        message: `${selectedQuote?.shortCode ?? symbol} için ${formatPrice(num, alertCurrency)} alarmı kuruldu.`,
        variant: "success",
      });
    } finally {
      setSubmitting(false);
    }
  };

  const handleSimulateTrigger = async (alertId: string, sym: string, target: number, cur: "TRY" | "USD") => {
    const res = await fetch(`/api/alerts/${alertId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        status: "TRIGGERED",
        triggeredPrice: target,
      }),
    });
    if (res.ok) {
      await refreshAlerts();
      const msg = `${sym} hedef fiyatı (${formatPrice(target, cur)}) test simülasyonuyla tetiklendi!`;
      pushToast({
        title: `Fiyat Alarmı Tetiklendi • ${sym}`,
        message: msg,
        variant: "gold",
      });
      if (
        typeof window !== "undefined" &&
        "Notification" in window &&
        Notification.permission === "granted"
      ) {
        new Notification(`FinWick Alarm: ${sym}`, { body: msg });
      }
    }
  };

  const handleStatusChange = async (alertId: string, status: "ACTIVE" | "DISMISSED") => {
    await fetch(`/api/alerts/${alertId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status }),
    });
    await refreshAlerts();
  };

  const handleDelete = async (alertId: string) => {
    await fetch(`/api/alerts/${alertId}`, { method: "DELETE" });
    await refreshAlerts();
  };

  const requestDesktopNotifications = async () => {
    if (typeof window === "undefined" || !("Notification" in window)) return;
    const perm = await Notification.requestPermission();
    setNotifPerm(perm);
    if (perm === "granted") {
      pushToast({
        title: "Masaüstü Bildirimleri Açık",
        message: "Alarmlar tetiklendiğinde tarayıcı bildirimi de alacaksınız.",
        variant: "success",
      });
    }
  };

  if (!user) {
    return (
      <div className="mx-auto max-w-xl py-12">
        <div className="fw-card p-8 text-center">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl border border-gold-400/50 bg-gold-400/15 shadow-gold">
            <Lock className="h-7 w-7 text-gold-300" />
          </div>
          <h1 className="mt-4 text-2xl font-bold text-white">Canlı Fiyat Alarmları</h1>
          <p className="mt-2 text-sm text-slate-400">
            Altın, kripto ve hisse senetleri için hedef fiyat alarmları oluşturmak ve canlı
            tetiklenmesini izlemek için giriş yapın.
          </p>
          <div className="mt-6 flex flex-wrap justify-center gap-3">
            <button
              type="button"
              onClick={async () => {
                const ok = await loginAsDemo();
                if (ok) router.refresh();
              }}
              className="fw-btn-gold"
            >
              <Sparkles className="h-4 w-4" />
              <span>Demo Hesabıyla Dene</span>
            </button>
            <Link href="/giris" className="fw-btn-ghost">
              Giriş Yap
            </Link>
          </div>
        </div>
      </div>
    );
  }

  const activeAlerts = alerts.filter((a) => a.status === "ACTIVE");
  const triggeredAlerts = alerts.filter((a) => a.status !== "ACTIVE");

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
        <div>
          <div className="flex items-center gap-2">
            <BellRing className="h-5 w-5 text-gold-400" />
            <h1 className="text-2xl font-bold text-white">Fiyat Alarmları</h1>
          </div>
          <p className="mt-1 text-xs text-slate-400">
            Canlı fiyat motoru her güncellemede aktif alarmlarınızı kontrol eder ve eşik geçildiğinde
            anlık bildirim + sesli uyarı üretir.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setSoundEnabled(!soundEnabled)}
            className="fw-btn-ghost text-xs"
          >
            {soundEnabled ? (
              <Volume2 className="h-4 w-4 text-emerald-400" />
            ) : (
              <VolumeX className="h-4 w-4 text-slate-500" />
            )}
            <span>Sesli Uyarı: {soundEnabled ? "Açık" : "Kapalı"}</span>
          </button>

          {notifPerm !== "granted" ? (
            <button
              type="button"
              onClick={() => void requestDesktopNotifications()}
              className="fw-btn-ghost text-xs"
            >
              <Bell className="h-4 w-4 text-gold-400" />
              <span>Tarayıcı Bildirimine İzin Ver</span>
            </button>
          ) : (
            <span className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-500/40 bg-emerald-500/10 px-3 py-2 text-xs font-semibold text-emerald-300">
              <CheckCircle2 className="h-3.5 w-3.5" />
              Bildirimler Aktif
            </span>
          )}
        </div>
      </div>

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
        {/* Left: Create Alert Form */}
        <form onSubmit={handleCreateAlert} className="fw-card h-fit p-5 xl:col-span-4">
          <h2 className="text-base font-bold text-white">Yeni Fiyat Alarmı Kur</h2>

          <div className="mt-4 space-y-3.5">
            <div>
              <label className="mb-1 block text-xs text-slate-400">Varlık</label>
              <select
                value={symbol}
                onChange={(e) => {
                  const next = e.target.value;
                  setSymbol(next);
                  const q = quoteMap.get(next);
                  if (q) {
                    setAlertCurrency(q.nativeCurrency);
                    const p = q.nativeCurrency === "TRY" ? q.priceTRY : q.priceUSD;
                    setTargetPrice(String(Math.round(p * 1.02 * 100) / 100));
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
              {selectedQuote ? (
                <p className="mt-1.5 font-mono text-[11px] text-slate-400">
                  Güncel Fiyat:{" "}
                  <strong className="text-gold-300">
                    {formatPrice(currentSelectedPrice, alertCurrency)}
                  </strong>
                </p>
              ) : null}
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="mb-1 block text-xs text-slate-400">Tetik Koşulu</label>
                <select
                  value={condition}
                  onChange={(e) => setCondition(e.target.value as "ABOVE" | "BELOW")}
                  className="fw-input"
                >
                  <option value="ABOVE">Üzerine Çıkarsa (&ge;)</option>
                  <option value="BELOW">Altına Düşerse (&le;)</option>
                </select>
              </div>
              <div>
                <label className="mb-1 block text-xs text-slate-400">Para Birimi</label>
                <select
                  value={alertCurrency}
                  onChange={(e) => setAlertCurrency(e.target.value as "TRY" | "USD")}
                  className="fw-input"
                >
                  <option value="TRY">₺ TRY</option>
                  <option value="USD">$ USD</option>
                </select>
              </div>
            </div>

            <div>
              <label className="mb-1 block text-xs text-slate-400">
                Hedef Fiyat ({alertCurrency})
              </label>
              <input
                type="number"
                step="any"
                min="0"
                required
                value={targetPrice}
                onChange={(e) => setTargetPrice(e.target.value)}
                className="fw-input font-mono"
              />
              <div className="mt-2 flex flex-wrap gap-1.5">
                {[-5, -2, 2, 5].map((pct) => (
                  <button
                    key={pct}
                    type="button"
                    onClick={() => applyPresetOffset(pct)}
                    className="rounded-lg border border-navy-700 bg-navy-950 px-2.5 py-1 font-mono text-[11px] text-slate-300 hover:border-gold-400/50 hover:text-gold-300"
                  >
                    {pct > 0 ? `+${pct}%` : `${pct}%`}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label className="mb-1 block text-xs text-slate-400">Not (İsteğe bağlı)</label>
              <input
                type="text"
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder="Örn. Destek kırılımı / kâr al"
                className="fw-input"
              />
            </div>

            <button type="submit" disabled={submitting} className="fw-btn-gold w-full">
              {submitting ? "Oluşturuluyor..." : "Alarm Oluştur"}
            </button>
          </div>
        </form>

        {/* Right: Active + Triggered Alerts */}
        <div className="space-y-6 xl:col-span-8">
          {/* Active Alerts */}
          <div className="fw-card p-5">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-bold text-white">
                Aktif Alarmlar ({activeAlerts.length})
              </h2>
              <span className="text-[11px] text-emerald-400">● Canlı izleniyor</span>
            </div>

            <div className="mt-4 space-y-3">
              {activeAlerts.length === 0 ? (
                <p className="rounded-xl border border-dashed border-navy-700 py-8 text-center text-xs text-slate-500">
                  Aktif fiyat alarmınız yok. Soldaki formdan yeni bir alarm kurabilirsiniz.
                </p>
              ) : (
                activeAlerts.map((a) => {
                  const q = quoteMap.get(a.symbol);
                  const liveP = q ? (a.currency === "TRY" ? q.priceTRY : q.priceUSD) : 0;
                  const diffPct = liveP > 0 ? ((a.targetPrice - liveP) / liveP) * 100 : 0;

                  return (
                    <div
                      key={a.id}
                      className="flex flex-col justify-between gap-3 rounded-xl border border-navy-800 bg-navy-950/80 p-4 sm:flex-row sm:items-center"
                    >
                      <div>
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-bold text-white">{a.assetName}</span>
                          <span className="font-mono text-xs text-gold-300">{a.symbol}</span>
                          <span
                            className={`rounded-md px-2 py-0.5 text-[10px] font-bold ${
                              a.condition === "ABOVE"
                                ? "bg-emerald-500/15 text-emerald-400"
                                : "bg-rose-500/15 text-rose-400"
                            }`}
                          >
                            {a.condition === "ABOVE" ? "≥ Üzerine Çıkarsa" : "≤ Altına Düşerse"}
                          </span>
                        </div>
                        <div className="mt-1.5 flex flex-wrap items-center gap-3 font-mono text-xs text-slate-300">
                          <span>
                            Hedef:{" "}
                            <strong className="text-gold-300">
                              {formatPrice(a.targetPrice, a.currency)}
                            </strong>
                          </span>
                          {liveP > 0 ? (
                            <>
                              <span className="text-slate-600">•</span>
                              <span>
                                Güncel: {formatPrice(liveP, a.currency)} (
                                {formatPercent(diffPct)} uzak)
                              </span>
                            </>
                          ) : null}
                        </div>
                        {a.note ? (
                          <p className="mt-1 text-[11px] text-slate-400">Not: {a.note}</p>
                        ) : null}
                      </div>

                      <div className="flex shrink-0 items-center gap-2">
                        <button
                          type="button"
                          onClick={() =>
                            void handleSimulateTrigger(a.id, a.symbol, a.targetPrice, a.currency)
                          }
                          className="fw-btn-ghost px-2.5 py-1.5 text-xs"
                          title="Sunum / test için bu alarmı hemen tetikle"
                        >
                          <Zap className="h-3.5 w-3.5 text-gold-400" />
                          <span>Test Et</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleDelete(a.id)}
                          className="rounded-xl border border-navy-700 bg-navy-900 p-2 text-slate-400 hover:border-rose-500/50 hover:text-rose-400"
                          title="Sil"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>

          {/* Triggered History */}
          <div className="fw-card p-5">
            <h2 className="text-base font-bold text-white">
              Tetiklenen & Geçmiş Alarmlar ({triggeredAlerts.length})
            </h2>

            <div className="mt-4 space-y-2.5">
              {triggeredAlerts.length === 0 ? (
                <p className="text-xs text-slate-500">Henüz tetiklenen bir alarm yok.</p>
              ) : (
                triggeredAlerts.map((a) => (
                  <div
                    key={a.id}
                    className="flex flex-col justify-between gap-2 rounded-xl border border-gold-400/35 bg-gold-400/5 p-3.5 sm:flex-row sm:items-center"
                  >
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="rounded-md bg-gold-400/20 px-2 py-0.5 text-[10px] font-bold text-gold-300">
                          TETİKLENDİ
                        </span>
                        <span className="text-xs font-bold text-white">{a.assetName}</span>
                        <span className="font-mono text-xs text-gold-300">
                          {formatPrice(a.triggeredPrice ?? a.targetPrice, a.currency)}
                        </span>
                      </div>
                      <p className="mt-1 text-[11px] text-slate-400">
                        Hedef: {formatPrice(a.targetPrice, a.currency)}
                        {a.triggeredAt ? ` • ${formatRelativeTimeTR(a.triggeredAt)}` : ""}
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => void handleStatusChange(a.id, "ACTIVE")}
                        className="fw-btn-ghost px-2.5 py-1.5 text-xs"
                        title="Tekrar aktifleştir"
                      >
                        <RotateCcw className="h-3.5 w-3.5" />
                        <span>Yeniden Kur</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleDelete(a.id)}
                        className="rounded-lg p-1.5 text-slate-400 hover:text-rose-400"
                        title="Sil"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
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

export default function AlertsPage() {
  return (
    <Suspense
      fallback={
        <div className="fw-card flex h-64 items-center justify-center text-xs text-slate-400">
          Fiyat alarmları yükleniyor...
        </div>
      }
    >
      <AlertsContent />
    </Suspense>
  );
}
