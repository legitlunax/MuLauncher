import React, { useId } from 'react';

interface HexagonalAvatarFrameProps {
  src: string;
  alt: string;
  size?: 'sm' | 'md';
  active?: boolean;
}

/**
 * Clean Hexagonal Portrait surrounded by a Two-Colored Glowing Border (Electric Cyan <-> Warm Gold).
 */
export const HexagonalAvatarFrame: React.FC<HexagonalAvatarFrameProps> = ({
  src,
  alt,
  size = 'md',
  active = true,
}) => {
  const px = size === 'md' ? 44 : 34;
  const uid = useId().replace(/:/g, '');
  const gradId = `hexGlowGrad-${uid}`;

  return (
    <div
      style={{ width: px, height: px }}
      className="relative flex shrink-0 items-center justify-center"
    >
      <div
        style={{ width: px - 6, height: px - 6 }}
        className="hex-clip overflow-hidden bg-[#091428]"
      >
        <img
          src={src}
          alt={alt}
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
        className={`pointer-events-none absolute inset-0 ${
          active
            ? 'drop-shadow-[0_0_8px_rgba(34,228,236,0.45)]'
            : 'drop-shadow-[0_0_5px_rgba(200,170,110,0.22)]'
        }`}
      >
        <defs>
          <linearGradient id={gradId} x1="4" y1="4" x2="42" y2="42" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor={active ? '#22E4EC' : '#0A6C74'} />
            <stop offset="50%" stopColor={active ? '#0AC8B9' : '#4E5D75'} />
            <stop offset="100%" stopColor={active ? '#F5E2AC' : '#8B6B30'} />
          </linearGradient>
        </defs>
        <path
          d="M23 2.5L40.5 12.5V33.5L23 43.5L5.5 33.5V12.5L23 2.5Z"
          stroke={`url(#${gradId})`}
          strokeWidth={size === 'md' ? '2.2' : '1.8'}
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
 * Inlaid SVG rune diamonds, upper metallic bevel gleam, and center filigree notches
 * rendered inside sculpted chamfered buttons without distorting at variable widths.
 */
export const ArtisticButtonFlourish: React.FC<ArtisticButtonFlourishProps> = ({
  variant = 'plaque',
  tone = 'secondary',
}) => {
  const leftGem =
    tone === 'cyan'
      ? '#22E4EC'
      : tone === 'discord'
        ? '#8EA1E1'
        : tone === 'gold' || tone === 'amber'
          ? '#010A13'
          : '#22E4EC';
  const rightGem =
    tone === 'cyan'
      ? '#F5E2AC'
      : tone === 'discord'
        ? '#F5E2AC'
        : tone === 'gold' || tone === 'amber'
          ? '#010A13'
          : '#F5E2AC';
  const lineTone =
    tone === 'gold' || tone === 'amber'
      ? 'rgba(255, 250, 232, 0.55)'
      : 'rgba(245, 226, 172, 0.34)';

  if (variant === 'gem') {
    return (
      <span
        aria-hidden="true"
        className="pointer-events-none absolute inset-[3px] overflow-hidden"
      >
        <span
          className="absolute inset-x-2 top-0 h-[1px]"
          style={{ background: `linear-gradient(90deg, transparent, ${lineTone}, transparent)` }}
        />
        <svg width="7" height="7" viewBox="0 0 8 8" className="absolute left-0.5 top-0.5 opacity-80">
          <path d="M1 4L4 1L4.6 1.6L1.6 4.6Z" fill={leftGem} />
        </svg>
        <svg width="7" height="7" viewBox="0 0 8 8" className="absolute right-0.5 bottom-0.5 opacity-80">
          <path d="M7 4L4 7L3.4 6.4L6.4 3.4Z" fill={rightGem} />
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
          <path d="M3 0L6 3L3 6L0 3Z" fill="#22E4EC" />
        </svg>
        <svg width="6" height="6" viewBox="0 0 6 6" className="absolute right-1.5 top-1.5 opacity-85">
          <path d="M3 0L6 3L3 6L0 3Z" fill="#F5E2AC" />
        </svg>
      </span>
    );
  }

  if (variant === 'crest') {
    return (
      <span aria-hidden="true" className="pointer-events-none absolute inset-0">
        {/* Engraved inner metallic sheen lines */}
        <span
          className="absolute inset-x-5 top-[3px] h-[1px]"
          style={{ background: `linear-gradient(90deg, transparent, ${lineTone}, transparent)` }}
        />
        <span
          className="absolute inset-x-6 bottom-[3px] h-[1px]"
          style={{ background: `linear-gradient(90deg, transparent, ${lineTone}, transparent)` }}
        />
        {/* Top & Bottom Center Crown Notches */}
        <svg
          width="14"
          height="5"
          viewBox="0 0 14 5"
          className="absolute left-1/2 top-[1.5px] -translate-x-1/2"
        >
          <path d="M0 0H14L10 4.5H4L0 0Z" fill={leftGem} fillOpacity="0.62" />
        </svg>
        <svg
          width="14"
          height="5"
          viewBox="0 0 14 5"
          className="absolute bottom-[1.5px] left-1/2 -translate-x-1/2"
        >
          <path d="M4 0.5H10L14 5H0L4 0.5Z" fill={rightGem} fillOpacity="0.62" />
        </svg>
        {/* Left & Right Inlaid Faceted Diamond Rune Gems */}
        <svg
          width="10"
          height="10"
          viewBox="0 0 10 10"
          className="absolute left-2.5 top-1/2 -translate-y-1/2"
        >
          <path d="M5 0.5L9.5 5L5 9.5L0.5 5Z" fill={leftGem} fillOpacity="0.88" />
          <path d="M5 2.4L7.6 5L5 7.6L2.4 5Z" fill="#FFFFFF" fillOpacity="0.48" />
        </svg>
        <svg
          width="10"
          height="10"
          viewBox="0 0 10 10"
          className="absolute right-2.5 top-1/2 -translate-y-1/2"
        >
          <path d="M5 0.5L9.5 5L5 9.5L0.5 5Z" fill={rightGem} fillOpacity="0.88" />
          <path d="M5 2.4L7.6 5L5 7.6L2.4 5Z" fill="#FFFFFF" fillOpacity="0.48" />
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
        <path d="M3 0L6 3L3 6L0 3Z" fill={leftGem} />
      </svg>
      <svg
        width="6"
        height="6"
        viewBox="0 0 6 6"
        className="absolute right-1.5 top-1/2 -translate-y-1/2 opacity-85"
      >
        <path d="M3 0L6 3L3 6L0 3Z" fill={rightGem} />
      </svg>
    </span>
  );
};

interface HeroLaunchCrestButtonProps {
  label: string;
  tone: 'gold' | 'cyan' | 'amber';
  icon: React.ReactNode;
  disabled: boolean;
  onClick: () => void;
}

/**
 * Heroic Spearhead & Crowned Hextech Centerpiece Button (`PLAY`, `INSTALL .ZIP`, `SYNC & PLAY`).
 * Custom layered SVG blade-wing bezel, arcane energy core aura, and flanking spearhead crystal gems.
 */
export const HeroLaunchCrestButton: React.FC<HeroLaunchCrestButtonProps> = ({
  label,
  tone,
  icon,
  disabled,
  onClick,
}) => {
  const uid = useId().replace(/:/g, '');
  const rimGradId = `crestRim-${uid}`;
  const coreGradId = `crestCore-${uid}`;
  const auraGradId = `crestAura-${uid}`;
  const innerRimId = `crestInner-${uid}`;

  const palette =
    disabled
      ? {
          rim0: '#4E5868',
          rim1: '#687385',
          rim2: '#4E5868',
          coreTop: '#161E2B',
          coreBot: '#0B1019',
          aura: '#64748B',
          gemL: '#64748B',
          gemR: '#64748B',
          text: '#8D96A5',
          glowCss: 'drop-shadow(0 2px 6px rgba(0,0,0,0.65))',
        }
      : tone === 'cyan'
        ? {
            rim0: '#22E4EC',
            rim1: '#0AC8B9',
            rim2: '#F5E2AC',
            coreTop: '#0E586D',
            coreBot: '#031C28',
            aura: '#22E4EC',
            gemL: '#22E4EC',
            gemR: '#F5E2AC',
            text: '#E7FEFC',
            glowCss:
              'drop-shadow(-3px -1px 10px rgba(34,228,236,0.45)) drop-shadow(3px 2px 10px rgba(245,226,172,0.28))',
          }
        : tone === 'amber'
          ? {
              rim0: '#22E4EC',
              rim1: '#F59E0B',
              rim2: '#FDE68A',
              coreTop: '#6B3408',
              coreBot: '#1E0D02',
              aura: '#F59E0B',
              gemL: '#22E4EC',
              gemR: '#FBBF24',
              text: '#FEF3C7',
              glowCss:
                'drop-shadow(-3px -1px 10px rgba(34,228,236,0.34)) drop-shadow(3px 2px 12px rgba(245,158,11,0.48))',
            }
          : {
              rim0: '#22E4EC',
              rim1: '#F5E2AC',
              rim2: '#C8AA6E',
              coreTop: '#0E3954',
              coreBot: '#041222',
              aura: '#22E4EC',
              gemL: '#22E4EC',
              gemR: '#F5E2AC',
              text: '#FFF6DC',
              glowCss:
                'drop-shadow(-3px -1px 11px rgba(34,228,236,0.42)) drop-shadow(3px 2px 12px rgba(245,226,172,0.42))',
            };

  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      data-testid="hextech-primary-cta"
      style={{ filter: palette.glowCss }}
      className="group relative inline-flex h-[44px] w-[234px] max-w-full shrink-0 items-center justify-center transition-all duration-150 hover:-translate-y-0.5 hover:brightness-110 active:translate-y-[0.5px] disabled:cursor-not-allowed disabled:opacity-70 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0AC8B9]"
    >
      <svg
        viewBox="0 0 240 46"
        preserveAspectRatio="none"
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 h-full w-full"
      >
        <defs>
          <linearGradient id={rimGradId} x1="0" y1="4" x2="240" y2="42" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor={palette.rim0} />
            <stop offset="38%" stopColor={palette.rim1} />
            <stop offset="72%" stopColor={palette.rim2} />
            <stop offset="100%" stopColor={palette.rim0} />
          </linearGradient>
          <linearGradient id={innerRimId} x1="20" y1="6" x2="220" y2="40" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor={palette.rim0} stopOpacity="0.6" />
            <stop offset="50%" stopColor="#FFF5D6" stopOpacity="0.72" />
            <stop offset="100%" stopColor={palette.rim2} stopOpacity="0.6" />
          </linearGradient>
          <linearGradient id={coreGradId} x1="120" y1="3" x2="120" y2="43" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor={palette.coreTop} />
            <stop offset="100%" stopColor={palette.coreBot} />
          </linearGradient>
          <radialGradient id={auraGradId} cx="50%" cy="50%" r="55%">
            <stop offset="0%" stopColor={palette.aura} stopOpacity="0.32" />
            <stop offset="55%" stopColor={palette.rim2} stopOpacity="0.12" />
            <stop offset="100%" stopColor={palette.coreBot} stopOpacity="0" />
          </radialGradient>
        </defs>

        {/* Outer Stepped Spearhead & Crown Body */}
        <path
          d="M 3 23 L 20 6 L 56 6 L 64 2.5 L 176 2.5 L 184 6 L 220 6 L 237 23 L 220 40 L 184 40 L 176 43.5 L 64 43.5 L 56 40 L 20 40 Z"
          fill={`url(#${coreGradId})`}
          stroke={`url(#${rimGradId})`}
          strokeWidth="2.1"
          strokeLinejoin="miter"
        />

        {/* Radiant Inner Core Energy Aura */}
        <path
          d="M 10 23 L 24 9 L 58 9 L 65 5.5 L 175 5.5 L 182 9 L 216 9 L 230 23 L 216 37 L 182 37 L 175 40.5 L 65 40.5 L 58 37 L 24 37 Z"
          fill={`url(#${auraGradId})`}
          stroke={`url(#${innerRimId})`}
          strokeWidth="1"
          className="transition-opacity duration-200 group-hover:opacity-100 opacity-85"
        />

        {/* Upper Metallic Crown Specular Line */}
        <line x1="68" y1="6.5" x2="172" y2="6.5" stroke="#FFF9E6" strokeOpacity="0.52" strokeWidth="1" />

        {/* Center Top & Bottom Crown Crest Jewels */}
        <polygon points="113,2.5 127,2.5 123,7.5 117,7.5" fill={palette.rim1} fillOpacity="0.92" />
        <polygon points="117,38.5 123,38.5 127,43.5 113,43.5" fill={palette.rim2} fillOpacity="0.88" />

        {/* Left Spearhead Crystal & Inner Chevron */}
        <polygon points="9,23 18,17.5 25,23 18,28.5" fill={palette.gemL} />
        <polygon points="14,23 18,20.2 21.5,23 18,25.8" fill="#FFFFFF" fillOpacity="0.68" />
        <polyline
          points="33,16.5 27.5,23 33,29.5"
          fill="none"
          stroke={palette.gemL}
          strokeOpacity="0.72"
          strokeWidth="1.5"
        />

        {/* Right Spearhead Crystal & Inner Chevron */}
        <polygon points="231,23 222,17.5 215,23 222,28.5" fill={palette.gemR} />
        <polygon points="226,23 222,20.2 218.5,23 222,25.8" fill="#FFFFFF" fillOpacity="0.68" />
        <polyline
          points="207,16.5 212.5,23 207,29.5"
          fill="none"
          stroke={palette.gemR}
          strokeOpacity="0.72"
          strokeWidth="1.5"
        />
      </svg>

      {/* Crisp Centered Icon + Engraved Display Title */}
      <span
        style={{ color: palette.text }}
        className="relative z-10 inline-flex items-center justify-center gap-2 px-9 font-display text-[13.5px] font-bold tracking-[0.16em] uppercase whitespace-nowrap drop-shadow-[0_2px_6px_rgba(0,0,0,0.95)]"
      >
        <span className="inline-flex items-center justify-center text-[#22E4EC] group-hover:text-white transition-colors">
          {icon}
        </span>
        <span>{label}</span>
      </span>
    </button>
  );
};


