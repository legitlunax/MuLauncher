import type { DiscordConfig, ServerConfig, ServerProfile, WebServerState } from './types';
import { normalizeCastleSiegeConfig } from './castleSiege';
import { normalizeServerCardColor } from './serverColors';

export interface ParsedLauncherIni {
  webServerHost: string;
  webServerPort: number;
  protocol: 'http' | 'https';
  basePath: string;
  webServerMode: 'node' | 'xampp';
  manifestPath: string;
  patchListPath: string;
  handshakePath: string;
  updatePath: string;
  clientZipPath: string;
  chatPath: string;
  assetsDir: string;
  versionFile: string;
  cacheDir: string;
  clientVersion: string;
  minLauncherVersion: string;
  serverCount: number;
  websiteUrl: string;
  registerUrl: string;
  storeUrl: string;
  rankingsUrl: string;
  discordInviteUrl: string;
  discordChannel: string;
  discordRichPresence: boolean;
}

export interface ResolvedServerLinks {
  portalUrl: string;
  discordUrl: string;
  registerUrl: string;
  storeUrl: string;
  rankingsUrl: string;
}

export function sanitizeExternalLinkInput(raw?: string): string {
  const trimmed = (raw ?? '').trim();
  if (!trimmed) return '';
  if (/^(javascript|vbscript|data):/i.test(trimmed)) return '';
  return trimmed;
}

export function resolveExternalLink(
  rawOrPath: string | undefined,
  websiteBase: string,
  defaultPath: string
): string {
  const safeBaseRaw = sanitizeExternalLinkInput(websiteBase) || 'https://aethelgardmu.net';
  const normalizedBase = (/^https?:\/\//i.test(safeBaseRaw) ? safeBaseRaw : `https://${safeBaseRaw}`).replace(
    /\/+$/,
    ''
  );
  const candidate = sanitizeExternalLinkInput(rawOrPath);
  if (!candidate) {
    if (!defaultPath) return normalizedBase;
    return `${normalizedBase}${defaultPath.startsWith('/') ? defaultPath : `/${defaultPath}`}`;
  }
  if (/^https?:\/\//i.test(candidate)) {
    return candidate;
  }
  if (candidate.startsWith('/')) {
    return `${normalizedBase}${candidate}`;
  }
  const firstSlash = candidate.indexOf('/');
  const head = firstSlash >= 0 ? candidate.slice(0, firstSlash) : candidate;
  if (head.includes('.') && !/\s/.test(head)) {
    return `https://${candidate}`;
  }
  return `${normalizedBase}/${candidate}`;
}

export function resolveServerLinks(
  config: Pick<
    ServerConfig,
    'websiteUrl' | 'discordUrl' | 'registerUrl' | 'storeUrl' | 'rankingsUrl'
  >,
  discord?: Pick<DiscordConfig, 'inviteUrl'> | null
): ResolvedServerLinks {
  const portalUrl = resolveExternalLink(config.websiteUrl, 'https://aethelgardmu.net', '');
  const discordRaw = sanitizeExternalLinkInput(discord?.inviteUrl) || sanitizeExternalLinkInput(config.discordUrl);
  const discordUrl = discordRaw
    ? resolveExternalLink(discordRaw, portalUrl, '')
    : 'https://discord.gg/aethelgardmu';
  return {
    portalUrl,
    discordUrl,
    registerUrl: resolveExternalLink(config.registerUrl, portalUrl, '/register'),
    storeUrl: resolveExternalLink(config.storeUrl, portalUrl, '/store'),
    rankingsUrl: resolveExternalLink(config.rankingsUrl, portalUrl, '/rankings'),
  };
}

export function normalizeAssetsDir(dir: string): string {
  const cleaned = dir.trim().replace(/\\/g, '/').replace(/^\/+|\/+$/g, '');
  return cleaned || 'Data/launcher';
}

export function normalizeBasePath(basePath?: string): string {
  const cleaned = (basePath ?? '').trim().replace(/\\/g, '/').replace(/^\/+|\/+$/g, '');
  return cleaned ? `/${cleaned}` : '';
}

