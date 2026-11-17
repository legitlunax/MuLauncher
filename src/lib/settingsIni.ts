export type ClientConfigFormat = 'config_ini_v4' | 'settings_ini_s6';
export type ClientConfigMode = 'auto' | ClientConfigFormat;

export interface AntiLagSection {
  DisableStaticEffect: number;
  DisableDynamicEffect: number;
  DisableSkillEffect: number;
  DisableGlowEffect: number;
  DisableWings: number;
  DisableCloak: number;
  DisableObject: number;
  DisableBlur: number;
  DisableShadow: number;
  DisablePet: number;
  DisableLeaves: number;
  ReduceMemory: number;
}

export interface SettingsGraphicsSection {
  Anisotropy: number;
  MaxAnisotropy: number;
  Linear: number;
  Fog: number;
  TronEffects: number;
  MiniMap: number;
  DisableNewFPS: number;
  MinimizeOptimization: number;
}

export interface OtherSection {
  CustomInterface: number;
  ServerTime: number;
  DisablePing: number;
  CloseMessageBox: number;
  DisableAutoCtrl: number;
  WideScreenMode: number;
  Debug: number;
}

export interface FontSection {
  FontEnable: number;
  FontName1: string;
  FontName2: string;
  FontName3: string;
  FontName4: string;
  FontName5: string;
  FontNameMini: string;
  FontNameGL: string;
  FontSize1: number;
  FontSize2: number;
  FontSize3: number;
  FontSize4: number;
  FontSize5: number;
  FontSizeMini: number;
  FontSizeGL: number;
}

export interface OptionsSection {
  HealthBarPlayer: number;
  HealthBarMonster: number;
  HudNumberFormat: number;
  MoveFavorite: string;
}

export interface ConfiguracionSection {
  SkyBox: number;
  DayNight: number;
}

export interface AutoLoginSection {
  User: string;
  Password: string;
  SaveData: number;
}

export interface DiscordSettingsSection {
  DiscordShowPresence: number;
}

export interface SettingsIniConfig {
  antiLag: AntiLagSection;
  graphics: SettingsGraphicsSection;
  other: OtherSection;
  font: FontSection;
  options: OptionsSection;
  configuracion: ConfiguracionSection;
  autoLogin: AutoLoginSection;
  discord: DiscordSettingsSection;
}

export interface ClientConfigDetectionResult {
  format: ClientConfigFormat | 'unknown';
  fileName: 'config.ini' | 'Settings.ini' | 'unknown';
  versionLabel: string;
  detail: string;
  signals: string[];
  configVersion?: number;
  customInterface?: number;
  customInterfaceLabel?: string;
}

export const CUSTOM_INTERFACE_LABELS: Record<number, string> = {
  0: 'Season 6 Default',
  1: 'Season 1',
  2: 'Season 2',
  3: 'Season 3',
  4: 'Season 8',
  5: 'Navi Blue',
  6: 'Mu Legend',
};

export const CLIENT_CONFIG_FORMAT_LABELS: Record<ClientConfigFormat, string> = {
  config_ini_v4: 'config.ini (v4 · CEffect)',
  settings_ini_s6: 'Settings.ini (S6 · AntiLag)',
};

export interface InferredClientConfigResult {
  format: ClientConfigFormat;
  source: 'override' | 'client_file' | 'server_hint';
  fileName: 'config.ini' | 'Settings.ini';
  label: string;
}

