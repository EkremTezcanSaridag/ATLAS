import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { getCurrentUser } from "@/lib/auth";

export async function GET(request: Request) {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ drawings: [] });
  }

  const { searchParams } = new URL(request.url);
  const symbol = searchParams.get("symbol");
  const timeframe = searchParams.get("timeframe");

  const drawings = await prisma.chartDrawing.findMany({
    where: {
      userId: user.id,
      ...(symbol ? { symbol } : {}),
      ...(timeframe ? { timeframe } : {}),
    },
    orderBy: { createdAt: "asc" },
  });

  return NextResponse.json({
    drawings: drawings.map((d) => ({
      ...d,
      points: JSON.parse(d.points) as Array<{ time: number; price: number }>,
    })),
  });
}

const drawingSchema = z.object({
  symbol: z.string().min(1),
  timeframe: z.string().default("1D"),
  tool: z.enum(["TRENDLINE", "HORIZONTAL", "RAY", "RECTANGLE", "FIB", "TEXT"]),
  points: z
    .array(
      z.object({
        time: z.number(),
        price: z.number(),
      })
    )
    .min(1)
    .max(4),
  color: z.string().default("#f1c85b"),
  label: z.string().max(100).optional().nullable(),
});

export async function POST(request: Request) {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json(
      { error: "Çizimleri buluta kaydetmek için giriş yapın." },
      { status: 401 }
    );
  }

  const body = await request.json();
  const parsed = drawingSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Geçersiz çizim verisi." },
      { status: 400 }
    );
  }

  const created = await prisma.chartDrawing.create({
    data: {
      userId: user.id,
      symbol: parsed.data.symbol,
      timeframe: parsed.data.timeframe,
      tool: parsed.data.tool,
      points: JSON.stringify(parsed.data.points),
      color: parsed.data.color,
      label: parsed.data.label ?? null,
    },
  });

  return NextResponse.json(
    {
      drawing: {
        ...created,
        points: parsed.data.points,
      },
    },
    { status: 201 }
  );
}

export async function DELETE(request: Request) {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: "Yetkisiz erişim." }, { status: 401 });
  }

  const { searchParams } = new URL(request.url);
  const symbol = searchParams.get("symbol");
  if (!symbol) {
    return NextResponse.json({ error: "Sembol gereklidir." }, { status: 400 });
  }

  await prisma.chartDrawing.deleteMany({
    where: { userId: user.id, symbol },
  });

  return NextResponse.json({ ok: true });
}
