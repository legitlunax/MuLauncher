export type GraphicsPresetId = 0 | 1 | 2 | 3;

export type RootConfigLanguageCode =
  | ''
  | 'Eng'
  | 'Por'
  | 'Spn'
  | 'Chs'
  | 'Kor'
  | 'Vie'
  | 'Tai'
  | 'Heb';

export interface SettingsFontSection {
  'font-korean': number;
  'font-chinase': number;
  'font-english': number;
  'font-thai': number;
  'font-hebrew': number;
}

export interface GraphicsPresetValues {
  ShadowQuality: number;
  EffectQuality: number;
  VegetationDensity: number;
  CharacterQuality: number;
  VSync: number;
  MSAALevel: number;
  FXAAEnabled: number;
  DepthOfFieldEnabled: number;
  FogEnabled: number;
  AdaptiveFXEnabled: number;
  FXEmission60HzEnabled: number;
  GammaX100: number;
  ExposureX100: number;
  ContrastX100: number;
  SaturationX100: number;
  GlowEnabled: number;
  ChromeEnabled: number;
  TerrainLightEnabled: number;
  TerrainLightX10: number;
}

export interface GraphicsSection extends GraphicsPresetValues {
  ConfigVersion: number;
  GraphicsPreset: GraphicsPresetId;
  WeatherEnabled: number;
  Zoom: number;
  Borderless: number;
  SaveCamera: number;
  ExtraZoom: number;
  QuestSystemIcon: number;
  MonsterTopHitDamage: number;
  HPBarMonster: number;
  HPBarPlayer: number;
  LegacyZenDrop: number;
  FpsLimitMode: number;
  FpsTarget: number;
  ZoomWheelKey: number;
  NewEngine: number;
  TextureQuality: number;
  TextureFiltering: number;
  AnisotropyLevel: number;
  DepthPrecision: number;
  WaterQuality: number;
  Render30Shadows: number;
}

export interface CEffectSection {
  CEffect: number;
  CMapRenderMesh: number;
  CEffectRenderMesh: number;
  CMapEffect: number;
  CSetEffect: number;
  CAnimationItem: number;
  CAnimationWings: number;
  CEffectRenderMeshIngame: number;
  CEffectRenderMeshIngameCommand: number;
  FontRenderBitmap: number;
  CMapEX: number;
  CWingBright: number;
  IndexKeyx10: number;
  IndexKeyx100: number;
}

export interface RootConfigIni {
  settingsFont: SettingsFontSection;
  graphics: GraphicsSection;
  presetLow: GraphicsPresetValues;
  presetMedium: GraphicsPresetValues;
  presetHigh: GraphicsPresetValues;
  presetUltra: GraphicsPresetValues;
  ceffect: CEffectSection;
  languageCode: RootConfigLanguageCode;
}

export const GRAPHICS_PRESET_LABELS: Record<GraphicsPresetId, string> = {
  0: 'Low (Legacy PC)',
  1: 'Medium (Balanced)',
  2: 'High (Default)',
  3: 'Ultra (Modern PC)',
};

