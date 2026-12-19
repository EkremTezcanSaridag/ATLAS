"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  Database,
  KeyRound,
  RefreshCw,
  Server,
  Shield,
  Trash2,
} from "lucide-react";
import { useApp } from "@/components/AppProvider";
import { formatRelativeTimeTR } from "@/lib/format";
import { apiFetch } from "@/lib/client-api";

interface SystemStatusPayload {
  runtime: {
    nodeVersion: string;
    platform: string;
    uptimeSeconds: number;
    database: string;
    historyDepth: string;
  };
  marketFeed: {
    mode: string;
    trackedAssets: number;
    liveUpstreamAssets: number;
    fallbackAssets: number;
    lastFetchMs: number;
    cacheHits: number;
    cacheMisses: number;
    updatedAt: string;
  };
  databaseStats: {
    users: number;
    activeSessions: number;
    portfolioPositions: number;
    transactions: number;
    priceAlerts: number;
    savedDrawings: number;
    savingsGoals: number;
  };
}

interface SessionItem {
  id: string;
  tokenPrefix: string;
  isCurrent: boolean;
  createdAt: string;
  expiresAt: string;
}

export default function SettingsPage() {
  const { user, theme, toggleTheme, currency, setCurrency, pushToast } = useApp();

  const [status, setStatus] = useState<SystemStatusPayload | null>(null);
  const [loadingStatus, setLoadingStatus] = useState(true);
  const [sessions, setSessions] = useState<SessionItem[]>([]);

  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [pwLoading, setPwLoading] = useState(false);

  const loadAll = useCallback(async () => {
    setLoadingStatus(true);
    try {
      const [stRes, sessRes] = await Promise.all([
        apiFetch("/api/system/status", { cache: "no-store" }),
        user ? apiFetch("/api/auth/sessions", { cache: "no-store" }) : Promise.resolve(null),
      ]);
      if (stRes.ok) setStatus(await stRes.json());
      if (sessRes && sessRes.ok) {
        const d = await sessRes.json();
        setSessions(d.sessions ?? []);
      }
    } finally {
      setLoadingStatus(false);
    }
  }, [user]);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setPwLoading(true);
    try {
      const res = await apiFetch("/api/auth/password", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ currentPassword, newPassword }),
      });
      const data = await res.json();
      if (!res.ok) {
        pushToast({
          title: "Şifre Güncellenemedi",
          message: data.error ?? "Hata oluştu.",
          variant: "error",
        });
        return;
      }
      setCurrentPassword("");
      setNewPassword("");
      pushToast({
        title: "Şifre Güncellendi",
        message: "Yeni şifreniz scrypt ile tuzlanarak kaydedildi.",
        variant: "success",
      });
    } finally {
      setPwLoading(false);
    }
  };

  const handleRevokeSession = async (id?: string) => {
    await apiFetch(`/api/auth/sessions${id ? `?id=${encodeURIComponent(id)}` : ""}`, {
      method: "DELETE",
    });
    await loadAll();
    pushToast({
      title: "Oturumlar Güncellendi",
      message: id ? "Seçili oturum sonlandırıldı." : "Diğer tüm oturumlar kapatıldı.",
      variant: "info",
    });
  };

  const cacheTotal =
    (status?.marketFeed.cacheHits ?? 0) + (status?.marketFeed.cacheMisses ?? 0);
  const cacheHitPct =
    cacheTotal > 0 ? Math.round(((status?.marketFeed.cacheHits ?? 0) / cacheTotal) * 100) : 0;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-lg font-bold text-ink">Sistem Durumu & Hesap Ayarları</h1>
          <p className="text-xs text-ink-muted">
            Hibrit piyasa motoru teşhisi, Supabase PostgreSQL veritabanı istatistikleri ve oturum güvenliği.
          </p>
        </div>
        <button
          type="button"
          onClick={() => void loadAll()}
          className="fw-btn-ghost py-1.5 text-xs"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${loadingStatus ? "animate-spin text-accent" : ""}`} />
          <span>Durumu Yenile</span>
        </button>
      </div>

      {/* System & Market Feed Diagnostics */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        <section className="fw-card p-4 lg:col-span-7">
          <div className="flex items-center gap-2 border-b border-line pb-2.5">
            <Server className="h-4 w-4 text-accent" />
            <h2 className="text-sm font-bold text-ink">Hibrit Veri Motoru & Çalışma Zamanı</h2>
          </div>

          {status ? (
            <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-3">
              <div className="rounded-md border border-line bg-subtle p-3">
                <p className="font-mono text-[10px] text-ink-faint">VERİ MODU</p>
                <p className="mt-1 font-mono text-sm font-bold text-accent">
                  {status.marketFeed.mode}
                </p>
                <p className="mt-0.5 text-[10px] text-ink-faint">
                  {status.marketFeed.liveUpstreamAssets} canlı / {status.marketFeed.fallbackAssets} yedek
                </p>
              </div>
              <div className="rounded-md border border-line bg-subtle p-3">
                <p className="font-mono text-[10px] text-ink-faint">ÖNBELLEK İSABETİ</p>
                <p className="mt-1 font-mono text-sm font-bold text-up">%{cacheHitPct}</p>
                <p className="mt-0.5 font-mono text-[10px] text-ink-faint">
                  {status.marketFeed.cacheHits} hit / {status.marketFeed.cacheMisses} miss
                </p>
              </div>
              <div className="rounded-md border border-line bg-subtle p-3">
                <p className="font-mono text-[10px] text-ink-faint">SON API YANITI</p>
                <p className="mt-1 font-mono text-sm font-bold text-ink">
                  {status.marketFeed.lastFetchMs} ms
                </p>
                <p className="mt-0.5 text-[10px] text-ink-faint">
                  {status.marketFeed.trackedAssets} izlenen varlık
                </p>
              </div>
              <div className="rounded-md border border-line bg-subtle p-3 sm:col-span-2">
                <p className="font-mono text-[10px] text-ink-faint">TARİHSEL VERİ DERİNLİĞİ</p>
                <p className="mt-1 font-mono text-xs font-bold text-ink">
                  {status.runtime.historyDepth}
                </p>
              </div>
              <div className="rounded-md border border-line bg-subtle p-3">
                <p className="font-mono text-[10px] text-ink-faint">ÇALIŞMA ORTAMI</p>
                <p className="mt-1 font-mono text-xs font-bold text-ink">
                  {status.runtime.nodeVersion}
                </p>
              </div>
            </div>
          ) : (
            <p className="py-6 text-center text-xs text-ink-faint">Yükleniyor...</p>
          )}
        </section>

        {/* Supabase PostgreSQL Table Counts */}
        <section className="fw-card p-4 lg:col-span-5">
          <div className="flex items-center justify-between gap-2 border-b border-line pb-2.5">
            <div className="flex items-center gap-2">
              <Database className="h-4 w-4 text-accent" />
              <div>
                <h2 className="text-sm font-bold text-ink">Supabase PostgreSQL Kayıt Özeti</h2>
                {status ? (
                  <p className="font-mono text-[10px] text-up">{status.runtime.database}</p>
                ) : null}
              </div>
            </div>
          </div>

          {status ? (
            <div className="mt-3 divide-y divide-line font-mono text-xs">
              {[
                ["Kayıtlı Kullanıcı (User)", status.databaseStats.users],
                ["Aktif Oturum (Session)", status.databaseStats.activeSessions],
                ["Portföy Pozisyonu (PortfolioItem)", status.databaseStats.portfolioPositions],
                ["İşlem Geçmişi (Transaction)", status.databaseStats.transactions],
                ["Fiyat Alarmı (PriceAlert)", status.databaseStats.priceAlerts],
                ["Grafik Çizimi (ChartDrawing)", status.databaseStats.savedDrawings],
                ["Birikim Hedefi (SavingsGoal)", status.databaseStats.savingsGoals],
              ].map(([label, val]) => (
                <div key={String(label)} className="flex items-center justify-between py-2">
                  <span className="text-ink-muted">{label}</span>
                  <strong className="text-ink tabular-nums">{val}</strong>
                </div>
              ))}
            </div>
          ) : (
            <p className="py-6 text-center text-xs text-ink-faint">Yükleniyor...</p>
          )}
        </section>
      </div>

      {/* Preferences & Security */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        {/* UI Preferences + Password */}
        <section className="fw-card space-y-4 p-4 lg:col-span-5">
          <div className="flex items-center gap-2 border-b border-line pb-2.5">
            <KeyRound className="h-4 w-4 text-accent" />
            <h2 className="text-sm font-bold text-ink">Görünüm & Güvenlik</h2>
          </div>

          <div className="flex items-center justify-between rounded-md border border-line bg-subtle px-3 py-2.5 text-xs">
            <div>
              <p className="font-semibold text-ink">Arayüz Teması</p>
              <p className="text-[11px] text-ink-faint">Tüm sayfalar ve grafik canvas&apos;ı</p>
            </div>
            <button type="button" onClick={toggleTheme} className="fw-btn-ghost py-1 text-xs">
              {theme === "dark" ? "Koyu → Açık" : "Açık → Koyu"}
            </button>
          </div>

          <div className="flex items-center justify-between rounded-md border border-line bg-subtle px-3 py-2.5 text-xs">
            <div>
              <p className="font-semibold text-ink">Varsayılan Para Birimi</p>
              <p className="text-[11px] text-ink-faint">Tablolar, grafikler ve portföy</p>
            </div>
            <div className="flex rounded border border-line bg-panel p-0.5 font-mono text-[11px]">
              <button
                type="button"
                onClick={() => setCurrency("TRY")}
                className={`rounded px-2 py-0.5 ${currency === "TRY" ? "bg-accent text-white" : "text-ink-muted"}`}
              >
                TRY
              </button>
              <button
                type="button"
                onClick={() => setCurrency("USD")}
                className={`rounded px-2 py-0.5 ${currency === "USD" ? "bg-accent text-white" : "text-ink-muted"}`}
              >
                USD
              </button>
            </div>
          </div>

          {user ? (
            <form onSubmit={handleChangePassword} className="space-y-2.5 border-t border-line pt-3">
              <p className="text-xs font-bold text-ink">Şifre Değiştir ({user.email})</p>
              <input
                type="password"
                required
                value={currentPassword}
                onChange={(e) => setCurrentPassword(e.target.value)}
                placeholder="Mevcut şifre"
                className="fw-input py-1.5 text-xs"
              />
              <input
                type="password"
                required
                minLength={6}
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                placeholder="Yeni şifre (en az 6 karakter)"
                className="fw-input py-1.5 text-xs"
              />
              <button type="submit" disabled={pwLoading} className="fw-btn-primary w-full py-1.5 text-xs">
                {pwLoading ? "Güncelleniyor..." : "Şifreyi Güncelle"}
              </button>
            </form>
          ) : (
            <div className="rounded-md border border-line bg-subtle p-3 text-xs text-ink-muted">
              Şifre ve oturum yönetimi için{" "}
              <Link href="/giris" className="font-semibold text-accent">
                giriş yapın
              </Link>
              .
            </div>
          )}
        </section>

        {/* Active Sessions Table */}
        <section className="fw-card p-4 lg:col-span-7">
          <div className="flex items-center justify-between border-b border-line pb-2.5">
            <div className="flex items-center gap-2">
              <Shield className="h-4 w-4 text-accent" />
              <h2 className="text-sm font-bold text-ink">Aktif Oturumlar (HTTP-Only Session)</h2>
            </div>
            {user && sessions.length > 1 ? (
              <button
                type="button"
                onClick={() => void handleRevokeSession()}
                className="text-xs font-semibold text-down hover:underline"
              >
                Diğerlerini Sonlandır
              </button>
            ) : null}
          </div>

          {!user ? (
            <p className="py-10 text-center text-xs text-ink-faint">
              Aktif oturum kayıtlarını görmek için giriş yapın.
            </p>
          ) : sessions.length === 0 ? (
            <p className="py-10 text-center text-xs text-ink-faint">Oturum bulunamadı.</p>
          ) : (
            <div className="mt-3 divide-y divide-line">
              {sessions.map((s) => (
                <div key={s.id} className="flex items-center justify-between gap-2 py-2.5 text-xs">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="font-mono font-semibold text-ink">{s.tokenPrefix}</span>
                      {s.isCurrent ? (
                        <span className="rounded bg-up-soft px-1.5 py-0.5 font-mono text-[10px] font-bold text-up">
                          BU CİHAZ
                        </span>
                      ) : null}
                    </div>
                    <p className="mt-0.5 text-[11px] text-ink-faint">
                      Açılış: {formatRelativeTimeTR(s.createdAt)} · Bitiş:{" "}
                      {new Date(s.expiresAt).toLocaleDateString("tr-TR")}
                    </p>
                  </div>
                  {!s.isCurrent ? (
                    <button
                      type="button"
                      onClick={() => void handleRevokeSession(s.id)}
                      className="rounded border border-line p-1.5 text-ink-faint hover:border-down hover:text-down"
                      title="Oturumu sonlandır"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  ) : null}
                </div>
              ))}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
