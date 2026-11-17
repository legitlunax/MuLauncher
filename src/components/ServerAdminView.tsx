import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  Archive,
  CheckCircle2,
  Download,
  FileText,
  Globe,
  Plus,
  Save,
  Send,
  Swords,
  Trash2,
  UploadCloud,
  X,
} from 'lucide-react';
import {
  apiDownloadFile,
  apiDownloadHref,
  apiFetch,
  getStoredAdminKey,
  isPhpFallbackActive,
  mapApiPathToPhpQuery,
  resolveApiUrl,
} from '../lib/apiBase';
import {
  CASTLE_SIEGE_DAY_NAMES,
  CASTLE_SIEGE_STATE_LABELS,
  type CastleSiegeConfig,
  computeCastleSiegeSchedule,
  createDefaultCastleSiegeConfig,
  parseCastleSiegeEventDat,
  serializeCastleSiegeEventDat,
} from '../lib/castleSiege';
import { formatBytes } from '../lib/crc32';
import { resolveServerLinks } from '../lib/launcherIni';
import { DiscordIcon } from './launcher/DiscordIcon';
import { getActiveServer } from '../lib/seedState';
import {
  normalizeServerCardColor,
  resolveServerColorTheme,
  SERVER_COLOR_PRESETS,
} from '../lib/serverColors';
import type {
  ConnectServerProbeResult,
  DiscordConfig,
  FullClientZipPackage,
  ServerConfig,
  WebServerState,
} from '../lib/types';
import { AdminServerSwitcher } from './AdminServerSwitcher';
import { AdminNetworkAndIsolationBar } from './admin/AdminNetworkAndIsolationBar';
import { AdminRealmsSection } from './admin/AdminRealmsSection';
import { AdminNewsSection } from './admin/AdminNewsSection';
import { AdminBackupSection } from './admin/AdminBackupSection';

type AdminFocusFilter = 'all' | 'identity' | 'realms' | 'news' | 'backup';

const HERO_ASSET_OPTIONS = [
  'hero_seasonx.jpg',
  'hero_99b.jpg',
  'hero_s6.jpg',
  'siege.jpg',
  'crest.jpg',
  'bg_castles.png',
  'bg_image_launcher_d0058289.jpg',
];

interface ServerAdminViewProps {
  state: WebServerState;
  selectedServerId: string;
  onSelectServer: (id: string) => void;
  onStateChange: (next: WebServerState) => void;
}

