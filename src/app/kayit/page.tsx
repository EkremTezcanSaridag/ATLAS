"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowLeft,
  ArrowRight,
  Check,
  Eye,
  EyeOff,
  MailCheck,
  RefreshCw,
  ShieldCheck,
} from "lucide-react";
import { useApp } from "@/components/AppProvider";
import { apiFetch } from "@/lib/client-api";

export default function RegisterPage() {
  const router = useRouter();
  const { setUser, pushToast } = useApp();

  const [step, setStep] = useState<"FORM" | "VERIFY">("FORM");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);

  const [otpCode, setOtpCode] = useState("");
  const [showOtpBox, setShowOtpBox] = useState(false);
  const [resendCooldown, setResendCooldown] = useState(0);
  const [resending, setResending] = useState(false);

  const [error, setError] = useState<string | null>(null);
  const [infoMsg, setInfoMsg] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (resendCooldown <= 0) return;
    const t = setTimeout(() => setResendCooldown((v) => v - 1), 1000);
    return () => clearTimeout(t);
  }, [resendCooldown]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setInfoMsg(null);
    setLoading(true);
    try {
      const res = await apiFetch("/api/auth/register", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name, email, password }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error ?? "Kayıt oluşturulamadı.");
        return;
      }

      if (data.needsVerification) {
        setStep("VERIFY");
        setResendCooldown(60);
        setInfoMsg(
          `${email.trim().toLowerCase()} adresine doğrulama bağlantısı gönderildi.`
        );
        pushToast({
          title: "Doğrulama E-postası Gönderildi",
          message: "Maildeki 'Confirm email address' linkine tıkla (Spam klasörünü de kontrol et).",
          variant: "info",
        });
        return;
      }

      if (data.user) {
        setUser(data.user);
        pushToast({
          title: "Hesap Oluşturuldu",
          message: "Portföy, alarm ve grafik çizim özelliklerine erişebilirsiniz.",
          variant: "success",
        });
        router.push("/portfoy");
        router.refresh();
      }
    } catch {
      setError("Sunucuya bağlanılamadı.");
    } finally {
      setLoading(false);
    }
  };

  const handleCheckConfirmedLogin = async () => {
    setError(null);
    setLoading(true);
    try {
      const res = await apiFetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, password }),
      });
      const data = await res.json();
      if (!res.ok || !data.user) {
        setError(
          data.unconfirmed
            ? "E-postan henüz onaylanmamış görünüyor. Gelen kutundaki 'Confirm email address' linkine tıklayıp tekrar dene."
            : data.error ?? "Giriş yapılamadı."
        );
        return;
      }
      setUser(data.user);
      pushToast({
        title: "E-posta Doğrulandı",
        message: `Hoş geldin ${data.user.name}! Hesabın aktif edildi.`,
        variant: "success",
      });
      router.push("/portfoy");
      router.refresh();
    } catch {
      setError("Bağlantı hatası oluştu.");
    } finally {
      setLoading(false);
    }
  };

  const handleVerifyOtp = async (e: React.FormEvent) => {
    e.preventDefault();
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
        message: `Hoş geldin ${data.user.name}! Hesabın bulut veritabanında aktif edildi.`,
        variant: "success",
      });
      router.push("/portfoy");
      router.refresh();
    } catch {
      setError("Doğrulama sırasında bağlantı hatası oluştu.");
    } finally {
      setLoading(false);
    }
  };

  const handleResend = async () => {
    if (resendCooldown > 0 || resending) return;
    setResending(true);
    setError(null);
    try {
      const res = await apiFetch("/api/auth/resend-otp", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error ?? "Kod tekrar gönderilemedi.");
        return;
      }
      setResendCooldown(60);
      setInfoMsg("Yeni doğrulama e-postası tekrar gönderildi.");
      pushToast({
        title: "Kod Tekrar Gönderildi",
        message: "Gelen kutunuzu ve Spam klasörünüzü kontrol edin.",
        variant: "info",
      });
    } finally {
      setResending(false);
    }
  };

  return (
    <div className="mx-auto max-w-4xl py-6 sm:py-10">
      <div className="fw-card grid grid-cols-1 overflow-hidden md:grid-cols-12">
        <div className="flex flex-col justify-between border-b border-line bg-subtle p-6 md:col-span-5 md:border-b-0 md:border-r sm:p-8">
          <div>
            <p className="font-mono text-[11px] font-semibold uppercase tracking-wider text-accent">
              Yeni Üyelik · Bulut Hesap
            </p>
            <h1 className="mt-2 text-xl font-bold tracking-tight text-ink">
              Kişisel piyasa ve portföy masanızı kurun
            </h1>
            <ul className="mt-4 space-y-2 text-xs text-ink-muted">
              {[
                "416 varlık: Altın, kripto, BIST, ETF, TEFAS ve global hisseler",
                "E-posta doğrulamalı güvenli Supabase PostgreSQL bulut hesap",
                "Sınırsız grafik çizimi, portföy ve hedef fiyat alarmları",
                "Her cihazdan aynı hesapla kalıcı veri senkronizasyonu",
              ].map((line, i) => (
                <li key={i} className="flex items-start gap-2">
                  <Check className="mt-0.5 h-3.5 w-3.5 shrink-0 text-up" />
                  <span>{line}</span>
                </li>
              ))}
            </ul>
          </div>
          <div className="mt-6 flex items-center gap-2 rounded-md border border-line bg-panel px-3 py-2 text-[11px] text-ink-muted">
            <ShieldCheck className="h-4 w-4 shrink-0 text-up" />
            <span>Verileriniz Row-Level Security (RLS) korumalı PostgreSQL&apos;de saklanır.</span>
          </div>
        </div>

        <div className="p-6 md:col-span-7 sm:p-8">
          {step === "FORM" ? (
            <>
              <h2 className="text-lg font-bold text-ink">Kayıt Ol</h2>
              <p className="mt-1 text-xs text-ink-muted">
                Bilgilerinizi girin, e-postanıza gelecek doğrulama koduyla hesabınızı anında aktif edin.
              </p>

              <form onSubmit={handleSubmit} className="mt-6 space-y-4">
                <div>
                  <label className="mb-1.5 block text-xs font-medium text-ink-muted">
                    Ad Soyad
                  </label>
                  <input
                    type="text"
                    required
                    minLength={2}
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="Örn. Ekrem Tezcan"
                    className="fw-input"
                  />
                </div>

                <div>
                  <label className="mb-1.5 block text-xs font-medium text-ink-muted">
                    E-posta
                  </label>
                  <input
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="ornek@gmail.com"
                    className="fw-input"
                  />
                </div>

                <div>
                  <label className="mb-1.5 block text-xs font-medium text-ink-muted">
                    Şifre (en az 6 karakter)
                  </label>
                  <div className="relative">
                    <input
                      type={showPassword ? "text" : "password"}
                      required
                      minLength={6}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="En az 6 karakter"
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

                <button type="submit" disabled={loading} className="fw-btn-primary w-full py-2.5">
                  <span>{loading ? "Doğrulama gönderiliyor..." : "Hesap Oluştur & E-posta Doğrula"}</span>
                  <ArrowRight className="h-4 w-4" />
                </button>
              </form>

              <p className="mt-5 text-center text-xs text-ink-muted">
                Zaten hesabınız var mı?{" "}
                <Link href="/giris" className="font-semibold text-accent hover:text-accent-hover">
                  Giriş Yap
                </Link>
              </p>
            </>
          ) : (
            <>
              <button
                type="button"
                onClick={() => {
                  setStep("FORM");
                  setError(null);
                  setOtpCode("");
                }}
                className="inline-flex items-center gap-1 text-xs font-semibold text-ink-muted hover:text-ink"
              >
                <ArrowLeft className="h-3.5 w-3.5" />
                <span>Bilgileri Düzenle</span>
              </button>

              <div className="mt-4 flex items-center gap-3">
                <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-accent-soft text-accent">
                  <MailCheck className="h-5 w-5" />
                </div>
                <div>
                  <h2 className="text-lg font-bold text-ink">E-posta Doğrulama</h2>
                  <p className="font-mono text-xs text-accent">{email.trim().toLowerCase()}</p>
                </div>
              </div>

              <p className="mt-3 text-xs leading-relaxed text-ink-muted">
                E-postana gönderilen <strong>&ldquo;Confirm email address&rdquo;</strong> bağlantısına
                tıkla. Onayladığında otomatik olarak oturumun açılır — istersen telefonundan
                onaylayıp aşağıdaki butona basarak bu ekranda devam edebilirsin. (Gelen kutusunda
                göremezsen <strong>Spam / Gereksiz</strong> klasörünü kontrol et.)
              </p>

              {infoMsg ? (
                <div className="mt-3 rounded-md border border-up/40 bg-up-soft px-3 py-2 text-xs text-up">
                  {infoMsg}
                </div>
              ) : null}

              {error ? (
                <div className="mt-3 rounded-md border border-down/40 bg-down-soft px-3 py-2 text-xs text-down">
                  {error}
                </div>
              ) : null}

              <div className="mt-5 space-y-2.5">
                <button
                  type="button"
                  disabled={loading}
                  onClick={() => void handleCheckConfirmedLogin()}
                  className="fw-btn-primary w-full py-2.5"
                >
                  <span>{loading ? "Kontrol ediliyor..." : "E-postamı Onayladım, Giriş Yap"}</span>
                  <ArrowRight className="h-4 w-4" />
                </button>

                <button
                  type="button"
                  onClick={() => setShowOtpBox((v) => !v)}
                  className="w-full py-1 text-center text-[11px] font-medium text-ink-faint hover:text-ink"
                >
                  {showOtpBox ? "Kod alanını gizle" : "6 haneli doğrulama kodun varsa buraya gir"}
                </button>

                {showOtpBox ? (
                  <form onSubmit={handleVerifyOtp} className="flex gap-2 pt-1">
                    <input
                      type="text"
                      inputMode="numeric"
                      autoComplete="one-time-code"
                      required
                      minLength={6}
                      maxLength={8}
                      value={otpCode}
                      onChange={(e) => setOtpCode(e.target.value.replace(/[^0-9]/g, ""))}
                      placeholder="000000"
                      className="fw-input flex-1 text-center font-mono text-base font-bold tracking-[0.35em]"
                    />
                    <button
                      type="submit"
                      disabled={loading || otpCode.length < 6}
                      className="fw-btn-ghost shrink-0 px-3 text-xs font-semibold"
                    >
                      Doğrula
                    </button>
                  </form>
                ) : null}
              </div>

              <div className="mt-4 flex items-center justify-between border-t border-line pt-4 text-xs">
                <span className="text-ink-faint">E-posta gelmedi mi?</span>
                <button
                  type="button"
                  onClick={() => void handleResend()}
                  disabled={resendCooldown > 0 || resending}
                  className="inline-flex items-center gap-1.5 font-semibold text-accent hover:text-accent-hover disabled:opacity-50"
                >
                  <RefreshCw className={`h-3.5 w-3.5 ${resending ? "animate-spin" : ""}`} />
                  <span>
                    {resendCooldown > 0 ? `Tekrar Gönder (${resendCooldown}s)` : "Maili Tekrar Gönder"}
                  </span>
                </button>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
