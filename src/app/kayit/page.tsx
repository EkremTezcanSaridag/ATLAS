"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowRight, Check, Eye, EyeOff } from "lucide-react";
import { useApp } from "@/components/AppProvider";
import { apiFetch } from "@/lib/client-api";

export default function RegisterPage() {
  const router = useRouter();
  const { setUser, pushToast } = useApp();

  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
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
      setUser(data.user);
      pushToast({
        title: "Hesap Oluşturuldu",
        message: "Portföy, alarm ve grafik çizim özelliklerine erişebilirsiniz.",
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

  return (
    <div className="mx-auto max-w-4xl py-6 sm:py-10">
      <div className="fw-card grid grid-cols-1 overflow-hidden md:grid-cols-12">
        <div className="flex flex-col justify-between border-b border-line bg-subtle p-6 md:col-span-5 md:border-b-0 md:border-r sm:p-8">
          <div>
            <p className="font-mono text-[11px] font-semibold uppercase tracking-wider text-accent">
              Yeni Üyelik
            </p>
            <h1 className="mt-2 text-xl font-bold tracking-tight text-ink">
              Kişisel piyasa ve portföy masanızı kurun
            </h1>
            <ul className="mt-4 space-y-2 text-xs text-ink-muted">
              {[
                "Altın, gümüş, kripto, BIST, ETF ve global hisseler tek panelde",
                "Sınırsız grafik çizimi (Trend, Fibonacci, Bölge, Yatay Seviye)",
                "Gerçek zamanlı tetiklenen hedef fiyat alarmları",
                "Kalıcı kişisel oturum, portföy ve izleme listesi saklama",
              ].map((line, i) => (
                <li key={i} className="flex items-start gap-2">
                  <Check className="mt-0.5 h-3.5 w-3.5 shrink-0 text-up" />
                  <span>{line}</span>
                </li>
              ))}
            </ul>
          </div>
          <p className="mt-6 text-[11px] text-ink-faint">
            Ücretsiz hesap oluşturduğunuzda varsayılan izleme listeniz otomatik tanımlanır.
          </p>
        </div>

        <div className="p-6 md:col-span-7 sm:p-8">
          <h2 className="text-lg font-bold text-ink">Kayıt Ol</h2>
          <p className="mt-1 text-xs text-ink-muted">
            Birkaç saniye içinde kişisel Atlas hesabınızı oluşturun.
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
                placeholder="ornek@ogrenci.edu.tr"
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
              <span>{loading ? "Hesap oluşturuluyor..." : "Hesap Oluştur"}</span>
              <ArrowRight className="h-4 w-4" />
            </button>
          </form>

          <p className="mt-5 text-center text-xs text-ink-muted">
            Zaten hesabınız var mı?{" "}
            <Link href="/giris" className="font-semibold text-accent hover:text-accent-hover">
              Giriş Yap
            </Link>
          </p>
        </div>
      </div>
    </div>
  );
}