export function createDefaultRootConfigIni(): RootConfigIni {
  return {
    settingsFont: {
      'font-korean': 0,
      'font-chinase': 0,
      'font-english': 1,
      'font-thai': 0,
      'font-hebrew': 0,
    },
    graphics: {
      ConfigVersion: 4,
      GraphicsPreset: 2,
      WeatherEnabled: 0,
      ShadowQuality: 2,
      EffectQuality: 3,
      VegetationDensity: 2,
      CharacterQuality: 2,
      VSync: 0,
      MSAALevel: 4,
      FXAAEnabled: 1,
      DepthOfFieldEnabled: 1,
      FogEnabled: 1,
      AdaptiveFXEnabled: 1,
      FXEmission60HzEnabled: 1,
      GammaX100: 140,
      ExposureX100: 102,
      ContrastX100: 100,
      SaturationX100: 100,
      GlowEnabled: 1,
      ChromeEnabled: 1,
      TerrainLightEnabled: 1,
      TerrainLightX10: 20,
      Zoom: 35,
      Borderless: 0,
      SaveCamera: 1,
      ExtraZoom: 0,
      QuestSystemIcon: 1,
      MonsterTopHitDamage: 1,
      HPBarMonster: 1,
      HPBarPlayer: 1,
      LegacyZenDrop: 1,
      FpsLimitMode: 60,
      FpsTarget: 60,
      ZoomWheelKey: 3,
      NewEngine: 1,
      TextureQuality: 2,
      TextureFiltering: 2,
      AnisotropyLevel: 16,
      DepthPrecision: 32,
      WaterQuality: 3,
      Render30Shadows: 0,
    },
    presetLow: {
      ShadowQuality: 0,
      EffectQuality: 1,
      VegetationDensity: 0,
      CharacterQuality: 0,
      VSync: 0,
      MSAALevel: 0,
      FXAAEnabled: 0,
      DepthOfFieldEnabled: 0,
      FogEnabled: 0,
      AdaptiveFXEnabled: 1,
      FXEmission60HzEnabled: 1,
      GammaX100: 100,
      ExposureX100: 100,
      ContrastX100: 100,
      SaturationX100: 100,
      GlowEnabled: 0,
      ChromeEnabled: 0,
      TerrainLightEnabled: 1,
      TerrainLightX10: 5,
    },
    presetMedium: {
      ShadowQuality: 1,
      EffectQuality: 2,
      VegetationDensity: 1,
      CharacterQuality: 1,
      VSync: 0,
      MSAALevel: 2,
      FXAAEnabled: 0,
      DepthOfFieldEnabled: 1,
      FogEnabled: 0,
      AdaptiveFXEnabled: 1,
      FXEmission60HzEnabled: 1,
      GammaX100: 100,
      ExposureX100: 100,
      ContrastX100: 100,
      SaturationX100: 100,
      GlowEnabled: 1,
      ChromeEnabled: 1,
      TerrainLightEnabled: 1,
      TerrainLightX10: 7,
    },
    presetHigh: {
      ShadowQuality: 2,
      EffectQuality: 3,
      VegetationDensity: 2,
      CharacterQuality: 2,
      VSync: 0,
      MSAALevel: 4,
      FXAAEnabled: 1,
      DepthOfFieldEnabled: 1,
      FogEnabled: 1,
      AdaptiveFXEnabled: 1,
      FXEmission60HzEnabled: 1,
      GammaX100: 100,
      ExposureX100: 102,
      ContrastX100: 100,
      SaturationX100: 100,
      GlowEnabled: 1,
      ChromeEnabled: 1,
      TerrainLightEnabled: 1,
      TerrainLightX10: 8,
    },
    presetUltra: {
      ShadowQuality: 3,
      EffectQuality: 4,
      VegetationDensity: 3,
      CharacterQuality: 3,
      VSync: 0,
      MSAALevel: 8,
      FXAAEnabled: 1,
      DepthOfFieldEnabled: 1,
      FogEnabled: 1,
      AdaptiveFXEnabled: 1,
      FXEmission60HzEnabled: 1,
      GammaX100: 100,
      ExposureX100: 100,
      ContrastX100: 100,
      SaturationX100: 100,
      GlowEnabled: 1,
      ChromeEnabled: 1,
      TerrainLightEnabled: 1,
      TerrainLightX10: 10,
    },
    ceffect: {
      CEffect: 1,
      CMapRenderMesh: 1,
      CEffectRenderMesh: 1,
      CMapEffect: 1,
      CSetEffect: 1,
      CAnimationItem: 1,
      CAnimationWings: 1,
      CEffectRenderMeshIngame: 1,
      CEffectRenderMeshIngameCommand: 0,
      FontRenderBitmap: 1,
      CMapEX: 1,
      CWingBright: 1,
      IndexKeyx10: 16,
      IndexKeyx100: 17,
    },
    languageCode: 'Eng',
  };
}

export function applyGraphicsPreset(
  config: RootConfigIni,
  presetId: GraphicsPresetId
): RootConfigIni {
  const source =
    presetId === 0
      ? config.presetLow
      : presetId === 1
        ? config.presetMedium
        : presetId === 3
          ? config.presetUltra
          : config.presetHigh;

  const extraByPreset =
    presetId === 0
      ? { TextureQuality: 0, TextureFiltering: 0, AnisotropyLevel: 1, WaterQuality: 0 }
      : presetId === 1
        ? { TextureQuality: 1, TextureFiltering: 1, AnisotropyLevel: 4, WaterQuality: 1 }
        : presetId === 3
          ? { TextureQuality: 2, TextureFiltering: 2, AnisotropyLevel: 16, WaterQuality: 3 }
          : { TextureQuality: 2, TextureFiltering: 2, AnisotropyLevel: 16, WaterQuality: 3 };

  return {
    ...config,
    graphics: {
      ...config.graphics,
      ...source,
      ...extraByPreset,
      GraphicsPreset: presetId,
    },
  };
}

