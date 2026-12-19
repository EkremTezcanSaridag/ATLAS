import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { createSession, hashPassword } from "@/lib/auth";

export async function POST() {
  try {
    const demoEmail = "demo@finwick.app";
    let user = await prisma.user.findUnique({ where: { email: demoEmail } });

    if (!user) {
      user = await prisma.user.create({
        data: {
          email: demoEmail,
          name: "Demo Yatırımcı",
          passwordHash: hashPassword("demo1234"),
          watchlist: {
            create: [
              { symbol: "GRAMALTIN" },
              { symbol: "XAUUSD" },
              { symbol: "BTCUSDT" },
              { symbol: "THYAO.IS" },
              { symbol: "NVDA" },
            ],
          },
        },
      });
    }

    await createSession(user.id);
    return NextResponse.json({
      user: {
        id: user.id,
        name: user.name,
        email: user.email,
        createdAt: user.createdAt,
      },
    });
  } catch (error) {
    console.error("Demo login error:", error);
    return NextResponse.json(
      { error: "Demo oturumu başlatılamadı." },
      { status: 500 }
    );
  }
}
