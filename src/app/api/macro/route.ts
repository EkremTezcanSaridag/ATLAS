import { NextResponse } from "next/server";
import { getMacroOverview } from "@/lib/macro-news";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const data = await getMacroOverview();
    return NextResponse.json(data);
  } catch (error) {
    console.error("Macro API error:", error);
    return NextResponse.json(
      { error: "Makro ekonomi verileri alınamadı." },
      { status: 500 }
    );
  }
}
