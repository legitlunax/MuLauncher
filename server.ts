import crypto from 'node:crypto';
import fs from 'node:fs';
import net from 'node:net';
import path from 'node:path';
import express from 'express';
import JSZip from 'jszip';
import { build as viteBuild, createServer as createViteServer } from 'vite';
import {
  appendChatMessage,
  buildDiscordWebhookPayload,
  getRecentChatMessages,
  MAX_CHAT_MESSAGES,
  validateChatInput,
} from './src/lib/chatEngine';
import { computeCrc32Bytes, createCrc32Stream, formatBytes } from './src/lib/crc32';
import {
  generateAppManifest,
  generateBuildBat,
  generateCsproj,
  generateLauncherCs,
  generateReadmeMd,
} from './src/lib/launcherGenerator';
import {
  generateLauncherIni,
  generateVersionDat,
  normalizeAssetsDir,
  resolveClientZipUrl,
  resolveExternalLink,
  resolveWebServerOrigin,
  sanitizeExternalLinkInput,
} from './src/lib/launcherIni';
import {
  buildMainExeCliArgs,
  buildRegistryEntries,
  bumpPatchVersion,
  DEFAULT_CLIENT_OPTIONS,
  evaluateLaunchPreflight,
  formatPatchListTxt,
  validateMainExeConfig,
} from './src/lib/mainExeEngine';
import {
  getMuClassById,
  MU_CHARACTER_CLASSES,
  resolveMuClassId,
} from './src/lib/muClasses';
import { normalizeServerCardColor } from './src/lib/serverColors';
import {
  GRAPHICS_PRESET_LABELS,
  type RootConfigIni,
  serializeRootConfigIni,
} from './src/lib/rootConfigIni';
import { createInitialWebServerState, getActiveServer } from './src/lib/seedState';
import {
  type ClientConfigFormat,
  createDefaultSettingsIni,
  CUSTOM_INTERFACE_LABELS,
  serializeSettingsIni,
  type SettingsIniConfig,
} from './src/lib/settingsIni';
import {
  generateXamppAdminPhp,
  generateXamppApiPhp,
  generateXamppHtaccess,
  generateXamppIndexPhp,
  generateXamppSetupMd,
} from './src/lib/xamppGenerator';
import {
  type CastleSiegeConfig,
  createDefaultCastleSiegeConfig,
  normalizeCastleSiegeConfig,
  parseCastleSiegeEventDat,
  serializeCastleSiegeEventDat,
} from './src/lib/castleSiege';
import {
  compareVersions,
  type DiskUpdateFileInfo,
  inferPatchCategory,
  isValidZipMagicBytes,
  mergeDiskFilesIntoPatches,
  normalizeRelativePatchPath,
  sanitizeClientZipFilename,
  shouldIgnoreUpdateFile,
} from './src/lib/updateFolder';
import type {
  AutoUpdateManifest,
  ChatChannel,
  ChatMessage,
  ClientOptions,
  DiscordConfig,
  FullClientZipPackage,
  LauncherUpdateInfo,
  LocalFileMap,
  MainExeRequirements,
  NewsItem,
  PatchEntry,
  ServerConfig,
  ServerProfile,
  ServerRealm,
  WebServerState,
} from './src/lib/types';

const PORT = 3000;
const DATA_DIR = path.resolve(process.cwd(), 'data');
const STATE_FILE = path.join(DATA_DIR, 'webserver-state.json');
const UPDATES_DIR = path.resolve(process.cwd(), 'updates');
const LAUNCHER_UPDATE_DIR = path.join(UPDATES_DIR, 'launcher');
const CLIENTS_DIR = path.resolve(process.cwd(), 'clients');
const MAX_XAMPP_EMBED_ZIP_BYTES = 64 * 1024 * 1024;
const DEFAULT_WEBSERVER_PASSWORD = 'LegitServer2026-';
const WEBSERVER_PASSWORD = (
  process.env.WEBSERVER_PASSWORD ||
  process.env.ADMIN_API_KEY ||
  DEFAULT_WEBSERVER_PASSWORD
).trim();
const TELEMETRY_API_KEY = (process.env.TELEMETRY_API_KEY || '').trim();

function computeSha256(buf: Buffer): string {
  return crypto.createHash('sha256').update(buf).digest('hex');
}

function verifySecretToken(provided: string, expected: string): boolean {
  if (!expected) return true;
  if (!provided) return false;
  const a = Buffer.from(provided, 'utf8');
  const b = Buffer.from(expected, 'utf8');
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

function extractRequestToken(req: express.Request, extraHeaderName?: string): string {
  if (extraHeaderName) {
    const custom = req.get(extraHeaderName);
    if (custom && custom.trim()) return custom.trim();
  }
  const adminHdr = req.get('x-admin-key');
  if (adminHdr && adminHdr.trim()) return adminHdr.trim();
  const auth = req.get('authorization');
  if (auth && /^Bearer\s+/i.test(auth)) {
    return auth.replace(/^Bearer\s+/i, '').trim();
  }
  return '';
}

function hasValidAdminAuth(req: express.Request): boolean {
  return verifySecretToken(extractRequestToken(req), WEBSERVER_PASSWORD);
}

function hasValidTelemetryAuth(req: express.Request): boolean {
  const token = extractRequestToken(req, 'x-telemetry-key');
  if (TELEMETRY_API_KEY && verifySecretToken(token, TELEMETRY_API_KEY)) return true;
  if (verifySecretToken(token, WEBSERVER_PASSWORD)) return true;
  return false;
}

function sanitizeStateForClient(targetState: WebServerState): WebServerState {
  return {
    ...targetState,
    servers: targetState.servers.map((s) => ({
      ...s,
      discord: {
        ...s.discord,
        webhookUrl: s.discord.webhookUrl ? '***CONFIGURED***' : '',
      },
    })),
  };
}

interface TcpProbeResult {
  host: string;
  port: number;
  online: boolean;
  latencyMs: number | null;
  error?: string;
  checkedAt: string;
}

const tcpProbeCache = new Map<string, { expiresAt: number; result: TcpProbeResult }>();

function probeTcpHostPort(
  host: string,
  port: number,
  timeoutMs: number = 1500
): Promise<TcpProbeResult> {
  const cleanHost = (host || '').trim();
  const cleanPort = Number(port) || 44405;
  const checkedAt = new Date().toISOString();
  if (!cleanHost || !Number.isInteger(cleanPort) || cleanPort < 1 || cleanPort > 65535) {
    return Promise.resolve({
      host: cleanHost,
      port: cleanPort,
      online: false,
      latencyMs: null,
      error: 'Invalid host or port',
      checkedAt,
    });
  }
  return new Promise((resolve) => {
    const started = Date.now();
    let settled = false;
    const socket = new net.Socket();
    const finish = (online: boolean, error?: string) => {
      if (settled) return;
      settled = true;
      try {
        socket.destroy();
      } catch {
        // Ignore socket cleanup error
      }
      resolve({
        host: cleanHost,
        port: cleanPort,
        online,
        latencyMs: online ? Math.max(1, Date.now() - started) : null,
        ...(error ? { error } : {}),
        checkedAt: new Date().toISOString(),
      });
    };
    socket.setTimeout(timeoutMs);
    socket.once('connect', () => finish(true));
    socket.once('timeout', () => finish(false, 'Connection timed out'));
    socket.once('error', (err) => finish(false, err.message || 'Unreachable'));
    try {
      socket.connect(cleanPort, cleanHost);
    } catch (err) {
      finish(false, err instanceof Error ? err.message : 'Connect failed');
    }
  });
}

async function getCachedTcpProbe(
  host: string,
  port: number,
  forceRefresh: boolean = false
): Promise<TcpProbeResult> {
  const key = `${host.trim().toLowerCase()}:${Number(port) || 44405}`;
  const now = Date.now();
  const cached = tcpProbeCache.get(key);
  if (!forceRefresh && cached && cached.expiresAt > now) {
    return cached.result;
  }
  const result = await probeTcpHostPort(host, port, 1500);
  tcpProbeCache.set(key, { expiresAt: now + 15_000, result });
  return result;
}

function getServerClientsDir(serverId: string): string | null {
  const safeId = path.basename(serverId.replace(/[^a-zA-Z0-9._-]/g, ''));
  if (!safeId) return null;
  const resolved = path.resolve(CLIENTS_DIR, safeId);
  if (!resolved.startsWith(CLIENTS_DIR + path.sep)) return null;
  return resolved;
}

function ensureClientsFoldersExist(targetState: WebServerState): void {
  fs.mkdirSync(CLIENTS_DIR, { recursive: true });
  const readmePath = path.join(CLIENTS_DIR, 'README.txt');
  if (!fs.existsSync(readmePath)) {
    fs.writeFileSync(
      readmePath,
      [
        'MuOnline Per-Server Full Client .zip Hosting Folder',
        '==================================================',
        'Upload client.zip through Server Admin UI, or drop archives inside clients/<serverId>/<Name>.zip.',
        'When present, /api/servers/<serverId>/client-package.zip streams the hosted archive directly.',
      ].join('\n') + '\n',
      'utf8'
    );
  }
  for (const srv of targetState.servers) {
    const dir = getServerClientsDir(srv.id);
    if (dir) fs.mkdirSync(dir, { recursive: true });
  }
}

function resolveUploadedClientZipPath(
  srv: ServerProfile
): { filePath: string; fileName: string; isIsolated: boolean } | null {
  const srvDir = getServerClientsDir(srv.id);
  if (srvDir && fs.existsSync(srvDir)) {
    const preferredName = srv.fullClientZip.uploadedFileName
      ? path.basename(srv.fullClientZip.uploadedFileName)
      : '';
    if (preferredName) {
      const preferredPath = path.resolve(srvDir, preferredName);
      if (
        preferredPath.startsWith(srvDir + path.sep) &&
        fs.existsSync(preferredPath) &&
        fs.statSync(preferredPath).isFile()
      ) {
        return { filePath: preferredPath, fileName: preferredName, isIsolated: true };
      }
    }
    try {
      const entries = fs.readdirSync(srvDir, { withFileTypes: true });
      const zipEntry = entries.find(
        (e) => e.isFile() && e.name.toLowerCase().endsWith('.zip')
      );
      if (zipEntry) {
        return {
          filePath: path.join(srvDir, zipEntry.name),
          fileName: zipEntry.name,
          isIsolated: true,
        };
      }
    } catch {
      // Ignore unreadable dir
    }
  }

  const pkgBase = path.basename((srv.fullClientZip.packageName || '').trim());
  if (pkgBase && pkgBase.toLowerCase().endsWith('.zip')) {
    const sharedPath = path.resolve(CLIENTS_DIR, pkgBase);
    if (
      sharedPath.startsWith(CLIENTS_DIR + path.sep) &&
      fs.existsSync(sharedPath) &&
      fs.statSync(sharedPath).isFile()
    ) {
      return { filePath: sharedPath, fileName: pkgBase, isIsolated: false };
    }
  }
  return null;
}

async function computeFileHashesStreaming(
  filePath: string
): Promise<{ sizeBytes: number; crc32: string; sha256: string }> {
  return new Promise((resolve, reject) => {
    const crc = createCrc32Stream();
    const sha = crypto.createHash('sha256');
    let sizeBytes = 0;
    const stream = fs.createReadStream(filePath);
    stream.on('data', (chunk: Buffer | string) => {
      const buf = typeof chunk === 'string' ? Buffer.from(chunk) : chunk;
      sizeBytes += buf.byteLength;
      crc.update(buf);
      sha.update(buf);
    });
    stream.on('error', reject);
    stream.on('end', () => {
      resolve({
        sizeBytes,
        crc32: crc.digestHex(),
        sha256: sha.digest('hex'),
      });
    });
  });
}

async function syncUploadedClientZipsAsync(
  currentState: WebServerState
): Promise<{ state: WebServerState; changed: boolean }> {
  ensureClientsFoldersExist(currentState);
  let changed = false;
  const nextServers = await Promise.all(
    currentState.servers.map(async (srv) => {
      const found = resolveUploadedClientZipPath(srv);
      if (!found) {
        if (
          srv.fullClientZip.uploadedFileName ||
          srv.fullClientZip.uploadedSizeBytes ||
          srv.fullClientZip.uploadedCrc32 ||
          srv.fullClientZip.uploadedSha256 ||
          srv.fullClientZip.uploadedAt
        ) {
          changed = true;
          const nextZip = { ...srv.fullClientZip };
          delete nextZip.uploadedFileName;
          delete nextZip.uploadedSizeBytes;
          delete nextZip.uploadedCrc32;
          delete nextZip.uploadedSha256;
          delete nextZip.uploadedAt;
          return { ...srv, fullClientZip: nextZip };
        }
        return srv;
      }

      const stat = fs.statSync(found.filePath);
      const alreadySynced =
        srv.fullClientZip.uploadedFileName === found.fileName &&
        srv.fullClientZip.uploadedSizeBytes === stat.size &&
        Boolean(srv.fullClientZip.uploadedCrc32);
      if (alreadySynced) return srv;

      const hashes = await computeFileHashesStreaming(found.filePath);
      changed = true;
      return {
        ...srv,
        fullClientZip: {
          ...srv.fullClientZip,
          packageName: found.fileName,
          displayArchiveSize: formatBytes(hashes.sizeBytes),
          uploadedFileName: found.fileName,
          uploadedSizeBytes: hashes.sizeBytes,
          uploadedCrc32: hashes.crc32,
          uploadedSha256: hashes.sha256,
          uploadedAt: stat.mtime.toISOString(),
        },
      };
    })
  );

  return {
    state: changed ? { ...currentState, servers: nextServers } : currentState,
    changed,
  };
}

function resolveDiskPatchPath(serverId: string, relativePath: string): string | null {
  const safeId = path.basename(serverId.replace(/[^a-zA-Z0-9._-]/g, ''));
  if (!safeId) return null;
  const serverDir = path.resolve(UPDATES_DIR, safeId);
  const cleanRel = normalizeRelativePatchPath(relativePath);
  if (!cleanRel || cleanRel.includes('..')) return null;
  const target = path.resolve(serverDir, cleanRel);
  if (!target.startsWith(serverDir + path.sep) && target !== serverDir) return null;
  return target;
}

function findLauncherDiskBinary(): { filePath: string; fileName: string } | null {
  if (!fs.existsSync(LAUNCHER_UPDATE_DIR)) return null;
  try {
    const entries = fs.readdirSync(LAUNCHER_UPDATE_DIR, { withFileTypes: true });
    const exeMatch = entries.find(
      (e) => e.isFile() && e.name.toLowerCase() === 'launcher.exe'
    );
    if (exeMatch) {
      return {
        filePath: path.join(LAUNCHER_UPDATE_DIR, exeMatch.name),
        fileName: exeMatch.name,
      };
    }
  } catch {
    return null;
  }
  return null;
}

function ensureUpdateFoldersExist(targetState: WebServerState): void {
  fs.mkdirSync(UPDATES_DIR, { recursive: true });
  fs.mkdirSync(LAUNCHER_UPDATE_DIR, { recursive: true });
  const launcherGuide = path.join(LAUNCHER_UPDATE_DIR, 'DROP-FILES-HERE.txt');
  if (!fs.existsSync(launcherGuide)) {
    fs.writeFileSync(
      launcherGuide,
      [
        'MuOnline Launcher Self-Update Drop Folder',
        '=======================================',
        'Drop your newly compiled Launcher.exe here (updates/launcher/Launcher.exe).',
        'The WebServer automatically detects it, computes CRC32 + SHA-256,',
        'and pushes Launcher self-updates to connected clients via /api/launcher-update.',
        'Optional: place version.txt containing e.g. 2.4.1 to set the exact release version.',
      ].join('\n') + '\n',
      'utf8'
    );
  }
  for (const srv of targetState.servers) {
    const srvDir = path.join(UPDATES_DIR, srv.id);
    fs.mkdirSync(srvDir, { recursive: true });
    const guidePath = path.join(srvDir, 'DROP-FILES-HERE.txt');
    if (!fs.existsSync(guidePath)) {
      fs.writeFileSync(
        guidePath,
        [
          `${srv.config.serverName} (${srv.shortCode}) — Client Update Drop Folder`,
          '==================================================================',
          `Drop updated client files and folders directly inside updates/${srv.id}/`,
          'Examples:',
          `  updates/${srv.id}/main.exe`,
          `  updates/${srv.id}/Main.dll`,
          `  updates/${srv.id}/Data/Local/ServerList.bmd`,
          `  updates/${srv.id}/Data/World1/EncTerrain1.att`,
          '',
          'The WebServer automatically detects files, computes IEEE CRC32 + SHA-256,',
          'updates the manifest, and updates Launcher.exe clients automatically.',
        ].join('\n') + '\n',
        'utf8'
      );
    }
  }
}

function walkDiskUpdateFiles(rootDir: string): DiskUpdateFileInfo[] {
  if (!fs.existsSync(rootDir)) return [];
  const results: DiskUpdateFileInfo[] = [];
  const visit = (dir: string, relBase: string) => {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, entry.name);
      const rel = relBase ? `${relBase}/${entry.name}` : entry.name;
      if (entry.isDirectory()) {
        if (!entry.name.startsWith('.')) visit(full, rel);
      } else if (entry.isFile()) {
        if (shouldIgnoreUpdateFile(rel)) continue;
        try {
          const buf = fs.readFileSync(full);
          const stat = fs.statSync(full);
          results.push({
            relativePath: normalizeRelativePatchPath(rel),
            sizeBytes: buf.byteLength,
            crc32: computeCrc32Bytes(buf),
            sha256: computeSha256(buf),
            updatedAt: stat.mtime.toISOString(),
          });
        } catch {
          // Ignore file currently locked while being copied
        }
      }
    }
  };
  visit(rootDir, '');
  return results;
}