export function inferClientConfigFormatFromFiles(params: {
  manualFormat?: ClientConfigFormat;
  localFileNames?: string[];
  serverId?: string;
  shortCode?: string;
  seasonLabel?: string;
}): InferredClientConfigResult {
  const { manualFormat, localFileNames = [], serverId = '', shortCode = '', seasonLabel = '' } = params;
  const isS6Hint =
    shortCode.toUpperCase().includes('S6') ||
    seasonLabel.toUpperCase().includes('SEASON 6') ||
    serverId === 'srv-season6';

  if (manualFormat) {
    const fileName = manualFormat === 'settings_ini_s6' ? 'Settings.ini' : 'config.ini';
    return {
      format: manualFormat,
      source: 'override',
      fileName,
      label:
        manualFormat === 'settings_ini_s6'
          ? 'Settings.ini · S6 Custom / AntiLag (Selected)'
          : 'config.ini · ConfigVersion v4 (Selected)',
    };
  }

  let hasSettingsIni = false;
  let hasConfigIni = false;
  for (const rawName of localFileNames) {
    const base = rawName.replace(/\\/g, '/').split('/').pop()?.toLowerCase() ?? '';
    if (base === 'settings.ini') hasSettingsIni = true;
    else if (base === 'config.ini') hasConfigIni = true;
  }

  if (hasSettingsIni && !hasConfigIni) {
    return {
      format: 'settings_ini_s6',
      source: 'client_file',
      fileName: 'Settings.ini',
      label: 'Settings.ini · Auto-Detected from Client',
    };
  }
  if (hasConfigIni && !hasSettingsIni) {
    return {
      format: 'config_ini_v4',
      source: 'client_file',
      fileName: 'config.ini',
      label: 'config.ini · Auto-Detected from Client',
    };
  }
  if (hasSettingsIni && hasConfigIni) {
    const fmt: ClientConfigFormat = isS6Hint ? 'settings_ini_s6' : 'config_ini_v4';
    const fileName = fmt === 'settings_ini_s6' ? 'Settings.ini' : 'config.ini';
    return {
      format: fmt,
      source: 'client_file',
      fileName,
      label: `${fileName} · Auto-Detected from Client`,
    };
  }

  const fallbackFmt: ClientConfigFormat = isS6Hint ? 'settings_ini_s6' : 'config_ini_v4';
  const fallbackFile = fallbackFmt === 'settings_ini_s6' ? 'Settings.ini' : 'config.ini';
  return {
    format: fallbackFmt,
    source: 'server_hint',
    fileName: fallbackFile,
    label:
      fallbackFmt === 'settings_ini_s6'
        ? 'Settings.ini · Auto-Detect (S6 Client)'
        : 'config.ini · Auto-Detect (v4 Client)',
  };
}

export function createDefaultSettingsIni(): SettingsIniConfig {
  return {
    antiLag: {
      DisableStaticEffect: 0,
      DisableDynamicEffect: 0,
      DisableSkillEffect: 0,
      DisableGlowEffect: 0,
      DisableWings: 0,
      DisableCloak: 0,
      DisableObject: 0,
      DisableBlur: 0,
      DisableShadow: 0,
      DisablePet: 0,
      DisableLeaves: 0,
      ReduceMemory: 1,
    },
    graphics: {
      Anisotropy: 1,
      MaxAnisotropy: 32,
      Linear: 1,
      Fog: 1,
      TronEffects: 1,
      MiniMap: 2,
      DisableNewFPS: 0,
      MinimizeOptimization: 0,
    },
    other: {
      CustomInterface: 6,
      ServerTime: 2,
      DisablePing: 0,
      CloseMessageBox: 0,
      DisableAutoCtrl: 0,
      WideScreenMode: 1,
      Debug: 1,
    },
    font: {
      FontEnable: 1,
      FontName1: 'Tahoma',
      FontName2: 'Tahoma',
      FontName3: 'Tahoma',
      FontName4: 'Tahoma',
      FontName5: 'Tahoma',
      FontNameMini: 'Arial',
      FontNameGL: 'Tahoma',
      FontSize1: 14,
      FontSize2: 14,
      FontSize3: 14,
      FontSize4: 14,
      FontSize5: 14,
      FontSizeMini: 11,
      FontSizeGL: 13,
    },
    options: {
      HealthBarPlayer: 1,
      HealthBarMonster: 1,
      HudNumberFormat: 3,
      MoveFavorite: '7,8,',
    },
    configuracion: {
      SkyBox: 0,
      DayNight: 0,
    },
    autoLogin: {
      User: 'newbie',
      Password: '12345',
      SaveData: 1,
    },
    discord: {
      DiscordShowPresence: 1,
    },
  };
}

function stripIniInlineComment(rawValue: string): string {
  let inQuotes = false;
  for (let i = 0; i < rawValue.length; i++) {
    const ch = rawValue[i];
    if (ch === '"') {
      inQuotes = !inQuotes;
    } else if (!inQuotes && (ch === ';' || ch === '#')) {
      return rawValue.slice(0, i).trim();
    }
  }
  return rawValue.trim();
}

