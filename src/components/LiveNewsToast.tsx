"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { Newspaper, X } from "lucide-react";
import { apiFetch } from "@/lib/client-api";
import type { NewsItem } from "@/lib/macro-news";

export function LiveNewsToast() {
  const [news, setNews] = useState<NewsItem[]>([]);
  const [idx, setIdx] = useState(0);
  const [visible, setVisible] = useState(false);
  const [dismissed, setDismissed] = useState(false);

  useEffect(() => {
    let active = true;
    const loadNews = () => {
      apiFetch("/api/macro", { cache: "no-store" })
        .then((r) => (r.ok ? r.json() : null))
        .then((d) => {
          if (active && Array.isArray(d?.news) && d.news.length > 0) {
            setNews(d.news);
          }
        })
        .catch(() => {});
    };
    loadNews();
    const refreshTimer = setInterval(loadNews, 60000);
    return () => {
      active = false;
      clearInterval(refreshTimer);
    };
  }, []);

  useEffect(() => {
    if (news.length === 0 || dismissed) return;

    // Show first breaking news 4s after load, then cycle every 20s
    const showTimer = setTimeout(() => setVisible(true), 4000);
    const interval = setInterval(() => {
      setIdx((prev) => (prev + 1) % news.length);
      setVisible(true);
    }, 20000);

    return () => {
      clearTimeout(showTimer);
      clearInterval(interval);
    };
  }, [news, dismissed]);

  useEffect(() => {
    if (!visible) return;
    const hideTimer = setTimeout(() => setVisible(false), 7500);
    return () => clearTimeout(hideTimer);
  }, [visible, idx]);

  if (!visible || dismissed || news.length === 0) return null;

  const item = news[idx];

  return (
    <div className="fixed bottom-4 left-4 z-40 max-w-xs animate-in fade-in slide-in-from-bottom-3 duration-300 lg:left-[252px] print:hidden">
      <div className="rounded-xl border border-line-strong bg-panel/95 p-3 shadow-2xl backdrop-blur-md">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5">
            <span className="h-2 w-2 animate-pulse rounded-full bg-accent" />
            <span className="font-mono text-[10px] font-bold uppercase tracking-wider text-accent">
              SON DAKİKA · {item.category}
            </span>
          </div>
          <button
            type="button"
            onClick={() => setVisible(false)}
            onDoubleClick={() => setDismissed(true)}
            className="rounded p-0.5 text-ink-faint hover:bg-subtle hover:text-ink"
            title="Kapat"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>

        <Link
          href={`/makro?haber=${encodeURIComponent(item.id)}`}
          onClick={() => setVisible(false)}
          className="mt-1.5 block group"
        >
          <p className="line-clamp-2 text-xs font-semibold leading-snug text-ink group-hover:text-accent">
            {item.title}
          </p>
          <div className="mt-1.5 flex items-center justify-between font-mono text-[10px] text-ink-faint">
            <span className="inline-flex items-center gap-1">
              <Newspaper className="h-3 w-3" />
              {item.source}
            </span>
            <span className="text-accent">Habere Git →</span>
          </div>
        </Link>
      </div>
    </div>
  );
}
