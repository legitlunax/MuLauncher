import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import JSZip from 'jszip';
import { AlertTriangle, Maximize2, Minimize2, MoveDiagonal2 } from 'lucide-react';
import { apiFetch } from '../lib/apiBase';
import { BUNDLED_LAUNCHER_ASSETS } from '../lib/bundledAssets';
import { computeCastleSiegeSchedule } from '../lib/castleSiege';
import {
  CHAT_POLL_INTERVAL_MS,
  getChatFeedSignature,
  getRecentChatMessages,
  MAX_CHAT_MESSAGES,
  mergeChatWithPending,
  validateChatInput,
} from '../lib/chatEngine';
import { computeCrc32Bytes, diffClientManifest, formatBytes } from '../lib/crc32';
import { generateLauncherIni, resolveServerLinks } from '../lib/launcherIni';
import { DEFAULT_MU_CLASS_ID, getMuClassById, type MuClassId } from '../lib/muClasses';
import { parseRootConfigIni, type RootConfigIni } from '../lib/rootConfigIni';
import { getActiveServer } from '../lib/seedState';
import {
  type ClientConfigFormat,
  createDefaultSettingsIni,
  detectClientConfigVersion,
  inferClientConfigFormatFromFiles,
  parseSettingsIni,
  type SettingsIniConfig,
} from '../lib/settingsIni';
import type {
  AutoUpdateManifest,
  ChatChannel,
  ChatMessage,
  ClientInstallRecord,
  ClientOptions,
  DiscordConfig,
  LaunchHandshakeResponse,
  LauncherUpdateInfo,
  LocalFileMap,
  ServerLiveStatus,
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
import { PlayerProfileModal } from './launcher/PlayerProfileModal';
import { ServerLibraryRail } from './launcher/ServerLibraryRail';

interface LauncherClientViewProps {
  state: WebServerState;
  selectedServerId: string;
  onSelectServer: (serverId: string) => void;
  clientOptions: ClientOptions;
  rootConfigByServer: Record<string, RootConfigIni>;
  settingsIniByServer: Record<string, SettingsIniConfig>;
  configFormatByServer: Record<string, ClientConfigFormat>;
  onSaveServerRootConfig: (serverId: string, cfg: RootConfigIni) => void;
  onSaveServerSettingsIni: (serverId: string, cfg: SettingsIniConfig) => void;
  onSaveConfigFormat: (serverId: string, fmt: ClientConfigFormat | null) => void;
  onSaveOptions: (
    nextOpts: ClientOptions,
    nextRootConfig: RootConfigIni,
    nextSettingsIni?: SettingsIniConfig,
    nextFormat?: ClientConfigFormat
  ) => void;
  onOpenOptions: (detectedFormat?: ClientConfigFormat) => void;
  onRefreshState: () => Promise<void>;
}

const LOCAL_INSTALLS_STORAGE_KEY = 'mu_hextech_installs_v2';
const LOCAL_FILES_BY_SERVER_KEY = 'mu_hextech_files_by_srv_v2';
const LOCAL_INI_STORAGE_KEY = 'mu_hextech_launcher_ini_v2';
const LAUNCHER_BOOTSTRAPPED_KEY = 'mu_hextech_launcher_bootstrapped_v2';
const LAUNCHER_SELF_STATE_KEY = 'mu_hextech_launcher_self_v1';
const BROWSER_WINDOW_CONFIG_KEY = 'zenda_browser_main_window_v1';

const MIN_WINDOW_WIDTH = 1000;
const MIN_WINDOW_HEIGHT = 640;

interface BrowserWindowConfig {
  width: number;
  height: number;
  maximized: boolean;
}

function getDefaultDesktopWindowSize(): BrowserWindowConfig {
  if (typeof window !== 'undefined' && window.innerWidth >= 1660 && window.innerHeight >= 1090) {
    return { width: 1600, height: 1000, maximized: false };
  }
  return { width: 1280, height: 800, maximized: false };
}

export const LauncherClientView: React.FC<LauncherClientViewProps> = ({
  state,
  selectedServerId,
  onSelectServer,
  clientOptions,
  rootConfigByServer,
  settingsIniByServer,
  configFormatByServer,
  onSaveServerRootConfig,
  onSaveServerSettingsIni,
  onSaveConfigFormat,
  onSaveOptions,
  onOpenOptions,
  onRefreshState,
}) => {
  const srv = getActiveServer(state, selectedServerId);
  const activeRootConfig = rootConfigByServer[srv.id] ?? srv.rootConfigIni;
  const activeSettingsIni =
    settingsIniByServer[srv.id] ?? srv.settingsIni ?? createDefaultSettingsIni();

  const [imgFailedMap, setImgFailedMap] = useState<Record<string, boolean>>({});
  const [lolTab, setLolTab] = useState<LolClientTab>('home');
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [iniOpen, setIniOpen] = useState(false);
  const [profileModalOpen, setProfileModalOpen] = useState(false);
  const [railExpanded, setRailExpanded] = useState(false);
  const [selectedNewsId, setSelectedNewsId] = useState<string | null>(null);

  const [viewport, setViewport] = useState(() => ({
    width: typeof window !== 'undefined' ? window.innerWidth : 1440,
    height: typeof window !== 'undefined' ? window.innerHeight : 900,
  }));

  const [windowCfg, setWindowCfg] = useState<BrowserWindowConfig>(() => {
    try {
      const raw = localStorage.getItem(BROWSER_WINDOW_CONFIG_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as Partial<BrowserWindowConfig>;
        if (typeof parsed.width === 'number' && typeof parsed.height === 'number') {
          return {
            width: Math.max(MIN_WINDOW_WIDTH, parsed.width),
            height: Math.max(MIN_WINDOW_HEIGHT, parsed.height),
            maximized: Boolean(parsed.maximized),
          };
        }
      }
    } catch {
      // Ignore corrupt config
    }
    return getDefaultDesktopWindowSize();
  });

  const dragResizeRef = useRef<{
    startX: number;
    startY: number;
    startW: number;
    startH: number;
  } | null>(null);

  useEffect(() => {
    const onResize = () =>
      setViewport({ width: window.innerWidth, height: window.innerHeight });
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  useEffect(() => {
    try {
      localStorage.setItem(BROWSER_WINDOW_CONFIG_KEY, JSON.stringify(windowCfg));
    } catch {
      // Ignore storage error
    }
  }, [windowCfg]);

  const applyWindowPreset = (width: number, height: number, maximized = false) => {
    setWindowCfg({
      width: Math.max(MIN_WINDOW_WIDTH, width),
      height: Math.max(MIN_WINDOW_HEIGHT, height),
      maximized,
    });
  };

  const handleStartDragResize = (e: React.MouseEvent<HTMLButtonElement>) => {
    e.preventDefault();
    const startW = windowCfg.maximized ? Math.max(MIN_WINDOW_WIDTH, viewport.width - 32) : windowCfg.width;
    const startH = windowCfg.maximized ? Math.max(MIN_WINDOW_HEIGHT, viewport.height - 84) : windowCfg.height;
    dragResizeRef.current = { startX: e.clientX, startY: e.clientY, startW, startH };

    const onMove = (ev: MouseEvent) => {
      if (!dragResizeRef.current) return;
      const dx = ev.clientX - dragResizeRef.current.startX;
      const dy = ev.clientY - dragResizeRef.current.startY;
      const maxW = Math.max(MIN_WINDOW_WIDTH, window.innerWidth - 24);
      const maxH = Math.max(MIN_WINDOW_HEIGHT, window.innerHeight - 76);
      setWindowCfg({
        width: Math.max(MIN_WINDOW_WIDTH, Math.min(maxW, Math.round(dragResizeRef.current.startW + dx))),
        height: Math.max(MIN_WINDOW_HEIGHT, Math.min(maxH, Math.round(dragResizeRef.current.startH + dy))),
        maximized: false,
      });
    };

    const onUp = () => {
      dragResizeRef.current = null;
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
    };

    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
  };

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
  const [localLauncherSelf, setLocalLauncherSelf] = useState<{ version: string; crc32: string }>(() => {
    try {
      const raw = localStorage.getItem(LAUNCHER_SELF_STATE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as { version?: string; crc32?: string };
        return {
          version: parsed.version || srv.config.minLauncherVersion || '2.4.0',
          crc32: parsed.crc32 || '',
        };
      }
    } catch {
      // Ignore storage error
    }
    return {
      version: srv.config.minLauncherVersion || '2.4.0',
      crc32: '',
    };
  });
  const [remoteLauncherUpdate, setRemoteLauncherUpdate] = useState<LauncherUpdateInfo | undefined>(
    () => state.launcherUpdate
  );
  const [updatingLauncherSelf, setUpdatingLauncherSelf] = useState(false);

  useEffect(() => {
    if (state.launcherUpdate) {
      setRemoteLauncherUpdate(state.launcherUpdate);
    }
  }, [state.launcherUpdate]);

  useEffect(() => {
    try {
      localStorage.setItem(LAUNCHER_SELF_STATE_KEY, JSON.stringify(localLauncherSelf));
    } catch {
      // Ignore quota error
    }
  }, [localLauncherSelf]);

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

  // Game Chat State (Last 30 Messages + 1s Live WebServer Polling & Delivery Verification)
  const [chatMessages, setChatMessages] = useState<ChatMessage[]>(() =>
    mergeChatWithPending(srv.chatMessages ?? [], [], false)
  );
  const [chatDiscord, setChatDiscord] = useState<Omit<DiscordConfig, 'webhookUrl'> | DiscordConfig>(
    srv.discord
  );
  const [sendingChat, setSendingChat] = useState(false);
  const [chatError, setChatError] = useState('');
  const [discordNotice, setDiscordNotice] = useState('');
  const [chatSyncOnline, setChatSyncOnline] = useState<boolean>(false);
  const chatPollInFlightRef = useRef(false);

  useEffect(() => {
    setChatMessages((prev) => {
      const next = mergeChatWithPending(srv.chatMessages ?? [], prev, false);
      return getChatFeedSignature(next) === getChatFeedSignature(prev) ? prev : next;
    });
    setChatDiscord(srv.discord);
    setChatError('');
    setDiscordNotice('');
  }, [srv.id, srv.chatMessages, srv.discord]);

  const fetchChat = useCallback(async () => {
    if (chatPollInFlightRef.current) return;
    chatPollInFlightRef.current = true;
    const requestedServerId = srv.id;
    try {
      const res = await apiFetch(`/api/servers/${requestedServerId}/chat`);
      if (!res.ok) {
        setChatSyncOnline(false);
        return;
      }
      const data = (await res.json()) as {
        messages: ChatMessage[];
        discord: Omit<DiscordConfig, 'webhookUrl'>;
      };
      if (Array.isArray(data.messages)) {
        setChatMessages((prev) => {
          const next = mergeChatWithPending(data.messages, prev, true);
          return getChatFeedSignature(next) === getChatFeedSignature(prev) ? prev : next;
        });
      }
      if (data.discord) {
        setChatDiscord(data.discord);
      }
      setChatSyncOnline(true);
    } catch {
      setChatSyncOnline(false);
    } finally {
      chatPollInFlightRef.current = false;
    }
  }, [srv.id]);

  useEffect(() => {
    void fetchChat();
    if (lolTab !== 'chat') return;
    const timer = setInterval(() => {
      void fetchChat();
    }, CHAT_POLL_INTERVAL_MS);
    return () => clearInterval(timer);
  }, [fetchChat, lolTab]);

  const [liveStatusByServer, setLiveStatusByServer] = useState<Record<string, ServerLiveStatus>>({});

  const fetchServerLiveStatus = useCallback(async () => {
    try {
      const res = await apiFetch(`/api/servers/${encodeURIComponent(srv.id)}/status`);
      if (!res.ok) return;
      const data = (await res.json()) as ServerLiveStatus;
      if (data && data.serverId) {
        setLiveStatusByServer((prev) => ({ ...prev, [data.serverId]: data }));
      }
    } catch {
      // Keep last known ConnectServer probe status
    }
  }, [srv.id]);

  useEffect(() => {
    void fetchServerLiveStatus();
    const timer = setInterval(() => {
      void fetchServerLiveStatus();
    }, 25_000);
    return () => clearInterval(timer);
  }, [fetchServerLiveStatus]);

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
  const inferredConfig = useMemo(
    () =>
      inferClientConfigFormatFromFiles({
        manualFormat: configFormatByServer[srv.id],
        localFileNames: Object.keys(currentLocalFiles),
        serverId: srv.id,
        shortCode: srv.shortCode,
        seasonLabel: srv.config.seasonLabel,
      }),
    [configFormatByServer, currentLocalFiles, srv.id, srv.shortCode, srv.config.seasonLabel]
  );
  const activeConfigFormat = inferredConfig.format;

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
      let extractedSettingsIni: SettingsIniConfig | null = null;
      let detectedFormatFromZip: ClientConfigFormat | null = null;

      for (let i = 0; i < fileEntries.length; i++) {
        const zf = fileEntries[i];
        const contentBytes = await zf.async('uint8array');
        nextLocalFiles[zf.name] = {
          crc32: computeCrc32Bytes(contentBytes),
          sizeBytes: contentBytes.byteLength,
        };

        const baseNameLower = zf.name.split('/').pop()?.toLowerCase() ?? zf.name.toLowerCase();
        if (baseNameLower === 'config.ini' || baseNameLower === 'settings.ini') {
          const text = new TextDecoder('utf-8').decode(contentBytes);
          const detected = detectClientConfigVersion(text, zf.name);
          if (detected.format === 'settings_ini_s6') {
            detectedFormatFromZip = 'settings_ini_s6';
            extractedSettingsIni = parseSettingsIni(text);
          } else if (detected.format === 'config_ini_v4' || baseNameLower === 'config.ini') {
            detectedFormatFromZip = detectedFormatFromZip ?? 'config_ini_v4';
            extractedRootCfg = parseRootConfigIni(text);
          } else if (baseNameLower === 'settings.ini') {
            detectedFormatFromZip = 'settings_ini_s6';
            extractedSettingsIni = parseSettingsIni(text);
          }
        }

        const extractPct = Math.round(((i + 1) / Math.max(1, fileEntries.length)) * 100);
        setZipExtractPct(extractPct);
        setProgressPct(50 + Math.round(extractPct * 0.5));
        await new Promise((r) => setTimeout(r, 60));
      }

      if (detectedFormatFromZip && !configFormatByServer[targetSrvId]) {
        onSaveConfigFormat(targetSrvId, detectedFormatFromZip);
      }
      if (extractedRootCfg && !rootConfigByServer[targetSrvId]) {
        onSaveServerRootConfig(targetSrvId, extractedRootCfg);
      }
      if (extractedSettingsIni && !settingsIniByServer[targetSrvId]) {
        onSaveServerSettingsIni(targetSrvId, extractedSettingsIni);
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

  const runSelfUpdateLauncher = async (infoOverride?: LauncherUpdateInfo): Promise<boolean> => {
    const info = infoOverride ?? remoteLauncherUpdate;
    if (!info || !info.hasDiskBinary) return true;
    setUpdatingLauncherSelf(true);
    setPhase('downloading');
    setProgressPct(25);
    try {
      const binRes = await apiFetch('/api/launcher-update/download');
      if (!binRes.ok) throw new Error(`HTTP ${binRes.status}`);
      const buf = new Uint8Array(await binRes.arrayBuffer());
      const crc = computeCrc32Bytes(buf);
      if (info.crc32 && crc !== info.crc32.toUpperCase()) {
        throw new Error('Launcher binary CRC32 mismatch');
      }
      setProgressPct(100);
      setLocalLauncherSelf({ version: info.version, crc32: crc });
      setPhase('ready');
      return true;
    } catch {
      setPhase('error');
      return false;
    } finally {
      setUpdatingLauncherSelf(false);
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

  const handleUpdateClientOnly = async () => {
    await runSilentSyncAndReturnFiles();
    await onRefreshState();
  };

  const handlePlayGame = async () => {
    setLaunching(true);
    try {
      await onRefreshState();
      try {
        const lRes = await apiFetch('/api/launcher-update');
        if (lRes.ok) {
          const latestLauncher = (await lRes.json()) as LauncherUpdateInfo;
          setRemoteLauncherUpdate(latestLauncher);
          if (
            latestLauncher.hasDiskBinary &&
            latestLauncher.crc32 &&
            localLauncherSelf.crc32.toUpperCase() !== latestLauncher.crc32.toUpperCase()
          ) {
            const selfOk = await runSelfUpdateLauncher(latestLauncher);
            if (!selfOk) return;
          }
        }
      } catch {
        // Proceed with cached launcher update info if transient
      }

      // Live pre-play check against WebServer manifest (catches freshly dropped updates/<serverId>/ files on Play)
      const synced = await runSilentSyncAndReturnFiles();
      if (!synced) return;

      const res = await apiFetch(`/api/servers/${srv.id}/launch-handshake`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          launcherVersion: localLauncherSelf.version || srv.config.minLauncherVersion,
          localFiles: synced,
          clientOptions,
          configFormat: activeConfigFormat,
          rootConfigIni: activeRootConfig,
          settingsIni: activeSettingsIni,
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
    text: string,
    characterClassId: MuClassId,
    retryTargetId?: string
  ): Promise<boolean> => {
    setChatError('');
    setDiscordNotice('');
    const validationErr = validateChatInput(author, text);
    if (validationErr) {
      setChatError(validationErr);
      return false;
    }

    setSendingChat(true);
    const cls = getMuClassById(characterClassId);
    const clientMessageId =
      retryTargetId || `cmsg-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;

    const optimisticMsg: ChatMessage = {
      id: clientMessageId,
      clientMessageId,
      serverId: srv.id,
      author: author.trim(),
      role: 'player',
      channel,
      characterClassId: cls.id,
      characterClass: cls.name,
      text: text.trim(),
      timestamp: new Date().toISOString(),
      source: 'launcher',
      verifiedByServer: false,
      deliveryStatus: 'sending',
    };

    setChatMessages((prev) => {
      const withoutRetry = prev.filter(
        (m) => m.id !== clientMessageId && m.clientMessageId !== clientMessageId
      );
      return getRecentChatMessages([...withoutRetry, optimisticMsg], MAX_CHAT_MESSAGES);
    });

    try {
      const res = await apiFetch(`/api/servers/${srv.id}/chat`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          author: author.trim(),
          channel,
          text: text.trim(),
          characterClassId: cls.id,
          characterClass: cls.name,
          clientMessageId,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setChatMessages((prev) =>
          prev.map((m) =>
            m.id === clientMessageId || m.clientMessageId === clientMessageId
              ? { ...m, deliveryStatus: 'failed', verifiedByServer: false }
              : m
          )
        );
        setChatSyncOnline(false);
        setChatError(data.error || 'Message could not be delivered through WebServer.');
        return false;
      }
      if (Array.isArray(data.messages)) {
        const verified = data.verifiedByServer !== false;
        setChatMessages((prev) => mergeChatWithPending(data.messages, prev, verified));
      }
      setChatSyncOnline(true);
      if (data.discordRelayed) {
        setDiscordNotice(`Sent to ${chatDiscord.channelName} on Discord.`);
      }
      return true;
    } catch {
      setChatMessages((prev) =>
        prev.map((m) =>
          m.id === clientMessageId || m.clientMessageId === clientMessageId
            ? { ...m, deliveryStatus: 'failed', verifiedByServer: false }
            : m
        )
      );
      setChatSyncOnline(false);
      setChatError('Unable to reach WebServer — message saved locally only.');
      return false;
    } finally {
      setSendingChat(false);
    }
  };

  const handleRetryChatMessage = async (msg: ChatMessage) => {
    await handleSendChatMessage(
      msg.author,
      msg.channel,
      msg.text,
      msg.characterClassId ?? DEFAULT_MU_CLASS_ID,
      msg.clientMessageId || msg.id
    );
  };

  const castleSiegeSchedule = useMemo(
    () => computeCastleSiegeSchedule(srv.castleSiege, nowMs),
    [srv.castleSiege, nowMs]
  );

  const launcherUpdatePending = Boolean(
    remoteLauncherUpdate?.hasDiskBinary &&
      remoteLauncherUpdate.crc32 &&
      localLauncherSelf.crc32.toUpperCase() !== remoteLauncherUpdate.crc32.toUpperCase()
  );

  const canPlay =
    currentInstall.installed &&
    !srv.config.maintenanceMode &&
    !updatingLauncherSelf &&
    phase !== 'downloading' &&
    phase !== 'checking' &&
    phase !== 'installing_zip';

  const primaryCta = launcherUpdatePending && !srv.config.maintenanceMode
    ? {
        label: updatingLauncherSelf ? 'Updating...' : 'Update Launcher',
        onClick: () => {
          void runSelfUpdateLauncher();
        },
        disabled: updatingLauncherSelf || launching,
        tone: 'amber' as const,
      }
    : !currentInstall.installed
      ? {
          label: phase === 'installing_zip' ? 'Installing...' : 'Install .zip',
          onClick: handleInstallFullZipClient,
          disabled: phase === 'installing_zip',
          tone: 'cyan' as const,
        }
      : !diff.isUpToDate && !srv.config.maintenanceMode
        ? {
            label:
              phase === 'downloading'
                ? 'Updating...'
                : `Update (${diff.pendingDownloads.length})`,
            onClick: () => {
              void handleUpdateClientOnly();
            },
            disabled: phase === 'downloading' || launching,
            tone: 'amber' as const,
          }
          : {
              label: launching ? 'Launching...' : 'Play',
              onClick: handlePlayGame,
              disabled: !canPlay || launching,
              tone: 'gold' as const,
            };

  const dockStatusLine = srv.config.maintenanceMode
    ? 'MAINTENANCE'
    : launcherUpdatePending
      ? `LAUNCHER UPDATE v${remoteLauncherUpdate?.version ?? ''} (${formatBytes(remoteLauncherUpdate?.sizeBytes ?? 0)})`
      : !currentInstall.installed
        ? phase === 'installing_zip'
          ? `INSTALLING ${zipExtractPct}%`
          : `READY TO INSTALL / ${srv.fullClientZip.displayArchiveSize}`
        : phase === 'downloading'
          ? `UPDATING ${progressPct}%`
          : !diff.isUpToDate
            ? `UPDATE READY · ${diff.pendingDownloads.length} FILE(S) (${formatBytes(diff.totalDownloadBytes)})`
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

  const isDesktopFrame = viewport.width >= 1040;
  const maxFitW = Math.max(MIN_WINDOW_WIDTH, viewport.width - 32);
  const maxFitH = Math.max(MIN_WINDOW_HEIGHT, viewport.height - 84);
  const effectiveWidth = windowCfg.maximized
    ? maxFitW
    : Math.max(MIN_WINDOW_WIDTH, Math.min(maxFitW, windowCfg.width));
  const effectiveHeight = windowCfg.maximized
    ? maxFitH
    : Math.max(MIN_WINDOW_HEIGHT, Math.min(maxFitH, windowCfg.height));
  const isCompactRail = isDesktopFrame && !railExpanded;

  return (
    <div className="mx-auto flex w-full flex-col items-center px-3 py-2.5 sm:px-4">
      {/* Resizable Battle.net-Style Gaming Launcher Window (Min 1000x640, Default 1280x800–1600x1000, Maximized) */}
      <div className="glow-border-shell relative w-full max-w-full rounded-[16px] p-[1px] md:w-auto">
        <div
          data-testid="launcher-shell"
          style={isDesktopFrame ? { width: `${effectiveWidth}px`, height: `${effectiveHeight}px` } : undefined}
          className="relative z-10 flex w-full flex-col overflow-hidden rounded-[15px] bg-[#090B11]"
        >
          {/* Gothic Dark Fantasy Castles Backdrop Layer (fills full window in compact mode; stops cleanly at News sidebar border when expanded) */}
          <div
            data-testid="launcher-castles-backdrop"
            aria-hidden="true"
            className={`pointer-events-none absolute inset-y-0 left-0 z-0 overflow-hidden select-none ${
              isDesktopFrame && railExpanded ? 'right-[258px] lg:right-[272px]' : 'right-0'
            }`}
          >
            <img
              src="/assets/aistudio/bg_image_launcher_d0058289.jpg"
              alt=""
              className="h-full w-full object-cover object-center opacity-92"
            />
            <div className="absolute inset-0 bg-gradient-to-b from-[#090B11]/25 via-transparent to-[#090B11]/55" />
          </div>

          {/* Slim Desktop Window Frame Bar: WindowSize readout + Size Presets + Maximize */}
          <div className="glow-divider-b relative z-10 hidden h-[28px] shrink-0 items-center justify-between bg-[#0A0D14]/56 px-3 text-[10px] backdrop-blur-[2px] md:flex">
            <div className="flex items-center gap-2 font-mono text-[#C4C6D0]">
              <span className="h-2 w-2 rounded-full bg-[#81C995]" aria-hidden="true" />
              <span className="font-semibold tracking-wider uppercase text-[#E3E2E6]">
                Zenda MU Launcher
              </span>
              <span className="text-[#44474F]">|</span>
              <span data-testid="window-size-readout" className="tabular-nums text-[#A8C7FA]">
                {windowCfg.maximized
                  ? `Maximized (${effectiveWidth}×${effectiveHeight})`
                  : `${windowCfg.width}×${windowCfg.height}`}
              </span>
            </div>

            <div className="flex items-center gap-1">
              <button
                type="button"
                data-testid="window-preset-compact"
                onClick={() => applyWindowPreset(1000, 640, false)}
                className={`art-chip px-2 py-0.5 font-mono text-[9.5px] ${
                  !windowCfg.maximized && windowCfg.width <= 1060
                    ? 'art-chip-active text-[#D3E3FD]'
                    : 'text-[#C4C6D0] hover:text-[#E3E2E6]'
                }`}
              >
                1000×640
              </button>
              <button
                type="button"
                data-testid="window-preset-standard"
                onClick={() => applyWindowPreset(1280, 800, false)}
                className={`art-chip px-2 py-0.5 font-mono text-[9.5px] ${
                  !windowCfg.maximized && windowCfg.width === 1280
                    ? 'art-chip-active text-[#D3E3FD]'
                    : 'text-[#C4C6D0] hover:text-[#E3E2E6]'
                }`}
              >
                1280×800
              </button>
              <button
                type="button"
                data-testid="window-preset-wide"
                onClick={() => applyWindowPreset(1600, 1000, false)}
                className={`art-chip px-2 py-0.5 font-mono text-[9.5px] ${
                  !windowCfg.maximized && windowCfg.width >= 1500
                    ? 'art-chip-active text-[#D3E3FD]'
                    : 'text-[#C4C6D0] hover:text-[#E3E2E6]'
                }`}
              >
                1600×1000
              </button>
              <button
                type="button"
                data-testid="window-preset-maximize"
                onClick={() =>
                  setWindowCfg((prev) => ({ ...prev, maximized: !prev.maximized }))
                }
                aria-label={windowCfg.maximized ? 'Restore Window Size' : 'Maximize Window'}
                title={windowCfg.maximized ? 'Restore Window Size' : 'Maximize Window'}
                className={`art-chip inline-flex items-center gap-1 px-2 py-0.5 font-mono text-[9.5px] ${
                  windowCfg.maximized
                    ? 'art-chip-active text-[#D3E3FD]'
                    : 'text-[#C4C6D0] hover:text-[#E3E2E6]'
                }`}
              >
                {windowCfg.maximized ? (
                  <Minimize2 className="h-2.5 w-2.5" aria-hidden="true" />
                ) : (
                  <Maximize2 className="h-2.5 w-2.5" aria-hidden="true" />
                )}
                <span>{windowCfg.maximized ? 'Restore' : 'Max'}</span>
              </button>
            </div>
          </div>

          <div className="relative z-10 flex min-h-0 flex-1 flex-col md:flex-row">
            {/* Left/Center Gaming Main Column (~78–93% depending on compact/expanded rail) */}
            <div className="flex min-h-0 flex-1 flex-col overflow-hidden">
              <LauncherActionBar
                lolTab={lolTab}
                discordEnabled={chatDiscord.enabled}
                discordInviteUrl={resolveServerLinks(srv.config, chatDiscord).discordUrl}
                onSelectLolTab={(tab) => {
                  if (tab === 'news') setSelectedNewsId(null);
                  setLolTab(tab);
                }}
                onOpenOptions={() => setLolTab((prev) => (prev === 'config' ? 'home' : 'config'))}
                onOpenIni={() => setIniOpen(true)}
                onReplaySetup={handleReplayLauncherSetup}
              />

              {srv.config.maintenanceMode && (
                <div
                  role="alert"
                  className="flex shrink-0 items-start gap-2 border-b border-red-900/50 bg-[#3B171A] px-3.5 py-1.5 text-[11px] text-[#F2B8B5]"
                >
                  <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#F28B82]" aria-hidden="true" />
                  <span className="truncate">{srv.config.maintenanceMessage}</span>
                </div>
              )}

              {/* Center Stage: Home (Merged Servers, Realms & Castle Siege), News, Game Chat, or Gaming Configuration */}
              <div className="min-h-0 flex-1 overflow-y-auto bg-transparent">
                {lolTab === 'home' && (
                  <HomeShowcasePanel
                    servers={state.servers}
                    activeServer={srv}
                    installs={installs}
                    castleSiegeSchedule={castleSiegeSchedule}
                    liveStatus={liveStatusByServer[srv.id] ?? null}
                    onSelectServer={(nextId) => {
                      setSelectedNewsId(null);
                      onSelectServer(nextId);
                    }}
                  />
                )}

                {lolTab === 'news' && (
                  <PatchNotesTabPanel
                    news={srv.news}
                    selectedNewsId={selectedNewsId}
                    onSelectNews={setSelectedNewsId}
                    serverName={srv.config.serverName}
                  />
                )}

                {lolTab === 'chat' && (
                  <GameChatTabPanel
                    server={srv}
                    messages={chatMessages}
                    discord={chatDiscord}
                    defaultAuthor={clientOptions.rememberAccount}
                    selectedClassId={clientOptions.characterClassId ?? DEFAULT_MU_CLASS_ID}
                    sending={sendingChat}
                    syncOnline={chatSyncOnline}
                    chatError={chatError}
                    discordNotice={discordNotice}
                    onOpenProfilePicker={() => setProfileModalOpen(true)}
                    onSendMessage={handleSendChatMessage}
                    onRetryMessage={handleRetryChatMessage}
                  />
                )}

                {lolTab === 'config' && (
                  <GamingConfigPanel
                    server={srv}
                    installDir={currentInstall.installDir || srv.defaultInstallDir}
                    options={clientOptions}
                    rootConfig={activeRootConfig}
                    settingsIni={activeSettingsIni}
                    configFormat={activeConfigFormat}
                    isManualFormat={Boolean(configFormatByServer[srv.id])}
                    autoDetectedLabel={inferredConfig.label}
                    mainExe={srv.mainExe}
                    onChangeConfigFormat={(fmt) => onSaveConfigFormat(srv.id, fmt)}
                    onSave={onSaveOptions}
                    onOpenAdvancedModal={() => onOpenOptions(activeConfigFormat)}
                    onBackHome={() => setLolTab('home')}
                  />
                )}
              </div>

              <LauncherBottomDock
                activeServer={srv}
                primaryCta={primaryCta}
                phase={phase}
                progressPct={progressPct}
                statusLine={dockStatusLine}
                onOpenPatchNotes={() => {
                  setSelectedNewsId(null);
                  setLolTab('news');
                }}
                onOpenChat={() => setLolTab('chat')}
              />
            </div>

            {/* Right Gaming Sidebar: Automatically collapses into compact avatar/icons <=1060px */}
            <ServerLibraryRail
              activeServer={srv}
              accountId={clientOptions.rememberAccount}
              characterClassId={clientOptions.characterClassId ?? DEFAULT_MU_CLASS_ID}
              rootConfig={activeRootConfig}
              castleSiegeSchedule={castleSiegeSchedule}
              latestChatMessage={chatMessages[chatMessages.length - 1]}
              heroFailed={Boolean(imgFailedMap[srv.id])}
              compactRail={isCompactRail}
              onHeroError={() => setImgFailedMap((p) => ({ ...p, [srv.id]: true }))}
              onEditProfile={() => setProfileModalOpen(true)}
              onReadMore={() => {
                setSelectedNewsId(null);
                setLolTab('news');
              }}
              onSelectNewsItem={(newsId) => {
                setSelectedNewsId(newsId);
                setLolTab('news');
              }}
              onSelectHome={() => setLolTab('home')}
              onOpenChat={() => setLolTab('chat')}
              onExpandRail={() => setRailExpanded(true)}
              onCollapseRail={() => setRailExpanded(false)}
              websiteUrl={resolveServerLinks(srv.config, chatDiscord).portalUrl}
              discordUrl={resolveServerLinks(srv.config, chatDiscord).discordUrl}
            />
          </div>

          {/* Interactive Bottom-Right Drag-Resize Grip */}
          {isDesktopFrame && (
            <button
              type="button"
              data-testid="window-resize-grip"
              aria-label="Drag to resize launcher window"
              title="Drag to resize window (min 1000×640)"
              onMouseDown={handleStartDragResize}
              className="absolute right-0.5 bottom-0.5 z-30 flex h-4 w-4 cursor-nwse-resize items-end justify-end text-[#8E9099] hover:text-[#A8C7FA]"
            >
              <MoveDiagonal2 className="h-3 w-3" aria-hidden="true" />
            </button>
          )}
        </div>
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

      <PlayerProfileModal
        open={profileModalOpen}
        playerName={clientOptions.rememberAccount}
        characterClassId={clientOptions.characterClassId ?? DEFAULT_MU_CLASS_ID}
        onClose={() => setProfileModalOpen(false)}
        onSave={(nextName, nextClassId) => {
          onSaveOptions(
            {
              ...clientOptions,
              rememberAccount: nextName,
              characterClassId: nextClassId,
            },
            activeRootConfig
          );
        }}
      />
    </div>
  );
};