function parseRawIniSections(iniText: string): Record<string, Record<string, string>> {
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
      const key = line.slice(0, eq).trim();
      const val = stripIniInlineComment(line.slice(eq + 1));
      sections[current][key] = val;
    }
  }

  return sections;
}

function unquoteIniString(raw: string | undefined, fallback: string): string {
  if (raw === undefined) return fallback;
  const trimmed = raw.trim();
  if (
    trimmed.length >= 2 &&
    ((trimmed.startsWith('"') && trimmed.endsWith('"')) ||
      (trimmed.startsWith("'") && trimmed.endsWith("'")))
  ) {
    return trimmed.slice(1, -1);
  }
  return trimmed;
}

function getSectionCI(
  sections: Record<string, Record<string, string>>,
  target: string
): Record<string, string> | undefined {
  const exact = sections[target];
  if (exact) return exact;
  const lower = target.toLowerCase();
  const key = Object.keys(sections).find((k) => k.toLowerCase() === lower);
  return key ? sections[key] : undefined;
}

function getKeyCI(sec: Record<string, string> | undefined, key: string): string | undefined {
  if (!sec) return undefined;
  if (sec[key] !== undefined) return sec[key];
  const lower = key.toLowerCase();
  const match = Object.keys(sec).find((k) => k.toLowerCase() === lower);
  return match ? sec[match] : undefined;
}

export function detectClientConfigVersion(
  iniText: string,
  fileNameHint?: string
): ClientConfigDetectionResult {
  const sections = parseRawIniSections(iniText);
  const sectionNames = Object.keys(sections).map((s) => s.toLowerCase());
  const gfxSec = getSectionCI(sections, 'Graphics');
  const otherSec = getSectionCI(sections, 'Other');

  const v4Signals: string[] = [];
  const s6Signals: string[] = [];

  if (sectionNames.includes('ceffect')) v4Signals.push('[CEffect]');
  if (sectionNames.includes('presetlow') || sectionNames.includes('presetultra')) {
    v4Signals.push('[PresetLow..Ultra]');
  }
  if (sectionNames.includes('settingsfont')) v4Signals.push('[SettingsFont]');
  const cfgVerRaw = getKeyCI(gfxSec, 'ConfigVersion');
  const cfgVerNum = cfgVerRaw !== undefined ? parseInt(cfgVerRaw, 10) : undefined;
  if (cfgVerNum !== undefined && !Number.isNaN(cfgVerNum)) {
    v4Signals.push(`ConfigVersion=${cfgVerNum}`);
  }
  if (getKeyCI(gfxSec, 'GraphicsPreset') !== undefined) v4Signals.push('GraphicsPreset');
  if (getKeyCI(gfxSec, 'NewEngine') !== undefined) v4Signals.push('NewEngine');

  if (sectionNames.includes('antilag')) s6Signals.push('[AntiLag]');
  if (sectionNames.includes('other')) s6Signals.push('[Other]');
  if (sectionNames.includes('configuracion')) s6Signals.push('[Configuracion]');
  if (sectionNames.includes('autologin')) s6Signals.push('[AutoLogin]');
  if (sectionNames.includes('discord')) s6Signals.push('[Discord]');
  if (sectionNames.includes('options') && getKeyCI(getSectionCI(sections, 'Options'), 'HudNumberFormat') !== undefined) {
    s6Signals.push('HudNumberFormat');
  }
  if (getKeyCI(gfxSec, 'Anisotropy') !== undefined || getKeyCI(gfxSec, 'TronEffects') !== undefined) {
    s6Signals.push('[Graphics].TronEffects/Anisotropy');
  }

  const customIfaceRaw = getKeyCI(otherSec, 'CustomInterface');
  const customIfaceNum =
    customIfaceRaw !== undefined && !Number.isNaN(parseInt(customIfaceRaw, 10))
      ? parseInt(customIfaceRaw, 10)
      : undefined;
  const customIfaceLabel =
    customIfaceNum !== undefined
      ? CUSTOM_INTERFACE_LABELS[customIfaceNum] ?? `Theme #${customIfaceNum}`
      : undefined;
  if (customIfaceNum !== undefined) {
    s6Signals.push(`CustomInterface=${customIfaceNum} (${customIfaceLabel})`);
  }

  const hintLower = (fileNameHint ?? '').toLowerCase();
  if (s6Signals.length > v4Signals.length || (s6Signals.length > 0 && hintLower.includes('settings'))) {
    return {
      format: 'settings_ini_s6',
      fileName: 'Settings.ini',
      versionLabel: customIfaceLabel
        ? `Settings.ini · S6 Custom (${customIfaceLabel})`
        : 'Settings.ini · S6 Custom / AntiLag',
      detail: `Detected MuEmu / Season 6 custom Settings.ini schema (${s6Signals.slice(0, 4).join(', ')}).`,
      signals: s6Signals,
      customInterface: customIfaceNum,
      customInterfaceLabel: customIfaceLabel,
    };
  }

  if (v4Signals.length > 0 || hintLower.includes('config.ini')) {
    const verSuffix = cfgVerNum !== undefined && !Number.isNaN(cfgVerNum) ? `v${cfgVerNum}` : 'v4';
    return {
      format: 'config_ini_v4',
      fileName: 'config.ini',
      versionLabel: `config.ini · ConfigVersion ${verSuffix} (Modern CEffect)`,
      detail: `Detected modern Webzen/CEffect config.ini schema (${v4Signals.slice(0, 4).join(', ')}).`,
      signals: v4Signals,
      configVersion: cfgVerNum,
    };
  }

  return {
    format: 'unknown',
    fileName: 'unknown',
    versionLabel: 'Unknown Configuration Format',
    detail: 'Unable to match [Graphics] ConfigVersion/CEffect or [AntiLag]/[Other] sections.',
    signals: [],
  };
}

