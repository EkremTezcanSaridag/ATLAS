"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { LogIn, Terminal } from "lucide-react";
import { useApp } from "@/components/AppProvider";

export default function LoginPage() {
  const router = useRouter();
  const { setUser, loginAsDemo, pushToast } = useApp();

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, password }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error ?? "Giriş başarısız.");
        return;
      }
      setUser(data.user);
      pushToast({
        title: "Hoş Geldiniz",
        message: `${data.user.name} olarak oturum açtınız.`,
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
    <div className="mx-auto flex max-w-md flex-col justify-center py-10">
      <div className="fw-card p-6 sm:p-8">
        <div className="mb-6 text-center">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl border border-brand-400/40 bg-brand-600/20 shadow-brand">
            <LogIn className="h-6 w-6 text-brand-300" />
          </div>
          <h1 className="mt-4 text-2xl font-bold text-white">FinWick&apos;e Giriş Yap</h1>
          <p className="mt-1 text-xs text-zinc-400">
            Portföyünüz, fiyat alarmlarınız ve kayıtlı grafik çizimleriniz hesabınızla eşitlenir.
          </p>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="mb-1.5 block text-xs font-medium text-zinc-300">
              E-posta Adresi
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
            <label className="mb-1.5 block text-xs font-medium text-zinc-300">
              Şifre
            </label>
            <input
              type="password"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="••••••••"
              className="fw-input"
            />
          </div>

          {error ? (
            <div className="rounded-lg border border-[#f6465d]/40 bg-[#f6465d]/10 px-3.5 py-2.5 text-xs text-rose-300">
              {error}
            </div>
          ) : null}

          <button type="submit" disabled={loading} className="fw-btn-primary w-full">
            {loading ? "Giriş yapılıyor..." : "Giriş Yap"}
          </button>
        </form>

        <div className="my-5 flex items-center gap-3">
          <div className="h-px flex-1 bg-carbon-800" />
          <span className="text-[11px] text-zinc-500">veya hızlı inceleme</span>
          <div className="h-px flex-1 bg-carbon-800" />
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
          className="fw-btn-ghost w-full"
        >
          <Terminal className="h-4 w-4 text-brand-400" />
          <span>Demo Hesabıyla Giriş Yap (demo@finwick.app)</span>
        </button>

        <p className="mt-6 text-center text-xs text-zinc-400">
          Henüz hesabınız yok mu?{" "}
          <Link href="/kayit" className="font-semibold text-brand-400 hover:text-brand-300">
            Ücretsiz Kayıt Ol
          </Link>
        </p>
      </div>
    </div>
  );
}
