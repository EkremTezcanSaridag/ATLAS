import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { getCurrentUser } from "@/lib/auth";

const patchAlertSchema = z.object({
  status: z.enum(["ACTIVE", "TRIGGERED", "DISMISSED"]),
  triggeredPrice: z.number().positive().optional(),
});

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: "Yetkisiz erişim." }, { status: 401 });
  }

  const { id } = await context.params;
  const existing = await prisma.priceAlert.findFirst({
    where: { id, userId: user.id },
  });
  if (!existing) {
    return NextResponse.json({ error: "Alarm bulunamadı." }, { status: 404 });
  }

  const body = await request.json();
  const parsed = patchAlertSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Geçersiz durum." }, { status: 400 });
  }

  const alert = await prisma.priceAlert.update({
    where: { id: existing.id },
    data: {
      status: parsed.data.status,
      triggeredPrice:
        parsed.data.status === "TRIGGERED"
          ? parsed.data.triggeredPrice ?? existing.targetPrice
          : parsed.data.status === "ACTIVE"
            ? null
            : existing.triggeredPrice,
      triggeredAt:
        parsed.data.status === "TRIGGERED"
          ? new Date()
          : parsed.data.status === "ACTIVE"
            ? null
            : existing.triggeredAt,
    },
  });

  return NextResponse.json({ alert });
}

export async function DELETE(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: "Yetkisiz erişim." }, { status: 401 });
  }

  const { id } = await context.params;
  await prisma.priceAlert.deleteMany({
    where: { id, userId: user.id },
  });

  return NextResponse.json({ ok: true });
}