export function parseSettingsIni(iniText: string): SettingsIniConfig {
  const base = createDefaultSettingsIni();
  const sections = parseRawIniSections(iniText);

  const readNums = <T extends object>(sectionName: string, defaults: T): T => {
    const sec = getSectionCI(sections, sectionName);
    if (!sec) return defaults;
    const out: Record<string, number> = { ...(defaults as unknown as Record<string, number>) };
    for (const key of Object.keys(out)) {
      const rawVal = getKeyCI(sec, key);
      if (rawVal !== undefined) {
        const parsed = parseInt(rawVal, 10);
        if (!Number.isNaN(parsed)) out[key] = parsed;
      }
    }
    return out as T;
  };

  const fontSec = getSectionCI(sections, 'Font');
  const font: FontSection = {
    FontEnable: parseInt(getKeyCI(fontSec, 'FontEnable') ?? String(base.font.FontEnable), 10) || 0,
    FontName1: unquoteIniString(getKeyCI(fontSec, 'FontName1'), base.font.FontName1),
    FontName2: unquoteIniString(getKeyCI(fontSec, 'FontName2'), base.font.FontName2),
    FontName3: unquoteIniString(getKeyCI(fontSec, 'FontName3'), base.font.FontName3),
    FontName4: unquoteIniString(getKeyCI(fontSec, 'FontName4'), base.font.FontName4),
    FontName5: unquoteIniString(getKeyCI(fontSec, 'FontName5'), base.font.FontName5),
    FontNameMini: unquoteIniString(getKeyCI(fontSec, 'FontNameMini'), base.font.FontNameMini),
    FontNameGL: unquoteIniString(getKeyCI(fontSec, 'FontNameGL'), base.font.FontNameGL),
    FontSize1: parseInt(getKeyCI(fontSec, 'FontSize1') ?? String(base.font.FontSize1), 10) || base.font.FontSize1,
    FontSize2: parseInt(getKeyCI(fontSec, 'FontSize2') ?? String(base.font.FontSize2), 10) || base.font.FontSize2,
    FontSize3: parseInt(getKeyCI(fontSec, 'FontSize3') ?? String(base.font.FontSize3), 10) || base.font.FontSize3,
    FontSize4: parseInt(getKeyCI(fontSec, 'FontSize4') ?? String(base.font.FontSize4), 10) || base.font.FontSize4,
    FontSize5: parseInt(getKeyCI(fontSec, 'FontSize5') ?? String(base.font.FontSize5), 10) || base.font.FontSize5,
    FontSizeMini:
      parseInt(getKeyCI(fontSec, 'FontSizeMini') ?? String(base.font.FontSizeMini), 10) ||
      base.font.FontSizeMini,
    FontSizeGL:
      parseInt(getKeyCI(fontSec, 'FontSizeGL') ?? String(base.font.FontSizeGL), 10) ||
      base.font.FontSizeGL,
  };

  const optsSec = getSectionCI(sections, 'Options');
  const options: OptionsSection = {
    ...readNums('Options', base.options),
    MoveFavorite: unquoteIniString(getKeyCI(optsSec, 'MoveFavorite'), base.options.MoveFavorite),
  };

  const loginSec = getSectionCI(sections, 'AutoLogin');
  const saveDataRaw = getKeyCI(loginSec, 'SaveData');
  const autoLogin: AutoLoginSection = {
    User: unquoteIniString(getKeyCI(loginSec, 'User'), base.autoLogin.User),
    Password: unquoteIniString(getKeyCI(loginSec, 'Password'), base.autoLogin.Password),
    SaveData:
      saveDataRaw !== undefined && !Number.isNaN(parseInt(saveDataRaw, 10))
        ? parseInt(saveDataRaw, 10)
        : base.autoLogin.SaveData,
  };

  return {
    antiLag: readNums('AntiLag', base.antiLag),
    graphics: readNums('Graphics', base.graphics),
    other: readNums('Other', base.other),
    font,
    options,
    configuracion: readNums('Configuracion', base.configuracion),
    autoLogin,
    discord: readNums('Discord', base.discord),
  };
}

