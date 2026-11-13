import React from 'react';

interface MuWingedCrestProps {
  compact?: boolean;
}

export const MuWingedCrest: React.FC<MuWingedCrestProps> = ({ compact = false }) => {
  return (
    <div className="flex shrink-0 items-center gap-2 select-none">
      <svg
        width={compact ? 32 : 42}
        height={compact ? 24 : 30}
        viewBox="0 0 64 46"
        fill="none"
        aria-hidden="true"
        className="shrink-0 drop-shadow-[0_1px_4px_rgba(200,170,110,0.35)]"
      >
        <defs>
          <linearGradient id="muGold" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#F5E6C4" />
            <stop offset="50%" stopColor="#C8AA6E" />
            <stop offset="100%" stopColor="#785A28" />
          </linearGradient>
        </defs>
        {/* Left & Right Stylized Wings */}
        <path
          d="M2 8L18 14L13 21L21 24L11 29L20 33L16 37C9 33 4 22 2 8Z"
          fill="url(#muGold)"
        />
        <path
          d="M62 8L46 14L51 21L43 24L53 29L44 33L48 37C55 33 60 22 62 8Z"
          fill="url(#muGold)"
        />
        {/* Inner Shield */}
        <path
          d="M20 11H44L41 31L32 41L23 31L20 11Z"
          fill="#091428"
          stroke="url(#muGold)"
          strokeWidth="2.2"
        />
        {/* MU Monogram */}
        <path
          d="M24.5 27V16L28 22L31.5 16V27M35.5 16V24C35.5 25.8 36.8 27 38.5 27C40.2 27 41.5 25.8 41.5 24V16"
          stroke="#F0E6D2"
          strokeWidth="2.1"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
      <div className="leading-none">
        <div className="font-display text-sm font-bold tracking-[0.14em] text-[#F0E6D2]">
          MU
        </div>
        <div className="font-display text-[8px] font-semibold tracking-[0.22em] text-[#C8AA6E]">
          ONLINE
        </div>
      </div>
    </div>
  );
};
