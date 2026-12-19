import crypto from "crypto";
import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();

function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString("hex");
  const derivedKey = crypto.scryptSync(password, salt, 64).toString("hex");
  return `${salt}:${derivedKey}`;
}

async function main() {
  const demoEmail = "demo@finwick.app";

  let demoUser = await prisma.user.findUnique({ where: { email: demoEmail } });
  if (!demoUser) {
    demoUser = await prisma.user.create({
      data: {
        email: demoEmail,
        name: "Demo Yatırımcı",
        passwordHash: hashPassword("demo1234"),
      },
    });
    console.log("Demo kullanıcı oluşturuldu:", demoEmail);
  }

  // Seed watchlist
  const defaultWatchlist = [
    "GRAMALTIN",
    "XAUUSD",
    "BTCUSDT",
    "ETHUSDT",
    "THYAO.IS",
    "ASELS.IS",
    "NVDA",
  ];
  for (const symbol of defaultWatchlist) {
    await prisma.watchlistItem.upsert({
      where: { userId_symbol: { userId: demoUser.id, symbol } },
      update: {},
      create: { userId: demoUser.id, symbol },
    });
  }

  // Seed sample portfolio if empty
  const existingPortfolio = await prisma.portfolioItem.count({
    where: { userId: demoUser.id },
  });
  if (existingPortfolio === 0) {
    await prisma.portfolioItem.createMany({
      data: [
        {
          userId: demoUser.id,
          symbol: "GRAMALTIN",
          name: "Gram Altın (24 Ayar)",
          category: "METAL",
          quantity: 28.5,
          avgCost: 5420,
          costCurrency: "TRY",
          note: "Düzenli aylık birikim",
        },
        {
          userId: demoUser.id,
          symbol: "BTCUSDT",
          name: "Bitcoin",
          category: "CRYPTO",
          quantity: 0.085,
          avgCost: 87200,
          costCurrency: "USD",
          note: "Uzun vadeli soğuk cüzdan",
        },
        {
          userId: demoUser.id,
          symbol: "THYAO.IS",
          name: "Türk Hava Yolları",
          category: "BIST",
          quantity: 250,
          avgCost: 308.4,
          costCurrency: "TRY",
          note: "BIST 30 çekirdek pozisyon",
        },
        {
          userId: demoUser.id,
          symbol: "NVDA",
          name: "NVIDIA Corp.",
          category: "US_STOCK",
          quantity: 12,
          avgCost: 128.5,
          costCurrency: "USD",
          note: "Yapay zekâ teması",
        },
      ],
    });

    await prisma.portfolioTransaction.createMany({
      data: [
        {
          userId: demoUser.id,
          symbol: "GRAMALTIN",
          name: "Gram Altın (24 Ayar)",
          category: "METAL",
          side: "BUY",
          quantity: 15,
          unitPrice: 5250,
          currency: "TRY",
          note: "İlk alım",
          executedAt: new Date(Date.now() - 1000 * 60 * 60 * 24 * 45),
        },
        {
          userId: demoUser.id,
          symbol: "GRAMALTIN",
          name: "Gram Altın (24 Ayar)",
          category: "METAL",
          side: "BUY",
          quantity: 13.5,
          unitPrice: 5608,
          currency: "TRY",
          note: "Ek birikim",
          executedAt: new Date(Date.now() - 1000 * 60 * 60 * 24 * 12),
        },
        {
          userId: demoUser.id,
          symbol: "BTCUSDT",
          name: "Bitcoin",
          category: "CRYPTO",
          side: "BUY",
          quantity: 0.085,
          unitPrice: 87200,
          currency: "USD",
          note: "Spot alım",
          executedAt: new Date(Date.now() - 1000 * 60 * 60 * 24 * 28),
        },
        {
          userId: demoUser.id,
          symbol: "THYAO.IS",
          name: "Türk Hava Yolları",
          category: "BIST",
          side: "BUY",
          quantity: 250,
          unitPrice: 308.4,
          currency: "TRY",
          note: "Bilanço öncesi alım",
          executedAt: new Date(Date.now() - 1000 * 60 * 60 * 24 * 18),
        },
      ],
    });
  }

  // Seed savings goals if empty
  const existingGoals = await prisma.savingsGoal.count({
    where: { userId: demoUser.id },
  });
  if (existingGoals === 0) {
    await prisma.savingsGoal.createMany({
      data: [
        {
          userId: demoUser.id,
          title: "50 Gram Altın Birikim Hedefi",
          targetSymbol: "GRAMALTIN",
          targetAmount: 50,
        },
        {
          userId: demoUser.id,
          title: "1.000.000 TL Toplam Portföy",
          targetSymbol: "TRY",
          targetAmount: 1000000,
        },
      ],
    });
  }

  // Seed price alerts if empty
  const existingAlerts = await prisma.priceAlert.count({
    where: { userId: demoUser.id },
  });
  if (existingAlerts === 0) {
    await prisma.priceAlert.createMany({
      data: [
        {
          userId: demoUser.id,
          symbol: "GRAMALTIN",
          assetName: "Gram Altın (24 Ayar)",
          condition: "ABOVE",
          targetPrice: 6250,
          currency: "TRY",
          note: "Kâr realizasyonu kontrol seviyesi",
          status: "ACTIVE",
        },
        {
          userId: demoUser.id,
          symbol: "BTCUSDT",
          assetName: "Bitcoin",
          condition: "ABOVE",
          targetPrice: 105000,
          currency: "USD",
          note: "Psikolojik direnç kırılımı",
          status: "ACTIVE",
        },
        {
          userId: demoUser.id,
          symbol: "THYAO.IS",
          assetName: "Türk Hava Yolları",
          condition: "BELOW",
          targetPrice: 320,
          currency: "TRY",
          note: "Kademeli ek alım fırsatı",
          status: "ACTIVE",
        },
      ],
    });
  }

  // Seed sample chart drawing for GRAMALTIN if empty
  const existingDrawings = await prisma.chartDrawing.count({
    where: { userId: demoUser.id },
  });
  if (existingDrawings === 0) {
    const nowSec = Math.floor(Date.now() / 1000);
    await prisma.chartDrawing.create({
      data: {
        userId: demoUser.id,
        symbol: "GRAMALTIN",
        timeframe: "1D",
        tool: "HORIZONTAL",
        points: JSON.stringify([{ time: nowSec - 86400 * 10, price: 5850 }]),
        color: "#22d3ee",
        label: "Güçlü Destek Bölgesi",
      },
    });
  }

  console.log("Seed tamamlandı.");
}

main()
  .catch((err) => {
    console.error("Seed hatası:", err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