function syncLauncherUpdateState(
  currentState: WebServerState,
  autoBumpOnBinaryChange: boolean
): { launcherUpdate: LauncherUpdateInfo; changed: boolean } {
  const primary = getActiveServer(currentState);
  const existing = currentState.launcherUpdate;
  const baseVersion = existing?.version || primary.config.minLauncherVersion || '2.4.0';
  const versionTxtPath = path.join(LAUNCHER_UPDATE_DIR, 'version.txt');
  let explicitVersion = '';
  if (fs.existsSync(versionTxtPath)) {
    try {
      explicitVersion = fs.readFileSync(versionTxtPath, 'utf8').trim().replace(/^v/i, '');
    } catch {
      explicitVersion = '';
    }
  }

  const foundExe = findLauncherDiskBinary();
  if (foundExe) {
    const buf = fs.readFileSync(foundExe.filePath);
    const stat = fs.statSync(foundExe.filePath);
    const crc32 = computeCrc32Bytes(buf);
    const sha256 = computeSha256(buf);
    const binaryChanged =
      !existing?.hasDiskBinary ||
      existing.sha256 !== sha256 ||
      existing.sizeBytes !== buf.byteLength;

    let nextVer = explicitVersion || baseVersion;
    if (!explicitVersion && binaryChanged && autoBumpOnBinaryChange) {
      nextVer = bumpPatchVersion(baseVersion);
    }

    const nextInfo: LauncherUpdateInfo = {
      version: nextVer,
      executableName: foundExe.fileName,
      sizeBytes: buf.byteLength,
      crc32,
      sha256,
      releaseNotes:
        existing?.releaseNotes ||
        'Launcher.exe binary updated automatically from updates/launcher/.',
      updatedAt: stat.mtime.toISOString(),
      hasDiskBinary: true,
      source: 'disk',
    };
    const changed =
      !existing ||
      existing.hasDiskBinary !== nextInfo.hasDiskBinary ||
      existing.sha256 !== nextInfo.sha256 ||
      existing.version !== nextInfo.version;
    return { launcherUpdate: nextInfo, changed };
  }

  const kitFallback: LauncherUpdateInfo = {
    version: explicitVersion || baseVersion,
    executableName: 'Launcher.exe',
    sizeBytes: existing?.hasDiskBinary ? 0 : (existing?.sizeBytes ?? 0),
    crc32: existing?.hasDiskBinary ? '' : (existing?.crc32 ?? ''),
    sha256: existing?.hasDiskBinary ? '' : (existing?.sha256 ?? ''),
    releaseNotes:
      existing?.releaseNotes ||
      'Drop compiled Launcher.exe into updates/launcher/ to push self-updates to players.',
    updatedAt: existing?.updatedAt || new Date().toISOString(),
    hasDiskBinary: false,
    source: 'kit',
  };
  const changed =
    !existing ||
    existing.hasDiskBinary !== false ||
    existing.version !== kitFallback.version;
  return { launcherUpdate: kitFallback, changed };
}

function scanAndSyncAllUpdateFolders(
  currentState: WebServerState,
  options?: { autoBumpOnChange?: boolean; targetServerId?: string }
): {
  state: WebServerState;
  changed: boolean;
  stats: { added: number; updated: number; removed: number; totalDiskFiles: number };
} {
  ensureUpdateFoldersExist(currentState);
  let stateChanged = false;
  let totalAdded = 0;
  let totalUpdated = 0;
  let totalRemoved = 0;
  let totalDiskFiles = 0;

  const nextServers = currentState.servers.map((srv) => {
    if (options?.targetServerId && srv.id !== options.targetServerId) {
      return srv;
    }
    const srvDir = path.join(UPDATES_DIR, srv.id);
    const diskFiles = walkDiskUpdateFiles(srvDir);
    totalDiskFiles += diskFiles.length;
    const merged = mergeDiskFilesIntoPatches(srv.patches, diskFiles, srv.config.clientVersion);
    totalAdded += merged.added;
    totalUpdated += merged.updated;
    totalRemoved += merged.removed;
    if (!merged.changed) return srv;

    stateChanged = true;
    const nextVersion = options?.autoBumpOnChange
      ? bumpPatchVersion(srv.config.clientVersion)
      : srv.config.clientVersion;

    return {
      ...srv,
      config: {
        ...srv.config,
        clientVersion: nextVersion,
      },
      patches: merged.patches,
    };
  });

  const baseForLauncher: WebServerState = {
    ...currentState,
    servers: nextServers,
  };
  const syncedLauncher = syncLauncherUpdateState(
    baseForLauncher,
    Boolean(options?.autoBumpOnChange)
  );
  if (syncedLauncher.changed) stateChanged = true;

  const nextState: WebServerState = {
    ...baseForLauncher,
    launcherUpdate: syncedLauncher.launcherUpdate,
  };

  return {
    state: nextState,
    changed: stateChanged,
    stats: {
      added: totalAdded,
      updated: totalUpdated,
      removed: totalRemoved,
      totalDiskFiles,
    },
  };
}

const ASSET_DISK_FILES: Record<string, string> = {
  'hero_seasonx.jpg': path.resolve(
    process.cwd(),
    'src/assets/images/mu_launcher_hero_1794593914592.jpg'
  ),
  'hero_99b.jpg': path.resolve(
    process.cwd(),
    'src/assets/images/mu_classic_99b_hero_1794594850590.jpg'
  ),
  'hero_s6.jpg': path.resolve(
    process.cwd(),
    'src/assets/images/mu_season6_hero_1794594850943.jpg'
  ),
  'crest.jpg': path.resolve(
    process.cwd(),
    'src/assets/images/mu_class_emblem_1794593915292.jpg'
  ),
  'siege.jpg': path.resolve(
    process.cwd(),
    'src/assets/images/mu_siege_banner_1794593915627.jpg'
  ),
  'logo_zendamu.png': path.resolve(
    process.cwd(),
    'public/assets/aistudio/Caballero_Alado_del_Emblema_ZENDA_MU_eceffcc0.png'
  ),
  'bg_castles.png': path.resolve(
    process.cwd(),
    'public/assets/aistudio/bg_castles.png'
  ),
  'app.ico': path.resolve(
    process.cwd(),
    'public/assets/aistudio/launcher_app.ico'
  ),
  'Lexend-Regular.ttf': path.resolve(
    process.cwd(),
    'public/assets/fonts/Lexend-Regular.ttf'
  ),
  'Lexend-SemiBold.ttf': path.resolve(
    process.cwd(),
    'public/assets/fonts/Lexend-SemiBold.ttf'
  ),
  'Lexend-Bold.ttf': path.resolve(
    process.cwd(),
    'public/assets/fonts/Lexend-Bold.ttf'
  ),
  ...Object.fromEntries(
    MU_CHARACTER_CLASSES.map((cls) => [
      cls.assetName,
      path.resolve(process.cwd(), cls.avatarFile),
    ])
  ),
};

function buildLauncherAssetsManifest(origin: string) {
  const cleanOrigin = origin.replace(/\/+$/, '');
  return Object.entries(ASSET_DISK_FILES)
    .filter(([, diskPath]) => fs.existsSync(diskPath))
    .map(([name, diskPath]) => {
      const buf = fs.readFileSync(diskPath);
      return {
        name,
        sizeBytes: buf.byteLength,
        crc32: computeCrc32Bytes(buf),
        url: `${cleanOrigin}/api/launcher-assets/${encodeURIComponent(name)}`,
        phpUrl: `${cleanOrigin}/api.php?route=launcher_asset&file=${encodeURIComponent(name)}`,
      };
    });
}

function getPatchBuffer(
  entry: Pick<PatchEntry, 'relativePath' | 'content'>,
  serverId?: string
): Buffer {
  if (serverId) {
    const diskPatchPath = resolveDiskPatchPath(serverId, entry.relativePath);
    if (diskPatchPath && fs.existsSync(diskPatchPath) && fs.statSync(diskPatchPath).isFile()) {
      return fs.readFileSync(diskPatchPath);
    }
  }
  const fileName = path.basename(entry.relativePath.replace(/\\/g, '/')).toLowerCase();
  const diskPath = ASSET_DISK_FILES[fileName];
  if (diskPath && fs.existsSync(diskPath)) {
    return fs.readFileSync(diskPath);
  }
  return Buffer.from(entry.content ?? entry.relativePath, 'utf8');
}

function hydrateSeedChecksums(seed: WebServerState): WebServerState {
  return {
    ...seed,
    servers: seed.servers.map((srv) => ({
      ...srv,
      patches: srv.patches.map((p) => {
        const buf = getPatchBuffer(p, srv.id);
        return {
          ...p,
          sizeBytes: buf.byteLength,
          crc32: computeCrc32Bytes(buf),
          sha256: computeSha256(buf),
        };
      }),
    })),
  };
}

