import { NextRequest, NextResponse } from "next/server";

export interface NewsBriefResult {
  detailedSummary: string;
  keyTakeaways: string[];
  marketImpact: string;
  affectedSymbols: Array<{ symbol: string; label: string }>;
  poweredBy: "GROQ_AI" | "ATLAS_ENGINE";
  model?: string;
}

const briefCache = new Map<string, { data: NewsBriefResult; expiresAt: number }>();

async function pickGroqModel(apiKey: string): Promise<string> {
  try {
    const res = await fetch("https://api.groq.com/openai/v1/models", {
      headers: { Authorization: `Bearer ${apiKey}` },
    });
    if (res.ok) {
      const data = await res.json();
      const models: Array<{ id: string }> = Array.isArray(data?.data) ? data.data : [];
      const chatModels = models
        .map((m) => m.id)
        .filter(
          (id) =>
            !id.includes("whisper") &&
            !id.includes("guard") &&
            !id.includes("tts") &&
            !id.includes("orpheus") &&
            !id.includes("prompt-guard")
        );
      const preferred =
        chatModels.find((id) => id.includes("llama-3.3")) ??
        chatModels.find((id) => id.includes("llama-3.1")) ??
        chatModels.find((id) => id.includes("llama")) ??
        chatModels.find((id) => id.includes("qwen")) ??
        chatModels[0];
      if (preferred) return preferred;
    }
  } catch {}
  return "llama-3.3-70b-versatile";
}

