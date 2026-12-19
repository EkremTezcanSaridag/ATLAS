"use client";

export const SUPABASE_URL =
  process.env.NEXT_PUBLIC_SUPABASE_URL || "https://gioknqwqtlqvviiosals.supabase.co";

export const SUPABASE_PUBLISHABLE_KEY =
  process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ||
  "sb_publishable_W26FFkha78k0UjIDQAUg2Q_1USY3dOW";

const SESSION_STORAGE_KEY = "atlas_supabase_session_v1";

export interface SupabaseUser {
  id: string;
  email: string;
  user_metadata?: {
    full_name?: string;
    name?: string;
  };
  created_at: string;
  email_confirmed_at?: string | null;
}

export interface SupabaseSession {
  access_token: string;
  refresh_token: string;
  expires_at: number; // unix seconds
  user: SupabaseUser;
}

export function getDisplayName(user: SupabaseUser): string {
  return (
    user.user_metadata?.full_name ||
    user.user_metadata?.name ||
    user.email.split("@")[0] ||
    "Atlas Kullanıcısı"
  );
}

export function toClientUser(user: SupabaseUser) {
  return {
    id: user.id,
    name: getDisplayName(user),
    email: user.email,
    createdAt: user.created_at || new Date().toISOString(),
  };
}

export function readSupabaseSession(): SupabaseSession | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = localStorage.getItem(SESSION_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as SupabaseSession;
    if (!parsed?.access_token || !parsed?.user?.id) return null;
    return parsed;
  } catch {
    return null;
  }
}

export function writeSupabaseSession(session: SupabaseSession | null): void {
  if (typeof window === "undefined") return;
  try {
    if (!session) {
      localStorage.removeItem(SESSION_STORAGE_KEY);
    } else {
      localStorage.setItem(SESSION_STORAGE_KEY, JSON.stringify(session));
    }
  } catch {
    // ignore storage errors
  }
}

function baseHeaders(accessToken?: string): Record<string, string> {
  const headers: Record<string, string> = {
    apikey: SUPABASE_PUBLISHABLE_KEY,
    "Content-Type": "application/json",
  };
  if (accessToken) {
    headers.Authorization = `Bearer ${accessToken}`;
  }
  return headers;
}

function translateAuthError(msg: string): string {
  const lower = msg.toLowerCase();
  if (lower.includes("invalid login credentials")) return "E-posta veya şifre hatalı.";
  if (lower.includes("email not confirmed")) {
    return "E-posta adresiniz henüz doğrulanmamış. Lütfen gelen 6 haneli doğrulama kodunu girin veya maildeki linke tıklayın.";
  }
  if (lower.includes("user already registered") || lower.includes("already been registered")) {
    return "Bu e-posta adresiyle kayıtlı bir hesap zaten var.";
  }
  if (lower.includes("token has expired") || lower.includes("invalid otp") || lower.includes("otp_expired")) {
    return "Doğrulama kodu geçersiz veya süresi dolmuş. Lütfen yeni kod isteyin.";
  }
  if (lower.includes("rate limit") || lower.includes("too many requests") || lower.includes("over_email_send_rate_limit")) {
    return "Çok sık doğrulama kodu istendi. Lütfen 60 saniye bekleyip tekrar deneyin.";
  }
  if (lower.includes("password should be at least")) {
    return "Şifre en az 6 karakter olmalıdır.";
  }
  return msg || "İşlem sırasında bir hata oluştu.";
}

export async function refreshSupabaseSessionIfNeeded(): Promise<SupabaseSession | null> {
  const session = readSupabaseSession();
  if (!session) return null;

  const nowSec = Math.floor(Date.now() / 1000);
  if (session.expires_at > nowSec + 90) {
    return session;
  }

  if (!session.refresh_token) {
    writeSupabaseSession(null);
    return null;
  }

  try {
    const res = await fetch(`${SUPABASE_URL}/auth/v1/token?grant_type=refresh_token`, {
      method: "POST",
      headers: baseHeaders(),
      body: JSON.stringify({ refresh_token: session.refresh_token }),
    });
    if (!res.ok) {
      writeSupabaseSession(null);
      return null;
    }
    const data = (await res.json()) as {
      access_token: string;
      refresh_token: string;
      expires_in?: number;
      expires_at?: number;
      user: SupabaseUser;
    };
    const next: SupabaseSession = {
      access_token: data.access_token,
      refresh_token: data.refresh_token || session.refresh_token,
      expires_at: data.expires_at ?? nowSec + (data.expires_in ?? 3600),
      user: data.user ?? session.user,
    };
    writeSupabaseSession(next);
    return next;
  } catch {
    return session;
  }
}

/**
 * Checks URL hash (e.g. #access_token=...&refresh_token=...&type=signup) after clicking a Supabase confirmation link.
 */
