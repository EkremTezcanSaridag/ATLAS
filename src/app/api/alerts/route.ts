import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { getCurrentUser } from "@/lib/auth";
import { getAssetBySymbol } from "@/lib/assets";

export async function GET() {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ alerts: [] });
  }

  const alerts = await prisma.priceAlert.findMany({
    where: { userId: user.id },
    orderBy: [{ status: "asc" }, { createdAt: "desc" }],
  });

  return NextResponse.json({ alerts });
}

const createAlertSchema = z.object({
  symbol: z.string().min(1),
  condition: z.enum(["ABOVE", "BELOW"]),
  targetPrice: z.number().positive("Hedef fiyat 0'dan büyük olmalıdır."),
  currency: z.enum(["TRY", "USD"]).default("TRY"),
  note: z.string().max(160).optional(),
});

export async function POST(request: Request) {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json(
      { error: "Alarm oluşturmak için giriş yapmalısınız." },
      { status: 401 }
    );
  }

  const body = await request.json();
  const parsed = createAlertSchema.safeParse({
    ...body,
    targetPrice: Number(body?.targetPrice),
  });
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Geçersiz alarm verisi." },
      { status: 400 }
    );
  }

  const asset = getAssetBySymbol(parsed.data.symbol);
  if (!asset) {
    return NextResponse.json({ error: "Varlık bulunamadı." }, { status: 404 });
  }

  const alert = await prisma.priceAlert.create({
    data: {
      userId: user.id,
      symbol: asset.symbol,
      assetName: asset.name,
      condition: parsed.data.condition,
      targetPrice: parsed.data.targetPrice,
      currency: parsed.data.currency,
      note: parsed.data.note || null,
      status: "ACTIVE",
    },
  });

  return NextResponse.json({ alert }, { status: 201 });
}