export function resolveWebServerOrigin(
  config: Pick<
    ServerConfig,
    'launcherWebHost' | 'launcherWebPort' | 'launcherWebProtocol' | 'launcherWebBasePath'
  >,
  fallbackOrigin: string
): { protocol: 'http' | 'https'; host: string; port: number; basePath: string; origin: string; baseUrl: string } {
  let inferredBasePath = '';
  try {
    const parsedFallback = new URL(fallbackOrigin);
    const cleanedPath = parsedFallback.pathname
      .replace(/\/(index\.(html|php)|admin\.php|dist\/?)$/i, '')
      .replace(/\/+$/, '');
    if (cleanedPath && cleanedPath !== '/') {
      inferredBasePath = normalizeBasePath(cleanedPath);
    }
  } catch {
    // Ignore non-URL fallback
  }

  const basePath = normalizeBasePath(config.launcherWebBasePath) || inferredBasePath;
  const hostInput = (config.launcherWebHost ?? '').trim();

  if (!hostInput) {
    try {
      const url = new URL(fallbackOrigin);
      const protocol = url.protocol === 'https:' ? 'https' : 'http';
      const port = url.port ? parseInt(url.port, 10) : protocol === 'https' ? 443 : 80;
      return {
        protocol,
        host: url.hostname,
        port,
        basePath,
        origin: url.origin,
        baseUrl: `${url.origin}${basePath}`,
      };
    } catch {
      return {
        protocol: 'http',
        host: '127.0.0.1',
        port: 3000,
        basePath,
        origin: 'http://127.0.0.1:3000',
        baseUrl: `http://127.0.0.1:3000${basePath}`,
      };
    }
  }

  const protocol = config.launcherWebProtocol === 'https' ? 'https' : 'http';
  const port = Number(config.launcherWebPort) || (protocol === 'https' ? 443 : 80);
  const omitPort =
    (protocol === 'https' && port === 443) || (protocol === 'http' && port === 80);
  const origin = `${protocol}://${hostInput}${omitPort ? '' : `:${port}`}`;
  return {
    protocol,
    host: hostInput,
    port,
    basePath,
    origin,
    baseUrl: `${origin}${basePath}`,
  };
}

export function resolveClientZipUrl(server: ServerProfile, originOrBaseUrl: string): string {
  const custom = server.fullClientZip.archiveUrl.trim();
  if (custom) return custom;
  return `${originOrBaseUrl.replace(/\/+$/, '')}/api/servers/${server.id}/client-package.zip`;
}

