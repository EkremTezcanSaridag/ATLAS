import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getCurrentUser } from "@/lib/auth";

export async function DELETE(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: "Yetkisiz erişim." }, { status: 401 });
  }

  const { id } = await context.params;
  const existing = await prisma.portfolioItem.findFirst({
    where: { id, userId: user.id },
  });
  if (!existing) {
    return NextResponse.json({ error: "Kayıt bulunamadı." }, { status: 404 });
  }

  await prisma.$transaction([
    prisma.portfolioItem.delete({ where: { id: existing.id } }),
    prisma.portfolioTransaction.create({
      data: {
        userId: user.id,
        symbol: existing.symbol,
        name: existing.name,
        category: existing.category,
        side: "SELL",
        quantity: existing.quantity,
        unitPrice: existing.avgCost,
        currency: existing.costCurrency,
        note: "Pozisyon kapatıldı",
      },
    }),
  ]);

  return NextResponse.json({ ok: true });
}
