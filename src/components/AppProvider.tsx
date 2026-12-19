"use client";

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import type { MarketQuote, MarketSnapshot } from "@/lib/market-data";
import { hydrateSnapshotWithBrowserBinance } from "@/lib/binance-client";
import { formatPrice } from "@/lib/format";
import { apiFetch } from "@/lib/client-api";

export interface ClientUser {
  id: string;
  name: string;
  email: string;
  createdAt: string;
}

export interface ClientPriceAlert {
  id: string;
  symbol: string;
  assetName: string;
  condition: "ABOVE" | "BELOW";
  targetPrice: number;
  currency: "TRY" | "USD";
  note: string | null;
  status: "ACTIVE" | "TRIGGERED" | "DISMISSED";
  triggeredPrice: number | null;
  triggeredAt: string | null;
  createdAt: string;
}

export interface ToastItem {
  id: string;
  title: string;
  message: string;
  variant: "brand" | "success" | "error" | "info";
}

interface AppContextValue {
  user: ClientUser | null;
  setUser: React.Dispatch<React.SetStateAction<ClientUser | null>>;
  refreshUser: () => Promise<void>;
  logout: () => Promise<void>;
  loginAsDemo: () => Promise<boolean>;

  theme: "dark" | "light";
  toggleTheme: () => void;

  currency: "TRY" | "USD";
  setCurrency: (c: "TRY" | "USD") => void;

  snapshot: MarketSnapshot | null;
  quoteMap: Map<string, MarketQuote>;
  isLoadingMarkets: boolean;
  refreshMarkets: (force?: boolean) => Promise<void>;

  watchlist: string[];
  toggleWatchlist: (symbol: string) => Promise<void>;

  alerts: ClientPriceAlert[];
  refreshAlerts: () => Promise<void>;
  activeAlertCount: number;
  triggeredAlertCount: number;
  soundEnabled: boolean;
  setSoundEnabled: (v: boolean) => void;
  pushToast: (toast: Omit<ToastItem, "id">) => void;
  dismissToast: (id: string) => void;
}

const AppContext = createContext<AppContextValue | null>(null);

function playAlertChime() {
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "triangle";
    osc.frequency.setValueAtTime(880, ctx.currentTime);
    osc.frequency.exponentialRampToValueAtTime(1320, ctx.currentTime + 0.16);
    gain.gain.setValueAtTime(0.14, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.45);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.46);
  } catch {
    // Ignore autoplay restrictions
  }
}