export function serializeSettingsIni(cfg: SettingsIniConfig): string {
  const { antiLag, graphics, other, font, options, configuracion, autoLogin, discord } = cfg;

  return [
    '[AntiLag]',
    `DisableStaticEffect = ${antiLag.DisableStaticEffect}`,
    `DisableDynamicEffect = ${antiLag.DisableDynamicEffect}`,
    `DisableSkillEffect = ${antiLag.DisableSkillEffect}`,
    `DisableGlowEffect = ${antiLag.DisableGlowEffect}`,
    `DisableWings = ${antiLag.DisableWings}`,
    `DisableCloak = ${antiLag.DisableCloak}`,
    `DisableObject = ${antiLag.DisableObject}`,
    `DisableBlur = ${antiLag.DisableBlur}`,
    `DisableShadow = ${antiLag.DisableShadow}`,
    `DisablePet = ${antiLag.DisablePet}`,
    `DisableLeaves = ${antiLag.DisableLeaves}`,
    `ReduceMemory = ${antiLag.ReduceMemory}`,
    '',
    '[Graphics]',
    `Anisotropy = ${graphics.Anisotropy}`,
    `MaxAnisotropy = ${graphics.MaxAnisotropy}`,
    `Linear = ${graphics.Linear}`,
    `Fog = ${graphics.Fog}`,
    `TronEffects = ${graphics.TronEffects}`,
    `MiniMap = ${graphics.MiniMap}`,
    `DisableNewFPS = ${graphics.DisableNewFPS}`,
    `MinimizeOptimization = ${graphics.MinimizeOptimization}`,
    '',
    '[Other]',
    `CustomInterface = ${other.CustomInterface} ; 0: Season 6 Default / 1: Season 1 / 2: Season 2 / 3: Season 3 / 4: Season 8 / 5: Navi Blue / 6: Mu Legend`,
    `ServerTime = ${other.ServerTime}`,
    `DisablePing = ${other.DisablePing}`,
    `CloseMessageBox = ${other.CloseMessageBox}`,
    `DisableAutoCtrl = ${other.DisableAutoCtrl}`,
    `WideScreenMode = ${other.WideScreenMode}`,
    `Debug = ${other.Debug}`,
    '',
    '[Font]',
    `FontEnable = ${font.FontEnable}`,
    `FontName1 = "${font.FontName1}"`,
    `FontName2 = "${font.FontName2}"`,
    `FontName3 = "${font.FontName3}"`,
    `FontName4 = "${font.FontName4}"`,
    `FontName5 = "${font.FontName5}"`,
    `FontNameMini = "${font.FontNameMini}"`,
    `FontNameGL = "${font.FontNameGL}"`,
    `FontSize1 = ${font.FontSize1}`,
    `FontSize2 = ${font.FontSize2}`,
    `FontSize3 = ${font.FontSize3}`,
    `FontSize4 = ${font.FontSize4}`,
    `FontSize5 = ${font.FontSize5}`,
    `FontSizeMini = ${font.FontSizeMini}`,
    `FontSizeGL = ${font.FontSizeGL}`,
    '',
    '[Options]',
    `HealthBarPlayer = ${options.HealthBarPlayer}`,
    `HealthBarMonster = ${options.HealthBarMonster}`,
    `HudNumberFormat = ${options.HudNumberFormat}`,
    `MoveFavorite=${options.MoveFavorite}`,
    '',
    '[Configuracion]',
    `SkyBox = ${configuracion.SkyBox}`,
    `DayNight = ${configuracion.DayNight}`,
    '',
    '[AutoLogin]',
    `User = "${autoLogin.User}"`,
    `Password = "${autoLogin.Password}"`,
    `SaveData = ${autoLogin.SaveData}`,
    '',
    '[Discord]',
    `DiscordShowPresence = ${discord.DiscordShowPresence}`,
    '',
  ].join('\r\n');
}

