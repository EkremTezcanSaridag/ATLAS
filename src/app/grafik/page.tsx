import React, { Suspense } from "react";
import { ChartStudio } from "@/components/ChartStudio";

export default function ChartPage() {
  return (
    <Suspense
      fallback={
        <div className="fw-card flex h-[540px] items-center justify-center text-xs text-ink-muted">
          Grafik Stüdyosu hazırlanıyor...
        </div>
      }
    >
      <ChartStudio />
    </Suspense>
  );
}
