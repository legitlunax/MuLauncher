import React, { useEffect, useRef, useState } from 'react';
import {
  Check,
  Cpu,
  CircleDot,
  Download,
  FileSearch,
  Monitor,
  RotateCcw,
  ShieldAlert,
  Sliders,
  Volume2,
  VolumeX,
} from 'lucide-react';
import {
  buildWebzenRegScript,
  DEFAULT_CLIENT_OPTIONS,
  RESOLUTION_PRESETS,
} from '../../lib/mainExeEngine';
import {
  applyGraphicsPreset,
  type GraphicsPresetId,
  parseRootConfigIni,
  type RootConfigIni,
  serializeRootConfigIni,
} from '../../lib/rootConfigIni';
import {
  applySettingsAntiLagPreset,
  type ClientConfigDetectionResult,
  type ClientConfigFormat,
  createDefaultSettingsIni,
  CUSTOM_INTERFACE_LABELS,
  detectClientConfigVersion,
  getSettingsPresetId,
  parseSettingsIni,
  serializeSettingsIni,
  type SettingsIniConfig,
} from '../../lib/settingsIni';
import type {
  ClientLanguage,
  ClientOptions,
  MainExeRequirements,
  ResolutionPreset,
  ServerProfile,
} from '../../lib/types';

interface GamingConfigPanelProps {
  server: ServerProfile;
  installDir: string;
  options: ClientOptions;
  rootConfig: RootConfigIni;
  settingsIni: SettingsIniConfig;
  configFormat: ClientConfigFormat;
  isManualFormat?: boolean;
  autoDetectedLabel?: string;
  mainExe: MainExeRequirements;
  onChangeConfigFormat: (fmt: ClientConfigFormat | null) => void;
  onSave: (
    nextOpts: ClientOptions,
    nextRootConfig: RootConfigIni,
    nextSettingsIni?: SettingsIniConfig,
    nextFormat?: ClientConfigFormat
  ) => void;
  onOpenAdvancedModal: () => void;
  onBackHome: () => void;
}

const PRESET_CARDS: Array<{
  id: GraphicsPresetId;
  title: string;
  spec: string;
  s6Title: string;
  s6Spec: string;
  accent: string;
}> = [
  {
    id: 0,
    title: 'Low',
    spec: 'Max FPS · 0x MSAA',
    s6Title: 'Anti-Lag Low',
    s6Spec: 'FX Off · ReduceMem=1',
    accent: 'text-slate-300',
  },
  {
    id: 1,
    title: 'Medium',
    spec: 'Bal · 2x MSAA',
    s6Title: 'Balanced',
    s6Spec: 'Blur/Shadow Off · 8x',
    accent: 'text-[#0AC8B9]',
  },
  {
    id: 2,
    title: 'High',
    spec: 'Sharp · 4x MSAA',
    s6Title: 'High FX',
    s6Spec: 'TronFX · 16x Aniso',
    accent: 'text-[#C8AA6E]',
  },
  {
    id: 3,
    title: 'Ultra',
    spec: 'Extreme · 8x MSAA',
    s6Title: 'Ultra Max',
    s6Spec: 'All FX On · 32x Aniso',
    accent: 'text-amber-300',
  },
];

const FPS_TARGETS = [
  { value: 60, label: '60 FPS' },
  { value: 120, label: '120 FPS' },
  { value: 144, label: '144 FPS' },
  { value: 0, label: 'Max' },
];

const LANGUAGES: Array<{ value: ClientLanguage; label: string }> = [
  { value: 'Eng', label: 'English (Eng)' },
  { value: 'Por', label: 'Portuguese (Por)' },
  { value: 'Spn', label: 'Spanish (Spn)' },
  { value: 'Chs', label: 'Chinese (Chs)' },
  { value: 'Kor', label: 'Korean (Kor)' },
  { value: 'Vtm', label: 'Vietnamese (Vtm)' },
];

