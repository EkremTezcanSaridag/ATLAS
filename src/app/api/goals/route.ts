import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { getCurrentUser } from "@/lib/auth";

const createGoalSchema = z.object({
  title: z.string().trim().min(2, "Hedef başlığı girin.").max(80),
  targetSymbol: z.string().min(1).default("TRY"),
  targetAmount: z.number().positive("Hedef miktarı 0'dan büyük olmalıdır."),
});

export async function POST(request: Request) {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json(
      { error: "Hedef eklemek için giriş yapmalısınız." },
      { status: 401 }
    );
  }

  const body = await request.json();
  const parsed = createGoalSchema.safeParse({
    ...body,
    targetAmount: Number(body?.targetAmount),
  });
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Geçersiz hedef." },
      { status: 400 }
    );
  }

  const goal = await prisma.savingsGoal.create({
    data: {
      userId: user.id,
      title: parsed.data.title,
      targetSymbol: parsed.data.targetSymbol,
      targetAmount: parsed.data.targetAmount,
    },
  });

  return NextResponse.json({ goal }, { status: 201 });
}
