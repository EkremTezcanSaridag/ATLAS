"use client";

import React, { useEffect, useRef, useState } from "react";
import { usePathname, useSearchParams } from "next/navigation";
import { AtlasCoinMark } from "@/components/AtlasLogo";
import { BRAND } from "@/lib/brand";

export function RouteTransitionLoader() {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const [visible, setVisible] = useState(false);
  const firstRender = useRef(true);

  useEffect(() => {
    if (firstRender.current) {
      firstRender.current = false;
      return;
    }
    setVisible(true);
    const timer = setTimeout(() => setVisible(false), 380);
    return () => clearTimeout(timer);
  }, [pathname, searchParams]);

  if (!visible) return null;

  return (
    <div
      className="pointer-events-none fixed inset-0 z-50 flex items-center justify-center bg-app/55 backdrop-blur-[2px] transition-opacity"
      aria-live="polite"
      aria-label="Sayfa yükleniyor"
    >
      <div className="flex flex-col items-center gap-2.5 rounded-xl border border-line-strong bg-panel px-6 py-4 shadow-2xl">
        <AtlasCoinMark size={48} spinning />
        <span className="font-mono text-[11px] font-semibold tracking-wider text-ink-muted">
          {BRAND.name.toUpperCase()} YÜKLENİYOR...
        </span>
      </div>
    </div>
  );
}