function formatSection(
  name: string,
  entries: Array<[string, string | number] | { comment: string }>
): string {
  const lines = [`[${name}]`];
  for (const item of entries) {
    if ('comment' in item) {
      lines.push(`; ${item.comment}`);
    } else {
      lines.push(`${item[0]}=${item[1]}`);
    }
  }
  return lines.join('\r\n');
}

function presetEntries(p: GraphicsPresetValues): Array<[string, number]> {
  return [
    ['ShadowQuality', p.ShadowQuality],
    ['EffectQuality', p.EffectQuality],
    ['VegetationDensity', p.VegetationDensity],
    ['CharacterQuality', p.CharacterQuality],
    ['VSync', p.VSync],
    ['MSAALevel', p.MSAALevel],
    ['FXAAEnabled', p.FXAAEnabled],
    ['DepthOfFieldEnabled', p.DepthOfFieldEnabled],
    ['FogEnabled', p.FogEnabled],
    ['AdaptiveFXEnabled', p.AdaptiveFXEnabled],
    ['FXEmission60HzEnabled', p.FXEmission60HzEnabled],
    ['GammaX100', p.GammaX100],
    ['ExposureX100', p.ExposureX100],
    ['ContrastX100', p.ContrastX100],
    ['SaturationX100', p.SaturationX100],
    ['GlowEnabled', p.GlowEnabled],
    ['ChromeEnabled', p.ChromeEnabled],
    ['TerrainLightEnabled', p.TerrainLightEnabled],
    ['TerrainLightX10', p.TerrainLightX10],
  ];
}

