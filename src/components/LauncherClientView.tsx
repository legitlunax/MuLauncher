import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import JSZip from 'jszip';
import { AlertTriangle } from 'lucide-react';
import { apiFetch } from '../lib/apiBase';
import { getRecentChatMessages, MAX_CHAT_MESSAGES } from '../lib/chatEngine';
import { computeCrc32Bytes, diffClientManifest } from '../lib/crc32';
import { generateLauncherIni } from '../lib/launcherIni';
import { getNextEventCountdown } from '../lib/mainExeEngine';
import { parseRootConfigIni, type RootConfigIni } from '../lib/rootConfigIni';
import { getActiveServer } from '../lib/seedState';
import type {
  AutoUpdateManifest,
  ChatChannel,
  ChatMessage,
  ClientInstallRecord,
  ClientOptions,
  DiscordConfig,
  LaunchHandshakeResponse,
  LocalFileMap,
  WebServerState,
} from '../lib/types';
import { ClientIniModal } from './ClientIniModal';
import type { AutoUpdatePhase } from './launcher/AutoUpdateModule';
import { GameChatTabPanel } from './launcher/GameChatTabPanel';
import { GamingConfigPanel } from './launcher/GamingConfigPanel';
import { HomeShowcasePanel } from './launcher/HomeShowcasePanel';
import { LauncherActionBar, type LolClientTab } from './launcher/LauncherActionBar';
import { LauncherBootstrapScreen } from './launcher/LauncherBootstrapScreen';
import { LauncherBottomDock } from './launcher/LauncherBottomDock';
import { LaunchHandshakePanel } from './launcher/LaunchHandshakePanel';
import { PatchNotesTabPanel } from './launcher/PatchNotesTabPanel';
import { RealmsEventsTabPanel } from './launcher/RealmsEventsTabPanel';
import { ServerLibraryRail } from './launcher/ServerLibraryRail';

interface LauncherClientViewProps {
  state: WebServerState;
  selectedServerId: string;
  onSelectServer: (serverId: string) => void;
  clientOptions: ClientOptions;
  rootConfigByServer: Record<string, RootConfigIni>;
  onSaveServerRootConfig: (serverId: string, cfg: RootConfigIni) => void;
  onSaveOptions: (nextOpts: ClientOptions, nextRootConfig: RootConfigIni) => void;
  onOpenOptions: () => void;
  onRefreshState: () => Promise<void>;
}

const LOCAL_INSTALLS_STORAGE_KEY = 'mu_hextech_installs_v2';
const LOCAL_FILES_BY_SERVER_KEY = 'mu_hextech_files_by_srv_v2';
const LOCAL_INI_STORAGE_KEY = 'mu_hextech_launcher_ini_v2';
const LAUNCHER_BOOTSTRAPPED_KEY = 'mu_hextech_launcher_bootstrapped_v2';

