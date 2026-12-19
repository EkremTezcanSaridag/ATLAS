import { NextRequest, NextResponse } from "next/server";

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
            !id.includes("orpheus")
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

export async function POST(req: NextRequest) {
  const apiKey = process.env.GROQ_API_KEY || process.env.groq;
  if (!apiKey) {
    return NextResponse.json(
      { error: "GROQ_API_KEY tanımlı değil." },
      { status: 503 }
    );
  }

  try {
    const body = await req.json();
    const query = String(body?.query ?? "").trim();
    const context = String(body?.context ?? "").trim();

    if (!query) {
      return NextResponse.json({ error: "Soru boş olamaz." }, { status: 400 });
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
        temperature: 0.4,
        max_tokens: 350,
        messages: [
          {
            role: "system",
            content:
              "Sen Atlas finans terminalinin samimi, kısa ve net konuşan Türkçe finans asistanısın. Yatırım tavsiyesi vermeden elindeki canlı verilerle özet analiz yap. Maksimum 4-5 cümle kullan.",
          },
          {
            role: "user",
            content: context
              ? `Canlı Piyasa Bağlamı:\n${context}\n\nKullanıcı Sorusu: ${query}`
              : query,
          },
        ],
      }),
    });

    if (!res.ok) {
      const errText = await res.text().catch(() => "");
      return NextResponse.json(
        { error: errText || "Groq API yanıt vermedi." },
        { status: res.status }
      );
    }

    const data = await res.json();
    const text = data?.choices?.[0]?.message?.content?.trim();
    if (!text) {
      return NextResponse.json({ error: "Boş yanıt." }, { status: 502 });
    }

    return NextResponse.json({ text, model });
  } catch {
    return NextResponse.json({ error: "Sunucu hatası." }, { status: 500 });
  }
}
