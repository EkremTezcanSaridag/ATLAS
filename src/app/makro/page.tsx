"use client";

import React, { useEffect, useMemo, useState } from "react";
import {
  Calendar,
  ExternalLink,
  Globe2,
  Newspaper,
  RefreshCw,
  Search,
  Sparkles,
  TrendingDown,
  TrendingUp,
} from "lucide-react";
import type {
  MacroOverviewResponse,
  NewsCategory,
  NewsSentiment,
} from "@/lib/macro-news";
import { formatRelativeTimeTR } from "@/lib/format";

const NEWS_TABS: Array<{ id: "ALL" | NewsCategory; label: string }> = [
  { id: "ALL", label: "Tümü" },
  { id: "MAKRO", label: "Makro & Faiz" },
  { id: "ALTIN", label: "Altın & Emtia" },
  { id: "KRIPTO", label: "Kripto" },
  { id: "BORSA", label: "Borsa & Hisseler" },
];

const SENTIMENT_STYLE: Record<NewsSentiment, { label: string; cls: string }> = {
  POZITIF: {
    label: "Pozitif",
    cls: "border-emerald-500/40 bg-emerald-500/10 text-emerald-300",
  },
  NOTR: {
    label: "Nötr",
    cls: "border-slate-600/50 bg-slate-700/20 text-slate-300",
  },
  TEMKINLI: {
    label: "Temkinli",
    cls: "border-amber-500/40 bg-amber-500/10 text-amber-300",
  },
};