export const ServerAdminView: React.FC<ServerAdminViewProps> = ({
  state,
  selectedServerId,
  onSelectServer,
  onStateChange,
}) => {
  const srv = getActiveServer(state, selectedServerId);
  const srvIndex = Math.max(
    0,
    state.servers.findIndex((item) => item.id === srv.id)
  );

  const [configDraft, setConfigDraft] = useState<ServerConfig>(srv.config);
  const [shortCodeDraft, setShortCodeDraft] = useState<string>(srv.shortCode);
  const [heroAssetDraft, setHeroAssetDraft] = useState<string>(srv.heroAssetName);
  const [cardColorDraft, setCardColorDraft] = useState<string>(() =>
    normalizeServerCardColor(srv.cardColor, srvIndex)
  );
  const [sectionFilter, setSectionFilter] = useState<AdminFocusFilter>('all');
  const [zipDraft, setZipDraft] = useState<FullClientZipPackage & { defaultInstallDir: string }>({
    ...srv.fullClientZip,
    defaultInstallDir: srv.defaultInstallDir,
  });
  const [discordDraft, setDiscordDraft] = useState<DiscordConfig>(srv.discord);
  const [siegeDraft, setSiegeDraft] = useState<CastleSiegeConfig>(
    srv.castleSiege ?? createDefaultCastleSiegeConfig()
  );
  const [rawEventDat, setRawEventDat] = useState<string>(() =>
    serializeCastleSiegeEventDat(srv.castleSiege)
  );
  const [savingConfig, setSavingConfig] = useState(false);
  const [savingDiscord, setSavingDiscord] = useState(false);
  const [savingSiege, setSavingSiege] = useState(false);
  const [probingConnectServer, setProbingConnectServer] = useState(false);
  const [probeResult, setProbeResult] = useState<ConnectServerProbeResult | null>(null);
  const [discordFeedback, setDiscordFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(
    null
  );
  const [siegeFeedback, setSiegeFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(
    null
  );
  const [inboundAuthor, setInboundAuthor] = useState('DiscordMod');
  const [inboundText, setInboundText] = useState('');
  const [configFeedback, setConfigFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(
    null
  );

  const [zipUploading, setZipUploading] = useState(false);
  const [zipUploadPct, setZipUploadPct] = useState(0);
  const [zipUploadBytes, setZipUploadBytes] = useState<{ loaded: number; total: number } | null>(null);
  const [zipFeedback, setZipFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [zipDragOver, setZipDragOver] = useState(false);
  const zipXhrRef = useRef<XMLHttpRequest | null>(null);
  const zipFileInputRef = useRef<HTMLInputElement | null>(null);
  const eventDatInputRef = useRef<HTMLInputElement | null>(null);

  const [newSrvName, setNewSrvName] = useState('');
  const [newSrvCode, setNewSrvCode] = useState('');
  const [newSrvSeason, setNewSrvSeason] = useState('');
  const [newSrvHost, setNewSrvHost] = useState('');

  // Reset per-server transient banners ONLY when switching selected server
  useEffect(() => {
    setConfigFeedback(null);
    setDiscordFeedback(null);
    setZipFeedback(null);
    setSiegeFeedback(null);
    setProbeResult(null);
  }, [srv.id]);

  // Keep form drafts synchronized with latest server state
  useEffect(() => {
    setConfigDraft(srv.config);
    setShortCodeDraft(srv.shortCode);
    setHeroAssetDraft(srv.heroAssetName);
    setCardColorDraft(normalizeServerCardColor(srv.cardColor, srvIndex));
    setZipDraft({ ...srv.fullClientZip, defaultInstallDir: srv.defaultInstallDir });
    setDiscordDraft(srv.discord);
    const cs = srv.castleSiege ?? createDefaultCastleSiegeConfig();
    setSiegeDraft(cs);
    setRawEventDat(serializeCastleSiegeEventDat(cs));
  }, [
    srv.id,
    srv.shortCode,
    srv.heroAssetName,
    srv.cardColor,
    srvIndex,
    srv.config,
    srv.fullClientZip,
    srv.defaultInstallDir,
    srv.discord,
    srv.castleSiege,
  ]);

  const liveSiegePreview = useMemo(() => computeCastleSiegeSchedule(siegeDraft), [siegeDraft]);
  const activeColorTheme = useMemo(
    () => resolveServerColorTheme(cardColorDraft, srvIndex),
    [cardColorDraft, srvIndex]
  );

  const handleSaveConfig = async (e: React.FormEvent) => {
    e.preventDefault();
    setConfigFeedback(null);
    setSavingConfig(true);
    try {
      const res1 = await apiFetch(`/api/admin/servers/${srv.id}/config`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...configDraft,
          shortCode: shortCodeDraft.trim() || srv.shortCode,
          heroAssetName: heroAssetDraft.trim() || srv.heroAssetName,
          cardColor: normalizeServerCardColor(cardColorDraft, srvIndex),
        }),
      });
      const data1 = await res1.json();
      if (!res1.ok) {
        setConfigFeedback({ type: 'err', text: data1.error || 'Failed to save server config.' });
        return;
      }

      const res2 = await apiFetch(`/api/admin/servers/${srv.id}/full-client-zip`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(zipDraft),
      });
      const finalState = res2.ok ? await res2.json() : data1;
      onStateChange(finalState as WebServerState);
      setConfigFeedback({
        type: 'ok',
        text: `Saved ${configDraft.serverName} WebServer, .zip package, and launcher.ini defaults.`,
      });
    } catch (err) {
      setConfigFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Network error',
      });
    } finally {
      setSavingConfig(false);
    }
  };

  const handleProbeConnectServer = async () => {
    setProbingConnectServer(true);
    try {
      const res = await apiFetch(`/api/admin/servers/${encodeURIComponent(srv.id)}/probe`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          host: configDraft.connectServerHost,
          port: configDraft.connectServerPort,
        }),
      });
      const data = await res.json();
      if (data.connectServer) {
        setProbeResult(data.connectServer as ConnectServerProbeResult);
      } else {
        setProbeResult({
          host: configDraft.connectServerHost,
          port: configDraft.connectServerPort,
          online: false,
          latencyMs: null,
          error: data.error || `HTTP ${res.status}`,
          checkedAt: new Date().toISOString(),
        });
      }
    } catch (err) {
      setProbeResult({
        host: configDraft.connectServerHost,
        port: configDraft.connectServerPort,
        online: false,
        latencyMs: null,
        error: err instanceof Error ? err.message : 'Probe request failed',
        checkedAt: new Date().toISOString(),
      });
    } finally {
      setProbingConnectServer(false);
    }
  };

  const handleAddServer = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newSrvName.trim()) return;
    const res = await apiFetch('/api/admin/servers', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        serverName: newSrvName.trim(),
        shortCode: newSrvCode.trim() || 'Custom',
        seasonLabel: newSrvSeason.trim() || 'Season Custom',
        connectServerHost: newSrvHost.trim() || 'cs.aethelgardmu.net',
      }),
    });
    if (res.ok) {
      const next = (await res.json()) as WebServerState;
      onStateChange(next);
      onSelectServer(next.activeServerId);
      setNewSrvName('');
      setNewSrvCode('');
      setNewSrvSeason('');
      setNewSrvHost('');
    }
  };

  const handleDeleteServer = async (id: string) => {
    const res = await apiFetch(`/api/admin/servers/${id}`, { method: 'DELETE' });
    if (res.ok) {
      const next = (await res.json()) as WebServerState;
      onStateChange(next);
      onSelectServer(next.activeServerId);
    }
  };



  const handleApplyXamppPreset = () => {
    setConfigDraft((p) => ({
      ...p,
      launcherWebHost: '127.0.0.1',
      launcherWebPort: 80,
      launcherWebProtocol: 'http',
      launcherWebBasePath: p.launcherWebBasePath?.trim() || '/mu-launcher',
      webServerMode: 'xampp',
    }));
  };

  const handleSaveDiscord = async (e: React.FormEvent) => {
    e.preventDefault();
    setDiscordFeedback(null);
    setSavingDiscord(true);
    try {
      const res = await apiFetch(`/api/admin/servers/${srv.id}/discord`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(discordDraft),
      });
      const data = await res.json();
      if (!res.ok) {
        setDiscordFeedback({ type: 'err', text: data.error || 'Failed to save Discord config.' });
        return;
      }
      onStateChange(data as WebServerState);
      setDiscordFeedback({
        type: 'ok',
        text: `Saved Discord integration for ${srv.shortCode}.`,
      });
    } catch (err) {
      setDiscordFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Network error',
      });
    } finally {
      setSavingDiscord(false);
    }
  };

  const handleTestDiscordWebhook = async () => {
    setDiscordFeedback(null);
    const res = await apiFetch(`/api/admin/servers/${srv.id}/discord/test`, { method: 'POST' });
    const data = await res.json();
    if (!res.ok) {
      setDiscordFeedback({ type: 'err', text: data.error || 'Webhook test failed.' });
      return;
    }
    if (data.state) onStateChange(data.state as WebServerState);
    setDiscordFeedback({ type: 'ok', text: 'Discord Webhook ping sent and logged to Game Chat.' });
  };

  const handleRelayDiscordInbound = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!inboundText.trim()) return;
    const res = await apiFetch(`/api/servers/${srv.id}/discord/inbound`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        author: inboundAuthor.trim() || 'DiscordUser',
        text: inboundText.trim(),
      }),
    });
    if (res.ok) {
      const chatData = await res.json();
      onStateChange({
        ...state,
        servers: state.servers.map((item) =>
          item.id === srv.id ? { ...item, chatMessages: chatData.messages } : item
        ),
      });
      setInboundText('');
      setDiscordFeedback({ type: 'ok', text: 'Relayed Discord message into the 30-message Game Chat.' });
    }
  };

  const handleUploadClientZipFile = (file: File | null | undefined) => {
    if (!file) return;
    setZipFeedback(null);
    const apiPath = `/api/admin/servers/${encodeURIComponent(srv.id)}/client-package-upload?filename=${encodeURIComponent(file.name)}`;
    const targetUrl = isPhpFallbackActive()
      ? mapApiPathToPhpQuery(apiPath)
      : resolveApiUrl(apiPath);

    const xhr = new XMLHttpRequest();
    zipXhrRef.current = xhr;
    setZipUploading(true);
    setZipUploadPct(0);
    setZipUploadBytes({ loaded: 0, total: file.size });

    xhr.upload.onprogress = (ev) => {
      if (ev.lengthComputable && ev.total > 0) {
        setZipUploadPct(Math.min(100, Math.round((ev.loaded / ev.total) * 100)));
        setZipUploadBytes({ loaded: ev.loaded, total: ev.total });
      }
    };

    xhr.onload = () => {
      setZipUploading(false);
      zipXhrRef.current = null;
      if (zipFileInputRef.current) zipFileInputRef.current.value = '';
      try {
        const parsed = JSON.parse(xhr.responseText || '{}');
        if (xhr.status >= 200 && xhr.status < 300 && parsed.state) {
          onStateChange(parsed.state as WebServerState);
          const uploadedName = parsed.entry?.uploadedFileName || file.name;
          setZipFeedback({
            type: 'ok',
            text: `Uploaded ${uploadedName} (${formatBytes(parsed.entry?.uploadedSizeBytes ?? file.size)}) · CRC32 ${parsed.entry?.uploadedCrc32 ?? ''}`,
          });
        } else {
          setZipFeedback({
            type: 'err',
            text: parsed.error || `Client .zip upload failed (HTTP ${xhr.status}).`,
          });
        }
      } catch {
        setZipFeedback({
          type: 'err',
          text: `Client .zip upload failed (HTTP ${xhr.status}).`,
        });
      }
    };

    xhr.onerror = () => {
      setZipUploading(false);
      zipXhrRef.current = null;
      if (zipFileInputRef.current) zipFileInputRef.current.value = '';
      setZipFeedback({ type: 'err', text: 'Network error while streaming client .zip archive.' });
    };

    xhr.onabort = () => {
      setZipUploading(false);
      zipXhrRef.current = null;
      if (zipFileInputRef.current) zipFileInputRef.current.value = '';
      setZipFeedback({ type: 'err', text: 'Client .zip upload cancelled.' });
    };

    xhr.open('POST', targetUrl, true);
    xhr.setRequestHeader('Content-Type', 'application/octet-stream');
    xhr.setRequestHeader('X-File-Name', file.name);
    const adminKey = getStoredAdminKey();
    if (adminKey) {
      xhr.setRequestHeader('X-Admin-Key', adminKey);
    }
    xhr.send(file);
  };

  const handleCancelClientZipUpload = () => {
    if (zipXhrRef.current) {
      zipXhrRef.current.abort();
    }
  };

  const handleDeleteUploadedClientZip = async () => {
    setZipFeedback(null);
    try {
      const res = await apiFetch(`/api/admin/servers/${encodeURIComponent(srv.id)}/client-package-upload`, {
        method: 'DELETE',
      });
      const data = await res.json();
      if (!res.ok) {
        setZipFeedback({ type: 'err', text: data.error || 'Failed to remove uploaded .zip archive.' });
        return;
      }
      if (data.state) onStateChange(data.state as WebServerState);
      setZipFeedback({
        type: 'ok',
        text: `Removed hosted .zip for ${srv.shortCode}; reverted to dynamic package synthesis.`,
      });
    } catch (err) {
      setZipFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Network error removing client .zip.',
      });
    }
  };

  const updateSiegeField = <K extends keyof CastleSiegeConfig>(
    key: K,
    val: CastleSiegeConfig[K]
  ) => {
    setSiegeDraft((prev) => {
      const next = { ...prev, [key]: val };
      setRawEventDat(serializeCastleSiegeEventDat(next));
      return next;
    });
  };

  const handleApplyRawEventDat = () => {
    const parsed = parseCastleSiegeEventDat(rawEventDat, siegeDraft);
    setSiegeDraft(parsed);
    setRawEventDat(serializeCastleSiegeEventDat(parsed));
    setSiegeFeedback({
      type: 'ok',
      text: 'Parsed Event.dat lines into fields below. Click Save Castle Siege to persist.',
    });
  };

  const handleImportEventDatFile = async (file: File | null | undefined) => {
    if (!file) return;
    const text = await file.text();
    const parsed = parseCastleSiegeEventDat(text, siegeDraft);
    setSiegeDraft(parsed);
    setRawEventDat(serializeCastleSiegeEventDat(parsed));
    setSiegeFeedback({
      type: 'ok',
      text: `Loaded ${file.name}. Click Save Castle Siege to publish to launcher.`,
    });
    if (eventDatInputRef.current) eventDatInputRef.current.value = '';
  };

  const handleSaveCastleSiege = async (e: React.FormEvent) => {
    e.preventDefault();
    setSiegeFeedback(null);
    setSavingSiege(true);
    try {
      const res = await apiFetch(`/api/admin/servers/${encodeURIComponent(srv.id)}/castle-siege`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(siegeDraft),
      });
      const data = await res.json();
      if (!res.ok) {
        setSiegeFeedback({ type: 'err', text: data.error || 'Failed to save Castle Siege config.' });
        return;
      }
      if (data.state) onStateChange(data.state as WebServerState);
      setSiegeFeedback({
        type: 'ok',
        text: `Saved Castle Siege Event.dat schedule for ${srv.shortCode}.`,
      });
    } catch (err) {
      setSiegeFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Network error saving Castle Siege.',
      });
    } finally {
      setSavingSiege(false);
    }
  };

  return (
    <div className="mx-auto max-w-[1440px] px-4 py-6 sm:px-6 space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-[#1E2837] pb-5">
        <div>
          <h1 className="font-display text-2xl font-bold text-[#F0E6D2]">
            Multi-Server &amp; .zip Package Administration
          </h1>
          <p className="mt-1 text-sm text-[#A09B8C]">
            Configure multiple MuOnline servers (Season X, 99b, Season 6), each server&apos;s full client <span className="font-mono text-[#0AC8B9]">.zip</span> installer package, <span className="font-mono text-[#F0E6D2]">launcher.ini</span>, realms, and notices.
          </p>
        </div>

        {state.servers.length > 1 && (
          <button
            type="button"
            onClick={() => handleDeleteServer(srv.id)}
            className="inline-flex items-center gap-1.5 rounded-sm border border-red-900/60 bg-red-950/30 px-3 py-2 text-xs font-medium text-red-300 hover:bg-red-950/60"
          >
            <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
            Remove {srv.shortCode}
          </button>
        )}
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <AdminServerSwitcher
          servers={state.servers}
          selectedServerId={srv.id}
          onSelect={onSelectServer}
        />

        <div
          role="tablist"
          aria-label="Admin Section Filter"
          className="flex flex-wrap items-center gap-1 rounded-sm border border-[#1E2837] bg-[#091428] p-1"
        >
          {(
            [
              { id: 'all', label: 'All Settings' },
              { id: 'identity', label: 'Server & Links' },
              { id: 'realms', label: 'Realms & Siege' },
              { id: 'news', label: 'Discord & News' },
              { id: 'backup', label: 'Data Backup' },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={sectionFilter === tab.id}
              onClick={() => setSectionFilter(tab.id)}
              className={`rounded-sm px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                sectionFilter === tab.id
                  ? 'bg-[#C8AA6E] text-[#062E6F] font-semibold'
                  : 'text-[#A09B8C] hover:text-[#F0E6D2]'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {(sectionFilter === 'all' || sectionFilter === 'identity') && (
        <AdminNetworkAndIsolationBar state={state} onStateChange={onStateChange} />
      )}

      {configFeedback && (
        <div
          role={configFeedback.type === 'err' ? 'alert' : 'status'}
          className={`flex items-center gap-2.5 rounded-sm border px-4 py-3 text-xs font-medium ${
            configFeedback.type === 'ok'
              ? 'border-[#0AC8B9]/50 bg-[#0AC8B9]/10 text-[#F0E6D2]'
              : 'border-red-900/60 bg-red-950/40 text-red-200'
          }`}
        >
          {configFeedback.type === 'ok' ? (
            <CheckCircle2 className="h-4 w-4 shrink-0 text-[#0AC8B9]" aria-hidden="true" />
          ) : (
            <AlertTriangle className="h-4 w-4 shrink-0 text-red-400" aria-hidden="true" />
          )}
          <span>{configFeedback.text}</span>
        </div>
      )}

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {(sectionFilter === 'all' || sectionFilter === 'identity') && (
        <form
          onSubmit={handleSaveConfig}
          className="space-y-5 rounded-sm border border-[#1E2837] bg-[#091428] p-6 lg:col-span-7"
        >
          <h2 className="font-display text-base font-semibold text-[#F0E6D2]">
            {srv.shortCode} · ConnectServer &amp; Identity
          </h2>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="adm-short-code" className="mb-1.5 block text-xs font-medium text-[#F0E6D2]">
                Short Code Badge
              </label>
              <input
                id="adm-short-code"
                type="text"
                value={shortCodeDraft}
                onChange={(e) => setShortCodeDraft(e.target.value)}
                className="w-full rounded-sm border border-[#1E2837] bg-[#010A13] px-3 py-2 font-mono text-sm text-[#F0E6D2] focus:border-[#C8AA6E] focus:outline-none"
              />
            </div>

            <div>
              <label htmlFor="adm-hero-asset" className="mb-1.5 block text-xs font-medium text-[#F0E6D2]">
                Hero Banner Asset
              </label>
              <select
                id="adm-hero-asset"
                value={heroAssetDraft}
                onChange={(e) => setHeroAssetDraft(e.target.value)}
                className="w-full rounded-sm border border-[#1E2837] bg-[#010A13] px-3 py-2 font-mono text-xs text-[#F0E6D2] focus:border-[#C8AA6E] focus:outline-none"
              >
                {Array.from(new Set([heroAssetDraft, ...HERO_ASSET_OPTIONS])).map((asset) => (
                  <option key={asset} value={asset}>
                    {asset}
                  </option>
                ))}
              </select>
            </div>

            <div className="sm:col-span-2" data-testid="adm-server-color-picker">
              <div className="mb-1.5 flex flex-wrap items-center justify-between gap-2">
                <label className="text-xs font-medium text-[#F0E6D2]">
                  Launcher Server Card Color
                </label>
                <span
                  data-testid="adm-server-color-preview"
                  className="inline-flex items-center gap-1.5 rounded-sm border px-2 py-0.5 font-mono text-[11px] text-[#F0E6D2]"
                  style={{
                    borderColor: activeColorTheme.borderSelected,
                    backgroundColor: activeColorTheme.fillSelected,
                    boxShadow: activeColorTheme.selectedGlow,
                  }}
                >
                  <span
                    aria-hidden="true"
                    className="h-2 w-2 rounded-full"
                    style={{ backgroundColor: activeColorTheme.swatchHex }}
                  />
                  {activeColorTheme.label}
                </span>
              </div>

              <div className="flex flex-wrap items-center gap-2 rounded-sm border border-[#1E2837] bg-[#010A13] p-2.5">
                {SERVER_COLOR_PRESETS.map((preset) => {
                  const isActive =
                    cardColorDraft.toLowerCase() === preset.id.toLowerCase();
                  return (
                    <button
                      key={preset.id}
                      type="button"
                      data-testid={`adm-color-preset-${preset.id}`}
                      aria-label={`Select ${preset.label} color`}
                      aria-pressed={isActive}
                      onClick={() => setCardColorDraft(preset.id)}
                      className={`inline-flex items-center gap-1.5 rounded-sm border px-2.5 py-1 text-[11px] font-medium transition-colors ${
                        isActive
                          ? 'border-white/70 bg-white/10 text-white'
                          : 'border-[#1E2837] bg-[#091428] text-[#C4C6D0] hover:border-white/30 hover:text-white'
                      }`}
                    >
                      <span
                        aria-hidden="true"
                        className="h-2.5 w-2.5 shrink-0 rounded-full"
                        style={{ backgroundColor: preset.swatchHex }}
                      />
                      {preset.label}
                    </button>
                  );
                })}

                <div className="ml-auto flex items-center gap-1.5 border-l border-[#1E2837] pl-2.5">
                  <label
                    htmlFor="adm-custom-color-hex"
                    className="text-[11px] text-[#A09B8C]"
                  >
                    Custom
                  </label>
                  <input
                    id="adm-custom-color-picker"
                    type="color"
                    aria-label="Pick custom server card hex color"
                    value={activeColorTheme.swatchHex}
                    onChange={(e) => setCardColorDraft(e.target.value.toUpperCase())}
                    className="h-7 w-7 cursor-pointer rounded-sm border border-[#1E2837] bg-transparent p-0"
                  />
                  <input
                    id="adm-custom-color-hex"
                    data-testid="adm-custom-color-hex"
                    type="text"
                    value={cardColorDraft}
                    onChange={(e) => setCardColorDraft(e.target.value)}
                    placeholder="gold or #E0B15A"
                    className="w-24 rounded-sm border border-[#1E2837] bg-[#091428] px-2 py-1 font-mono text-[11px] text-[#F0E6D2] focus:border-[#C8AA6E] focus:outline-none"
                  />
                </div>
              </div>
            </div>
            <div>
              <label htmlFor="adm-srv-name" className="mb-1.5 block text-xs font-medium text-[#F0E6D2]">
                Server Name
              </label>
              <input
                id="adm-srv-name"
                type="text"
                value={configDraft.serverName}
                onChange={(e) => setConfigDraft((p) => ({ ...p, serverName: e.target.value }))}
                className="w-full rounded-sm border border-[#1E2837] bg-[#010A13] px-3 py-2 text-sm text-[#F0E6D2] focus:border-[#C8AA6E] focus:outline-none"
              />
            </div>

            <div>
              <label htmlFor="adm-season" className="mb-1.5 block text-xs font-medium text-[#F0E6D2]">
                Season / Version Label
              </label>
              <input
                id="adm-season"
                type="text"
                value={configDraft.seasonLabel}
                onChange={(e) => setConfigDraft((p) => ({ ...p, seasonLabel: e.target.value }))}
                className="w-full rounded-sm border border-[#1E2837] bg-[#010A13] px-3 py-2 text-sm text-[#F0E6D2] focus:border-[#C8AA6E] focus:outline-none"
              />
            </div>

            <div>
              <label htmlFor="adm-exp" className="mb-1.5 block text-xs font-medium text-[#F0E6D2]">
                Experience Rate
              </label>
              <input
                id="adm-exp"
                type="text"
                value={configDraft.expRate}
                onChange={(e) => setConfigDraft((p) => ({ ...p, expRate: e.target.value }))}
                className="w-full rounded-sm border border-[#1E2837] bg-[#010A13] px-3 py-2 text-sm text-[#F0E6D2] focus:border-[#C8AA6E] focus:outline-none"
              />
            </div>

            <div>
              <label htmlFor="adm-drop" className="mb-1.5 block text-xs font-medium text-[#F0E6D2]">
                Drop Rate
              </label>
              <input
                id="adm-drop"
                type="text"
                value={configDraft.dropRate}
                onChange={(e) => setConfigDraft((p) => ({ ...p, dropRate: e.target.value }))}
                className="w-full rounded-sm border border-[#1E2837] bg-[#010A13] px-3 py-2 text-sm text-[#F0E6D2] focus:border-[#C8AA6E] focus:outline-none"
              />
            </div>

            <div>
              <label htmlFor="adm-cs-host" className="mb-1.5 block text-xs font-medium text-[#F0E6D2]">
                ConnectServer Host / IP
              </label>
              <input
                id="adm-cs-host"
                type="text"
                value={configDraft.connectServerHost}
                onChange={(e) =>
                  setConfigDraft((p) => ({ ...p, connectServerHost: e.target.value }))
                }
                className="w-full rounded-sm border border-[#1E2837] bg-[#010A13] px-3 py-2 font-mono text-sm text-[#F0E6D2] focus:border-[#C8AA6E] focus:outline-none"
              />
            </div>

            <div>
              <label htmlFor="adm-cs-port" className="mb-1.5 block text-xs font-medium text-[#F0E6D2]">
                ConnectServer Port
              </label>
              <input
                id="adm-cs-port"
                type="number"
                value={configDraft.connectServerPort}
                onChange={(e) =>
                  setConfigDraft((p) => ({
                    ...p,
                    connectServerPort: Number(e.target.value) || 44405,
                  }))
                }
                className="w-full rounded-sm border border-[#1E2837] bg-[#010A13] px-3 py-2 font-mono text-sm tabular-nums text-[#F0E6D2] focus:border-[#C8AA6E] focus:outline-none"
              />
            </div>

            <div className="sm:col-span-2 flex flex-wrap items-center justify-between gap-2 rounded-sm border border-[#1E2837] bg-[#010A13] px-3 py-2">
              <div className="min-w-0 text-xs" data-testid="probe-connectserver-result">
                {probeResult ? (
                  <span
                    className={`inline-flex items-center gap-1.5 font-mono ${
                      probeResult.online ? 'text-[#81C995]' : 'text-[#F28B82]'
                    }`}
                  >
                    <span
                      aria-hidden="true"
                      className={`h-2 w-2 rounded-full ${
                        probeResult.online ? 'bg-[#81C995]' : 'bg-[#F28B82]'
                      }`}
                    />
                    {probeResult.online
                      ? `TCP Reachable · ${probeResult.host}:${probeResult.port} (${probeResult.latencyMs ?? 1}ms)`
                      : `TCP Unreachable · ${probeResult.host}:${probeResult.port}${probeResult.error ? ` (${probeResult.error})` : ''}`}
                  </span>
                ) : (
                  <span className="font-mono text-[#A09B8C]">
                    TCP probe checks real ConnectServer socket availability ({configDraft.connectServerHost}:{configDraft.connectServerPort}).
                  </span>
                )}
              </div>
              <button
                type="button"
                data-testid="probe-connectserver-btn"
                onClick={handleProbeConnectServer}
                disabled={probingConnectServer}
                className="gaming-btn-secondary inline-flex shrink-0 items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-[#A8C7FA] hover:text-white disabled:opacity-60"
              >
                <Activity className="h-3.5 w-3.5" aria-hidden="true" />
                {probingConnectServer ? 'Probing TCP...' : 'Test ConnectServer TCP'}
              </button>
            </div>
          </div>

          {/* Configurable Launcher Button Links (Portal, Discord, Register, Store, Rankings) */}
          <div className="space-y-4 border-t border-[#1E2837] pt-5" data-testid="adm-button-links-section">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Globe className="h-4 w-4 text-[#0AC8B9]" aria-hidden="true" />
                <h3 className="text-sm font-semibold text-[#F0E6D2]">
                  Launcher Button Links ({srv.shortCode})
                </h3>
              </div>
              <span className="text-[11px] text-[#A09B8C]">
                Accepts full https:// URLs or relative paths (e.g. /register)
              </span>
            </div>

            {(() => {
              const previewLinks = resolveServerLinks(configDraft, discordDraft);
              return (
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div>
                    <label htmlFor="adm-link-portal" className="mb-1.5 block text-xs font-medium text-[#F0E6D2]">
                      Portal Button URL
                    </label>
                    <input
                      id="adm-link-portal"
                      type="text"
                      placeholder="https://aethelgardmu.net"
                      value={configDraft.websiteUrl}
                      onChange={(e) =>
                        setConfigDraft((p) => ({ ...p, websiteUrl: e.target.value }))
                      }
                      className="w-full rounded-sm border border-[#1E2837] bg-[#010A13] px-3 py-2 font-mono text-xs text-[#F0E6D2] placeholder:text-[#6B7280] focus:border-[#C8AA6E] focus:outline-none"
                    />
                  </div>

                  <div>
                    <label htmlFor="adm-link-discord" className="mb-1.5 block text-xs font-medium text-[#F0E6D2]">
                      Discord Button URL
                    </label>
                    <input
                      id="adm-link-discord"
                      type="text"
                      placeholder="https://discord.gg/aethelgardmu"
                      value={configDraft.discordUrl}
                      onChange={(e) => {
                        const val = e.target.value;
                        setConfigDraft((p) => ({ ...p, discordUrl: val }));
                        setDiscordDraft((d) => ({ ...d, inviteUrl: val }));
                      }}
                      className="w-full rounded-sm border border-[#1E2837] bg-[#010A13] px-3 py-2 font-mono text-xs text-[#F0E6D2] placeholder:text-[#6B7280] focus:border-[#C8AA6E] focus:outline-none"
                    />
                  </div>

                  <div>
                    <label htmlFor="adm-link-register" className="mb-1.5 block text-xs font-medium text-[#F0E6D2]">
                      Register Button URL
                    </label>
                    <input
                      id="adm-link-register"
                      type="text"
                      placeholder={`${previewLinks.portalUrl}/register`}
                      value={configDraft.registerUrl ?? ''}
                      onChange={(e) =>
                        setConfigDraft((p) => ({ ...p, registerUrl: e.target.value }))
                      }
                      className="w-full rounded-sm border border-[#1E2837] bg-[#010A13] px-3 py-2 font-mono text-xs text-[#F0E6D2] placeholder:text-[#6B7280] focus:border-[#C8AA6E] focus:outline-none"
                    />
                  </div>

                  <div>
                    <label htmlFor="adm-link-store" className="mb-1.5 block text-xs font-medium text-[#F0E6D2]">
                      Store Button URL
                    </label>
                    <input
                      id="adm-link-store"
                      type="text"
                      placeholder={`${previewLinks.portalUrl}/store`}
                      value={configDraft.storeUrl ?? ''}
                      onChange={(e) =>
                        setConfigDraft((p) => ({ ...p, storeUrl: e.target.value }))
                      }
                      className="w-full rounded-sm border border-[#1E2837] bg-[#010A13] px-3 py-2 font-mono text-xs text-[#F0E6D2] placeholder:text-[#6B7280] focus:border-[#C8AA6E] focus:outline-none"
                    />
                  </div>

                  <div className="sm:col-span-2">
                    <label htmlFor="adm-link-rankings" className="mb-1.5 block text-xs font-medium text-[#F0E6D2]">
                      Rankings Button URL
                    </label>
                    <input
                      id="adm-link-rankings"
                      type="text"
                      placeholder={`${previewLinks.portalUrl}/rankings`}
                      value={configDraft.rankingsUrl ?? ''}
                      onChange={(e) =>
                        setConfigDraft((p) => ({ ...p, rankingsUrl: e.target.value }))
                      }
                      className="w-full rounded-sm border border-[#1E2837] bg-[#010A13] px-3 py-2 font-mono text-xs text-[#F0E6D2] placeholder:text-[#6B7280] focus:border-[#C8AA6E] focus:outline-none"
                    />
                  </div>
                </div>
              );
            })()}
          </div>

          {/* Stage 1 Full Client .zip Installer Configuration */}
          <div className="space-y-4 border-t border-[#1E2837] pt-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Archive className="h-4 w-4 text-[#0AC8B9]" aria-hidden="true" />
                <h3 className="text-sm font-semibold text-[#F0E6D2]">
                  Full Client .zip Installer Package (Stage 1)
                </h3>
              </div>
              <a
                href={apiDownloadHref(`/api/servers/${srv.id}/client-package.zip`)}
                download={zipDraft.packageName}
                className="text-xs font-medium text-[#0AC8B9] hover:underline"
              >
                Download {zipDraft.packageName}
              </a>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label htmlFor="adm-zip-name" className="mb-1.5 block text-xs font-medium text-[#F0E6D2]">
                  Client .zip Filename
                </label>
                <input
                  id="adm-zip-name"
                  type="text"
                  value={zipDraft.packageName}
                  onChange={(e) => setZipDraft((p) => ({ ...p, packageName: e.target.value }))}
                  className="w-full rounded-sm border border-[#1E2837] bg-[#010A13] px-3 py-2 font-mono text-xs text-[#F0E6D2]"
                />
              </div>

              <div>
                <label htmlFor="adm-zip-dir" className="mb-1.5 block text-xs font-medium text-[#F0E6D2]">
                  Default Client Install Folder
                </label>
                <input
                  id="adm-zip-dir"
                  type="text"
                  value={zipDraft.defaultInstallDir}
                  onChange={(e) => setZipDraft((p) => ({ ...p, defaultInstallDir: e.target.value }))}
                  className="w-full rounded-sm border border-[#1E2837] bg-[#010A13] px-3 py-2 font-mono text-xs text-[#F0E6D2]"
                />
              </div>

              <div className="sm:col-span-2">
                <label htmlFor="adm-zip-url" className="mb-1.5 block text-xs font-medium text-[#F0E6D2]">
                  Custom Full Client .zip CDN URL (Optional)
                </label>
                <input
                  id="adm-zip-url"
                  type="text"
                  placeholder={`Auto-hosted at /api/servers/${srv.id}/client-package.zip`}
                  value={zipDraft.archiveUrl}
                  onChange={(e) => setZipDraft((p) => ({ ...p, archiveUrl: e.target.value }))}
                  className="w-full rounded-sm border border-[#1E2837] bg-[#010A13] px-3 py-2 font-mono text-xs text-[#F0E6D2] placeholder:text-[#6B7280]"
                />
              </div>

              {/* Per-server Full Client .zip Uploader & Hosted Archive Card */}
              <div className="sm:col-span-2 rounded-sm border border-[#1E2837] bg-[#010A13] p-3.5 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span
                      data-testid="client-zip-source-badge"
                      className={`rounded px-2 py-0.5 font-mono text-[10px] font-bold uppercase ${
                        srv.fullClientZip.uploadedFileName
                          ? 'border border-[#0AC8B9]/40 bg-[#0AC8B9]/15 text-[#0AC8B9]'
                          : 'border border-[#44474F] bg-[#181B20] text-[#A09B8C]'
                      }`}
                    >
                      {srv.fullClientZip.uploadedFileName
                        ? 'Hosted Uploaded .zip'
                        : 'Dynamic Fallback .zip'}
                    </span>
                    <span className="font-mono text-[11px] text-[#A09B8C]">
                      clients/{srv.id}/
                    </span>
                  </div>

                  {srv.fullClientZip.uploadedFileName && (
                    <button
                      type="button"
                      data-testid="remove-client-zip-btn"
                      onClick={handleDeleteUploadedClientZip}
                      className="inline-flex items-center gap-1 rounded border border-red-900/60 bg-red-950/35 px-2.5 py-1 text-[11px] font-medium text-red-300 hover:bg-red-950/60"
                    >
                      <Trash2 className="h-3 w-3" aria-hidden="true" />
                      Remove Uploaded .zip
                    </button>
                  )}
                </div>

                {srv.fullClientZip.uploadedFileName && (
                  <div className="flex flex-wrap items-center gap-x-4 gap-y-1 font-mono text-[11px] text-[#E3E2E6]">
                    <span>File: {srv.fullClientZip.uploadedFileName}</span>
                    <span>
                      Size: {formatBytes(srv.fullClientZip.uploadedSizeBytes ?? 0)}
                    </span>
                    {srv.fullClientZip.uploadedCrc32 && (
                      <span className="text-[#0AC8B9]">
                        CRC32: {srv.fullClientZip.uploadedCrc32}
                      </span>
                    )}
                  </div>
                )}

                {zipFeedback && (
                  <div
                    role={zipFeedback.type === 'err' ? 'alert' : 'status'}
                    className={`rounded border px-3 py-2 text-xs ${
                      zipFeedback.type === 'ok'
                        ? 'border-[#0AC8B9]/45 bg-[#0AC8B9]/10 text-[#E3E2E6]'
                        : 'border-red-900/60 bg-red-950/40 text-red-200'
                    }`}
                  >
                    {zipFeedback.text}
                  </div>
                )}

                <div
                  data-testid="upload-client-zip-zone"
                  onDragOver={(e) => {
                    e.preventDefault();
                    setZipDragOver(true);
                  }}
                  onDragLeave={() => setZipDragOver(false)}
                  onDrop={(e) => {
                    e.preventDefault();
                    setZipDragOver(false);
                    const dropped = e.dataTransfer.files?.[0];
                    if (dropped) handleUploadClientZipFile(dropped);
                  }}
                  className={`flex flex-col items-center justify-between gap-2.5 rounded border border-dashed px-4 py-3 text-center transition-colors sm:flex-row sm:text-left ${
                    zipDragOver
                      ? 'border-[#0AC8B9] bg-[#0AC8B9]/10'
                      : 'border-[#2D3646] bg-[#091428]/60'
                  }`}
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <UploadCloud className="h-5 w-5 shrink-0 text-[#0AC8B9]" aria-hidden="true" />
                    <div className="min-w-0">
                      <div className="text-xs font-medium text-[#F0E6D2]">
                        Upload {srv.shortCode} Full Client <span className="font-mono text-[#0AC8B9]">client.zip</span>
                      </div>
                      <div className="text-[11px] text-[#A09B8C]">
                        Drop a real compressed .zip archive or choose from disk (streamed directly to disk)
                      </div>
                    </div>
                  </div>

                  <div className="flex shrink-0 items-center gap-2">
                    <input
                      ref={zipFileInputRef}
                      data-testid="upload-client-zip-input"
                      type="file"
                      accept=".zip,application/zip"
                      onChange={(e) => handleUploadClientZipFile(e.target.files?.[0])}
                      className="sr-only"
                      id="adm-upload-client-zip-input"
                    />
                    <label
                      htmlFor="adm-upload-client-zip-input"
                      className="gaming-btn-secondary cursor-pointer inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-[#A8C7FA] hover:text-white"
                    >
                      <UploadCloud className="h-3.5 w-3.5" aria-hidden="true" />
                      Choose .zip
                    </label>
                    {zipUploading && (
                      <button
                        type="button"
                        onClick={handleCancelClientZipUpload}
                        className="inline-flex items-center gap-1 rounded border border-red-900/60 bg-red-950/40 px-2.5 py-1.5 text-xs text-red-200 hover:bg-red-950/70"
                      >
                        <X className="h-3.5 w-3.5" aria-hidden="true" />
                        Cancel
                      </button>
                    )}
                  </div>
                </div>

                {zipUploading && (
                  <div className="space-y-1">
                    <div className="flex items-center justify-between font-mono text-[11px] text-[#0AC8B9]">
                      <span>Uploading archive to clients/{srv.id}/...</span>
                      <span>
                        {zipUploadPct}%{' '}
                        {zipUploadBytes
                          ? `(${formatBytes(zipUploadBytes.loaded)} / ${formatBytes(zipUploadBytes.total)})`
                          : ''}
                      </span>
                    </div>
                    <div className="h-1.5 w-full overflow-hidden rounded-full bg-[#1E2837]">
                      <div
                        className="h-full bg-[#0AC8B9] transition-all duration-150"
                        style={{ width: `${zipUploadPct}%` }}
                      />
                    </div>
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* Client launcher.ini, XAMPP & Data/launcher Configuration */}
          <div className="space-y-4 border-t border-[#1E2837] pt-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-sm font-semibold text-[#F0E6D2]">
                Client launcher.ini &amp; XAMPP Apache/PHP Settings
              </h3>
              <div className="flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  onClick={handleApplyXamppPreset}
                  className="text-xs font-medium text-[#0AC8B9] hover:underline"
                >
                  Apply XAMPP Localhost Preset
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const safeName =
                      state.networkName.replace(/[^a-z0-9]+/gi, '-').replace(/^-|-$/g, '') ||
                      'MuOnline';
                    void apiDownloadFile('/api/export-xampp-package', `${safeName}-XAMPP-htdocs.zip`).catch(
                      (err) => {
                        setConfigFeedback({
                          type: 'err',
                          text: err instanceof Error ? err.message : 'Unable to export XAMPP zip.',
                        });
                      }
                    );
                  }}
                  className="inline-flex items-center gap-1 text-xs font-medium text-[#0AC8B9] hover:underline"
                >
                  <Download className="h-3 w-3" aria-hidden="true" />
                  XAMPP htdocs (.zip)
                </button>
                <a
                  href={apiDownloadHref(`/api/launcher.ini?serverId=${encodeURIComponent(srv.id)}`)}
                  download="launcher.ini"
                  className="text-xs font-medium text-[#C8AA6E] hover:underline"
                >
                  launcher.ini
                </a>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-6">
              <div className="sm:col-span-2">
                <label htmlFor="adm-ini-host" className="mb-1.5 block text-xs font-medium text-[#F0E6D2]">
                  WebServer IP / Domain
                </label>
                <input
                  id="adm-ini-host"
                  type="text"
                  placeholder="Auto or 127.0.0.1"
                  value={configDraft.launcherWebHost}
                  onChange={(e) =>
                    setConfigDraft((p) => ({ ...p, launcherWebHost: e.target.value }))
                  }
                  className="w-full rounded-sm border border-[#1E2837] bg-[#010A13] px-3 py-2 font-mono text-xs text-[#F0E6D2] placeholder:text-[#6B7280]"
                />
              </div>

              <div>
                <label htmlFor="adm-ini-port" className="mb-1.5 block text-xs font-medium text-[#F0E6D2]">
                  Port
                </label>
                <input
                  id="adm-ini-port"
                  type="number"
                  value={configDraft.launcherWebPort}
                  onChange={(e) =>
                    setConfigDraft((p) => ({
                      ...p,
                      launcherWebPort: Number(e.target.value) || 80,
                    }))
                  }
                  className="w-full rounded-sm border border-[#1E2837] bg-[#010A13] px-3 py-2 font-mono text-xs tabular-nums text-[#F0E6D2]"
                />
              </div>

              <div>
                <label htmlFor="adm-ini-proto" className="mb-1.5 block text-xs font-medium text-[#F0E6D2]">
                  Protocol
                </label>
                <select
                  id="adm-ini-proto"
                  value={configDraft.launcherWebProtocol}
                  onChange={(e) =>
                    setConfigDraft((p) => ({
                      ...p,
                      launcherWebProtocol: e.target.value as 'http' | 'https',
                    }))
                  }
                  className="w-full rounded-sm border border-[#1E2837] bg-[#010A13] px-3 py-2 font-mono text-xs text-[#F0E6D2]"
                >
                  <option value="https">https</option>
                  <option value="http">http</option>
                </select>
              </div>

              <div>
                <label htmlFor="adm-ini-basepath" className="mb-1.5 block text-xs font-medium text-[#F0E6D2]">
                  XAMPP Subfolder
                </label>
                <input
                  id="adm-ini-basepath"
                  type="text"
                  placeholder="/mu-launcher"
                  value={configDraft.launcherWebBasePath ?? ''}
                  onChange={(e) =>
                    setConfigDraft((p) => ({ ...p, launcherWebBasePath: e.target.value }))
                  }
                  className="w-full rounded-sm border border-[#1E2837] bg-[#010A13] px-3 py-2 font-mono text-xs text-[#F0E6D2] placeholder:text-[#6B7280]"
                />
              </div>

              <div>
                <label htmlFor="adm-ini-engine" className="mb-1.5 block text-xs font-medium text-[#F0E6D2]">
                  Engine
                </label>
                <select
                  id="adm-ini-engine"
                  value={configDraft.webServerMode ?? 'node'}
                  onChange={(e) =>
                    setConfigDraft((p) => ({
                      ...p,
                      webServerMode: e.target.value as 'node' | 'xampp',
                    }))
                  }
                  className="w-full rounded-sm border border-[#1E2837] bg-[#010A13] px-3 py-2 font-mono text-xs text-[#F0E6D2]"
                >
                  <option value="node">Node.js</option>
                  <option value="xampp">XAMPP PHP</option>
                </select>
              </div>
            </div>
          </div>

          <div className="space-y-3 border-t border-[#1E2837] pt-5">
            <label className="flex items-center justify-between gap-4 cursor-pointer">
              <div>
                <div className="text-sm font-semibold text-[#F0E6D2]">Maintenance Mode</div>
                <div className="text-xs text-[#A09B8C]">
                  Blocks Launcher clients from spawning {srv.mainExe.executableName} for {srv.shortCode}.
                </div>
              </div>
              <input
                type="checkbox"
                checked={configDraft.maintenanceMode}
                onChange={(e) =>
                  setConfigDraft((p) => ({ ...p, maintenanceMode: e.target.checked }))
                }
                aria-label="Toggle Maintenance Mode"
                className="h-5 w-5 accent-[#C8AA6E]"
              />
            </label>
            <input
              type="text"
              value={configDraft.maintenanceMessage}
              onChange={(e) =>
                setConfigDraft((p) => ({ ...p, maintenanceMessage: e.target.value }))
              }
              aria-label="Maintenance Banner Message"
              className="w-full rounded-sm border border-[#1E2837] bg-[#010A13] px-3 py-2 text-xs text-[#F0E6D2]"
            />
          </div>

          <div className="flex items-center justify-end border-t border-[#2F333C] pt-4">
            <button
              type="submit"
              disabled={savingConfig}
              className="gaming-btn-gold inline-flex items-center gap-2 px-5 py-2.5 text-xs font-semibold text-[#062E6F] disabled:opacity-60"
            >
              <Save className="h-3.5 w-3.5" aria-hidden="true" />
              {savingConfig ? 'Saving...' : `Save ${srv.shortCode} Settings`}
            </button>
          </div>
        </form>
        )}

        <div
          className={`space-y-6 ${
            sectionFilter === 'all' || sectionFilter === 'identity'
              ? 'lg:col-span-5'
              : 'lg:col-span-12'
          }`}
        >
          {(sectionFilter === 'all' || sectionFilter === 'identity') && (
          <section className="rounded-sm border border-[#1E2837] bg-[#091428] p-5 space-y-3">
            <h2 className="font-display text-base font-semibold text-[#F0E6D2]">
              Add Server to Multi-Server Launcher
            </h2>
            <form onSubmit={handleAddServer} className="grid grid-cols-2 gap-2.5">
              <input
                type="text"
                placeholder="Server Name (e.g. Kalima S3)"
                value={newSrvName}
                onChange={(e) => setNewSrvName(e.target.value)}
                className="col-span-2 rounded-sm border border-[#1E2837] bg-[#010A13] px-3 py-2 text-xs text-[#F0E6D2] placeholder:text-[#6B7280]"
              />
              <input
                type="text"
                placeholder="Short Code (S3Ep1)"
                value={newSrvCode}
                onChange={(e) => setNewSrvCode(e.target.value)}
                className="rounded-sm border border-[#1E2837] bg-[#010A13] px-3 py-2 text-xs text-[#F0E6D2] placeholder:text-[#6B7280]"
              />
              <input
                type="text"
                placeholder="Season Label"
                value={newSrvSeason}
                onChange={(e) => setNewSrvSeason(e.target.value)}
                className="rounded-sm border border-[#1E2837] bg-[#010A13] px-3 py-2 text-xs text-[#F0E6D2] placeholder:text-[#6B7280]"
              />
              <input
                type="text"
                placeholder="ConnectServer Host"
                value={newSrvHost}
                onChange={(e) => setNewSrvHost(e.target.value)}
                className="col-span-2 rounded-sm border border-[#1E2837] bg-[#010A13] px-3 py-2 font-mono text-xs text-[#F0E6D2] placeholder:text-[#6B7280]"
              />
              <button
                type="submit"
                className="gaming-btn-secondary col-span-2 inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-semibold text-[#A8C7FA] hover:text-[#E3E2E6]"
              >
                <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                Register Server &amp; Generate .zip Client Slot
              </button>
            </form>
          </section>
          )}

          {/* GameServerCastleSiege Event.dat Configurator */}
          {(sectionFilter === 'all' || sectionFilter === 'realms') && (
          <section
            data-testid="adm-castle-siege-section"
            className="rounded-sm border border-[#1E2837] bg-[#091428] p-5 space-y-4"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Swords className="h-4 w-4 text-[#FDD663]" aria-hidden="true" />
                <h2 className="font-display text-base font-semibold text-[#F0E6D2]">
                  Castle Siege · Event.dat ({srv.shortCode})
                </h2>
              </div>
              <div className="flex items-center gap-3">
                <a
                  href={apiDownloadHref(`/api/servers/${srv.id}/event.dat`)}
                  download="Event.dat"
                  className="inline-flex items-center gap-1 text-xs font-medium text-[#0AC8B9] hover:underline"
                >
                  <Download className="h-3 w-3" aria-hidden="true" />
                  Event.dat
                </a>
                <label className="inline-flex items-center gap-1.5 text-xs text-[#F0E6D2] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={siegeDraft.enabled}
                    onChange={(e) => updateSiegeField('enabled', e.target.checked)}
                    className="h-4 w-4 accent-[#C8AA6E]"
                  />
                  Enabled
                </label>
              </div>
            </div>

            <div className="rounded-sm border border-[#2F333C] bg-[#010A13] px-3 py-2 flex flex-wrap items-center justify-between gap-2">
              <div>
                <div className="text-[10px] font-semibold uppercase tracking-wider text-[#A09B8C]">
                  Computed Launcher Readout
                </div>
                <div className="font-mono text-xs font-bold text-[#FDD663]">
                  S{liveSiegePreview.stateCode}: {liveSiegePreview.stateLabel} · {liveSiegePreview.formattedCountdown}
                </div>
              </div>
              <div className="font-mono text-[11px] text-[#A8C7FA]">
                {liveSiegePreview.formattedSchedule}
              </div>
            </div>

            {siegeFeedback && (
              <div
                role={siegeFeedback.type === 'err' ? 'alert' : 'status'}
                className={`rounded-sm border px-3 py-2 text-xs ${
                  siegeFeedback.type === 'ok'
                    ? 'border-[#0AC8B9]/40 bg-[#0AC8B9]/10 text-[#F0E6D2]'
                    : 'border-red-900/50 bg-red-950/35 text-red-200'
                }`}
              >
                {siegeFeedback.text}
              </div>
            )}

            <form onSubmit={handleSaveCastleSiege} className="space-y-3">
              <div className="grid grid-cols-3 gap-2">
                <div>
                  <label htmlFor="cs-cycle-year" className="mb-1 block font-mono text-[10px] text-[#C4C6D0]">
                    CycleStartYear
                  </label>
                  <input
                    id="cs-cycle-year"
                    type="number"
                    min={0}
                    max={2999}
                    value={siegeDraft.CastleSiegeCycleStartYear}
                    onChange={(e) =>
                      updateSiegeField('CastleSiegeCycleStartYear', Number(e.target.value) || 0)
                    }
                    className="w-full rounded-sm border border-[#1E2837] bg-[#010A13] px-2 py-1.5 font-mono text-xs text-[#F0E6D2]"
                  />
                </div>
                <div>
                  <label htmlFor="cs-cycle-month" className="mb-1 block font-mono text-[10px] text-[#C4C6D0]">
                    CycleStartMonth
                  </label>
                  <input
                    id="cs-cycle-month"
                    type="number"
                    min={0}
                    max={12}
                    value={siegeDraft.CastleSiegeCycleStartMonth}
                    onChange={(e) =>
                      updateSiegeField('CastleSiegeCycleStartMonth', Number(e.target.value) || 0)
                    }
                    className="w-full rounded-sm border border-[#1E2837] bg-[#010A13] px-2 py-1.5 font-mono text-xs text-[#F0E6D2]"
                  />
                </div>
                <div>
                  <label htmlFor="cs-cycle-day" className="mb-1 block font-mono text-[10px] text-[#C4C6D0]">
                    CycleStartDay
                  </label>
                  <input
                    id="cs-cycle-day"
                    type="number"
                    min={0}
                    max={31}
                    value={siegeDraft.CastleSiegeCycleStartDay}
                    onChange={(e) =>
                      updateSiegeField('CastleSiegeCycleStartDay', Number(e.target.value) || 0)
                    }
                    className="w-full rounded-sm border border-[#1E2837] bg-[#010A13] px-2 py-1.5 font-mono text-xs text-[#F0E6D2]"
                  />
                </div>

                <div className="col-span-3">
                  <label htmlFor="cs-spec-state" className="mb-1 block font-mono text-[10px] text-[#C4C6D0]">
                    CastleSiegeSpecificState (0..9)
                  </label>
                  <select
                    id="cs-spec-state"
                    value={siegeDraft.CastleSiegeSpecificState}
                    onChange={(e) =>
                      updateSiegeField('CastleSiegeSpecificState', Number(e.target.value) || 0)
                    }
                    className="w-full rounded-sm border border-[#1E2837] bg-[#010A13] px-2.5 py-1.5 font-mono text-xs text-[#F0E6D2]"
                  >
                    {Object.entries(CASTLE_SIEGE_STATE_LABELS).map(([code, label]) => (
                      <option key={code} value={code}>
                        {code} — {label}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label htmlFor="cs-state-year" className="mb-1 block font-mono text-[10px] text-[#C4C6D0]">
                    StateStartYear
                  </label>
                  <input
                    id="cs-state-year"
                    type="number"
                    min={0}
                    max={2999}
                    value={siegeDraft.CastleSiegeStateStartYear}
                    onChange={(e) =>
                      updateSiegeField('CastleSiegeStateStartYear', Number(e.target.value) || 0)
                    }
                    className="w-full rounded-sm border border-[#1E2837] bg-[#010A13] px-2 py-1.5 font-mono text-xs text-[#F0E6D2]"
                  />
                </div>
                <div>
                  <label htmlFor="cs-state-month" className="mb-1 block font-mono text-[10px] text-[#C4C6D0]">
                    StateStartMonth
                  </label>
                  <input
                    id="cs-state-month"
                    type="number"
                    min={0}
                    max={12}
                    value={siegeDraft.CastleSiegeStateStartMonth}
                    onChange={(e) =>
                      updateSiegeField('CastleSiegeStateStartMonth', Number(e.target.value) || 0)
                    }
                    className="w-full rounded-sm border border-[#1E2837] bg-[#010A13] px-2 py-1.5 font-mono text-xs text-[#F0E6D2]"
                  />
                </div>
                <div>
                  <label htmlFor="cs-state-day" className="mb-1 block font-mono text-[10px] text-[#C4C6D0]">
                    StateStartDay
                  </label>
                  <input
                    id="cs-state-day"
                    type="number"
                    min={0}
                    max={31}
                    value={siegeDraft.CastleSiegeStateStartDay}
                    onChange={(e) =>
                      updateSiegeField('CastleSiegeStateStartDay', Number(e.target.value) || 0)
                    }
                    className="w-full rounded-sm border border-[#1E2837] bg-[#010A13] px-2 py-1.5 font-mono text-xs text-[#F0E6D2]"
                  />
                </div>

                <div>
                  <label htmlFor="cs-state-hour" className="mb-1 block font-mono text-[10px] text-[#C4C6D0]">
                    StateStartHour
                  </label>
                  <input
                    id="cs-state-hour"
                    type="number"
                    min={0}
                    max={23}
                    value={siegeDraft.CastleSiegeStateStartHour}
                    onChange={(e) =>
                      updateSiegeField('CastleSiegeStateStartHour', Number(e.target.value) || 0)
                    }
                    className="w-full rounded-sm border border-[#1E2837] bg-[#010A13] px-2 py-1.5 font-mono text-xs text-[#F0E6D2]"
                  />
                </div>
                <div>
                  <label htmlFor="cs-state-min" className="mb-1 block font-mono text-[10px] text-[#C4C6D0]">
                    StateStartMinute
                  </label>
                  <input
                    id="cs-state-min"
                    type="number"
                    min={0}
                    max={59}
                    value={siegeDraft.CastleSiegeStateStartMinute}
                    onChange={(e) =>
                      updateSiegeField('CastleSiegeStateStartMinute', Number(e.target.value) || 0)
                    }
                    className="w-full rounded-sm border border-[#1E2837] bg-[#010A13] px-2 py-1.5 font-mono text-xs text-[#F0E6D2]"
                  />
                </div>
                <div>
                  <label htmlFor="cs-duration" className="mb-1 block font-mono text-[10px] text-[#C4C6D0]">
                    Battle Mins
                  </label>
                  <input
                    id="cs-duration"
                    type="number"
                    min={15}
                    max={360}
                    value={siegeDraft.siegeDurationMinutes}
                    onChange={(e) =>
                      updateSiegeField('siegeDurationMinutes', Number(e.target.value) || 120)
                    }
                    className="w-full rounded-sm border border-[#1E2837] bg-[#010A13] px-2 py-1.5 font-mono text-xs text-[#F0E6D2]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-3 gap-2 border-t border-[#1E2837] pt-2.5">
                <div>
                  <label htmlFor="cs-default-day" className="mb-1 block font-mono text-[10px] text-[#A09B8C]">
                    Auto Weekly Day
                  </label>
                  <select
                    id="cs-default-day"
                    value={siegeDraft.defaultDayOfWeek}
                    onChange={(e) =>
                      updateSiegeField('defaultDayOfWeek', Number(e.target.value) || 0)
                    }
                    className="w-full rounded-sm border border-[#1E2837] bg-[#010A13] px-2 py-1.5 font-mono text-xs text-[#F0E6D2]"
                  >
                    {CASTLE_SIEGE_DAY_NAMES.map((dn, idx) => (
                      <option key={dn} value={idx}>
                        {dn}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label htmlFor="cs-default-hour" className="mb-1 block font-mono text-[10px] text-[#A09B8C]">
                    Auto Hour
                  </label>
                  <input
                    id="cs-default-hour"
                    type="number"
                    min={0}
                    max={23}
                    value={siegeDraft.defaultStartHour}
                    onChange={(e) =>
                      updateSiegeField('defaultStartHour', Number(e.target.value) || 0)
                    }
                    className="w-full rounded-sm border border-[#1E2837] bg-[#010A13] px-2 py-1.5 font-mono text-xs text-[#F0E6D2]"
                  />
                </div>
                <div>
                  <label htmlFor="cs-default-min" className="mb-1 block font-mono text-[10px] text-[#A09B8C]">
                    Auto Minute
                  </label>
                  <input
                    id="cs-default-min"
                    type="number"
                    min={0}
                    max={59}
                    value={siegeDraft.defaultStartMinute}
                    onChange={(e) =>
                      updateSiegeField('defaultStartMinute', Number(e.target.value) || 0)
                    }
                    className="w-full rounded-sm border border-[#1E2837] bg-[#010A13] px-2 py-1.5 font-mono text-xs text-[#F0E6D2]"
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <label htmlFor="cs-raw-event-dat" className="font-mono text-[10px] text-[#C4C6D0]">
                    GameServerCS Event.dat Config Lines
                  </label>
                  <div className="flex items-center gap-2">
                    <input
                      ref={eventDatInputRef}
                      type="file"
                      accept=".dat,.txt,.ini"
                      onChange={(e) => handleImportEventDatFile(e.target.files?.[0])}
                      className="sr-only"
                      id="adm-import-event-dat"
                    />
                    <label
                      htmlFor="adm-import-event-dat"
                      className="cursor-pointer inline-flex items-center gap-1 text-[11px] text-[#0AC8B9] hover:underline"
                    >
                      <FileText className="h-3 w-3" aria-hidden="true" />
                      Import Event.dat
                    </label>
                  </div>
                </div>
                <textarea
                  id="cs-raw-event-dat"
                  data-testid="castle-siege-raw-input"
                  rows={5}
                  value={rawEventDat}
                  onChange={(e) => setRawEventDat(e.target.value)}
                  className="w-full rounded-sm border border-[#1E2837] bg-[#010A13] px-2.5 py-2 font-mono text-[11px] leading-relaxed text-[#E3E2E6] focus:border-[#C8AA6E] focus:outline-none"
                />
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="submit"
                  data-testid="save-castle-siege-btn"
                  disabled={savingSiege}
                  className="gaming-btn-gold inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-[#062E6F] disabled:opacity-60"
                >
                  <Save className="h-3.5 w-3.5" aria-hidden="true" />
                  {savingSiege ? 'Saving...' : 'Save Castle Siege'}
                </button>
                <button
                  type="button"
                  data-testid="apply-event-dat-btn"
                  onClick={handleApplyRawEventDat}
                  className="gaming-btn-secondary inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-[#A8C7FA]"
                >
                  Apply Event.dat Lines
                </button>
              </div>
            </form>
          </section>
          )}

          {/* Discord Integration & Game Chat Bridge */}
          {(sectionFilter === 'all' || sectionFilter === 'news') && (
          <section className="rounded-sm border border-[#1E2837] bg-[#091428] p-5 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <DiscordIcon className="h-4 w-4 text-[#8EA1E1]" />
                <h2 className="font-display text-base font-semibold text-[#F0E6D2]">
                  Discord Integration ({srv.shortCode})
                </h2>
              </div>
              <label className="inline-flex items-center gap-2 text-xs text-[#F0E6D2] cursor-pointer">
                <input
                  type="checkbox"
                  checked={discordDraft.enabled}
                  onChange={(e) =>
                    setDiscordDraft((p) => ({ ...p, enabled: e.target.checked }))
                  }
                  className="h-4 w-4 accent-[#8EA1E1]"
                />
                Enabled
              </label>
            </div>

            {discordFeedback && (
              <div
                role={discordFeedback.type === 'err' ? 'alert' : 'status'}
                className={`rounded-sm border px-3 py-2 text-xs ${
                  discordFeedback.type === 'ok'
                    ? 'border-[#0AC8B9]/40 bg-[#0AC8B9]/10 text-[#F0E6D2]'
                    : 'border-red-900/50 bg-red-950/35 text-red-200'
                }`}
              >
                {discordFeedback.text}
              </div>
            )}

            <form onSubmit={handleSaveDiscord} className="space-y-3">
              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                <div>
                  <label htmlFor="adm-dc-invite" className="mb-1 block text-[11px] font-medium text-[#F0E6D2]">
                    Invite URL
                  </label>
                  <input
                    id="adm-dc-invite"
                    type="url"
                    value={discordDraft.inviteUrl}
                    onChange={(e) =>
                      setDiscordDraft((p) => ({ ...p, inviteUrl: e.target.value }))
                    }
                    className="w-full rounded-sm border border-[#1E2837] bg-[#010A13] px-2.5 py-1.5 font-mono text-xs text-[#F0E6D2]"
                  />
                </div>
                <div>
                  <label htmlFor="adm-dc-channel" className="mb-1 block text-[11px] font-medium text-[#F0E6D2]">
                    Channel Label
                  </label>
                  <input
                    id="adm-dc-channel"
                    type="text"
                    value={discordDraft.channelName}
                    onChange={(e) =>
                      setDiscordDraft((p) => ({ ...p, channelName: e.target.value }))
                    }
                    className="w-full rounded-sm border border-[#1E2837] bg-[#010A13] px-2.5 py-1.5 font-mono text-xs text-[#F0E6D2]"
                  />
                </div>
                <div>
                  <label htmlFor="adm-dc-guild" className="mb-1 block text-[11px] font-medium text-[#F0E6D2]">
                    Discord Guild ID
                  </label>
                  <input
                    id="adm-dc-guild"
                    type="text"
                    value={discordDraft.guildId}
                    onChange={(e) =>
                      setDiscordDraft((p) => ({ ...p, guildId: e.target.value }))
                    }
                    className="w-full rounded-sm border border-[#1E2837] bg-[#010A13] px-2.5 py-1.5 font-mono text-xs text-[#F0E6D2]"
                  />
                </div>
                <div>
                  <label htmlFor="adm-dc-hook" className="mb-1 block text-[11px] font-medium text-[#F0E6D2]">
                    Webhook URL (Server-Side)
                  </label>
                  <input
                    id="adm-dc-hook"
                    type="url"
                    placeholder="https://discord.com/api/webhooks/..."
                    value={discordDraft.webhookUrl}
                    onChange={(e) =>
                      setDiscordDraft((p) => ({ ...p, webhookUrl: e.target.value }))
                    }
                    className="w-full rounded-sm border border-[#1E2837] bg-[#010A13] px-2.5 py-1.5 font-mono text-xs text-[#F0E6D2] placeholder:text-[#6B7280]"
                  />
                </div>
              </div>

              <div className="flex flex-wrap gap-4 text-xs text-[#F0E6D2]">
                <label className="inline-flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={discordDraft.bridgeChatToDiscord}
                    onChange={(e) =>
                      setDiscordDraft((p) => ({ ...p, bridgeChatToDiscord: e.target.checked }))
                    }
                    className="h-4 w-4 accent-[#8EA1E1]"
                  />
                  Bridge 30-Message Chat to Discord
                </label>
                <label className="inline-flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={discordDraft.richPresenceEnabled}
                    onChange={(e) =>
                      setDiscordDraft((p) => ({ ...p, richPresenceEnabled: e.target.checked }))
                    }
                    className="h-4 w-4 accent-[#8EA1E1]"
                  />
                  Discord Rich Presence
                </label>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="submit"
                  disabled={savingDiscord}
                  className="gaming-btn-gold inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-[#062E6F] disabled:opacity-60"
                >
                  <Save className="h-3.5 w-3.5" aria-hidden="true" />
                  {savingDiscord ? 'Saving...' : 'Save Discord Settings'}
                </button>
                <button
                  type="button"
                  onClick={handleTestDiscordWebhook}
                  className="gaming-btn-secondary inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-[#A8B7F5]"
                >
                  Test Webhook
                </button>
              </div>
            </form>

            <form
              onSubmit={handleRelayDiscordInbound}
              className="flex items-center gap-2 border-t border-[#1E2837] pt-3"
            >
              <input
                type="text"
                value={inboundAuthor}
                onChange={(e) => setInboundAuthor(e.target.value)}
                placeholder="Discord User"
                aria-label="Discord Inbound Author"
                className="w-28 rounded-sm border border-[#1E2837] bg-[#010A13] px-2.5 py-1.5 text-xs text-[#F0E6D2]"
              />
              <input
                type="text"
                value={inboundText}
                onChange={(e) => setInboundText(e.target.value)}
                placeholder="Relay Discord message into Game Chat..."
                aria-label="Discord Inbound Message"
                className="min-w-0 flex-1 rounded-sm border border-[#1E2837] bg-[#010A13] px-2.5 py-1.5 text-xs text-[#F0E6D2]"
              />
              <button
                type="submit"
                className="gaming-btn-secondary inline-flex shrink-0 items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-[#A8B7F5]"
              >
                <Send className="h-3 w-3" aria-hidden="true" />
                Relay
              </button>
            </form>
          </section>
          )}

          {(sectionFilter === 'all' || sectionFilter === 'realms') && (
            <AdminRealmsSection srv={srv} onStateChange={onStateChange} />
          )}

          {(sectionFilter === 'all' || sectionFilter === 'news') && (
            <AdminNewsSection srv={srv} onStateChange={onStateChange} />
          )}
        </div>
      </div>

      {(sectionFilter === 'all' || sectionFilter === 'backup') && (
        <AdminBackupSection state={state} onStateChange={onStateChange} />
      )}
    </div>
  );
};