export const LauncherClientView: React.FC<LauncherClientViewProps> = ({
  state,
  selectedServerId,
  onSelectServer,
  clientOptions,
  rootConfigByServer,
  onSaveServerRootConfig,
  onSaveOptions,
  onOpenOptions,
  onRefreshState,
}) => {
  const srv = getActiveServer(state, selectedServerId);
  const activeRootConfig = rootConfigByServer[srv.id] ?? srv.rootConfigIni;

  const [imgFailedMap, setImgFailedMap] = useState<Record<string, boolean>>({});
  const [lolTab, setLolTab] = useState<LolClientTab>('home');
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [iniOpen, setIniOpen] = useState(false);

  const [launcherInstalled, setLauncherInstalled] = useState<boolean>(() => {
    try {
      const saved = localStorage.getItem(LAUNCHER_BOOTSTRAPPED_KEY);
      if (saved === 'false') return false;
    } catch {
      // Ignore storage error
    }
    return true;
  });
  const [launcherDir, setLauncherDir] = useState('C:\\Games\\AethelgardMU\\Launcher');
  const [bootstrappingLauncher, setBootstrappingLauncher] = useState(false);
  const [bootstrapProgress, setBootstrapProgress] = useState(0);

  const [installs, setInstalls] = useState<Record<string, ClientInstallRecord>>(() => {
    try {
      const raw = localStorage.getItem(LOCAL_INSTALLS_STORAGE_KEY);
      if (raw) return JSON.parse(raw) as Record<string, ClientInstallRecord>;
    } catch {
      // Ignore corrupt storage
    }
    const initial: Record<string, ClientInstallRecord> = {};
    for (const s of state.servers) {
      initial[s.id] = {
        installed: s.installedByDefault,
        installDir: s.defaultInstallDir,
        installedAt: s.installedByDefault ? '2026-11-12T18:30:00.000Z' : undefined,
        archiveFileName: s.fullClientZip.packageName,
      };
    }
    return initial;
  });

  const [filesByServer, setFilesByServer] = useState<Record<string, LocalFileMap>>(() => {
    try {
      const raw = localStorage.getItem(LOCAL_FILES_BY_SERVER_KEY);
      if (raw) return JSON.parse(raw) as Record<string, LocalFileMap>;
    } catch {
      // Ignore corrupt storage
    }
    const map: Record<string, LocalFileMap> = {};
    for (const s of state.servers) {
      if (s.installedByDefault) {
        map[s.id] = Object.fromEntries(
          s.patches.map((p) => [p.relativePath, { crc32: p.crc32, sizeBytes: p.sizeBytes }])
        );
      } else {
        map[s.id] = {};
      }
    }
    return map;
  });

  const [clientIniText, setClientIniText] = useState<string>(() => {
    try {
      const saved = localStorage.getItem(LOCAL_INI_STORAGE_KEY);
      if (saved) return saved;
    } catch {
      // Ignore storage errors
    }
    const origin = typeof window !== 'undefined' ? window.location.origin : 'http://localhost:3000';
    return generateLauncherIni(state, origin, srv.id);
  });

  // Game Chat State (Last 30 Messages)
  const [chatMessages, setChatMessages] = useState<ChatMessage[]>(() =>
    getRecentChatMessages(srv.chatMessages ?? [], MAX_CHAT_MESSAGES)
  );
  const [chatDiscord, setChatDiscord] = useState<Omit<DiscordConfig, 'webhookUrl'> | DiscordConfig>(
    srv.discord
  );
  const [sendingChat, setSendingChat] = useState(false);
  const [chatError, setChatError] = useState('');
  const [discordNotice, setDiscordNotice] = useState('');

  useEffect(() => {
    setChatMessages(getRecentChatMessages(srv.chatMessages ?? [], MAX_CHAT_MESSAGES));
    setChatDiscord(srv.discord);
    setChatError('');
    setDiscordNotice('');
  }, [srv.id, srv.chatMessages, srv.discord]);

  const fetchChat = useCallback(async () => {
    try {
      const res = await apiFetch(`/api/servers/${srv.id}/chat`);
      if (!res.ok) return;
      const data = (await res.json()) as {
        messages: ChatMessage[];
        discord: Omit<DiscordConfig, 'webhookUrl'>;
      };
      if (Array.isArray(data.messages)) {
        setChatMessages(getRecentChatMessages(data.messages, MAX_CHAT_MESSAGES));
      }
      if (data.discord) {
        setChatDiscord(data.discord);
      }
    } catch {
      // Keep cached chat messages if offline
    }
  }, [srv.id]);

  useEffect(() => {
    fetchChat();
    if (lolTab !== 'chat') return;
    const timer = setInterval(fetchChat, 6000);
    return () => clearInterval(timer);
  }, [fetchChat, lolTab]);

  useEffect(() => {
    try {
      localStorage.setItem(LOCAL_INSTALLS_STORAGE_KEY, JSON.stringify(installs));
    } catch {
      // Ignore quota errors
    }
  }, [installs]);

  useEffect(() => {
    try {
      localStorage.setItem(LOCAL_FILES_BY_SERVER_KEY, JSON.stringify(filesByServer));
    } catch {
      // Ignore quota errors
    }
  }, [filesByServer]);

  useEffect(() => {
    setInstalls((prev) => {
      let changed = false;
      const next = { ...prev };
      for (const s of state.servers) {
        if (!next[s.id]) {
          next[s.id] = {
            installed: s.installedByDefault,
            installDir: s.defaultInstallDir,
            archiveFileName: s.fullClientZip.packageName,
          };
          changed = true;
        }
      }
      return changed ? next : prev;
    });
  }, [state.servers]);

  useEffect(() => {
    const id = setInterval(() => setNowMs(Date.now()), 1000);
    return () => clearInterval(id);
  }, []);

  const currentInstall = installs[srv.id] ?? {
    installed: srv.installedByDefault,
    installDir: srv.defaultInstallDir,
  };
  const currentLocalFiles = filesByServer[srv.id] ?? {};

  const [zipExtractPct, setZipExtractPct] = useState(0);
  const [phase, setPhase] = useState<AutoUpdatePhase>(() =>
    currentInstall.installed ? 'ready' : 'not_installed'
  );
  const phaseRef = useRef<AutoUpdatePhase>(phase);
  phaseRef.current = phase;
  const [progressPct, setProgressPct] = useState<number>(100);
  const [launchResult, setLaunchResult] = useState<LaunchHandshakeResponse | null>(null);
  const [launching, setLaunching] = useState(false);

  const diff = useMemo(
    () => diffClientManifest(srv.patches, currentLocalFiles),
    [srv.patches, currentLocalFiles]
  );

  useEffect(() => {
    setLaunchResult(null);
    if (!currentInstall.installed) {
      setPhase((prev) => (prev === 'installing_zip' ? prev : 'not_installed'));
      if (phaseRef.current !== 'installing_zip') {
        setProgressPct(0);
      }
      return;
    }

    if (srv.config.maintenanceMode) {
      setPhase('maintenance');
      setProgressPct(100);
      return;
    }

    if (!diff.isUpToDate) {
      setPhase((prev) => (prev === 'downloading' ? prev : 'outdated'));
      if (phaseRef.current !== 'downloading') {
        setProgressPct(0);
      }
    } else {
      setPhase('ready');
      setProgressPct(100);
    }
  }, [srv.id, srv.config.maintenanceMode, currentInstall.installed, diff.isUpToDate]);

  const handleSaveIni = (nextIni: string) => {
    setClientIniText(nextIni);
    try {
      localStorage.setItem(LOCAL_INI_STORAGE_KEY, nextIni);
    } catch {
      // Ignore storage error
    }
  };

  const handleRunLauncherBootstrap = async () => {
    setBootstrappingLauncher(true);
    setBootstrapProgress(0);
    const steps = [18, 45, 72, 100];
    for (const pct of steps) {
      setBootstrapProgress(pct);
      await new Promise((r) => setTimeout(r, 140));
    }
    setLauncherInstalled(true);
    try {
      localStorage.setItem(LAUNCHER_BOOTSTRAPPED_KEY, 'true');
    } catch {
      // Ignore storage error
    }
    setBootstrappingLauncher(false);
  };

  const handleReplayLauncherSetup = () => {
    setLauncherInstalled(false);
    setBootstrapProgress(0);
    try {
      localStorage.setItem(LAUNCHER_BOOTSTRAPPED_KEY, 'false');
    } catch {
      // Ignore storage error
    }
  };

  // Silent Stage 1: Stream and extract full .zip client archive without showing verbose update logs
  const handleInstallFullZipClient = async () => {
    const targetSrvId = srv.id;
    const targetDir = currentInstall.installDir || srv.defaultInstallDir;
    setPhase('installing_zip');
    setZipExtractPct(0);
    setProgressPct(5);
    setLaunchResult(null);

    try {
      const res = await apiFetch(`/api/servers/${targetSrvId}/client-package.zip`);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);

      const contentLength = Number(res.headers.get('Content-Length') || '0');
      let archiveBytes: Uint8Array;

      if (res.body) {
        const reader = res.body.getReader();
        const chunks: Uint8Array[] = [];
        let received = 0;

        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          if (value) {
            chunks.push(value);
            received += value.byteLength;
            const dlPct =
              contentLength > 0 ? Math.min(50, Math.round((received / contentLength) * 50)) : 35;
            setProgressPct(dlPct);
          }
        }

        const merged = new Uint8Array(received);
        let offset = 0;
        for (const chunk of chunks) {
          merged.set(chunk, offset);
          offset += chunk.byteLength;
        }
        archiveBytes = merged;
      } else {
        archiveBytes = new Uint8Array(await res.arrayBuffer());
      }

      const zip = await JSZip.loadAsync(archiveBytes);
      const fileEntries = Object.values(zip.files).filter((f) => !f.dir);
      const nextLocalFiles: LocalFileMap = {};
      let extractedRootCfg: RootConfigIni | null = null;

      for (let i = 0; i < fileEntries.length; i++) {
        const zf = fileEntries[i];
        const contentBytes = await zf.async('uint8array');
        nextLocalFiles[zf.name] = {
          crc32: computeCrc32Bytes(contentBytes),
          sizeBytes: contentBytes.byteLength,
        };

        if (zf.name.toLowerCase() === 'config.ini') {
          const text = new TextDecoder('utf-8').decode(contentBytes);
          extractedRootCfg = parseRootConfigIni(text);
        }

        const extractPct = Math.round(((i + 1) / Math.max(1, fileEntries.length)) * 100);
        setZipExtractPct(extractPct);
        setProgressPct(50 + Math.round(extractPct * 0.5));
        await new Promise((r) => setTimeout(r, 60));
      }

      if (extractedRootCfg) {
        onSaveServerRootConfig(targetSrvId, extractedRootCfg);
      }

      setFilesByServer((prev) => ({ ...prev, [targetSrvId]: nextLocalFiles }));
      setInstalls((prev) => ({
        ...prev,
        [targetSrvId]: {
          installed: true,
          installDir: targetDir,
          installedAt: new Date().toISOString(),
          archiveFileName: srv.fullClientZip.packageName,
          extractedFilesCount: fileEntries.length,
        },
      }));
      setPhase('ready');
      setProgressPct(100);
    } catch {
      setPhase('error');
    }
  };

  // Silent Stage 2: Sync missing/outdated files behind the scenes without exposing update logs
  const runSilentSyncAndReturnFiles = async (): Promise<LocalFileMap | null> => {
    if (!currentInstall.installed) return null;
    setPhase('downloading');
    setProgressPct(10);

    try {
      const res = await apiFetch(`/api/servers/${srv.id}/manifest`);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const manifest = (await res.json()) as AutoUpdateManifest;

      if (manifest.maintenanceMode) {
        setPhase('maintenance');
        return null;
      }

      const currentDiff = diffClientManifest(manifest.files, currentLocalFiles);
      const queue = currentDiff.pendingDownloads;
      if (queue.length === 0) {
        setPhase('ready');
        setProgressPct(100);
        return currentLocalFiles;
      }

      const updatedLocal: LocalFileMap = { ...currentLocalFiles };
      for (let i = 0; i < queue.length; i++) {
        const entry = queue[i];
        const cleanPath = entry.relativePath.replace(/^\/+/, '');
        const fileRes = await apiFetch(`/api/servers/${srv.id}/updates/${cleanPath}`);
        if (!fileRes.ok) throw new Error(`HTTP ${fileRes.status}`);
        const buf = new Uint8Array(await fileRes.arrayBuffer());
        const verifiedCrc = computeCrc32Bytes(buf);
        if (verifiedCrc !== entry.crc32.toUpperCase()) {
          throw new Error('Verification mismatch');
        }
        updatedLocal[entry.relativePath] = {
          crc32: verifiedCrc,
          sizeBytes: buf.byteLength,
        };
        setProgressPct(Math.round(((i + 1) / queue.length) * 100));
        await new Promise((r) => setTimeout(r, 90));
      }

      setFilesByServer((prev) => ({ ...prev, [srv.id]: updatedLocal }));
      setPhase('ready');
      setProgressPct(100);
      return updatedLocal;
    } catch {
      setPhase('error');
      return null;
    }
  };

  const handlePlayGame = async () => {
    setLaunching(true);
    try {
      await onRefreshState();
      let effectiveFiles = currentLocalFiles;
      if (!diff.isUpToDate && !srv.config.maintenanceMode) {
        const synced = await runSilentSyncAndReturnFiles();
        if (!synced) return;
        effectiveFiles = synced;
      }

      const res = await apiFetch(`/api/servers/${srv.id}/launch-handshake`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          launcherVersion: srv.config.minLauncherVersion,
          localFiles: effectiveFiles,
          clientOptions,
          rootConfigIni: activeRootConfig,
          clientDirectory: currentInstall.installDir || srv.defaultInstallDir,
        }),
      });
      const data = (await res.json()) as LaunchHandshakeResponse;
      setLaunchResult(data);
    } catch {
      setPhase('error');
    } finally {
      setLaunching(false);
    }
  };

  const handleSendChatMessage = async (
    author: string,
    channel: ChatChannel,
    text: string
  ): Promise<boolean> => {
    setChatError('');
    setDiscordNotice('');
    setSendingChat(true);
    try {
      const res = await apiFetch(`/api/servers/${srv.id}/chat`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ author, channel, text }),
      });
      const data = await res.json();
      if (!res.ok) {
        setChatError(data.error || 'Unable to send message.');
        return false;
      }
      if (Array.isArray(data.messages)) {
        setChatMessages(getRecentChatMessages(data.messages, MAX_CHAT_MESSAGES));
      }
      if (data.discordRelayed) {
        setDiscordNotice(`Sent to ${chatDiscord.channelName} on Discord.`);
      }
      return true;
    } catch {
      setChatError('Unable to reach Game Chat server.');
      return false;
    } finally {
      setSendingChat(false);
    }
  };

  const castleSiegeTimer = useMemo(() => {
    const cs = srv.events.find((e) => e.name.toLowerCase().includes('siege')) ?? srv.events[0];
    if (!cs) return '00:00:00';
    return getNextEventCountdown(cs.intervalMinutes, cs.offsetMinutes, nowMs).formatted;
  }, [srv.events, nowMs]);

  const canPlay =
    currentInstall.installed &&
    !srv.config.maintenanceMode &&
    phase !== 'downloading' &&
    phase !== 'checking' &&
    phase !== 'installing_zip';

  const primaryCta = !currentInstall.installed
    ? {
        label: phase === 'installing_zip' ? 'Installing...' : 'Install .zip',
        onClick: handleInstallFullZipClient,
        disabled: phase === 'installing_zip',
        tone: 'cyan' as const,
      }
    : !diff.isUpToDate && !srv.config.maintenanceMode
      ? {
          label: phase === 'downloading' ? 'Syncing...' : 'Sync & Play',
          onClick: handlePlayGame,
          disabled: phase === 'downloading' || launching,
          tone: 'amber' as const,
        }
      : {
          label: launching ? 'Launching...' : 'Play',
          onClick: handlePlayGame,
          disabled: !canPlay || launching,
          tone: 'gold' as const,
        };

  const dockStatusLine = !currentInstall.installed
    ? phase === 'installing_zip'
      ? `INSTALLING ${zipExtractPct}%`
      : `READY TO INSTALL / ${srv.fullClientZip.displayArchiveSize}`
    : srv.config.maintenanceMode
      ? 'MAINTENANCE'
      : phase === 'downloading'
        ? `SYNCING ${progressPct}%`
        : `READY / v${srv.config.clientVersion}`;

  if (!launcherInstalled) {
    return (
      <LauncherBootstrapScreen
        state={state}
        launcherDir={launcherDir}
        onChangeLauncherDir={setLauncherDir}
        bootstrappingLauncher={bootstrappingLauncher}
        bootstrapProgress={bootstrapProgress}
        onInstallLauncher={handleRunLauncherBootstrap}
      />
    );
  }

  return (
    <div className="mx-auto flex w-full max-w-[848px] flex-col items-center px-3 py-5 sm:px-6">
      {/* 800x600 Gaming League-Style Hextech Client Window with Smooth Rounded Corners */}
      <div
        data-testid="launcher-shell"
        className="flex w-full max-w-[800px] flex-col overflow-hidden rounded-2xl border-2 border-[#785A28] bg-[#040B16] shadow-[0_28px_72px_rgba(0,0,0,0.9),inset_0_1px_0_rgba(240,230,210,0.12)] md:h-[600px] md:w-[800px] md:flex-row"
      >
        {/* Left/Center Gaming Main Column (~584px on 800px shell) */}
        <div className="flex min-h-0 flex-1 flex-col overflow-hidden">
          <LauncherActionBar
            lolTab={lolTab}
            discordEnabled={chatDiscord.enabled}
            discordInviteUrl={chatDiscord.inviteUrl || srv.config.discordUrl}
            onSelectLolTab={setLolTab}
            onOpenOptions={() => setLolTab((prev) => (prev === 'config' ? 'home' : 'config'))}
            onOpenIni={() => setIniOpen(true)}
            onReplaySetup={handleReplayLauncherSetup}
          />

          {srv.config.maintenanceMode && (
            <div
              role="alert"
              className="flex shrink-0 items-start gap-2 border-b border-red-900/50 bg-red-950/45 px-3.5 py-1.5 text-[11px] text-red-200"
            >
              <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-red-400" aria-hidden="true" />
              <span className="truncate">{srv.config.maintenanceMessage}</span>
            </div>
          )}

          {/* Center Stage: Home, News, Events, Game Chat, or Gaming Configuration */}
          <div className="min-h-0 flex-1 overflow-y-auto bg-[radial-gradient(ellipse_at_top,#0C1E38_0%,#040B16_75%)]">
            {lolTab === 'home' && (
              <HomeShowcasePanel
                server={srv}
                isInstalled={currentInstall.installed}
                isInstallingZip={phase === 'installing_zip'}
                castleSiegeTimer={castleSiegeTimer}
                latestChatMessage={chatMessages[chatMessages.length - 1]}
                heroFailed={Boolean(imgFailedMap[srv.id])}
                onHeroError={() => setImgFailedMap((p) => ({ ...p, [srv.id]: true }))}
                onReadMore={() => setLolTab('news')}
                onOpenEvents={() => setLolTab('events')}
                onOpenChat={() => setLolTab('chat')}
                onInstallZip={handleInstallFullZipClient}
              />
            )}

            {lolTab === 'news' && <PatchNotesTabPanel news={srv.news} />}

            {lolTab === 'events' && (
              <RealmsEventsTabPanel
                events={srv.events}
                realms={srv.realms}
                maintenanceMode={srv.config.maintenanceMode}
                nowMs={nowMs}
              />
            )}

            {lolTab === 'chat' && (
              <GameChatTabPanel
                server={srv}
                messages={chatMessages}
                discord={chatDiscord}
                defaultAuthor={clientOptions.rememberAccount}
                sending={sendingChat}
                chatError={chatError}
                discordNotice={discordNotice}
                onSendMessage={handleSendChatMessage}
              />
            )}

            {lolTab === 'config' && (
              <GamingConfigPanel
                server={srv}
                installDir={currentInstall.installDir || srv.defaultInstallDir}
                options={clientOptions}
                rootConfig={activeRootConfig}
                mainExe={srv.mainExe}
                onSave={onSaveOptions}
                onOpenAdvancedModal={onOpenOptions}
                onBackHome={() => setLolTab('home')}
              />
            )}
          </div>

          <LauncherBottomDock
            servers={state.servers}
            activeServer={srv}
            primaryCta={primaryCta}
            phase={phase}
            progressPct={progressPct}
            statusLine={dockStatusLine}
            onSelectServer={onSelectServer}
            onOpenPatchNotes={() => setLolTab('news')}
            onOpenChat={() => setLolTab('chat')}
          />
        </div>

        {/* Right Gaming Sidebar: Profile + Multi-Server Selector + Active Realms */}
        <ServerLibraryRail
          servers={state.servers}
          activeServer={srv}
          installs={installs}
          accountId={clientOptions.rememberAccount}
          rootConfig={activeRootConfig}
          realms={srv.realms}
          websiteUrl={srv.config.websiteUrl}
          discordUrl={chatDiscord.inviteUrl || srv.config.discordUrl}
          onSelectServer={onSelectServer}
        />
      </div>

      {launchResult && (
        <LaunchHandshakePanel
          server={srv}
          launchResult={launchResult}
          onDismiss={() => setLaunchResult(null)}
        />
      )}

      <ClientIniModal
        open={iniOpen}
        state={state}
        activeServerId={srv.id}
        iniText={clientIniText}
        onClose={() => setIniOpen(false)}
        onSaveIni={handleSaveIni}
      />
    </div>
  );
};
