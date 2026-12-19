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
  Terminal,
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

  const handleSimulateTrigger = async (
    alertId: string,
    sym: string,
    target: number,
    cur: "TRY" | "USD"
  ) => {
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
        variant: "brand",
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
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-xl border border-brand-400/40 bg-brand-600/15 shadow-brand">
            <Lock className="h-7 w-7 text-brand-400" />
          </div>
          <h1 className="mt-4 text-2xl font-bold text-white">Canlı Fiyat Alarmları</h1>
          <p className="mt-2 text-sm text-zinc-400">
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
              className="fw-btn-primary"
            >
              <Terminal className="h-4 w-4" />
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
    <div className="space-y-5">
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
        <div>
          <div className="flex items-center gap-2">
            <BellRing className="h-5 w-5 text-brand-400" />
            <h1 className="text-2xl font-bold text-white">Fiyat Alarmları</h1>
          </div>
          <p className="mt-1 text-xs text-zinc-400">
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
              <Volume2 className="h-4 w-4 text-[#00c087]" />
            ) : (
              <VolumeX className="h-4 w-4 text-zinc-500" />
            )}
            <span>Sesli Uyarı: {soundEnabled ? "Açık" : "Kapalı"}</span>
          </button>

          {notifPerm !== "granted" ? (
            <button
              type="button"
              onClick={() => void requestDesktopNotifications()}
              className="fw-btn-ghost text-xs"
            >
              <Bell className="h-4 w-4 text-brand-400" />
              <span>Tarayıcı Bildirimine İzin Ver</span>
            </button>
          ) : (
            <span className="inline-flex items-center gap-1.5 rounded-lg border border-[#00c087]/40 bg-[#00c087]/10 px-3 py-2 text-xs font-semibold text-[#00c087]">
              <CheckCircle2 className="h-3.5 w-3.5" />
              Bildirimler Aktif
            </span>
          )}
        </div>
      </div>

      <div className="grid grid-cols-1 gap-5 xl:grid-cols-12">
        <form onSubmit={handleCreateAlert} className="fw-card h-fit p-5 xl:col-span-4">
          <h2 className="text-sm font-bold text-white">Yeni Fiyat Alarmı Kur</h2>

          <div className="mt-4 space-y-3.5">
            <div>
              <label className="mb-1 block text-xs text-zinc-400">Varlık</label>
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
                <p className="mt-1.5 font-mono text-[11px] text-zinc-400">
                  Güncel Fiyat:{" "}
                  <strong className="text-brand-300">
                    {formatPrice(currentSelectedPrice, alertCurrency)}
                  </strong>
                </p>
              ) : null}
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="mb-1 block text-xs text-zinc-400">Tetik Koşulu</label>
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
                <label className="mb-1 block text-xs text-zinc-400">Para Birimi</label>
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
              <label className="mb-1 block text-xs text-zinc-400">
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
                    className="rounded border border-carbon-700 bg-carbon-950 px-2.5 py-1 font-mono text-[11px] text-zinc-300 hover:border-brand-400 hover:text-brand-300"
                  >
                    {pct > 0 ? `+${pct}%` : `${pct}%`}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label className="mb-1 block text-xs text-zinc-400">Not (İsteğe bağlı)</label>
              <input
                type="text"
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder="Örn. Destek kırılımı / kâr al"
                className="fw-input"
              />
            </div>

            <button type="submit" disabled={submitting} className="fw-btn-primary w-full">
              {submitting ? "Oluşturuluyor..." : "Alarm Oluştur"}
            </button>
          </div>
        </form>

        <div className="space-y-5 xl:col-span-8">
          <div className="fw-card p-5">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-bold text-white">
                Aktif Alarmlar ({activeAlerts.length})
              </h2>
              <span className="font-mono text-[11px] text-[#00c087]">● CANLI İZLENİYOR</span>
            </div>

            <div className="mt-4 space-y-2.5">
              {activeAlerts.length === 0 ? (
                <p className="rounded-lg border border-dashed border-carbon-700 py-8 text-center text-xs text-zinc-500">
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
                      className="flex flex-col justify-between gap-3 rounded-lg border border-carbon-800 bg-carbon-950 p-4 sm:flex-row sm:items-center"
                    >
                      <div>
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-bold text-white">{a.assetName}</span>
                          <span className="font-mono text-xs text-brand-300">{a.symbol}</span>
                          <span
                            className={`rounded px-2 py-0.5 font-mono text-[10px] font-bold ${
                              a.condition === "ABOVE"
                                ? "bg-[#00c087]/15 text-[#00c087]"
                                : "bg-[#f6465d]/15 text-[#f6465d]"
                            }`}
                          >
                            {a.condition === "ABOVE" ? "≥ Üzerine Çıkarsa" : "≤ Altına Düşerse"}
                          </span>
                        </div>
                        <div className="mt-1.5 flex flex-wrap items-center gap-3 font-mono text-xs text-zinc-300">
                          <span>
                            Hedef:{" "}
                            <strong className="text-brand-300">
                              {formatPrice(a.targetPrice, a.currency)}
                            </strong>
                          </span>
                          {liveP > 0 ? (
                            <>
                              <span className="text-zinc-600">·</span>
                              <span>
                                Güncel: {formatPrice(liveP, a.currency)} ({formatPercent(diffPct)}{" "}
                                uzak)
                              </span>
                            </>
                          ) : null}
                        </div>
                        {a.note ? (
                          <p className="mt-1 text-[11px] text-zinc-500">Not: {a.note}</p>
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
                          <Zap className="h-3.5 w-3.5 text-brand-400" />
                          <span>Test Et</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleDelete(a.id)}
                          className="rounded-lg border border-carbon-700 bg-carbon-900 p-2 text-zinc-400 hover:border-[#f6465d]/60 hover:text-[#f6465d]"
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

          <div className="fw-card p-5">
            <h2 className="text-sm font-bold text-white">
              Tetiklenen & Geçmiş Alarmlar ({triggeredAlerts.length})
            </h2>

            <div className="mt-4 space-y-2.5">
              {triggeredAlerts.length === 0 ? (
                <p className="text-xs text-zinc-500">Henüz tetiklenen bir alarm yok.</p>
              ) : (
                triggeredAlerts.map((a) => (
                  <div
                    key={a.id}
                    className="flex flex-col justify-between gap-2 rounded-lg border border-brand-400/40 bg-brand-500/5 p-3.5 sm:flex-row sm:items-center"
                  >
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="rounded bg-brand-500/20 px-2 py-0.5 font-mono text-[10px] font-bold text-brand-300">
                          TETİKLENDİ
                        </span>
                        <span className="text-xs font-bold text-white">{a.assetName}</span>
                        <span className="font-mono text-xs text-brand-300">
                          {formatPrice(a.triggeredPrice ?? a.targetPrice, a.currency)}
                        </span>
                      </div>
                      <p className="mt-1 text-[11px] text-zinc-400">
                        Hedef: {formatPrice(a.targetPrice, a.currency)}
                        {a.triggeredAt ? ` · ${formatRelativeTimeTR(a.triggeredAt)}` : ""}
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
                        className="rounded-lg p-1.5 text-zinc-400 hover:text-[#f6465d]"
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
        <div className="fw-card flex h-64 items-center justify-center text-xs text-zinc-400">
          Fiyat alarmları yükleniyor...
        </div>
      }
    >
      <AlertsContent />
    </Suspense>
  );
}
