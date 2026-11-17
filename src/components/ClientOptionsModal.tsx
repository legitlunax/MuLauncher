import React, { useEffect, useMemo, useRef, useState } from 'react';
import { CircleDot, Download, Eye, FileSearch, Monitor, ShieldAlert, Sliders, Volume2, X } from 'lucide-react';
import {
  buildRegistryEntries,
  buildWebzenRegScript,
  RESOLUTION_PRESETS,
} from '../lib/mainExeEngine';
import {
  applyGraphicsPreset,
  GRAPHICS_PRESET_LABELS,
  type GraphicsPresetId,
  parseRootConfigIni,
  type RootConfigIni,
  type RootConfigLanguageCode,
  serializeRootConfigIni,
} from '../lib/rootConfigIni';
import {
  applySettingsAntiLagPreset,
  type ClientConfigDetectionResult,
  type ClientConfigFormat,
  CUSTOM_INTERFACE_LABELS,
  detectClientConfigVersion,
  parseSettingsIni,
  serializeSettingsIni,
  type SettingsIniConfig,
} from '../lib/settingsIni';
import type { ClientLanguage, ClientOptions, MainExeRequirements, ResolutionPreset } from '../lib/types';

interface ClientOptionsModalProps {
  open: boolean;
  options: ClientOptions;
  rootConfig: RootConfigIni;
  settingsIni: SettingsIniConfig;
  configFormat: ClientConfigFormat;
  mainExe: MainExeRequirements;
  onClose: () => void;
  onSave: (
    nextOpts: ClientOptions,
    nextRootConfig: RootConfigIni,
    nextSettingsIni?: SettingsIniConfig,
    nextFormat?: ClientConfigFormat
  ) => void;
}

const LANGUAGES: Array<{ value: ClientLanguage; label: string }> = [
  { value: 'Eng', label: 'English (Eng)' },
  { value: 'Por', label: 'Portuguese (Por)' },
  { value: 'Spn', label: 'Spanish (Spn)' },
  { value: 'Chs', label: 'Chinese (Chs)' },
  { value: 'Kor', label: 'Korean (Kor)' },
  { value: 'Vtm', label: 'Vietnamese (Vtm)' },
];

const CONFIG_LANGUAGES: Array<{ value: RootConfigLanguageCode; label: string }> = [
  { value: 'Eng', label: 'English (Eng)' },
  { value: 'Por', label: 'Portuguese (Por)' },
  { value: 'Spn', label: 'Spanish (Spn)' },
  { value: 'Chs', label: 'Chinese (Chs)' },
  { value: 'Kor', label: 'Korean (Kor)' },
  { value: 'Vie', label: 'Vietnamese (Vie)' },
  { value: 'Tai', label: 'Thai (Tai)' },
  { value: 'Heb', label: 'Hebrew (Heb)' },
  { value: '', label: 'Blank (Use Launcher LangSelection)' },
];

