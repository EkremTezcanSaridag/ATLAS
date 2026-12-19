import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getMarketSnapshot, marketDiagnostics } from "@/lib/market-data";
import { ASSET_CATALOG } from "@/lib/assets";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const [
      snapshot,
      usersCount,
      sessionsCount,
      portfolioCount,
      transactionsCount,
      alertsCount,
      drawingsCount,
      goalsCount,
    ] = await Promise.all([
      getMarketSnapshot(),
      prisma.user.count(),
      prisma.session.count(),
      prisma.portfolioItem.count(),
      prisma.portfolioTransaction.count(),
      prisma.priceAlert.count(),
      prisma.chartDrawing.count(),
      prisma.savingsGoal.count(),
    ]);

    return NextResponse.json({
      runtime: {
        nodeVersion: process.version,
        platform: process.platform,
        uptimeSeconds: Math.round(process.uptime()),
        database: "SQLite + Prisma ORM",
        historyDepth: "2010–2026 (16 Yıl / 15dk–1A)",
      },
      marketFeed: {
        mode: snapshot.mode,
        trackedAssets: ASSET_CATALOG.length,
        liveUpstreamAssets: snapshot.liveCount,
        fallbackAssets: ASSET_CATALOG.length - snapshot.liveCount,
        lastFetchMs: marketDiagnostics.lastFetchMs,
        cacheHits: marketDiagnostics.cacheHits,
        cacheMisses: marketDiagnostics.cacheMisses,
        updatedAt: snapshot.updatedAt,
      },
      databaseStats: {
        users: usersCount,
        activeSessions: sessionsCount,
        portfolioPositions: portfolioCount,
        transactions: transactionsCount,
        priceAlerts: alertsCount,
        savedDrawings: drawingsCount,
        savingsGoals: goalsCount,
      },
    });
  } catch (error) {
    console.error("System status error:", error);
    return NextResponse.json({ error: "Durum verisi alınamadı." }, { status: 500 });
  }
}
