"use client";

import React, { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { Newspaper, X } from "lucide-react";
import { apiFetch } from "@/lib/client-api";
import type { NewsItem } from "@/lib/macro-news";

const SEEN_STORAGE_KEY = "atlas_seen_news_ids_v1";

export function LiveNewsToast() {
  const [activeItem, setActiveItem] = useState<NewsItem | null>(null);
  const [visible, setVisible] = useState(false);
  const seenIdsRef = useRef<Set<string>>(new Set());
  const initializedRef = useRef(false);

  useEffect(() => {
    try {
      const raw = sessionStorage.getItem(SEEN_STORAGE_KEY);
      if (raw) {
        const arr = JSON.parse(raw) as string[];
        seenIdsRef.current = new Set(arr);
      }
    } catch {}

    let active = true;

    const persistSeen = () => {
      try {
        sessionStorage.setItem(
          SEEN_STORAGE_KEY,
          JSON.stringify(Array.from(seenIdsRef.current).slice(-60))
        );
      } catch {}
    };

    const checkNews = async () => {
      try {
        const res = await apiFetch("/api/macro", { cache: "no-store" });
        if (!res.ok || !active) return;
        const d = await res.json();
        const list: NewsItem[] = Array.isArray(d?.news) ? d.news : [];
        if (list.length === 0) return;

        if (!initializedRef.current) {
          initializedRef.current = true;
          const latest = list[0];
          const alreadySeen = seenIdsRef.current.has(latest.id);
          for (const item of list) seenIdsRef.current.add(item.id);
          persistSeen();

          if (!alreadySeen) {
            setTimeout(() => {
              if (!active) return;
              setActiveItem(latest);
              setVisible(true);
            }, 3500);
          }
          return;
        }

        // Subsequent polls: only notify if a genuinely new headline arrived
        const fresh = list.find((item) => !seenIdsRef.current.has(item.id));
        for (const item of list) seenIdsRef.current.add(item.id);
        persistSeen();

        if (fresh && active) {
          setActiveItem(fresh);
          setVisible(true);
        }
      } catch {}
    };

    void checkNews();
    const poll = setInterval(() => void checkNews(), 60000);

    return () => {
      active = false;
      clearInterval(poll);
    };
  }, []);

  useEffect(() => {
    if (!visible) return;
    const hideTimer = setTimeout(() => setVisible(false), 7500);
    return () => clearTimeout(hideTimer);
  }, [visible, activeItem]);

  if (!visible || !activeItem) return null;

  return (
    <div className="fixed bottom-4 left-4 z-40 max-w-xs animate-in fade-in slide-in-from-bottom-3 duration-300 lg:left-[252px] print:hidden">
      <div className="rounded-xl border border-line-strong bg-panel/95 p-3 shadow-2xl backdrop-blur-md">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5">
            <span className="h-2 w-2 animate-pulse rounded-full bg-accent" />
            <span className="font-mono text-[10px] font-bold uppercase tracking-wider text-accent">
              SON DAKİKA · {activeItem.category}
            </span>
          </div>
          <button
            type="button"
            onClick={() => setVisible(false)}
            className="rounded p-0.5 text-ink-faint hover:bg-subtle hover:text-ink"
            title="Kapat"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>

        <Link
          href={`/makro?haber=${encodeURIComponent(activeItem.id)}`}
          onClick={() => setVisible(false)}
          className="mt-1.5 block group"
        >
          <p className="line-clamp-2 text-xs font-semibold leading-snug text-ink group-hover:text-accent">
            {activeItem.title}
          </p>
          <div className="mt-1.5 flex items-center justify-between font-mono text-[10px] text-ink-faint">
            <span className="inline-flex items-center gap-1">
              <Newspaper className="h-3 w-3" />
              {activeItem.source}
            </span>
            <span className="text-accent">Habere Git →</span>
          </div>
        </Link>
      </div>
    </div>
  );
}