export async function consumeAuthHashFromUrl(): Promise<SupabaseSession | null> {
  if (typeof window === "undefined") return null;
  const hash = window.location.hash;
  if (!hash || !hash.includes("access_token=")) return null;

  const params = new URLSearchParams(hash.replace(/^#/, ""));
  const accessToken = params.get("access_token");
  const refreshToken = params.get("refresh_token") || "";
  const expiresIn = Number(params.get("expires_in") || "3600");
  if (!accessToken) return null;

  try {
    const res = await fetch(`${SUPABASE_URL}/auth/v1/user`, {
      headers: baseHeaders(accessToken),
    });
    if (!res.ok) return null;
    const user = (await res.json()) as SupabaseUser;
    const session: SupabaseSession = {
      access_token: accessToken,
      refresh_token: refreshToken,
      expires_at: Math.floor(Date.now() / 1000) + expiresIn,
      user,
    };
    writeSupabaseSession(session);
    // Clean sensitive token fragment from address bar
    window.history.replaceState({}, "", `${window.location.pathname}${window.location.search}`);
    await ensureProfileAndStarterWatchlist(session);
    return session;
  } catch {
    return null;
  }
}

export async function ensureProfileAndStarterWatchlist(session: SupabaseSession): Promise<void> {
  try {
    await fetch(`${SUPABASE_URL}/rest/v1/profiles`, {
      method: "POST",
      headers: {
        ...baseHeaders(session.access_token),
        Prefer: "resolution=merge-duplicates,return=minimal",
      },
      body: JSON.stringify({
        id: session.user.id,
        email: session.user.email,
        full_name: getDisplayName(session.user),
        updated_at: new Date().toISOString(),
      }),
    });

    const wlRes = await fetch(
      `${SUPABASE_URL}/rest/v1/watchlist_items?select=symbol&user_id=eq.${encodeURIComponent(session.user.id)}`,
      { headers: baseHeaders(session.access_token) }
    );
    if (wlRes.ok) {
      const existing = (await wlRes.json()) as Array<{ symbol: string }>;
      if (existing.length === 0) {
        const starter = ["GRAMALTIN", "BTCUSDT", "THYAO.IS", "NVDA"].map((symbol) => ({
          user_id: session.user.id,
          symbol,
        }));
        await fetch(`${SUPABASE_URL}/rest/v1/watchlist_items`, {
          method: "POST",
          headers: {
            ...baseHeaders(session.access_token),
            Prefer: "resolution=ignore-duplicates,return=minimal",
          },
          body: JSON.stringify(starter),
        });
      }
    }
  } catch {
    // Non-blocking profile bootstrap
  }
}

export async function sbSignUp(name: string, email: string, password: string): Promise<{
  needsVerification: boolean;
  session: SupabaseSession | null;
  error?: string;
}> {
  const redirectTo =
    typeof window !== "undefined" ? `${window.location.origin}/portfoy` : "https://atlas-ckwz.vercel.app/portfoy";

  const res = await fetch(
    `${SUPABASE_URL}/auth/v1/signup?redirect_to=${encodeURIComponent(redirectTo)}`,
    {
      method: "POST",
      headers: baseHeaders(),
      body: JSON.stringify({
        email: email.trim().toLowerCase(),
        password,
        data: { full_name: name.trim() },
      }),
    }
  );
  const data = (await res.json()) as {
    access_token?: string;
    refresh_token?: string;
    expires_in?: number;
    expires_at?: number;
    user?: SupabaseUser;
    id?: string;
    identities?: unknown[];
    error_description?: string;
    msg?: string;
    message?: string;
  };

  if (!res.ok) {
    return {
      needsVerification: false,
      session: null,
      error: translateAuthError(data.msg || data.error_description || data.message || "Kayıt başarısız."),
    };
  }

  // Supabase obfuscates duplicate emails by returning empty identities array when confirmations are enabled
  const userObj = data.user ?? (data.id ? (data as unknown as SupabaseUser) : undefined);
  if (Array.isArray((userObj as { identities?: unknown[] } | undefined)?.identities) && ((userObj as { identities?: unknown[] }).identities?.length ?? 0) === 0) {
    return {
      needsVerification: false,
      session: null,
      error: "Bu e-posta adresiyle kayıtlı bir hesap zaten var. Giriş yapmayı deneyin.",
    };
  }

  if (data.access_token && data.user) {
    const session: SupabaseSession = {
      access_token: data.access_token,
      refresh_token: data.refresh_token || "",
      expires_at: data.expires_at ?? Math.floor(Date.now() / 1000) + (data.expires_in ?? 3600),
      user: data.user,
    };
    writeSupabaseSession(session);
    await ensureProfileAndStarterWatchlist(session);
    return { needsVerification: false, session };
  }

  return { needsVerification: true, session: null };
}

export async function sbVerifySignupOtp(email: string, code: string): Promise<{
  session: SupabaseSession | null;
  error?: string;
}> {
  const cleanEmail = email.trim().toLowerCase();
  const cleanToken = code.replace(/\s+/g, "");

  for (const type of ["signup", "email"] as const) {
    const res = await fetch(`${SUPABASE_URL}/auth/v1/verify`, {
      method: "POST",
      headers: baseHeaders(),
      body: JSON.stringify({
        email: cleanEmail,
        token: cleanToken,
        type,
      }),
    });
    const data = (await res.json()) as {
      access_token?: string;
      refresh_token?: string;
      expires_in?: number;
      expires_at?: number;
      user?: SupabaseUser;
      msg?: string;
      error_description?: string;
      message?: string;
    };

    if (res.ok && data.access_token && data.user) {
      const session: SupabaseSession = {
        access_token: data.access_token,
        refresh_token: data.refresh_token || "",
        expires_at: data.expires_at ?? Math.floor(Date.now() / 1000) + (data.expires_in ?? 3600),
        user: data.user,
      };
      writeSupabaseSession(session);
      await ensureProfileAndStarterWatchlist(session);
      return { session };
    }

    if (type === "email") {
      return {
        session: null,
        error: translateAuthError(data.msg || data.error_description || data.message || "Doğrulama kodu geçersiz."),
      };
    }
  }

  return { session: null, error: "Doğrulama kodu doğrulanamadı." };
}

export async function sbResendSignupOtp(email: string): Promise<{ ok: boolean; error?: string }> {
  const res = await fetch(`${SUPABASE_URL}/auth/v1/resend`, {
    method: "POST",
    headers: baseHeaders(),
    body: JSON.stringify({
      type: "signup",
      email: email.trim().toLowerCase(),
    }),
  });
  if (res.ok) return { ok: true };
  const data = (await res.json().catch(() => ({}))) as { msg?: string; message?: string; error_description?: string };
  return {
    ok: false,
    error: translateAuthError(data.msg || data.error_description || data.message || "Kod tekrar gönderilemedi."),
  };
}

export async function sbSignIn(email: string, password: string): Promise<{
  session: SupabaseSession | null;
  unconfirmed?: boolean;
  error?: string;
}> {
  const res = await fetch(`${SUPABASE_URL}/auth/v1/token?grant_type=password`, {
    method: "POST",
    headers: baseHeaders(),
    body: JSON.stringify({
      email: email.trim().toLowerCase(),
      password,
    }),
  });
  const data = (await res.json()) as {
    access_token?: string;
    refresh_token?: string;
    expires_in?: number;
    expires_at?: number;
    user?: SupabaseUser;
    msg?: string;
    error_description?: string;
    error_code?: string;
  };

  if (!res.ok || !data.access_token || !data.user) {
    const rawMsg = data.msg || data.error_description || "";
    const unconfirmed =
      rawMsg.toLowerCase().includes("email not confirmed") ||
      data.error_code === "email_not_confirmed";
    return {
      session: null,
      unconfirmed,
      error: translateAuthError(rawMsg || "E-posta veya şifre hatalı."),
    };
  }

  const session: SupabaseSession = {
    access_token: data.access_token,
    refresh_token: data.refresh_token || "",
    expires_at: data.expires_at ?? Math.floor(Date.now() / 1000) + (data.expires_in ?? 3600),
    user: data.user,
  };
  writeSupabaseSession(session);
  await ensureProfileAndStarterWatchlist(session);
  return { session };
}

export async function sbSignOut(): Promise<void> {
  const session = readSupabaseSession();
  writeSupabaseSession(null);
  if (session?.access_token) {
    await fetch(`${SUPABASE_URL}/auth/v1/logout`, {
      method: "POST",
      headers: baseHeaders(session.access_token),
    }).catch(() => {});
  }
}

export async function sbUpdatePassword(newPassword: string): Promise<{ ok: boolean; error?: string }> {
  const session = await refreshSupabaseSessionIfNeeded();
  if (!session) return { ok: false, error: "Oturum bulunamadı." };
  const res = await fetch(`${SUPABASE_URL}/auth/v1/user`, {
    method: "PUT",
    headers: baseHeaders(session.access_token),
    body: JSON.stringify({ password: newPassword }),
  });
  if (res.ok) return { ok: true };
  const data = (await res.json().catch(() => ({}))) as { msg?: string; message?: string };
  return { ok: false, error: translateAuthError(data.msg || data.message || "Şifre güncellenemedi.") };
}

export async function sbRest<T>(
  tablePath: string,
  options: {
    method?: "GET" | "POST" | "PATCH" | "DELETE";
    body?: unknown;
    prefer?: string;
  } = {}
): Promise<{ ok: boolean; data: T | null; status: number }> {
  const session = await refreshSupabaseSessionIfNeeded();
  if (!session) return { ok: false, data: null, status: 401 };

  const headers = baseHeaders(session.access_token);
  if (options.prefer) headers.Prefer = options.prefer;

  const res = await fetch(`${SUPABASE_URL}/rest/v1/${tablePath}`, {
    method: options.method ?? "GET",
    headers,
    body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
    cache: "no-store",
  });

  if (!res.ok) return { ok: false, data: null, status: res.status };
  if (res.status === 204) return { ok: true, data: null, status: 204 };
  const text = await res.text();
  if (!text) return { ok: true, data: null, status: res.status };
  return { ok: true, data: JSON.parse(text) as T, status: res.status };
}