function loadState(): WebServerState {
  fs.mkdirSync(DATA_DIR, { recursive: true });
  const defaultSeed = hydrateSeedChecksums(createInitialWebServerState());
  if (!fs.existsSync(STATE_FILE)) {
    fs.writeFileSync(STATE_FILE, JSON.stringify(defaultSeed, null, 2), 'utf8');
    return defaultSeed;
  }
  try {
    const raw = fs.readFileSync(STATE_FILE, 'utf8');
    const parsed = JSON.parse(raw) as Partial<WebServerState>;
    // Upgrade legacy single-server state file seamlessly to multi-server structure
    if (!Array.isArray(parsed.servers) || parsed.servers.length === 0) {
      fs.writeFileSync(STATE_FILE, JSON.stringify(defaultSeed, null, 2), 'utf8');
      return defaultSeed;
    }

    const mergedServers: ServerProfile[] = parsed.servers.map((savedSrv) => {
      const seedSrv =
        defaultSeed.servers.find((s) => s.id === savedSrv.id) ?? defaultSeed.servers[0];
      const patches = Array.isArray(savedSrv.patches)
        ? [...savedSrv.patches]
        : [...seedSrv.patches];
      const news =
        Array.isArray(savedSrv.news) && savedSrv.news.length > 0
          ? savedSrv.news.map((item) => {
              if (typeof item.content === 'string' && item.content.trim().length > 0) {
                return item;
              }
              const seedMatch = seedSrv.news.find((sn) => sn.id === item.id);
              return seedMatch?.content ? { ...item, content: seedMatch.content } : item;
            })
          : [...seedSrv.news];
      const rawChat =
        Array.isArray(savedSrv.chatMessages) && savedSrv.chatMessages.length > 0
          ? getRecentChatMessages(savedSrv.chatMessages, MAX_CHAT_MESSAGES)
          : seedSrv.chatMessages;
      const chatMessages = rawChat.map((m) => ({
        ...m,
        verifiedByServer: true,
        deliveryStatus: 'verified' as const,
      }));
      return {
        ...seedSrv,
        ...savedSrv,
        fullClientZip: { ...seedSrv.fullClientZip, ...savedSrv.fullClientZip },
        config: { ...seedSrv.config, ...savedSrv.config },
        mainExe: { ...seedSrv.mainExe, ...savedSrv.mainExe },
        discord: { ...seedSrv.discord, ...(savedSrv.discord ?? {}) },
        news,
        chatMessages,
        patches,
        rootConfigIni: savedSrv.rootConfigIni
          ? {
              ...seedSrv.rootConfigIni,
              ...savedSrv.rootConfigIni,
              settingsFont: {
                ...seedSrv.rootConfigIni.settingsFont,
                ...savedSrv.rootConfigIni.settingsFont,
              },
              graphics: {
                ...seedSrv.rootConfigIni.graphics,
                ...savedSrv.rootConfigIni.graphics,
              },
              ceffect: {
                ...seedSrv.rootConfigIni.ceffect,
                ...savedSrv.rootConfigIni.ceffect,
              },
            }
          : seedSrv.rootConfigIni,
        clientConfigFormat:
          savedSrv.clientConfigFormat ??
          seedSrv.clientConfigFormat ??
          (savedSrv.id === 'srv-season6' ? 'settings_ini_s6' : 'config_ini_v4'),
        settingsIni: savedSrv.settingsIni
          ? {
              ...createDefaultSettingsIni(),
              ...savedSrv.settingsIni,
              antiLag: { ...createDefaultSettingsIni().antiLag, ...savedSrv.settingsIni.antiLag },
              graphics: { ...createDefaultSettingsIni().graphics, ...savedSrv.settingsIni.graphics },
              other: { ...createDefaultSettingsIni().other, ...savedSrv.settingsIni.other },
              font: { ...createDefaultSettingsIni().font, ...savedSrv.settingsIni.font },
              options: { ...createDefaultSettingsIni().options, ...savedSrv.settingsIni.options },
              configuracion: {
                ...createDefaultSettingsIni().configuracion,
                ...savedSrv.settingsIni.configuracion,
              },
              autoLogin: {
                ...createDefaultSettingsIni().autoLogin,
                ...savedSrv.settingsIni.autoLogin,
              },
              discord: { ...createDefaultSettingsIni().discord, ...savedSrv.settingsIni.discord },
            }
          : seedSrv.settingsIni ?? createDefaultSettingsIni(),
        castleSiege: normalizeCastleSiegeConfig(
          savedSrv.castleSiege
            ? { ...(seedSrv.castleSiege ?? createDefaultCastleSiegeConfig()), ...savedSrv.castleSiege }
            : seedSrv.castleSiege
        ),
      };
    });

    // Ensure any new default seed servers (like 99b or S6) exist if missing
    const savedIds = new Set(mergedServers.map((s) => s.id));
    for (const seedSrv of defaultSeed.servers) {
      if (!savedIds.has(seedSrv.id)) {
        mergedServers.push(seedSrv);
      }
    }

    return {
      networkName: parsed.networkName || defaultSeed.networkName,
      activeServerId: parsed.activeServerId || defaultSeed.activeServerId,
      servers: mergedServers,
      launcherUpdate: parsed.launcherUpdate,
    };
  } catch {
    fs.writeFileSync(STATE_FILE, JSON.stringify(defaultSeed, null, 2), 'utf8');
    return defaultSeed;
  }
}

function defaultSrvExists(list: ServerProfile[], id: string): boolean {
  return list.some((s) => s.id === id);
}

function saveState(state: WebServerState): void {
  fs.mkdirSync(DATA_DIR, { recursive: true });
  fs.writeFileSync(STATE_FILE, JSON.stringify(state, null, 2), 'utf8');
}

function getRequestOrigin(req: express.Request): string {
  const proto =
    (req.headers['x-forwarded-proto'] as string | undefined)?.split(',')[0]?.trim() ||
    req.protocol ||
    'http';
  const host = req.get('host') || `localhost:${PORT}`;
  return `${proto}://${host}`;
}

function buildPublicManifest(server: ServerProfile, origin: string): AutoUpdateManifest {
  const resolved = resolveWebServerOrigin(server.config, origin);
  const updateBaseUrl =
    server.config.updateBaseUrl.trim() || `${resolved.baseUrl}/api/servers/${server.id}/updates`;
  const clientZipUrl = resolveClientZipUrl(server, resolved.baseUrl);
  return {
    serverId: server.id,
    serverName: server.config.serverName,
    shortCode: server.shortCode,
    clientVersion: server.config.clientVersion,
    minLauncherVersion: server.config.minLauncherVersion,
    maintenanceMode: server.config.maintenanceMode,
    maintenanceMessage: server.config.maintenanceMessage,
    connectServerHost: server.config.connectServerHost,
    connectServerPort: server.config.connectServerPort,
    updateBaseUrl,
    clientZipUrl,
    mainExe: server.mainExe,
    files: server.patches.map(({ content: _omit, ...rest }) => rest),
    generatedAt: new Date().toISOString(),
  };
}

function updateServerInState(
  state: WebServerState,
  serverId: string,
  updater: (srv: ServerProfile) => ServerProfile
): WebServerState {
  return {
    ...state,
    servers: state.servers.map((srv) => (srv.id === serverId ? updater(srv) : srv)),
  };
}

