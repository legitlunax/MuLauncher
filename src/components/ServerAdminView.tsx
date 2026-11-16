import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  Archive,
  CheckCircle2,
  Download,
  Globe,
  Megaphone,
  Plus,
  Save,
  Send,
  Server,
  Trash2,
} from 'lucide-react';
import { apiDownloadHref, apiFetch } from '../lib/apiBase';
import { resolveServerLinks } from '../lib/launcherIni';
import { DiscordIcon } from './launcher/DiscordIcon';
import { getActiveServer } from '../lib/seedState';
import type {
  DiscordConfig,
  FullClientZipPackage,
  NewsItem,
  ServerConfig,
  ServerRealm,
  WebServerState,
} from '../lib/types';
import { AdminServerSwitcher } from './AdminServerSwitcher';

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

  const [configDraft, setConfigDraft] = useState<ServerConfig>(srv.config);
  const [zipDraft, setZipDraft] = useState<FullClientZipPackage & { defaultInstallDir: string }>({
    ...srv.fullClientZip,
    defaultInstallDir: srv.defaultInstallDir,
  });
  const [discordDraft, setDiscordDraft] = useState<DiscordConfig>(srv.discord);
  const [savingConfig, setSavingConfig] = useState(false);
  const [savingDiscord, setSavingDiscord] = useState(false);
  const [discordFeedback, setDiscordFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(
    null
  );
  const [inboundAuthor, setInboundAuthor] = useState('DiscordMod');
  const [inboundText, setInboundText] = useState('');
  const [configFeedback, setConfigFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(
    null
  );

  const [newSrvName, setNewSrvName] = useState('');
  const [newSrvCode, setNewSrvCode] = useState('');
  const [newSrvSeason, setNewSrvSeason] = useState('');
  const [newSrvHost, setNewSrvHost] = useState('');

  const [newsTitle, setNewsTitle] = useState('');
  const [newsCategory, setNewsCategory] = useState<NewsItem['category']>('Patch Notes');
  const [newsSummary, setNewsSummary] = useState('');
  const [newsError, setNewsError] = useState('');

  useEffect(() => {
    setConfigDraft(srv.config);
    setZipDraft({ ...srv.fullClientZip, defaultInstallDir: srv.defaultInstallDir });
    setDiscordDraft(srv.discord);
    setConfigFeedback(null);
    setDiscordFeedback(null);
  }, [srv.id, srv.config, srv.fullClientZip, srv.defaultInstallDir, srv.discord]);

  const handleSaveConfig = async (e: React.FormEvent) => {
    e.preventDefault();
    setConfigFeedback(null);
    setSavingConfig(true);
    try {
      const res1 = await apiFetch(`/api/admin/servers/${srv.id}/config`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(configDraft),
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

  const handleToggleRealm = async (realm: ServerRealm) => {
    const res = await apiFetch(`/api/admin/servers/${srv.id}/realms/${realm.id}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ online: !realm.online }),
    });
    if (res.ok) {
      onStateChange((await res.json()) as WebServerState);
    }
  };

  const handlePublishNews = async (e: React.FormEvent) => {
    e.preventDefault();
    setNewsError('');
    if (!newsTitle.trim() || !newsSummary.trim()) {
      setNewsError('Both announcement title and summary are required.');
      return;
    }
    const res = await apiFetch(`/api/admin/servers/${srv.id}/news`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        title: newsTitle.trim(),
        category: newsCategory,
        summary: newsSummary.trim(),
      }),
    });
    const data = await res.json();
    if (!res.ok) {
      setNewsError(data.error || 'Failed to publish announcement.');
      return;
    }
    onStateChange(data as WebServerState);
    setNewsTitle('');
    setNewsSummary('');
  };

  const handleDeleteNews = async (id: string) => {
    const res = await apiFetch(`/api/admin/servers/${srv.id}/news/${id}`, { method: 'DELETE' });
    if (res.ok) {
      onStateChange((await res.json()) as WebServerState);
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

      <AdminServerSwitcher
        servers={state.servers}
        selectedServerId={srv.id}
        onSelect={onSelectServer}
      />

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
        <form
          onSubmit={handleSaveConfig}
          className="space-y-5 rounded-sm border border-[#1E2837] bg-[#091428] p-6 lg:col-span-7"
        >
          <h2 className="font-display text-base font-semibold text-[#F0E6D2]">
            {srv.shortCode} · ConnectServer &amp; Identity
          </h2>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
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
                <a
                  href={apiDownloadHref('/api/export-xampp-package')}
                  download
                  className="inline-flex items-center gap-1 text-xs font-medium text-[#0AC8B9] hover:underline"
                >
                  <Download className="h-3 w-3" aria-hidden="true" />
                  XAMPP htdocs (.zip)
                </a>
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

        <div className="space-y-6 lg:col-span-5">
          {/* Add New Server Profile */}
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

          {/* Discord Integration & Game Chat Bridge */}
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

          <section className="rounded-sm border border-[#1E2837] bg-[#091428] p-5 space-y-4">
            <div className="flex items-center gap-2">
              <Server className="h-4 w-4 text-[#C8AA6E]" aria-hidden="true" />
              <h2 className="font-display text-base font-semibold text-[#F0E6D2]">
                Sub-Server Realms ({srv.shortCode})
              </h2>
            </div>

            <div className="divide-y divide-[#1E2837]">
              {srv.realms.map((realm) => (
                <div key={realm.id} className="flex items-center justify-between py-3 first:pt-0 last:pb-0">
                  <div>
                    <div className="text-sm font-medium text-[#F0E6D2]">
                      {realm.name}
                      <span className="ml-2 font-mono text-xs text-[#A09B8C]">
                        Sub-{realm.subCode} · {realm.type}
                      </span>
                    </div>
                    <div className="font-mono text-xs tabular-nums text-[#A09B8C]">
                      {realm.playersOnline} / {realm.maxPlayers} players
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleToggleRealm(realm)}
                    className={`rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors ${
                      realm.online
                        ? 'border-[#81C995]/55 bg-[#146C2E]/30 text-[#81C995] hover:bg-[#146C2E]/45'
                        : 'border-[#F28B82]/50 bg-[#601410]/40 text-[#F28B82] hover:bg-[#601410]/60'
                    }`}
                  >
                    {realm.online ? 'Online' : 'Offline'}
                  </button>
                </div>
              ))}
            </div>
          </section>

          <section className="rounded-sm border border-[#1E2837] bg-[#091428] p-5 space-y-4">
            <div className="flex items-center gap-2">
              <Megaphone className="h-4 w-4 text-[#C8AA6E]" aria-hidden="true" />
              <h2 className="font-display text-base font-semibold text-[#F0E6D2]">
                Announcements ({srv.shortCode})
              </h2>
            </div>

            <form onSubmit={handlePublishNews} className="space-y-3 border-b border-[#1E2837] pb-4">
              {newsError && <div role="alert" className="text-xs text-red-300">{newsError}</div>}
              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
                <input
                  type="text"
                  placeholder="Headline..."
                  value={newsTitle}
                  onChange={(e) => setNewsTitle(e.target.value)}
                  className="sm:col-span-2 rounded-sm border border-[#1E2837] bg-[#010A13] px-3 py-2 text-xs text-[#F0E6D2]"
                />
                <select
                  value={newsCategory}
                  onChange={(e) => setNewsCategory(e.target.value as NewsItem['category'])}
                  className="rounded-sm border border-[#1E2837] bg-[#010A13] px-2.5 py-2 text-xs text-[#F0E6D2]"
                >
                  <option value="Patch Notes">Patch Notes</option>
                  <option value="Event">Event</option>
                  <option value="Notice">Notice</option>
                </select>
              </div>
              <textarea
                rows={2}
                placeholder="Summary shown inside the launcher..."
                value={newsSummary}
                onChange={(e) => setNewsSummary(e.target.value)}
                className="w-full rounded-sm border border-[#1E2837] bg-[#010A13] px-3 py-2 text-xs text-[#F0E6D2]"
              />
              <button
                type="submit"
                className="gaming-btn-secondary inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-[#A8C7FA] hover:text-[#E3E2E6]"
              >
                <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                Publish Announcement
              </button>
            </form>

            <div className="divide-y divide-[#1E2837]">
              {srv.news.map((item) => (
                <div key={item.id} className="flex items-start justify-between gap-3 py-2.5 first:pt-0 last:pb-0">
                  <div>
                    <div className="text-[11px] text-[#A09B8C]">
                      <span className="text-[#C8AA6E]">{item.category}</span> · {item.publishedAt}
                    </div>
                    <div className="text-xs font-medium text-[#F0E6D2]">{item.title}</div>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleDeleteNews(item.id)}
                    aria-label={`Delete announcement ${item.title}`}
                    className="rounded p-1.5 text-[#A09B8C] hover:bg-red-950/50 hover:text-red-400"
                  >
                    <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                </div>
              ))}
            </div>
          </section>
        </div>
      </div>
    </div>
  );
};
