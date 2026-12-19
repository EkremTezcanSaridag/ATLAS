export function formatPrice(
  value: number,
  currency: "TRY" | "USD" = "TRY",
  compact = false
): string {
  if (!Number.isFinite(value)) return "-";

  const abs = Math.abs(value);
  let maxFrac = 2;
  let minFrac = 2;
  if (abs > 0 && abs < 0.001) {
    maxFrac = 7;
    minFrac = 6;
  } else if (abs >= 0.001 && abs < 0.1) {
    maxFrac = 5;
    minFrac = 4;
  } else if (abs >= 0.1 && abs < 1) {
    maxFrac = 4;
    minFrac = 3;
  } else if (abs >= 1 && abs < 10) {
    maxFrac = 3;
    minFrac = 2;
  } else if (abs >= 100000 && compact) {
    maxFrac = 0;
    minFrac = 0;
  }

  const formatted = new Intl.NumberFormat("tr-TR", {
    minimumFractionDigits: minFrac,
    maximumFractionDigits: maxFrac,
  }).format(value);

  return currency === "TRY" ? `${formatted} ₺` : `$${formatted}`;
}

export function formatCompactMoney(
  value: number | undefined,
  currency: "TRY" | "USD" = "USD"
): string {
  if (value === undefined || !Number.isFinite(value) || value <= 0) return "—";
  const abs = Math.abs(value);
  let scaled = value;
  let suffix = "";
  if (abs >= 1e12) {
    scaled = value / 1e12;
    suffix = " Tr";
  } else if (abs >= 1e9) {
    scaled = value / 1e9;
    suffix = " Mr";
  } else if (abs >= 1e6) {
    scaled = value / 1e6;
    suffix = " Mn";
  } else if (abs >= 1e3) {
    scaled = value / 1e3;
    suffix = " B";
  }

  const num = new Intl.NumberFormat("tr-TR", {
    minimumFractionDigits: scaled >= 100 ? 0 : 1,
    maximumFractionDigits: scaled >= 100 ? 0 : 2,
  }).format(scaled);

  return currency === "TRY" ? `${num}${suffix} ₺` : `$${num}${suffix}`;
}

export function formatNumber(value: number, decimals = 2): string {
  if (!Number.isFinite(value)) return "-";
  return new Intl.NumberFormat("tr-TR", {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  }).format(value);
}

export function formatQuantity(value: number): string {
  if (!Number.isFinite(value)) return "0";
  const maxFrac = Math.abs(value) < 1 ? 6 : Math.abs(value) < 10 ? 4 : 2;
  return new Intl.NumberFormat("tr-TR", {
    minimumFractionDigits: 0,
    maximumFractionDigits: maxFrac,
  }).format(value);
}

export function formatPercent(value: number): string {
  if (!Number.isFinite(value)) return "%0,00";
  const sign = value > 0 ? "+" : "";
  const formatted = new Intl.NumberFormat("tr-TR", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(value);
  return `${sign}%${formatted}`;
}

export function formatRelativeTimeTR(isoOrDate: string | Date): string {
  const date = typeof isoOrDate === "string" ? new Date(isoOrDate) : isoOrDate;
  const diffMs = Date.now() - date.getTime();
  const diffMin = Math.floor(diffMs / 60000);
  if (diffMin < 1) return "Az önce";
  if (diffMin < 60) return `${diffMin} dk önce`;
  const diffHour = Math.floor(diffMin / 60);
  if (diffHour < 24) return `${diffHour} sa önce`;
  const diffDay = Math.floor(diffHour / 24);
  if (diffDay < 7) return `${diffDay} gün önce`;
  return date.toLocaleDateString("tr-TR", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
}
