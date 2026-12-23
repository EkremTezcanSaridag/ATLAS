import React from "react";
import Link from "next/link";
import { ArrowLeft, ExternalLink, GraduationCap, Layers } from "lucide-react";
import { AtlasCoinMark } from "@/components/AtlasLogo";
import { ASSET_CATALOG } from "@/lib/assets";
import { BRAND } from "@/lib/brand";

interface TeamMember {
  name: string;
  initials: string;
  department: string;
}

const TEAM_MEMBERS: TeamMember[] = [
  {
    name: "Ekrem Tezcan Sarıdağ",
    initials: "ES",
    department: "Ön Yüz Yazılım Geliştirme",
  },
  {
    name: "Mehmet Harman",
    initials: "MH",
    department: "Ön Yüz Yazılım Geliştirme",
  },
  {
    name: "Muhammed Hüseyin Yılmaz",
    initials: "MY",
    department: "Ön Yüz Yazılım Geliştirme",
  },
];

export default function TeamPage() {
  return (
    <div className="space-y-6">
      {/* Page Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <AtlasCoinMark size={36} />
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-lg font-bold text-ink">Geliştirme Ekibi</h1>
              <span className="rounded border border-line bg-subtle px-1.5 py-0.5 font-mono text-[10px] font-semibold text-ink-muted">
                Grup: Mehmet Muhammed Ekrem
              </span>
            </div>
            <p className="text-xs text-ink-muted">
              Atlas finansal piyasa, grafik ve portföy platformunu geliştiren proje ekibi.
            </p>
          </div>
        </div>

        <Link href="/" className="fw-btn-ghost py-1.5 text-xs">
          <ArrowLeft className="h-3.5 w-3.5" />
          <span>Piyasa Özetine Dön</span>
        </Link>
      </div>

      {/* Team Members Grid */}
      <section className="grid grid-cols-1 gap-4 md:grid-cols-3">
        {TEAM_MEMBERS.map((member, idx) => (
          <article
            key={member.name}
            className="fw-card group relative flex flex-col justify-between overflow-hidden p-5 transition hover:border-line-strong"
          >
            <div className="pointer-events-none absolute inset-x-0 top-0 h-0.5 bg-gradient-to-r from-accent/80 via-accent/30 to-transparent opacity-70 transition group-hover:opacity-100" />

            <div>
              <div className="flex items-center justify-between">
                <div className="flex h-12 w-12 items-center justify-center rounded-xl border border-accent/30 bg-accent-soft font-mono text-base font-bold text-accent">
                  {member.initials}
                </div>
                <span className="font-mono text-[10px] font-semibold tracking-wider text-ink-faint">
                  0{idx + 1} / ÜYE
                </span>
              </div>

              <h2 className="mt-4 text-[16px] font-bold tracking-tight text-ink">
                {member.name}
              </h2>

              <p className="mt-2 font-mono text-[10px] font-semibold uppercase tracking-wider text-ink-faint">
                Bölüm
              </p>
              <div className="mt-1 inline-flex items-center gap-1.5 rounded-md border border-accent/25 bg-accent-soft/70 px-2.5 py-1 text-xs font-semibold text-accent">
                <GraduationCap className="h-3.5 w-3.5 shrink-0" />
                <span>{member.department}</span>
              </div>
            </div>
          </article>
        ))}
      </section>

      {/* Project Summary Card */}
      <section className="fw-card p-5">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line pb-3">
          <div className="flex items-center gap-2">
            <Layers className="h-4 w-4 text-accent" />
            <h3 className="text-sm font-bold text-ink">Proje Hakkında</h3>
          </div>
          <a
            href="https://github.com/EkremTezcanSaridag/ATLAS"
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 rounded-md border border-line bg-subtle px-2.5 py-1 text-xs font-medium text-ink-muted transition hover:border-line-strong hover:text-ink"
          >
            <span>GitHub Deposu</span>
            <ExternalLink className="h-3 w-3 text-accent" />
          </a>
        </div>

        <p className="mt-3 text-xs leading-relaxed text-ink-muted">
          <strong className="text-ink">{BRAND.name}</strong>; kıymetli madenler, kripto paralar,
          BIST ve küresel hisse senetleri, ETF/TEFAS fonları ve döviz pariteleri dahil{" "}
          <strong className="font-mono text-ink">{ASSET_CATALOG.length}</strong> enstrümanı tek
          terminalde sunan, interaktif grafik çizimi, portföy &amp; sanal alım-satım takibi, canlı
          makro haberler ve yapay zekâ destekli analiz özellikleriyle geliştirilmiş tam yığın web
          uygulamasıdır.
        </p>
      </section>
    </div>
  );
}