export const GamingConfigPanel: React.FC<GamingConfigPanelProps> = ({
  server,
  installDir,
  options,
  rootConfig,
  settingsIni,
  configFormat,
  isManualFormat = false,
  autoDetectedLabel,
  mainExe,
  onChangeConfigFormat,
  onSave,
  onOpenAdvancedModal,
  onBackHome,
}) => {
  const [draft, setDraft] = useState<ClientOptions>(options);
  const [rootDraft, setRootDraft] = useState<RootConfigIni>(rootConfig);
  const [settingsDraft, setSettingsDraft] = useState<SettingsIniConfig>(settingsIni);
  const [formatDraft, setFormatDraft] = useState<ClientConfigFormat>(configFormat);
  const [detectionNote, setDetectionNote] = useState<ClientConfigDetectionResult | null>(null);
  const [savedFeedback, setSavedFeedback] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    setDraft(options);
    setRootDraft(rootConfig);
    setSettingsDraft(settingsIni);
    setFormatDraft(configFormat);
  }, [options, rootConfig, settingsIni, configFormat, server.id]);

  useEffect(() => {
    setDetectionNote(null);
  }, [server.id]);

  const updateGfx = <K extends keyof RootConfigIni['graphics']>(
    key: K,
    value: RootConfigIni['graphics'][K]
  ) => {
    setRootDraft((prev) => ({
      ...prev,
      graphics: { ...prev.graphics, [key]: value },
    }));
  };

  const updateS6AntiLag = (key: keyof SettingsIniConfig['antiLag'], value: number) => {
    setSettingsDraft((prev) => ({
      ...prev,
      antiLag: { ...prev.antiLag, [key]: value },
    }));
  };

  const updateS6Gfx = (key: keyof SettingsIniConfig['graphics'], value: number) => {
    setSettingsDraft((prev) => ({
      ...prev,
      graphics: { ...prev.graphics, [key]: value },
    }));
  };

  const updateS6Other = (key: keyof SettingsIniConfig['other'], value: number) => {
    setSettingsDraft((prev) => ({
      ...prev,
      other: { ...prev.other, [key]: value },
    }));
  };

  const displayMode: 'windowed' | 'borderless' | 'fullscreen' =
    rootDraft.graphics.Borderless === 1
      ? 'borderless'
      : draft.windowMode
        ? 'windowed'
        : 'fullscreen';

  const handleSetDisplayMode = (mode: 'windowed' | 'borderless' | 'fullscreen') => {
    if (mode === 'windowed') {
      setDraft((p) => ({ ...p, windowMode: true }));
      updateGfx('Borderless', 0);
    } else if (mode === 'borderless') {
      setDraft((p) => ({ ...p, windowMode: true }));
      updateGfx('Borderless', 1);
    } else {
      setDraft((p) => ({ ...p, windowMode: false }));
      updateGfx('Borderless', 0);
    }
  };

  const handleSwitchFormat = (nextFmt: ClientConfigFormat | null) => {
    if (nextFmt === null) {
      onChangeConfigFormat(null);
      setDetectionNote(null);
      return;
    }
    setFormatDraft(nextFmt);
    onChangeConfigFormat(nextFmt);
    const sampleIni =
      nextFmt === 'settings_ini_s6'
        ? serializeSettingsIni(settingsDraft)
        : serializeRootConfigIni(rootDraft);
    setDetectionNote(
      detectClientConfigVersion(
        sampleIni,
        nextFmt === 'settings_ini_s6' ? 'Settings.ini' : 'config.ini'
      )
    );
  };

  const handleDetectFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const result = detectClientConfigVersion(text, file.name);
      setDetectionNote(result);
      if (result.format === 'settings_ini_s6') {
        const parsed = parseSettingsIni(text);
        setSettingsDraft(parsed);
        setFormatDraft('settings_ini_s6');
        onChangeConfigFormat('settings_ini_s6');
        setDraft((p) => ({
          ...p,
          rememberAccount: parsed.autoLogin.User || p.rememberAccount,
        }));
      } else if (result.format === 'config_ini_v4') {
        const parsed = parseRootConfigIni(text);
        setRootDraft(parsed);
        setFormatDraft('config_ini_v4');
        onChangeConfigFormat('config_ini_v4');
      }
    } finally {
      e.target.value = '';
    }
  };

  const handleApply = () => {
    onSave(draft, rootDraft, settingsDraft, formatDraft);
    setSavedFeedback(true);
    setTimeout(() => setSavedFeedback(false), 1800);
  };

  const handleReset = () => {
    setDraft(DEFAULT_CLIENT_OPTIONS);
    setRootDraft((prev) => applyGraphicsPreset(prev, 2));
    setSettingsDraft(createDefaultSettingsIni());
  };

  const activePresetId =
    formatDraft === 'settings_ini_s6'
      ? getSettingsPresetId(settingsDraft)
      : rootDraft.graphics.GraphicsPreset;

  const customIfaceName =
    CUSTOM_INTERFACE_LABELS[settingsDraft.other.CustomInterface] ??
    `Theme #${settingsDraft.other.CustomInterface}`;

  const activeTargetFile = formatDraft === 'settings_ini_s6' ? 'Settings.ini' : 'config.ini';
  const activeVersionBadge =
    detectionNote && detectionNote.format !== 'unknown'
      ? detectionNote.versionLabel
      : !isManualFormat && autoDetectedLabel
        ? autoDetectedLabel
        : formatDraft === 'settings_ini_s6'
          ? `Settings.ini · S6 Custom (${customIfaceName})`
          : `config.ini · ConfigVersion v${rootDraft.graphics.ConfigVersion}`;

  return (
    <div
      id="launcher-panel-config"
      data-testid="gaming-config-panel"
      className="flex h-full flex-col justify-between p-3"
    >
      <div className="min-h-0 flex-1 space-y-2 overflow-y-auto pr-0.5">
        {/* Header Bar */}
        <div className="glow-divider-b flex flex-wrap items-center justify-between gap-2 pb-2">
          <div className="min-w-0">
            <h2 className="font-display text-sm font-bold tracking-wide text-[#E3E2E6]">
              Game &amp; Engine Configuration
            </h2>
            <p
              className="truncate text-[10.5px] text-[#C4C6D0]"
              title={`HKCU\\Software\\Webzen\\Mu\\Config + Mu2\\Config · ${installDir}`}
            >
              Syncs <span className="font-mono text-[#A8C7FA]">Webzen\Mu &amp; Mu2\Config</span> &amp;{' '}
              <span className="font-mono text-[#FDD663]">%root%\{activeTargetFile}</span>
            </p>
          </div>
          <div className="flex items-center gap-1.5">
            <input
              ref={fileInputRef}
              type="file"
              accept=".ini,.txt"
              data-testid="cfg-detect-file-input"
              onChange={handleDetectFileUpload}
              className="hidden"
            />
            <button
              type="button"
              data-testid="cfg-detect-file-btn"
              onClick={() => fileInputRef.current?.click()}
              className="gaming-btn-secondary inline-flex shrink-0 items-center gap-1.5 px-3 py-1.5 text-[11px] font-semibold text-[#A8C7FA]"
            >
              <FileSearch className="h-3 w-3" aria-hidden="true" />
              <span>Detect .ini</span>
            </button>
            <button
              type="button"
              data-testid="cfg-download-reg-btn"
              onClick={() => {
                const regText = buildWebzenRegScript(mainExe, draft);
                const blob = new Blob([regText], { type: 'text/plain;charset=utf-8' });
                const url = URL.createObjectURL(blob);
                const a = document.createElement('a');
                a.href = url;
                a.download = 'Mu_Mu2_Config.reg';
                a.click();
                URL.revokeObjectURL(url);
              }}
              className="gaming-btn-secondary inline-flex shrink-0 items-center gap-1.5 px-3 py-1.5 text-[11px] font-semibold text-[#81C995]"
              title="Download Windows Registry script for HKCU\Software\Webzen\Mu\Config and Mu2\Config"
            >
              <Download className="h-3 w-3" aria-hidden="true" />
              <span>.reg</span>
            </button>
            <button
              type="button"
              onClick={onOpenAdvancedModal}
              className="gaming-btn-secondary inline-flex shrink-0 items-center gap-1.5 px-3.5 py-1.5 text-[11px] font-semibold text-[#D3E3FD]"
            >
              <Sliders className="h-3 w-3 text-[#A8C7FA]" aria-hidden="true" />
              <span>Full INI</span>
            </button>
          </div>
        </div>

        {/* Client Config Version Auto-Detection & Alternative Format Switcher */}
        <div className="glow-border-sm flex flex-wrap items-center justify-between gap-2 rounded-xl bg-[#0B0F18]/54 px-3 py-1.5">
          <div className="flex min-w-0 items-center gap-2">
            <span
              className={`shrink-0 font-mono text-[10px] font-bold uppercase tracking-wider ${
                !isManualFormat || (detectionNote && detectionNote.format !== 'unknown')
                  ? 'text-[#81C995]'
                  : 'text-[#FDD663]'
              }`}
            >
              {!isManualFormat ? 'Auto-Detected' : 'Manual'}
            </span>
            <span
              data-testid="cfg-detected-badge"
              className="truncate font-mono text-[10.5px] font-semibold text-[#E3E2E6]"
            >
              {activeVersionBadge}
            </span>
          </div>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              data-testid="cfg-format-auto"
              aria-pressed={!isManualFormat}
              onClick={() => handleSwitchFormat(null)}
              className={`art-chip px-2.5 py-1 font-mono text-[10px] font-semibold ${
                !isManualFormat
                  ? 'art-chip-active text-[#81C995]'
                  : 'text-[#C4C6D0] hover:text-[#E3E2E6]'
              }`}
            >
              Auto
            </button>
            <button
              type="button"
              data-testid="cfg-format-configini"
              aria-pressed={formatDraft === 'config_ini_v4'}
              onClick={() => handleSwitchFormat('config_ini_v4')}
              className={`art-chip px-2.5 py-1 font-mono text-[10px] font-semibold ${
                formatDraft === 'config_ini_v4'
                  ? 'art-chip-active text-[#D3E3FD]'
                  : 'text-[#C4C6D0] hover:text-[#E3E2E6]'
              }`}
            >
              config.ini (v4)
            </button>
            <button
              type="button"
              data-testid="cfg-format-settingsini"
              aria-pressed={formatDraft === 'settings_ini_s6'}
              onClick={() => handleSwitchFormat('settings_ini_s6')}
              className={`art-chip px-2.5 py-1 font-mono text-[10px] font-semibold ${
                formatDraft === 'settings_ini_s6'
                  ? 'art-chip-active text-[#D3E3FD]'
                  : 'text-[#C4C6D0] hover:text-[#E3E2E6]'
              }`}
            >
              Settings.ini (S6)
            </button>
          </div>
        </div>

        {detectionNote && (
          <div
            data-testid="cfg-detection-banner"
            className={`rounded-lg border px-2.5 py-1.5 font-mono text-[10px] ${
              detectionNote.format === 'unknown'
                ? 'border-red-900/60 bg-[#3B171A] text-[#F2B8B5]'
                : 'border-[#335C96] bg-[#162742] text-[#D3E3FD]'
            }`}
          >
            <span className="font-bold">{detectionNote.versionLabel}:</span> {detectionNote.detail}
          </div>
        )}

        {/* Graphics / Anti-Lag Preset Selector Cards */}
        <div>
          <div className="mb-1 flex items-center justify-between text-[11px] font-semibold text-[#FDD663]">
            <span className="inline-flex items-center gap-1.5">
              <Cpu className="h-3.5 w-3.5" aria-hidden="true" />
              {formatDraft === 'settings_ini_s6'
                ? 'Anti-Lag & Render Profile (Settings.ini)'
                : 'Hardware Render Profile (config.ini v4)'}
            </span>
            <span className="font-mono text-[10px] text-[#C4C6D0]">
              {server.shortCode} · {mainExe.executableName}
            </span>
          </div>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            {PRESET_CARDS.map((card) => {
              const active = activePresetId === card.id;
              return (
                <button
                  key={card.id}
                  type="button"
                  aria-pressed={active}
                  onClick={() => {
                    if (formatDraft === 'settings_ini_s6') {
                      setSettingsDraft((prev) => applySettingsAntiLagPreset(prev, card.id));
                    } else {
                      setRootDraft((prev) => applyGraphicsPreset(prev, card.id));
                    }
                  }}
                  className={`art-chip relative px-3 py-1.5 text-left focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#A8C7FA] ${
                    active ? 'art-chip-active' : ''
                  }`}
                >
                  <div className="relative z-10 flex items-center justify-between">
                    <span className="font-display text-xs font-bold text-[#E3E2E6]">
                      {formatDraft === 'settings_ini_s6' ? card.s6Title : card.title}
                    </span>
                    {active && <Check className="h-3.5 w-3.5 text-[#A8C7FA]" aria-hidden="true" />}
                  </div>
                  <div className={`relative z-10 mt-0.5 truncate font-mono text-[9.5px] ${card.accent}`}>
                    {formatDraft === 'settings_ini_s6' ? card.s6Spec : card.spec}
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {formatDraft === 'config_ini_v4' ? (
          /* ====================== STANDARD CONFIG.INI (v4 CEffect) ====================== */
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            <div className="glow-border-sm relative space-y-2 overflow-hidden rounded-xl bg-[#0E1320]/52 p-3">
              <div className="relative z-10 flex items-center gap-1.5 text-[11px] font-semibold text-[#E3E2E6]">
                <Monitor className="h-3.5 w-3.5 text-[#A8C7FA]" aria-hidden="true" />
                <span>Display &amp; Resolution</span>
              </div>

              <div className="grid grid-cols-3 gap-1.5">
                {(
                  [
                    ['windowed', 'Windowed'],
                    ['borderless', 'Borderless'],
                    ['fullscreen', 'Fullscreen'],
                  ] as const
                ).map(([mode, label]) => {
                  const active = displayMode === mode;
                  return (
                    <button
                      key={mode}
                      type="button"
                      aria-pressed={active}
                      onClick={() => handleSetDisplayMode(mode)}
                      className={`art-chip py-1.5 text-[10px] font-semibold ${
                        active ? 'art-chip-active text-[#D3E3FD]' : 'text-[#C4C6D0] hover:text-[#E3E2E6]'
                      }`}
                    >
                      {label}
                    </button>
                  );
                })}
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label htmlFor="gaming-cfg-res" className="mb-1 block text-[10px] text-[#C4C6D0]">
                    Resolution
                  </label>
                  <select
                    id="gaming-cfg-res"
                    value={draft.resolution}
                    onChange={(e) =>
                      setDraft((p) => ({ ...p, resolution: e.target.value as ResolutionPreset }))
                    }
                    className="glow-border-input w-full rounded-lg px-2 py-1.5 font-mono text-[11px] text-[#E3E2E6]"
                  >
                    {Object.entries(RESOLUTION_PRESETS).map(([k, info]) => (
                      <option key={k} value={k}>
                        {info.label}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label htmlFor="gaming-cfg-lang" className="mb-1 block text-[10px] text-[#C4C6D0]">
                    Language
                  </label>
                  <select
                    id="gaming-cfg-lang"
                    value={draft.language}
                    onChange={(e) =>
                      setDraft((p) => ({ ...p, language: e.target.value as ClientLanguage }))
                    }
                    className="glow-border-input w-full rounded-lg px-2 py-1.5 font-mono text-[11px] text-[#E3E2E6]"
                  >
                    {LANGUAGES.map((l) => (
                      <option key={l.value} value={l.value}>
                        {l.label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            </div>

            {/* FPS Cap + Visual Effects */}
            <div className="glow-border-sm relative space-y-2 overflow-hidden rounded-xl bg-[#0E1320]/52 p-3">
              <div className="relative z-10 flex items-center justify-between text-[11px] font-semibold text-[#E3E2E6]">
                <span className="inline-flex items-center gap-1.5">
                  <CircleDot className="h-3.5 w-3.5 text-[#FDD663]" aria-hidden="true" />
                  Frame Cap &amp; Shaders
                </span>
                <span className="font-mono text-[10px] text-[#A8C7FA]">
                  {rootDraft.graphics.FpsTarget === 0
                    ? 'UNLIMITED'
                    : `${rootDraft.graphics.FpsTarget} FPS`}
                </span>
              </div>

              <div className="grid grid-cols-4 gap-1.5">
                {FPS_TARGETS.map((item) => {
                  const active = rootDraft.graphics.FpsTarget === item.value;
                  return (
                    <button
                      key={item.value}
                      type="button"
                      aria-pressed={active}
                      onClick={() => updateGfx('FpsTarget', item.value)}
                      className={`art-chip px-1 py-1.5 font-mono text-[10px] font-semibold ${
                        active ? 'art-chip-active text-[#D3E3FD]' : 'text-[#C4C6D0] hover:text-[#E3E2E6]'
                      }`}
                    >
                      {item.label}
                    </button>
                  );
                })}
              </div>

              <div className="grid grid-cols-2 gap-1.5">
                {(
                  [
                    ['GlowEnabled', 'Item Glow'],
                    ['ChromeEnabled', 'Chrome Shader'],
                    ['FXAAEnabled', 'FXAA Smooth'],
                    ['FogEnabled', 'Atmosphere Fog'],
                  ] as const
                ).map(([key, label]) => {
                  const on = rootDraft.graphics[key] === 1;
                  return (
                    <button
                      key={key}
                      type="button"
                      aria-pressed={on}
                      onClick={() => updateGfx(key, on ? 0 : 1)}
                      className={`art-chip flex items-center justify-between px-2.5 py-1.5 text-[10px] font-medium ${
                        on ? 'art-chip-active text-[#D3E3FD]' : 'text-[#C4C6D0]'
                      }`}
                    >
                      <span className="truncate">{label}</span>
                      <span className={`font-mono font-bold ${on ? 'text-[#A8C7FA]' : 'text-[#8E9099]'}`}>
                        {on ? 'ON' : 'OFF'}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        ) : (
          /* ====================== ALTERNATIVE SETTINGS.INI (MuEmu S6) ====================== */
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2" data-testid="s6-settings-ini-grid">
            {/* Card 1: CustomInterface, Graphics & Configuracion */}
            <div className="glow-border-sm relative space-y-2 overflow-hidden rounded-xl bg-[#0E1320]/52 p-2.5">
              <div className="flex items-center justify-between text-[11px] font-semibold text-[#E3E2E6]">
                <span className="inline-flex items-center gap-1.5">
                  <Monitor className="h-3.5 w-3.5 text-[#A8C7FA]" aria-hidden="true" />
                  [Other] UI &amp; [Graphics]
                </span>
                <span className="font-mono text-[10px] text-[#FDD663]">
                  MaxAniso={settingsDraft.graphics.MaxAnisotropy}x
                </span>
              </div>

              <div className="grid grid-cols-2 gap-1.5">
                <div>
                  <label htmlFor="s6-custom-iface" className="mb-0.5 block text-[10px] text-[#C4C6D0]">
                    CustomInterface
                  </label>
                  <select
                    id="s6-custom-iface"
                    data-testid="s6-custom-interface-select"
                    value={settingsDraft.other.CustomInterface}
                    onChange={(e) => updateS6Other('CustomInterface', Number(e.target.value))}
                    className="glow-border-input w-full rounded-lg px-2 py-1 font-mono text-[10.5px] text-[#E3E2E6]"
                  >
                    {Object.entries(CUSTOM_INTERFACE_LABELS).map(([k, label]) => (
                      <option key={k} value={k}>
                        {k}: {label}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label htmlFor="s6-cfg-res" className="mb-0.5 block text-[10px] text-[#C4C6D0]">
                    Resolution
                  </label>
                  <select
                    id="s6-cfg-res"
                    value={draft.resolution}
                    onChange={(e) =>
                      setDraft((p) => ({ ...p, resolution: e.target.value as ResolutionPreset }))
                    }
                    className="glow-border-input w-full rounded-lg px-2 py-1 font-mono text-[10.5px] text-[#E3E2E6]"
                  >
                    {Object.entries(RESOLUTION_PRESETS).map(([k, info]) => (
                      <option key={k} value={k}>
                        {info.label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-3 gap-1">
                {(
                  [
                    ['Anisotropy', 'Aniso', 'graphics'],
                    ['Fog', 'Fog', 'graphics'],
                    ['TronEffects', 'TronFX', 'graphics'],
                    ['WideScreenMode', 'Wide16:9', 'other'],
                    ['SkyBox', 'SkyBox', 'configuracion'],
                    ['DayNight', 'DayNight', 'configuracion'],
                  ] as const
                ).map(([key, label, sec]) => {
                  const val =
                    sec === 'graphics'
                      ? settingsDraft.graphics[key as keyof SettingsIniConfig['graphics']]
                      : sec === 'other'
                        ? settingsDraft.other[key as keyof SettingsIniConfig['other']]
                        : settingsDraft.configuracion[key as keyof SettingsIniConfig['configuracion']];
                  const on = val === 1;
                  return (
                    <button
                      key={key}
                      type="button"
                      aria-pressed={on}
                      onClick={() => {
                        if (sec === 'graphics') {
                          updateS6Gfx(key as keyof SettingsIniConfig['graphics'], on ? 0 : 1);
                        } else if (sec === 'other') {
                          updateS6Other(key as keyof SettingsIniConfig['other'], on ? 0 : 1);
                        } else {
                          setSettingsDraft((prev) => ({
                            ...prev,
                            configuracion: {
                              ...prev.configuracion,
                              [key]: on ? 0 : 1,
                            },
                          }));
                        }
                      }}
                      className={`art-chip flex items-center justify-between px-2 py-1 text-[9.5px] font-medium ${
                        on ? 'art-chip-active text-[#D3E3FD]' : 'text-[#C4C6D0]'
                      }`}
                    >
                      <span className="truncate">{label}</span>
                      <span className={`font-mono font-bold ${on ? 'text-[#A8C7FA]' : 'text-[#8E9099]'}`}>
                        {on ? '1' : '0'}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Card 2: [AntiLag] & [Options]/[Discord] */}
            <div className="glow-border-sm relative space-y-2 overflow-hidden rounded-xl bg-[#0E1320]/52 p-2.5">
              <div className="flex items-center justify-between text-[11px] font-semibold text-[#E3E2E6]">
                <span className="inline-flex items-center gap-1.5">
                  <ShieldAlert className="h-3.5 w-3.5 text-[#FDD663]" aria-hidden="true" />
                  [AntiLag] &amp; [Options] Flags
                </span>
                <span className="font-mono text-[10px] text-[#81C995]">
                  ReduceMem={settingsDraft.antiLag.ReduceMemory}
                </span>
              </div>

              <div className="grid grid-cols-2 gap-1">
                {(
                  [
                    ['DisableGlowEffect', 'No Glow'],
                    ['DisableDynamicEffect', 'No DynFX'],
                    ['DisableSkillEffect', 'No SkillFX'],
                    ['DisableWings', 'No Wings'],
                    ['DisableShadow', 'No Shadow'],
                    ['DisableBlur', 'No Blur'],
                    ['DisableStaticEffect', 'No StaticFX'],
                    ['ReduceMemory', 'ReduceMem'],
                  ] as const
                ).map(([key, label]) => {
                  const active = settingsDraft.antiLag[key] === 1;
                  return (
                    <button
                      key={key}
                      type="button"
                      aria-pressed={active}
                      onClick={() => updateS6AntiLag(key, active ? 0 : 1)}
                      className={`art-chip flex items-center justify-between px-2 py-1 text-[9.5px] font-medium ${
                        active ? 'art-chip-active text-[#D3E3FD]' : 'text-[#C4C6D0]'
                      }`}
                    >
                      <span className="truncate">{label}</span>
                      <span
                        className={`font-mono font-bold ${
                          active ? 'text-[#FDD663]' : 'text-[#8E9099]'
                        }`}
                      >
                        {active ? '1' : '0'}
                      </span>
                    </button>
                  );
                })}
              </div>

              <div className="grid grid-cols-3 gap-1">
                <button
                  type="button"
                  aria-pressed={settingsDraft.options.HealthBarPlayer === 1}
                  onClick={() =>
                    setSettingsDraft((p) => ({
                      ...p,
                      options: {
                        ...p.options,
                        HealthBarPlayer: p.options.HealthBarPlayer === 1 ? 0 : 1,
                      },
                    }))
                  }
                  className={`art-chip px-1.5 py-1 text-[9.5px] font-medium ${
                    settingsDraft.options.HealthBarPlayer === 1
                      ? 'art-chip-active text-[#D3E3FD]'
                      : 'text-[#C4C6D0]'
                  }`}
                >
                  HP Player: {settingsDraft.options.HealthBarPlayer}
                </button>
                <button
                  type="button"
                  aria-pressed={settingsDraft.options.HealthBarMonster === 1}
                  onClick={() =>
                    setSettingsDraft((p) => ({
                      ...p,
                      options: {
                        ...p.options,
                        HealthBarMonster: p.options.HealthBarMonster === 1 ? 0 : 1,
                      },
                    }))
                  }
                  className={`art-chip px-1.5 py-1 text-[9.5px] font-medium ${
                    settingsDraft.options.HealthBarMonster === 1
                      ? 'art-chip-active text-[#D3E3FD]'
                      : 'text-[#C4C6D0]'
                  }`}
                >
                  HP Mob: {settingsDraft.options.HealthBarMonster}
                </button>
                <button
                  type="button"
                  aria-pressed={settingsDraft.discord.DiscordShowPresence === 1}
                  onClick={() =>
                    setSettingsDraft((p) => ({
                      ...p,
                      discord: {
                        DiscordShowPresence: p.discord.DiscordShowPresence === 1 ? 0 : 1,
                      },
                    }))
                  }
                  className={`art-chip px-1.5 py-1 text-[9.5px] font-medium ${
                    settingsDraft.discord.DiscordShowPresence === 1
                      ? 'art-chip-active text-[#D3E3FD]'
                      : 'text-[#C4C6D0]'
                  }`}
                >
                  Discord: {settingsDraft.discord.DiscordShowPresence}
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Audio, Account & Client Root Row */}
        <div className="glow-border-sm relative overflow-hidden rounded-xl bg-[#0E1320]/52 px-3.5 py-2">
          <div className="relative z-10 grid grid-cols-1 gap-2.5 sm:grid-cols-12 sm:items-center">
            <div className="flex items-center gap-1.5 sm:col-span-6">
              <button
                type="button"
                aria-pressed={draft.soundEnabled}
                onClick={() => setDraft((p) => ({ ...p, soundEnabled: !p.soundEnabled }))}
                className={`art-chip relative inline-flex items-center gap-1 px-2.5 py-1 text-[10px] font-semibold ${
                  draft.soundEnabled ? 'art-chip-active text-[#D3E3FD]' : 'text-[#C4C6D0]'
                }`}
              >
                {draft.soundEnabled ? (
                  <Volume2 className="h-3 w-3 text-[#A8C7FA]" aria-hidden="true" />
                ) : (
                  <VolumeX className="h-3 w-3 text-[#8E9099]" aria-hidden="true" />
                )}
                <span>SFX</span>
              </button>
              <button
                type="button"
                aria-pressed={draft.musicEnabled}
                onClick={() => setDraft((p) => ({ ...p, musicEnabled: !p.musicEnabled }))}
                className={`art-chip relative inline-flex items-center gap-1 px-2.5 py-1 text-[10px] font-semibold ${
                  draft.musicEnabled ? 'art-chip-active text-[#D3E3FD]' : 'text-[#C4C6D0]'
                }`}
              >
                <span>Music</span>
              </button>
              <div className="flex flex-1 items-center gap-1.5">
                <input
                  type="range"
                  min={0}
                  max={10}
                  value={draft.volumeLevel}
                  onChange={(e) => setDraft((p) => ({ ...p, volumeLevel: Number(e.target.value) }))}
                  aria-label="Master Volume"
                  className="w-full accent-[#A8C7FA]"
                />
                <span className="w-5 text-right font-mono text-[10px] text-[#FDD663]">
                  {draft.volumeLevel}
                </span>
              </div>
            </div>

            <div className="flex items-center gap-2 sm:col-span-6">
              <label htmlFor="gaming-cfg-account" className="shrink-0 text-[10px] text-[#C4C6D0]">
                {formatDraft === 'settings_ini_s6' ? 'AutoLogin' : 'Commander ID'}
              </label>
              <input
                id="gaming-cfg-account"
                type="text"
                maxLength={14}
                value={
                  formatDraft === 'settings_ini_s6'
                    ? settingsDraft.autoLogin.User
                    : draft.rememberAccount
                }
                onChange={(e) => {
                  const v = e.target.value;
                  if (formatDraft === 'settings_ini_s6') {
                    setSettingsDraft((p) => ({
                      ...p,
                      autoLogin: { ...p.autoLogin, User: v },
                    }));
                  } else {
                    setDraft((p) => ({ ...p, rememberAccount: v }));
                  }
                }}
                placeholder="DARK_KNIGHT_99"
                className="glow-border-input min-w-0 flex-1 rounded-lg px-2.5 py-1 font-mono text-[11px] text-[#E3E2E6]"
              />
            </div>
          </div>
        </div>
      </div>

      {/* Bottom Gaming Action Strip */}
      <div className="glow-divider-t mt-2 flex items-center justify-between gap-2 pt-2">
        <button
          type="button"
          onClick={handleReset}
          className="gaming-btn-secondary inline-flex items-center gap-1.5 px-4 py-1.5 text-[11px] font-semibold text-[#C4C6D0] hover:text-[#E3E2E6]"
        >
          <RotateCcw className="h-3 w-3" aria-hidden="true" />
          <span>Reset Defaults</span>
        </button>

        <div className="flex items-center gap-2">
          {savedFeedback && (
            <span role="status" className="font-mono text-[11px] font-semibold text-[#81C995]">
              Saved!
            </span>
          )}
          <button
            type="button"
            onClick={onBackHome}
            className="gaming-btn-secondary px-4 py-1.5 text-[11px] font-semibold text-[#E3E2E6]"
          >
            <span>Back to Home</span>
          </button>
          <button
            type="button"
            onClick={handleApply}
            data-testid="gaming-config-save"
            className="gaming-btn-gold inline-flex items-center gap-1.5 px-5 py-1.5 font-display text-[11px] font-bold tracking-wider uppercase text-[#062E6F]"
          >
            <Check className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Save &amp; Apply</span>
          </button>
        </div>
      </div>
    </div>
  );
};
