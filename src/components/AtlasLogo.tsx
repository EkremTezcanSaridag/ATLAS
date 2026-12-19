"use client";

import React from "react";

interface AtlasLogoProps {
  size?: number;
  spinning?: boolean;
  className?: string;
}

export function AtlasCoinMark({
  size = 28,
  spinning = false,
  className = "",
}: AtlasLogoProps) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 64 64"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={`shrink-0 ${spinning ? "animate-coin-spin" : ""} ${className}`}
      aria-hidden="true"
    >
      <defs>
        <linearGradient id="atlasRimGrad" x1="8" y1="6" x2="56" y2="58" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#ff8a42" />
          <stop offset="50%" stopColor="#f06820" />
          <stop offset="100%" stopColor="#b84309" />
        </linearGradient>
      </defs>
      {/* Outer coin rim */}
      <circle
        cx="32"
        cy="32"
        r="29.5"
        fill="var(--bg-elevated)"
        stroke="url(#atlasRimGrad)"
        strokeWidth="3.2"
      />
      {/* Inner milled coin ring */}
      <circle
        cx="32"
        cy="32"
        r="24"
        stroke="var(--accent)"
        strokeOpacity="0.38"
        strokeWidth="1.2"
        strokeDasharray="3 3"
      />
      {/* Atlas geometric A + candlestick meridian */}
      <path
        d="M32 14L19 46H25.2L28 38.5H36L38.8 46H45L32 14ZM29.8 33.5L32 27.2L34.2 33.5H29.8Z"
        fill="var(--text-primary)"
      />
      <rect x="30.5" y="10" width="3" height="6" rx="1" fill="var(--accent)" />
      <rect x="30.5" y="48" width="3" height="6" rx="1" fill="var(--accent)" />
    </svg>
  );
}