async function startServer() {
  const app = express();
  app.disable('x-powered-by');
  app.use((_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('X-Frame-Options', 'SAMEORIGIN');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    next();
  });
  app.use(express.json({ limit: '50mb' }));

  let state = loadState();
  const bootScan = scanAndSyncAllUpdateFolders(state, { autoBumpOnChange: false });
  state = bootScan.state;
  const bootClients = await syncUploadedClientZipsAsync(state);
  state = bootClients.state;
  if (bootScan.changed || bootClients.changed) saveState(state);

  let lastDiskScanMs = Date.now();
  let lastDiskScanAt = new Date().toISOString();
  const runDiskRescan = (force: boolean, targetServerId?: string, autoBump = true) => {
    const now = Date.now();
    if (!force && now - lastDiskScanMs < 900) return { added: 0, updated: 0, removed: 0, totalDiskFiles: 0 };
    lastDiskScanMs = now;
    lastDiskScanAt = new Date().toISOString();
    const res = scanAndSyncAllUpdateFolders(state, {
      autoBumpOnChange: autoBump,
      targetServerId,
    });
    if (res.changed) {
      state = res.state;
      saveState(state);
    } else if (res.state.launcherUpdate) {
      state = res.state;
    }
    return res.stats;
  };

  let watchTimer: NodeJS.Timeout | null = null;
  try {
    fs.watch(UPDATES_DIR, { recursive: true }, () => {
      if (watchTimer) clearTimeout(watchTimer);
      watchTimer = setTimeout(() => {
        try {
          runDiskRescan(true, undefined, true);
        } catch {
          // Ignore transient read errors while files are still being written
        }
      }, 250);
    });
  } catch {
    // Fallback request-time scanner handles environments without recursive fs.watch
  }

  const resolveServer = (serverId?: string): ServerProfile | undefined => {
    if (!serverId) return getActiveServer(state);
    return state.servers.find((s) => s.id === serverId);
  };

  // WebServer password & API key authentication gate
  const requireAdminAuth = (
    req: express.Request,
    res: express.Response,
    next: express.NextFunction
  ) => {
    if (hasValidAdminAuth(req)) {
      next();
      return;
    }
    res.status(401).json({
      error: 'WebServer password required. Unlock the WebServer dashboard to continue.',
      requiresAdminKey: true,
    });
  };

  app.get('/api/auth/admin-status', (req, res) => {
    res.json({
      requiresAdminKey: true,
      authorized: hasValidAdminAuth(req),
      requiresTelemetryKey: true,
    });
  });

  app.post('/api/auth/login', (req, res) => {
    const body = (req.body || {}) as { password?: string; key?: string };
    const candidate = String(body.password ?? body.key ?? '').trim();
    if (!verifySecretToken(candidate, WEBSERVER_PASSWORD)) {
      res.status(401).json({
        ok: false,
        authorized: false,
        requiresAdminKey: true,
        error: 'Invalid WebServer password.',
      });
      return;
    }
    res.json({
      ok: true,
      authorized: true,
      requiresAdminKey: true,
    });
  });

  app.use('/api/admin', requireAdminAuth);

  // Full Multi-Server WebServer state (requires WebServer password; sanitizes webhookUrl)
  app.get('/api/state', requireAdminAuth, (_req, res) => {
    runDiskRescan(false);
    res.json(sanitizeStateForClient(state));
  });

  const buildServerLiveStatus = async (srv: ServerProfile, forceRefresh: boolean) => {
    const probe = await getCachedTcpProbe(
      srv.config.connectServerHost,
      srv.config.connectServerPort,
      forceRefresh
    );
    const playersOnline = srv.realms.reduce(
      (sum, r) => sum + (r.online && !srv.config.maintenanceMode ? r.playersOnline : 0),
      0
    );
    const maxPlayers = srv.realms.reduce((sum, r) => sum + r.maxPlayers, 0);
    return {
      serverId: srv.id,
      serverName: srv.config.serverName,
      shortCode: srv.shortCode,
      maintenanceMode: srv.config.maintenanceMode,
      online: !srv.config.maintenanceMode && probe.online,
      playersOnline,
      maxPlayers,
      connectServer: probe,
      realms: srv.realms,
    };
  };

  // Live ConnectServer TCP health probe & realm telemetry endpoints
  app.get('/api/status', async (req, res) => {
    const forceRefresh = req.query.refresh === '1' || req.query.refresh === 'true';
    const servers = await Promise.all(
      state.servers.map((s) => buildServerLiveStatus(s, forceRefresh))
    );
    res.json({
      activeServerId: state.activeServerId,
      checkedAt: new Date().toISOString(),
      servers,
    });
  });

  app.get('/api/servers/:serverId/status', async (req, res) => {
    const srv = resolveServer(req.params.serverId);
    if (!srv) {
      res.status(404).json({ error: 'Server not found.' });
      return;
    }
    const forceRefresh = req.query.refresh === '1' || req.query.refresh === 'true';
    res.json(await buildServerLiveStatus(srv, forceRefresh));
  });

  app.post('/api/admin/servers/:serverId/probe', async (req, res) => {
    const srv = resolveServer(req.params.serverId);
    if (!srv) {
      res.status(404).json({ error: 'Server not found.' });
      return;
    }
    const body = (req.body || {}) as { host?: string; port?: number };
    const host = (body.host ?? srv.config.connectServerHost).trim();
    const port = Number(body.port ?? srv.config.connectServerPort) || 44405;
    const probe = await getCachedTcpProbe(host, port, true);
    res.json({
      serverId: srv.id,
      maintenanceMode: srv.config.maintenanceMode,
      connectServer: probe,
    });
  });

  const handleTelemetryIngest = (req: express.Request, res: express.Response) => {
    if (!hasValidTelemetryAuth(req)) {
      res.status(401).json({
        error: 'Telemetry API key required (X-Telemetry-Key or X-Admin-Key).',
      });
      return;
    }
    const srv = resolveServer(req.params.serverId);
    if (!srv) {
      res.status(404).json({ error: 'Server not found.' });
      return;
    }
    const body = (req.body || {}) as {
      maintenanceMode?: boolean;
      realms?: Array<{
        id?: string;
        subCode?: number;
        name?: string;
        online?: boolean;
        playersOnline?: number;
        maxPlayers?: number;
      }>;
    };

    const incomingRealms = Array.isArray(body.realms) ? body.realms : [];
    state = updateServerInState(state, srv.id, (cur) => {
      const nextRealms = cur.realms.map((r) => {
        const match = incomingRealms.find(
          (inc) =>
            (inc.id && inc.id === r.id) ||
            (typeof inc.subCode === 'number' && inc.subCode === r.subCode) ||
            (inc.name && inc.name.toLowerCase() === r.name.toLowerCase())
        );
        if (!match) return r;
        const maxPlayers =
          typeof match.maxPlayers === 'number' && Number.isFinite(match.maxPlayers)
            ? Math.max(1, Math.round(match.maxPlayers))
            : r.maxPlayers;
        const playersOnline =
          typeof match.playersOnline === 'number' && Number.isFinite(match.playersOnline)
            ? Math.max(0, Math.min(maxPlayers, Math.round(match.playersOnline)))
            : r.playersOnline;
        return {
          ...r,
          online: typeof match.online === 'boolean' ? match.online : r.online,
          playersOnline,
          maxPlayers,
        };
      });
      return {
        ...cur,
        config:
          typeof body.maintenanceMode === 'boolean'
            ? { ...cur.config, maintenanceMode: body.maintenanceMode }
            : cur.config,
        realms: nextRealms,
      };
    });
    saveState(state);
    const updatedSrv = resolveServer(srv.id)!;
    const playersOnline = updatedSrv.realms.reduce(
      (sum, r) => sum + (r.online && !updatedSrv.config.maintenanceMode ? r.playersOnline : 0),
      0
    );
    const maxPlayers = updatedSrv.realms.reduce((sum, r) => sum + r.maxPlayers, 0);
    res.json({
      ok: true,
      serverId: updatedSrv.id,
      playersOnline,
      maxPlayers,
      realms: updatedSrv.realms,
      updatedAt: new Date().toISOString(),
      state: sanitizeStateForClient(state),
    });
  };

  app.post('/api/servers/:serverId/telemetry', handleTelemetryIngest);
  app.post('/api/admin/servers/:serverId/telemetry', handleTelemetryIngest);

  // Dedicated Launcher Self-Update endpoint & binary stream
  app.get('/api/launcher-update', (req, res) => {
    runDiskRescan(false);
    const origin = getRequestOrigin(req);
    const primary = getActiveServer(state);
    const resolved = resolveWebServerOrigin(primary.config, origin);
    const info = state.launcherUpdate ?? {
      version: primary.config.minLauncherVersion || '2.4.0',
      executableName: 'Launcher.exe',
      sizeBytes: 0,
      crc32: '',
      sha256: '',
      releaseNotes: 'Drop Launcher.exe into updates/launcher/ to publish a self-update.',
      updatedAt: new Date().toISOString(),
      hasDiskBinary: false,
      source: 'kit' as const,
    };
    res.json({
      ...info,
      downloadUrl: `${resolved.baseUrl}/api/launcher-update/download`,
      phpDownloadUrl: `${resolved.baseUrl}/api.php?route=launcher_update_download`,
    });
  });

  app.get('/api/launcher-update/download', (_req, res) => {
    runDiskRescan(true);
    const found = findLauncherDiskBinary();
    if (!found || !fs.existsSync(found.filePath)) {
      res.status(404).json({
        error: 'No Launcher.exe binary found in updates/launcher/. Compile dist/Launcher.exe and drop or upload it first.',
      });
      return;
    }
    const buf = fs.readFileSync(found.filePath);
    const info = state.launcherUpdate;
    res.setHeader('Content-Type', 'application/octet-stream');
    res.setHeader('Content-Length', String(buf.byteLength));
    res.setHeader('X-Mu-CRC32', computeCrc32Bytes(buf));
    res.setHeader('X-Mu-SHA256', computeSha256(buf));
    res.setHeader('X-Mu-Launcher-Version', info?.version || '2.4.0');
    res.setHeader('Content-Disposition', `attachment; filename="${found.fileName}"`);
    res.send(buf);
  });

  app.post('/api/admin/launcher-update', (req, res) => {
    const body = req.body as {
      version?: string;
      releaseNotes?: string;
      contentBase64?: string;
      bumpVersion?: boolean;
      executableName?: string;
    };
    ensureUpdateFoldersExist(state);
    const primary = getActiveServer(state);
    const currentVer = state.launcherUpdate?.version || primary.config.minLauncherVersion || '2.4.0';

    if (body.contentBase64) {
      const cleaned = body.contentBase64.includes(',')
        ? body.contentBase64.split(',').pop() || ''
        : body.contentBase64;
      const binBuf = Buffer.from(cleaned, 'base64');
      if (binBuf.byteLength === 0) {
        res.status(400).json({ error: 'Uploaded Launcher binary is empty.' });
        return;
      }
      const destExe = path.join(LAUNCHER_UPDATE_DIR, 'Launcher.exe');
      fs.writeFileSync(destExe, binBuf);
    }

    const nextVer = body.version?.trim()
      ? body.version.trim().replace(/^v/i, '')
      : body.bumpVersion
        ? bumpPatchVersion(currentVer)
        : currentVer;

    if (nextVer) {
      fs.writeFileSync(path.join(LAUNCHER_UPDATE_DIR, 'version.txt'), `${nextVer}\n`, 'utf8');
    }

    const found = findLauncherDiskBinary();
    const binBuf = found && fs.existsSync(found.filePath) ? fs.readFileSync(found.filePath) : null;

    const nextInfo: LauncherUpdateInfo = {
      version: nextVer,
      executableName: body.executableName?.trim() || found?.fileName || 'Launcher.exe',
      sizeBytes: binBuf ? binBuf.byteLength : 0,
      crc32: binBuf ? computeCrc32Bytes(binBuf) : '',
      sha256: binBuf ? computeSha256(binBuf) : '',
      releaseNotes:
        body.releaseNotes?.trim() ||
        state.launcherUpdate?.releaseNotes ||
        'Launcher self-update published.',
      updatedAt: new Date().toISOString(),
      hasDiskBinary: Boolean(binBuf),
      source: binBuf ? 'disk' : 'kit',
    };

    const nextServers = state.servers.map((s) =>
      compareVersions(nextVer, s.config.minLauncherVersion) > 0
        ? { ...s, config: { ...s.config, minLauncherVersion: nextVer } }
        : s
    );

    state = {
      ...state,
      servers: nextServers,
      launcherUpdate: nextInfo,
    };
    saveState(state);
    res.json({ launcherUpdate: nextInfo, state: sanitizeStateForClient(state) });
  });

  app.get('/api/admin/update-folders', (_req, res) => {
    const stats = runDiskRescan(true, undefined, false);
    res.json({
      updatesRoot: UPDATES_DIR,
      launcherFolder: LAUNCHER_UPDATE_DIR,
      lastScannedAt: lastDiskScanAt,
      stats,
      launcherUpdate: state.launcherUpdate,
      folders: state.servers.map((s) => ({
        serverId: s.id,
        serverName: s.config.serverName,
        shortCode: s.shortCode,
        folderPath: path.join(UPDATES_DIR, s.id),
        relativeFolder: `updates/${s.id}/`,
        diskFilesCount: s.patches.filter((p) => p.source === 'disk').length,
        totalManifestCount: s.patches.length,
        clientVersion: s.config.clientVersion,
      })),
    });
  });

  app.post('/api/admin/scan-all-updates', (_req, res) => {
    const stats = runDiskRescan(true, undefined, true);
    res.json({ ok: true, lastScannedAt: lastDiskScanAt, stats, state: sanitizeStateForClient(state) });
  });

  app.post('/api/admin/servers/:serverId/scan-updates', (req, res) => {
    const srv = resolveServer(req.params.serverId);
    if (!srv) {
      res.status(404).json({ error: 'Server not found.' });
      return;
    }
    const stats = runDiskRescan(true, srv.id, true);
    res.json({
      ok: true,
      serverId: srv.id,
      folderPath: path.join(UPDATES_DIR, srv.id),
      lastScannedAt: lastDiskScanAt,
      stats,
      state: sanitizeStateForClient(state),
    });
  });

  // Hosted single-EXE launcher configuration + launcher.ini + UI asset manifest
  app.get('/api/launcher-config', (req, res) => {
    runDiskRescan(false);
    const origin = getRequestOrigin(req);
    const primary = getActiveServer(state);
    const safeServers = state.servers.map((s) => ({
      ...s,
      discord: {
        ...s.discord,
        webhookUrl: s.discord.webhookUrl ? '***CONFIGURED***' : '',
      },
    }));
    res.json({
      networkName: state.networkName,
      activeServerId: state.activeServerId,
      launcherAssetsDir: normalizeAssetsDir(primary.config.launcherAssetsDir),
      launcherIni: generateLauncherIni(state, origin),
      launcherUpdate: {
        ...(state.launcherUpdate ?? {
          version: primary.config.minLauncherVersion || '2.4.0',
          executableName: 'Launcher.exe',
          sizeBytes: 0,
          crc32: '',
          sha256: '',
          releaseNotes: '',
          updatedAt: new Date().toISOString(),
          hasDiskBinary: false,
          source: 'kit',
        }),
        downloadUrl: `${origin.replace(/\/+$/, '')}/api/launcher-update/download`,
        phpDownloadUrl: `${origin.replace(/\/+$/, '')}/api.php?route=launcher_update_download`,
      },
      assets: buildLauncherAssetsManifest(origin),
      servers: safeServers,
      generatedAt: new Date().toISOString(),
    });
  });

  // Hosted Launcher UI assets manifest & binary files (used by single-EXE first-run self-installer)
  app.get('/api/launcher-assets', (req, res) => {
    res.json({ assets: buildLauncherAssetsManifest(getRequestOrigin(req)) });
  });

  app.get('/api/launcher-assets/:fileName', (req, res) => {
    const rawName = path.basename(req.params.fileName || '');
    const matchEntry = Object.entries(ASSET_DISK_FILES).find(
      ([assetName]) => assetName.toLowerCase() === rawName.toLowerCase()
    );
    if (!matchEntry || !fs.existsSync(matchEntry[1])) {
      res.status(404).json({ error: `Launcher asset '${rawName}' not found.` });
      return;
    }
    const [assetName, diskPath] = matchEntry;
    const buf = fs.readFileSync(diskPath);
    const lowerName = assetName.toLowerCase();
    const contentType = lowerName.endsWith('.ico')
      ? 'image/x-icon'
      : lowerName.endsWith('.png')
        ? 'image/png'
        : lowerName.endsWith('.ttf')
          ? 'font/ttf'
          : 'image/jpeg';
    res.setHeader('Content-Type', contentType);
    res.setHeader('Content-Length', String(buf.byteLength));
    res.setHeader('X-Mu-CRC32', computeCrc32Bytes(buf));
    res.send(buf);
  });

  // Switch default active server on WebServer
  app.post('/api/admin/active-server', (req, res) => {
    const { serverId } = req.body as { serverId?: string };
    const found = state.servers.find((s) => s.id === serverId);
    if (!found) {
      res.status(404).json({ error: `Server '${serverId}' not found.` });
      return;
    }
    state = { ...state, activeServerId: found.id };
    saveState(state);
    res.json(sanitizeStateForClient(state));
  });

  // Update global WebServer network settings (networkName & default landing activeServerId)
  app.put('/api/admin/network', (req, res) => {
    const body = req.body as { networkName?: string; activeServerId?: string };
    const nextNetworkName = typeof body.networkName === 'string' ? body.networkName.trim() : state.networkName;
    if (!nextNetworkName) {
      res.status(400).json({ error: 'Network name is required.' });
      return;
    }
    let nextActiveId = state.activeServerId;
    if (typeof body.activeServerId === 'string' && body.activeServerId.trim()) {
      const found = state.servers.find((s) => s.id === body.activeServerId!.trim());
      if (!found) {
        res.status(404).json({ error: `Server '${body.activeServerId}' not found.` });
        return;
      }
      nextActiveId = found.id;
    }
    state = {
      ...state,
      networkName: nextNetworkName.slice(0, 64),
      activeServerId: nextActiveId,
    };
    saveState(state);
    res.json(sanitizeStateForClient(state));
  });

  // Export & Import full WebServer data configuration snapshot (does not touch individual player local files)
  app.get('/api/admin/state/export', (_req, res) => {
    const payload = JSON.stringify(sanitizeStateForClient(state), null, 2);
    const safeName = state.networkName.replace(/[^a-z0-9]+/gi, '-').replace(/^-|-$/g, '') || 'MuOnline';
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="${safeName}-webserver-state.json"`);
    res.send(payload);
  });

  app.post('/api/admin/state/import', (req, res) => {
    const incoming = req.body as Partial<WebServerState>;
    if (!incoming || !Array.isArray(incoming.servers) || incoming.servers.length === 0) {
      res.status(400).json({ error: 'Invalid WebServer backup JSON: servers array must be non-empty.' });
      return;
    }
    const existingById = new Map(state.servers.map((s) => [s.id, s]));
    const seedFallback = hydrateSeedChecksums(createInitialWebServerState());
    const normalizedServers: ServerProfile[] = [];
    for (const rawSrv of incoming.servers) {
      if (!rawSrv || typeof rawSrv.id !== 'string' || !rawSrv.id.trim() || !rawSrv.config?.serverName) {
        res.status(400).json({ error: 'Each imported server must include valid id and config.serverName.' });
        return;
      }
      const prev = existingById.get(rawSrv.id) ?? seedFallback.servers[0];
      const nextWebhook =
        rawSrv.discord?.webhookUrl === '***CONFIGURED***'
          ? prev.discord.webhookUrl
          : (rawSrv.discord?.webhookUrl ?? prev.discord.webhookUrl);
      normalizedServers.push({
        ...prev,
        ...rawSrv,
        fullClientZip: { ...prev.fullClientZip, ...(rawSrv.fullClientZip ?? {}) },
        config: { ...prev.config, ...(rawSrv.config ?? {}) },
        mainExe: { ...prev.mainExe, ...(rawSrv.mainExe ?? {}) },
        discord: { ...prev.discord, ...(rawSrv.discord ?? {}), webhookUrl: nextWebhook },
        realms: Array.isArray(rawSrv.realms) && rawSrv.realms.length > 0 ? rawSrv.realms : prev.realms,
        news: Array.isArray(rawSrv.news) ? rawSrv.news : prev.news,
        patches: Array.isArray(rawSrv.patches) ? rawSrv.patches : prev.patches,
        chatMessages: Array.isArray(rawSrv.chatMessages) ? rawSrv.chatMessages : prev.chatMessages,
      });
    }
    const nextNetwork = (incoming.networkName ?? state.networkName).trim() || state.networkName;
    const nextActive = normalizedServers.some((s) => s.id === incoming.activeServerId)
      ? (incoming.activeServerId as string)
      : normalizedServers[0].id;
    state = {
      ...state,
      networkName: nextNetwork.slice(0, 64),
      activeServerId: nextActive,
      servers: normalizedServers,
      launcherUpdate: incoming.launcherUpdate ?? state.launcherUpdate,
    };
    ensureUpdateFoldersExist(state);
    saveState(state);
    res.json(sanitizeStateForClient(state));
  });

  // Add a new Game Server profile to the multi-server network
  app.post('/api/admin/servers', (req, res) => {
    const body = req.body as {
      serverName?: string;
      shortCode?: string;
      cardColor?: string;
      seasonLabel?: string;
      expRate?: string;
      dropRate?: string;
      connectServerHost?: string;
      connectServerPort?: number;
      clientVersion?: string;
    };
    const name = (body.serverName ?? '').trim();
    const shortCode = (body.shortCode ?? '').trim() || 'Custom';
    if (!name) {
      res.status(400).json({ error: 'Server name is required.' });
      return;
    }

    const template = getActiveServer(state);
    const slug = name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'server';
    const id = `srv-${slug}-${crypto.randomUUID().slice(0, 4)}`;
    const clientVersion = (body.clientVersion ?? '1.00.00').trim();
    const folderSlug = name.replace(/[^a-z0-9]+/gi, '');
    const cardColor = normalizeServerCardColor(body.cardColor, state.servers.length);

    const newServer: ServerProfile = {
      ...template,
      id,
      shortCode,
      cardColor,
      defaultInstallDir: `C:\\Games\\AethelgardMU\\${folderSlug}`,
      installedByDefault: false,
      fullClientZip: {
        packageName: `${folderSlug}-FullClient.zip`,
        archiveUrl: '',
        clientArchiveVersion: clientVersion,
        displayArchiveSize: '620 MB',
        displayExtractedSize: '980 MB',
        includesConfigIni: true,
        includesMainExe: true,
      },
      config: {
        ...template.config,
        serverName: name,
        seasonLabel: (body.seasonLabel ?? 'Custom Season').trim(),
        expRate: (body.expRate ?? '100x').trim(),
        dropRate: (body.dropRate ?? '40%').trim(),
        clientVersion,
        connectServerHost: (body.connectServerHost ?? 'cs.example.net').trim(),
        connectServerPort: Number(body.connectServerPort) || 44405,
        updateBaseUrl: '',
      },
      mainExe: {
        ...template.mainExe,
        mutexName: `WZ_MU_${folderSlug.toUpperCase()}`,
      },
      patches: template.patches.map((p) => ({
        ...p,
        id: `${id}-${p.id}`,
        version: clientVersion,
      })),
      realms: [
        {
          id: `${id}-r1`,
          name: `${shortCode}-1`,
          subCode: 0,
          type: 'PVP',
          online: true,
          playersOnline: 45,
          maxPlayers: 300,
        },
      ],
      news: [
        {
          id: `${id}-n1`,
          title: `${name} (${shortCode}) Launched`,
          category: 'Notice',
          summary: `Download the full ${folderSlug}-FullClient.zip package via the launcher to join.`,
          publishedAt: new Date().toISOString().slice(0, 10),
        },
      ],
      castleSiege: createDefaultCastleSiegeConfig(),
    };

    state = {
      ...state,
      servers: [...state.servers, newServer],
      activeServerId: id,
    };
    ensureUpdateFoldersExist(state);
    saveState(state);
    res.json(sanitizeStateForClient(state));
  });

  app.delete('/api/admin/servers/:serverId', (req, res) => {
    if (state.servers.length <= 1) {
      res.status(400).json({ error: 'At least one MuOnline server must remain configured.' });
      return;
    }
    const nextServers = state.servers.filter((s) => s.id !== req.params.serverId);
    if (nextServers.length === state.servers.length) {
      res.status(404).json({ error: 'Server profile not found.' });
      return;
    }
    state = {
      ...state,
      servers: nextServers,
      activeServerId: nextServers.some((s) => s.id === state.activeServerId)
        ? state.activeServerId
        : nextServers[0].id,
    };
    saveState(state);
    res.json(sanitizeStateForClient(state));
  });

  // Public AutoUpdate manifests (per-server and active alias)
  app.get('/api/servers/:serverId/manifest', (req, res) => {
    runDiskRescan(false, req.params.serverId);
    const srv = resolveServer(req.params.serverId);
    if (!srv) {
      res.status(404).json({ error: 'Server not found.' });
      return;
    }
    res.json(buildPublicManifest(srv, getRequestOrigin(req)));
  });

  app.get('/api/manifest', (req, res) => {
    const qId = req.query.serverId as string | undefined;
    runDiskRescan(false, qId);
    const srv = resolveServer(qId) ?? getActiveServer(state);
    res.json(buildPublicManifest(srv, getRequestOrigin(req)));
  });

  // Classic PatchList.txt (per-server and active alias)
  app.get('/api/servers/:serverId/patchlist.txt', (req, res) => {
    runDiskRescan(false, req.params.serverId);
    const srv = resolveServer(req.params.serverId);
    if (!srv) {
      res.status(404).send('Server not found');
      return;
    }
    const origin = getRequestOrigin(req);
    const updateBaseUrl =
      srv.config.updateBaseUrl.trim() || `${origin}/api/servers/${srv.id}/updates`;
    res.type('text/plain').send(formatPatchListTxt(srv.patches, updateBaseUrl));
  });

  app.get('/api/patchlist.txt', (req, res) => {
    runDiskRescan(false);
    const srv = getActiveServer(state);
    const origin = getRequestOrigin(req);
    const updateBaseUrl =
      srv.config.updateBaseUrl.trim() || `${origin}/api/servers/${srv.id}/updates`;
    res.type('text/plain').send(formatPatchListTxt(srv.patches, updateBaseUrl));
  });

  // Multi-server launcher.ini & per-server config.ini endpoints
  app.get('/api/launcher.ini', (req, res) => {
    const origin = getRequestOrigin(req);
    const serverId = req.query.serverId as string | undefined;
    res.setHeader('Content-Type', 'text/plain; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="launcher.ini"');
    res.send(generateLauncherIni(state, origin, serverId));
  });

  app.get('/api/servers/:serverId/config.ini', (req, res) => {
    const srv = resolveServer(req.params.serverId);
    if (!srv) {
      res.status(404).send('Server not found');
      return;
    }
    res.setHeader('Content-Type', 'text/plain; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="config.ini"');
    res.send(serializeRootConfigIni(srv.rootConfigIni));
  });

  app.get('/api/config.ini', (req, res) => {
    const srv = resolveServer(req.query.serverId as string | undefined) ?? getActiveServer(state);
    res.setHeader('Content-Type', 'text/plain; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="config.ini"');
    res.send(serializeRootConfigIni(srv.rootConfigIni));
  });

  app.get('/api/servers/:serverId/settings.ini', (req, res) => {
    const srv = resolveServer(req.params.serverId);
    if (!srv) {
      res.status(404).send('Server not found');
      return;
    }
    res.setHeader('Content-Type', 'text/plain; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="Settings.ini"');
    res.send(serializeSettingsIni(srv.settingsIni ?? createDefaultSettingsIni()));
  });

  app.get('/api/settings.ini', (req, res) => {
    const srv = resolveServer(req.query.serverId as string | undefined) ?? getActiveServer(state);
    res.setHeader('Content-Type', 'text/plain; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="Settings.ini"');
    res.send(serializeSettingsIni(srv.settingsIni ?? createDefaultSettingsIni()));
  });

  app.get('/api/servers/:serverId/event.dat', (req, res) => {
    const srv = resolveServer(req.params.serverId);
    if (!srv) {
      res.status(404).send('Server not found');
      return;
    }
    res.setHeader('Content-Type', 'text/plain; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="Event.dat"');
    res.send(serializeCastleSiegeEventDat(srv.castleSiege) + '\r\n');
  });

  app.get('/api/event.dat', (req, res) => {
    const srv = resolveServer(req.query.serverId as string | undefined) ?? getActiveServer(state);
    res.setHeader('Content-Type', 'text/plain; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="Event.dat"');
    res.send(serializeCastleSiegeEventDat(srv.castleSiege) + '\r\n');
  });

  // FULL CLIENT .ZIP ARCHIVE ENDPOINT (Distinct from incremental AutoUpdates!)
  // Streams uploaded pre-packaged client .zip directly from disk when present; falls back to JSZip synthesis
  app.get('/api/servers/:serverId/client-package.zip', async (req, res) => {
    runDiskRescan(false, req.params.serverId);
    const srv = resolveServer(req.params.serverId);
    if (!srv) {
      res.status(404).json({ error: 'Server not found.' });
      return;
    }

    const uploadedDiskZip = resolveUploadedClientZipPath(srv);
    if (uploadedDiskZip) {
      const stat = fs.statSync(uploadedDiskZip.filePath);
      const downloadName = srv.fullClientZip.packageName || uploadedDiskZip.fileName;
      res.setHeader('Content-Type', 'application/zip');
      res.setHeader('Content-Length', String(stat.size));
      res.setHeader('Content-Disposition', `attachment; filename="${downloadName}"`);
      res.setHeader('X-Mu-Server-Id', srv.id);
      res.setHeader('X-Mu-Client-Source', 'uploaded');
      if (srv.fullClientZip.uploadedCrc32) {
        res.setHeader('X-Mu-CRC32', srv.fullClientZip.uploadedCrc32);
      }
      const stream = fs.createReadStream(uploadedDiskZip.filePath);
      stream.on('error', () => {
        if (!res.headersSent) {
          res.status(500).json({ error: 'Failed to read uploaded client .zip archive.' });
        } else {
          res.end();
        }
      });
      stream.pipe(res);
      return;
    }

    const origin = getRequestOrigin(req);
    const assetsDir = normalizeAssetsDir(srv.config.launcherAssetsDir);
    const zip = new JSZip();

    // Base client binaries, DLLs, BMD tables & assets (disk drop-folder preferred)
    for (const patch of srv.patches) {
      const cleanRel = patch.relativePath.replace(/^\/+/, '');
      zip.file(cleanRel, getPatchBuffer(patch, srv.id));
    }

    // Include demo client directory placeholders only when real disk files have not been hosted yet
    if (!srv.patches.some((p) => p.source === 'disk')) {
      zip.file(
        'Data/Terrain/Lorencia.att',
        Buffer.from(`MU_TERRAIN_MAP_${srv.shortCode}_LORENCIA_V${srv.fullClientZip.clientArchiveVersion}`, 'utf8')
      );
      zip.file(
        'Data/Sound/mBgm_Lorencia.ogg',
        Buffer.from(`MU_AUDIO_BGM_${srv.id}_LORENCIA_ARCHIVE_STREAM`, 'utf8')
      );
      zip.file(
        'Data/Object/Lorencia_Gate.bmd',
        Buffer.from(`MU_3D_OBJECT_${srv.shortCode}_ARCHIVE_V1`, 'utf8')
      );
      const hasExplicitIni = srv.patches.some((p) =>
        /^(config|settings)\.ini$/i.test(p.relativePath.replace(/\\/g, '/'))
      );
      if (!hasExplicitIni) {
        const isS6Demo =
          srv.id === 'srv-season6' ||
          srv.shortCode.toUpperCase().includes('S6') ||
          srv.config.seasonLabel.toUpperCase().includes('SEASON 6');
        if (isS6Demo) {
          zip.file('Settings.ini', serializeSettingsIni(srv.settingsIni ?? createDefaultSettingsIni()));
        } else {
          zip.file('config.ini', serializeRootConfigIni(srv.rootConfigIni));
        }
      }
    }
    zip.file(`${assetsDir}/launcher.ini`, generateLauncherIni(state, origin, srv.id));
    const versionRel = `${assetsDir}/version.dat`.toLowerCase();
    if (!srv.patches.some((p) => p.relativePath.replace(/\\/g, '/').toLowerCase() === versionRel)) {
      zip.file(`${assetsDir}/version.dat`, generateVersionDat(srv));
    }

    const archiveBuf = await zip.generateAsync({ type: 'nodebuffer', compression: 'DEFLATE' });
    res.setHeader('Content-Type', 'application/zip');
    res.setHeader('Content-Length', String(archiveBuf.byteLength));
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="${srv.fullClientZip.packageName || `${srv.id}-FullClient.zip`}"`
    );
    res.setHeader('X-Mu-Server-Id', srv.id);
    res.setHeader('X-Mu-Client-Source', 'generated');
    res.send(archiveBuf);
  });

  // Serve real downloadable delta patch files per server & active alias (disk drop-folder first!)
  const handlePatchDownload = (srv: ServerProfile | undefined, relPath: string, res: express.Response) => {
    if (!srv) {
      res.status(404).json({ error: 'Server not found.' });
      return;
    }
    const cleanRel = normalizeRelativePatchPath(relPath);
    const diskPath = resolveDiskPatchPath(srv.id, cleanRel);
    if (diskPath && fs.existsSync(diskPath) && fs.statSync(diskPath).isFile()) {
      const diskPayload = fs.readFileSync(diskPath);
      res.setHeader('Content-Type', 'application/octet-stream');
      res.setHeader('Content-Length', String(diskPayload.byteLength));
      res.setHeader('X-Mu-CRC32', computeCrc32Bytes(diskPayload));
      res.setHeader('X-Mu-SHA256', computeSha256(diskPayload));
      res.setHeader(
        'Content-Disposition',
        `attachment; filename="${path.basename(diskPath)}"`
      );
      res.send(diskPayload);
      return;
    }
    const entry = srv.patches.find(
      (p) => p.relativePath.replace(/\\/g, '/').toLowerCase() === cleanRel.toLowerCase()
    );
    if (!entry) {
      res.status(404).json({ error: `Patch file '${relPath}' not found in manifest.` });
      return;
    }
    const payload = getPatchBuffer(entry, srv.id);
    res.setHeader('Content-Type', 'application/octet-stream');
    res.setHeader('Content-Length', String(payload.byteLength));
    res.setHeader('X-Mu-CRC32', entry.crc32);
    res.setHeader('X-Mu-SHA256', entry.sha256);
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="${path.basename(entry.relativePath)}"`
    );
    res.send(payload);
  };

  app.get('/api/servers/:serverId/updates/*', (req, res) => {
    runDiskRescan(false, req.params.serverId);
    const prefix = `/api/servers/${req.params.serverId}/updates/`;
    const relPath = decodeURIComponent(req.path.slice(prefix.length)).replace(/^\/+/, '');
    handlePatchDownload(resolveServer(req.params.serverId), relPath, res);
  });

  app.get('/api/updates/*', (req, res) => {
    runDiskRescan(false);
    const relPath = decodeURIComponent(req.path.replace(/^\/api\/updates\//, '')).replace(/^\/+/, '');
    handlePatchDownload(getActiveServer(state), relPath, res);
  });

  // Admin: update general WebServer, identity (shortCode/heroAssetName/cardColor), button links & Full Client .zip config for a server
  const handleUpdateConfig = (
    serverId: string,
    body: Partial<ServerConfig> & { shortCode?: string; heroAssetName?: string; cardColor?: string },
    res: express.Response
  ) => {
    if (!resolveServer(serverId)) {
      res.status(404).json({ error: 'Server not found.' });
      return;
    }
    if (!body.serverName?.trim() || !body.connectServerHost?.trim()) {
      res.status(400).json({ error: 'Server name and ConnectServer host are required.' });
      return;
    }
    const port = Number(body.connectServerPort);
    if (!Number.isInteger(port) || port < 1 || port > 65535) {
      res.status(400).json({ error: 'ConnectServer port must be between 1 and 65535.' });
      return;
    }

    const linkFields: Array<keyof Pick<ServerConfig, 'websiteUrl' | 'discordUrl' | 'registerUrl' | 'storeUrl' | 'rankingsUrl'>> = [
      'websiteUrl',
      'discordUrl',
      'registerUrl',
      'storeUrl',
      'rankingsUrl',
    ];
    for (const key of linkFields) {
      const rawVal = body[key];
      if (typeof rawVal === 'string' && rawVal.trim().length > 0 && !sanitizeExternalLinkInput(rawVal)) {
        res.status(400).json({ error: `Invalid URL scheme for ${key}. Use http://, https://, or a relative /path.` });
        return;
      }
    }

    const { shortCode: bodyShortCode, heroAssetName: bodyHeroAsset, cardColor: bodyCardColor, ...cfgBody } = body;
    const serverIdx = Math.max(0, state.servers.findIndex((item) => item.id === serverId));

    state = updateServerInState(state, serverId, (srv) => {
      const nextWebsite =
        typeof body.websiteUrl === 'string'
          ? sanitizeExternalLinkInput(body.websiteUrl)
          : srv.config.websiteUrl;
      const nextDiscordUrl =
        typeof body.discordUrl === 'string'
          ? sanitizeExternalLinkInput(body.discordUrl)
          : srv.config.discordUrl;
      const nextRegisterUrl =
        typeof body.registerUrl === 'string'
          ? sanitizeExternalLinkInput(body.registerUrl)
          : srv.config.registerUrl;
      const nextStoreUrl =
        typeof body.storeUrl === 'string'
          ? sanitizeExternalLinkInput(body.storeUrl)
          : srv.config.storeUrl;
      const nextRankingsUrl =
        typeof body.rankingsUrl === 'string'
          ? sanitizeExternalLinkInput(body.rankingsUrl)
          : srv.config.rankingsUrl;

      const resolvedDiscord = nextDiscordUrl
        ? resolveExternalLink(nextDiscordUrl, nextWebsite || srv.config.websiteUrl, '')
        : srv.discord.inviteUrl;

      const nextShortCode =
        typeof bodyShortCode === 'string' && bodyShortCode.trim()
          ? bodyShortCode.trim().slice(0, 20)
          : srv.shortCode;
      const nextHeroAsset =
        typeof bodyHeroAsset === 'string' && bodyHeroAsset.trim()
          ? path.basename(bodyHeroAsset.trim())
          : srv.heroAssetName;
      const nextCardColor =
        typeof bodyCardColor === 'string' && bodyCardColor.trim()
          ? normalizeServerCardColor(bodyCardColor, serverIdx)
          : srv.cardColor;

      return {
        ...srv,
        shortCode: nextShortCode,
        heroAssetName: nextHeroAsset,
        cardColor: nextCardColor,
        config: {
          ...srv.config,
          ...cfgBody,
          connectServerPort: port,
          websiteUrl: nextWebsite,
          discordUrl: nextDiscordUrl,
          registerUrl: nextRegisterUrl,
          storeUrl: nextStoreUrl,
          rankingsUrl: nextRankingsUrl,
        },
        discord:
          typeof body.discordUrl === 'string' && nextDiscordUrl
            ? { ...srv.discord, inviteUrl: resolvedDiscord }
            : srv.discord,
      };
    });
    saveState(state);
    res.json(sanitizeStateForClient(state));
  };

  app.put('/api/admin/servers/:serverId/config', (req, res) => {
    handleUpdateConfig(
      req.params.serverId,
      req.body as Partial<ServerConfig> & { shortCode?: string; heroAssetName?: string; cardColor?: string },
      res
    );
  });

  app.put('/api/admin/config', (req, res) => {
    handleUpdateConfig(
      getActiveServer(state).id,
      req.body as Partial<ServerConfig> & { shortCode?: string; heroAssetName?: string; cardColor?: string },
      res
    );
  });

  // Admin: update full client .zip archive metadata
  app.put('/api/admin/servers/:serverId/full-client-zip', (req, res) => {
    const srv = resolveServer(req.params.serverId);
    if (!srv) {
      res.status(404).json({ error: 'Server not found.' });
      return;
    }
    const body = req.body as Partial<FullClientZipPackage> & { defaultInstallDir?: string };
    state = updateServerInState(state, srv.id, (cur) => ({
      ...cur,
      defaultInstallDir: body.defaultInstallDir?.trim() || cur.defaultInstallDir,
      fullClientZip: {
        ...cur.fullClientZip,
        ...body,
      },
    }));
    saveState(state);
    res.json(sanitizeStateForClient(state));
  });

  // Admin: streaming upload of a real full client .zip archive directly to clients/<serverId>/ (zero RAM buffering)
  const handleUploadClientZip = (req: express.Request, res: express.Response) => {
    const srv = resolveServer(req.params.serverId);
    if (!srv) {
      res.status(404).json({ error: 'Server not found.' });
      return;
    }
    const ct = String(req.headers['content-type'] || '').toLowerCase();
    if (ct.includes('application/json')) {
      res.status(400).json({ error: 'Stream raw .zip binary bytes instead of JSON.' });
      return;
    }

    const srvClientsDir = getServerClientsDir(srv.id);
    if (!srvClientsDir) {
      res.status(400).json({ error: 'Invalid server identifier.' });
      return;
    }
    fs.mkdirSync(srvClientsDir, { recursive: true });

    const rawFileName =
      (typeof req.query.filename === 'string' && req.query.filename) ||
      (typeof req.headers['x-file-name'] === 'string' && req.headers['x-file-name']) ||
      srv.fullClientZip.packageName ||
      `${srv.id}-FullClient.zip`;
    const safeName = sanitizeClientZipFilename(rawFileName, srv.id);
    const tempPartPath = path.join(srvClientsDir, `.upload-${crypto.randomUUID()}.part`);
    const finalPath = path.join(srvClientsDir, safeName);

    const writeStream = fs.createWriteStream(tempPartPath);
    const crcStream = createCrc32Stream();
    const shaHash = crypto.createHash('sha256');
    const headChunks: Buffer[] = [];
    let headBytesLen = 0;
    let totalBytes = 0;
    let settled = false;
    let rejected = false;

    const cleanupTemp = () => {
      try {
        if (fs.existsSync(tempPartPath)) fs.unlinkSync(tempPartPath);
      } catch {
        // Ignore cleanup failure
      }
    };

    const fail = (status: number, message: string) => {
      if (settled) return;
      settled = true;
      rejected = true;
      req.unpipe?.();
      writeStream.destroy();
      cleanupTemp();
      if (!res.headersSent) {
        res.status(status).json({ error: message });
      }
    };

    req.on('aborted', () => {
      fail(499, 'Client .zip upload cancelled.');
    });

    writeStream.on('error', (err) => {
      fail(500, `Failed to write client archive to disk: ${err.message}`);
    });

    req.on('data', (chunk: Buffer) => {
      if (settled || rejected) return;
      if (headBytesLen < 4) {
        headChunks.push(chunk);
        headBytesLen += chunk.byteLength;
        if (headBytesLen >= 4) {
          const head = Buffer.concat(headChunks, headBytesLen);
          if (!isValidZipMagicBytes(head)) {
            fail(400, 'Invalid archive: uploaded file must be a valid .zip archive (missing PK signature).');
            return;
          }
        }
      }
      totalBytes += chunk.byteLength;
      crcStream.update(chunk);
      shaHash.update(chunk);
      if (!writeStream.write(chunk)) {
        req.pause();
      }
    });

    writeStream.on('drain', () => {
      if (!settled && !rejected) req.resume();
    });

    req.on('end', () => {
      if (settled || rejected) return;
      if (totalBytes < 4) {
        fail(400, 'Uploaded .zip archive is empty or incomplete.');
        return;
      }
      const head = Buffer.concat(headChunks, Math.min(headBytesLen, 16));
      if (!isValidZipMagicBytes(head)) {
        fail(400, 'Invalid archive: uploaded file must be a valid .zip archive.');
        return;
      }
      writeStream.end();
    });

    writeStream.on('finish', () => {
      if (settled || rejected) return;
      settled = true;
      try {
        // Remove previous uploaded .zip archives inside this server's isolated folder
        for (const entry of fs.readdirSync(srvClientsDir, { withFileTypes: true })) {
          if (entry.isFile() && entry.name.toLowerCase().endsWith('.zip')) {
            try {
              fs.unlinkSync(path.join(srvClientsDir, entry.name));
            } catch {
              // Ignore old zip deletion failure
            }
          }
        }
        fs.renameSync(tempPartPath, finalPath);
      } catch (err) {
        cleanupTemp();
        res.status(500).json({
          error: err instanceof Error ? err.message : 'Unable to finalize uploaded client .zip.',
        });
        return;
      }

      const uploadedCrc32 = crcStream.digestHex();
      const uploadedSha256 = shaHash.digest('hex');
      const uploadedAt = new Date().toISOString();
      const nextEntry: FullClientZipPackage = {
        ...srv.fullClientZip,
        packageName: safeName,
        displayArchiveSize: formatBytes(totalBytes),
        uploadedFileName: safeName,
        uploadedSizeBytes: totalBytes,
        uploadedCrc32,
        uploadedSha256,
        uploadedAt,
      };
      state = updateServerInState(state, srv.id, (cur) => ({
        ...cur,
        fullClientZip: nextEntry,
      }));
      saveState(state);
      res.json({ ok: true, entry: nextEntry, state: sanitizeStateForClient(state) });
    });
  };

  app.post('/api/admin/servers/:serverId/client-package-upload', handleUploadClientZip);
  app.put('/api/admin/servers/:serverId/client-package-upload', handleUploadClientZip);

  app.delete('/api/admin/servers/:serverId/client-package-upload', (req, res) => {
    const srv = resolveServer(req.params.serverId);
    if (!srv) {
      res.status(404).json({ error: 'Server not found.' });
      return;
    }
    const srvClientsDir = getServerClientsDir(srv.id);
    if (srvClientsDir && fs.existsSync(srvClientsDir)) {
      for (const entry of fs.readdirSync(srvClientsDir, { withFileTypes: true })) {
        if (entry.isFile() && entry.name.toLowerCase().endsWith('.zip')) {
          try {
            fs.unlinkSync(path.join(srvClientsDir, entry.name));
          } catch {
            // Ignore unlink error
          }
        }
      }
    }
    const nextZip: FullClientZipPackage = { ...srv.fullClientZip };
    delete nextZip.uploadedFileName;
    delete nextZip.uploadedSizeBytes;
    delete nextZip.uploadedCrc32;
    delete nextZip.uploadedSha256;
    delete nextZip.uploadedAt;
    state = updateServerInState(state, srv.id, (cur) => ({
      ...cur,
      fullClientZip: nextZip,
    }));
    saveState(state);
    res.json({ ok: true, state: sanitizeStateForClient(state) });
  });

  // Admin: update main.exe special launch requirements
  const handleUpdateMainExe = (
    serverId: string,
    body: Partial<MainExeRequirements>,
    res: express.Response
  ) => {
    const srv = resolveServer(serverId);
    if (!srv) {
      res.status(404).json({ error: 'Server not found.' });
      return;
    }
    const nextReq: MainExeRequirements = {
      ...srv.mainExe,
      ...body,
      maxMultiClient: Number(body.maxMultiClient ?? srv.mainExe.maxMultiClient),
    };
    const errors = validateMainExeConfig(nextReq);
    if (errors.length > 0) {
      res.status(400).json({ error: errors.join(' '), errors });
      return;
    }
    state = updateServerInState(state, srv.id, (cur) => ({ ...cur, mainExe: nextReq }));
    saveState(state);
    res.json(sanitizeStateForClient(state));
  };

  app.put('/api/admin/servers/:serverId/main-exe', (req, res) => {
    handleUpdateMainExe(req.params.serverId, req.body as Partial<MainExeRequirements>, res);
  });

  app.put('/api/admin/main-exe', (req, res) => {
    handleUpdateMainExe(getActiveServer(state).id, req.body as Partial<MainExeRequirements>, res);
  });

  // Client config.ini and Settings.ini are provided inside the game client and configured only by Launcher.exe.

  // Admin: update GameServerCastleSiege Event.dat configuration per server
  app.put('/api/admin/servers/:serverId/castle-siege', (req, res) => {
    const srv = resolveServer(req.params.serverId);
    if (!srv) {
      res.status(404).json({ error: 'Server not found.' });
      return;
    }
    const body = req.body as Partial<CastleSiegeConfig> & { rawEventDat?: string };
    const mergedBase = normalizeCastleSiegeConfig({
      ...(srv.castleSiege ?? createDefaultCastleSiegeConfig()),
      ...body,
    });
    const nextSiege =
      typeof body.rawEventDat === 'string' && body.rawEventDat.trim().length > 0
        ? parseCastleSiegeEventDat(body.rawEventDat, mergedBase)
        : mergedBase;

    state = updateServerInState(state, srv.id, (cur) => ({
      ...cur,
      castleSiege: nextSiege,
    }));
    saveState(state);
    res.json({
      ok: true,
      castleSiege: nextSiege,
      eventDat: serializeCastleSiegeEventDat(nextSiege),
      state: sanitizeStateForClient(state),
    });
  });

  // Admin: add/update patch file in a server's AutoUpdate manifest & disk drop folder
  const handleAddPatch = (serverId: string, req: express.Request, res: express.Response) => {
    const srv = resolveServer(serverId);
    if (!srv) {
      res.status(404).json({ error: 'Server not found.' });
      return;
    }
    const body = req.body as {
      id?: string;
      relativePath?: string;
      category?: PatchEntry['category'];
      version?: string;
      required?: boolean;
      content?: string;
      contentBase64?: string;
      writeToDisk?: boolean;
    };

    const relativePath = normalizeRelativePatchPath(body.relativePath ?? '');
    if (!relativePath || relativePath.includes('..')) {
      res.status(400).json({ error: 'Valid relative client path is required (e.g. Data/Local/Item.bmd).' });
      return;
    }

    let buf: Buffer;
    let isBinaryUpload = false;
    if (body.contentBase64 && body.contentBase64.length > 0) {
      const b64 = body.contentBase64.includes(',')
        ? body.contentBase64.split(',').pop() || ''
        : body.contentBase64;
      buf = Buffer.from(b64, 'base64');
      isBinaryUpload = true;
    } else {
      const content = body.content && body.content.length > 0 ? body.content : `${relativePath}@${Date.now()}`;
      buf = Buffer.from(content, 'utf8');
    }

    const writeToDisk = body.writeToDisk !== false;
    if (writeToDisk) {
      const targetDiskPath = resolveDiskPatchPath(srv.id, relativePath);
      if (targetDiskPath) {
        fs.mkdirSync(path.dirname(targetDiskPath), { recursive: true });
        fs.writeFileSync(targetDiskPath, buf);
      }
    }

    const crc32 = computeCrc32Bytes(buf);
    const sha256 = computeSha256(buf);
    const now = new Date().toISOString();

    const existingIdx = srv.patches.findIndex(
      (p) =>
        (body.id && p.id === body.id) ||
        normalizeRelativePatchPath(p.relativePath).toLowerCase() === relativePath.toLowerCase()
    );

    const entry: PatchEntry = {
      id: existingIdx >= 0 ? srv.patches[existingIdx].id : `patch-${crypto.randomUUID().slice(0, 8)}`,
      relativePath,
      category: body.category ?? inferPatchCategory(relativePath),
      version: (body.version ?? srv.config.clientVersion).trim() || srv.config.clientVersion,
      sizeBytes: buf.byteLength,
      crc32,
      sha256,
      required: Boolean(body.required ?? true),
      updatedAt: now,
      content: isBinaryUpload || writeToDisk ? undefined : buf.toString('utf8'),
      source: writeToDisk ? 'disk' : 'manual',
    };

    const nextPatches = [...srv.patches];
    if (existingIdx >= 0) nextPatches[existingIdx] = entry;
    else nextPatches.unshift(entry);

    state = updateServerInState(state, srv.id, (cur) => ({ ...cur, patches: nextPatches }));
    saveState(state);
    res.json({ entry, state: sanitizeStateForClient(state) });
  };

  app.post('/api/admin/servers/:serverId/patches', (req, res) => {
    handleAddPatch(req.params.serverId, req, res);
  });

  app.post('/api/admin/patches', (req, res) => {
    handleAddPatch(getActiveServer(state).id, req, res);
  });

  app.delete('/api/admin/servers/:serverId/patches/:id', (req, res) => {
    const srv = resolveServer(req.params.serverId);
    if (!srv) {
      res.status(404).json({ error: 'Server not found.' });
      return;
    }
    const targetPatch = srv.patches.find((p) => p.id === req.params.id);
    if (!targetPatch) {
      res.status(404).json({ error: 'Patch entry not found.' });
      return;
    }
    if (targetPatch.source === 'disk') {
      const diskPath = resolveDiskPatchPath(srv.id, targetPatch.relativePath);
      if (diskPath && fs.existsSync(diskPath)) {
        try {
          fs.unlinkSync(diskPath);
        } catch {
          // Ignore file removal error
        }
      }
    }
    const nextPatches = srv.patches.filter((p) => p.id !== req.params.id);
    state = updateServerInState(state, srv.id, (cur) => ({ ...cur, patches: nextPatches }));
    saveState(state);
    res.json(sanitizeStateForClient(state));
  });

  app.post('/api/admin/servers/:serverId/bump-version', (req, res) => {
    const srv = resolveServer(req.params.serverId);
    if (!srv) {
      res.status(404).json({ error: 'Server not found.' });
      return;
    }
    state = updateServerInState(state, srv.id, (cur) => ({
      ...cur,
      config: { ...cur.config, clientVersion: bumpPatchVersion(cur.config.clientVersion) },
    }));
    saveState(state);
    res.json(sanitizeStateForClient(state));
  });

  app.post('/api/admin/servers/:serverId/news', (req, res) => {
    const srv = resolveServer(req.params.serverId);
    if (!srv) {
      res.status(404).json({ error: 'Server not found.' });
      return;
    }
    const { title, category, summary, content } = req.body as Partial<NewsItem>;
    if (!title?.trim() || !summary?.trim()) {
      res.status(400).json({ error: 'Title and summary are required.' });
      return;
    }
    const trimmedContent = typeof content === 'string' && content.trim() ? content.trim() : undefined;
    const item: NewsItem = {
      id: `news-${crypto.randomUUID().slice(0, 8)}`,
      title: title.trim(),
      category: category ?? 'Notice',
      summary: summary.trim(),
      ...(trimmedContent ? { content: trimmedContent } : {}),
      publishedAt: new Date().toISOString().slice(0, 10),
    };
    state = updateServerInState(state, srv.id, (cur) => ({ ...cur, news: [item, ...cur.news] }));
    saveState(state);
    res.json(sanitizeStateForClient(state));
  });

  app.put('/api/admin/servers/:serverId/news/:id', (req, res) => {
    const srv = resolveServer(req.params.serverId);
    if (!srv) {
      res.status(404).json({ error: 'Server not found.' });
      return;
    }
    const existing = srv.news.find((n) => n.id === req.params.id);
    if (!existing) {
      res.status(404).json({ error: 'Announcement not found.' });
      return;
    }
    const { title, category, summary, content } = req.body as Partial<NewsItem>;
    const nextTitle = typeof title === 'string' ? title.trim() : existing.title;
    const nextSummary = typeof summary === 'string' ? summary.trim() : existing.summary;
    if (!nextTitle || !nextSummary) {
      res.status(400).json({ error: 'Title and summary are required.' });
      return;
    }
    const nextContent =
      typeof content === 'string' ? (content.trim() ? content.trim() : undefined) : existing.content;
    state = updateServerInState(state, srv.id, (cur) => ({
      ...cur,
      news: cur.news.map((n) => {
        if (n.id !== req.params.id) return n;
        const updated: NewsItem = {
          id: n.id,
          title: nextTitle,
          category: category ?? n.category,
          summary: nextSummary,
          publishedAt: n.publishedAt,
        };
        if (nextContent) updated.content = nextContent;
        return updated;
      }),
    }));
    saveState(state);
    res.json(sanitizeStateForClient(state));
  });

  app.delete('/api/admin/servers/:serverId/news/:id', (req, res) => {
    const srv = resolveServer(req.params.serverId);
    if (!srv) {
      res.status(404).json({ error: 'Server not found.' });
      return;
    }
    state = updateServerInState(state, srv.id, (cur) => ({
      ...cur,
      news: cur.news.filter((n) => n.id !== req.params.id),
    }));
    saveState(state);
    res.json(sanitizeStateForClient(state));
  });

  app.post('/api/admin/servers/:serverId/realms', (req, res) => {
    const srv = resolveServer(req.params.serverId);
    if (!srv) {
      res.status(404).json({ error: 'Server not found.' });
      return;
    }
    const body = req.body as Partial<ServerRealm>;
    const name = (body.name ?? '').trim();
    if (!name) {
      res.status(400).json({ error: 'Realm name is required.' });
      return;
    }
    const type: ServerRealm['type'] =
      body.type === 'Non-PVP' || body.type === 'Castle Siege' ? body.type : 'PVP';
    const maxPlayers = Math.max(10, Math.min(5000, Math.round(Number(body.maxPlayers) || 350)));
    const playersOnline = Math.max(0, Math.min(maxPlayers, Math.round(Number(body.playersOnline) || 0)));
    const subCode = Math.max(0, Math.min(999, Math.round(Number(body.subCode) || srv.realms.length)));
    const realm: ServerRealm = {
      id: `${srv.id}-r-${crypto.randomUUID().slice(0, 6)}`,
      name: name.slice(0, 48),
      subCode,
      type,
      online: body.online !== false,
      playersOnline,
      maxPlayers,
    };
    state = updateServerInState(state, srv.id, (cur) => ({
      ...cur,
      realms: [...cur.realms, realm],
    }));
    saveState(state);
    res.json(sanitizeStateForClient(state));
  });

  app.put('/api/admin/servers/:serverId/realms/:id', (req, res) => {
    const srv = resolveServer(req.params.serverId);
    if (!srv) {
      res.status(404).json({ error: 'Server not found.' });
      return;
    }
    const patch = req.body as Partial<ServerRealm>;
    if (typeof patch.name === 'string' && !patch.name.trim()) {
      res.status(400).json({ error: 'Realm name cannot be empty.' });
      return;
    }
    state = updateServerInState(state, srv.id, (cur) => ({
      ...cur,
      realms: cur.realms.map((r) => {
        if (r.id !== req.params.id) return r;
        const maxPlayers =
          patch.maxPlayers !== undefined
            ? Math.max(10, Math.min(5000, Math.round(Number(patch.maxPlayers) || r.maxPlayers)))
            : r.maxPlayers;
        const playersOnline =
          patch.playersOnline !== undefined
            ? Math.max(0, Math.min(maxPlayers, Math.round(Number(patch.playersOnline) || 0)))
            : Math.min(maxPlayers, r.playersOnline);
        const subCode =
          patch.subCode !== undefined
            ? Math.max(0, Math.min(999, Math.round(Number(patch.subCode) || 0)))
            : r.subCode;
        const type: ServerRealm['type'] =
          patch.type === 'Non-PVP' || patch.type === 'Castle Siege' || patch.type === 'PVP'
            ? patch.type
            : r.type;
        return {
          ...r,
          name: typeof patch.name === 'string' ? patch.name.trim().slice(0, 48) : r.name,
          subCode,
          type,
          online: typeof patch.online === 'boolean' ? patch.online : r.online,
          playersOnline,
          maxPlayers,
        };
      }),
    }));
    saveState(state);
    res.json(sanitizeStateForClient(state));
  });

  app.delete('/api/admin/servers/:serverId/realms/:id', (req, res) => {
    const srv = resolveServer(req.params.serverId);
    if (!srv) {
      res.status(404).json({ error: 'Server not found.' });
      return;
    }
    if (srv.realms.length <= 1) {
      res.status(400).json({ error: 'At least one sub-server realm must remain per server.' });
      return;
    }
    state = updateServerInState(state, srv.id, (cur) => ({
      ...cur,
      realms: cur.realms.filter((r) => r.id !== req.params.id),
    }));
    saveState(state);
    res.json(sanitizeStateForClient(state));
  });

  // Launch Handshake per server
  const handleLaunchHandshake = (serverId: string | undefined, req: express.Request, res: express.Response) => {
    const srv = resolveServer(serverId);
    if (!srv) {
      res.status(404).json({ error: 'Server not found.' });
      return;
    }
    const body = req.body as {
      launcherVersion?: string;
      localFiles?: LocalFileMap;
      clientOptions?: ClientOptions;
      configFormat?: ClientConfigFormat;
      rootConfigIni?: RootConfigIni;
      settingsIni?: SettingsIniConfig;
      clientDirectory?: string;
    };

    const launcherVersion = body.launcherVersion || srv.config.minLauncherVersion;
    const localFiles: LocalFileMap =
      body.localFiles ??
      Object.fromEntries(
        srv.patches.map((p) => [p.relativePath, { crc32: p.crc32, sizeBytes: p.sizeBytes }])
      );

    const preflight = evaluateLaunchPreflight(srv, localFiles, launcherVersion);
    const clientOpts: ClientOptions = body.clientOptions ?? DEFAULT_CLIENT_OPTIONS;
    const effectiveRootCfg: RootConfigIni = body.rootConfigIni ?? srv.rootConfigIni;
    const effectiveSettingsIni: SettingsIniConfig =
      body.settingsIni ?? srv.settingsIni ?? createDefaultSettingsIni();
    const effectiveFmt: ClientConfigFormat =
      body.configFormat ??
      (srv.id === 'srv-season6' || srv.shortCode.toUpperCase().includes('S6')
        ? 'settings_ini_s6'
        : 'config_ini_v4');
    const launchToken = preflight.allowed
      ? `MU-${crypto.randomBytes(6).toString('hex').toUpperCase()}`
      : undefined;

    const cliArgs = buildMainExeCliArgs(srv.mainExe, srv.config, {
      launchToken: launchToken ?? 'BLOCKED',
      language: clientOpts.language,
      accountId: clientOpts.rememberAccount,
    });

    const clientDir = body.clientDirectory?.trim() || srv.defaultInstallDir;
    const exePath = `${clientDir.replace(/\\+$/, '')}\\${srv.mainExe.executableName}`;
    const registryWrites = srv.mainExe.writeRegistryOnLaunch
      ? buildRegistryEntries(srv.mainExe, clientOpts)
      : [];

    const presetId = effectiveRootCfg.graphics.GraphicsPreset;
    const ifaceLabel =
      CUSTOM_INTERFACE_LABELS[effectiveSettingsIni.other.CustomInterface] ??
      `Theme #${effectiveSettingsIni.other.CustomInterface}`;
    const isS6 = effectiveFmt === 'settings_ini_s6';
    const presetLabel = isS6
      ? `Settings.ini (S6 · ${ifaceLabel})`
      : (GRAPHICS_PRESET_LABELS[presetId] ?? `Preset ${presetId}`);

    res.status(preflight.allowed ? 200 : 403).json({
      allowed: preflight.allowed,
      serverId: srv.id,
      serverName: srv.config.serverName,
      reason: preflight.reason,
      launchToken,
      commandLine: `${srv.mainExe.executableName} ${cliArgs}`,
      executablePath: exePath,
      workingDirectory: srv.mainExe.enforceWorkingDir ? clientDir : '%USERPROFILE%',
      mutexName: srv.mainExe.enforceMutex ? srv.mainExe.mutexName : 'None',
      uacElevation: srv.mainExe.requireAdmin ? 'requireAdministrator' : 'asInvoker',
      registryWrites,
      rootConfigSummary: {
        path: `${clientDir.replace(/\\+$/, '')}\\${isS6 ? 'Settings.ini' : 'config.ini'}`,
        configFileName: isS6 ? 'Settings.ini' : 'config.ini',
        detectedConfigVersion: isS6 ? `S6 Custom (${ifaceLabel})` : `v${effectiveRootCfg.graphics.ConfigVersion}`,
        presetLabel,
        fpsTarget: effectiveRootCfg.graphics.FpsTarget,
        newEngine: effectiveRootCfg.graphics.NewEngine === 1,
        borderless: effectiveRootCfg.graphics.Borderless === 1,
        languageCode: effectiveRootCfg.languageCode || clientOpts.language,
      },
      checks: preflight.checks,
      issuedAt: new Date().toISOString(),
    });
  };

  app.post('/api/servers/:serverId/launch-handshake', (req, res) => {
    handleLaunchHandshake(req.params.serverId, req, res);
  });

  app.post('/api/launch-handshake', (req, res) => {
    const body = req.body as { serverId?: string };
    handleLaunchHandshake(body.serverId, req, res);
  });

  // Game Chat (Last 30 Messages) + Discord Integration Endpoints
  app.get('/api/servers/:serverId/chat', (req, res) => {
    const srv = resolveServer(req.params.serverId);
    if (!srv) {
      res.status(404).json({ error: 'Server not found.' });
      return;
    }
    const { webhookUrl: _secret, ...publicDiscord } = srv.discord;
    const verifiedMessages = getRecentChatMessages(srv.chatMessages ?? [], MAX_CHAT_MESSAGES).map(
      (m) => ({
        ...m,
        verifiedByServer: true,
        deliveryStatus: 'verified' as const,
      })
    );
    res.json({
      messages: verifiedMessages,
      discord: publicDiscord,
      serverTime: new Date().toISOString(),
    });
  });

  app.post('/api/servers/:serverId/chat', async (req, res) => {
    const srv = resolveServer(req.params.serverId);
    if (!srv) {
      res.status(404).json({ error: 'Server not found.' });
      return;
    }
    const body = req.body as {
      author?: string;
      text?: string;
      channel?: ChatChannel;
      characterClassId?: string;
      characterClass?: string;
      clientMessageId?: string;
    };
    const author = (body.author ?? 'Adventurer').trim();
    const text = (body.text ?? '').trim();
    const errMsg = validateChatInput(author, text);
    if (errMsg) {
      res.status(400).json({ error: errMsg });
      return;
    }
    const allowedChannels: ChatChannel[] = ['Global', 'Trade', 'Guild', 'Discord'];
    const channel: ChatChannel = allowedChannels.includes(body.channel as ChatChannel)
      ? (body.channel as ChatChannel)
      : 'Global';

    const resolvedClassId = resolveMuClassId(body.characterClassId, body.characterClass, author);
    const resolvedClass = getMuClassById(resolvedClassId);
    const cleanClientMessageId =
      typeof body.clientMessageId === 'string'
        ? body.clientMessageId.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 48)
        : '';

    const newMessage: ChatMessage = {
      id: `chat-${crypto.randomUUID().slice(0, 8)}`,
      serverId: srv.id,
      author,
      role: 'player',
      channel,
      characterClassId: resolvedClass.id,
      characterClass: resolvedClass.name,
      text,
      timestamp: new Date().toISOString(),
      source: 'launcher',
      verifiedByServer: true,
      deliveryStatus: 'verified',
      ...(cleanClientMessageId ? { clientMessageId: cleanClientMessageId } : {}),
    };

    const nextMessages = appendChatMessage(srv.chatMessages ?? [], newMessage, MAX_CHAT_MESSAGES).map(
      (m) => ({
        ...m,
        verifiedByServer: true,
        deliveryStatus: 'verified' as const,
      })
    );
    state = updateServerInState(state, srv.id, (cur) => ({
      ...cur,
      chatMessages: nextMessages,
    }));
    saveState(state);

    let discordRelayed = false;
    if (
      srv.discord.enabled &&
      srv.discord.bridgeChatToDiscord &&
      srv.discord.webhookUrl.trim().startsWith('http')
    ) {
      try {
        const payload = buildDiscordWebhookPayload(
          srv.config.serverName,
          srv.discord.channelName,
          newMessage
        );
        const hookRes = await fetch(srv.discord.webhookUrl.trim(), {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
        });
        discordRelayed = hookRes.ok;
      } catch {
        discordRelayed = false;
      }
    }

    res.json({
      messages: nextMessages,
      savedMessage: newMessage,
      verifiedByServer: true,
      discordRelayed,
    });
  });

  app.post('/api/servers/:serverId/discord/inbound', (req, res) => {
    const srv = resolveServer(req.params.serverId);
    if (!srv) {
      res.status(404).json({ error: 'Server not found.' });
      return;
    }
    const body = req.body as { author?: string; text?: string };
    const author = (body.author ?? 'DiscordMember').trim();
    const text = (body.text ?? '').trim();
    const errMsg = validateChatInput(author, text);
    if (errMsg) {
      res.status(400).json({ error: errMsg });
      return;
    }
    const msg: ChatMessage = {
      id: `dc-${crypto.randomUUID().slice(0, 8)}`,
      serverId: srv.id,
      author,
      role: 'discord',
      channel: 'Discord',
      characterClass: 'Discord',
      text,
      timestamp: new Date().toISOString(),
      source: 'discord',
      verifiedByServer: true,
      deliveryStatus: 'verified',
    };
    const nextMessages = appendChatMessage(srv.chatMessages ?? [], msg, MAX_CHAT_MESSAGES).map(
      (m) => ({
        ...m,
        verifiedByServer: true,
        deliveryStatus: 'verified' as const,
      })
    );
    state = updateServerInState(state, srv.id, (cur) => ({ ...cur, chatMessages: nextMessages }));
    saveState(state);
    res.json({ messages: nextMessages, verifiedByServer: true });
  });

  app.get('/api/servers/:serverId/discord/widget', async (req, res) => {
    const srv = resolveServer(req.params.serverId);
    if (!srv) {
      res.status(404).json({ error: 'Server not found.' });
      return;
    }
    const guildId = (srv.discord.guildId ?? '').trim();
    if (!srv.discord.enabled || !guildId) {
      res.json({
        enabled: false,
        presenceCount: 0,
        inviteUrl: srv.discord.inviteUrl || srv.config.discordUrl,
      });
      return;
    }
    try {
      const resp = await fetch(`https://discord.com/api/guilds/${encodeURIComponent(guildId)}/widget.json`);
      if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
      const data = (await resp.json()) as {
        name?: string;
        presence_count?: number;
        instant_invite?: string;
      };
      res.json({
        enabled: true,
        name: data.name || srv.config.serverName,
        presenceCount: Number(data.presence_count) || 0,
        inviteUrl: data.instant_invite || srv.discord.inviteUrl || srv.config.discordUrl,
      });
    } catch {
      res.json({
        enabled: true,
        name: srv.config.serverName,
        presenceCount: 0,
        inviteUrl: srv.discord.inviteUrl || srv.config.discordUrl,
      });
    }
  });

  app.put('/api/admin/servers/:serverId/discord', (req, res) => {
    const srv = resolveServer(req.params.serverId);
    if (!srv) {
      res.status(404).json({ error: 'Server not found.' });
      return;
    }
    const incoming = req.body as Partial<DiscordConfig>;
    if (
      typeof incoming.inviteUrl === 'string' &&
      incoming.inviteUrl.trim().length > 0 &&
      !sanitizeExternalLinkInput(incoming.inviteUrl)
    ) {
      res.status(400).json({ error: 'Invalid Discord invite URL scheme.' });
      return;
    }
    const cleanInvite =
      typeof incoming.inviteUrl === 'string'
        ? sanitizeExternalLinkInput(incoming.inviteUrl)
        : undefined;
    const nextWebhookUrl =
      typeof incoming.webhookUrl === 'string' &&
      incoming.webhookUrl.trim() !== '***CONFIGURED***'
        ? incoming.webhookUrl.trim()
        : undefined;
    state = updateServerInState(state, srv.id, (cur) => ({
      ...cur,
      config: {
        ...cur.config,
        discordUrl: cleanInvite && cleanInvite.length > 0 ? cleanInvite : cur.config.discordUrl,
      },
      discord: {
        ...cur.discord,
        ...incoming,
        webhookUrl: nextWebhookUrl !== undefined ? nextWebhookUrl : cur.discord.webhookUrl,
        ...(cleanInvite !== undefined ? { inviteUrl: cleanInvite } : {}),
      },
    }));
    saveState(state);
    res.json(sanitizeStateForClient(state));
  });

  app.post('/api/admin/servers/:serverId/discord/test', async (req, res) => {
    const srv = resolveServer(req.params.serverId);
    if (!srv) {
      res.status(404).json({ error: 'Server not found.' });
      return;
    }
    const hookUrl = srv.discord.webhookUrl.trim();
    if (!hookUrl) {
      res.status(400).json({ error: 'Enter and save a Discord Webhook URL before sending a live webhook ping.' });
      return;
    }
    const testMsg: ChatMessage = {
      id: `dc-test-${crypto.randomUUID().slice(0, 6)}`,
      serverId: srv.id,
      author: 'LauncherBridge',
      role: 'discord',
      channel: 'Discord',
      characterClass: 'Discord',
      text: `Live webhook verified for ${srv.config.serverName} (${srv.discord.channelName}).`,
      timestamp: new Date().toISOString(),
      source: 'discord',
    };
    try {
      const payload = buildDiscordWebhookPayload(
        srv.config.serverName,
        srv.discord.channelName,
        testMsg
      );
      const hookRes = await fetch(hookUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      if (!hookRes.ok) {
        res.status(502).json({ error: `Discord returned HTTP ${hookRes.status}. Verify the webhook URL.` });
        return;
      }
      const nextMessages = appendChatMessage(srv.chatMessages ?? [], testMsg, MAX_CHAT_MESSAGES);
      state = updateServerInState(state, srv.id, (cur) => ({ ...cur, chatMessages: nextMessages }));
      saveState(state);
      res.json({ ok: true, state: sanitizeStateForClient(state) });
    } catch (err) {
      res.status(502).json({
        error: err instanceof Error ? err.message : 'Unable to reach Discord webhook endpoint.',
      });
    }
  });

  // Export Lightweight Launcher-First Windows Build Kit (.zip)
  app.get('/api/export-launcher-kit', requireAdminAuth, async (req, res) => {
    const origin = getRequestOrigin(req);
    const primary = getActiveServer(state);
    const assetsDir = normalizeAssetsDir(primary.config.launcherAssetsDir);
    const zip = new JSZip();

    zip.file('Launcher.cs', generateLauncherCs(state, origin));
    zip.file('MuLauncher.csproj', generateCsproj(state));
    zip.file('app.manifest', generateAppManifest(state));
    zip.file('build-launcher.bat', generateBuildBat(state));
    zip.file('README.md', generateReadmeMd(state, origin));
    zip.file('config.ini', serializeRootConfigIni(primary.rootConfigIni));

    zip.file(`${assetsDir}/launcher.ini`, generateLauncherIni(state, origin));
    zip.file(`${assetsDir}/version.dat`, generateVersionDat(primary));

    for (const [assetName, diskPath] of Object.entries(ASSET_DISK_FILES)) {
      if (fs.existsSync(diskPath)) {
        const assetBuf = fs.readFileSync(diskPath);
        zip.file(`${assetsDir}/assets/${assetName}`, assetBuf);
        if (assetName.toLowerCase() === 'app.ico') {
          zip.file('app.ico', assetBuf);
        }
      }
    }

    const buffer = await zip.generateAsync({ type: 'nodebuffer', compression: 'DEFLATE' });
    const safeName = state.networkName.replace(/[^a-z0-9]+/gi, '-').replace(/^-|-$/g, '') || 'MuOnline';
    res.setHeader('Content-Type', 'application/zip');
    res.setHeader('Content-Disposition', `attachment; filename="${safeName}-Launcher-Bootstrapper.zip"`);
    res.send(buffer);
  });

  // Export Complete XAMPP (Apache + PHP) Deployment Package (.zip) for C:\xampp\htdocs\
  app.get('/api/export-xampp-package', requireAdminAuth, async (_req, res) => {
    const primary = getActiveServer(state);
    const basePath = primary.config.launcherWebBasePath || '/mu-launcher';
    const zip = new JSZip();

    // Ensure compiled SPA (base: './') is ready to embed so http://localhost/<folder>/ loads immediately
    const distDir = path.resolve(process.cwd(), 'dist');
    const distIndex = path.join(distDir, 'index.html');
    if (!fs.existsSync(distIndex)) {
      await viteBuild({ logLevel: 'silent' });
    }

    if (fs.existsSync(distDir)) {
      const addDistRecursive = (dir: string, relBase: string) => {
        for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
          const full = path.join(dir, entry.name);
          const rel = relBase ? `${relBase}/${entry.name}` : entry.name;
          if (entry.isDirectory()) {
            // Skip uploaded preview reference attachments under assets/aistudio if copied from public/
            if (rel === 'assets/aistudio') continue;
            addDistRecursive(full, rel);
          } else {
            zip.file(rel, fs.readFileSync(full));
          }
        }
      };
      addDistRecursive(distDir, '');
    }

    zip.file('index.php', generateXamppIndexPhp(state));
    zip.file('.htaccess', generateXamppHtaccess(basePath));
    zip.file('api.php', generateXamppApiPhp(state));
    zip.file('admin.php', generateXamppAdminPhp(state));
    zip.file('XAMPP-SETUP.md', generateXamppSetupMd(state, basePath));
    zip.file('data/webserver-state.json', JSON.stringify(state, null, 2));
    zip.file(
      'clients/README.txt',
      'Upload per-server full client .zip archives via Server Admin / admin.php or place inside clients/<serverId>/<Name>.zip.\n'
    );

    for (const srv of state.servers) {
      zip.file(
        `updates/${srv.id}/DROP-FILES-HERE.txt`,
        `Drop updated client files for ${srv.config.serverName} here (e.g. main.exe, Main.dll, Data/Local/ServerList.bmd, Data/World1/).\n`
      );
      for (const patch of srv.patches) {
        const cleanRel = patch.relativePath.replace(/^\/+/, '');
        zip.file(`updates/${srv.id}/${cleanRel}`, getPatchBuffer(patch, srv.id));
      }

      const uploadedZip = resolveUploadedClientZipPath(srv);
      if (uploadedZip) {
        const stat = fs.statSync(uploadedZip.filePath);
        if (stat.size <= MAX_XAMPP_EMBED_ZIP_BYTES) {
          zip.file(`clients/${srv.id}/${uploadedZip.fileName}`, fs.readFileSync(uploadedZip.filePath));
        } else {
          zip.file(
            `clients/${srv.id}/COPY-LARGE-ZIP-HERE.txt`,
            `Hosted archive "${uploadedZip.fileName}" (${formatBytes(stat.size)}) exceeds the 64 MB combined export limit.\n` +
              `Copy clients/${srv.id}/${uploadedZip.fileName} directly into C:\\xampp\\htdocs\\<folder>\\clients\\${srv.id}\\ or upload via admin.php.\n`
          );
        }
      }
    }

    const foundLauncherBin = findLauncherDiskBinary();
    zip.file(
      'updates/launcher/DROP-FILES-HERE.txt',
      'Drop compiled Launcher.exe here to automatically serve Launcher self-updates to connected players.\n'
    );
    if (foundLauncherBin && fs.existsSync(foundLauncherBin.filePath)) {
      zip.file(`updates/launcher/${foundLauncherBin.fileName}`, fs.readFileSync(foundLauncherBin.filePath));
    }

    for (const [assetName, diskPath] of Object.entries(ASSET_DISK_FILES)) {
      if (fs.existsSync(diskPath)) {
        zip.file(`launcher-assets/${assetName}`, fs.readFileSync(diskPath));
      }
    }

    const buffer = await zip.generateAsync({ type: 'nodebuffer', compression: 'DEFLATE' });
    const safeName = state.networkName.replace(/[^a-z0-9]+/gi, '-').replace(/^-|-$/g, '') || 'MuOnline';
    res.setHeader('Content-Type', 'application/zip');
    res.setHeader('Content-Disposition', `attachment; filename="${safeName}-XAMPP-htdocs.zip"`);
    res.send(buffer);
  });

  // Mount Vite in dev or serve dist in production
  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`MuOnline Multi-Server Hextech Launcher & WebServer running on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
