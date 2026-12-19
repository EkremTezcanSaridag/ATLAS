"use client";

import React, { useMemo, useRef, useState } from "react";
import Link from "next/link";
import { Bot, Send, Sparkles, X } from "lucide-react";
import { useApp } from "@/components/AppProvider";
import { formatCompactMoney, formatPercent, formatPrice } from "@/lib/format";

interface ChatMessage {
  id: string;
  role: "user" | "assistant";
  text: string;
  symbolLink?: string;
}

const QUICK_PROMPTS = [
  "Piyasa genel durumu nasıl?",
  "En çok yükselenler hangileri?",
  "BTCUSDT yorumla",
  "GRAMALTIN analizi",
  "100.000 TL sepet öner",
];

export function AtlasAiWidget() {
  const { currency, snapshot } = useApp();
  const [open, setOpen] = useState(false);
  const [input, setInput] = useState("");
  const [messages, setMessages] = useState<ChatMessage[]>([
    {
      id: "welcome",
      role: "assistant",
      text: "Merhaba! Ben Atlas AI. 191 varlığın canlı fiyat, hacim ve 52 haftalık verilerini okuyarak anlık analiz yapabilirim. Ne sormak istersin?",
    },
  ]);
  const listRef = useRef<HTMLDivElement | null>(null);

  const quotes = useMemo(() => snapshot?.quotes ?? [], [snapshot]);

  const generateReply = (rawQuery: string): { text: string; symbolLink?: string } => {
    const q = rawQuery.trim().toLowerCase();
    if (!snapshot || quotes.length === 0) {
      return { text: "Piyasa verileri şu an yükleniyor, birkaç saniye sonra tekrar sorabilirsin." };
    }

    // 1. Top gainers / losers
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

    // 2. Portfolio / Basket suggestion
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

    // 3. FX / Macro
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

    // 4. Specific asset lookup
    const matched = quotes.find(
      (item) =>
        q.includes(item.symbol.toLowerCase()) ||
        q.includes(item.shortCode.toLowerCase()) ||
        q.includes(item.name.toLowerCase().split(" ")[0])
    );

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

  const handleSend = (textToSend?: string) => {
    const query = (textToSend ?? input).trim();
    if (!query) return;

    const userMsg: ChatMessage = { id: `u-${Date.now()}`, role: "user", text: query };
    const reply = generateReply(query);
    const botMsg: ChatMessage = {
      id: `a-${Date.now() + 1}`,
      role: "assistant",
      text: reply.text,
      symbolLink: reply.symbolLink,
    };

    setMessages((prev) => [...prev, userMsg, botMsg]);
    if (!textToSend) setInput("");
    setTimeout(() => {
      listRef.current?.scrollTo({ top: listRef.current.scrollHeight, behavior: "smooth" });
    }, 40);
  };

  return (
    <div className="fixed bottom-4 right-4 z-40 print:hidden">
      {open ? (
        <div className="flex h-[460px] w-[340px] flex-col overflow-hidden rounded-xl border border-line-strong bg-panel shadow-2xl sm:w-[370px]">
          <div className="flex items-center justify-between border-b border-line bg-subtle px-3.5 py-2.5">
            <div className="flex items-center gap-2">
              <div className="flex h-6 w-6 items-center justify-center rounded-md bg-accent-soft text-accent">
                <Sparkles className="h-3.5 w-3.5" />
              </div>
              <div>
                <p className="text-xs font-bold text-ink">Atlas AI Asistan</p>
                <p className="font-mono text-[9px] text-up">● 191 Varlık Canlı Bağlı</p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setOpen(false)}
              className="rounded p-1 text-ink-faint hover:bg-elevated hover:text-ink"
              aria-label="Kapat"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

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
          </div>

          <div className="flex gap-1 overflow-x-auto border-t border-line bg-subtle/60 px-2.5 py-1.5">
            {QUICK_PROMPTS.map((qp) => (
              <button
                key={qp}
                type="button"
                onClick={() => handleSend(qp)}
                className="shrink-0 rounded border border-line bg-panel px-2 py-0.5 text-[10px] text-ink-muted hover:border-accent hover:text-ink"
              >
                {qp}
              </button>
            ))}
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              handleSend();
            }}
            className="flex items-center gap-1.5 border-t border-line p-2.5"
          >
            <input
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder="Örn. THYAO nasıl, en çok yükselenler..."
              className="fw-input py-1.5 text-xs"
            />
            <button type="submit" className="fw-btn-primary shrink-0 px-2.5 py-1.5" aria-label="Gönder">
              <Send className="h-3.5 w-3.5" />
            </button>
          </form>
        </div>
      ) : (
        <button
          type="button"
          onClick={() => setOpen(true)}
          className="flex items-center gap-2 rounded-full border border-accent/50 bg-panel px-4 py-2.5 text-xs font-bold text-ink shadow-xl transition hover:scale-105 hover:border-accent"
        >
          <Bot className="h-4 w-4 text-accent" />
          <span>Atlas AI</span>
        </button>
      )}
    </div>
  );
}