export function applySettingsAntiLagPreset(
  cfg: SettingsIniConfig,
  presetId: 0 | 1 | 2 | 3
): SettingsIniConfig {
  if (presetId === 0) {
    // Low / Max Anti-Lag
    return {
      ...cfg,
      antiLag: {
        DisableStaticEffect: 1,
        DisableDynamicEffect: 1,
        DisableSkillEffect: 1,
        DisableGlowEffect: 1,
        DisableWings: 0,
        DisableCloak: 0,
        DisableObject: 1,
        DisableBlur: 1,
        DisableShadow: 1,
        DisablePet: 0,
        DisableLeaves: 1,
        ReduceMemory: 1,
      },
      graphics: {
        ...cfg.graphics,
        Anisotropy: 0,
        MaxAnisotropy: 1,
        Linear: 0,
        Fog: 0,
        TronEffects: 0,
        DisableNewFPS: 0,
        MinimizeOptimization: 1,
      },
    };
  }
  if (presetId === 1) {
    // Medium / Balanced
    return {
      ...cfg,
      antiLag: {
        DisableStaticEffect: 0,
        DisableDynamicEffect: 1,
        DisableSkillEffect: 0,
        DisableGlowEffect: 0,
        DisableWings: 0,
        DisableCloak: 0,
        DisableObject: 0,
        DisableBlur: 1,
        DisableShadow: 1,
        DisablePet: 0,
        DisableLeaves: 1,
        ReduceMemory: 1,
      },
      graphics: {
        ...cfg.graphics,
        Anisotropy: 1,
        MaxAnisotropy: 8,
        Linear: 1,
        Fog: 0,
        TronEffects: 1,
        DisableNewFPS: 0,
        MinimizeOptimization: 1,
      },
    };
  }
  // High / Ultra (All visual effects active)
  return {
    ...cfg,
    antiLag: {
      DisableStaticEffect: 0,
      DisableDynamicEffect: 0,
      DisableSkillEffect: 0,
      DisableGlowEffect: 0,
      DisableWings: 0,
      DisableCloak: 0,
      DisableObject: 0,
      DisableBlur: 0,
      DisableShadow: 0,
      DisablePet: 0,
      DisableLeaves: 0,
      ReduceMemory: presetId === 3 ? 0 : 1,
    },
    graphics: {
      ...cfg.graphics,
      Anisotropy: 1,
      MaxAnisotropy: presetId === 3 ? 32 : 16,
      Linear: 1,
      Fog: 1,
      TronEffects: 1,
      DisableNewFPS: 0,
      MinimizeOptimization: 0,
    },
  };
}

export function getSettingsPresetId(cfg: SettingsIniConfig): 0 | 1 | 2 | 3 {
  const disabledCount =
    cfg.antiLag.DisableStaticEffect +
    cfg.antiLag.DisableDynamicEffect +
    cfg.antiLag.DisableSkillEffect +
    cfg.antiLag.DisableGlowEffect +
    cfg.antiLag.DisableBlur +
    cfg.antiLag.DisableShadow;
  if (disabledCount >= 4) return 0;
  if (disabledCount >= 1) return 1;
  if (cfg.antiLag.ReduceMemory === 0 && cfg.graphics.MaxAnisotropy >= 32) return 3;
  return 2;
}