export function AppProvider({
  initialUser,
  children,
}: {
  initialUser: ClientUser | null;
  children: React.ReactNode;
}) {
  const [user, setUser] = useState<ClientUser | null>(initialUser);
  const [theme, setTheme] = useState<"dark" | "light">("dark");
  const [currency, setCurrency] = useState<"TRY" | "USD">("TRY");
  const [snapshot, setSnapshot] = useState<MarketSnapshot | null>(null);
  const [isLoadingMarkets, setIsLoadingMarkets] = useState(true);
  const [watchlist, setWatchlist] = useState<string[]>([
    "GRAMALTIN",
    "BTCUSDT",
    "THYAO.IS",
    "NVDA",
  ]);
  const [alerts, setAlerts] = useState<ClientPriceAlert[]>([]);
  const [soundEnabled, setSoundEnabled] = useState(true);
  const [toasts, setToasts] = useState<ToastItem[]>([]);

  const triggeringIdsRef = useRef<Set<string>>(new Set());

  // Sync theme preference with localStorage and <html> class
  useEffect(() => {
    try {
      const saved = localStorage.getItem("finwick_theme");
      if (saved === "light" || saved === "dark") {
        setTheme(saved);
        document.documentElement.classList.toggle("light", saved === "light");
      }
    } catch {}
  }, []);

  const toggleTheme = useCallback(() => {
    setTheme((prev) => {
      const next = prev === "dark" ? "light" : "dark";
      document.documentElement.classList.toggle("light", next === "light");
      try {
        localStorage.setItem("finwick_theme", next);
      } catch {}
      return next;
    });
  }, []);

  const pushToast = useCallback((toast: Omit<ToastItem, "id">) => {
    const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    setToasts((prev) => [{ ...toast, id }, ...prev].slice(0, 5));
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 6500);
  }, []);

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const refreshUser = useCallback(async () => {
    try {
      const res = await apiFetch("/api/auth/me", { cache: "no-store" });
      if (res.ok) {
        const data = await res.json();
        setUser(data.user ?? null);
      }
    } catch {}
  }, []);

  useEffect(() => {
    void refreshUser();
  }, [refreshUser]);

  const refreshWatchlist = useCallback(async () => {
    if (!user) {
      setWatchlist(["GRAMALTIN", "BTCUSDT", "THYAO.IS", "NVDA"]);
      return;
    }
    try {
      const res = await apiFetch("/api/watchlist", { cache: "no-store" });
      if (res.ok) {
        const data = await res.json();
        setWatchlist(Array.isArray(data.symbols) ? data.symbols : []);
      }
    } catch {}
  }, [user]);

  const refreshAlerts = useCallback(async () => {
    if (!user) {
      setAlerts([]);
      return;
    }
    try {
      const res = await apiFetch("/api/alerts", { cache: "no-store" });
      if (res.ok) {
        const data = await res.json();
        setAlerts(Array.isArray(data.alerts) ? data.alerts : []);
      }
    } catch {}
  }, [user]);

  const refreshMarkets = useCallback(async (force = false) => {
    try {
      const res = await apiFetch(`/api/markets${force ? "?refresh=1" : ""}`, {
        cache: "no-store",
      });
      if (res.ok) {
        const data = (await res.json()) as MarketSnapshot;
        setSnapshot(data);
        // Directly hydrate crypto prices from Binance in user's browser (bypasses Vercel US 451 geo-block!)
        hydrateSnapshotWithBrowserBinance(data)
          .then((hydrated) => {
            if (hydrated !== data) setSnapshot(hydrated);
          })
          .catch(() => {});
      }
    } catch {
      // ignore transient errors
    } finally {
      setIsLoadingMarkets(false);
    }
  }, []);

  useEffect(() => {
    refreshMarkets();
    const interval = setInterval(() => {
      refreshMarkets();
    }, 9000);
    return () => clearInterval(interval);
  }, [refreshMarkets]);

  useEffect(() => {
    refreshWatchlist();
    refreshAlerts();
  }, [refreshWatchlist, refreshAlerts]);

  const quoteMap = useMemo(() => {
    const map = new Map<string, MarketQuote>();
    if (snapshot) {
      for (const q of snapshot.quotes) {
        map.set(q.symbol, q);
      }
    }
    return map;
  }, [snapshot]);

  // Live Alert Trigger Engine
  useEffect(() => {
    if (!user || !snapshot || alerts.length === 0) return;

    const active = alerts.filter((a) => a.status === "ACTIVE");
    if (active.length === 0) return;

    for (const alert of active) {
      if (triggeringIdsRef.current.has(alert.id)) continue;
      const quote = quoteMap.get(alert.symbol);
      if (!quote) continue;

      const currentPrice = alert.currency === "TRY" ? quote.priceTRY : quote.priceUSD;
      const hit =
        (alert.condition === "ABOVE" && currentPrice >= alert.targetPrice) ||
        (alert.condition === "BELOW" && currentPrice <= alert.targetPrice);

      if (hit) {
        triggeringIdsRef.current.add(alert.id);
        void (async () => {
          try {
            const res = await apiFetch(`/api/alerts/${alert.id}`, {
              method: "PATCH",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({
                status: "TRIGGERED",
                triggeredPrice: currentPrice,
              }),
            });
            if (res.ok) {
              const { alert: updated } = await res.json();
              setAlerts((prev) =>
                prev.map((a) => (a.id === updated.id ? updated : a))
              );
              const directionLabel = alert.condition === "ABOVE" ? "üzerine çıktı" : "altına düştü";
              const msg = `${alert.assetName} hedef seviye ${formatPrice(alert.targetPrice, alert.currency)} ${directionLabel} (Güncel: ${formatPrice(currentPrice, alert.currency)}).`;
              pushToast({
                title: `Fiyat Alarmı Tetiklendi · ${quote.shortCode}`,
                message: msg,
                variant: "brand",
              });
              if (soundEnabled) playAlertChime();
              if (
                typeof window !== "undefined" &&
                "Notification" in window &&
                Notification.permission === "granted"
              ) {
                new Notification(`Atlas Alarm: ${quote.shortCode}`, { body: msg });
              }
            }
          } finally {
            triggeringIdsRef.current.delete(alert.id);
          }
        })();
      }
    }
  }, [user, snapshot, alerts, quoteMap, pushToast, soundEnabled]);

  const toggleWatchlist = useCallback(
    async (symbol: string) => {
      if (!user) {
        setWatchlist((prev) =>
          prev.includes(symbol) ? prev.filter((s) => s !== symbol) : [...prev, symbol]
        );
        pushToast({
          title: "İzleme Listesi Güncellendi",
          message: "Değişiklikleri hesabınızda saklamak için giriş yapabilirsiniz.",
          variant: "info",
        });
        return;
      }

      setWatchlist((prev) =>
        prev.includes(symbol) ? prev.filter((s) => s !== symbol) : [...prev, symbol]
      );
      try {
        const res = await apiFetch("/api/watchlist", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ symbol }),
        });
        if (!res.ok) {
          await refreshWatchlist();
        }
      } catch {
        await refreshWatchlist();
      }
    },
    [user, pushToast, refreshWatchlist]
  );

  const logout = useCallback(async () => {
    await apiFetch("/api/auth/logout", { method: "POST" });
    setUser(null);
    setAlerts([]);
    pushToast({
      title: "Çıkış Yapıldı",
      message: "Oturumunuz sonlandırıldı.",
      variant: "info",
    });
  }, [pushToast]);

  const loginAsDemo = useCallback(async (): Promise<boolean> => {
    try {
      const res = await apiFetch("/api/auth/demo", { method: "POST" });
      if (!res.ok) return false;
      const data = await res.json();
      setUser(data.user);
      pushToast({
        title: "Demo Hesabı Açıldı",
        message: "Örnek portföy, alarmlar ve grafik çizimleri yüklendi.",
        variant: "success",
      });
      return true;
    } catch {
      return false;
    }
  }, [pushToast]);

  const activeAlertCount = useMemo(
    () => alerts.filter((a) => a.status === "ACTIVE").length,
    [alerts]
  );
  const triggeredAlertCount = useMemo(
    () => alerts.filter((a) => a.status === "TRIGGERED").length,
    [alerts]
  );

  const value: AppContextValue = {
    user,
    setUser,
    refreshUser,
    logout,
    loginAsDemo,
    theme,
    toggleTheme,
    currency,
    setCurrency,
    snapshot,
    quoteMap,
    isLoadingMarkets,
    refreshMarkets,
    watchlist,
    toggleWatchlist,
    alerts,
    refreshAlerts,
    activeAlertCount,
    triggeredAlertCount,
    soundEnabled,
    setSoundEnabled,
    pushToast,
    dismissToast,
  };

  return (
    <AppContext.Provider value={value}>
      {children}

      {/* Crisp Toast Stack */}
      <div className="pointer-events-none fixed bottom-4 right-4 z-50 flex w-full max-w-sm flex-col gap-2 px-3 sm:px-0">
        {toasts.map((toast) => {
          const border =
            toast.variant === "brand"
              ? "border-accent"
              : toast.variant === "success"
                ? "border-up"
                : toast.variant === "error"
                  ? "border-down"
                  : "border-line-strong";

          const titleColor =
            toast.variant === "brand"
              ? "text-accent"
              : toast.variant === "success"
                ? "text-up"
                : toast.variant === "error"
                  ? "text-down"
                  : "text-ink";

          return (
            <div
              key={toast.id}
              className={`pointer-events-auto rounded-lg border-l-4 border border-line bg-panel p-3.5 shadow-lg ${border}`}
            >
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className={`text-xs font-bold tracking-tight ${titleColor}`}>
                    {toast.title}
                  </p>
                  <p className="mt-0.5 text-xs leading-relaxed text-ink-muted">
                    {toast.message}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => dismissToast(toast.id)}
                  className="rounded px-1 text-xs text-ink-faint hover:text-ink"
                  aria-label="Kapat"
                >
                  ✕
                </button>
              </div>
            </div>
          );
        })}
      </div>
    </AppContext.Provider>
  );
}

export function useApp() {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error("useApp must be used inside AppProvider");
  return ctx;
}
