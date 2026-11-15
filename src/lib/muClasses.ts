export type MuClassId =
  | 'dark-wizard'
  | 'dark-knight'
  | 'fairy-elf'
  | 'magic-gladiator'
  | 'dark-lord'
  | 'summoner'
  | 'rage-fighter'
  | 'grow-lancer'
  | 'rune-wizard'
  | 'slayer'
  | 'gun-crusher'
  | 'white-wizard'
  | 'lemuria-mage'
  | 'illusion-knight'
  | 'alchemist'
  | 'crusader';

export interface MuClassInfo {
  id: MuClassId;
  name: string;
  evolution: string;
  season: string;
  shortTag: string;
  assetName: string;
  avatarFile: string;
  accentHex: string;
}

export const DEFAULT_MU_CLASS_ID: MuClassId = 'dark-knight';

export const MU_CHARACTER_CLASSES: MuClassInfo[] = [
  {
    id: 'dark-wizard',
    name: 'Dark Wizard',
    evolution: 'Soul Wizard',
    season: 'Season 1',
    shortTag: 'DW',
    assetName: 'class_dark-wizard.jpg',
    avatarFile: 'src/assets/images/classes/dark-wizard.jpg',
    accentHex: '#A8C7FA',
  },
  {
    id: 'dark-knight',
    name: 'Dark Knight',
    evolution: 'Blade Master',
    season: 'Season 1',
    shortTag: 'DK',
    assetName: 'class_dark-knight.jpg',
    avatarFile: 'src/assets/images/classes/dark-knight.jpg',
    accentHex: '#F28B82',
  },
  {
    id: 'fairy-elf',
    name: 'Fairy Elf',
    evolution: 'Muse / Noble Elf',
    season: 'Season 1',
    shortTag: 'ELF',
    assetName: 'class_fairy-elf.jpg',
    avatarFile: 'src/assets/images/classes/fairy-elf.jpg',
    accentHex: '#81C995',
  },
  {
    id: 'magic-gladiator',
    name: 'Magic Gladiator',
    evolution: 'Duel Master',
    season: 'Season 1',
    shortTag: 'MG',
    assetName: 'class_magic-gladiator.jpg',
    avatarFile: 'src/assets/images/classes/magic-gladiator.jpg',
    accentHex: '#C58AF9',
  },
  {
    id: 'dark-lord',
    name: 'Dark Lord',
    evolution: 'Empire Lord',
    season: 'Season 2',
    shortTag: 'DL',
    assetName: 'class_dark-lord.jpg',
    avatarFile: 'src/assets/images/classes/dark-lord.jpg',
    accentHex: '#FDD663',
  },
  {
    id: 'summoner',
    name: 'Summoner',
    evolution: 'Dimension Master',
    season: 'Season 3',
    shortTag: 'SUM',
    assetName: 'class_summoner.jpg',
    avatarFile: 'src/assets/images/classes/summoner.jpg',
    accentHex: '#F06292',
  },
  {
    id: 'rage-fighter',
    name: 'Rage Fighter',
    evolution: 'Fist Blazer',
    season: 'Season 6',
    shortTag: 'RF',
    assetName: 'class_rage-fighter.jpg',
    avatarFile: 'src/assets/images/classes/rage-fighter.jpg',
    accentHex: '#FF8A65',
  },
  {
    id: 'grow-lancer',
    name: 'Grow Lancer',
    evolution: 'Arcane Lancer',
    season: 'Season 10',
    shortTag: 'GL',
    assetName: 'class_grow-lancer.jpg',
    avatarFile: 'src/assets/images/classes/grow-lancer.jpg',
    accentHex: '#4DD0E1',
  },
  {
    id: 'rune-wizard',
    name: 'Rune Wizard',
    evolution: 'Mystic Rune Mage',
    season: 'Season 13',
    shortTag: 'RW',
    assetName: 'class_rune-wizard.jpg',
    avatarFile: 'src/assets/images/classes/rune-wizard.jpg',
    accentHex: '#78D9EC',
  },
  {
    id: 'slayer',
    name: 'Slayer',
    evolution: 'Slaughterer',
    season: 'Season 15',
    shortTag: 'SLR',
    assetName: 'class_slayer.jpg',
    avatarFile: 'src/assets/images/classes/slayer.jpg',
    accentHex: '#E57373',
  },
  {
    id: 'gun-crusher',
    name: 'Gun Crusher',
    evolution: 'Justicer',
    season: 'Season 16',
    shortTag: 'GC',
    assetName: 'class_gun-crusher.jpg',
    avatarFile: 'src/assets/images/classes/gun-crusher.jpg',
    accentHex: '#FFB74D',
  },
  {
    id: 'white-wizard',
    name: 'White Wizard',
    evolution: 'Light Master',
    season: 'Season 17',
    shortTag: 'WW',
    assetName: 'class_white-wizard.jpg',
    avatarFile: 'src/assets/images/classes/white-wizard.jpg',
    accentHex: '#FFF59D',
  },
  {
    id: 'lemuria-mage',
    name: 'Lemuria Mage',
    evolution: 'Archmage',
    season: 'Season 17',
    shortTag: 'LEM',
    assetName: 'class_lemuria-mage.jpg',
    avatarFile: 'src/assets/images/classes/lemuria-mage.jpg',
    accentHex: '#9FA8DA',
  },
  {
    id: 'illusion-knight',
    name: 'Illusion Knight',
    evolution: 'Mirage Knight',
    season: 'Season 18',
    shortTag: 'IK',
    assetName: 'class_illusion-knight.jpg',
    avatarFile: 'src/assets/images/classes/illusion-knight.jpg',
    accentHex: '#B39DDB',
  },
  {
    id: 'alchemist',
    name: 'Alchemist',
    evolution: 'Creator Alchemist',
    season: 'Season 20',
    shortTag: 'ALC',
    assetName: 'class_alchemist.jpg',
    avatarFile: 'src/assets/images/classes/alchemist.jpg',
    accentHex: '#80CBC4',
  },
  {
    id: 'crusader',
    name: 'Crusader',
    evolution: 'Templar Knight',
    season: 'Season 21–22',
    shortTag: 'CRD',
    assetName: 'class_crusader.jpg',
    avatarFile: 'src/assets/images/classes/crusader.jpg',
    accentHex: '#FFE082',
  },
];

