export type ServerColorPresetId =
  | 'blue'
  | 'indigo'
  | 'gold'
  | 'crimson'
  | 'emerald'
  | 'violet'
  | 'cyan';

export interface ServerColorTheme {
  id: string;
  label: string;
  swatchHex: string;
  borderIdle: string;
  borderHover: string;
  borderSelected: string;
  fillIdle: string;
  fillHover: string;
  fillSelected: string;
  selectedGlow: string;
  isCustomHex: boolean;
}

export const SERVER_COLOR_PRESETS: ReadonlyArray<ServerColorTheme> = [
  {
    id: 'blue',
    label: 'Sapphire Blue',
    swatchHex: '#5D95FF',
    borderIdle: 'rgba(71, 103, 178, 0.55)',
    borderHover: 'rgba(110, 162, 255, 0.78)',
    borderSelected: '#5D95FF',
    fillIdle: 'rgba(15, 27, 51, 0.38)',
    fillHover: 'rgba(19, 34, 64, 0.48)',
    fillSelected: 'rgba(15, 27, 51, 0.50)',
    selectedGlow: '0 0 20px rgba(77, 124, 255, 0.22)',
    isCustomHex: false,
  },
  {
    id: 'indigo',
    label: 'Arcane Indigo',
    swatchHex: '#829BFF',
    borderIdle: 'rgba(76, 92, 150, 0.52)',
    borderHover: 'rgba(123, 142, 212, 0.78)',
    borderSelected: '#829BFF',
    fillIdle: 'rgba(20, 25, 50, 0.38)',
    fillHover: 'rgba(25, 32, 64, 0.48)',
    fillSelected: 'rgba(20, 26, 51, 0.50)',
    selectedGlow: '0 0 20px rgba(110, 136, 245, 0.22)',
    isCustomHex: false,
  },
  {
    id: 'gold',
    label: 'Imperial Gold',
    swatchHex: '#E0B15A',
    borderIdle: 'rgba(154, 116, 59, 0.52)',
    borderHover: 'rgba(201, 155, 84, 0.78)',
    borderSelected: '#E0B15A',
    fillIdle: 'rgba(35, 25, 14, 0.40)',
    fillHover: 'rgba(44, 32, 18, 0.50)',
    fillSelected: 'rgba(38, 27, 14, 0.52)',
    selectedGlow: '0 0 20px rgba(224, 177, 90, 0.20)',
    isCustomHex: false,
  },
  {
    id: 'crimson',
    label: 'Blood Crimson',
    swatchHex: '#F06A78',
    borderIdle: 'rgba(168, 66, 78, 0.54)',
    borderHover: 'rgba(229, 102, 118, 0.78)',
    borderSelected: '#F06A78',
    fillIdle: 'rgba(42, 15, 20, 0.40)',
    fillHover: 'rgba(54, 20, 26, 0.50)',
    fillSelected: 'rgba(46, 17, 23, 0.52)',
    selectedGlow: '0 0 20px rgba(240, 106, 120, 0.22)',
    isCustomHex: false,
  },
  {
    id: 'emerald',
    label: 'Lorencia Emerald',
    swatchHex: '#4CD49A',
    borderIdle: 'rgba(52, 142, 104, 0.54)',
    borderHover: 'rgba(84, 204, 152, 0.78)',
    borderSelected: '#4CD49A',
    fillIdle: 'rgba(12, 36, 28, 0.40)',
    fillHover: 'rgba(16, 48, 37, 0.50)',
    fillSelected: 'rgba(14, 40, 31, 0.52)',
    selectedGlow: '0 0 20px rgba(76, 212, 154, 0.20)',
    isCustomHex: false,
  },
  {
    id: 'violet',
    label: 'Abyssal Violet',
    swatchHex: '#B68EFF',
    borderIdle: 'rgba(116, 84, 182, 0.54)',
    borderHover: 'rgba(168, 132, 238, 0.78)',
    borderSelected: '#B68EFF',
    fillIdle: 'rgba(28, 18, 48, 0.40)',
    fillHover: 'rgba(37, 24, 64, 0.50)',
    fillSelected: 'rgba(31, 20, 54, 0.52)',
    selectedGlow: '0 0 20px rgba(182, 142, 255, 0.22)',
    isCustomHex: false,
  },
  {
    id: 'cyan',
    label: 'Icewind Cyan',
    swatchHex: '#3FD8DF',
    borderIdle: 'rgba(48, 146, 156, 0.54)',
    borderHover: 'rgba(72, 208, 218, 0.78)',
    borderSelected: '#3FD8DF',
    fillIdle: 'rgba(12, 33, 42, 0.40)',
    fillHover: 'rgba(17, 44, 56, 0.50)',
    fillSelected: 'rgba(14, 38, 48, 0.52)',
    selectedGlow: '0 0 20px rgba(63, 216, 223, 0.20)',
    isCustomHex: false,
  },
];

