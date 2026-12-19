"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { UserPlus } from "lucide-react";
import { useApp } from "@/components/AppProvider";

export default function RegisterPage() {
  const router = useRouter();
  const { setUser, pushToast } = useApp();

  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const res = await fetch("/api/auth/register", {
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
        title: "Hesabınız Oluşturuldu",
        message: "Artık portföyünüzü, alarmlarınızı ve grafik çizimlerinizi kaydedebilirsiniz.",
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
            <UserPlus className="h-6 w-6 text-brand-300" />
          </div>
          <h1 className="mt-4 text-2xl font-bold text-white">Yeni Hesap Oluştur</h1>
          <p className="mt-1 text-xs text-zinc-400">
            Tüm piyasa verileri, çizim araçları, portföy ve fiyat alarmlarına ücretsiz erişin.
          </p>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="mb-1.5 block text-xs font-medium text-zinc-300">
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
              Şifre (en az 6 karakter)
            </label>
            <input
              type="password"
              required
              minLength={6}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="En az 6 karakter"
              className="fw-input"
            />
          </div>

          {error ? (
            <div className="rounded-lg border border-[#f6465d]/40 bg-[#f6465d]/10 px-3.5 py-2.5 text-xs text-rose-300">
              {error}
            </div>
          ) : null}

          <button type="submit" disabled={loading} className="fw-btn-primary w-full">
            {loading ? "Hesap oluşturuluyor..." : "Kayıt Ol ve Başla"}
          </button>
        </form>

        <p className="mt-6 text-center text-xs text-zinc-400">
          Zaten hesabınız var mı?{" "}
          <Link href="/giris" className="font-semibold text-brand-400 hover:text-brand-300">
            Giriş Yap
          </Link>
        </p>
      </div>
    </div>
  );
}
