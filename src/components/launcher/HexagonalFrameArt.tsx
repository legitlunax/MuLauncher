import React from 'react';

interface HexagonalAvatarFrameProps {
  src: string;
  alt: string;
  size?: 'sm' | 'md';
  active?: boolean;
}

/**
 * Clean Circular Portrait framed with a crisp Material 3 hairline outline.
 */
export const HexagonalAvatarFrame: React.FC<HexagonalAvatarFrameProps> = ({
  src,
  alt,
  size = 'md',
  active = true,
}) => {
  const px = size === 'md' ? 44 : 34;

  return (
    <div
      style={{ width: px, height: px }}
      className="relative flex shrink-0 items-center justify-center rounded-full"
    >
      <div
        style={{ width: px - 6, height: px - 6 }}
        className="overflow-hidden rounded-full bg-[#1D2026]"
      >
        <img
          src={src}
          alt={alt}
          referrerPolicy="no-referrer"
          aria-hidden={alt === '' ? true : undefined}
          className="h-full w-full object-cover"
        />
      </div>
      <svg
        width={px}
        height={px}
        viewBox="0 0 46 46"
        fill="none"
        aria-hidden="true"
        className="pointer-events-none absolute inset-0"
      >
        <circle
          cx="23"
          cy="23"
          r="20.5"
          stroke={active ? '#A8C7FA' : '#44474F'}
          strokeWidth={size === 'md' ? '2.0' : '1.6'}
        />
      </svg>
    </div>
  );
};

interface ArtisticButtonFlourishProps {
  variant?: 'crest' | 'plaque' | 'tile' | 'gem';
  tone?: 'gold' | 'cyan' | 'amber' | 'secondary' | 'discord';
}

/**
 * Subtle circular Material 3 accent dots and hairline highlight for ornamental button slots.
 */
export const ArtisticButtonFlourish: React.FC<ArtisticButtonFlourishProps> = ({
  variant = 'plaque',
  tone = 'secondary',
}) => {
  const leftDot =
    tone === 'cyan'
      ? '#A8C7FA'
      : tone === 'discord'
        ? '#A8B7F5'
        : tone === 'gold'
          ? '#062E6F'
          : tone === 'amber'
            ? '#241A00'
            : '#A8C7FA';
  const rightDot =
    tone === 'cyan'
      ? '#D3E3FD'
      : tone === 'discord'
        ? '#D3E3FD'
        : tone === 'gold'
          ? '#062E6F'
          : tone === 'amber'
            ? '#241A00'
            : '#FDD663';
  const lineTone =
    tone === 'gold' || tone === 'amber'
      ? 'rgba(255, 255, 255, 0.45)'
      : 'rgba(168, 199, 250, 0.34)';

  if (variant === 'gem') {
    return (
      <span
        aria-hidden="true"
        className="pointer-events-none absolute inset-[3px] overflow-hidden rounded-lg"
      >
        <span
          className="absolute inset-x-2 top-0 h-[1px]"
          style={{ background: `linear-gradient(90deg, transparent, ${lineTone}, transparent)` }}
        />
        <svg width="7" height="7" viewBox="0 0 8 8" className="absolute left-0.5 top-0.5 opacity-85">
          <circle cx="4" cy="4" r="2.8" fill={leftDot} />
        </svg>
        <svg width="7" height="7" viewBox="0 0 8 8" className="absolute right-0.5 bottom-0.5 opacity-85">
          <circle cx="4" cy="4" r="2.8" fill={rightDot} />
        </svg>
      </span>
    );
  }

  if (variant === 'tile') {
    return (
      <span aria-hidden="true" className="pointer-events-none absolute inset-0">
        <span
          className="absolute inset-x-2.5 top-[2px] h-[1px]"
          style={{ background: `linear-gradient(90deg, transparent, ${lineTone}, transparent)` }}
        />
        <svg width="6" height="6" viewBox="0 0 6 6" className="absolute left-1.5 top-1.5 opacity-85">
          <circle cx="3" cy="3" r="2.2" fill="#A8C7FA" />
        </svg>
        <svg width="6" height="6" viewBox="0 0 6 6" className="absolute right-1.5 top-1.5 opacity-85">
          <circle cx="3" cy="3" r="2.2" fill="#FDD663" />
        </svg>
      </span>
    );
  }

  if (variant === 'crest') {
    return (
      <span aria-hidden="true" className="pointer-events-none absolute inset-0">
        <span
          className="absolute inset-x-5 top-[3px] h-[1px]"
          style={{ background: `linear-gradient(90deg, transparent, ${lineTone}, transparent)` }}
        />
        <span
          className="absolute inset-x-6 bottom-[3px] h-[1px]"
          style={{ background: `linear-gradient(90deg, transparent, ${lineTone}, transparent)` }}
        />
        <svg
          width="10"
          height="10"
          viewBox="0 0 10 10"
          className="absolute left-2.5 top-1/2 -translate-y-1/2"
        >
          <circle cx="5" cy="5" r="4.2" fill={leftDot} fillOpacity="0.88" />
          <circle cx="5" cy="5" r="2.2" fill="#FFFFFF" fillOpacity="0.45" />
        </svg>
        <svg
          width="10"
          height="10"
          viewBox="0 0 10 10"
          className="absolute right-2.5 top-1/2 -translate-y-1/2"
        >
          <circle cx="5" cy="5" r="4.2" fill={rightDot} fillOpacity="0.88" />
          <circle cx="5" cy="5" r="2.2" fill="#FFFFFF" fillOpacity="0.45" />
        </svg>
      </span>
    );
  }

  // plaque
  return (
    <span aria-hidden="true" className="pointer-events-none absolute inset-0">
      <span
        className="absolute inset-x-3 top-[2.5px] h-[1px]"
        style={{ background: `linear-gradient(90deg, transparent, ${lineTone}, transparent)` }}
      />
      <svg
        width="6"
        height="6"
        viewBox="0 0 6 6"
        className="absolute left-1.5 top-1/2 -translate-y-1/2 opacity-85"
      >
        <circle cx="3" cy="3" r="2.2" fill={leftDot} />
      </svg>
      <svg
        width="6"
        height="6"
        viewBox="0 0 6 6"
        className="absolute right-1.5 top-1/2 -translate-y-1/2 opacity-85"
      >
        <circle cx="3" cy="3" r="2.2" fill={rightDot} />
      </svg>
    </span>
  );
};

