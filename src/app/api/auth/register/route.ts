import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { createSession, hashPassword } from "@/lib/auth";

const registerSchema = z.object({
  name: z.string().trim().min(2, "Ad en az 2 karakter olmalıdır.").max(60),
  email: z.string().trim().email("Geçerli bir e-posta adresi girin.").toLowerCase(),
  password: z.string().min(6, "Şifre en az 6 karakter olmalıdır.").max(100),
});

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const parsed = registerSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Geçersiz form verisi." },
        { status: 400 }
      );
    }

    const { name, email, password } = parsed.data;
    const existing = await prisma.user.findUnique({ where: { email } });
    if (existing) {
      return NextResponse.json(
        { error: "Bu e-posta adresi ile kayıtlı bir hesap zaten var." },
        { status: 409 }
      );
    }

    const user = await prisma.user.create({
      data: {
        name,
        email,
        passwordHash: hashPassword(password),
        watchlist: {
          create: [
            { symbol: "GRAMALTIN" },
            { symbol: "BTCUSDT" },
            { symbol: "THYAO.IS" },
            { symbol: "NVDA" },
          ],
        },
      },
      select: {
        id: true,
        name: true,
        email: true,
        createdAt: true,
      },
    });

    await createSession(user.id);
    return NextResponse.json({ user }, { status: 201 });
  } catch (error) {
    console.error("Register error:", error);
    return NextResponse.json(
      { error: "Kayıt işlemi sırasında beklenmeyen bir hata oluştu." },
      { status: 500 }
    );
  }
}