const HEX_COLOR_RE = /^#[0-9a-f]{6}$/i;

export function getDefaultServerColorId(index = 0): ServerColorPresetId {
  const slot = Math.abs(index) % 3;
  if (slot === 0) return 'blue';
  if (slot === 1) return 'indigo';
  return 'gold';
}

export function normalizeServerCardColor(raw?: string, fallbackIndex = 0): string {
  const trimmed = (raw ?? '').trim();
  if (!trimmed) return getDefaultServerColorId(fallbackIndex);
  const lower = trimmed.toLowerCase();
  const preset = SERVER_COLOR_PRESETS.find((p) => p.id === lower);
  if (preset) return preset.id;
  if (HEX_COLOR_RE.test(trimmed)) return trimmed.toUpperCase();
  if (/^[0-9a-f]{6}$/i.test(trimmed)) return `#${trimmed.toUpperCase()}`;
  return getDefaultServerColorId(fallbackIndex);
}

export function parseHexRgb(hex: string): { r: number; g: number; b: number } | null {
  const cleaned = hex.trim();
  if (!HEX_COLOR_RE.test(cleaned)) return null;
  return {
    r: parseInt(cleaned.slice(1, 3), 16),
    g: parseInt(cleaned.slice(3, 5), 16),
    b: parseInt(cleaned.slice(5, 7), 16),
  };
}

export function resolveServerColorTheme(rawColor?: string, fallbackIndex = 0): ServerColorTheme {
  const normalized = normalizeServerCardColor(rawColor, fallbackIndex);
  const preset = SERVER_COLOR_PRESETS.find((p) => p.id === normalized);
  if (preset) return preset;

  const rgb = parseHexRgb(normalized);
  if (!rgb) return SERVER_COLOR_PRESETS[0];

  const { r, g, b } = rgb;
  const idleBorderR = Math.round(r * 0.68);
  const idleBorderG = Math.round(g * 0.68);
  const idleBorderB = Math.round(b * 0.68);
  const hoverBorderR = Math.min(255, Math.round(r * 0.88 + 20));
  const hoverBorderG = Math.min(255, Math.round(g * 0.88 + 20));
  const hoverBorderB = Math.min(255, Math.round(b * 0.88 + 20));

  const fillR = Math.max(8, Math.round(r * 0.16));
  const fillG = Math.max(10, Math.round(g * 0.16));
  const fillB = Math.max(14, Math.round(b * 0.16));
  const hoverFillR = Math.max(12, Math.round(r * 0.22));
  const hoverFillG = Math.max(14, Math.round(g * 0.22));
  const hoverFillB = Math.max(18, Math.round(b * 0.22));

  return {
    id: normalized,
    label: `Custom (${normalized})`,
    swatchHex: normalized,
    borderIdle: `rgba(${idleBorderR}, ${idleBorderG}, ${idleBorderB}, 0.56)`,
    borderHover: `rgba(${hoverBorderR}, ${hoverBorderG}, ${hoverBorderB}, 0.80)`,
    borderSelected: normalized,
    fillIdle: `rgba(${fillR}, ${fillG}, ${fillB}, 0.40)`,
    fillHover: `rgba(${hoverFillR}, ${hoverFillG}, ${hoverFillB}, 0.50)`,
    fillSelected: `rgba(${fillR}, ${fillG}, ${fillB}, 0.52)`,
    selectedGlow: `0 0 20px rgba(${r}, ${g}, ${b}, 0.22)`,
    isCustomHex: true,
  };
}
