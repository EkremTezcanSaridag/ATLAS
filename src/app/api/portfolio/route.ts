import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { getCurrentUser } from "@/lib/auth";
import { getAssetBySymbol } from "@/lib/assets";

export async function GET() {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json(
      { error: "Portföyünüzü görmek için giriş yapın." },
      { status: 401 }
    );
  }

  const [items, transactions, goals] = await Promise.all([
    prisma.portfolioItem.findMany({
      where: { userId: user.id },
      orderBy: { updatedAt: "desc" },
    }),
    prisma.portfolioTransaction.findMany({
      where: { userId: user.id },
      orderBy: { executedAt: "desc" },
      take: 30,
    }),
    prisma.savingsGoal.findMany({
      where: { userId: user.id },
      orderBy: { createdAt: "desc" },
    }),
  ]);

  return NextResponse.json({ items, transactions, goals });
}

const createItemSchema = z.object({
  symbol: z.string().min(1),
  quantity: z.number().positive("Miktar 0'dan büyük olmalıdır."),
  avgCost: z.number().nonnegative("Maliyet negatif olamaz."),
  costCurrency: z.enum(["TRY", "USD"]).default("TRY"),
  note: z.string().max(180).optional(),
});

export async function POST(request: Request) {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json(
      { error: "Portföy işlemi için giriş yapmalısınız." },
      { status: 401 }
    );
  }

  const body = await request.json();
  const parsed = createItemSchema.safeParse({
    ...body,
    quantity: Number(body?.quantity),
    avgCost: Number(body?.avgCost),
  });

  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Geçersiz veri." },
      { status: 400 }
    );
  }

  const asset = getAssetBySymbol(parsed.data.symbol);
  if (!asset) {
    return NextResponse.json({ error: "Varlık bulunamadı." }, { status: 404 });
  }

  const { quantity, avgCost, costCurrency, note } = parsed.data;

  // If user already holds the same symbol in the same costCurrency, compute weighted average
  const existing = await prisma.portfolioItem.findFirst({
    where: {
      userId: user.id,
      symbol: asset.symbol,
      costCurrency,
    },
  });

  let item;
  if (existing) {
    const newQty = existing.quantity + quantity;
    const weightedAvg =
      newQty > 0
        ? (existing.quantity * existing.avgCost + quantity * avgCost) / newQty
        : avgCost;

    item = await prisma.portfolioItem.update({
      where: { id: existing.id },
      data: {
        quantity: Math.round(newQty * 1e6) / 1e6,
        avgCost: Math.round(weightedAvg * 1e4) / 1e4,
        note: note || existing.note,
      },
    });
  } else {
    item = await prisma.portfolioItem.create({
      data: {
        userId: user.id,
        symbol: asset.symbol,
        name: asset.name,
        category: asset.category,
        quantity,
        avgCost,
        costCurrency,
        note: note || null,
      },
    });
  }

  await prisma.portfolioTransaction.create({
    data: {
      userId: user.id,
      symbol: asset.symbol,
      name: asset.name,
      category: asset.category,
      side: "BUY",
      quantity,
      unitPrice: avgCost,
      currency: costCurrency,
      note: note || null,
    },
  });

  return NextResponse.json({ item }, { status: 201 });
}
