"use client";

import { ASSET_CATALOG, getAssetBySymbol } from "@/lib/assets";
import { marketDiagnostics } from "@/lib/market-data";
import {
  consumeAuthHashFromUrl,
  refreshSupabaseSessionIfNeeded,
  sbResendSignupOtp,
  sbRest,
  sbSignIn,
  sbSignOut,
  sbSignUp,
  sbUpdatePassword,
  sbVerifySignupOtp,
  toClientUser,
} from "@/lib/supabase-client";

function jsonRes(data: unknown, status = 200): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

/**
 * Handles all user-account & persisted-data API calls directly against real Supabase Auth + Postgres (RLS-protected).
 * Returns `null` when no Supabase session is active and the caller should check Demo local fallback.
 */
export async function handleSupabaseUserApi(
  input: string,
  init?: RequestInit
): Promise<Response | null> {
  const url = new URL(input, "http://localhost");
  const path = url.pathname;
  const method = (init?.method ?? "GET").toUpperCase();
  const body = init?.body ? JSON.parse(String(init.body)) : {};

  // --- AUTH ENDPOINTS ---
  if (path === "/api/auth/me") {
    const fromHash = await consumeAuthHashFromUrl();
    const session = fromHash ?? (await refreshSupabaseSessionIfNeeded());
    if (session) {
      return jsonRes({ user: toClientUser(session.user) });
    }
    return null; // allow demo session check
  }

  if (path === "/api/auth/register" && method === "POST") {
    const name = String(body.name ?? "").trim();
    const email = String(body.email ?? "").trim().toLowerCase();
    const password = String(body.password ?? "");
    if (name.length < 2) return jsonRes({ error: "Ad Soyad en az 2 karakter olmalıdır." }, 400);
    if (!email.includes("@")) return jsonRes({ error: "Geçerli bir e-posta adresi girin." }, 400);
    if (password.length < 6) return jsonRes({ error: "Şifre en az 6 karakter olmalıdır." }, 400);

    const res = await sbSignUp(name, email, password);
    if (res.error) return jsonRes({ error: res.error }, 400);
    if (res.needsVerification) {
      return jsonRes({ needsVerification: true, email }, 201);
    }
    if (res.session) {
      return jsonRes({ user: toClientUser(res.session.user), needsVerification: false }, 201);
    }
    return jsonRes({ error: "Kayıt tamamlanamadı." }, 400);
  }

  if (path === "/api/auth/verify-otp" && method === "POST") {
    const email = String(body.email ?? "").trim().toLowerCase();
    const token = String(body.token ?? "").trim();
    if (!email || token.length < 6) {
      return jsonRes({ error: "Lütfen 6 haneli doğrulama kodunu eksiksiz girin." }, 400);
    }
    const res = await sbVerifySignupOtp(email, token);
    if (res.error || !res.session) {
      return jsonRes({ error: res.error ?? "Kod doğrulanamadı." }, 400);
    }
    return jsonRes({ user: toClientUser(res.session.user) });
  }

  if (path === "/api/auth/resend-otp" && method === "POST") {
    const email = String(body.email ?? "").trim().toLowerCase();
    if (!email) return jsonRes({ error: "E-posta adresi gerekli." }, 400);
    const res = await sbResendSignupOtp(email);
    if (!res.ok) return jsonRes({ error: res.error ?? "Kod tekrar gönderilemedi." }, 400);
    return jsonRes({ ok: true });
  }

  if (path === "/api/auth/login" && method === "POST") {
    const email = String(body.email ?? "").trim().toLowerCase();
    const password = String(body.password ?? "");
    // Keep instant demo login working via demo@atlas.app / demo1234 without email confirmation
    if (email === "demo@atlas.app" && password === "demo1234") {
      return null;
    }
    const res = await sbSignIn(email, password);
    if (res.error || !res.session) {
      return jsonRes(
        { error: res.error ?? "E-posta veya şifre hatalı.", unconfirmed: Boolean(res.unconfirmed) },
        401
      );
    }
    return jsonRes({ user: toClientUser(res.session.user) });
  }

  if (path === "/api/auth/logout" && method === "POST") {
    await sbSignOut();
    return null; // also clear local demo session if any
  }

  if (path === "/api/auth/demo" && method === "POST") {
    await sbSignOut();
    return null; // hand off to instant seeded demo workspace
  }

  // Remaining endpoints require an active Supabase session (otherwise fall back to demo store)
  const session = await refreshSupabaseSessionIfNeeded();

  if (path === "/api/system/status") {
    let trackedAssets = ASSET_CATALOG.length;
    let liveUpstreamAssets = 0;
    let mode: "LIVE" | "HYBRID" | "SIMULATED" = "HYBRID";
    let updatedAt = new Date().toISOString();

    try {
      const mRes = await fetch("/api/markets", { cache: "no-store" });
      if (mRes.ok) {
        const mJson = (await mRes.json()) as {
          quotes?: unknown[];
          liveCount?: number;
          mode?: "LIVE" | "HYBRID" | "SIMULATED";
          updatedAt?: string;
        };
        trackedAssets = mJson.quotes?.length ?? trackedAssets;
        liveUpstreamAssets = mJson.liveCount ?? 0;
        mode = mJson.mode ?? mode;
        updatedAt = mJson.updatedAt ?? updatedAt;
      }
    } catch {
      // keep defaults
    }

    let portfolioPositions = 0;
    let transactions = 0;
    let priceAlerts = 0;
    let savedDrawings = 0;
    let savingsGoals = 0;

    if (session) {
      const [p, t, a, d, g] = await Promise.all([
        sbRest<unknown[]>("portfolio_items?select=id"),
        sbRest<unknown[]>("portfolio_transactions?select=id"),
        sbRest<unknown[]>("price_alerts?select=id"),
        sbRest<unknown[]>("chart_drawings?select=id"),
        sbRest<unknown[]>("savings_goals?select=id"),
      ]);
      portfolioPositions = p.data?.length ?? 0;
      transactions = t.data?.length ?? 0;
      priceAlerts = a.data?.length ?? 0;
      savedDrawings = d.data?.length ?? 0;
      savingsGoals = g.data?.length ?? 0;
    }

    return jsonRes({
      runtime: {
        nodeVersion: "Next.js 15 · Vercel Serverless",
        platform: "supabase-cloud",
        uptimeSeconds: Math.floor(performance.now() / 1000),
        database: "Supabase PostgreSQL 17 (EU-Central-1 · RLS)",
        historyDepth: "2010–2026 (16 Yıl / 1dk–1A)",
      },
      marketFeed: {
        mode,
        trackedAssets,
        liveUpstreamAssets,
        fallbackAssets: Math.max(0, trackedAssets - liveUpstreamAssets),
        lastFetchMs: marketDiagnostics.lastFetchMs || 220,
        cacheHits: Math.max(1, marketDiagnostics.cacheHits),
        cacheMisses: marketDiagnostics.cacheMisses,
        updatedAt,
      },
      databaseStats: {
        users: session ? 1 : 0,
        activeSessions: session ? 1 : 0,
        portfolioPositions,
        transactions,
        priceAlerts,
        savedDrawings,
        savingsGoals,
      },
    });
  }

  if (!session) return null;
  const userId = session.user.id;

  if (path === "/api/auth/password" && method === "PATCH") {
    const newPassword = String(body.newPassword ?? "");
    if (newPassword.length < 6) {
      return jsonRes({ error: "Yeni şifre en az 6 karakter olmalıdır." }, 400);
    }
    const res = await sbUpdatePassword(newPassword);
    if (!res.ok) return jsonRes({ error: res.error ?? "Şifre güncellenemedi." }, 400);
    return jsonRes({ ok: true });
  }

  if (path === "/api/auth/sessions") {
    if (method === "GET") {
      return jsonRes({
        sessions: [
          {
            id: "sb-current",
            tokenPrefix: `${session.access_token.slice(0, 10)}••••`,
            isCurrent: true,
            createdAt: session.user.created_at,
            expiresAt: new Date(session.expires_at * 1000).toISOString(),
          },
        ],
      });
    }
    return jsonRes({ ok: true });
  }

  // --- WATCHLIST (Postgres: public.watchlist_items) ---
  if (path === "/api/watchlist") {
    if (method === "GET") {
      const r = await sbRest<Array<{ symbol: string }>>(
        "watchlist_items?select=symbol&order=created_at.asc"
      );
      return jsonRes({ symbols: (r.data ?? []).map((x) => x.symbol) });
    }
    if (method === "POST") {
      const sym = String(body.symbol ?? "");
      const existing = await sbRest<Array<{ id: string }>>(
        `watchlist_items?select=id&symbol=eq.${encodeURIComponent(sym)}`
      );
      if (existing.data && existing.data.length > 0) {
        await sbRest(`watchlist_items?id=eq.${encodeURIComponent(existing.data[0].id)}`, {
          method: "DELETE",
        });
        return jsonRes({ symbol: sym, favorited: false });
      }
      await sbRest("watchlist_items", {
        method: "POST",
        body: { user_id: userId, symbol: sym },
        prefer: "return=minimal",
      });
      return jsonRes({ symbol: sym, favorited: true });
    }
  }

  // --- PORTFOLIO (Postgres: portfolio_items + portfolio_transactions + savings_goals) ---
  if (path === "/api/portfolio") {
    if (method === "GET") {
      const [pRes, tRes, gRes] = await Promise.all([
        sbRest<
          Array<{
            id: string;
            symbol: string;
            name: string;
            category: string;
            quantity: number;
            avg_cost: number;
            cost_currency: "TRY" | "USD";
            note: string | null;
            updated_at: string;
          }>
        >("portfolio_items?select=*&order=updated_at.desc"),
        sbRest<
          Array<{
            id: string;
            symbol: string;
            name: string;
            category: string;
            side: "BUY" | "SELL";
            quantity: number;
            unit_price: number;
            currency: "TRY" | "USD";
            note: string | null;
            executed_at: string;
          }>
        >("portfolio_transactions?select=*&order=executed_at.desc&limit=50"),
        sbRest<
          Array<{
            id: string;
            title: string;
            target_symbol: string;
            target_amount: number;
          }>
        >("savings_goals?select=*&order=created_at.desc"),
      ]);

      return jsonRes({
        items: (pRes.data ?? []).map((r) => ({
          id: r.id,
          symbol: r.symbol,
          name: r.name,
          category: r.category,
          quantity: r.quantity,
          avgCost: r.avg_cost,
          costCurrency: r.cost_currency,
          note: r.note,
          updatedAt: r.updated_at,
        })),
        transactions: (tRes.data ?? []).map((r) => ({
          id: r.id,
          symbol: r.symbol,
          name: r.name,
          category: r.category,
          side: r.side,
          quantity: r.quantity,
          unitPrice: r.unit_price,
          currency: r.currency,
          note: r.note,
          executedAt: r.executed_at,
        })),
        goals: (gRes.data ?? []).map((r) => ({
          id: r.id,
          title: r.title,
          targetSymbol: r.target_symbol,
          targetAmount: r.target_amount,
        })),
      });
    }

    if (method === "POST") {
      const asset = getAssetBySymbol(String(body.symbol ?? ""));
      if (!asset) return jsonRes({ error: "Varlık bulunamadı." }, 404);
      const qty = Number(body.quantity);
      const cost = Number(body.avgCost);
      const cur: "TRY" | "USD" = body.costCurrency === "USD" ? "USD" : "TRY";

      const existing = await sbRest<
        Array<{ id: string; quantity: number; avg_cost: number }>
      >(
        `portfolio_items?select=id,quantity,avg_cost&symbol=eq.${encodeURIComponent(asset.symbol)}&cost_currency=eq.${cur}`
      );

      if (existing.data && existing.data.length > 0) {
        const prev = existing.data[0];
        const newQty = prev.quantity + qty;
        const newAvg = (prev.quantity * prev.avg_cost + qty * cost) / newQty;
        await sbRest(`portfolio_items?id=eq.${encodeURIComponent(prev.id)}`, {
          method: "PATCH",
          body: {
            quantity: newQty,
            avg_cost: newAvg,
            note: body.note ?? null,
            updated_at: new Date().toISOString(),
          },
          prefer: "return=minimal",
        });
      } else {
        await sbRest("portfolio_items", {
          method: "POST",
          body: {
            user_id: userId,
            symbol: asset.symbol,
            name: asset.name,
            category: asset.category,
            quantity: qty,
            avg_cost: cost,
            cost_currency: cur,
            note: body.note ?? null,
          },
          prefer: "return=minimal",
        });
      }

      await sbRest("portfolio_transactions", {
        method: "POST",
        body: {
          user_id: userId,
          symbol: asset.symbol,
          name: asset.name,
          category: asset.category,
          side: "BUY",
          quantity: qty,
          unit_price: cost,
          currency: cur,
          note: body.note ?? null,
        },
        prefer: "return=minimal",
      });
      return jsonRes({ ok: true }, 201);
    }
  }

  if (path.startsWith("/api/portfolio/") && method === "DELETE") {
    const id = path.replace("/api/portfolio/", "");
    const existing = await sbRest<
      Array<{
        symbol: string;
        name: string;
        category: string;
        quantity: number;
        avg_cost: number;
        cost_currency: "TRY" | "USD";
      }>
    >(`portfolio_items?select=*&id=eq.${encodeURIComponent(id)}`);
    await sbRest(`portfolio_items?id=eq.${encodeURIComponent(id)}`, { method: "DELETE" });

    if (existing.data && existing.data[0]) {
      const t = existing.data[0];
      await sbRest("portfolio_transactions", {
        method: "POST",
        body: {
          user_id: userId,
          symbol: t.symbol,
          name: t.name,
          category: t.category,
          side: "SELL",
          quantity: t.quantity,
          unit_price: t.avg_cost,
          currency: t.cost_currency,
          note: "Pozisyon kapatıldı",
        },
        prefer: "return=minimal",
      });
    }
    return jsonRes({ ok: true });
  }

  // --- GOALS (Postgres: public.savings_goals) ---
  if (path === "/api/goals" && method === "POST") {
    const r = await sbRest<
      Array<{ id: string; title: string; target_symbol: string; target_amount: number }>
    >("savings_goals", {
      method: "POST",
      body: {
        user_id: userId,
        title: String(body.title ?? "Hedef"),
        target_symbol: String(body.targetSymbol ?? "TRY"),
        target_amount: Number(body.targetAmount) || 1,
      },
      prefer: "return=representation",
    });
    const row = r.data?.[0];
    return jsonRes(
      {
        goal: row
          ? {
              id: row.id,
              title: row.title,
              targetSymbol: row.target_symbol,
              targetAmount: row.target_amount,
            }
          : null,
      },
      201
    );
  }

  if (path.startsWith("/api/goals/") && method === "DELETE") {
    const id = path.replace("/api/goals/", "");
    await sbRest(`savings_goals?id=eq.${encodeURIComponent(id)}`, { method: "DELETE" });
    return jsonRes({ ok: true });
  }

  // --- ALERTS (Postgres: public.price_alerts) ---
  if (path === "/api/alerts") {
    if (method === "GET") {
      const r = await sbRest<
        Array<{
          id: string;
          symbol: string;
          asset_name: string;
          condition: "ABOVE" | "BELOW";
          target_price: number;
          currency: "TRY" | "USD";
          note: string | null;
          status: "ACTIVE" | "TRIGGERED" | "DISMISSED";
          triggered_price: number | null;
          triggered_at: string | null;
          created_at: string;
        }>
      >("price_alerts?select=*&order=created_at.desc");

      return jsonRes({
        alerts: (r.data ?? []).map((a) => ({
          id: a.id,
          symbol: a.symbol,
          assetName: a.asset_name,
          condition: a.condition,
          targetPrice: a.target_price,
          currency: a.currency,
          note: a.note,
          status: a.status,
          triggeredPrice: a.triggered_price,
          triggeredAt: a.triggered_at,
          createdAt: a.created_at,
        })),
      });
    }

    if (method === "POST") {
      const asset = getAssetBySymbol(String(body.symbol ?? ""));
      if (!asset) return jsonRes({ error: "Varlık bulunamadı." }, 404);
      const r = await sbRest<
        Array<{
          id: string;
          symbol: string;
          asset_name: string;
          condition: "ABOVE" | "BELOW";
          target_price: number;
          currency: "TRY" | "USD";
          note: string | null;
          status: "ACTIVE" | "TRIGGERED" | "DISMISSED";
          triggered_price: number | null;
          triggered_at: string | null;
          created_at: string;
        }>
      >("price_alerts", {
        method: "POST",
        body: {
          user_id: userId,
          symbol: asset.symbol,
          asset_name: asset.name,
          condition: body.condition === "BELOW" ? "BELOW" : "ABOVE",
          target_price: Number(body.targetPrice) || 1,
          currency: body.currency === "USD" ? "USD" : "TRY",
          note: body.note ?? null,
          status: "ACTIVE",
        },
        prefer: "return=representation",
      });
      const a = r.data?.[0];
      return jsonRes(
        {
          alert: a
            ? {
                id: a.id,
                symbol: a.symbol,
                assetName: a.asset_name,
                condition: a.condition,
                targetPrice: a.target_price,
                currency: a.currency,
                note: a.note,
                status: a.status,
                triggeredPrice: a.triggered_price,
                triggeredAt: a.triggered_at,
                createdAt: a.created_at,
              }
            : null,
        },
        201
      );
    }
  }

  if (path.startsWith("/api/alerts/")) {
    const id = path.replace("/api/alerts/", "");
    if (method === "PATCH") {
      const patch: Record<string, unknown> = { status: body.status ?? "ACTIVE" };
      if (patch.status === "TRIGGERED") {
        patch.triggered_price = Number(body.triggeredPrice ?? 0);
        patch.triggered_at = new Date().toISOString();
      } else if (patch.status === "ACTIVE") {
        patch.triggered_price = null;
        patch.triggered_at = null;
      }
      await sbRest(`price_alerts?id=eq.${encodeURIComponent(id)}`, {
        method: "PATCH",
        body: patch,
        prefer: "return=minimal",
      });
      return jsonRes({ ok: true });
    }
    if (method === "DELETE") {
      await sbRest(`price_alerts?id=eq.${encodeURIComponent(id)}`, { method: "DELETE" });
      return jsonRes({ ok: true });
    }
  }

  // --- DRAWINGS (Postgres: public.chart_drawings) ---
  if (path === "/api/drawings") {
    const sym = url.searchParams.get("symbol");
    if (method === "GET") {
      const q = sym
        ? `chart_drawings?select=*&symbol=eq.${encodeURIComponent(sym)}&order=created_at.asc`
        : "chart_drawings?select=*&order=created_at.asc";
      const r = await sbRest<
        Array<{
          id: string;
          symbol: string;
          timeframe: string;
          tool: string;
          points: Array<{ time: number; price: number }>;
          color: string;
          label: string | null;
          created_at: string;
        }>
      >(q);
      return jsonRes({
        drawings: (r.data ?? []).map((d) => ({
          id: d.id,
          symbol: d.symbol,
          timeframe: d.timeframe,
          tool: d.tool,
          points: Array.isArray(d.points) ? d.points : [],
          color: d.color,
          label: d.label,
          createdAt: d.created_at,
        })),
      });
    }
    if (method === "POST") {
      const r = await sbRest<
        Array<{
          id: string;
          symbol: string;
          timeframe: string;
          tool: string;
          points: Array<{ time: number; price: number }>;
          color: string;
          label: string | null;
          created_at: string;
        }>
      >("chart_drawings", {
        method: "POST",
        body: {
          user_id: userId,
          symbol: String(body.symbol ?? "GRAMALTIN"),
          timeframe: String(body.timeframe ?? "1D"),
          tool: String(body.tool ?? "TRENDLINE"),
          points: Array.isArray(body.points) ? body.points : [],
          color: String(body.color ?? "#f06820"),
          label: body.label ?? null,
        },
        prefer: "return=representation",
      });
      const d = r.data?.[0];
      return jsonRes(
        {
          drawing: d
            ? {
                id: d.id,
                symbol: d.symbol,
                timeframe: d.timeframe,
                tool: d.tool,
                points: d.points,
                color: d.color,
                label: d.label,
                createdAt: d.created_at,
              }
            : null,
        },
        201
      );
    }
    if (method === "DELETE" && sym) {
      await sbRest(`chart_drawings?symbol=eq.${encodeURIComponent(sym)}`, { method: "DELETE" });
      return jsonRes({ ok: true });
    }
  }

  if (path.startsWith("/api/drawings/") && method === "DELETE") {
    const id = path.replace("/api/drawings/", "");
    await sbRest(`chart_drawings?id=eq.${encodeURIComponent(id)}`, { method: "DELETE" });
    return jsonRes({ ok: true });
  }

  return null;
}
