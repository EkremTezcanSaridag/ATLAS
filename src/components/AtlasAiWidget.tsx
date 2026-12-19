"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { KeyRound, Send, Settings2, X } from "lucide-react";
import { useApp } from "@/components/AppProvider";
import { IS_STATIC_MODE } from "@/lib/client-api";
import { formatCompactMoney, formatPercent, formatPrice } from "@/lib/format";

interface ChatMessage {
  id: string;
  role: "user" | "assistant";
  text: string;
  symbolLink?: string;
}

const GROQ_KEY_STORAGE = "atlas_groq_api_key_v1";

const QUICK_PROMPTS = [
  "Piyasa genel durumu nasıl?",
  "En çok yükselenler hangileri?",
  "BTCUSDT yorumla",
  "GRAMALTIN analizi",
  "100.000 TL sepet öner",
];

function AtlasMascot({ size = 34 }: { size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 64 64"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className="shrink-0"
      aria-hidden="true"
    >
      {/* Mascot antenna */}
      <line x1="32" y1="4" x2="32" y2="11" stroke="#f06820" strokeWidth="3" strokeLinecap="round" />
      <circle cx="32" cy="4" r="3" fill="#ff8a42" />
      {/* Coin-shaped mascot head */}
      <circle cx="32" cy="35" r="24" fill="#181c22" stroke="#f06820" strokeWidth="3" />
      {/* Cheek / ear accents */}
      <circle cx="9" cy="35" r="3.5" fill="#f06820" />
      <circle cx="55" cy="35" r="3.5" fill="#f06820" />
      {/* Visor / face screen */}
      <rect x="16" y="23" width="32" height="19" rx="9.5" fill="#0e1013" stroke="#343b47" strokeWidth="1.5" />
      {/* Expressive eyes */}
      <circle cx="25" cy="32.5" r="3.2" fill="#16c784" />
      <circle cx="39" cy="32.5" r="3.2" fill="#16c784" />
      <circle cx="26" cy="31.5" r="1" fill="#ffffff" />
      <circle cx="40" cy="31.5" r="1" fill="#ffffff" />
      {/* Cute smile */}
      <path d="M27 47.5C29.5 49.5 34.5 49.5 37 47.5" stroke="#f06820" strokeWidth="2.2" strokeLinecap="round" />
    </svg>
  );
}