export function generateLauncherIni(
  stateOrServer: WebServerState | ServerProfile,
  fallbackOrigin: string,
  targetServerId?: string
): string {
  const isState = 'servers' in stateOrServer;
  const servers: ServerProfile[] = isState ? stateOrServer.servers : [stateOrServer];
  const primary: ServerProfile = isState
    ? servers.find((s) => s.id === (targetServerId ?? stateOrServer.activeServerId)) ?? servers[0]
    : stateOrServer;
  const networkName = isState ? stateOrServer.networkName : primary.config.serverName;

  const resolved = resolveWebServerOrigin(primary.config, fallbackOrigin);
  const assetsDirWin = normalizeAssetsDir(primary.config.launcherAssetsDir).replace(/\//g, '\\');
  const bp = resolved.basePath;
  const wsMode = primary.config.webServerMode === 'xampp' ? 'xampp' : 'node';
  const primaryLinks = resolveServerLinks(primary.config, primary.discord);

  const serverKeys = servers.map((srv, idx) => `Server${idx}=${srv.id}`).join('\n');
  const serverSections = servers
    .map((srv, idx) => {
      const srvResolved = resolveWebServerOrigin(srv.config, fallbackOrigin);
      const updateUrl =
        srv.config.updateBaseUrl.trim() || `${srvResolved.baseUrl}/api/servers/${srv.id}/updates`;
      const zipUrl = resolveClientZipUrl(srv, srvResolved.baseUrl);
      const links = resolveServerLinks(srv.config, srv.discord);
      const siege = normalizeCastleSiegeConfig(srv.castleSiege);
      const cardColor = normalizeServerCardColor(srv.cardColor, idx);
      return `[Server.${srv.id}]
Name=${srv.config.serverName}
ShortCode=${srv.shortCode}
CardColor=${cardColor}
Season=${srv.config.seasonLabel}
InstallDir=${srv.defaultInstallDir}
ClientZipUrl=${zipUrl}
ClientZipName=${srv.fullClientZip.packageName}
ManifestUrl=${srvResolved.baseUrl}/api/servers/${srv.id}/manifest
PatchListUrl=${srvResolved.baseUrl}/api/servers/${srv.id}/patchlist.txt
HandshakeUrl=${srvResolved.baseUrl}/api/servers/${srv.id}/launch-handshake
ChatUrl=${srvResolved.baseUrl}/api/servers/${srv.id}/chat
EventDatUrl=${srvResolved.baseUrl}/api/servers/${srv.id}/event.dat
UpdateBaseUrl=${updateUrl}
Executable=${srv.mainExe.executableName}
ConnectServerHost=${srv.config.connectServerHost}
ConnectServerPort=${srv.config.connectServerPort}
CliTemplate=${srv.mainExe.cliTemplate}
MutexName=${srv.mainExe.mutexName}
ClientVersion=${srv.config.clientVersion}
WebsiteUrl=${links.portalUrl}
RegisterUrl=${links.registerUrl}
StoreUrl=${links.storeUrl}
RankingsUrl=${links.rankingsUrl}
DiscordInvite=${links.discordUrl}
CastleSiegeEnabled=${siege.enabled ? 1 : 0}
CastleSiegeDurationMin=${siege.siegeDurationMinutes}
CastleSiegeDefaultDay=${siege.defaultDayOfWeek}
CastleSiegeDefaultHour=${siege.defaultStartHour}
CastleSiegeDefaultMin=${siege.defaultStartMinute}
CastleSiegeCycleStartYear=${siege.CastleSiegeCycleStartYear}
CastleSiegeCycleStartMonth=${siege.CastleSiegeCycleStartMonth}
CastleSiegeCycleStartDay=${siege.CastleSiegeCycleStartDay}
CastleSiegeSpecificState=${siege.CastleSiegeSpecificState}
CastleSiegeStateStartYear=${siege.CastleSiegeStateStartYear}
CastleSiegeStateStartMonth=${siege.CastleSiegeStateStartMonth}
CastleSiegeStateStartDay=${siege.CastleSiegeStateStartDay}
CastleSiegeStateStartHour=${siege.CastleSiegeStateStartHour}
CastleSiegeStateStartMinute=${siege.CastleSiegeStateStartMinute}`;
    })
    .join('\n\n');

  return `; ============================================================================
; ${networkName} — Multi-Server Client Launcher Configuration
; Location: %root%\\${assetsDirWin}\\launcher.ini
; Supports both Node.js Express and XAMPP Apache/PHP (htdocs subfolder)
; ============================================================================

[WebServer]
; IP address or domain hosting the AutoUpdate, Chat & .zip Client WebServer
Host=${resolved.host}
Port=${resolved.port}
Protocol=${resolved.protocol}
BasePath=${bp}
Engine=${wsMode}
ManifestPath=${bp}/api/servers/${primary.id}/manifest
PatchListPath=${bp}/api/servers/${primary.id}/patchlist.txt
HandshakePath=${bp}/api/servers/${primary.id}/launch-handshake
UpdateBasePath=${bp}/api/servers/${primary.id}/updates
ClientZipPath=${bp}/api/servers/${primary.id}/client-package.zip
ChatPath=${bp}/api/servers/${primary.id}/chat

[Launcher]
; All client-side launcher assets, ini, cache, and version state live inside %root%\\${assetsDirWin}
NetworkName=${networkName}
DefaultServerId=${primary.id}
ServerName=${primary.config.serverName}
AssetsDir=${assetsDirWin}
VersionFile=${assetsDirWin}\\version.dat
CacheDir=${assetsDirWin}\\cache
HeroImage=${assetsDirWin}\\assets\\${primary.heroAssetName}
CrestImage=${assetsDirWin}\\assets\\crest.jpg
SiegeImage=${assetsDirWin}\\assets\\siege.jpg
MinLauncherVersion=${primary.config.minLauncherVersion}
WebsiteUrl=${primaryLinks.portalUrl}
RegisterUrl=${primaryLinks.registerUrl}
StoreUrl=${primaryLinks.storeUrl}
RankingsUrl=${primaryLinks.rankingsUrl}

[Discord]
Enabled=${primary.discord?.enabled ? 1 : 0}
InviteUrl=${primaryLinks.discordUrl}
GuildId=${primary.discord?.guildId || ''}
Channel=${primary.discord?.channelName || '#global-chat'}
RichPresence=${primary.discord?.richPresenceEnabled ? 1 : 0}

[AutoUpdate]
ClientVersion=${primary.config.clientVersion}
VerifyCRC32=1
SelfUpdateFile=Launcher.exe

[MainExe]
Executable=${primary.mainExe.executableName}
ConnectServerHost=${primary.config.connectServerHost}
ConnectServerPort=${primary.config.connectServerPort}
CliTemplate=${primary.mainExe.cliTemplate}
MutexName=${primary.mainExe.mutexName}

[ServerList]
Count=${servers.length}
${serverKeys}

${serverSections}
`;
}

export function generateVersionDat(server: ServerProfile): string {
  return `[ClientVersion]
ServerId=${server.id}
Version=${server.config.clientVersion}
LauncherVersion=${server.config.minLauncherVersion}
AssetsDir=${normalizeAssetsDir(server.config.launcherAssetsDir).replace(/\//g, '\\')}
UpdatedAt=${new Date().toISOString()}
`;
}

export function parseLauncherIni(iniText: string): ParsedLauncherIni {
  const map: Record<string, Record<string, string>> = {};
  let currentSection = 'General';

  for (const rawLine of iniText.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith(';') || line.startsWith('#')) continue;
    if (line.startsWith('[') && line.endsWith(']')) {
      currentSection = line.slice(1, -1).trim();
      if (!map[currentSection]) map[currentSection] = {};
      continue;
    }
    const eqIdx = line.indexOf('=');
    if (eqIdx > 0) {
      const key = line.slice(0, eqIdx).trim();
      const val = line.slice(eqIdx + 1).trim();
      if (!map[currentSection]) map[currentSection] = {};
      map[currentSection][key] = val;
    }
  }

  const ws = map.WebServer ?? {};
  const launcher = map.Launcher ?? {};
  const discord = map.Discord ?? {};
  const auto = map.AutoUpdate ?? {};
  const serverList = map.ServerList ?? {};

  const protocol = ws.Protocol?.toLowerCase() === 'http' ? 'http' : 'https';
  const port = parseInt(ws.Port ?? '', 10) || (protocol === 'https' ? 443 : 80);

  return {
    webServerHost: ws.Host ?? '',
    webServerPort: port,
    protocol,
    basePath: normalizeBasePath(ws.BasePath),
    webServerMode: ws.Engine?.toLowerCase() === 'xampp' ? 'xampp' : 'node',
    manifestPath: ws.ManifestPath || '/api/manifest',
    patchListPath: ws.PatchListPath || '/api/patchlist.txt',
    handshakePath: ws.HandshakePath || '/api/launch-handshake',
    updatePath: ws.UpdateBasePath || '/api/updates',
    clientZipPath: ws.ClientZipPath || '/api/servers/srv-seasonx/client-package.zip',
    chatPath: ws.ChatPath || '/api/servers/srv-seasonx/chat',
    assetsDir: normalizeAssetsDir(launcher.AssetsDir || 'Data/launcher'),
    versionFile: (launcher.VersionFile || 'Data/launcher/version.dat').replace(/\\/g, '/'),
    cacheDir: (launcher.CacheDir || 'Data/launcher/cache').replace(/\\/g, '/'),
    clientVersion: auto.ClientVersion || '1.04.22',
    minLauncherVersion: launcher.MinLauncherVersion || '2.4.0',
    serverCount: parseInt(serverList.Count ?? '1', 10) || 1,
    websiteUrl: launcher.WebsiteUrl || 'https://aethelgardmu.net',
    registerUrl: launcher.RegisterUrl || 'https://aethelgardmu.net/register',
    storeUrl: launcher.StoreUrl || 'https://aethelgardmu.net/store',
    rankingsUrl: launcher.RankingsUrl || 'https://aethelgardmu.net/rankings',
    discordInviteUrl: discord.InviteUrl || 'https://discord.gg/aethelgardmu',
    discordChannel: discord.Channel || '#global-chat',
    discordRichPresence: discord.RichPresence !== '0',
  };
}

export function buildManifestUrlFromIni(parsed: ParsedLauncherIni): string {
  const host = parsed.webServerHost.trim();
  if (!host) return parsed.manifestPath;
  const omitPort =
    (parsed.protocol === 'https' && parsed.webServerPort === 443) ||
    (parsed.protocol === 'http' && parsed.webServerPort === 80);
  const path = parsed.manifestPath.startsWith('/') ? parsed.manifestPath : `/${parsed.manifestPath}`;
  return `${parsed.protocol}://${host}${omitPort ? '' : `:${parsed.webServerPort}`}${path}`;
}