async function tryFetchArticleSnippet(url: string): Promise<string> {
  if (!url || url === "#" || !url.startsWith("http")) return "";
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 2500);
  try {
    const res = await fetch(url, {
      signal: controller.signal,
      headers: {
        "User-Agent": "Mozilla/5.0 (compatible; AtlasFinance/1.3)",
        Accept: "text/html,application/xhtml+xml",
      },
      cache: "no-store",
    });
    if (!res.ok) return "";
    const html = await res.text();
    const parts: string[] = [];

    const ogDesc = html.match(
      /<meta[^>]+(?:property=["']og:description["']|name=["']description["'])[^>]+content=["']([^"']{30,600})["']/i
    );
    if (ogDesc?.[1]) parts.push(ogDesc[1]);

    const pMatches = html.match(/<p[^>]*>([\s\S]*?)<\/p>/gi) ?? [];
    for (const p of pMatches.slice(0, 12)) {
      const clean = p
        .replace(/<[^>]+>/g, " ")
        .replace(/&nbsp;/g, " ")
        .replace(/&amp;/g, "&")
        .replace(/&quot;/g, '"')
        .replace(/&#39;/g, "'")
        .replace(/\s+/g, " ")
        .trim();
      if (clean.length >= 60 && !/cookie|çerez|abone ol|giriş yap|javascript/i.test(clean)) {
        parts.push(clean);
      }
      if (parts.join(" ").length > 1400) break;
    }

    return parts.join("\n").slice(0, 1600);
  } catch {
    return "";
  } finally {
    clearTimeout(timer);
  }
}

function inferAffectedSymbols(
  text: string,
  category: string
): Array<{ symbol: string; label: string }> {
  const lower = text.toLowerCase();
  const list: Array<{ symbol: string; label: string }> = [];
  const add = (symbol: string, label: string) => {
    if (!list.some((x) => x.symbol === symbol)) list.push({ symbol, label });
  };

  if (/altın|altin|ons|gold|reel varlık|emtia/.test(lower) || category === "ALTIN") {
    add("GRAMALTIN", "Gram Altın");
    add("XAUUSD", "Ons Altın");
  }
  if (/gümüş|gumus|silver/.test(lower)) add("XAGUSD", "Ons Gümüş");
  if (/petrol|brent|enerji|opec/.test(lower)) add("BRENT", "Brent Petrol");
  if (/bitcoin|btc|kripto|crypto|etf/.test(lower) || category === "KRIPTO") {
    add("BTCUSDT", "Bitcoin");
    add("ETHUSDT", "Ethereum");
  }
  if (/solana|sol /.test(lower)) add("SOLUSDT", "Solana");
  if (/bist|borsa istanbul|tcmb|tl|türkiye|enflasyon/.test(lower)) {
    add("XU100.IS", "BIST 100");
    add("USDTRY", "USD/TRY");
  }
  if (/fed|abd|dolar|nasdaq|s&p|wall street|yapay zeka|yapay zekâ|ai|nvidia/.test(lower)) {
    add("SPX", "S&P 500");
    add("NVDA", "NVIDIA");
  }
  if (/thyao|havacılık/.test(lower)) add("THYAO.IS", "THYAO");
  if (/asels|savunma/.test(lower)) add("ASELS.IS", "ASELS");

  if (list.length === 0) {
    add("GRAMALTIN", "Gram Altın");
    add("XU100.IS", "BIST 100");
    add("BTCUSDT", "Bitcoin");
  }
  return list.slice(0, 4);
}

function buildFallbackBrief(
  title: string,
  summary: string,
  category: string,
  source: string
): NewsBriefResult {
  const baseSummary =
    summary && summary.length > 45 && !summary.startsWith("Güncel finans ve piyasa")
      ? summary
      : `${source} kaynaklı "${title}" başlıklı gelişme, ${category} piyasalarında yatırımcı fiyatlamalarını ve kısa vadeli risk iştahını yakından ilgilendiriyor.`;

  return {
    detailedSummary: `${baseSummary}\n\nKüresel ve yurt içi piyasalarda benzer makro başlıklar öncelikle dolar likiditesi, faiz beklentileri ve güvenli liman talebi üzerinden fiyatlanır. Yatırımcılar bu tür gelişmelerde tek bir başlık yerine trend yönünü, hacim teyidini ve destek/direnç bölgelerini birlikte takip eder.`,
    keyTakeaways: [
      `Haberin ana odağı ${category} tarafındaki beklenti ve fiyatlama dengesi.`,
      "Kısa vadeli oynaklık artışlarında alış-satış makası ve işlem hacmi yakından izlenmeli.",
      "Portföy riskini sınırlamak için tek bir varlık yerine çoklu varlık dağılımı önem taşır.",
    ],
    marketImpact:
      "Gelişmenin etkileri en hızlı şekilde ilgili endeks, döviz kuru ve yüksek likiditeli majör varlıklarda hissedilir.",
    affectedSymbols: inferAffectedSymbols(`${title} ${summary}`, category),
    poweredBy: "ATLAS_ENGINE",
  };
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const title = String(body?.title ?? "").trim();
    const summary = String(body?.summary ?? "").trim();
    const source = String(body?.source ?? "Piyasa Kaynağı").trim();
    const url = String(body?.url ?? "").trim();
    const category = String(body?.category ?? "MAKRO").trim();
    const force = Boolean(body?.force);

    if (!title) {
      return NextResponse.json({ error: "Haber başlığı gerekli." }, { status: 400 });
    }

    const cacheKey = `${source}:${title}`;
    const cached = briefCache.get(cacheKey);
    if (!force && cached && cached.expiresAt > Date.now()) {
      return NextResponse.json(cached.data);
    }

    const apiKey = process.env.GROQ_API_KEY || process.env.groq;
    const scrapedSnippet = await tryFetchArticleSnippet(url);
    const affectedSymbols = inferAffectedSymbols(`${title} ${summary} ${scrapedSnippet}`, category);

    if (!apiKey) {
      const fb = buildFallbackBrief(title, summary, category, source);
      return NextResponse.json(fb);
    }

    const model = await pickGroqModel(apiKey);
    const res = await fetch("https://api.groq.com/openai/v1/chat/completions", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        model,
        temperature: 0.35,
        max_tokens: 650,
        response_format: { type: "json_object" },
        messages: [
          {
            role: "system",
            content:
              "Sen Atlas finans terminalinin Türkçe finans editörüsün. Sana verilen haber başlığı ve varsa makale metnine dayanarak yatırımcıların kolayca anlayacağı, detaylı ama sade bir Türkçe analiz hazırla. Yatırım tavsiyesi verme. SADECE geçerli bir JSON objesi döndür:\n" +
              '{"detailedSummary": "İki paragraftan oluşan (arada \\n\\n ile) kapsamlı Türkçe açıklama ve arka plan özeti.", "keyTakeaways": ["1. net madde", "2. net madde", "3. net madde"], "marketImpact": "Altın, BIST, ABD hisseleri, kripto veya döviz üzerindeki olası etkiyi anlatan 2-3 cümle."}',
          },
          {
            role: "user",
            content:
              `Kaynak: ${source}\nKategori: ${category}\nBaşlık: ${title}\nRSS Özeti: ${summary || "Yok"}\n` +
              (scrapedSnippet ? `Makale Metni Kesiti:\n${scrapedSnippet}` : "Makale metni alınamadı; başlık ve finansal bağlam üzerinden kapsamlı, anlaşılır Türkçe özet ve piyasa yorumu üret."),
          },
        ],
      }),
    });

    if (!res.ok) {
      const fb = buildFallbackBrief(title, summary, category, source);
      return NextResponse.json(fb);
    }

    const data = await res.json();
    const rawContent = data?.choices?.[0]?.message?.content?.trim();
    if (!rawContent) {
      const fb = buildFallbackBrief(title, summary, category, source);
      return NextResponse.json(fb);
    }

    const parsed = JSON.parse(rawContent) as Partial<NewsBriefResult>;
    const result: NewsBriefResult = {
      detailedSummary:
        typeof parsed.detailedSummary === "string" && parsed.detailedSummary.length > 30
          ? parsed.detailedSummary
          : buildFallbackBrief(title, summary, category, source).detailedSummary,
      keyTakeaways:
        Array.isArray(parsed.keyTakeaways) && parsed.keyTakeaways.length > 0
          ? parsed.keyTakeaways.map(String).slice(0, 4)
          : buildFallbackBrief(title, summary, category, source).keyTakeaways,
      marketImpact:
        typeof parsed.marketImpact === "string" && parsed.marketImpact.length > 20
          ? parsed.marketImpact
          : buildFallbackBrief(title, summary, category, source).marketImpact,
      affectedSymbols,
      poweredBy: "GROQ_AI",
      model,
    };

    briefCache.set(cacheKey, { data: result, expiresAt: Date.now() + 1000 * 60 * 30 });
    return NextResponse.json(result);
  } catch {
    return NextResponse.json(
      buildFallbackBrief("Piyasa Gelişmesi", "", "MAKRO", "Atlas"),
      { status: 200 }
    );
  }
}
