import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { getCurrentUser } from "@/lib/auth";
import { getAssetBySymbol } from "@/lib/assets";

export async function GET() {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ symbols: [] });
  }
  const items = await prisma.watchlistItem.findMany({
    where: { userId: user.id },
    orderBy: { createdAt: "asc" },
  });
  return NextResponse.json({ symbols: items.map((i) => i.symbol) });
}

const toggleSchema = z.object({
  symbol: z.string().min(1),
});

export async function POST(request: Request) {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json(
      { error: "Favorileri kaydetmek için giriş yapmalısınız." },
      { status: 401 }
    );
  }

  const body = await request.json();
  const parsed = toggleSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Geçersiz sembol." }, { status: 400 });
  }

  const asset = getAssetBySymbol(parsed.data.symbol);
  if (!asset) {
    return NextResponse.json({ error: "Varlık bulunamadı." }, { status: 404 });
  }

  const existing = await prisma.watchlistItem.findUnique({
    where: { userId_symbol: { userId: user.id, symbol: asset.symbol } },
  });

  if (existing) {
    await prisma.watchlistItem.delete({ where: { id: existing.id } });
    return NextResponse.json({ symbol: asset.symbol, favorited: false });
  }

  await prisma.watchlistItem.create({
    data: { userId: user.id, symbol: asset.symbol },
  });
  return NextResponse.json({ symbol: asset.symbol, favorited: true });
}
