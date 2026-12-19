"use client";

import React, { Suspense, useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import {
  ArrowLeft,
  Calendar,
  CandlestickChart,
  ExternalLink,
  Newspaper,
  RefreshCw,
  Search,
  Sparkles,
} from "lucide-react";
import { CryptoGlobalPulseCard, TcmbOfficialRatesCard } from "@/components/GlobalPulseAndTcmb";
import type {
  MacroOverviewResponse,
  NewsCategory,
  NewsItem,
  NewsSentiment,
} from "@/lib/macro-news";
import { formatRelativeTimeTR } from "@/lib/format";
import { apiFetch } from "@/lib/client-api";

interface NewsBriefData {
  detailedSummary: string;
  keyTakeaways: string[];
  marketImpact: string;
  affectedSymbols: Array<{ symbol: string; label: string }>;
  poweredBy: "GROQ_AI" | "ATLAS_ENGINE";
  model?: string;
}

const NEWS_TABS: Array<{ id: "ALL" | NewsCategory; label: string }> = [
  { id: "ALL", label: "Tümü" },
  { id: "MAKRO", label: "Makro & Faiz" },
  { id: "ALTIN", label: "Altın & Emtia" },
  { id: "KRIPTO", label: "Kripto" },
  { id: "BORSA", label: "Borsa & Hisseler" },
];

const SENTIMENT_STYLE: Record<NewsSentiment, { label: string; cls: string }> = {
  POZITIF: { label: "Pozitif", cls: "bg-up-soft text-up" },
  NOTR: { label: "Nötr", cls: "bg-subtle text-ink-muted" },
  TEMKINLI: { label: "Temkinli", cls: "bg-accent-soft text-accent" },
};

function MacroNewsContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const selectedNewsId = searchParams.get("haber");

  const [data, setData] = useState<MacroOverviewResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [regionFilter, setRegionFilter] = useState<"ALL" | "TR" | "US" | "GLOBAL">("ALL");
  const [newsTab, setNewsTab] = useState<"ALL" | NewsCategory>("ALL");
  const [newsQuery, setNewsQuery] = useState("");

  const [brief, setBrief] = useState<NewsBriefData | null>(null);
  const [briefLoading, setBriefLoading] = useState(false);

  const fetchMacro = useCallback(async () => {
    setLoading(true);
    try {
      const res = await apiFetch("/api/macro", { cache: "no-store" });
      if (res.ok) {
        const json = (await res.json()) as MacroOverviewResponse;
        setData(json);
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void fetchMacro();
  }, [fetchMacro]);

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

  const selectedArticle: NewsItem | null = useMemo(() => {
    if (!selectedNewsId || !data) return null;
    return data.news.find((n) => n.id === selectedNewsId) ?? null;
  }, [selectedNewsId, data]);

  const loadAiBrief = useCallback(async (article: NewsItem, force = false) => {
    setBriefLoading(true);
    try {
      const res = await apiFetch("/api/news-brief", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: article.title,
          summary: article.summary,
          source: article.source,
          url: article.url,
          category: article.category,
          sentiment: article.sentiment,
          force,
        }),
      });
      if (res.ok) {
        const json = (await res.json()) as NewsBriefData;
        setBrief(json);
      }
    } catch {
      setBrief(null);
    } finally {
      setBriefLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!selectedArticle) {
      setBrief(null);
      return;
    }
    setBrief(null);
    void loadAiBrief(selectedArticle, false);
  }, [selectedArticle, loadAiBrief]);

  return (
    <div className="space-y-4">
      {selectedArticle ? (
        <div className="mx-auto max-w-3xl space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <button
              type="button"
              onClick={() => router.push("/makro")}
              className="fw-btn-ghost py-1.5 text-xs"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              <span>Tüm Makro & Haberlere Dön</span>
            </button>

            <button
              type="button"
              disabled={briefLoading}
              onClick={() => void loadAiBrief(selectedArticle, true)}
              className="fw-btn-ghost py-1.5 text-xs"
            >
              <RefreshCw
                className={`h-3.5 w-3.5 ${briefLoading ? "animate-spin text-accent" : ""}`}
              />
              <span>AI Analizi Yenile</span>
            </button>
          </div>

          <article className="fw-card space-y-5 p-6">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <div className="flex flex-wrap items-center gap-2 font-mono">
                <span className="rounded bg-subtle px-2 py-0.5 font-bold text-ink">
                  {selectedArticle.category}
                </span>
                <span
                  className={`rounded px-2 py-0.5 font-semibold ${
                    (SENTIMENT_STYLE[selectedArticle.sentiment] ?? SENTIMENT_STYLE.NOTR).cls
                  }`}
                >
                  {(SENTIMENT_STYLE[selectedArticle.sentiment] ?? SENTIMENT_STYLE.NOTR).label}
                </span>
                {brief ? (
                  <span className="inline-flex items-center gap-1 rounded bg-accent-soft px-2 py-0.5 text-[10px] font-bold text-accent">
                    <Sparkles className="h-3 w-3" />
                    {brief.poweredBy === "GROQ_AI" ? "Atlas AI Detaylı Analiz" : "Atlas Analiz"}
                  </span>
                ) : null}
              </div>
              <span className="text-ink-faint">
                {selectedArticle.source} · {formatRelativeTimeTR(selectedArticle.publishedAt)}
              </span>
            </div>

            <h1 className="text-xl font-bold leading-snug text-ink sm:text-2xl">
              {selectedArticle.title}
            </h1>

            {briefLoading && !brief ? (
              <div className="space-y-3 rounded-lg border border-line bg-subtle p-5">
                <div className="flex items-center gap-2 font-mono text-xs font-semibold text-accent">
                  <Sparkles className="h-4 w-4 animate-pulse" />
                  <span>Atlas AI haberi okuyor ve detaylı piyasa özeti hazırlıyor...</span>
                </div>
                <div className="space-y-2 pt-1">
                  <div className="h-3 w-full animate-pulse rounded bg-elevated" />
                  <div className="h-3 w-11/12 animate-pulse rounded bg-elevated" />
                  <div className="h-3 w-4/5 animate-pulse rounded bg-elevated" />
                </div>
              </div>
            ) : brief ? (
              <>
                <div className="rounded-lg border border-line bg-subtle p-4 sm:p-5">
                  <p className="font-mono text-[10px] font-bold uppercase tracking-wider text-accent">
                    DETAYLI HABER ÖZETİ & ARKA PLAN
                  </p>
                  <div className="mt-2.5 space-y-3 text-sm leading-relaxed text-ink">
                    {brief.detailedSummary
                      .split(/\n+/)
                      .filter(Boolean)
                      .map((para, i) => (
                        <p key={i}>{para}</p>
                      ))}
                  </div>
                </div>

                <div className="rounded-lg border border-line bg-subtle/60 p-4 sm:p-5">
                  <p className="font-mono text-[10px] font-bold uppercase tracking-wider text-ink-muted">
                    ÖNE ÇIKAN NOKTALAR
                  </p>
                  <ul className="mt-2.5 space-y-2 text-xs leading-relaxed text-ink sm:text-sm">
                    {brief.keyTakeaways.map((point, idx) => (
                      <li key={idx} className="flex items-start gap-2.5">
                        <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-accent" />
                        <span>{point}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                <div className="rounded-lg border border-accent/35 bg-accent-soft/40 p-4">
                  <p className="font-mono text-[10px] font-bold uppercase tracking-wider text-accent">
                    PİYASALARA OLASI ETKİSİ
                  </p>
                  <p className="mt-1.5 text-xs leading-relaxed text-ink sm:text-sm">
                    {brief.marketImpact}
                  </p>
                </div>

                {brief.affectedSymbols.length > 0 ? (
                  <div>
                    <p className="mb-2 font-mono text-[10px] font-bold uppercase tracking-wider text-ink-faint">
                      İLGİLİ VARLIKLAR (GRAFİKTE İNCELE)
                    </p>
                    <div className="flex flex-wrap gap-2">
                      {brief.affectedSymbols.map((item) => (
                        <Link
                          key={item.symbol}
                          href={`/grafik?symbol=${encodeURIComponent(item.symbol)}`}
                          className="inline-flex items-center gap-1.5 rounded-md border border-line-strong bg-subtle px-3 py-1.5 font-mono text-xs font-semibold text-ink transition hover:border-accent hover:text-accent"
                        >
                          <CandlestickChart className="h-3.5 w-3.5 text-accent" />
                          <span>{item.label}</span>
                        </Link>
                      ))}
                    </div>
                  </div>
                ) : null}
              </>
            ) : (
              <div className="rounded-lg border border-line bg-subtle p-4">
                <p className="font-mono text-[10px] font-bold uppercase tracking-wider text-accent">
                  HABER ÖZETİ
                </p>
                <p className="mt-2 text-sm leading-relaxed text-ink">
                  {selectedArticle.summary}
                </p>
              </div>
            )}

            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line pt-4">
              <span className="text-[11px] text-ink-faint">
                AI özeti bilgilendirme amaçlıdır; yatırım tavsiyesi değildir.
              </span>
              {selectedArticle.url && selectedArticle.url !== "#" ? (
                <a
                  href={selectedArticle.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="fw-btn-primary text-xs"
                >
                  <span>Orijinal Kaynağa Git</span>
                  <ExternalLink className="h-3.5 w-3.5" />
                </a>
              ) : null}
            </div>
          </article>
        </div>
      ) : (
        <>
          {/* Header + Briefing */}
          <section className="fw-card p-4 sm:p-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h1 className="text-lg font-bold text-ink">Makro Ekonomi & Haber Akışı</h1>
                <p className="text-xs text-ink-muted">
                  Merkez bankası faizleri, enflasyon, emtia göstergeleri ve AI destekli haber analizi.
                </p>
              </div>
              <button
                type="button"
                onClick={() => void fetchMacro()}
                className="fw-btn-ghost py-1.5 text-xs"
              >
                <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin text-accent" : ""}`} />
                <span>Yenile</span>
              </button>
            </div>

            {data ? (
              <div className="mt-4 rounded-md border border-line bg-subtle p-3.5">
                <div className="flex items-center justify-between">
                  <span className="font-mono text-[11px] font-bold uppercase tracking-wider text-accent">
                    {data.dailyBriefing.headline}
                  </span>
                  <span className="font-mono text-[10px] text-ink-faint">
                    {data.rssLiveCount > 0 ? `${data.rssLiveCount} RSS` : "HİBRİT"}
                  </span>
                </div>
                <ul className="mt-2 space-y-1.5 text-xs leading-relaxed text-ink">
                  {data.dailyBriefing.bullets.map((b, idx) => (
                    <li key={idx} className="flex items-start gap-2">
                      <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-accent" />
                      <span>{b}</span>
                    </li>
                  ))}
                </ul>
              </div>
            ) : null}
          </section>

          {/* TCMB Official Exchange Rates + Crypto Global Pulse */}
          <section className="grid grid-cols-1 gap-4 xl:grid-cols-12">
            <div className="xl:col-span-8">
              <TcmbOfficialRatesCard />
            </div>
            <div className="xl:col-span-4">
              <CryptoGlobalPulseCard />
            </div>
          </section>

          {/* Indicators */}
          <section className="space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-sm font-bold text-ink">Temel Makro Göstergeler</h2>
              <div className="flex items-center gap-1 text-xs">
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
                    className={`rounded-md px-2.5 py-1 text-xs font-semibold transition ${
                      regionFilter === r.id
                        ? "bg-accent text-white"
                        : "border border-line bg-panel text-ink-muted hover:text-ink"
                    }`}
                  >
                    {r.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
              {filteredIndicators.map((ind) => (
                <div key={ind.id} className="fw-card-hover p-4">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold text-ink-muted">{ind.title}</span>
                    <span className="rounded bg-subtle px-1.5 py-0.5 font-mono text-[10px] font-bold text-ink-faint">
                      {ind.region}
                    </span>
                  </div>
                  <p className="mt-2 font-mono text-2xl font-bold text-ink tabular-nums">
                    {ind.value}
                  </p>
                  <div className="mt-1 flex items-center justify-between font-mono text-[11px]">
                    <span
                      className={
                        ind.trend === "UP"
                          ? "text-up"
                          : ind.trend === "DOWN"
                            ? "text-down"
                            : "text-ink-muted"
                      }
                    >
                      {ind.changeLabel}
                    </span>
                    <span className="text-ink-faint">{ind.source}</span>
                  </div>
                  <p className="mt-2 text-[11px] leading-relaxed text-ink-faint">
                    {ind.description}
                  </p>
                </div>
              ))}
            </div>
          </section>

          {/* News & Calendar */}
          <div className="grid grid-cols-1 gap-4 xl:grid-cols-12">
            <section className="fw-card p-4 xl:col-span-7">
              <div className="flex flex-col justify-between gap-2.5 border-b border-line pb-3 sm:flex-row sm:items-center">
                <div className="flex items-center gap-2">
                  <Newspaper className="h-4 w-4 text-accent" />
                  <h2 className="text-sm font-bold text-ink">Piyasa Haberleri</h2>
                </div>
                <div className="relative sm:w-52">
                  <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-ink-faint" />
                  <input
                    type="text"
                    value={newsQuery}
                    onChange={(e) => setNewsQuery(e.target.value)}
                    placeholder="Haber ara..."
                    className="fw-input py-1.5 pl-8 text-xs"
                  />
                </div>
              </div>

              <div className="mt-3 flex flex-wrap gap-1.5">
                {NEWS_TABS.map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setNewsTab(tab.id)}
                    className={`rounded-md px-2.5 py-1 text-xs font-semibold transition ${
                      newsTab === tab.id
                        ? "bg-accent text-white"
                        : "border border-line bg-subtle text-ink-muted hover:text-ink"
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>

              <div className="mt-3 divide-y divide-line">
                {filteredNews.length === 0 ? (
                  <p className="py-10 text-center text-xs text-ink-faint">Haber bulunamadı.</p>
                ) : (
                  filteredNews.map((item) => {
                    const sent = SENTIMENT_STYLE[item.sentiment] ?? SENTIMENT_STYLE.NOTR;
                    return (
                      <article key={item.id} className="py-3.5">
                        <div className="flex flex-wrap items-center justify-between gap-2 text-[10px]">
                          <div className="flex items-center gap-1.5 font-mono">
                            <span className="rounded bg-subtle px-1.5 py-0.5 font-bold text-ink">
                              {item.category}
                            </span>
                            <span className={`rounded px-1.5 py-0.5 font-semibold ${sent.cls}`}>
                              {sent.label}
                            </span>
                          </div>
                          <span className="text-ink-faint">
                            {item.source} · {formatRelativeTimeTR(item.publishedAt)}
                          </span>
                        </div>
                        <button
                          type="button"
                          onClick={() => router.push(`/makro?haber=${encodeURIComponent(item.id)}`)}
                          className="mt-1.5 text-left text-sm font-bold leading-snug text-ink hover:text-accent"
                        >
                          {item.title}
                        </button>
                        <p className="mt-1 text-xs leading-relaxed text-ink-muted">
                          {item.summary}
                        </p>
                        <div className="mt-2 flex items-center gap-4">
                          <button
                            type="button"
                            onClick={() =>
                              router.push(`/makro?haber=${encodeURIComponent(item.id)}`)
                            }
                            className="inline-flex items-center gap-1 text-xs font-semibold text-accent hover:text-accent-hover"
                          >
                            <Sparkles className="h-3 w-3" />
                            <span>AI Detaylı Analiz</span>
                          </button>
                          {item.url && item.url !== "#" ? (
                            <a
                              href={item.url}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1 text-xs font-medium text-ink-muted hover:text-ink"
                            >
                              <span>Kaynak</span>
                              <ExternalLink className="h-3 w-3" />
                            </a>
                          ) : null}
                        </div>
                      </article>
                    );
                  })
                )}
              </div>
            </section>

            <section className="fw-card p-4 xl:col-span-5">
              <div className="flex items-center gap-2 border-b border-line pb-3">
                <Calendar className="h-4 w-4 text-accent" />
                <h2 className="text-sm font-bold text-ink">Ekonomik Takvim</h2>
              </div>

              <div className="mt-3 divide-y divide-line">
                {(data?.calendar ?? []).map((ev) => (
                  <div key={ev.id} className="py-3">
                    <div className="flex items-center justify-between text-[11px]">
                      <div className="flex items-center gap-2">
                        <span className="rounded bg-subtle px-1.5 py-0.5 font-mono font-bold text-ink">
                          {ev.country}
                        </span>
                        <span className="text-ink-muted">
                          {ev.dateLabel} · {ev.timeLabel}
                        </span>
                      </div>
                      <span
                        className={`rounded px-1.5 py-0.5 font-mono text-[10px] font-bold ${
                          ev.impact === "YUKSEK"
                            ? "bg-down-soft text-down"
                            : "bg-accent-soft text-accent"
                        }`}
                      >
                        {ev.impact === "YUKSEK" ? "YÜKSEK" : "ORTA"}
                      </span>
                    </div>
                    <p className="mt-1.5 text-xs font-semibold text-ink">{ev.title}</p>
                    <div className="mt-1.5 flex items-center gap-4 font-mono text-[11px] text-ink-muted">
                      <span>
                        Beklenti: <strong className="text-ink">{ev.forecast}</strong>
                      </span>
                      <span>
                        Önceki: <strong className="text-ink-muted">{ev.previous}</strong>
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            </section>
          </div>
        </>
      )}
    </div>
  );
}

export default function MacroNewsPage() {
  return (
    <Suspense
      fallback={
        <div className="fw-card flex h-64 items-center justify-center text-xs text-ink-muted">
          Makro & haberler yükleniyor...
        </div>
      }
    >
      <MacroNewsContent />
    </Suspense>
  );
}
