import React, { useEffect, useState } from 'react';
import {
  Check,
  Cpu,
  Monitor,
  RotateCcw,
  Sliders,
  Sparkles,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { DEFAULT_CLIENT_OPTIONS, RESOLUTION_PRESETS } from '../../lib/mainExeEngine';
import {
  applyGraphicsPreset,
  type GraphicsPresetId,
  type RootConfigIni,
} from '../../lib/rootConfigIni';
import type {
  ClientLanguage,
  ClientOptions,
  MainExeRequirements,
  ResolutionPreset,
  ServerProfile,
} from '../../lib/types';
import { ArtisticButtonFlourish } from './HexagonalFrameArt';

interface GamingConfigPanelProps {
  server: ServerProfile;
  installDir: string;
  options: ClientOptions;
  rootConfig: RootConfigIni;
  mainExe: MainExeRequirements;
  onSave: (nextOpts: ClientOptions, nextRootConfig: RootConfigIni) => void;
  onOpenAdvancedModal: () => void;
  onBackHome: () => void;
}

const PRESET_CARDS: Array<{
  id: GraphicsPresetId;
  title: string;
  spec: string;
  accent: string;
}> = [
  { id: 0, title: 'Low', spec: 'Max FPS · 0x MSAA', accent: 'text-slate-300' },
  { id: 1, title: 'Medium', spec: 'Bal · 2x MSAA', accent: 'text-[#0AC8B9]' },
  { id: 2, title: 'High', spec: 'Sharp · 4x MSAA', accent: 'text-[#C8AA6E]' },
  { id: 3, title: 'Ultra', spec: 'Extreme · 8x MSAA', accent: 'text-amber-300' },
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
  { value: 'Kor', label: 'Korean (Kor)' },
  { value: 'Vtm', label: 'Vietnamese (Vtm)' },
];

export const GamingConfigPanel: React.FC<GamingConfigPanelProps> = ({
  server,
  installDir,
  options,
  rootConfig,
  mainExe,
  onSave,
  onOpenAdvancedModal,
  onBackHome,
}) => {
  const [draft, setDraft] = useState<ClientOptions>(options);
  const [rootDraft, setRootDraft] = useState<RootConfigIni>(rootConfig);
  const [savedFeedback, setSavedFeedback] = useState(false);

  useEffect(() => {
    setDraft(options);
    setRootDraft(rootConfig);
  }, [options, rootConfig, server.id]);

  const updateGfx = <K extends keyof RootConfigIni['graphics']>(
    key: K,
    value: RootConfigIni['graphics'][K]
  ) => {
    setRootDraft((prev) => ({
      ...prev,
      graphics: { ...prev.graphics, [key]: value },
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

  const handleApply = () => {
    onSave(draft, rootDraft);
    setSavedFeedback(true);
    setTimeout(() => setSavedFeedback(false), 1800);
  };

  const handleReset = () => {
    setDraft(DEFAULT_CLIENT_OPTIONS);
    setRootDraft((prev) => applyGraphicsPreset(prev, 2));
  };

  return (
    <div
      id="launcher-panel-config"
      data-testid="gaming-config-panel"
      className="flex h-full flex-col justify-between p-3"
    >
      <div className="min-h-0 flex-1 space-y-2.5 overflow-y-auto pr-0.5">
        {/* Header Bar */}
        <div className="glow-divider-b flex items-center justify-between gap-2 pb-2">
          <div className="min-w-0">
            <h2 className="font-display text-sm font-bold tracking-wide text-[#F0E6D2]">
              Game &amp; Engine Configuration
            </h2>
            <p
              className="truncate text-[10.5px] text-[#A09B8C]"
              title={`${mainExe.registryPath} · ${installDir}`}
            >
              Syncs <span className="font-mono text-[#0AC8B9]">Webzen\Mu\Config</span> &amp;{' '}
              <span className="font-mono text-[#C8AA6E]">%root%\config.ini</span>
            </p>
          </div>
          <button
            type="button"
            onClick={onOpenAdvancedModal}
            className="gaming-btn-secondary inline-flex shrink-0 items-center gap-1.5 px-5 py-1.5 text-[11px] font-semibold text-[#C8AA6E]"
          >
            <ArtisticButtonFlourish variant="plaque" />
            <Sliders className="h-3 w-3" aria-hidden="true" />
            <span>Full CEffect &amp; INI</span>
          </button>
        </div>

        {/* Graphics Preset Selector Cards */}
        <div>
          <div className="mb-1.5 flex items-center justify-between text-[11px] font-semibold text-[#C8AA6E]">
            <span className="inline-flex items-center gap-1.5">
              <Cpu className="h-3.5 w-3.5" aria-hidden="true" />
              Hardware Render Profile
            </span>
            <span className="font-mono text-[10px] text-[#A09B8C]">
              {server.shortCode} · {mainExe.executableName}
            </span>
          </div>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            {PRESET_CARDS.map((card) => {
              const active = rootDraft.graphics.GraphicsPreset === card.id;
              return (
                <button
                  key={card.id}
                  type="button"
                  aria-pressed={active}
                  onClick={() => setRootDraft((prev) => applyGraphicsPreset(prev, card.id))}
                  className={`art-chip relative px-3.5 py-2 text-left focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0AC8B9] ${
                    active ? 'art-chip-active' : ''
                  }`}
                >
                  <div className="relative z-10 flex items-center justify-between">
                    <span className="font-display text-xs font-bold text-[#F0E6D2]">
                      {card.title}
                    </span>
                    {active && <Check className="h-3.5 w-3.5 text-[#0AC8B9]" aria-hidden="true" />}
                  </div>
                  <div className={`relative z-10 mt-0.5 truncate font-mono text-[9.5px] ${card.accent}`}>
                    {card.spec}
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {/* Display, Window Mode & Frame Rate */}
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
          <div className="glow-border-sm relative space-y-2 overflow-hidden rounded-xl bg-gradient-to-b from-[#081529] to-[#050D1A] p-3">
            <div className="relative z-10 flex items-center gap-1.5 text-[11px] font-semibold text-[#F0E6D2]">
              <Monitor className="h-3.5 w-3.5 text-[#0AC8B9]" aria-hidden="true" />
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
                      active ? 'art-chip-active text-[#F0E6D2]' : 'text-[#A09B8C] hover:text-[#F0E6D2]'
                    }`}
                  >
                    {label}
                  </button>
                );
              })}
            </div>

            <div className="grid grid-cols-2 gap-2">
              <div>
                <label htmlFor="gaming-cfg-res" className="mb-1 block text-[10px] text-[#A09B8C]">
                  Resolution
                </label>
                <select
                  id="gaming-cfg-res"
                  value={draft.resolution}
                  onChange={(e) =>
                    setDraft((p) => ({ ...p, resolution: e.target.value as ResolutionPreset }))
                  }
                  className="glow-border-input w-full rounded-lg px-2 py-1.5 font-mono text-[11px] text-[#F0E6D2]"
                >
                  {Object.entries(RESOLUTION_PRESETS).map(([k, info]) => (
                    <option key={k} value={k}>
                      {info.label}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label htmlFor="gaming-cfg-lang" className="mb-1 block text-[10px] text-[#A09B8C]">
                  Language
                </label>
                <select
                  id="gaming-cfg-lang"
                  value={draft.language}
                  onChange={(e) =>
                    setDraft((p) => ({ ...p, language: e.target.value as ClientLanguage }))
                  }
                  className="glow-border-input w-full rounded-lg px-2 py-1.5 font-mono text-[11px] text-[#F0E6D2]"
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
          <div className="glow-border-sm relative space-y-2 overflow-hidden rounded-xl bg-gradient-to-b from-[#081529] to-[#050D1A] p-3">
            <div className="relative z-10 flex items-center justify-between text-[11px] font-semibold text-[#F0E6D2]">
              <span className="inline-flex items-center gap-1.5">
                <Sparkles className="h-3.5 w-3.5 text-[#C8AA6E]" aria-hidden="true" />
                Frame Cap &amp; Shaders
              </span>
              <span className="font-mono text-[10px] text-[#0AC8B9]">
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
                      active ? 'art-chip-active text-[#0AC8B9]' : 'text-[#A09B8C] hover:text-[#F0E6D2]'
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
                      on ? 'art-chip-active text-[#F0E6D2]' : 'text-[#A09B8C]'
                    }`}
                  >
                    <span className="truncate">{label}</span>
                    <span className={`font-mono font-bold ${on ? 'text-[#0AC8B9]' : 'text-[#6B7280]'}`}>
                      {on ? 'ON' : 'OFF'}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {/* Audio, Account & Client Root Row */}
        <div className="glow-border-sm relative overflow-hidden rounded-xl bg-gradient-to-b from-[#081529] to-[#050D1A] px-3.5 py-2.5">
          <div className="relative z-10 grid grid-cols-1 gap-2.5 sm:grid-cols-12 sm:items-center">
            <div className="flex items-center gap-1.5 sm:col-span-6">
              <button
                type="button"
                aria-pressed={draft.soundEnabled}
                onClick={() => setDraft((p) => ({ ...p, soundEnabled: !p.soundEnabled }))}
                className={`art-chip relative inline-flex items-center gap-1 px-2.5 py-1 text-[10px] font-semibold ${
                  draft.soundEnabled ? 'art-chip-active text-[#F0E6D2]' : 'text-[#A09B8C]'
                }`}
              >
                {draft.soundEnabled ? (
                  <Volume2 className="h-3 w-3 text-[#0AC8B9]" aria-hidden="true" />
                ) : (
                  <VolumeX className="h-3 w-3 text-[#6B7280]" aria-hidden="true" />
                )}
                <span>SFX</span>
              </button>
              <button
                type="button"
                aria-pressed={draft.musicEnabled}
                onClick={() => setDraft((p) => ({ ...p, musicEnabled: !p.musicEnabled }))}
                className={`art-chip relative inline-flex items-center gap-1 px-2.5 py-1 text-[10px] font-semibold ${
                  draft.musicEnabled ? 'art-chip-active text-[#F0E6D2]' : 'text-[#A09B8C]'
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
                  className="w-full accent-[#C8AA6E]"
                />
                <span className="w-5 text-right font-mono text-[10px] text-[#C8AA6E]">
                  {draft.volumeLevel}
                </span>
              </div>
            </div>

            <div className="flex items-center gap-2 sm:col-span-6">
              <label htmlFor="gaming-cfg-account" className="shrink-0 text-[10px] text-[#A09B8C]">
                Commander ID
              </label>
              <input
                id="gaming-cfg-account"
                type="text"
                maxLength={14}
                value={draft.rememberAccount}
                onChange={(e) => setDraft((p) => ({ ...p, rememberAccount: e.target.value }))}
                placeholder="DARK_KNIGHT_99"
                className="glow-border-input min-w-0 flex-1 rounded-lg px-2.5 py-1 font-mono text-[11px] text-[#F0E6D2]"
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
          className="gaming-btn-secondary inline-flex items-center gap-1.5 px-5 py-1.5 text-[11px] font-semibold text-[#A09B8C] hover:text-[#F0E6D2]"
        >
          <ArtisticButtonFlourish variant="plaque" />
          <RotateCcw className="h-3 w-3" aria-hidden="true" />
          <span>Reset Defaults</span>
        </button>

        <div className="flex items-center gap-2">
          {savedFeedback && (
            <span role="status" className="font-mono text-[11px] font-semibold text-emerald-400">
              Saved!
            </span>
          )}
          <button
            type="button"
            onClick={onBackHome}
            className="gaming-btn-secondary px-5 py-1.5 text-[11px] font-semibold text-[#F0E6D2]"
          >
            <ArtisticButtonFlourish variant="plaque" />
            <span>Back to Home</span>
          </button>
          <button
            type="button"
            onClick={handleApply}
            data-testid="gaming-config-save"
            className="gaming-btn-gold inline-flex items-center gap-1.5 px-5 py-1.5 font-display text-[11px] font-bold tracking-wider uppercase text-[#010A13]"
          >
            <ArtisticButtonFlourish variant="plaque" tone="gold" />
            <Check className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Save &amp; Apply</span>
          </button>
        </div>
      </div>
    </div>
  );
};