const CLASS_BY_ID = new Map<MuClassId, MuClassInfo>(
  MU_CHARACTER_CLASSES.map((c) => [c.id, c])
);

export function isMuClassId(value?: string | null): value is MuClassId {
  if (!value) return false;
  return CLASS_BY_ID.has(value as MuClassId);
}

export function getMuClassById(id?: string | null): MuClassInfo {
  if (id && isMuClassId(id)) {
    return CLASS_BY_ID.get(id)!;
  }
  return CLASS_BY_ID.get(DEFAULT_MU_CLASS_ID)!;
}

export function resolveMuClassId(
  id?: string | null,
  classLabel?: string | null,
  author?: string | null
): MuClassId {
  if (id && isMuClassId(id)) return id;

  const combined = `${classLabel ?? ''} ${author ?? ''}`.toLowerCase();
  if (!combined.trim()) return DEFAULT_MU_CLASS_ID;

  for (const cls of MU_CHARACTER_CLASSES) {
    if (
      combined.includes(cls.id) ||
      combined.includes(cls.name.toLowerCase()) ||
      combined.includes(cls.evolution.toLowerCase())
    ) {
      return cls.id;
    }
  }

  if (
    combined.includes('soul master') ||
    combined.includes('grand master') ||
    combined.includes('morgathsm') ||
    combined.includes('darkwizard')
  ) {
    return 'dark-wizard';
  }
  if (
    combined.includes('blade knight') ||
    combined.includes('dragon knight') ||
    combined.includes('kaelenbk') ||
    combined.includes('sorendk') ||
    combined.includes('darkknight')
  ) {
    return 'dark-knight';
  }
  if (
    combined.includes('muse elf') ||
    combined.includes('high elf') ||
    combined.includes('aureliaelf') ||
    combined.includes('noriaelf')
  ) {
    return 'fairy-elf';
  }
  if (combined.includes('gladiator') || combined.includes('magic gladiator')) {
    return 'magic-gladiator';
  }
  if (combined.includes('dark lord') || combined.includes('guild leader') || combined.includes('valkyrie')) {
    return 'dark-lord';
  }
  if (combined.includes('summon')) return 'summoner';
  if (combined.includes('rage') || combined.includes('fist')) return 'rage-fighter';
  if (combined.includes('lancer')) return 'grow-lancer';
  if (combined.includes('rune')) return 'rune-wizard';
  if (combined.includes('slayer')) return 'slayer';
  if (combined.includes('gun')) return 'gun-crusher';
  if (combined.includes('white') || combined.includes('game master') || combined.includes('gm_')) {
    return 'white-wizard';
  }
  if (combined.includes('lemuria')) return 'lemuria-mage';
  if (combined.includes('illusion')) return 'illusion-knight';
  if (combined.includes('alchemist')) return 'alchemist';
  if (combined.includes('crusader') || combined.includes('templar')) return 'crusader';

  return DEFAULT_MU_CLASS_ID;
}
