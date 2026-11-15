import crypto from 'node:crypto';
import fs from 'node:fs';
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
import { computeCrc32Bytes } from './src/lib/crc32';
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
  resolveWebServerOrigin,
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
import type {
  AutoUpdateManifest,
  ChatChannel,
  ChatMessage,
  ClientOptions,
  DiscordConfig,
  FullClientZipPackage,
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

function computeSha256(buf: Buffer): string {
  return crypto.createHash('sha256').update(buf).digest('hex');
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
  ...Object.fromEntries(
    MU_CHARACTER_CLASSES.map((cls) => [
      cls.assetName,
      path.resolve(process.cwd(), cls.avatarFile),
    ])
  ),
};

function getPatchBuffer(entry: Pick<PatchEntry, 'relativePath' | 'content'>): Buffer {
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
        const buf = getPatchBuffer(p);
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
      const existingPaths = new Set((savedSrv.patches ?? []).map((p) => p.relativePath.toLowerCase()));
      const patches = [...(savedSrv.patches ?? [])];
      if (defaultSrvExists(defaultSeed.servers, savedSrv.id)) {
        for (const sp of seedSrv.patches) {
          if (!existingPaths.has(sp.relativePath.toLowerCase())) {
            patches.push(sp);
          }
        }
      }
      return {
        ...seedSrv,
        ...savedSrv,
        fullClientZip: { ...seedSrv.fullClientZip, ...savedSrv.fullClientZip },
        config: { ...seedSrv.config, ...savedSrv.config },
        mainExe: { ...seedSrv.mainExe, ...savedSrv.mainExe },
        discord: { ...seedSrv.discord, ...(savedSrv.discord ?? {}) },
        chatMessages:
          Array.isArray(savedSrv.chatMessages) && savedSrv.chatMessages.length > 0
            ? getRecentChatMessages(savedSrv.chatMessages, MAX_CHAT_MESSAGES)
            : seedSrv.chatMessages,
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
  app.use(express.json({ limit: '5mb' }));

  let state = loadState();

  const resolveServer = (serverId?: string): ServerProfile | undefined => {
    if (!serverId) return getActiveServer(state);
    return state.servers.find((s) => s.id === serverId);
  };

  // Full Multi-Server WebServer state
  app.get('/api/state', (_req, res) => {
    res.json(state);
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
    res.json(state);
  });

  // Add a new Game Server profile to the multi-server network
  app.post('/api/admin/servers', (req, res) => {
    const body = req.body as {
      serverName?: string;
      shortCode?: string;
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

    const newServer: ServerProfile = {
      ...template,
      id,
      shortCode,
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
    };

    state = {
      ...state,
      servers: [...state.servers, newServer],
      activeServerId: id,
    };
    saveState(state);
    res.json(state);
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
    res.json(state);
  });

  // Public AutoUpdate manifests (per-server and active alias)
  app.get('/api/servers/:serverId/manifest', (req, res) => {
    const srv = resolveServer(req.params.serverId);
    if (!srv) {
      res.status(404).json({ error: 'Server not found.' });
      return;
    }
    res.json(buildPublicManifest(srv, getRequestOrigin(req)));
  });

  app.get('/api/manifest', (req, res) => {
    const srv = resolveServer(req.query.serverId as string | undefined) ?? getActiveServer(state);
    res.json(buildPublicManifest(srv, getRequestOrigin(req)));
  });

  // Classic PatchList.txt (per-server and active alias)
  app.get('/api/servers/:serverId/patchlist.txt', (req, res) => {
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

  // FULL CLIENT .ZIP ARCHIVE ENDPOINT (Distinct from incremental AutoUpdates!)
  // Builds and streams a real .zip archive per server containing base client, main.exe, DLLs, Data/, config.ini or Settings.ini, and Data/launcher/
  app.get('/api/servers/:serverId/client-package.zip', async (req, res) => {
    const srv = resolveServer(req.params.serverId);
    if (!srv) {
      res.status(404).json({ error: 'Server not found.' });
      return;
    }

    const origin = getRequestOrigin(req);
    const assetsDir = normalizeAssetsDir(srv.config.launcherAssetsDir);
    const zip = new JSZip();

    // Base client binaries, DLLs, BMD tables & assets
    for (const patch of srv.patches) {
      const cleanRel = patch.relativePath.replace(/^\/+/, '');
      zip.file(cleanRel, getPatchBuffer(patch));
    }

    // Standard MuOnline base client directories included inside the .zip installation archive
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
    const cfgFmt: ClientConfigFormat =
      srv.clientConfigFormat ?? (srv.id === 'srv-season6' ? 'settings_ini_s6' : 'config_ini_v4');
    if (cfgFmt === 'settings_ini_s6') {
      zip.file('Settings.ini', serializeSettingsIni(srv.settingsIni ?? createDefaultSettingsIni()));
    } else {
      zip.file('config.ini', serializeRootConfigIni(srv.rootConfigIni));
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
    res.send(archiveBuf);
  });

  // Serve real downloadable delta patch files per server & active alias
  const handlePatchDownload = (srv: ServerProfile | undefined, relPath: string, res: express.Response) => {
    if (!srv) {
      res.status(404).json({ error: 'Server not found.' });
      return;
    }
    const entry = srv.patches.find(
      (p) => p.relativePath.replace(/\\/g, '/').toLowerCase() === relPath.toLowerCase()
    );
    if (!entry) {
      res.status(404).json({ error: `Patch file '${relPath}' not found in manifest.` });
      return;
    }
    const payload = getPatchBuffer(entry);
    res.setHeader('Content-Type', 'application/octet-stream');
    res.setHeader('X-Mu-CRC32', entry.crc32);
    res.setHeader('X-Mu-SHA256', entry.sha256);
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="${path.basename(entry.relativePath)}"`
    );
    res.send(payload);
  };

  app.get('/api/servers/:serverId/updates/*', (req, res) => {
    const prefix = `/api/servers/${req.params.serverId}/updates/`;
    const relPath = decodeURIComponent(req.path.slice(prefix.length)).replace(/^\/+/, '');
    handlePatchDownload(resolveServer(req.params.serverId), relPath, res);
  });

  app.get('/api/updates/*', (req, res) => {
    const relPath = decodeURIComponent(req.path.replace(/^\/api\/updates\//, '')).replace(/^\/+/, '');
    handlePatchDownload(getActiveServer(state), relPath, res);
  });

  // Admin: update general WebServer & Full Client .zip config for a server
  const handleUpdateConfig = (serverId: string, body: Partial<ServerConfig>, res: express.Response) => {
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
    state = updateServerInState(state, serverId, (srv) => ({
      ...srv,
      config: { ...srv.config, ...body, connectServerPort: port },
    }));
    saveState(state);
    res.json(state);
  };

  app.put('/api/admin/servers/:serverId/config', (req, res) => {
    handleUpdateConfig(req.params.serverId, req.body as Partial<ServerConfig>, res);
  });

  app.put('/api/admin/config', (req, res) => {
    handleUpdateConfig(getActiveServer(state).id, req.body as Partial<ServerConfig>, res);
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
    res.json(state);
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
    res.json(state);
  };

  app.put('/api/admin/servers/:serverId/main-exe', (req, res) => {
    handleUpdateMainExe(req.params.serverId, req.body as Partial<MainExeRequirements>, res);
  });

  app.put('/api/admin/main-exe', (req, res) => {
    handleUpdateMainExe(getActiveServer(state).id, req.body as Partial<MainExeRequirements>, res);
  });

  // Admin: update %root%/config.ini defaults
  app.put('/api/admin/servers/:serverId/root-config-ini', (req, res) => {
    const srv = resolveServer(req.params.serverId);
    if (!srv) {
      res.status(404).json({ error: 'Server not found.' });
      return;
    }
    const incoming = req.body as Partial<RootConfigIni>;
    state = updateServerInState(state, srv.id, (cur) => ({
      ...cur,
      rootConfigIni: {
        ...cur.rootConfigIni,
        ...incoming,
        settingsFont: { ...cur.rootConfigIni.settingsFont, ...incoming.settingsFont },
        graphics: { ...cur.rootConfigIni.graphics, ...incoming.graphics },
        ceffect: { ...cur.rootConfigIni.ceffect, ...incoming.ceffect },
      },
    }));
    saveState(state);
    res.json(state);
  });

  // Admin: add/update patch file in a server's AutoUpdate manifest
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
    };

    const relativePath = (body.relativePath ?? '').trim().replace(/\\/g, '/').replace(/^\/+/, '');
    if (!relativePath || relativePath.includes('..')) {
      res.status(400).json({ error: 'Valid relative client path is required (e.g. Data/Local/Item.bmd).' });
      return;
    }

    const content = body.content && body.content.length > 0 ? body.content : `${relativePath}@${Date.now()}`;
    const buf = Buffer.from(content, 'utf8');
    const crc32 = computeCrc32Bytes(buf);
    const sha256 = computeSha256(buf);
    const now = new Date().toISOString();

    const existingIdx = srv.patches.findIndex(
      (p) =>
        (body.id && p.id === body.id) ||
        p.relativePath.toLowerCase() === relativePath.toLowerCase()
    );

    const entry: PatchEntry = {
      id: existingIdx >= 0 ? srv.patches[existingIdx].id : `patch-${crypto.randomUUID().slice(0, 8)}`,
      relativePath,
      category: body.category ?? 'data',
      version: (body.version ?? srv.config.clientVersion).trim() || srv.config.clientVersion,
      sizeBytes: buf.byteLength,
      crc32,
      sha256,
      required: Boolean(body.required ?? true),
      updatedAt: now,
      content,
    };

    const nextPatches = [...srv.patches];
    if (existingIdx >= 0) nextPatches[existingIdx] = entry;
    else nextPatches.unshift(entry);

    state = updateServerInState(state, srv.id, (cur) => ({ ...cur, patches: nextPatches }));
    saveState(state);
    res.json({ entry, state });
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
    const nextPatches = srv.patches.filter((p) => p.id !== req.params.id);
    if (nextPatches.length === srv.patches.length) {
      res.status(404).json({ error: 'Patch entry not found.' });
      return;
    }
    state = updateServerInState(state, srv.id, (cur) => ({ ...cur, patches: nextPatches }));
    saveState(state);
    res.json(state);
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
    res.json(state);
  });

  app.post('/api/admin/servers/:serverId/news', (req, res) => {
    const srv = resolveServer(req.params.serverId);
    if (!srv) {
      res.status(404).json({ error: 'Server not found.' });
      return;
    }
    const { title, category, summary } = req.body as Partial<NewsItem>;
    if (!title?.trim() || !summary?.trim()) {
      res.status(400).json({ error: 'Title and summary are required.' });
      return;
    }
    const item: NewsItem = {
      id: `news-${crypto.randomUUID().slice(0, 8)}`,
      title: title.trim(),
      category: category ?? 'Notice',
      summary: summary.trim(),
      publishedAt: new Date().toISOString().slice(0, 10),
    };
    state = updateServerInState(state, srv.id, (cur) => ({ ...cur, news: [item, ...cur.news] }));
    saveState(state);
    res.json(state);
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
    res.json(state);
  });

  app.put('/api/admin/servers/:serverId/realms/:id', (req, res) => {
    const srv = resolveServer(req.params.serverId);
    if (!srv) {
      res.status(404).json({ error: 'Server not found.' });
      return;
    }
    const patch = req.body as Partial<ServerRealm>;
    state = updateServerInState(state, srv.id, (cur) => ({
      ...cur,
      realms: cur.realms.map((r) => (r.id === req.params.id ? { ...r, ...patch } : r)),
    }));
    saveState(state);
    res.json(state);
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
      srv.clientConfigFormat ??
      (srv.id === 'srv-season6' ? 'settings_ini_s6' : 'config_ini_v4');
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
    res.json({
      messages: getRecentChatMessages(srv.chatMessages ?? [], MAX_CHAT_MESSAGES),
      discord: publicDiscord,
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
    };

    const nextMessages = appendChatMessage(srv.chatMessages ?? [], newMessage, MAX_CHAT_MESSAGES);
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

    res.json({ messages: nextMessages, discordRelayed });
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
    };
    const nextMessages = appendChatMessage(srv.chatMessages ?? [], msg, MAX_CHAT_MESSAGES);
    state = updateServerInState(state, srv.id, (cur) => ({ ...cur, chatMessages: nextMessages }));
    saveState(state);
    res.json({ messages: nextMessages });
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
    state = updateServerInState(state, srv.id, (cur) => ({
      ...cur,
      config: {
        ...cur.config,
        discordUrl: incoming.inviteUrl?.trim() || cur.config.discordUrl,
      },
      discord: {
        ...cur.discord,
        ...incoming,
      },
    }));
    saveState(state);
    res.json(state);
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
      res.json({ ok: true, state });
    } catch (err) {
      res.status(502).json({
        error: err instanceof Error ? err.message : 'Unable to reach Discord webhook endpoint.',
      });
    }
  });

  // Export Lightweight Launcher-First Windows Build Kit (.zip)
  app.get('/api/export-launcher-kit', async (req, res) => {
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
        zip.file(`${assetsDir}/assets/${assetName}`, fs.readFileSync(diskPath));
      }
    }

    const buffer = await zip.generateAsync({ type: 'nodebuffer', compression: 'DEFLATE' });
    const safeName = state.networkName.replace(/[^a-z0-9]+/gi, '-').replace(/^-|-$/g, '') || 'MuOnline';
    res.setHeader('Content-Type', 'application/zip');
    res.setHeader('Content-Disposition', `attachment; filename="${safeName}-Launcher-Bootstrapper.zip"`);
    res.send(buffer);
  });

  // Export Complete XAMPP (Apache + PHP) Deployment Package (.zip) for C:\xampp\htdocs\
  app.get('/api/export-xampp-package', async (_req, res) => {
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
      'Drop your pre-packaged full client .zip files here (e.g. Aethelgard-SeasonX-FullClient.zip), or let api.php generate them dynamically.\n'
    );

    for (const srv of state.servers) {
      for (const patch of srv.patches) {
        const cleanRel = patch.relativePath.replace(/^\/+/, '');
        zip.file(`updates/${srv.id}/${cleanRel}`, getPatchBuffer(patch));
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