export const ClientOptionsModal: React.FC<ClientOptionsModalProps> = ({
  open,
  options,
  rootConfig,
  settingsIni,
  configFormat,
  mainExe,
  onClose,
  onSave,
}) => {
  const [activeTab, setActiveTab] = useState<'registry' | 'configini' | 'settingsini'>('registry');
  const [draft, setDraft] = useState<ClientOptions>(options);
  const [rootDraft, setRootDraft] = useState<RootConfigIni>(rootConfig);
  const [settingsDraft, setSettingsDraft] = useState<SettingsIniConfig>(settingsIni);
  const [formatDraft, setFormatDraft] = useState<ClientConfigFormat>(configFormat);
  const [showRawIni, setShowRawIni] = useState(false);
  const [showRawSettingsIni, setShowRawSettingsIni] = useState(false);
  const [probeText, setProbeText] = useState('');
  const [probeResult, setProbeResult] = useState<ClientConfigDetectionResult | null>(null);
  const modalFileRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (open) {
      setDraft(options);
      setRootDraft(rootConfig);
      setSettingsDraft(settingsIni);
      setFormatDraft(configFormat);
      setShowRawIni(false);
      setShowRawSettingsIni(false);
      setProbeResult(null);
      if (configFormat === 'settings_ini_s6') {
        setActiveTab('settingsini');
      }
    }
  }, [open, options, rootConfig, settingsIni, configFormat]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  const rawIniPreview = useMemo(() => serializeRootConfigIni(rootDraft), [rootDraft]);
  const rawSettingsIniPreview = useMemo(() => serializeSettingsIni(settingsDraft), [settingsDraft]);

  if (!open) return null;

  const registryPreview = buildRegistryEntries(mainExe, draft);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onSave(draft, rootDraft, settingsDraft, formatDraft);
    onClose();
  };

  const updateGraphics = <K extends keyof RootConfigIni['graphics']>(
    key: K,
    value: RootConfigIni['graphics'][K]
  ) => {
    setRootDraft((prev) => ({
      ...prev,
      graphics: {
        ...prev.graphics,
        [key]: value,
      },
    }));
  };

  const updateCeffect = <K extends keyof RootConfigIni['ceffect']>(key: K, value: number) => {
    setRootDraft((prev) => ({
      ...prev,
      ceffect: {
        ...prev.ceffect,
        [key]: value,
      },
    }));
  };

  const updateFont = <K extends keyof RootConfigIni['settingsFont']>(key: K, checked: boolean) => {
    setRootDraft((prev) => ({
      ...prev,
      settingsFont: {
        ...prev.settingsFont,
        [key]: checked ? 1 : 0,
      },
    }));
  };

  const handleAnalyzeIniText = (rawText: string, fileNameHint?: string) => {
    if (!rawText.trim()) return;
    const detected = detectClientConfigVersion(rawText, fileNameHint);
    setProbeResult(detected);
    if (detected.format === 'settings_ini_s6') {
      const parsed = parseSettingsIni(rawText);
      setSettingsDraft(parsed);
      setFormatDraft('settings_ini_s6');
      setActiveTab('settingsini');
    } else if (detected.format === 'config_ini_v4') {
      const parsed = parseRootConfigIni(rawText);
      setRootDraft(parsed);
      setFormatDraft('config_ini_v4');
      setActiveTab('configini');
    }
  };

  const handleModalFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      setProbeText(text);
      handleAnalyzeIniText(text, file.name);
    } finally {
      e.target.value = '';
    }
  };

  const handleDownloadConfigIni = () => {
    const blob = new Blob([rawIniPreview], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'config.ini';
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleDownloadSettingsIni = () => {
    const blob = new Blob([rawSettingsIniPreview], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'Settings.ini';
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="client-options-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm"
    >
      <div className="glow-border-sm relative flex max-h-[90vh] w-full max-w-3xl flex-col overflow-hidden rounded-2xl bg-[#1D2026]">
        <div className="glow-divider-b relative z-10 flex items-center justify-between bg-[#181B20] px-7 py-4">
          <div>
            <h2
              id="client-options-title"
              className="font-display text-lg font-semibold text-[#E3E2E6]"
            >
              Client Options &amp; Local INI
            </h2>
            <p className="mt-0.5 text-xs text-[#C4C6D0]">
              Configures <span className="font-mono text-[#E3E2E6]">HKCU\Software\Webzen\Mu\Config + Mu2\Config</span> and{' '}
              <span className="font-mono text-[#A8C7FA]">%root%\{formatDraft === 'settings_ini_s6' ? 'Settings.ini' : 'config.ini'}</span> prior to launching {mainExe.executableName}.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Client Options"
            className="gaming-btn-secondary rounded-xl p-2 text-[#C4C6D0] hover:text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#A8C7FA]"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <div
          role="tablist"
          aria-label="Client Options Sections"
          className="glow-divider-b flex flex-wrap items-center gap-2 bg-[#181B20] px-6 py-2.5"
        >
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'registry'}
            onClick={() => setActiveTab('registry')}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-xs font-semibold transition-all duration-150 whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#A8C7FA] ${
              activeTab === 'registry'
                ? 'art-chip art-chip-active text-[#D3E3FD]'
                : 'text-[#C4C6D0] hover:bg-[#272B33] hover:text-white'
            }`}
          >
            <Monitor className="h-3.5 w-3.5" aria-hidden="true" />
            Display &amp; Registry
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'configini'}
            onClick={() => {
              setActiveTab('configini');
              setFormatDraft('config_ini_v4');
            }}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-xs font-semibold transition-all duration-150 whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#A8C7FA] ${
              activeTab === 'configini'
                ? 'art-chip art-chip-active text-[#D3E3FD]'
                : 'text-[#C4C6D0] hover:bg-[#272B33] hover:text-white'
            }`}
          >
            <Sliders className="h-3.5 w-3.5" aria-hidden="true" />
            config.ini (v4)
          </button>
          <button
            type="button"
            role="tab"
            data-testid="tab-settings-ini"
            aria-selected={activeTab === 'settingsini'}
            onClick={() => {
              setActiveTab('settingsini');
              setFormatDraft('settings_ini_s6');
            }}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-xs font-semibold transition-all duration-150 whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#A8C7FA] ${
              activeTab === 'settingsini'
                ? 'art-chip art-chip-active text-[#D3E3FD]'
                : 'text-[#C4C6D0] hover:bg-[#272B33] hover:text-white'
            }`}
          >
            <ShieldAlert className="h-3.5 w-3.5" aria-hidden="true" />
            Settings.ini (Alternative S6)
          </button>
        </div>

        <form onSubmit={handleSubmit} className="flex min-h-0 flex-1 flex-col">
          <div className="flex-1 overflow-y-auto p-6 space-y-6">
            {activeTab === 'registry' ? (
              <>
                <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
                  <div>
                    <label
                      htmlFor="opt-resolution"
                      className="mb-1.5 flex items-center gap-1.5 text-xs font-medium text-[#E3E2E6]"
                    >
                      <Monitor className="h-3.5 w-3.5 text-[#A8C7FA]" aria-hidden="true" />
                      Screen Resolution
                    </label>
                    <select
                      id="opt-resolution"
                      value={draft.resolution}
                      onChange={(e) =>
                        setDraft((prev) => ({
                          ...prev,
                          resolution: e.target.value as ResolutionPreset,
                        }))
                      }
                      className="glow-border-input w-full rounded-xl px-3 py-2 text-sm text-[#E3E2E6]"
                    >
                      {Object.entries(RESOLUTION_PRESETS).map(([key, info]) => (
                        <option key={key} value={key}>
                          {info.label}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label
                      htmlFor="opt-language"
                      className="mb-1.5 block text-xs font-medium text-[#E3E2E6]"
                    >
                      Client Language (LangSelection)
                    </label>
                    <select
                      id="opt-language"
                      value={draft.language}
                      onChange={(e) =>
                        setDraft((prev) => ({
                          ...prev,
                          language: e.target.value as ClientLanguage,
                        }))
                      }
                      className="glow-border-input w-full rounded-xl px-3 py-2 text-sm text-[#E3E2E6]"
                    >
                      {LANGUAGES.map((l) => (
                        <option key={l.value} value={l.value}>
                          {l.label}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <span className="mb-1.5 block text-xs font-medium text-[#E3E2E6]">
                      Color Depth
                    </span>
                    <div className="grid grid-cols-2 gap-2">
                      {([16, 32] as const).map((depth) => (
                        <button
                          key={depth}
                          type="button"
                          onClick={() => setDraft((prev) => ({ ...prev, colorDepth: depth }))}
                          className={`art-chip px-3 py-2 text-xs font-semibold ${
                            draft.colorDepth === depth
                              ? 'art-chip-active text-[#D3E3FD]'
                              : 'text-[#C4C6D0] hover:text-white'
                          }`}
                        >
                          {depth}-bit Color
                        </button>
                      ))}
                    </div>
                  </div>

                  <div>
                    <label
                      htmlFor="opt-account"
                      className="mb-1.5 block text-xs font-medium text-[#E3E2E6]"
                    >
                      Remember Account ID (Registry ID)
                    </label>
                    <input
                      id="opt-account"
                      type="text"
                      maxLength={10}
                      placeholder="Optional login ID"
                      value={draft.rememberAccount}
                      onChange={(e) =>
                        setDraft((prev) => ({ ...prev, rememberAccount: e.target.value }))
                      }
                      className="glow-border-input w-full rounded-xl px-3 py-2 text-sm text-[#E3E2E6] placeholder:text-[#8E9099]"
                    />
                  </div>
                </div>

                <div className="glow-divider-t grid grid-cols-1 gap-4 pt-4 sm:grid-cols-3">
                  <label className="flex items-center gap-2.5 text-sm text-[#E3E2E6] cursor-pointer">
                    <input
                      type="checkbox"
                      checked={draft.windowMode}
                      onChange={(e) =>
                        setDraft((prev) => ({ ...prev, windowMode: e.target.checked }))
                      }
                      className="h-4 w-4 rounded border-[#44474F] bg-[#181B20] accent-[#A8C7FA]"
                    />
                    Windowed Mode
                  </label>

                  <label className="flex items-center gap-2.5 text-sm text-[#E3E2E6] cursor-pointer">
                    <input
                      type="checkbox"
                      checked={draft.soundEnabled}
                      onChange={(e) =>
                        setDraft((prev) => ({ ...prev, soundEnabled: e.target.checked }))
                      }
                      className="h-4 w-4 rounded border-[#44474F] bg-[#181B20] accent-[#A8C7FA]"
                    />
                    Sound Effects
                  </label>

                  <label className="flex items-center gap-2.5 text-sm text-[#E3E2E6] cursor-pointer">
                    <input
                      type="checkbox"
                      checked={draft.musicEnabled}
                      onChange={(e) =>
                        setDraft((prev) => ({ ...prev, musicEnabled: e.target.checked }))
                      }
                      className="h-4 w-4 rounded border-[#44474F] bg-[#181B20] accent-[#A8C7FA]"
                    />
                    Background Music
                  </label>
                </div>

                <div>
                  <div className="mb-1.5 flex items-center justify-between text-xs text-[#E3E2E6]">
                    <span className="flex items-center gap-1.5">
                      <Volume2 className="h-3.5 w-3.5 text-[#A8C7FA]" aria-hidden="true" />
                      Master Volume Level
                    </span>
                    <span className="font-mono tabular-nums text-[#A8C7FA]">
                      {draft.volumeLevel} / 10
                    </span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={10}
                    value={draft.volumeLevel}
                    onChange={(e) =>
                      setDraft((prev) => ({ ...prev, volumeLevel: Number(e.target.value) }))
                    }
                    aria-label="Master Volume Level"
                    className="w-full accent-[#A8C7FA]"
                  />
                </div>

                <div className="glow-border-subtle rounded-xl bg-[#181B20] p-3">
                  <div className="mb-2 flex items-center justify-between gap-2">
                    <span className="text-xs font-medium text-[#C4C6D0]">
                      Registry Payload Preview (Webzen\Mu\Config + Webzen\Mu2\Config)
                    </span>
                    <button
                      type="button"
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
                      className="inline-flex items-center gap-1 text-xs font-semibold text-[#81C995] hover:underline"
                    >
                      <Download className="h-3.5 w-3.5" aria-hidden="true" />
                      Download Mu+Mu2 .reg
                    </button>
                  </div>
                  <div className="grid grid-cols-2 gap-x-4 gap-y-1 font-mono text-[11px] sm:grid-cols-3">
                    {registryPreview.slice(0, 9).map((reg) => (
                      <div key={`${reg.keyPath}-${reg.valueName}`} className="truncate text-[#E3E2E6]">
                        <span className="text-[#C4C6D0]">{reg.valueName}=</span>
                        <span className="text-[#A8C7FA]">{String(reg.value)}</span>
                      </div>
                    ))}
                  </div>
                </div>
              </>
            ) : activeTab === 'configini' ? (
              <div className="space-y-6">
                {/* Graphics Preset Bar */}
                <div>
                  <div className="mb-2 flex items-center justify-between">
                    <span className="text-xs font-semibold text-[#E3E2E6]">
                      Hardware Graphics Preset ([Graphics] GraphicsPreset)
                    </span>
                    <div className="flex items-center gap-3">
                      <button
                        type="button"
                        onClick={() => setShowRawIni((v) => !v)}
                        className="inline-flex items-center gap-1 text-xs text-[#C4C6D0] hover:text-[#A8C7FA]"
                      >
                        <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                        {showRawIni ? 'Hide Raw INI' : 'View Raw config.ini'}
                      </button>
                      <button
                        type="button"
                        onClick={handleDownloadConfigIni}
                        className="inline-flex items-center gap-1 text-xs text-[#A8C7FA] hover:underline"
                      >
                        <Download className="h-3.5 w-3.5" aria-hidden="true" />
                        Download config.ini
                      </button>
                    </div>
                  </div>
                  <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                    {([0, 1, 2, 3] as GraphicsPresetId[]).map((presetId) => (
                      <button
                        key={presetId}
                        type="button"
                        onClick={() => setRootDraft((prev) => applyGraphicsPreset(prev, presetId))}
                        className={`art-chip px-3 py-2 text-xs font-semibold ${
                          rootDraft.graphics.GraphicsPreset === presetId
                            ? 'art-chip-active text-[#D3E3FD]'
                            : 'text-[#C4C6D0] hover:text-white'
                        }`}
                      >
                        {GRAPHICS_PRESET_LABELS[presetId]}
                      </button>
                    ))}
                  </div>
                </div>

                {showRawIni && (
                  <pre className="glow-border-subtle max-h-56 overflow-auto rounded-xl bg-[#111318] p-3 font-mono text-[11px] leading-relaxed text-[#E3E2E6]">
                    {rawIniPreview}
                  </pre>
                )}

                {/* Engine, Frame Rate & Rendering */}
                <div className="glow-divider-t grid grid-cols-2 gap-4 pt-4 sm:grid-cols-4">
                  <div>
                    <label htmlFor="cfg-fps-target" className="mb-1 block text-xs text-[#9CA3AF]">
                      FpsTarget
                    </label>
                    <select
                      id="cfg-fps-target"
                      value={rootDraft.graphics.FpsTarget}
                      onChange={(e) => updateGraphics('FpsTarget', Number(e.target.value))}
                      className="glow-border-input w-full rounded-lg px-2.5 py-1.5 font-mono text-xs text-[#E6E8EC]"
                    >
                      <option value={30}>30 FPS (Legacy)</option>
                      <option value={60}>60 FPS</option>
                      <option value={120}>120 FPS</option>
                      <option value={144}>144 FPS</option>
                      <option value={0}>Unlimited</option>
                    </select>
                  </div>

                  <div>
                    <label htmlFor="cfg-fps-mode" className="mb-1 block text-xs text-[#9CA3AF]">
                      FpsLimitMode
                    </label>
                    <input
                      id="cfg-fps-mode"
                      type="number"
                      min={0}
                      max={240}
                      value={rootDraft.graphics.FpsLimitMode}
                      onChange={(e) => updateGraphics('FpsLimitMode', Number(e.target.value))}
                      className="glow-border-input w-full rounded-lg px-2.5 py-1.5 font-mono text-xs text-[#E6E8EC]"
                    />
                  </div>

                  <div>
                    <label htmlFor="cfg-msaa" className="mb-1 block text-xs text-[#9CA3AF]">
                      MSAALevel
                    </label>
                    <select
                      id="cfg-msaa"
                      value={rootDraft.graphics.MSAALevel}
                      onChange={(e) => updateGraphics('MSAALevel', Number(e.target.value))}
                      className="glow-border-input w-full rounded-lg px-2.5 py-1.5 font-mono text-xs text-[#E6E8EC]"
                    >
                      <option value={0}>Off (0x)</option>
                      <option value={2}>2x MSAA</option>
                      <option value={4}>4x MSAA</option>
                      <option value={8}>8x MSAA</option>
                    </select>
                  </div>

                  <div>
                    <label htmlFor="cfg-shadow" className="mb-1 block text-xs text-[#9CA3AF]">
                      ShadowQuality
                    </label>
                    <select
                      id="cfg-shadow"
                      value={rootDraft.graphics.ShadowQuality}
                      onChange={(e) => updateGraphics('ShadowQuality', Number(e.target.value))}
                      className="glow-border-input w-full rounded-lg px-2.5 py-1.5 font-mono text-xs text-[#E6E8EC]"
                    >
                      <option value={0}>0 · Off</option>
                      <option value={1}>1 · Low</option>
                      <option value={2}>2 · High</option>
                      <option value={3}>3 · Ultra</option>
                    </select>
                  </div>

                  <div>
                    <label htmlFor="cfg-effect" className="mb-1 block text-xs text-[#9CA3AF]">
                      EffectQuality
                    </label>
                    <select
                      id="cfg-effect"
                      value={rootDraft.graphics.EffectQuality}
                      onChange={(e) => updateGraphics('EffectQuality', Number(e.target.value))}
                      className="glow-border-input w-full rounded-lg px-2.5 py-1.5 font-mono text-xs text-[#E6E8EC]"
                    >
                      <option value={1}>1 · Low</option>
                      <option value={2}>2 · Medium</option>
                      <option value={3}>3 · High</option>
                      <option value={4}>4 · Ultra</option>
                    </select>
                  </div>

                  <div>
                    <label htmlFor="cfg-texture" className="mb-1 block text-xs text-[#9CA3AF]">
                      TextureQuality
                    </label>
                    <select
                      id="cfg-texture"
                      value={rootDraft.graphics.TextureQuality}
                      onChange={(e) => updateGraphics('TextureQuality', Number(e.target.value))}
                      className="glow-border-input w-full rounded-lg px-2.5 py-1.5 font-mono text-xs text-[#E6E8EC]"
                    >
                      <option value={0}>0 · Low</option>
                      <option value={1}>1 · Medium</option>
                      <option value={2}>2 · High</option>
                    </select>
                  </div>

                  <div>
                    <label htmlFor="cfg-aniso" className="mb-1 block text-xs text-[#9CA3AF]">
                      AnisotropyLevel
                    </label>
                    <select
                      id="cfg-aniso"
                      value={rootDraft.graphics.AnisotropyLevel}
                      onChange={(e) => updateGraphics('AnisotropyLevel', Number(e.target.value))}
                      className="glow-border-input w-full rounded-lg px-2.5 py-1.5 font-mono text-xs text-[#E6E8EC]"
                    >
                      <option value={1}>1x</option>
                      <option value={4}>4x</option>
                      <option value={8}>8x</option>
                      <option value={16}>16x</option>
                    </select>
                  </div>

                  <div>
                    <label htmlFor="cfg-water" className="mb-1 block text-xs text-[#9CA3AF]">
                      WaterQuality
                    </label>
                    <select
                      id="cfg-water"
                      value={rootDraft.graphics.WaterQuality}
                      onChange={(e) => updateGraphics('WaterQuality', Number(e.target.value))}
                      className="glow-border-input w-full rounded-lg px-2.5 py-1.5 font-mono text-xs text-[#E6E8EC]"
                    >
                      <option value={0}>0 · Legacy</option>
                      <option value={1}>1 · Low</option>
                      <option value={2}>2 · Medium</option>
                      <option value={3}>3 · High</option>
                    </select>
                  </div>
                </div>

                {/* Color, Camera & HUD Toggles */}
                <div className="glow-divider-t pt-4">
                  <div className="mb-3 text-xs font-semibold text-[#D1D5DB]">
                    Engine, Camera &amp; HUD Flags
                  </div>
                  <div className="grid grid-cols-2 gap-x-4 gap-y-2.5 text-xs text-[#D1D5DB] sm:grid-cols-3">
                    {(
                      [
                        ['NewEngine', 'NewEngine (Modern Renderer)'],
                        ['Borderless', 'Borderless Window'],
                        ['VSync', 'VSync'],
                        ['FXAAEnabled', 'FXAA Anti-Aliasing'],
                        ['DepthOfFieldEnabled', 'Depth of Field'],
                        ['FogEnabled', 'Atmospheric Fog'],
                        ['WeatherEnabled', 'Weather Effects'],
                        ['GlowEnabled', 'Item Glow'],
                        ['ChromeEnabled', 'Chrome Shader'],
                        ['TerrainLightEnabled', 'Terrain Lighting'],
                        ['SaveCamera', 'SaveCamera'],
                        ['ExtraZoom', 'ExtraZoom (Map Overview)'],
                        ['QuestSystemIcon', 'QuestSystemIcon'],
                        ['MonsterTopHitDamage', 'MonsterTopHitDamage'],
                        ['HPBarMonster', 'HPBarMonster'],
                        ['HPBarPlayer', 'HPBarPlayer'],
                        ['LegacyZenDrop', 'LegacyZenDrop'],
                        ['Render30Shadows', 'Render30Shadows'],
                      ] as const
                    ).map(([key, label]) => (
                      <label key={key} className="flex items-center gap-2 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={rootDraft.graphics[key] === 1}
                          onChange={(e) => updateGraphics(key, e.target.checked ? 1 : 0)}
                          className="h-3.5 w-3.5 rounded border-[#44474F] bg-[#181B20] accent-[#A8C7FA]"
                        />
                        <span className="truncate">{label}</span>
                      </label>
                    ))}
                  </div>
                </div>

                {/* Sliders: Gamma / Zoom */}
                <div className="glow-divider-t grid grid-cols-2 gap-4 pt-4 sm:grid-cols-4">
                  <div>
                    <label htmlFor="cfg-gamma" className="mb-1 block text-xs text-[#C4C6D0]">
                      GammaX100 ({rootDraft.graphics.GammaX100})
                    </label>
                    <input
                      id="cfg-gamma"
                      type="range"
                      min={50}
                      max={200}
                      value={rootDraft.graphics.GammaX100}
                      onChange={(e) => updateGraphics('GammaX100', Number(e.target.value))}
                      className="w-full accent-[#A8C7FA]"
                    />
                  </div>
                  <div>
                    <label htmlFor="cfg-exposure" className="mb-1 block text-xs text-[#C4C6D0]">
                      ExposureX100 ({rootDraft.graphics.ExposureX100})
                    </label>
                    <input
                      id="cfg-exposure"
                      type="range"
                      min={50}
                      max={150}
                      value={rootDraft.graphics.ExposureX100}
                      onChange={(e) => updateGraphics('ExposureX100', Number(e.target.value))}
                      className="w-full accent-[#A8C7FA]"
                    />
                  </div>
                  <div>
                    <label htmlFor="cfg-zoom" className="mb-1 block text-xs text-[#C4C6D0]">
                      Camera Zoom ({rootDraft.graphics.Zoom})
                    </label>
                    <input
                      id="cfg-zoom"
                      type="range"
                      min={15}
                      max={65}
                      value={rootDraft.graphics.Zoom}
                      onChange={(e) => updateGraphics('Zoom', Number(e.target.value))}
                      className="w-full accent-[#A8C7FA]"
                    />
                  </div>
                  <div>
                    <label htmlFor="cfg-lang-code" className="mb-1 block text-xs text-[#C4C6D0]">
                      [Language] Code
                    </label>
                    <select
                      id="cfg-lang-code"
                      value={rootDraft.languageCode}
                      onChange={(e) =>
                        setRootDraft((prev) => ({
                          ...prev,
                          languageCode: e.target.value as RootConfigLanguageCode,
                        }))
                      }
                      className="glow-border-input w-full rounded-lg px-2.5 py-1.5 font-mono text-xs text-[#E3E2E6]"
                    >
                      {CONFIG_LANGUAGES.map((l) => (
                        <option key={l.value || 'blank'} value={l.value}>
                          {l.label}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                {/* [CEffect] & [SettingsFont] */}
                <div className="glow-divider-t grid grid-cols-1 gap-6 pt-4 sm:grid-cols-2">
                  <div>
                    <div className="mb-2.5 flex items-center gap-1.5 text-xs font-semibold text-[#E3E2E6]">
                      <CircleDot className="h-3.5 w-3.5 text-[#A8C7FA]" aria-hidden="true" />
                      [CEffect] Particle &amp; Wing Mesh Pipeline
                    </div>
                    <div className="grid grid-cols-2 gap-2 text-xs text-[#E3E2E6]">
                      {(
                        [
                          'CEffect',
                          'CMapRenderMesh',
                          'CEffectRenderMesh',
                          'CMapEffect',
                          'CSetEffect',
                          'CAnimationItem',
                          'CAnimationWings',
                          'CEffectRenderMeshIngame',
                          'FontRenderBitmap',
                          'CMapEX',
                          'CWingBright',
                        ] as const
                      ).map((key) => (
                        <label key={key} className="flex items-center gap-2 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={rootDraft.ceffect[key] === 1}
                            onChange={(e) => updateCeffect(key, e.target.checked ? 1 : 0)}
                            className="h-3.5 w-3.5 rounded border-[#44474F] bg-[#181B20] accent-[#A8C7FA]"
                          />
                          <span className="font-mono text-[11px] truncate">{key}</span>
                        </label>
                      ))}
                    </div>
                    <div className="mt-3 grid grid-cols-2 gap-3">
                      <div>
                        <label htmlFor="cfg-idx10" className="mb-1 block font-mono text-[11px] text-[#C4C6D0]">
                          IndexKeyx10
                        </label>
                        <input
                          id="cfg-idx10"
                          type="number"
                          value={rootDraft.ceffect.IndexKeyx10}
                          onChange={(e) => updateCeffect('IndexKeyx10', Number(e.target.value))}
                          className="glow-border-input w-full rounded-lg px-2.5 py-1 font-mono text-xs text-[#E3E2E6]"
                        />
                      </div>
                      <div>
                        <label htmlFor="cfg-idx100" className="mb-1 block font-mono text-[11px] text-[#C4C6D0]">
                          IndexKeyx100
                        </label>
                        <input
                          id="cfg-idx100"
                          type="number"
                          value={rootDraft.ceffect.IndexKeyx100}
                          onChange={(e) => updateCeffect('IndexKeyx100', Number(e.target.value))}
                          className="glow-border-input w-full rounded-lg px-2.5 py-1 font-mono text-xs text-[#E3E2E6]"
                        />
                      </div>
                    </div>
                  </div>

                  <div>
                    <div className="mb-2.5 text-xs font-semibold text-[#E3E2E6]">
                      [SettingsFont] Bitmap Font Encodings
                    </div>
                    <div className="space-y-2 text-xs text-[#E3E2E6]">
                      {(
                        [
                          ['font-english', 'English (font-english)'],
                          ['font-korean', 'Korean (font-korean)'],
                          ['font-chinase', 'Chinese (font-chinase)'],
                          ['font-thai', 'Thai (font-thai)'],
                          ['font-hebrew', 'Hebrew (font-hebrew)'],
                        ] as const
                      ).map(([key, label]) => (
                        <label key={key} className="flex items-center gap-2 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={rootDraft.settingsFont[key] === 1}
                            onChange={(e) => updateFont(key, e.target.checked)}
                            className="h-3.5 w-3.5 rounded border-[#44474F] bg-[#181B20] accent-[#A8C7FA]"
                          />
                          <span>{label}</span>
                        </label>
                      ))}
                    </div>
                  </div>
                </div>
              </div>
            ) : (
              <div className="space-y-5" data-testid="modal-settingsini-panel">
                {/* Auto-Detect / Import Analyzer */}
                <div className="glow-border-subtle rounded-xl bg-[#181B20] p-3.5 space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5 text-xs font-semibold text-[#E3E2E6]">
                      <FileSearch className="h-3.5 w-3.5 text-[#A8C7FA]" aria-hidden="true" />
                      Detect Client Configuration Version (.ini Analyzer)
                    </div>
                    <div className="flex items-center gap-2">
                      <input
                        ref={modalFileRef}
                        type="file"
                        accept=".ini,.txt"
                        data-testid="modal-detect-file-input"
                        onChange={handleModalFileUpload}
                        className="hidden"
                      />
                      <button
                        type="button"
                        onClick={() => modalFileRef.current?.click()}
                        className="gaming-btn-secondary px-3 py-1 text-[11px] font-semibold text-[#A8C7FA]"
                      >
                        Upload .ini File
                      </button>
                      <button
                        type="button"
                        onClick={() => setShowRawSettingsIni((v) => !v)}
                        className="inline-flex items-center gap-1 text-xs text-[#C4C6D0] hover:text-[#A8C7FA]"
                      >
                        <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                        {showRawSettingsIni ? 'Hide Raw' : 'View Raw Settings.ini'}
                      </button>
                      <button
                        type="button"
                        onClick={handleDownloadSettingsIni}
                        className="inline-flex items-center gap-1 text-xs text-[#A8C7FA] hover:underline"
                      >
                        <Download className="h-3.5 w-3.5" aria-hidden="true" />
                        Download Settings.ini
                      </button>
                    </div>
                  </div>
                  <div className="flex flex-col gap-2 sm:flex-row">
                    <textarea
                      data-testid="modal-detect-textarea"
                      rows={2}
                      value={probeText}
                      onChange={(e) => setProbeText(e.target.value)}
                      placeholder="Paste config.ini or Settings.ini contents to detect client configuration version..."
                      className="glow-border-input min-w-0 flex-1 rounded-lg px-2.5 py-1.5 font-mono text-[11px] text-[#E3E2E6]"
                    />
                    <button
                      type="button"
                      data-testid="modal-detect-btn"
                      onClick={() => handleAnalyzeIniText(probeText)}
                      className="gaming-btn-secondary shrink-0 px-3.5 py-1.5 text-xs font-semibold text-[#D3E3FD]"
                    >
                      Detect &amp; Import
                    </button>
                  </div>
                  {probeResult && (
                    <div
                      data-testid="modal-detect-result"
                      className="rounded-lg border border-[#335C96] bg-[#162742] px-3 py-1.5 font-mono text-[11px] text-[#D3E3FD]"
                    >
                      <span className="font-bold text-[#81C995]">{probeResult.versionLabel}</span> —{' '}
                      {probeResult.detail}
                    </div>
                  )}
                </div>

                {/* Preset Bar */}
                <div>
                  <div className="mb-2 text-xs font-semibold text-[#E3E2E6]">
                    Settings.ini Anti-Lag Quick Presets
                  </div>
                  <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                    {(
                      [
                        [0, 'Anti-Lag Low'],
                        [1, 'Balanced'],
                        [2, 'High FX'],
                        [3, 'Ultra Max'],
                      ] as const
                    ).map(([id, label]) => (
                      <button
                        key={id}
                        type="button"
                        onClick={() =>
                          setSettingsDraft((prev) => applySettingsAntiLagPreset(prev, id))
                        }
                        className="art-chip px-3 py-2 text-xs font-semibold text-[#D3E3FD]"
                      >
                        {label}
                      </button>
                    ))}
                  </div>
                </div>

                {showRawSettingsIni && (
                  <pre className="glow-border-subtle max-h-56 overflow-auto rounded-xl bg-[#111318] p-3 font-mono text-[11px] leading-relaxed text-[#E3E2E6]">
                    {rawSettingsIniPreview}
                  </pre>
                )}

                {/* [Other] & [Graphics] & [Configuracion] */}
                <div className="glow-divider-t grid grid-cols-2 gap-4 pt-4 sm:grid-cols-4">
                  <div>
                    <label htmlFor="ms6-iface" className="mb-1 block text-xs text-[#9CA3AF]">
                      CustomInterface
                    </label>
                    <select
                      id="ms6-iface"
                      value={settingsDraft.other.CustomInterface}
                      onChange={(e) =>
                        setSettingsDraft((p) => ({
                          ...p,
                          other: { ...p.other, CustomInterface: Number(e.target.value) },
                        }))
                      }
                      className="glow-border-input w-full rounded-lg px-2.5 py-1.5 font-mono text-xs text-[#E6E8EC]"
                    >
                      {Object.entries(CUSTOM_INTERFACE_LABELS).map(([k, lbl]) => (
                        <option key={k} value={k}>
                          {k}: {lbl}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label htmlFor="ms6-aniso" className="mb-1 block text-xs text-[#9CA3AF]">
                      MaxAnisotropy
                    </label>
                    <select
                      id="ms6-aniso"
                      value={settingsDraft.graphics.MaxAnisotropy}
                      onChange={(e) =>
                        setSettingsDraft((p) => ({
                          ...p,
                          graphics: { ...p.graphics, MaxAnisotropy: Number(e.target.value) },
                        }))
                      }
                      className="glow-border-input w-full rounded-lg px-2.5 py-1.5 font-mono text-xs text-[#E6E8EC]"
                    >
                      <option value={1}>1x</option>
                      <option value={8}>8x</option>
                      <option value={16}>16x</option>
                      <option value={32}>32x</option>
                    </select>
                  </div>
                  <div>
                    <label htmlFor="ms6-minimap" className="mb-1 block text-xs text-[#9CA3AF]">
                      MiniMap
                    </label>
                    <input
                      id="ms6-minimap"
                      type="number"
                      min={0}
                      max={5}
                      value={settingsDraft.graphics.MiniMap}
                      onChange={(e) =>
                        setSettingsDraft((p) => ({
                          ...p,
                          graphics: { ...p.graphics, MiniMap: Number(e.target.value) },
                        }))
                      }
                      className="glow-border-input w-full rounded-lg px-2.5 py-1.5 font-mono text-xs text-[#E6E8EC]"
                    />
                  </div>
                  <div>
                    <label htmlFor="ms6-hud" className="mb-1 block text-xs text-[#9CA3AF]">
                      HudNumberFormat
                    </label>
                    <input
                      id="ms6-hud"
                      type="number"
                      min={0}
                      max={5}
                      value={settingsDraft.options.HudNumberFormat}
                      onChange={(e) =>
                        setSettingsDraft((p) => ({
                          ...p,
                          options: { ...p.options, HudNumberFormat: Number(e.target.value) },
                        }))
                      }
                      className="glow-border-input w-full rounded-lg px-2.5 py-1.5 font-mono text-xs text-[#E6E8EC]"
                    />
                  </div>
                </div>

                {/* [AntiLag] Checkboxes */}
                <div className="glow-divider-t pt-4">
                  <div className="mb-2.5 text-xs font-semibold text-[#D1D5DB]">
                    [AntiLag] Effect &amp; Memory Controls
                  </div>
                  <div className="grid grid-cols-2 gap-2 text-xs text-[#D1D5DB] sm:grid-cols-3">
                    {(
                      Object.keys(settingsDraft.antiLag) as Array<keyof SettingsIniConfig['antiLag']>
                    ).map((key) => (
                      <label key={key} className="flex items-center gap-2 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={settingsDraft.antiLag[key] === 1}
                          onChange={(e) =>
                            setSettingsDraft((p) => ({
                              ...p,
                              antiLag: { ...p.antiLag, [key]: e.target.checked ? 1 : 0 },
                            }))
                          }
                          className="h-3.5 w-3.5 rounded border-[#44474F] bg-[#181B20] accent-[#A8C7FA]"
                        />
                        <span className="truncate font-mono text-[11px]">{key}</span>
                      </label>
                    ))}
                  </div>
                </div>

                {/* [Font], [AutoLogin], [Configuracion], [Discord] */}
                <div className="glow-divider-t grid grid-cols-2 gap-4 pt-4 sm:grid-cols-4">
                  <div>
                    <label htmlFor="ms6-fontname" className="mb-1 block text-xs text-[#9CA3AF]">
                      [Font] FontName1
                    </label>
                    <input
                      id="ms6-fontname"
                      type="text"
                      value={settingsDraft.font.FontName1}
                      onChange={(e) =>
                        setSettingsDraft((p) => ({
                          ...p,
                          font: { ...p.font, FontName1: e.target.value },
                        }))
                      }
                      className="glow-border-input w-full rounded-lg px-2.5 py-1 font-mono text-xs text-[#E3E2E6]"
                    />
                  </div>
                  <div>
                    <label htmlFor="ms6-user" className="mb-1 block text-xs text-[#9CA3AF]">
                      [AutoLogin] User
                    </label>
                    <input
                      id="ms6-user"
                      type="text"
                      value={settingsDraft.autoLogin.User}
                      onChange={(e) =>
                        setSettingsDraft((p) => ({
                          ...p,
                          autoLogin: { ...p.autoLogin, User: e.target.value },
                        }))
                      }
                      className="glow-border-input w-full rounded-lg px-2.5 py-1 font-mono text-xs text-[#E3E2E6]"
                    />
                  </div>
                  <div className="flex items-end">
                    <label className="flex items-center gap-2 text-xs text-[#E3E2E6] cursor-pointer">
                      <input
                        type="checkbox"
                        checked={settingsDraft.configuracion.SkyBox === 1}
                        onChange={(e) =>
                          setSettingsDraft((p) => ({
                            ...p,
                            configuracion: { ...p.configuracion, SkyBox: e.target.checked ? 1 : 0 },
                          }))
                        }
                        className="h-3.5 w-3.5 rounded border-[#44474F] bg-[#181B20] accent-[#A8C7FA]"
                      />
                      <span>[Configuracion] SkyBox</span>
                    </label>
                  </div>
                  <div className="flex items-end">
                    <label className="flex items-center gap-2 text-xs text-[#E3E2E6] cursor-pointer">
                      <input
                        type="checkbox"
                        checked={settingsDraft.discord.DiscordShowPresence === 1}
                        onChange={(e) =>
                          setSettingsDraft((p) => ({
                            ...p,
                            discord: { DiscordShowPresence: e.target.checked ? 1 : 0 },
                          }))
                        }
                        className="h-3.5 w-3.5 rounded border-[#44474F] bg-[#181B20] accent-[#A8C7FA]"
                      />
                      <span>DiscordShowPresence</span>
                    </label>
                  </div>
                </div>
              </div>
            )}
          </div>

          <div className="glow-divider-t flex items-center justify-end gap-3 bg-[#181B20] px-6 py-4">
            <button
              type="button"
              onClick={onClose}
              className="gaming-btn-secondary rounded-xl px-4 py-2 text-xs font-semibold text-[#C4C6D0] hover:text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#A8C7FA]"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="gaming-btn-gold rounded-xl px-5 py-2 text-xs font-bold text-[#062E6F] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#A8C7FA]"
            >
              Save Settings
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
