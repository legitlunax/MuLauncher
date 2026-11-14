import React, { useEffect, useMemo, useState } from 'react';
import { Download, Eye, Monitor, Sliders, Sparkles, Volume2, X } from 'lucide-react';
import { buildRegistryEntries, RESOLUTION_PRESETS } from '../lib/mainExeEngine';
import {
  applyGraphicsPreset,
  GRAPHICS_PRESET_LABELS,
  type GraphicsPresetId,
  type RootConfigIni,
  type RootConfigLanguageCode,
  serializeRootConfigIni,
} from '../lib/rootConfigIni';
import type { ClientLanguage, ClientOptions, MainExeRequirements, ResolutionPreset } from '../lib/types';

interface ClientOptionsModalProps {
  open: boolean;
  options: ClientOptions;
  rootConfig: RootConfigIni;
  mainExe: MainExeRequirements;
  onClose: () => void;
  onSave: (nextOpts: ClientOptions, nextRootConfig: RootConfigIni) => void;
}

const LANGUAGES: Array<{ value: ClientLanguage; label: string }> = [
  { value: 'Eng', label: 'English (Eng)' },
  { value: 'Por', label: 'Portuguese (Por)' },
  { value: 'Spn', label: 'Spanish (Spn)' },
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
  mainExe,
  onClose,
  onSave,
}) => {
  const [activeTab, setActiveTab] = useState<'registry' | 'configini'>('registry');
  const [draft, setDraft] = useState<ClientOptions>(options);
  const [rootDraft, setRootDraft] = useState<RootConfigIni>(rootConfig);
  const [showRawIni, setShowRawIni] = useState(false);

  useEffect(() => {
    if (open) {
      setDraft(options);
      setRootDraft(rootConfig);
      setShowRawIni(false);
    }
  }, [open, options, rootConfig]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  const rawIniPreview = useMemo(() => serializeRootConfigIni(rootDraft), [rootDraft]);

  if (!open) return null;

  const registryPreview = buildRegistryEntries(mainExe, draft);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onSave(draft, rootDraft);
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

  const handleDownloadConfigIni = () => {
    const blob = new Blob([rawIniPreview], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'config.ini';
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
      <div className="flex max-h-[90vh] w-full max-w-3xl flex-col overflow-hidden rounded-2xl border border-[#785A28] bg-[#091428] shadow-[0_28px_72px_rgba(0,0,0,0.88)]">
        <div className="flex items-center justify-between border-b border-[#1E2837] px-6 py-4">
          <div>
            <h2
              id="client-options-title"
              className="font-display text-lg font-semibold text-[#F0E6D2]"
            >
              Client Options &amp; %root%\config.ini
            </h2>
            <p className="mt-0.5 text-xs text-[#A09B8C]">
              Configures <span className="font-mono text-[#F0E6D2]">{mainExe.registryPath}</span> and{' '}
              <span className="font-mono text-[#C8AA6E]">%root%\config.ini</span> prior to launching {mainExe.executableName}.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Client Options"
            className="gaming-btn-secondary rounded-xl p-2 text-[#A09B8C] hover:text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0AC8B9]"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <div
          role="tablist"
          aria-label="Client Options Sections"
          className="flex items-center gap-2 border-b border-[#1E2837] bg-[#010A13] px-6 py-2.5"
        >
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'registry'}
            onClick={() => setActiveTab('registry')}
            className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-1.5 text-xs font-semibold transition-all duration-150 whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0AC8B9] ${
              activeTab === 'registry'
                ? 'bg-gradient-to-b from-[#152B4E] to-[#0C1930] text-[#F0E6D2] border border-[#C8AA6E]/70 shadow-[inset_0_1px_0_rgba(240,230,210,0.16)]'
                : 'text-[#A09B8C] hover:bg-[#0D1C34] hover:text-white border border-transparent'
            }`}
          >
            <Monitor className="h-3.5 w-3.5" aria-hidden="true" />
            Display &amp; Registry
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'configini'}
            onClick={() => setActiveTab('configini')}
            className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-1.5 text-xs font-semibold transition-all duration-150 whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0AC8B9] ${
              activeTab === 'configini'
                ? 'bg-gradient-to-b from-[#152B4E] to-[#0C1930] text-[#F0E6D2] border border-[#C8AA6E]/70 shadow-[inset_0_1px_0_rgba(240,230,210,0.16)]'
                : 'text-[#A09B8C] hover:bg-[#0D1C34] hover:text-white border border-transparent'
            }`}
          >
            <Sliders className="h-3.5 w-3.5" aria-hidden="true" />
            Graphics &amp; Engine (%root%\config.ini)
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
                      className="mb-1.5 flex items-center gap-1.5 text-xs font-medium text-[#D1D5DB]"
                    >
                      <Monitor className="h-3.5 w-3.5 text-[#C89B3C]" aria-hidden="true" />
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
                      className="w-full rounded-xl border border-[#2C3242] bg-[#0A0B0E] px-3 py-2 text-sm text-[#E6E8EC] focus:border-[#C89B3C] focus:outline-none"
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
                      className="mb-1.5 block text-xs font-medium text-[#D1D5DB]"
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
                      className="w-full rounded-xl border border-[#2C3242] bg-[#0A0B0E] px-3 py-2 text-sm text-[#E6E8EC] focus:border-[#C89B3C] focus:outline-none"
                    >
                      {LANGUAGES.map((l) => (
                        <option key={l.value} value={l.value}>
                          {l.label}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <span className="mb-1.5 block text-xs font-medium text-[#D1D5DB]">
                      Color Depth
                    </span>
                    <div className="grid grid-cols-2 gap-2">
                      {([16, 32] as const).map((depth) => (
                        <button
                          key={depth}
                          type="button"
                          onClick={() => setDraft((prev) => ({ ...prev, colorDepth: depth }))}
                          className={`rounded-xl border px-3 py-2 text-xs font-semibold transition-all duration-150 ${
                            draft.colorDepth === depth
                              ? 'border-[#C89B3C] bg-gradient-to-b from-[#172B4D] to-[#0B1830] text-[#F5E6C4] shadow-[inset_0_1px_0_rgba(240,230,210,0.2)]'
                              : 'border-[#2C3242] bg-[#0A0B0E] text-[#9CA3AF] hover:border-[#463714] hover:text-white'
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
                      className="mb-1.5 block text-xs font-medium text-[#D1D5DB]"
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
                      className="w-full rounded-md border border-[#2C3242] bg-[#0A0B0E] px-3 py-2 text-sm text-[#E6E8EC] placeholder:text-[#6B7280] focus:border-[#C89B3C] focus:outline-none"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-4 border-t border-[#242936] pt-4 sm:grid-cols-3">
                  <label className="flex items-center gap-2.5 text-sm text-[#E6E8EC] cursor-pointer">
                    <input
                      type="checkbox"
                      checked={draft.windowMode}
                      onChange={(e) =>
                        setDraft((prev) => ({ ...prev, windowMode: e.target.checked }))
                      }
                      className="h-4 w-4 rounded border-[#2C3242] bg-[#0A0B0E] accent-[#C89B3C]"
                    />
                    Windowed Mode
                  </label>

                  <label className="flex items-center gap-2.5 text-sm text-[#E6E8EC] cursor-pointer">
                    <input
                      type="checkbox"
                      checked={draft.soundEnabled}
                      onChange={(e) =>
                        setDraft((prev) => ({ ...prev, soundEnabled: e.target.checked }))
                      }
                      className="h-4 w-4 rounded border-[#2C3242] bg-[#0A0B0E] accent-[#C89B3C]"
                    />
                    Sound Effects
                  </label>

                  <label className="flex items-center gap-2.5 text-sm text-[#E6E8EC] cursor-pointer">
                    <input
                      type="checkbox"
                      checked={draft.musicEnabled}
                      onChange={(e) =>
                        setDraft((prev) => ({ ...prev, musicEnabled: e.target.checked }))
                      }
                      className="h-4 w-4 rounded border-[#2C3242] bg-[#0A0B0E] accent-[#C89B3C]"
                    />
                    Background Music
                  </label>
                </div>

                <div>
                  <div className="mb-1.5 flex items-center justify-between text-xs text-[#D1D5DB]">
                    <span className="flex items-center gap-1.5">
                      <Volume2 className="h-3.5 w-3.5 text-[#C89B3C]" aria-hidden="true" />
                      Master Volume Level
                    </span>
                    <span className="font-mono tabular-nums text-[#E5B85C]">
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
                    className="w-full accent-[#C89B3C]"
                  />
                </div>

                <div className="rounded-md border border-[#242936] bg-[#0A0B0E] p-3">
                  <div className="mb-2 text-xs font-medium text-[#9CA3AF]">
                    Registry Payload Preview
                  </div>
                  <div className="grid grid-cols-2 gap-x-4 gap-y-1 font-mono text-[11px] sm:grid-cols-3">
                    {registryPreview.slice(0, 6).map((reg) => (
                      <div key={reg.valueName} className="truncate text-[#D1D5DB]">
                        <span className="text-[#9CA3AF]">{reg.valueName}=</span>
                        <span className="text-[#E5B85C]">{String(reg.value)}</span>
                      </div>
                    ))}
                  </div>
                </div>
              </>
            ) : (
              <div className="space-y-6">
                {/* Graphics Preset Bar */}
                <div>
                  <div className="mb-2 flex items-center justify-between">
                    <span className="text-xs font-semibold text-[#D1D5DB]">
                      Hardware Graphics Preset ([Graphics] GraphicsPreset)
                    </span>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setShowRawIni((v) => !v)}
                        className="inline-flex items-center gap-1 text-xs text-[#9CA3AF] hover:text-[#E5B85C]"
                      >
                        <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                        {showRawIni ? 'Hide Raw INI' : 'View Raw config.ini'}
                      </button>
                      <button
                        type="button"
                        onClick={handleDownloadConfigIni}
                        className="inline-flex items-center gap-1 text-xs text-[#E5B85C] hover:underline"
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
                        className={`rounded-xl border px-3 py-2 text-xs font-semibold transition-all duration-150 ${
                          rootDraft.graphics.GraphicsPreset === presetId
                            ? 'border-[#C89B3C] bg-gradient-to-b from-[#172B4D] to-[#0B1830] text-[#F5E6C4] shadow-[inset_0_1px_0_rgba(240,230,210,0.2)]'
                            : 'border-[#2C3242] bg-[#0A0B0E] text-[#9CA3AF] hover:border-[#463714] hover:text-white'
                        }`}
                      >
                        {GRAPHICS_PRESET_LABELS[presetId]}
                      </button>
                    ))}
                  </div>
                </div>

                {showRawIni && (
                  <pre className="max-h-56 overflow-auto rounded-xl border border-[#242936] bg-[#0A0B0E] p-3 font-mono text-[11px] leading-relaxed text-[#D1D5DB]">
                    {rawIniPreview}
                  </pre>
                )}

                {/* Engine, Frame Rate & Rendering */}
                <div className="grid grid-cols-2 gap-4 border-t border-[#242936] pt-4 sm:grid-cols-4">
                  <div>
                    <label htmlFor="cfg-fps-target" className="mb-1 block text-xs text-[#9CA3AF]">
                      FpsTarget
                    </label>
                    <select
                      id="cfg-fps-target"
                      value={rootDraft.graphics.FpsTarget}
                      onChange={(e) => updateGraphics('FpsTarget', Number(e.target.value))}
                      className="w-full rounded-md border border-[#2C3242] bg-[#0A0B0E] px-2.5 py-1.5 font-mono text-xs text-[#E6E8EC]"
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
                      className="w-full rounded-md border border-[#2C3242] bg-[#0A0B0E] px-2.5 py-1.5 font-mono text-xs text-[#E6E8EC]"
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
                      className="w-full rounded-md border border-[#2C3242] bg-[#0A0B0E] px-2.5 py-1.5 font-mono text-xs text-[#E6E8EC]"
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
                      className="w-full rounded-md border border-[#2C3242] bg-[#0A0B0E] px-2.5 py-1.5 font-mono text-xs text-[#E6E8EC]"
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
                      className="w-full rounded-md border border-[#2C3242] bg-[#0A0B0E] px-2.5 py-1.5 font-mono text-xs text-[#E6E8EC]"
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
                      className="w-full rounded-md border border-[#2C3242] bg-[#0A0B0E] px-2.5 py-1.5 font-mono text-xs text-[#E6E8EC]"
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
                      className="w-full rounded-md border border-[#2C3242] bg-[#0A0B0E] px-2.5 py-1.5 font-mono text-xs text-[#E6E8EC]"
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
                      className="w-full rounded-md border border-[#2C3242] bg-[#0A0B0E] px-2.5 py-1.5 font-mono text-xs text-[#E6E8EC]"
                    >
                      <option value={0}>0 · Legacy</option>
                      <option value={1}>1 · Low</option>
                      <option value={2}>2 · Medium</option>
                      <option value={3}>3 · High</option>
                    </select>
                  </div>
                </div>

                {/* Color, Camera & HUD Toggles */}
                <div className="border-t border-[#242936] pt-4">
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
                          className="h-3.5 w-3.5 rounded border-[#2C3242] bg-[#0A0B0E] accent-[#C89B3C]"
                        />
                        <span className="truncate">{label}</span>
                      </label>
                    ))}
                  </div>
                </div>

                {/* Sliders: Gamma / Zoom */}
                <div className="grid grid-cols-2 gap-4 border-t border-[#242936] pt-4 sm:grid-cols-4">
                  <div>
                    <label htmlFor="cfg-gamma" className="mb-1 block text-xs text-[#9CA3AF]">
                      GammaX100 ({rootDraft.graphics.GammaX100})
                    </label>
                    <input
                      id="cfg-gamma"
                      type="range"
                      min={50}
                      max={200}
                      value={rootDraft.graphics.GammaX100}
                      onChange={(e) => updateGraphics('GammaX100', Number(e.target.value))}
                      className="w-full accent-[#C89B3C]"
                    />
                  </div>
                  <div>
                    <label htmlFor="cfg-exposure" className="mb-1 block text-xs text-[#9CA3AF]">
                      ExposureX100 ({rootDraft.graphics.ExposureX100})
                    </label>
                    <input
                      id="cfg-exposure"
                      type="range"
                      min={50}
                      max={150}
                      value={rootDraft.graphics.ExposureX100}
                      onChange={(e) => updateGraphics('ExposureX100', Number(e.target.value))}
                      className="w-full accent-[#C89B3C]"
                    />
                  </div>
                  <div>
                    <label htmlFor="cfg-zoom" className="mb-1 block text-xs text-[#9CA3AF]">
                      Camera Zoom ({rootDraft.graphics.Zoom})
                    </label>
                    <input
                      id="cfg-zoom"
                      type="range"
                      min={15}
                      max={65}
                      value={rootDraft.graphics.Zoom}
                      onChange={(e) => updateGraphics('Zoom', Number(e.target.value))}
                      className="w-full accent-[#C89B3C]"
                    />
                  </div>
                  <div>
                    <label htmlFor="cfg-lang-code" className="mb-1 block text-xs text-[#9CA3AF]">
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
                      className="w-full rounded-md border border-[#2C3242] bg-[#0A0B0E] px-2.5 py-1.5 font-mono text-xs text-[#E6E8EC]"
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
                <div className="grid grid-cols-1 gap-6 border-t border-[#242936] pt-4 sm:grid-cols-2">
                  <div>
                    <div className="mb-2.5 flex items-center gap-1.5 text-xs font-semibold text-[#D1D5DB]">
                      <Sparkles className="h-3.5 w-3.5 text-[#C89B3C]" aria-hidden="true" />
                      [CEffect] Particle &amp; Wing Mesh Pipeline
                    </div>
                    <div className="grid grid-cols-2 gap-2 text-xs text-[#D1D5DB]">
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
                            className="h-3.5 w-3.5 rounded border-[#2C3242] bg-[#0A0B0E] accent-[#C89B3C]"
                          />
                          <span className="font-mono text-[11px] truncate">{key}</span>
                        </label>
                      ))}
                    </div>
                    <div className="mt-3 grid grid-cols-2 gap-3">
                      <div>
                        <label htmlFor="cfg-idx10" className="mb-1 block font-mono text-[11px] text-[#9CA3AF]">
                          IndexKeyx10
                        </label>
                        <input
                          id="cfg-idx10"
                          type="number"
                          value={rootDraft.ceffect.IndexKeyx10}
                          onChange={(e) => updateCeffect('IndexKeyx10', Number(e.target.value))}
                          className="w-full rounded-md border border-[#2C3242] bg-[#0A0B0E] px-2.5 py-1 font-mono text-xs text-[#E6E8EC]"
                        />
                      </div>
                      <div>
                        <label htmlFor="cfg-idx100" className="mb-1 block font-mono text-[11px] text-[#9CA3AF]">
                          IndexKeyx100
                        </label>
                        <input
                          id="cfg-idx100"
                          type="number"
                          value={rootDraft.ceffect.IndexKeyx100}
                          onChange={(e) => updateCeffect('IndexKeyx100', Number(e.target.value))}
                          className="w-full rounded-md border border-[#2C3242] bg-[#0A0B0E] px-2.5 py-1 font-mono text-xs text-[#E6E8EC]"
                        />
                      </div>
                    </div>
                  </div>

                  <div>
                    <div className="mb-2.5 text-xs font-semibold text-[#D1D5DB]">
                      [SettingsFont] Bitmap Font Encodings
                    </div>
                    <div className="space-y-2 text-xs text-[#D1D5DB]">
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
                            className="h-3.5 w-3.5 rounded border-[#2C3242] bg-[#0A0B0E] accent-[#C89B3C]"
                          />
                          <span>{label}</span>
                        </label>
                      ))}
                    </div>
                  </div>
                </div>
              </div>
            )}
          </div>

          <div className="flex items-center justify-end gap-3 border-t border-[#1E2837] px-6 py-4">
            <button
              type="button"
              onClick={onClose}
              className="gaming-btn-secondary rounded-xl px-4 py-2 text-xs font-semibold text-[#A09B8C] hover:text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0AC8B9]"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="gaming-btn-gold rounded-xl px-5 py-2 text-xs font-bold text-[#010A13] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0AC8B9]"
            >
              Save Settings
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