export default function MacroNewsPage() {
  const [data, setData] = useState<MacroOverviewResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [regionFilter, setRegionFilter] = useState<"ALL" | "TR" | "US" | "GLOBAL">("ALL");
  const [newsTab, setNewsTab] = useState<"ALL" | NewsCategory>("ALL");
  const [newsQuery, setNewsQuery] = useState("");

  const fetchMacro = async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/macro", { cache: "no-store" });
      if (res.ok) {
        const json = (await res.json()) as MacroOverviewResponse;
        setData(json);
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void fetchMacro();
  }, []);

  const filteredIndicators = useMemo(() => {
    if (!data) return [];
    if (regionFilter === "ALL") return data.indicators;
    return data.indicators.filter((i) => i.region === regionFilter);
  }, [data, regionFilter]);

  const filteredNews = useMemo(() => {
    if (!data) return [];
    const q = newsQuery.trim().toLowerCase();
    return data.news.filter((item) => {
      if (newsTab !== "ALL" && item.category !== newsTab) return false;
      if (!q) return true;
      return (
        item.title.toLowerCase().includes(q) ||
        item.summary.toLowerCase().includes(q) ||
        item.source.toLowerCase().includes(q)
      );
    });
  }, [data, newsTab, newsQuery]);

  return (
    <div className="space-y-6">
      {/* Header & Daily Briefing */}
      <section className="fw-card p-5 sm:p-6">
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-start">
          <div>
            <div className="inline-flex items-center gap-2 rounded-full border border-gold-400/35 bg-gold-400/10 px-3 py-1 text-[11px] font-semibold text-gold-300">
              <Globe2 className="h-3.5 w-3.5" />
              <span>Günlük Makro Ekonomi, Merkez Bankaları & Haber Akışı</span>
            </div>
            <h1 className="mt-2.5 text-2xl font-bold text-white">
              Makro Göstergeler ve Piyasa Haberleri
            </h1>
            <p className="mt-1 text-xs text-slate-400">
              TCMB, Fed, enflasyon, dolar endeksi ve güncel finans haberlerini tek akışta izleyin.
            </p>
          </div>
          <button
            type="button"
            onClick={() => void fetchMacro()}
            className="fw-btn-ghost shrink-0 text-xs"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin text-gold-400" : ""}`} />
            <span>Verileri Yenile</span>
          </button>
        </div>

        {data ? (
          <div className="mt-5 rounded-xl border border-gold-400/30 bg-navy-950/80 p-4">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-gold-300">
                <Sparkles className="h-4 w-4" />
                <span>{data.dailyBriefing.headline}</span>
              </div>
              <span className="text-[11px] text-slate-500">
                {data.rssLiveCount > 0
                  ? `${data.rssLiveCount} canlı RSS haberi bağlı`
                  : "Hibrit kürasyon akışı"}
              </span>
            </div>
            <ul className="mt-2.5 space-y-1.5 text-xs leading-relaxed text-slate-200">
              {data.dailyBriefing.bullets.map((b, idx) => (
                <li key={idx} className="flex items-start gap-2">
                  <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-gold-400" />
                  <span>{b}</span>
                </li>
              ))}
            </ul>
          </div>
        ) : null}
      </section>

      {/* Macro Indicators Grid */}
      <section className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-lg font-bold text-white">Temel Makro Göstergeler</h2>
          <div className="flex items-center gap-1.5 text-xs">
            {(
              [
                { id: "ALL", label: "Tümü" },
                { id: "TR", label: "Türkiye" },
                { id: "US", label: "ABD" },
                { id: "GLOBAL", label: "Global" },
              ] as const
            ).map((r) => (
              <button
                key={r.id}
                type="button"
                onClick={() => setRegionFilter(r.id)}
                className={`rounded-full px-3 py-1 font-semibold transition ${
                  regionFilter === r.id
                    ? "bg-gold-400 text-navy-950"
                    : "border border-navy-700 bg-navy-900 text-slate-300 hover:text-gold-300"
                }`}
              >
                {r.label}
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-4">
          {filteredIndicators.map((ind) => (
            <div key={ind.id} className="fw-card-hover p-4">
              <div className="flex items-start justify-between gap-2">
                <p className="text-xs font-semibold text-slate-400">{ind.title}</p>
                <span className="rounded-md border border-navy-700 bg-navy-950 px-1.5 py-0.5 text-[10px] font-bold text-slate-400">
                  {ind.region}
                </span>
              </div>
              <p className="mt-2 font-mono text-2xl font-bold text-white tabular-nums">
                {ind.value}
              </p>
              <div className="mt-1.5 flex items-center justify-between text-[11px]">
                <span
                  className={`inline-flex items-center gap-1 font-semibold ${
                    ind.trend === "UP"
                      ? "text-emerald-400"
                      : ind.trend === "DOWN"
                        ? "text-rose-400"
                        : "text-gold-300"
                  }`}
                >
                  {ind.trend === "UP" ? (
                    <TrendingUp className="h-3 w-3" />
                  ) : ind.trend === "DOWN" ? (
                    <TrendingDown className="h-3 w-3" />
                  ) : null}
                  {ind.changeLabel}
                </span>
                <span className="text-slate-500">{ind.source}</span>
              </div>
              <p className="mt-2 text-[11px] leading-relaxed text-slate-400">
                {ind.description}
              </p>
            </div>
          ))}
        </div>
      </section>

      {/* Bottom Split: News Feed + Economic Calendar */}
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
        {/* Left: News Feed */}
        <section className="fw-card p-5 xl:col-span-7">
          <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
            <div className="flex items-center gap-2">
              <Newspaper className="h-5 w-5 text-gold-400" />
              <h2 className="text-lg font-bold text-white">Finans & Piyasa Haberleri</h2>
            </div>
            <div className="relative sm:w-56">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-500" />
              <input
                type="text"
                value={newsQuery}
                onChange={(e) => setNewsQuery(e.target.value)}
                placeholder="Haberlerde ara..."
                className="fw-input py-1.5 pl-8 text-xs"
              />
            </div>
          </div>

          <div className="mt-3.5 flex flex-wrap gap-1.5">
            {NEWS_TABS.map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setNewsTab(tab.id)}
                className={`rounded-full px-3 py-1 text-xs font-semibold transition ${
                  newsTab === tab.id
                    ? "bg-gold-400 text-navy-950"
                    : "border border-navy-700 bg-navy-950 text-slate-300 hover:text-gold-300"
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <div className="mt-4 space-y-3">
            {filteredNews.length === 0 ? (
              <p className="py-10 text-center text-xs text-slate-500">
                Seçilen filtreye uygun haber bulunamadı.
              </p>
            ) : (
              filteredNews.map((item) => {
                const sent = SENTIMENT_STYLE[item.sentiment];
                return (
                  <article
                    key={item.id}
                    className="rounded-xl border border-navy-800 bg-navy-950/75 p-4 transition hover:border-gold-500/45"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                      <div className="flex items-center gap-2">
                        <span className="rounded-md bg-navy-800 px-2 py-0.5 font-semibold text-gold-300">
                          {item.category}
                        </span>
                        <span className={`rounded-md border px-2 py-0.5 font-semibold ${sent.cls}`}>
                          {sent.label}
                        </span>
                        {item.isLiveRss ? (
                          <span className="text-[10px] font-semibold text-emerald-400">
                            • Canlı RSS
                          </span>
                        ) : null}
                      </div>
                      <span className="text-slate-500">
                        {item.source} • {formatRelativeTimeTR(item.publishedAt)}
                      </span>
                    </div>

                    <h3 className="mt-2 text-sm font-bold leading-snug text-white">
                      {item.title}
                    </h3>
                    <p className="mt-1.5 text-xs leading-relaxed text-slate-400">
                      {item.summary}
                    </p>

                    {item.url && item.url !== "#" ? (
                      <a
                        href={item.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="mt-2.5 inline-flex items-center gap-1 text-xs font-semibold text-gold-400 hover:text-gold-300"
                      >
                        <span>Kaynağa Git</span>
                        <ExternalLink className="h-3 w-3" />
                      </a>
                    ) : null}
                  </article>
                );
              })
            )}
          </div>
        </section>

        {/* Right: Economic Calendar */}
        <section className="fw-card p-5 xl:col-span-5">
          <div className="flex items-center gap-2">
            <Calendar className="h-5 w-5 text-gold-400" />
            <h2 className="text-lg font-bold text-white">Ekonomik Takvim</h2>
          </div>
          <p className="mt-1 text-xs text-slate-400">
            Altın, döviz, kripto ve borsa volatilitesini etkileyen yaklaşan veri açıklamaları.
          </p>

          <div className="mt-4 space-y-2.5">
            {(data?.calendar ?? []).map((ev) => (
              <div
                key={ev.id}
                className="rounded-xl border border-navy-800 bg-navy-950/80 p-3.5"
              >
                <div className="flex items-center justify-between gap-2 text-[11px]">
                  <div className="flex items-center gap-2">
                    <span className="rounded bg-navy-800 px-1.5 py-0.5 font-mono font-bold text-slate-200">
                      {ev.country}
                    </span>
                    <span className="font-medium text-slate-300">
                      {ev.dateLabel} • {ev.timeLabel}
                    </span>
                  </div>
                  <span
                    className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                      ev.impact === "YUKSEK"
                        ? "bg-rose-500/15 text-rose-300"
                        : "bg-gold-400/15 text-gold-300"
                    }`}
                  >
                    {ev.impact === "YUKSEK" ? "Yüksek Etki" : "Orta Etki"}
                  </span>
                </div>
                <p className="mt-2 text-xs font-semibold text-white">{ev.title}</p>
                <div className="mt-2 flex items-center gap-4 font-mono text-[11px] text-slate-400">
                  <span>
                    Beklenti: <strong className="text-gold-300">{ev.forecast}</strong>
                  </span>
                  <span>
                    Önceki: <strong className="text-slate-200">{ev.previous}</strong>
                  </span>
                </div>
              </div>
            ))}
          </div>
        </section>
      </div>
    </div>
  );
}
