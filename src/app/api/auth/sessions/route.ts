import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { prisma } from "@/lib/prisma";
import { getCurrentUser, SESSION_COOKIE_NAME } from "@/lib/auth";

export async function GET() {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: "Yetkisiz erişim." }, { status: 401 });
  }

  const cookieStore = await cookies();
  const currentToken = cookieStore.get(SESSION_COOKIE_NAME)?.value;

  const sessions = await prisma.session.findMany({
    where: { userId: user.id },
    orderBy: { createdAt: "desc" },
    select: {
      id: true,
      token: true,
      createdAt: true,
      expiresAt: true,
    },
  });

  return NextResponse.json({
    sessions: sessions.map((s) => ({
      id: s.id,
      tokenPrefix: `${s.token.slice(0, 8)}••••`,
      isCurrent: s.token === currentToken,
      createdAt: s.createdAt,
      expiresAt: s.expiresAt,
    })),
  });
}

export async function DELETE(request: Request) {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: "Yetkisiz erişim." }, { status: 401 });
  }

  const { searchParams } = new URL(request.url);
  const id = searchParams.get("id");
  const cookieStore = await cookies();
  const currentToken = cookieStore.get(SESSION_COOKIE_NAME)?.value;

  if (id) {
    await prisma.session.deleteMany({
      where: { id, userId: user.id, NOT: currentToken ? { token: currentToken } : undefined },
    });
  } else {
    // Revoke all other sessions except current
    await prisma.session.deleteMany({
      where: {
        userId: user.id,
        NOT: currentToken ? { token: currentToken } : undefined,
      },
    });
  }

  return NextResponse.json({ ok: true });
}
