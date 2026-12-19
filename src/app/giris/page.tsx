"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowRight, Check, Eye, EyeOff } from "lucide-react";
import { useApp } from "@/components/AppProvider";
import { formatPercent, formatPrice } from "@/lib/format";
import { apiFetch } from "@/lib/client-api";

const PREVIEW_SYMBOLS = ["GRAMALTIN", "BTCUSDT", "THYAO.IS", "NVDA"];

export default function LoginPage() {
  const router = useRouter();
  const { setUser, loginAsDemo, pushToast, quoteMap, currency } = useApp();

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [needsVerify, setNeedsVerify] = useState(false);
  const [otpCode, setOtpCode] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setNeedsVerify(false);
    setLoading(true);
    try {
      const res = await apiFetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, password }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error ?? "Giriş başarısız.");
        if (data.unconfirmed) setNeedsVerify(true);
        return;
      }
      setUser(data.user);
      pushToast({
        title: "Oturum Açıldı",
        message: `${data.user.name} olarak giriş yaptınız.`,
        variant: "success",
      });
      router.push("/portfoy");
      router.refresh();
    } catch {
      setError("Sunucuya bağlanılamadı.");
    } finally {
      setLoading(false);
    }
  };

  const handleVerifyInlineOtp = async () => {
    if (otpCode.trim().length < 6) return;
    setError(null);
    setLoading(true);
    try {
      const res = await apiFetch("/api/auth/verify-otp", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, token: otpCode.trim() }),
      });
      const data = await res.json();
      if (!res.ok || !data.user) {
        setError(data.error ?? "Doğrulama kodu geçersiz.");
        return;
      }
      setUser(data.user);
      pushToast({
        title: "E-posta Doğrulandı",
        message: `${data.user.name} olarak giriş yaptınız.`,
        variant: "success",
      });
      router.push("/portfoy");
      router.refresh();
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="mx-auto max-w-4xl py-6 sm:py-10">
      <div className="fw-card grid grid-cols-1 overflow-hidden md:grid-cols-12">
        {/* Left Editorial / Live Context Column */}
        <div className="flex flex-col justify-between border-b border-line bg-subtle p-6 md:col-span-5 md:border-b-0 md:border-r sm:p-8">
          <div>
            <p className="font-mono text-[11px] font-semibold uppercase tracking-wider text-accent">
              Hesap Erişimi
            </p>
            <h1 className="mt-2 text-xl font-bold tracking-tight text-ink">
              Çalışma alanınıza kaldığınız yerden devam edin
            </h1>
            <ul className="mt-4 space-y-2 text-xs text-ink-muted">
              {[
                "Grafik çizimleriniz (trend, destek/direnç, Fibonacci) hesabınızda saklanır",
                "Çoklu varlık portföyü ve kâr/zarar takibi canlı güncellenir",
                "Hedef fiyat alarmları tetiklendiğinde anlık bildirim alırsınız",
              ].map((line, i) => (
                <li key={i} className="flex items-start gap-2">
                  <Check className="mt-0.5 h-3.5 w-3.5 shrink-0 text-up" />
                  <span>{line}</span>
                </li>
              ))}
            </ul>
          </div>

          <div className="mt-6 border-t border-line pt-4">
            <p className="mb-2 font-mono text-[10px] uppercase tracking-wider text-ink-faint">
              Anlık Piyasa
            </p>
            <div className="space-y-1.5">
              {PREVIEW_SYMBOLS.map((sym) => {
                const q = quoteMap.get(sym);
                if (!q) return null;
                const p = currency === "TRY" ? q.priceTRY : q.priceUSD;
                const pos = q.changePct24h >= 0;
                return (
                  <div
                    key={sym}
                    className="flex items-center justify-between font-mono text-xs tabular-nums"
                  >
                    <span className="font-semibold text-ink">{q.shortCode}</span>
                    <div>
                      <span className="text-ink-muted">{formatPrice(p, currency, true)}</span>
                      <span className={`ml-2 ${pos ? "text-up" : "text-down"}`}>
                        {formatPercent(q.changePct24h)}
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>

        {/* Right Auth Form Column */}
        <div className="p-6 md:col-span-7 sm:p-8">
          <h2 className="text-lg font-bold text-ink">Giriş Yap</h2>
          <p className="mt-1 text-xs text-ink-muted">
            Kayıtlı e-posta ve şifrenizle giriş yapın veya hazır demo hesabını kullanın.
          </p>

          <form onSubmit={handleSubmit} className="mt-6 space-y-4">
            <div>
              <label className="mb-1.5 block text-xs font-medium text-ink-muted">
                E-posta
              </label>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="ornek@ogrenci.edu.tr"
                className="fw-input"
              />
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-medium text-ink-muted">
                Şifre
              </label>
              <div className="relative">
                <input
                  type={showPassword ? "text" : "password"}
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  className="fw-input pr-9"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((v) => !v)}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-ink-faint hover:text-ink"
                  aria-label={showPassword ? "Şifreyi gizle" : "Şifreyi göster"}
                >
                  {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
            </div>

            {error ? (
              <div className="rounded-md border border-down/40 bg-down-soft px-3 py-2 text-xs text-down">
                {error}
              </div>
            ) : null}

            {needsVerify ? (
              <div className="space-y-2.5 rounded-md border border-accent/50 bg-accent-soft/30 p-3">
                <p className="text-xs font-semibold text-ink">
                  E-postana gelen 6 haneli doğrulama kodunu gir:
                </p>
                <div className="flex gap-2">
                  <input
                    type="text"
                    inputMode="numeric"
                    maxLength={8}
                    value={otpCode}
                    onChange={(e) => setOtpCode(e.target.value.replace(/[^0-9]/g, ""))}
                    placeholder="000000"
                    className="fw-input flex-1 text-center font-mono text-sm font-bold tracking-[0.3em]"
                  />
                  <button
                    type="button"
                    disabled={loading || otpCode.length < 6}
                    onClick={() => void handleVerifyInlineOtp()}
                    className="fw-btn-primary shrink-0 px-3 py-1.5 text-xs"
                  >
                    Doğrula
                  </button>
                </div>
                <button
                  type="button"
                  onClick={async () => {
                    const r = await apiFetch("/api/auth/resend-otp", {
                      method: "POST",
                      headers: { "Content-Type": "application/json" },
                      body: JSON.stringify({ email }),
                    });
                    if (r.ok) {
                      pushToast({
                        title: "Doğrulama Kodu Tekrar Gönderildi",
                        message: "E-posta gelen kutunu ve Spam klasörünü kontrol et.",
                        variant: "info",
                      });
                    }
                  }}
                  className="text-[11px] font-semibold text-accent hover:underline"
                >
                  Kodu tekrar gönder →
                </button>
              </div>
            ) : null}

            <button type="submit" disabled={loading} className="fw-btn-primary w-full py-2.5">
              <span>{loading ? "Giriş yapılıyor..." : "Giriş Yap"}</span>
              <ArrowRight className="h-4 w-4" />
            </button>
          </form>

          <div className="my-5 flex items-center gap-3">
            <div className="h-px flex-1 bg-line" />
            <span className="font-mono text-[10px] uppercase text-ink-faint">veya</span>
            <div className="h-px flex-1 bg-line" />
          </div>

          <button
            type="button"
            onClick={async () => {
              setLoading(true);
              const ok = await loginAsDemo();
              setLoading(false);
              if (ok) {
                router.push("/portfoy");
                router.refresh();
              }
            }}
            disabled={loading}
            className="fw-btn-ghost w-full py-2.5"
          >
            Demo Hesabıyla Giriş Yap (demo@atlas.app)
          </button>

          <p className="mt-5 text-center text-xs text-ink-muted">
            Hesabınız yok mu?{" "}
            <Link href="/kayit" className="font-semibold text-accent hover:text-accent-hover">
              Kayıt Ol
            </Link>
          </p>
        </div>
      </div>
    </div>
  );
}