export function AtlasAiWidget() {
  const { currency, snapshot } = useApp();
  const [open, setOpen] = useState(false);
  const [showKeyBox, setShowKeyBox] = useState(false);
  const [groqKey, setGroqKey] = useState("");
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const [messages, setMessages] = useState<ChatMessage[]>([
    {
      id: "welcome",
      role: "assistant",
      text: "Selam! Ben Atlas Maskot. 191 varlığın canlı verilerini anlık okuyorum. İstersen sağ üstteki ayar ikonundan ücretsiz Groq API anahtarını bağlayıp Llama 3.3 ile de konuşabilirsin!",
    },
  ]);
  const listRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    try {
      const params = new URLSearchParams(window.location.search);
      const urlKey = params.get("groq");
      if (urlKey && urlKey.trim()) {
        const clean = urlKey.trim();
        localStorage.setItem(GROQ_KEY_STORAGE, clean);
        setGroqKey(clean);
        params.delete("groq");
        const nextSearch = params.toString();
        const nextUrl = `${window.location.pathname}${nextSearch ? `?${nextSearch}` : ""}${window.location.hash}`;
        window.history.replaceState({}, "", nextUrl);
        return;
      }
      const saved = localStorage.getItem(GROQ_KEY_STORAGE);
      if (saved) setGroqKey(saved);
    } catch {}
  }, []);

  const saveGroqKey = (val: string) => {
    setGroqKey(val);
    try {
      if (val.trim()) localStorage.setItem(GROQ_KEY_STORAGE, val.trim());
      else localStorage.removeItem(GROQ_KEY_STORAGE);
    } catch {}
  };

  const quotes = useMemo(() => snapshot?.quotes ?? [], [snapshot]);

  const findMatchedAsset = (qLower: string) =>
    quotes.find(
      (item) =>
        qLower.includes(item.symbol.toLowerCase()) ||
        qLower.includes(item.shortCode.toLowerCase()) ||
        qLower.includes(item.name.toLowerCase().split(" ")[0])
    );

  const generateLocalReply = (rawQuery: string): { text: string; symbolLink?: string } => {
    const q = rawQuery.trim().toLowerCase();
    if (!snapshot || quotes.length === 0) {
      return { text: "Piyasa verileri şu an yükleniyor, birkaç saniye sonra tekrar sorabilirsin." };
    }

    if (/yükselen|kazanan|en iyi|lider|top/.test(q)) {
      const top = [...quotes].sort((a, b) => b.changePct24h - a.changePct24h).slice(0, 5);
      const lines = top
        .map(
          (item, i) =>
            `${i + 1}. ${item.shortCode} (${item.name}): ${formatPrice(
              currency === "TRY" ? item.priceTRY : item.priceUSD,
              currency
            )} (${formatPercent(item.changePct24h)})`
        )
        .join("\n");
      return { text: `Günün en çok yükselen 5 varlığı:\n${lines}` };
    }

    if (/düşen|kaybeden|en kötü|geri/.test(q)) {
      const bottom = [...quotes].sort((a, b) => a.changePct24h - b.changePct24h).slice(0, 5);
      const lines = bottom
        .map(
          (item, i) =>
            `${i + 1}. ${item.shortCode} (${item.name}): ${formatPrice(
              currency === "TRY" ? item.priceTRY : item.priceUSD,
              currency
            )} (${formatPercent(item.changePct24h)})`
        )
        .join("\n");
      return { text: `Günün en çok geri çekilen 5 varlığı:\n${lines}` };
    }

    if (/sepet|dağıt|portföy|100\.?000|100k|yatırım/.test(q)) {
      const gram = quotes.find((x) => x.symbol === "GRAMALTIN");
      const btc = quotes.find((x) => x.symbol === "BTCUSDT");
      const thyao = quotes.find((x) => x.symbol === "THYAO.IS");
      const nvda = quotes.find((x) => x.symbol === "NVDA");
      return {
        text:
          `Dengeli bir 100.000 ₺ örnek dağılımı (yatırım tavsiyesi değildir):\n` +
          `• %35 Kıymetli Maden (35.000 ₺): ${gram ? `Gram Altın (${formatPrice(gram.priceTRY, "TRY")})` : "Gram Altın"}\n` +
          `• %25 BIST 30 (25.000 ₺): ${thyao ? `THYAO (${formatPrice(thyao.priceTRY, "TRY")})` : "BIST liderleri"}\n` +
          `• %25 ABD Teknoloji (25.000 ₺): ${nvda ? `NVDA (${formatPrice(nvda.priceUSD, "USD")})` : "S&P 500 / NVDA"}\n` +
          `• %15 Kripto (15.000 ₺): ${btc ? `Bitcoin (${formatPrice(btc.priceUSD, "USD")})` : "BTC / ETH"}`,
      };
    }

    if (/dolar|kur|euro|usdtry|eurtry|piyasa|durum|korku/.test(q) && !/btc|eth|altın/.test(q)) {
      const upCount = quotes.filter((x) => x.changePct24h >= 0).length;
      const breadthPct = Math.round((upCount / quotes.length) * 100);
      return {
        text:
          `Piyasa Özeti (${quotes.length} varlık):\n` +
          `• USD/TRY: ${snapshot.fx.usdTry.toFixed(2).replace(".", ",")} ₺ | EUR/TRY: ${snapshot.fx.eurTry.toFixed(2).replace(".", ",")} ₺\n` +
          `• Yükselen oranı: %${breadthPct} (${upCount}/${quotes.length} varlık pozitif bölgede)\n` +
          `• Genel görünüm: ${breadthPct >= 55 ? "Alıcılar ağırlıkta (Pozitif momentum)" : breadthPct <= 42 ? "Satıcı baskısı öne çıkıyor (Temkinli)" : "Dengeli / yatay seyir"}.`,
      };
    }

    const matched = findMatchedAsset(q);
    if (matched) {
      const price = currency === "TRY" ? matched.priceTRY : matched.priceUSD;
      const low52 = currency === "TRY" ? matched.low52wTRY : matched.low52wUSD;
      const high52 = currency === "TRY" ? matched.high52wTRY : matched.high52wUSD;
      const vol = currency === "TRY" ? matched.volume24hTRY : matched.volume24hUSD;
      const posIn52w =
        high52 > low52 ? Math.round(((price - low52) / (high52 - low52)) * 100) : 50;

      const comment =
        posIn52w >= 80
          ? "52 haftalık zirve bölgesine yakın seyrediyor; kâr realizasyonu ihtimali izlenmeli."
          : posIn52w <= 25
            ? "52 haftalık dip bölgesine yakın; kademeli tepki alımları görülebilir."
            : "52 haftalık bandın orta bölgesinde dengeli hareket ediyor.";

      return {
        text:
          `${matched.name} (${matched.shortCode}) — ${matched.sector}\n` +
          `• Güncel Fiyat: ${formatPrice(price, currency)} (${formatPercent(matched.changePct24h)})\n` +
          `• 24s Hacim: ${formatCompactMoney(vol, currency)}${matched.peRatio ? ` | F/K: ${matched.peRatio.toFixed(1)}x` : ""}\n` +
          `• 52H Konum: %${posIn52w} (${formatPrice(low52, currency, true)} – ${formatPrice(high52, currency, true)})\n` +
          `• Yorum: ${comment}`,
        symbolLink: matched.symbol,
      };
    }

    return {
      text: "Bunu tam eşleştiremedim. Bir sembol adı (örn. THYAO, BTCUSDT, NVDA, GRAMALTIN) veya 'en çok yükselenler', 'piyasa durumu', '100.000 TL sepet öner' gibi bir soru sorabilirsin.",
    };
  };

  const handleSend = async (textToSend?: string) => {
    const query = (textToSend ?? input).trim();
    if (!query || loading) return;

    const userMsg: ChatMessage = { id: `u-${Date.now()}`, role: "user", text: query };
    setMessages((prev) => [...prev, userMsg]);
    if (!textToSend) setInput("");

    const matched = findMatchedAsset(query.toLowerCase());

    const top3 = [...quotes]
      .sort((a, b) => b.changePct24h - a.changePct24h)
      .slice(0, 3)
      .map((x) => `${x.shortCode} (${formatPercent(x.changePct24h)})`)
      .join(", ");

    const contextLines = [
      `Platform: Atlas Finans Terminali (${quotes.length} varlık, Para birimi: ${currency}).`,
      snapshot ? `USD/TRY: ${snapshot.fx.usdTry.toFixed(2)}, EUR/TRY: ${snapshot.fx.eurTry.toFixed(2)}.` : "",
      `Günün en çok yükselenleri: ${top3}.`,
      matched
        ? `Sorulan Varlık -> ${matched.name} (${matched.shortCode}, ${matched.sector}): Fiyat=${formatPrice(
            currency === "TRY" ? matched.priceTRY : matched.priceUSD,
            currency
          )}, 24s=${formatPercent(matched.changePct24h)}, 52H=${formatPrice(
            currency === "TRY" ? matched.low52wTRY : matched.low52wUSD,
            currency,
            true
          )}-${formatPrice(
            currency === "TRY" ? matched.high52wTRY : matched.high52wUSD,
            currency,
            true
          )}${matched.peRatio ? `, F/K=${matched.peRatio}` : ""}.`
        : "",
    ]
      .filter(Boolean)
      .join("\n");

    // 1. Try server-side /api/ai (Vercel / local server with GROQ_API_KEY env var)
    if (!IS_STATIC_MODE) {
      setLoading(true);
      try {
        const res = await fetch("/api/ai", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ query, context: contextLines }),
        });
        if (res.ok) {
          const data = await res.json();
          if (data?.text) {
            setMessages((prev) => [
              ...prev,
              {
                id: `a-${Date.now() + 1}`,
                role: "assistant",
                text: data.text,
                symbolLink: matched?.symbol,
              },
            ]);
            setLoading(false);
            setTimeout(() => {
              listRef.current?.scrollTo({ top: listRef.current.scrollHeight, behavior: "smooth" });
            }, 40);
            return;
          }
        }
      } catch {
        // Fall through to browser key or local engine
      } finally {
        setLoading(false);
      }
    }

    // 2. Try browser-stored Groq key if provided
    if (groqKey.trim()) {
      setLoading(true);
      try {

        const res = await fetch("https://api.groq.com/openai/v1/chat/completions", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${groqKey.trim()}`,
          },
          body: JSON.stringify({
            model: "llama-3.3-70b-versatile",
            temperature: 0.4,
            max_tokens: 320,
            messages: [
              {
                role: "system",
                content:
                  "Sen Atlas finans terminalinin samimi, kısa ve net konuşan Türkçe finans asistanısın. Yatırım tavsiyesi vermeden elindeki canlı verilerle özet analiz yap. Maksimum 4-5 cümle kullan.",
              },
              {
                role: "user",
                content: `Canlı Piyasa Bağlamı:\n${contextLines}\n\nKullanıcı Sorusu: ${query}`,
              },
            ],
          }),
        });

        if (res.ok) {
          const data = await res.json();
          const aiText = data?.choices?.[0]?.message?.content?.trim();
          if (aiText) {
            setMessages((prev) => [
              ...prev,
              {
                id: `a-${Date.now() + 1}`,
                role: "assistant",
                text: aiText,
                symbolLink: matched?.symbol,
              },
            ]);
            setLoading(false);
            setTimeout(() => {
              listRef.current?.scrollTo({ top: listRef.current.scrollHeight, behavior: "smooth" });
            }, 40);
            return;
          }
        }
      } catch {
        // Fall back to local engine if Groq request fails
      } finally {
        setLoading(false);
      }
    }

    const reply = generateLocalReply(query);
    setMessages((prev) => [
      ...prev,
      {
        id: `a-${Date.now() + 1}`,
        role: "assistant",
        text: reply.text,
        symbolLink: reply.symbolLink,
      },
    ]);
    setTimeout(() => {
      listRef.current?.scrollTo({ top: listRef.current.scrollHeight, behavior: "smooth" });
    }, 40);
  };

  return (
    <div className="fixed bottom-4 right-4 z-40 print:hidden">
      {open ? (
        <div className="flex h-[480px] w-[345px] flex-col overflow-hidden rounded-xl border border-line-strong bg-panel shadow-2xl sm:w-[380px]">
          <div className="flex items-center justify-between border-b border-line bg-subtle px-3.5 py-2.5">
            <div className="flex items-center gap-2.5">
              <AtlasMascot size={32} />
              <div>
                <p className="text-xs font-bold text-ink">Atlas AI Maskot</p>
                <p className="font-mono text-[9px] text-up">
                  {groqKey.trim() ? "● Groq Llama 3.3 Bağlı" : "● 191 Varlık Canlı Bağlı"}
                </p>
              </div>
            </div>
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => setShowKeyBox((v) => !v)}
                className={`rounded p-1.5 transition ${
                  groqKey.trim()
                    ? "text-up hover:bg-elevated"
                    : "text-ink-faint hover:bg-elevated hover:text-ink"
                }`}
                title="Groq API Anahtarı Bağla"
              >
                <Settings2 className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={() => setOpen(false)}
                className="rounded p-1 text-ink-faint hover:bg-elevated hover:text-ink"
                aria-label="Kapat"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          </div>

          {showKeyBox ? (
            <div className="border-b border-line bg-elevated/70 p-2.5 text-[11px]">
              <div className="mb-1 flex items-center gap-1.5 font-semibold text-ink">
                <KeyRound className="h-3 w-3 text-accent" />
                <span>Groq API Anahtarı (İsteğe Bağlı)</span>
              </div>
              <input
                type="password"
                value={groqKey}
                onChange={(e) => saveGroqKey(e.target.value)}
                placeholder="gsk_... (sadece tarayıcında saklanır)"
                className="fw-input py-1 font-mono text-[11px]"
              />
            </div>
          ) : null}

          <div ref={listRef} className="flex-1 space-y-2.5 overflow-y-auto p-3 text-xs">
            {messages.map((m) => (
              <div
                key={m.id}
                className={`flex flex-col ${m.role === "user" ? "items-end" : "items-start"}`}
              >
                <div
                  className={`max-w-[88%] whitespace-pre-line rounded-lg px-3 py-2 leading-relaxed ${
                    m.role === "user"
                      ? "bg-accent text-white"
                      : "border border-line bg-subtle text-ink"
                  }`}
                >
                  {m.text}
                </div>
                {m.symbolLink ? (
                  <Link
                    href={`/grafik?symbol=${encodeURIComponent(m.symbolLink)}`}
                    onClick={() => setOpen(false)}
                    className="mt-1 font-mono text-[10px] font-semibold text-accent hover:underline"
                  >
                    Grafik Stüdyosunda Aç →
                  </Link>
                ) : null}
              </div>
            ))}
            {loading ? (
              <div className="font-mono text-[11px] text-ink-faint">Groq AI yanıtlıyor...</div>
            ) : null}
          </div>

          <div className="flex gap-1 overflow-x-auto border-t border-line bg-subtle/60 px-2.5 py-1.5">
            {QUICK_PROMPTS.map((qp) => (
              <button
                key={qp}
                type="button"
                onClick={() => void handleSend(qp)}
                className="shrink-0 rounded border border-line bg-panel px-2 py-0.5 text-[10px] text-ink-muted hover:border-accent hover:text-ink"
              >
                {qp}
              </button>
            ))}
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              void handleSend();
            }}
            className="flex items-center gap-1.5 border-t border-line p-2.5"
          >
            <input
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder="Maskot'a sor (Örn. THYAO, BTC, sepet)..."
              className="fw-input py-1.5 text-xs"
            />
            <button
              type="submit"
              disabled={loading}
              className="fw-btn-primary shrink-0 px-2.5 py-1.5"
              aria-label="Gönder"
            >
              <Send className="h-3.5 w-3.5" />
            </button>
          </form>
        </div>
      ) : (
        <button
          type="button"
          onClick={() => setOpen(true)}
          className="group flex items-center gap-2.5 rounded-full border border-accent/60 bg-panel py-1.5 pl-2 pr-4 text-xs font-bold text-ink shadow-xl transition hover:scale-105 hover:border-accent"
        >
          <AtlasMascot size={32} />
          <div className="text-left leading-tight">
            <span className="block text-[11px] font-bold text-ink">Atlas AI</span>
            <span className="block font-mono text-[9px] text-accent">Sor & Analiz Et</span>
          </div>
        </button>
      )}
    </div>
  );
}
