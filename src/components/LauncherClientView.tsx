import React, { useCallback, useEffect, useMemo, useState } from 'react';
import JSZip from 'jszip';
import { AlertTriangle } from 'lucide-react';
import { computeCrc32Bytes, diffClientManifest, formatBytes } from '../lib/crc32';
import {
  generateLauncherIni,
  normalizeAssetsDir,
  parseLauncherIni,
} from '../lib/launcherIni';
import { getNextEventCountdown } from '../lib/mainExeEngine';
import { parseRootConfigIni, type RootConfigIni } from '../lib/rootConfigIni';
import { getActiveServer } from '../lib/seedState';
import type {
  AutoUpdateManifest,
  ClientInstallRecord,
  ClientOptions,
  LaunchHandshakeResponse,
  LocalFileMap,
  WebServerState,
} from '../lib/types';
import { ClientIniModal } from './ClientIniModal';
import { AutoUpdateModule, type AutoUpdatePhase } from './launcher/AutoUpdateModule';
import { HomeShowcasePanel } from './launcher/HomeShowcasePanel';
import { LauncherActionBar, type LolClientTab } from './launcher/LauncherActionBar';
import { LauncherBootstrapScreen } from './launcher/LauncherBootstrapScreen';
import { LauncherBottomDock } from './launcher/LauncherBottomDock';
import { LaunchHandshakePanel } from './launcher/LaunchHandshakePanel';
import { PatchNotesTabPanel } from './launcher/PatchNotesTabPanel';
import { RealmsEventsTabPanel } from './launcher/RealmsEventsTabPanel';
import { ServerLibraryRail } from './launcher/ServerLibraryRail';
import { ZipInstallerModule } from './launcher/ZipInstallerModule';

interface LauncherClientViewProps {
  state: WebServerState;
  selectedServerId: string;
  onSelectServer: (serverId: string) => void;
  clientOptions: ClientOptions;
  rootConfigByServer: Record<string, RootConfigIni>;
  onSaveServerRootConfig: (serverId: string, cfg: RootConfigIni) => void;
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