export function serializeRootConfigIni(cfg: RootConfigIni): string {
  const g = cfg.graphics;
  const sf = cfg.settingsFont;
  const ce = cfg.ceffect;

  return [
    formatSection('SettingsFont', [
      ['font-korean', sf['font-korean']],
      ['font-chinase', sf['font-chinase']],
      ['font-english', sf['font-english']],
      ['font-thai', sf['font-thai']],
      ['font-hebrew', sf['font-hebrew']],
    ]),
    formatSection('Graphics', [
      ['ConfigVersion', g.ConfigVersion],
      ['GraphicsPreset', g.GraphicsPreset],
      ['WeatherEnabled', g.WeatherEnabled],
      ['ShadowQuality', g.ShadowQuality],
      ['EffectQuality', g.EffectQuality],
      ['VegetationDensity', g.VegetationDensity],
      ['CharacterQuality', g.CharacterQuality],
      ['VSync', g.VSync],
      ['MSAALevel', g.MSAALevel],
      ['FXAAEnabled', g.FXAAEnabled],
      ['DepthOfFieldEnabled', g.DepthOfFieldEnabled],
      ['FogEnabled', g.FogEnabled],
      ['AdaptiveFXEnabled', g.AdaptiveFXEnabled],
      ['FXEmission60HzEnabled', g.FXEmission60HzEnabled],
      ['GammaX100', g.GammaX100],
      ['ExposureX100', g.ExposureX100],
      ['ContrastX100', g.ContrastX100],
      ['SaturationX100', g.SaturationX100],
      ['GlowEnabled', g.GlowEnabled],
      ['ChromeEnabled', g.ChromeEnabled],
      ['TerrainLightEnabled', g.TerrainLightEnabled],
      ['TerrainLightX10', g.TerrainLightX10],
      ['Zoom', g.Zoom],
      ['Borderless', g.Borderless],
      ['SaveCamera', g.SaveCamera],
      { comment: 'Extra zoom: 0=normal range, 1=map overview. ALT + mouse wheel (ZoomWheelKey=3).' },
      ['ExtraZoom', g.ExtraZoom],
      ['QuestSystemIcon', g.QuestSystemIcon],
      ['MonsterTopHitDamage', g.MonsterTopHitDamage],
      ['HPBarMonster', g.HPBarMonster],
      ['HPBarPlayer', g.HPBarPlayer],
      ['LegacyZenDrop', g.LegacyZenDrop],
      ['FpsLimitMode', g.FpsLimitMode],
      ['FpsTarget', g.FpsTarget],
      ['ZoomWheelKey', g.ZoomWheelKey],
      ['NewEngine', g.NewEngine],
      ['TextureQuality', g.TextureQuality],
      ['TextureFiltering', g.TextureFiltering],
      ['AnisotropyLevel', g.AnisotropyLevel],
      ['DepthPrecision', g.DepthPrecision],
      ['WaterQuality', g.WaterQuality],
      ['Render30Shadows', g.Render30Shadows],
    ]),
    formatSection('PresetLow', presetEntries(cfg.presetLow)),
    formatSection('PresetMedium', presetEntries(cfg.presetMedium)),
    formatSection('PresetHigh', presetEntries(cfg.presetHigh)),
    formatSection('PresetUltra', presetEntries(cfg.presetUltra)),
    formatSection('CEffect', [
      ['CEffect', ce.CEffect],
      ['CMapRenderMesh', ce.CMapRenderMesh],
      ['CEffectRenderMesh', ce.CEffectRenderMesh],
      ['CMapEffect', ce.CMapEffect],
      ['CSetEffect', ce.CSetEffect],
      ['CAnimationItem', ce.CAnimationItem],
      ['CAnimationWings', ce.CAnimationWings],
      ['CEffectRenderMeshIngame', ce.CEffectRenderMeshIngame],
      ['CEffectRenderMeshIngameCommand', ce.CEffectRenderMeshIngameCommand],
      ['FontRenderBitmap', ce.FontRenderBitmap],
      ['CMapEX', ce.CMapEX],
      ['CWingBright', ce.CWingBright],
      ['IndexKeyx10', ce.IndexKeyx10],
      ['IndexKeyx100', ce.IndexKeyx100],
    ]),
    formatSection('Language', [
      { comment: 'Eng, Por, Spn, Chs, Kor, Vie, Tai, Heb. Blank uses launcher LangSelection.' },
      ['Code', cfg.languageCode],
    ]),
    '',
  ].join('\r\n\r\n');
}

export function parseRootConfigIni(iniText: string): RootConfigIni {
  const base = createDefaultRootConfigIni();
  const sections: Record<string, Record<string, string>> = {};
  let current = '';

  for (const raw of iniText.split(/\r?\n/)) {
    const line = raw.trim();
    if (!line || line.startsWith(';') || line.startsWith('#')) continue;
    if (line.startsWith('[') && line.endsWith(']')) {
      current = line.slice(1, -1).trim();
      if (!sections[current]) sections[current] = {};
      continue;
    }
    const eq = line.indexOf('=');
    if (eq > 0 && current) {
      sections[current][line.slice(0, eq).trim()] = line.slice(eq + 1).trim();
    }
  }

  const readNums = <T extends object>(sec: Record<string, string> | undefined, defaults: T): T => {
    if (!sec) return defaults;
    const out: Record<string, number> = { ...(defaults as Record<string, number>) };
    for (const key of Object.keys(out)) {
      if (sec[key] !== undefined) {
        const parsed = parseInt(sec[key], 10);
        if (!Number.isNaN(parsed)) out[key] = parsed;
      }
    }
    return out as T;
  };

  const graphics = readNums(sections.Graphics, base.graphics);
  const presetVal = graphics.GraphicsPreset;
  graphics.GraphicsPreset =
    presetVal === 0 || presetVal === 1 || presetVal === 2 || presetVal === 3 ? presetVal : 2;

  return {
    settingsFont: readNums(sections.SettingsFont, base.settingsFont),
    graphics,
    presetLow: readNums(sections.PresetLow, base.presetLow),
    presetMedium: readNums(sections.PresetMedium, base.presetMedium),
    presetHigh: readNums(sections.PresetHigh, base.presetHigh),
    presetUltra: readNums(sections.PresetUltra, base.presetUltra),
    ceffect: readNums(sections.CEffect, base.ceffect),
    languageCode: (sections.Language?.Code ?? base.languageCode) as RootConfigLanguageCode,
  };
}