interface HeroLaunchCrestButtonProps {
  label: string;
  tone: 'gold' | 'cyan' | 'amber';
  icon: React.ReactNode;
  disabled: boolean;
  compact?: boolean;
  onClick: () => void;
}

/**
 * Standard Material 3 Dark Rounded Primary Launch / Install Button (`PLAY`, `INSTALL .ZIP`, `SYNC & PLAY`).
 */
export const HeroLaunchCrestButton: React.FC<HeroLaunchCrestButtonProps> = ({
  label,
  tone,
  icon,
  disabled,
  compact = false,
  onClick,
}) => {
  const toneClasses = disabled
    ? 'cursor-not-allowed border-[#353942] bg-[#1A1D23] text-[#74777F]'
    : tone === 'cyan'
      ? 'cursor-pointer border-[#226B3F] bg-gradient-to-b from-[#0B3B1E] to-[#062412] text-[#E6F4EA] shadow-[0_2px_8px_rgba(0,0,0,0.55)] hover:border-[#4EA66F] hover:from-[#0F4D27] hover:to-[#093219] active:from-[#051E0F] active:to-[#04170B]'
      : tone === 'amber'
        ? 'cursor-pointer border-[#8C5B00] bg-gradient-to-b from-[#422600] to-[#291700] text-[#FEF7E0] shadow-[0_2px_8px_rgba(0,0,0,0.55)] hover:border-[#C98E1D] hover:from-[#543100] hover:to-[#361E00] active:from-[#261500] active:to-[#1A0E00]'
        : 'cursor-pointer border-[#2E599E] bg-gradient-to-b from-[#0E2F66] to-[#081C40] text-[#E8F0FE] shadow-[0_2px_8px_rgba(0,0,0,0.55)] hover:border-[#5C8FE6] hover:from-[#133D82] hover:to-[#0B2654] active:from-[#071836] active:to-[#051229]';

  const iconColorClass = disabled
    ? 'text-[#74777F]'
    : tone === 'cyan'
      ? 'text-[#81C995]'
      : tone === 'amber'
        ? 'text-[#FDD663]'
        : 'text-[#A8C7FA]';

  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      data-testid="hextech-primary-cta"
      className={`group inline-flex select-none items-center justify-center gap-2 rounded-xl border px-3.5 font-display text-[13px] font-bold tracking-[0.12em] uppercase whitespace-nowrap transition-all duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#A8C7FA] ${
        compact ? 'h-[40px] w-[204px]' : 'h-[42px] w-[228px]'
      } ${toneClasses}`}
    >
      <span className={`inline-flex items-center justify-center transition-colors ${iconColorClass}`}>
        {icon}
      </span>
      <span>{label}</span>
    </button>
  );
};