  const parsedIni = useMemo(() => parseLauncherIni(clientIniText), [clientIniText]);
  const assetsDirWin = normalizeAssetsDir(parsedIni.assetsDir).replace(/\//g, '\\');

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

  const [zipDownloadPct, setZipDownloadPct] = useState(0);
  const [zipExtractPct, setZipExtractPct] = useState(0);
  const [zipActiveEntry, setZipActiveEntry] = useState('');
  const [zipBytesSummary, setZipBytesSummary] = useState('');

  const [phase, setPhase] = useState<AutoUpdatePhase>(() =>
    currentInstall.installed ? 'ready' : 'not_installed'
  );
  const [statusMessage, setStatusMessage] = useState<string>('');
  const [progressPct, setProgressPct] = useState<number>(100);
  const [currentFile, setCurrentFile] = useState<string>('');
  const [transferredText, setTransferredText] = useState<string>('');
  const [launchResult, setLaunchResult] = useState<LaunchHandshakeResponse | null>(null);
  const [launching, setLaunching] = useState(false);

  const diff = useMemo(
    () => diffClientManifest(srv.patches, currentLocalFiles),
    [srv.patches, currentLocalFiles]
  );

  useEffect(() => {
    setLaunchResult(null);
    setCurrentFile('');
    if (!currentInstall.installed) {
      setPhase((prev) => (prev === 'installing_zip' ? prev : 'not_installed'));
      setProgressPct(0);
      setTransferredText('');
      setStatusMessage(
        `${srv.config.serverName} is not installed yet. Download & install ${srv.fullClientZip.packageName} first.`
      );
      return;
    }

    if (srv.config.maintenanceMode) {
      setPhase('maintenance');
      setStatusMessage(srv.config.maintenanceMessage);
      setProgressPct(100);
      return;
    }

    if (!diff.isUpToDate) {
      setPhase('outdated');
      setProgressPct(0);
      setTransferredText(
        `${diff.pendingDownloads.length} file(s) · ${formatBytes(diff.totalDownloadBytes)} pending`
      );
      setStatusMessage(
        `${diff.pendingDownloads.length} delta update(s) available for ${srv.shortCode} v${srv.config.clientVersion}.`
      );
    } else {
      setPhase('ready');
      setProgressPct(100);
      setTransferredText('');
      setStatusMessage(
        `${srv.config.serverName} v${srv.config.clientVersion} verified (${srv.patches.length} files, IEEE CRC32 match).`
      );
    }
  }, [
    srv.id,
    srv.shortCode,
    srv.config.serverName,
    srv.config.maintenanceMode,
    srv.config.maintenanceMessage,
    srv.config.clientVersion,
    srv.fullClientZip.packageName,
    srv.patches.length,
    currentInstall.installed,
    diff.isUpToDate,
    diff.pendingDownloads.length,
    diff.totalDownloadBytes,
  ]);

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

  const handleInstallFullZipClient = async () => {
    const targetSrvId = srv.id;
    const targetDir = currentInstall.installDir || srv.defaultInstallDir;
    setLolTab('install');
    setPhase('installing_zip');
    setZipDownloadPct(0);
    setZipExtractPct(0);
    setZipActiveEntry(`Connecting to ${srv.fullClientZip.packageName}...`);
    setZipBytesSummary('');
    setLaunchResult(null);
    setStatusMessage(`Downloading ${srv.fullClientZip.packageName} (.zip archive)...`);

    try {
      const res = await fetch(`/api/servers/${targetSrvId}/client-package.zip`);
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
              contentLength > 0 ? Math.min(100, Math.round((received / contentLength) * 100)) : 55;
            setZipDownloadPct(dlPct);
            setZipExtractPct(Math.min(40, Math.round(dlPct * 0.4)));
            setZipBytesSummary(
              contentLength > 0
                ? `${formatBytes(received)} / ${formatBytes(contentLength)}`
                : `${formatBytes(received)} streamed`
            );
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

      setZipDownloadPct(100);
      setStatusMessage(`Unpacking ${srv.fullClientZip.packageName} into ${targetDir}...`);

      const zip = await JSZip.loadAsync(archiveBytes);
      const fileEntries = Object.values(zip.files).filter((f) => !f.dir);
      const nextLocalFiles: LocalFileMap = {};
      let extractedRootCfg: RootConfigIni | null = null;

      for (let i = 0; i < fileEntries.length; i++) {
        const zf = fileEntries[i];
        setZipActiveEntry(`Extracting ${zf.name} -> ${targetDir}\\${zf.name.replace(/\//g, '\\')}`);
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
        setProgressPct(extractPct);
        await new Promise((r) => setTimeout(r, 70));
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
      setZipActiveEntry('');
      setPhase('ready');
      setProgressPct(100);
      setStatusMessage(
        `Installed ${fileEntries.length} files from ${srv.fullClientZip.packageName}. AutoUpdate verified!`
      );
    } catch (err) {
      setPhase('error');
      setStatusMessage(
        `Client .zip installation failed: ${err instanceof Error ? err.message : 'Unknown error'}`
      );
    }
  };

  const handleUninstallClient = () => {
    setLaunchResult(null);
    setFilesByServer((prev) => ({ ...prev, [srv.id]: {} }));
    setInstalls((prev) => ({
      ...prev,
      [srv.id]: {
        installed: false,
        installDir: currentInstall.installDir || srv.defaultInstallDir,
        archiveFileName: srv.fullClientZip.packageName,
      },
    }));
  };

  const checkManifest = useCallback(async () => {
    if (!currentInstall.installed) return;
    setPhase('checking');
    setStatusMessage(`Checking AutoUpdate manifest for ${srv.shortCode}...`);
    try {
      const res = await fetch(`/api/servers/${srv.id}/manifest`);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const manifest = (await res.json()) as AutoUpdateManifest;

      if (manifest.maintenanceMode) {
        setPhase('maintenance');
        setStatusMessage(manifest.maintenanceMessage);
        setProgressPct(100);
        return;
      }

      const nextDiff = diffClientManifest(manifest.files, currentLocalFiles);
      if (nextDiff.isUpToDate) {
        setPhase('ready');
        setProgressPct(100);
        setTransferredText('');
        setStatusMessage(
          `${srv.config.serverName} v${manifest.clientVersion} verified (${manifest.files.length} files, IEEE CRC32 match).`
        );
      } else {
        setPhase('outdated');
        setProgressPct(0);
        setTransferredText(
          `${nextDiff.pendingDownloads.length} file(s) · ${formatBytes(nextDiff.totalDownloadBytes)} pending`
        );
        setStatusMessage(
          `${nextDiff.pendingDownloads.length} delta file(s) outdated. Click Update to patch.`
        );
      }
    } catch (err) {
      setPhase('error');
      setStatusMessage(
        `Unable to reach AutoUpdate manifest: ${err instanceof Error ? err.message : 'Unknown error'}`
      );
    }
  }, [currentInstall.installed, currentLocalFiles, srv.config.serverName, srv.id, srv.shortCode]);

  const runDownloadUpdates = async () => {
    if (!currentInstall.installed) return;
    setLolTab('install');
    setPhase('downloading');
    setProgressPct(0);
    setLaunchResult(null);

    try {
      const res = await fetch(`/api/servers/${srv.id}/manifest`);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const manifest = (await res.json()) as AutoUpdateManifest;

      if (manifest.maintenanceMode) {
        setPhase('maintenance');
        setStatusMessage(manifest.maintenanceMessage);
        return;
      }

      const currentDiff = diffClientManifest(manifest.files, currentLocalFiles);
      const queue = currentDiff.pendingDownloads;
      if (queue.length === 0) {
        setPhase('ready');
        setProgressPct(100);
        setStatusMessage(`${srv.config.serverName} v${manifest.clientVersion} is up to date.`);
        return;
      }

      const updatedLocal: LocalFileMap = { ...currentLocalFiles };
      let downloadedBytes = 0;

      for (let i = 0; i < queue.length; i++) {
        const entry = queue[i];
        setCurrentFile(entry.relativePath);
        setStatusMessage(`Patching delta ${entry.relativePath} (${i + 1}/${queue.length})...`);

        const cleanPath = entry.relativePath.replace(/^\/+/, '');
        const fileRes = await fetch(`/api/servers/${srv.id}/updates/${cleanPath}`);
        if (!fileRes.ok) {
          throw new Error(`Failed downloading ${entry.relativePath} (HTTP ${fileRes.status})`);
        }
        const buf = new Uint8Array(await fileRes.arrayBuffer());
        const verifiedCrc = computeCrc32Bytes(buf);

        if (verifiedCrc !== entry.crc32.toUpperCase()) {
          throw new Error(
            `CRC32 mismatch on ${entry.relativePath}: expected ${entry.crc32}, got ${verifiedCrc}`
          );
        }

        updatedLocal[entry.relativePath] = {
          crc32: verifiedCrc,
          sizeBytes: buf.byteLength,
        };
        downloadedBytes += buf.byteLength;
        const pct = Math.round(((i + 1) / queue.length) * 100);
        setProgressPct(pct);
        setTransferredText(
          `${formatBytes(downloadedBytes)} / ${formatBytes(currentDiff.totalDownloadBytes)}`
        );
        await new Promise((r) => setTimeout(r, 150));
      }

      setFilesByServer((prev) => ({ ...prev, [srv.id]: updatedLocal }));
      setCurrentFile('');
      setPhase('ready');
      setStatusMessage(
        `Patched ${queue.length} delta file(s) to v${manifest.clientVersion}. Ready to Play!`
      );
    } catch (err) {
      setPhase('error');
      setStatusMessage(err instanceof Error ? err.message : 'AutoUpdate failed');
    }
  };

  const simulateOutdatedClient = () => {
    if (!currentInstall.installed) return;
    setLaunchResult(null);
    const corrupted: LocalFileMap = { ...currentLocalFiles };
    const firstKey = srv.patches[0]?.relativePath;
    if (firstKey && corrupted[firstKey]) {
      corrupted[firstKey] = { ...corrupted[firstKey], crc32: 'DEADBEEF' };
    }
    if (srv.patches[1]) {
      delete corrupted[srv.patches[1].relativePath];
    }
    setFilesByServer((prev) => ({ ...prev, [srv.id]: corrupted }));
  };

  const handlePlayGame = async () => {
    setLaunching(true);
    try {
      await onRefreshState();
      const res = await fetch(`/api/servers/${srv.id}/launch-handshake`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          launcherVersion: srv.config.minLauncherVersion,
          localFiles: currentLocalFiles,
          clientOptions,
          rootConfigIni: activeRootConfig,
          clientDirectory: currentInstall.installDir || srv.defaultInstallDir,
        }),
      });
      const data = (await res.json()) as LaunchHandshakeResponse;
      setLaunchResult(data);
    } catch (err) {
      setStatusMessage(
        `Launch handshake failed: ${err instanceof Error ? err.message : 'Network error'}`
      );
    } finally {
      setLaunching(false);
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
    diff.isUpToDate &&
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
          label: phase === 'downloading' ? 'Updating...' : 'Update',
          onClick: runDownloadUpdates,
          disabled: phase === 'downloading',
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
      ? `EXTRACTING ${zipExtractPct}%`
      : `.ZIP READY / ${srv.fullClientZip.displayArchiveSize}`
    : !diff.isUpToDate
      ? `OUTDATED (${diff.pendingDownloads.length})`
      : `PATCHING 100% / v${srv.config.clientVersion}`;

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
      {/* 800x600 Gaming League-Style Hextech Client Window */}
      <div
        data-testid="launcher-shell"
        className="flex w-full max-w-[800px] flex-col overflow-hidden rounded-sm border-2 border-[#785A28] bg-[#040B16] shadow-[0_24px_60px_rgba(0,0,0,0.85)] md:h-[600px] md:w-[800px] md:flex-row"
      >
        {/* Left/Center Gaming Main Column (~584px on 800px shell) */}
        <div className="flex min-h-0 flex-1 flex-col overflow-hidden">
          <LauncherActionBar
            lolTab={lolTab}
            hasPendingWork={!currentInstall.installed || !diff.isUpToDate}
            onSelectLolTab={setLolTab}
            onOpenOptions={onOpenOptions}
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

          {/* Scrollable / Responsive Center Stage */}
          <div className="min-h-0 flex-1 overflow-y-auto bg-[radial-gradient(ellipse_at_top,#0C1E38_0%,#040B16_75%)]">
            {lolTab === 'home' && (
              <HomeShowcasePanel
                server={srv}
                isInstalled={currentInstall.installed}
                pendingCount={diff.pendingDownloads.length}
                castleSiegeTimer={castleSiegeTimer}
                rootConfig={activeRootConfig}
                heroFailed={Boolean(imgFailedMap[srv.id])}
                onHeroError={() => setImgFailedMap((p) => ({ ...p, [srv.id]: true }))}
                onReadMore={() => setLolTab('news')}
                onOpenEvents={() => setLolTab('events')}
                onOpenUpdates={() => setLolTab('install')}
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

            {lolTab === 'install' && (
              <div
                id="launcher-panel-install"
                role="tabpanel"
                aria-labelledby="launcher-tab-install"
                className="p-4"
              >
                {!currentInstall.installed ? (
                  <ZipInstallerModule
                    server={srv}
                    installDir={currentInstall.installDir}
                    onChangeInstallDir={(dir) =>
                      setInstalls((prev) => ({
                        ...prev,
                        [srv.id]: { ...currentInstall, installDir: dir },
                      }))
                    }
                    isInstallingZip={phase === 'installing_zip'}
                    zipDownloadPct={zipDownloadPct}
                    zipExtractPct={zipExtractPct}
                    zipActiveEntry={zipActiveEntry}
                    zipBytesSummary={zipBytesSummary}
                    onStartInstallZip={handleInstallFullZipClient}
                  />
                ) : (
                  <AutoUpdateModule
                    server={srv}
                    phase={phase}
                    statusMessage={statusMessage}
                    progressPct={progressPct}
                    transferredText={transferredText}
                    currentFile={currentFile}
                    installDir={currentInstall.installDir}
                    launcherDir={launcherDir}
                    assetsDirWin={assetsDirWin}
                    pendingCount={diff.pendingDownloads.length}
                    isUpToDate={diff.isUpToDate}
                    clientOptions={clientOptions}
                    rootConfig={activeRootConfig}
                    onVerifyUpdates={checkManifest}
                    onSimulateOutdated={simulateOutdatedClient}
                    onUninstallClient={handleUninstallClient}
                    onRunDeltaUpdate={runDownloadUpdates}
                  />
                )}
              </div>
            )}
          </div>

          <LauncherBottomDock
            servers={state.servers}
            activeServer={srv}
            primaryCta={primaryCta}
            phase={phase}
            progressPct={progressPct}
            statusLine={dockStatusLine}
            isInstalled={currentInstall.installed}
            onSelectServer={onSelectServer}
            onOpenPatchNotes={() => setLolTab('news')}
            onOpenUpdatesPanel={() => setLolTab('install')}
          />
        </div>

        {/* Right Gaming Sidebar: Profile + Multi-Server Selector + Active Realms */}
        <ServerLibraryRail
          servers={state.servers}
          activeServer={srv}
          installs={installs}
          filesByServer={filesByServer}
          accountId={clientOptions.rememberAccount}
          rootConfig={activeRootConfig}
          realms={srv.realms}
          websiteUrl={srv.config.websiteUrl}
          discordUrl={srv.config.discordUrl}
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
