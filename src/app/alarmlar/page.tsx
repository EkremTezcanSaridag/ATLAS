"use client";

import React, { Suspense, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import {
  Bell,
  CheckCircle2,
  Lock,
  RotateCcw,
  Trash2,
  Volume2,
  VolumeX,
  Zap,
} from "lucide-react";
import { useApp } from "@/components/AppProvider";
import { ASSET_CATALOG, CATEGORY_LABELS } from "@/lib/assets";
import { formatPercent, formatPrice, formatRelativeTimeTR } from "@/lib/format";
import { apiFetch } from "@/lib/client-api";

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
      const res = await apiFetch("/api/alerts", {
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
    const res = await apiFetch(`/api/alerts/${alertId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status: "TRIGGERED", triggeredPrice: target }),
    });
    if (res.ok) {
      await refreshAlerts();
      const msg = `${sym} hedef fiyatı (${formatPrice(target, cur)}) test simülasyonuyla tetiklendi.`;
      pushToast({
        title: `Fiyat Alarmı Tetiklendi · ${sym}`,
        message: msg,
        variant: "brand",
      });
      if (
        typeof window !== "undefined" &&
        "Notification" in window &&
        Notification.permission === "granted"
      ) {
        new Notification(`Atlas Alarm: ${sym}`, { body: msg });
      }
    }
  };

  const handleStatusChange = async (alertId: string, status: "ACTIVE" | "DISMISSED") => {
    await apiFetch(`/api/alerts/${alertId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status }),
    });
    await refreshAlerts();
  };

  const handleDelete = async (alertId: string) => {
    await apiFetch(`/api/alerts/${alertId}`, { method: "DELETE" });
    await refreshAlerts();
  };

  const requestDesktopNotifications = async () => {
    if (typeof window === "undefined" || !("Notification" in window)) return;
    const perm = await Notification.requestPermission();
    setNotifPerm(perm);
    if (perm === "granted") {
      pushToast({
        title: "Tarayıcı Bildirimleri Açık",
        message: "Alarmlar tetiklendiğinde masaüstü bildirimi alacaksınız.",
        variant: "success",
      });
    }
  };

  if (!user) {
    return (
      <div className="mx-auto max-w-lg py-10">
        <div className="fw-card p-7 text-center">
          <Lock className="mx-auto h-7 w-7 text-accent" />
          <h1 className="mt-3 text-xl font-bold text-ink">Fiyat Alarmları</h1>
          <p className="mt-1.5 text-xs leading-relaxed text-ink-muted">
            Hedef fiyat alarmları oluşturmak ve canlı tetiklenmesini takip etmek için giriş yapın.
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
              Demo Hesabıyla Dene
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
    <div className="space-y-4">
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-lg font-bold text-ink">Fiyat Alarmları</h1>
          <p className="text-xs text-ink-muted">
            Hedef eşik geçildiğinde uygulama içi bildirim, ses ve masaüstü uyarısı üretilir.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setSoundEnabled(!soundEnabled)}
            className="fw-btn-ghost py-1.5 text-xs"
          >
            {soundEnabled ? (
              <Volume2 className="h-3.5 w-3.5 text-up" />
            ) : (
              <VolumeX className="h-3.5 w-3.5 text-ink-faint" />
            )}
            <span>Ses: {soundEnabled ? "Açık" : "Kapalı"}</span>
          </button>

          {notifPerm !== "granted" ? (
            <button
              type="button"
              onClick={() => void requestDesktopNotifications()}
              className="fw-btn-ghost py-1.5 text-xs"
            >
              <Bell className="h-3.5 w-3.5 text-accent" />
              <span>Masaüstü Bildirimi</span>
            </button>
          ) : (
            <span className="inline-flex items-center gap-1.5 rounded-md bg-up-soft px-2.5 py-1.5 text-xs font-semibold text-up">
              <CheckCircle2 className="h-3.5 w-3.5" />
              Bildirimler Açık
            </span>
          )}
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-12">
        {/* Create Form */}
        <form onSubmit={handleCreateAlert} className="fw-card h-fit p-4 xl:col-span-4">
          <h2 className="border-b border-line pb-2.5 text-sm font-bold text-ink">
            Yeni Alarm Kur
          </h2>

          <div className="mt-3 space-y-3">
            <div>
              <label className="mb-1 block text-xs text-ink-muted">Varlık</label>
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
              {selectedQuote ? (
                <p className="mt-1 font-mono text-[11px] text-ink-muted">
                  Güncel:{" "}
                  <strong className="text-ink">
                    {formatPrice(currentSelectedPrice, alertCurrency)}
                  </strong>
                </p>
              ) : null}
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label className="mb-1 block text-xs text-ink-muted">Koşul</label>
                <select
                  value={condition}
                  onChange={(e) => setCondition(e.target.value as "ABOVE" | "BELOW")}
                  className="fw-input text-xs"
                >
                  <option value="ABOVE">Üzerine (&ge;)</option>
                  <option value="BELOW">Altına (&le;)</option>
                </select>
              </div>
              <div>
                <label className="mb-1 block text-xs text-ink-muted">Birim</label>
                <select
                  value={alertCurrency}
                  onChange={(e) => setAlertCurrency(e.target.value as "TRY" | "USD")}
                  className="fw-input text-xs"
                >
                  <option value="TRY">₺ TRY</option>
                  <option value="USD">$ USD</option>
                </select>
              </div>
            </div>

            <div>
              <label className="mb-1 block text-xs text-ink-muted">
                Hedef Fiyat ({alertCurrency})
              </label>
              <input
                type="number"
                step="any"
                min="0"
                required
                value={targetPrice}
                onChange={(e) => setTargetPrice(e.target.value)}
                className="fw-input font-mono text-xs"
              />
              <div className="mt-1.5 flex gap-1.5">
                {[-5, -2, 2, 5].map((pct) => (
                  <button
                    key={pct}
                    type="button"
                    onClick={() => applyPresetOffset(pct)}
                    className="flex-1 rounded border border-line bg-subtle py-1 font-mono text-[10px] text-ink-muted hover:border-line-strong hover:text-ink"
                  >
                    {pct > 0 ? `+${pct}%` : `${pct}%`}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label className="mb-1 block text-xs text-ink-muted">Not</label>
              <input
                type="text"
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder="Örn. Destek kırılımı"
                className="fw-input text-xs"
              />
            </div>

            <button type="submit" disabled={submitting} className="fw-btn-primary w-full">
              {submitting ? "Oluşturuluyor..." : "Alarm Oluştur"}
            </button>
          </div>
        </form>

        {/* Active + Triggered Lists */}
        <div className="space-y-4 xl:col-span-8">
          <div className="fw-card p-4">
            <div className="flex items-center justify-between border-b border-line pb-2.5">
              <h2 className="text-sm font-bold text-ink">
                Aktif Alarmlar ({activeAlerts.length})
              </h2>
              <span className="font-mono text-[10px] font-semibold text-up">● İZLENİYOR</span>
            </div>

            <div className="mt-3 divide-y divide-line">
              {activeAlerts.length === 0 ? (
                <p className="py-8 text-center text-xs text-ink-faint">
                  Aktif alarm yok. Soldaki formdan yeni alarm kurabilirsiniz.
                </p>
              ) : (
                activeAlerts.map((a) => {
                  const q = quoteMap.get(a.symbol);
                  const liveP = q ? (a.currency === "TRY" ? q.priceTRY : q.priceUSD) : 0;
                  const diffPct = liveP > 0 ? ((a.targetPrice - liveP) / liveP) * 100 : 0;

                  return (
                    <div
                      key={a.id}
                      className="flex flex-col justify-between gap-3 py-3 sm:flex-row sm:items-center"
                    >
                      <div>
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-sm font-bold text-ink">{a.assetName}</span>
                          <span className="font-mono text-xs text-ink-faint">{a.symbol}</span>
                          <span
                            className={`rounded px-1.5 py-0.5 font-mono text-[10px] font-bold ${
                              a.condition === "ABOVE"
                                ? "bg-up-soft text-up"
                                : "bg-down-soft text-down"
                            }`}
                          >
                            {a.condition === "ABOVE" ? "≥ Üzerine" : "≤ Altına"}
                          </span>
                        </div>
                        <div className="mt-1 flex flex-wrap items-center gap-2 font-mono text-xs text-ink-muted">
                          <span>
                            Hedef:{" "}
                            <strong className="text-ink">
                              {formatPrice(a.targetPrice, a.currency)}
                            </strong>
                          </span>
                          {liveP > 0 ? (
                            <>
                              <span>·</span>
                              <span>
                                Güncel: {formatPrice(liveP, a.currency)} ({formatPercent(diffPct)})
                              </span>
                            </>
                          ) : null}
                        </div>
                        {a.note ? (
                          <p className="mt-0.5 text-[11px] text-ink-faint">{a.note}</p>
                        ) : null}
                      </div>

                      <div className="flex shrink-0 items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() =>
                            void handleSimulateTrigger(a.id, a.symbol, a.targetPrice, a.currency)
                          }
                          className="fw-btn-ghost px-2.5 py-1.5 text-xs"
                          title="Sunum / test için tetikle"
                        >
                          <Zap className="h-3.5 w-3.5 text-accent" />
                          <span>Test Et</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleDelete(a.id)}
                          className="rounded-md border border-line bg-subtle p-1.5 text-ink-faint hover:border-down/60 hover:text-down"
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

          <div className="fw-card p-4">
            <h2 className="border-b border-line pb-2.5 text-sm font-bold text-ink">
              Tetiklenen Alarmlar ({triggeredAlerts.length})
            </h2>

            <div className="mt-3 divide-y divide-line">
              {triggeredAlerts.length === 0 ? (
                <p className="py-4 text-xs text-ink-faint">Henüz tetiklenen alarm yok.</p>
              ) : (
                triggeredAlerts.map((a) => (
                  <div
                    key={a.id}
                    className="flex flex-col justify-between gap-2 py-3 sm:flex-row sm:items-center"
                  >
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="rounded bg-accent-soft px-1.5 py-0.5 font-mono text-[10px] font-bold text-accent">
                          TETİKLENDİ
                        </span>
                        <span className="text-xs font-bold text-ink">{a.assetName}</span>
                        <span className="font-mono text-xs font-semibold text-ink">
                          {formatPrice(a.triggeredPrice ?? a.targetPrice, a.currency)}
                        </span>
                      </div>
                      <p className="mt-1 text-[11px] text-ink-faint">
                        Hedef: {formatPrice(a.targetPrice, a.currency)}
                        {a.triggeredAt ? ` · ${formatRelativeTimeTR(a.triggeredAt)}` : ""}
                      </p>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => void handleStatusChange(a.id, "ACTIVE")}
                        className="fw-btn-ghost px-2.5 py-1.5 text-xs"
                      >
                        <RotateCcw className="h-3.5 w-3.5" />
                        <span>Yeniden Kur</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleDelete(a.id)}
                        className="rounded p-1.5 text-ink-faint hover:text-down"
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
        <div className="fw-card flex h-64 items-center justify-center text-xs text-ink-muted">
          Fiyat alarmları yükleniyor...
        </div>
      }
    >
      <AlertsContent />
    </Suspense>
  );
}
