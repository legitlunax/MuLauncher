import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import assert from 'node:assert/strict';
import { computeCrc32Text, diffClientManifest, formatBytes } from './crc32';
import {
  buildManifestUrlFromIni,
  generateLauncherIni,
  generateVersionDat,
  normalizeBasePath,
  parseLauncherIni,
  resolveExternalLink,
  resolveServerLinks,
  resolveWebServerOrigin,
  sanitizeExternalLinkInput,
} from './launcherIni';
import {
  appendChatMessage,
  buildDiscordWebhookPayload,
  filterChatByChannel,
  getRecentChatMessages,
  MAX_CHAT_MESSAGES,
  validateChatInput,
} from './chatEngine';
import {
  getCandidatePhpPrefixes,
  getStoredAdminKey,
  mapApiPathToPhpQuery,
  resolveApiUrl,
  setStoredAdminKey,
} from './apiBase';
import { buildLauncherKitFiles } from './clientZipExport';
import {
  generateXamppAdminPhp,
  generateXamppApiPhp,
  generateXamppHtaccess,
  generateXamppIndexPhp,
  generateXamppSetupMd,
} from './xamppGenerator';
import {
  buildMainExeCliArgs,
  buildRegistryEntries,
  buildWebzenRegScript,
  bumpPatchVersion,
  evaluateLaunchPreflight,
  formatPatchListTxt,
  getNextEventCountdown,
  validateMainExeConfig,
} from './mainExeEngine';
import {
  generateAppManifest,
  generateBuildBat,
  generateCsproj,
  generateLauncherCs,
} from './launcherGenerator';
import {
  applyGraphicsPreset,
  createDefaultRootConfigIni,
  parseRootConfigIni,
  serializeRootConfigIni,
} from './rootConfigIni';
import {
  applySettingsAntiLagPreset,
  detectClientConfigVersion,
  getSettingsPresetId,
  inferClientConfigFormatFromFiles,
  parseSettingsIni,
  serializeSettingsIni,
} from './settingsIni';
import {
  DEFAULT_MU_CLASS_ID,
  getMuClassById,
  MU_CHARACTER_CLASSES,
  resolveMuClassId,
} from './muClasses';
import {
  normalizeServerCardColor,
  resolveServerColorTheme,
  SERVER_COLOR_PRESETS,
} from './serverColors';
import { createInitialWebServerState, getActiveServer } from './seedState';
import type { ChatMessage, LocalFileMap, WebServerState } from './types';

function makeMockState(): WebServerState {
  const base = createInitialWebServerState();
  const primary = {
    ...base.servers[0],
    config: {
      ...base.servers[0].config,
      serverName: 'Aethelgard MU',
      seasonLabel: 'Season 19 Ep 2',
      launcherWebHost: 'patch.aethelgardmu.net',
      launcherWebPort: 8443,
      launcherWebProtocol: 'https' as const,
      connectServerHost: 'cs.aethelgardmu.net',
      connectServerPort: 44405,
    },
    mainExe: {
      ...base.servers[0].mainExe,
      mutexName: 'WZ_MU_CLIENT_GUARD',
      windowsCompatLayer: 'WIN7RTM' as const,
    },
    patches: [
      {
        id: 'p1',
        relativePath: 'main.exe',
        category: 'executable' as const,
        version: '1.04.22',
        sizeBytes: 4096,
        crc32: computeCrc32Text('main-exe-binary'),
        sha256: 'abc123',
        required: true,
        updatedAt: '2026-11-10T12:00:00.000Z',
        content: 'main-exe-binary',
      },
      {
        id: 'p2',
        relativePath: 'Main.dll',
        category: 'library' as const,
        version: '1.04.22',
        sizeBytes: 2048,
        crc32: computeCrc32Text('main-dll-hook'),
        sha256: 'def456',
        required: true,
        updatedAt: '2026-11-10T12:00:00.000Z',
        content: 'main-dll-hook',
      },
      {
        id: 'p3',
        relativePath: 'Data/Local/Item.bmd',
        category: 'data' as const,
        version: '1.04.22',
        sizeBytes: 1024,
        crc32: computeCrc32Text('item-bmd-data'),
        sha256: 'ghi789',
        required: false,
        updatedAt: '2026-11-10T12:00:00.000Z',
        content: 'item-bmd-data',
      },
    ],
  };

  return {
    ...base,
    servers: [primary, ...base.servers.slice(1)],
  };
}

test('IEEE 802.3 CRC32 matches standard test vector "123456789" -> CBF43926', () => {
  assert.equal(computeCrc32Text('123456789'), 'CBF43926');
  assert.equal(computeCrc32Text(''), '00000000');
});

test('diffClientManifest detects missing and mismatched files accurately', () => {
  const srv = getActiveServer(makeMockState());
  const local: LocalFileMap = {
    'main.exe': { crc32: srv.patches[0].crc32, sizeBytes: 4096 },
    'Main.dll': { crc32: 'DEADBEEF', sizeBytes: 2048 },
  };

  const diff = diffClientManifest(srv.patches, local);
  assert.equal(diff.isUpToDate, false);
  assert.equal(diff.pendingDownloads.length, 2);
  assert.equal(diff.totalDownloadBytes, 2048 + 1024);
  assert.equal(diff.items[0].status, 'valid');
  assert.equal(diff.items[1].status, 'mismatch');
  assert.equal(diff.items[2].status, 'missing');
});

test('buildMainExeCliArgs interpolates host, port, and launch token', () => {
  const srv = getActiveServer(makeMockState());
  const cmd = buildMainExeCliArgs(srv.mainExe, srv.config, {
    launchToken: 'TK-9988',
  });
  assert.equal(cmd, 'connect /ucs.aethelgardmu.net /p44405 /tTK-9988');
});

test('buildRegistryEntries maps resolution, windowMode, colorDepth, and audio to both Webzen Mu and Mu2 Registry', () => {
  const srv = getActiveServer(makeMockState());
  const entries = buildRegistryEntries(srv.mainExe, {
    resolution: '1920x1080',
    windowMode: true,
    colorDepth: 32,
    soundEnabled: false,
    musicEnabled: true,
    volumeLevel: 8,
    language: 'Eng',
    rememberAccount: 'DarkKnight01',
  });

  const muEntries = entries.filter((e) => e.keyPath === 'HKEY_CURRENT_USER\\Software\\Webzen\\Mu\\Config');
  const mu2Entries = entries.filter((e) => e.keyPath === 'HKEY_CURRENT_USER\\Software\\Webzen\\Mu2\\Config');
  assert.equal(muEntries.length, 10);
  assert.equal(mu2Entries.length, 10);

  const byName = Object.fromEntries(muEntries.map((e) => [e.valueName, e]));
  assert.equal(byName.Resolution.value, 6);
  assert.equal(byName.ResolutionWidth.value, 1920);
  assert.equal(byName.ResolutionHeight.value, 1080);
  assert.equal(byName.WindowMode.value, 1);
  assert.equal(byName.ColorDepth.value, 1);
  assert.equal(byName.SoundOnOFF.value, 0);
  assert.equal(byName.MusicOnOFF.value, 1);
  assert.equal(byName.VolumeLevel.value, 8);
  assert.equal(byName.LangSelection.value, 'Eng');
  assert.equal(byName.ID.value, 'DarkKnight01');

  const mu2ByName = Object.fromEntries(mu2Entries.map((e) => [e.valueName, e]));
  assert.equal(mu2ByName.SoundOnOFF.value, 0);
  assert.equal(mu2ByName.MusicOnOFF.value, 1);

  const regScript = buildWebzenRegScript(srv.mainExe, {
    resolution: '3840x2160',
    windowMode: false,
    colorDepth: 32,
    soundEnabled: true,
    musicEnabled: true,
    volumeLevel: 10,
    language: 'Chs',
    rememberAccount: '',
  });
  assert.match(regScript, /\[HKEY_CURRENT_USER\\Software\\Webzen\\Mu\\Config\]/);
  assert.match(regScript, /\[HKEY_CURRENT_USER\\Software\\Webzen\\Mu2\\Config\]/);
  assert.match(regScript, /"Resolution"=dword:00000008/);
  assert.match(regScript, /"WindowMode"=dword:00000000/);
  assert.match(regScript, /"MusicOnOFF"=dword:00000001/);
  assert.match(regScript, /"SoundOnOFF"=dword:00000001/);
  assert.match(regScript, /"VolumeLevel"=dword:0000000a/);
  assert.match(regScript, /"LangSelection"="Chs"/);
});

test('evaluateLaunchPreflight blocks launch on maintenance mode or corrupted Main.dll', () => {
  const srv = getActiveServer(makeMockState());
  const validLocal: LocalFileMap = {
    'main.exe': { crc32: srv.patches[0].crc32, sizeBytes: 4096 },
    'Main.dll': { crc32: srv.patches[1].crc32, sizeBytes: 2048 },
    'Data/Local/Item.bmd': { crc32: srv.patches[2].crc32, sizeBytes: 1024 },
  };

  const pass = evaluateLaunchPreflight(srv, validLocal, '2.4.0');
  assert.equal(pass.allowed, true);

  srv.config.maintenanceMode = true;
  const maint = evaluateLaunchPreflight(srv, validLocal, '2.4.0');
  assert.equal(maint.allowed, false);
  assert.match(maint.reason ?? '', /maintenance/i);

  srv.config.maintenanceMode = false;
  validLocal['Main.dll'].crc32 = '00000000';
  const badDll = evaluateLaunchPreflight(srv, validLocal, '2.4.0');
  assert.equal(badDll.allowed, false);
  assert.match(badDll.reason ?? '', /Main\.dll/);
});

test('validateMainExeConfig enforces .exe extension, host/port, and token placeholder', () => {
  const srv = getActiveServer(makeMockState());
  assert.deepEqual(validateMainExeConfig(srv.mainExe), []);

  const invalid = {
    ...srv.mainExe,
    executableName: 'main',
    cliTemplate: 'connect /u{HOST}',
  };
  const errs = validateMainExeConfig(invalid);
  assert.equal(errs.length, 3);
});

test('formatPatchListTxt, bumpPatchVersion, formatBytes, and countdown helpers behave deterministically', () => {
  const srv = getActiveServer(makeMockState());
  const txt = formatPatchListTxt(srv.patches, 'http://localhost:3000/api/updates/');
  assert.match(txt, /BaseURL=http:\/\/localhost:3000\/api\/updates/);
  assert.match(txt, /main\.exe\|4096\|/);

  assert.equal(bumpPatchVersion('1.04.22'), '1.04.23');
  assert.equal(formatBytes(1536), '1.5 KB');
  const cd = getNextEventCountdown(120, 0, 3600 * 1000);
  assert.equal(cd.formatted, '01:00:00');
});

test('multi-server launcher.ini generator preserves WebServer host, ServerList, and %root%/Data/launcher paths', () => {
  const state = makeMockState();
  const ini = generateLauncherIni(state, 'http://localhost:3000');
  assert.match(ini, /Host=patch\.aethelgardmu\.net/);
  assert.match(ini, /Port=8443/);
  assert.match(ini, /AssetsDir=Data\\launcher/);
  assert.match(ini, /\[ServerList\]/);
  assert.match(ini, /Count=3/);
  assert.match(ini, /\[Server\.srv-99b\]/);
  assert.match(ini, /ClientZipUrl=http:\/\/localhost:3000\/api\/servers\/srv-99b\/client-package\.zip/);

  const parsed = parseLauncherIni(ini);
  assert.equal(parsed.webServerHost, 'patch.aethelgardmu.net');
  assert.equal(parsed.webServerPort, 8443);
  assert.equal(parsed.protocol, 'https');
  assert.equal(parsed.assetsDir, 'Data/launcher');
  assert.equal(parsed.serverCount, 3);
  assert.equal(
    buildManifestUrlFromIni(parsed),
    'https://patch.aethelgardmu.net:8443/api/servers/srv-seasonx/manifest'
  );

  const vdat = generateVersionDat(state.servers[1]);
  assert.match(vdat, /ServerId=srv-99b/);
  assert.match(vdat, /Version=0\.99\.62/);
});

test('Launcher.exe C# generator supports multi-server .zip client install + Win7-Win11 compatibility', () => {
  const state = makeMockState();
  const cs = generateLauncherCs(state, 'https://mu.example.com');
  assert.match(cs, /WZ_MU_CLIENT_GUARD/);
  assert.match(cs, /Data\\\\launcher/);
  assert.match(cs, /ZipFile\.OpenRead/);
  assert.match(cs, /InstallZipClientAsync/);
  assert.match(cs, /RunAutoUpdateAsync/);
  assert.match(cs, /srv-99b/);
  assert.match(cs, /SecurityProtocolType\)3072/);
  assert.match(cs, /RegistryView\.Registry32/);
  assert.match(cs, /WIN7RTM/);
  assert.match(cs, /MinimumSize = new Size\(1000, 640\)/);
  assert.match(cs, /BrowserMainWindow/);
  assert.match(cs, /WindowSize=/);
  assert.match(cs, /AccessibleName/);

  const csproj = generateCsproj(state);
  assert.match(csproj, /net472/);
  assert.match(csproj, /System\.IO\.Compression\.FileSystem/);

  const bat = generateBuildBat(state);
  assert.match(bat, /System\.IO\.Compression\.FileSystem\.dll/);

  const manifestXml = generateAppManifest(state);
  assert.match(manifestXml, /level="requireAdministrator"/);
});

test('%root%/config.ini serializer, parser, and preset applicator preserve all sections', () => {
  const base = createDefaultRootConfigIni();
  const low = applyGraphicsPreset(base, 0);
  assert.equal(low.graphics.GraphicsPreset, 0);
  assert.equal(low.graphics.ShadowQuality, 0);

  const iniText = serializeRootConfigIni(low);
  assert.match(iniText, /\[SettingsFont\]/);
  assert.match(iniText, /\[Graphics\]/);
  assert.match(iniText, /\[CEffect\]/);
  assert.match(iniText, /\[Language\]/);

  const reparsed = parseRootConfigIni(iniText);
  assert.equal(reparsed.graphics.GraphicsPreset, 0);
  assert.equal(reparsed.presetUltra.MSAALevel, 8);
});

test('chatEngine enforces 30-message cap, validates inputs, filters channels, and formats Discord webhook payload', () => {
  assert.equal(MAX_CHAT_MESSAGES, 30);

  let feed: ChatMessage[] = [];
  for (let i = 1; i <= 35; i++) {
    feed = appendChatMessage(feed, {
      id: `m-${i}`,
      serverId: 'srv-seasonx',
      author: `Hero${i}`,
      role: i === 35 ? 'gm' : 'player',
      channel: i % 2 === 0 ? 'Trade' : 'Global',
      text: `Message number ${i}`,
      timestamp: new Date(Date.UTC(2026, 10, 14, 10, i, 0)).toISOString(),
      source: 'launcher',
    });
  }

  const recent = getRecentChatMessages(feed);
  assert.equal(recent.length, 30);
  assert.equal(recent[0].id, 'm-6');
  assert.equal(recent[29].id, 'm-35');

  const tradeOnly = filterChatByChannel(recent, 'Trade');
  assert.equal(tradeOnly.length, 15);
  assert.ok(tradeOnly.every((m) => m.channel === 'Trade'));

  assert.match(validateChatInput('A', 'hi') ?? '', /at least 2/i);
  assert.match(validateChatInput('Hero', '   ') ?? '', /enter a message/i);
  assert.equal(validateChatInput('DarkKnight', 'WTS +13 Wing of Storm'), null);

  const payload = buildDiscordWebhookPayload('Aethelgard Season X', '#global-chat', recent[29]);
  assert.equal(payload.username, 'Aethelgard Season X Launcher');
  assert.match(payload.content, /\[Global\] Hero35/);
  assert.equal(payload.embeds[0].color, 13150830);
});

test('XAMPP BasePath normalization, launcher.ini [Discord] + subfolder URLs, and Apache/PHP kit generation', () => {
  assert.equal(normalizeBasePath('mu-launcher/'), '/mu-launcher');
  assert.equal(normalizeBasePath('/'), '');

  const state = makeMockState();
  state.servers[0] = {
    ...state.servers[0],
    config: {
      ...state.servers[0].config,
      launcherWebHost: '127.0.0.1',
      launcherWebPort: 80,
      launcherWebProtocol: 'http',
      launcherWebBasePath: '/mu-launcher',
      webServerMode: 'xampp',
    },
    discord: {
      ...state.servers[0].discord,
      enabled: true,
      inviteUrl: 'https://discord.gg/aethelgard-test',
      guildId: '998877665544',
      channelName: '#seasonx-chat',
    },
  };

  const resolved = resolveWebServerOrigin(state.servers[0].config, 'http://localhost:3000');
  assert.equal(resolved.basePath, '/mu-launcher');
  assert.equal(resolved.baseUrl, 'http://127.0.0.1/mu-launcher');

  const ini = generateLauncherIni(state, 'http://localhost:3000');
  assert.match(ini, /BasePath=\/mu-launcher/);
  assert.match(ini, /Engine=xampp/);
  assert.match(ini, /\[Discord\]/);
  assert.match(ini, /DiscordInvite=https:\/\/discord\.gg\/aethelgard-test/);
  assert.match(ini, /ChatUrl=http:\/\/127\.0\.0\.1\/mu-launcher\/api\/servers\/srv-seasonx\/chat/);

  const parsed = parseLauncherIni(ini);
  assert.equal(
    buildManifestUrlFromIni(parsed),
    'http://127.0.0.1/mu-launcher/api/servers/srv-seasonx/manifest'
  );

  const htaccess = generateXamppHtaccess('/mu-launcher');
  assert.match(htaccess, /DirectoryIndex index\.php index\.html/);
  assert.doesNotMatch(htaccess, /Options -Indexes/);
  assert.match(htaccess, /<IfModule mod_rewrite\.c>/);
  assert.match(htaccess, /api\.php\?route=export_launcher_kit/);
  assert.match(htaccess, /api\.php\?route=export_xampp_package/);
  assert.match(htaccess, /api\.php\?route=chat&serverId=\$1/);
  assert.match(htaccess, /api\.php\?route=client_zip&serverId=\$1/);

  const apiPhp = generateXamppApiPhp(state);
  assert.match(apiPhp, /MAX_CHAT_MESSAGES', 30/);
  assert.match(apiPhp, /DEFAULT_STATE_B64/);
  assert.match(apiPhp, /LAUNCHER_KIT_B64/);
  assert.match(apiPhp, /build_zip_bytes/);
  assert.match(apiPhp, /case 'export_launcher_kit':/);
  assert.match(apiPhp, /case 'export_xampp_package':/);
  assert.match(apiPhp, /ZipArchive/);
  assert.match(apiPhp, /crc32b/);
  assert.match(apiPhp, /post_discord_webhook/);
  assert.equal(apiPhp.includes('str_ends_with'), false);

  const kitFiles = buildLauncherKitFiles(state, 'http://127.0.0.1/mu-launcher');
  assert.equal(Object.keys(kitFiles).length, 8);
  assert.ok('Launcher.cs' in kitFiles);
  assert.ok('build-launcher.bat' in kitFiles);
  assert.ok('Data/launcher/launcher.ini' in kitFiles);
  assert.match(kitFiles['build-launcher.bat'], /Framework64/);

  const indexPhp = generateXamppIndexPhp(state);
  assert.match(indexPhp, /dist\/index\.html/);
  assert.match(indexPhp, /admin\.php/);

  const adminPhp = generateXamppAdminPhp(state);
  assert.match(adminPhp, /XAMPP Control Panel/);
  assert.match(adminPhp, /Rescan updates\/ CRC32/);

  const setupMd = generateXamppSetupMd(state, '/mu-launcher');
  assert.match(setupMd, /C:\\xampp\\htdocs\\mu-launcher\\/);

  // Relative API URL resolution + mod_rewrite bypass PHP mapping
  assert.equal(resolveApiUrl('/api/state'), 'api/state');
  assert.equal(mapApiPathToPhpQuery('/api/state'), 'api.php?route=state');
  assert.equal(
    mapApiPathToPhpQuery('/api/servers/srv-99b/chat'),
    'api.php?route=chat&serverId=srv-99b'
  );
  assert.equal(
    mapApiPathToPhpQuery('/api/servers/srv-seasonx/updates/Data/Local/Item.bmd'),
    'api.php?route=update_file&serverId=srv-seasonx&file=Data%2FLocal%2FItem.bmd'
  );
  assert.deepEqual(getCandidatePhpPrefixes('/mu-launcher'), ['', '/mu-launcher/']);
  assert.deepEqual(getCandidatePhpPrefixes('/mu-launcher/dist/'), ['', '../']);
});

test('Launcher.exe C# source replaces Update Log tab with 30-message Chat + Discord + XAMPP BasePath', () => {
  const state = makeMockState();
  const cs = generateLauncherCs(state, 'https://mu.example.com');
  assert.match(cs, /ChatUrl/);
  assert.match(cs, /DiscordInvite/);
  assert.match(cs, /BasePath/);
  assert.match(cs, /CHAT \(Alt\+2\)/);
  assert.match(cs, /Join Discord Community/);
  assert.match(cs, /LoadChatMessagesAsync/);
  assert.match(cs, /SendChatMessageAsync/);
  assert.match(cs, /Game Chat Last 30 Messages/);
});

test('Hextech GDI+ WinForms Launcher.cs is strictly C# 5 compatible and supports subfolder PHP fallbacks', () => {
  const state = makeMockState();
  // Test subfolder inference when launcherWebHost/launcherWebBasePath are unset
  state.servers[0] = {
    ...state.servers[0],
    config: {
      ...state.servers[0].config,
      launcherWebHost: '',
      launcherWebBasePath: '',
    },
  };
  const inferred = resolveWebServerOrigin(
    state.servers[0].config,
    'http://localhost/mu-folder/index.php'
  );
  assert.equal(inferred.basePath, '/mu-folder');
  assert.equal(inferred.baseUrl, 'http://localhost/mu-folder');

  const cs = generateLauncherCs(state, 'http://localhost/mu-folder');
  assert.match(cs, /public sealed class HextechButton/);
  assert.match(cs, /public sealed class HextechPlayBevelButton/);
  assert.match(cs, /public sealed class HextechIconButton/);
  assert.match(cs, /public sealed class HextechPromoCard/);
  assert.match(cs, /public sealed class HextechProgressBar/);
  assert.doesNotMatch(cs, /IN-GAME EVENT SCHEDULE/);
  assert.doesNotMatch(cs, /SUB-SERVER REALMS/);
  assert.doesNotMatch(cs, /_eventsModule/);
  assert.match(cs, /CASTLE SIEGE/);
  assert.match(cs, /ComputeCastleSiegeSummary/);
  assert.match(cs, /CastleSiegeCycleStartYear/);
  assert.match(cs, /CreateCircularBitmap/);
  assert.match(cs, /RefreshLiveServerStateAsync/);
  assert.match(cs, /BuildMaintenanceBanner/);
  assert.match(cs, /AttachDarkComboRenderer/);
  assert.match(cs, /DrawMode\.OwnerDrawFixed/);
  assert.match(cs, /GetPhpRouteUrl/);
  assert.match(cs, /GetStringWithPhpFallbackAsync/);
  assert.match(cs, /GetBytesWithPhpFallbackAsync/);
  assert.match(cs, /ResolveLauncherRoot/);
  assert.match(cs, /MakeRoundedRectPath/);
  assert.match(cs, /MakeChamferedPath/);
  assert.match(cs, /MakeHexagonPath/);
  assert.match(cs, /DrawHexGem/);
  assert.match(cs, /DrawTwoToneChamferBorder/);
  assert.match(cs, /DrawDiamondGem/);
  assert.match(cs, /DrawTwoToneGlowBorder/);
  assert.match(cs, /DrawTwoToneGlowLine/);
  assert.match(cs, /DrawTwoToneHexRing/);
  assert.match(cs, /DrawMaterialBorder/);
  assert.match(cs, /DrawMaterialLine/);
  assert.match(cs, /DrawMaterialHexRing/);
  assert.match(cs, /DrawMaterialCircleRing/);
  assert.match(cs, /MaterialOutlineVariant/);
  assert.match(cs, /MaterialBlue/);
  assert.match(cs, /MaterialOnPrimaryContainer/);
  assert.match(cs, /FromArgb\(14, 47, 102\)/);
  assert.match(cs, /FillMode\.Alternate/);
  assert.match(cs, /AddClosedCurve/);
  assert.match(cs, /CyanGlow/);
  assert.match(cs, /GoldGlow/);
  assert.match(cs, /GAME SERVERS & ACTIVE REALMS/);
  assert.match(cs, /FEATURED & NEWS/);
  assert.match(cs, /RebuildMergedServerCards/);
  assert.match(cs, /_railNewsPanel/);
  assert.match(cs, /_homeTelemetryBar/);
  assert.match(cs, /ACTIVE PLAYERS/);
  assert.match(cs, /CreateHexBitmap/);
  assert.match(cs, /ApplySmoothWindowRegion/);
  assert.match(cs, /GAME & ENGINE CONFIGURATION/);
  assert.match(cs, /HARDWARE RENDER PROFILE/);
  assert.match(cs, /SyncGamingConfigButtons/);
  assert.match(cs, /"FpsTarget"/);
  assert.match(cs, /"GlowEnabled"/);
  assert.match(cs, /"ChromeEnabled"/);
  assert.match(cs, /"Borderless"/);
  assert.match(cs, /ApplyResponsiveLayout/);
  assert.match(cs, /WM_NCHITTEST/);
  assert.match(cs, /logo_zendamu\.png/);
  assert.match(cs, /"ZENDA"/);
  assert.match(cs, /"MU"/);
  assert.match(cs, /hero_seasonx\.jpg/);
  assert.match(cs, /crest\.jpg/);
  assert.match(cs, /siege\.jpg/);

  // Verify C# curly brace & parenthesis balance
  let braces = 0;
  let parens = 0;
  let inStr = false;
  let inVerbatim = false;
  let inChar = false;
  let esc = false;
  let inLineComment = false;
  let inBlockComment = false;
  for (let i = 0; i < cs.length; i++) {
    const c = cs[i];
    const n = cs[i + 1];
    if (inLineComment) {
      if (c === '\n') inLineComment = false;
      continue;
    }
    if (inBlockComment) {
      if (c === '*' && n === '/') {
        inBlockComment = false;
        i++;
      }
      continue;
    }
    if (inVerbatim) {
      if (c === '"' && n === '"') {
        i++;
        continue;
      }
      if (c === '"') inVerbatim = false;
      continue;
    }
    if (inStr) {
      if (esc) {
        esc = false;
        continue;
      }
      if (c === '\\') {
        esc = true;
        continue;
      }
      if (c === '"') inStr = false;
      continue;
    }
    if (inChar) {
      if (esc) {
        esc = false;
        continue;
      }
      if (c === '\\') {
        esc = true;
        continue;
      }
      if (c === "'") inChar = false;
      continue;
    }
    if (c === '/' && n === '/') {
      inLineComment = true;
      i++;
      continue;
    }
    if (c === '/' && n === '*') {
      inBlockComment = true;
      i++;
      continue;
    }
    if (c === '@' && n === '"') {
      inVerbatim = true;
      i++;
      continue;
    }
    if (c === '"') {
      inStr = true;
      continue;
    }
    if (c === "'") {
      inChar = true;
      continue;
    }
    if (c === '{') braces++;
    if (c === '}') braces--;
    if (c === '(') parens++;
    if (c === ')') parens--;
  }
  assert.equal(braces, 0, 'Launcher.cs curly braces must be balanced');
  assert.equal(parens, 0, 'Launcher.cs parentheses must be balanced');
  assert.equal(inStr, false);
  assert.equal(inVerbatim, false);
  assert.equal(inChar, false);

  // Must NOT contain C# 6+ only features so built-in Windows .NET v4.0.30319 csc.exe succeeds
  assert.equal(cs.includes('$"'), false, 'C# 6 string interpolation must not be used');
  assert.equal(cs.includes('?.'), false, 'C# 6 null-conditional operator must not be used');
  assert.equal(cs.includes('nameof('), false, 'C# 6 nameof() must not be used');
  assert.equal(/\bout\s+var\b/.test(cs), false, 'C# 7 out var declarations must not be used');
  assert.equal(/\n[ \t]*[A-Za-z0-9_]+\s*=\s*"[^"\r\n]*\r?\n/.test(cs), false, 'No unescaped multiline C# string literals');

  // Guard against CS0192: no readonly fields passed via out or ref
  const readonlyFields = [...cs.matchAll(/private\s+(?:static\s+)?readonly\s+[^\r\n;=]+\s+(_?[A-Za-z0-9_]+)\s*(?:=|;)/g)].map(
    (m) => m[1]
  );
  for (const field of readonlyFields) {
    assert.equal(
      new RegExp(`\\b(out|ref)\\s+${field}\\b`).test(cs),
      false,
      `CS0192 guard: readonly field ${field} must not be passed as out/ref`
    );
  }

  assert.match(cs, /OpenPlayerProfileDialog/);
  assert.match(cs, /MuClassIds/);
  assert.match(cs, /crusader/);
  assert.match(cs, /alchemist/);
  assert.match(cs, /characterClassId/);

  const bat = generateBuildBat(state);
  assert.match(bat, /xcopy \/E \/I \/Y \/Q Data dist\\Data/);
});

test('MU Online Season 1-22 character class catalog contains all 16 classes and resolves legacy labels', () => {
  assert.equal(MU_CHARACTER_CLASSES.length, 16);
  assert.equal(DEFAULT_MU_CLASS_ID, 'dark-knight');
  assert.equal(getMuClassById('alchemist').season, 'Season 20');
  assert.equal(getMuClassById('crusader').name, 'Crusader');
  assert.match(getMuClassById('crusader').season, /21/);

  assert.equal(resolveMuClassId('crusader'), 'crusader');
  assert.equal(resolveMuClassId(undefined, 'Muse Elf', 'AureliaELF'), 'fairy-elf');
  assert.equal(resolveMuClassId(undefined, 'Blade Master', 'KaelenBK'), 'dark-knight');
  assert.equal(resolveMuClassId(undefined, 'Game Master', 'GM_Kundun'), 'white-wizard');
  assert.equal(resolveMuClassId(undefined, 'Discord', 'MorgathSM'), 'dark-wizard');
  assert.equal(resolveMuClassId(undefined, '', 'UnknownHero'), 'dark-knight');
});

test('Settings.ini parser, serializer, presets, and client config version detection handle attached Settings_ddd6fd69.ini and config.ini v4', () => {
  const attachedPath = path.resolve(process.cwd(), 'public/assets/aistudio/Settings_ddd6fd69.ini');
  const attachedRaw = fs.readFileSync(attachedPath, 'utf8');

  const detectedS6 = detectClientConfigVersion(attachedRaw, 'Settings.ini');
  assert.equal(detectedS6.format, 'settings_ini_s6');
  assert.equal(detectedS6.fileName, 'Settings.ini');
  assert.equal(detectedS6.customInterface, 6);
  assert.equal(detectedS6.customInterfaceLabel, 'Mu Legend');
  assert.match(detectedS6.versionLabel, /Mu Legend/);

  const parsed = parseSettingsIni(attachedRaw);
  assert.equal(parsed.other.CustomInterface, 6);
  assert.equal(parsed.other.WideScreenMode, 1);
  assert.equal(parsed.graphics.Anisotropy, 1);
  assert.equal(parsed.graphics.MaxAnisotropy, 32);
  assert.equal(parsed.graphics.TronEffects, 1);
  assert.equal(parsed.antiLag.ReduceMemory, 1);
  assert.equal(parsed.font.FontEnable, 1);
  assert.equal(parsed.font.FontName1, 'Tahoma');
  assert.equal(parsed.options.MoveFavorite, '7,8,');
  assert.equal(parsed.configuracion.SkyBox, 0);
  assert.equal(parsed.configuracion.DayNight, 0);
  assert.equal(parsed.autoLogin.User, 'newbie');
  assert.equal(parsed.autoLogin.SaveData, 1);
  assert.equal(parsed.discord.DiscordShowPresence, 1);

  const lowPreset = applySettingsAntiLagPreset(parsed, 0);
  assert.equal(getSettingsPresetId(lowPreset), 0);
  assert.equal(lowPreset.antiLag.DisableGlowEffect, 1);
  assert.equal(lowPreset.antiLag.ReduceMemory, 1);

  const roundTripText = serializeSettingsIni(lowPreset);
  assert.match(roundTripText, /\[AntiLag\]/);
  assert.match(roundTripText, /\[Configuracion\]/);
  assert.match(roundTripText, /CustomInterface = 6 ; 0: Season 6 Default/);
  assert.equal(parseSettingsIni(roundTripText).antiLag.DisableGlowEffect, 1);

  const rootIni = serializeRootConfigIni(createDefaultRootConfigIni());
  const detectedV4 = detectClientConfigVersion(rootIni, 'config.ini');
  assert.equal(detectedV4.format, 'config_ini_v4');
  assert.equal(detectedV4.fileName, 'config.ini');
  assert.equal(detectedV4.configVersion, 4);

  const state = makeMockState();
  const cs = generateLauncherCs(state, 'https://mu.example.com');
  assert.match(cs, /DetectClientConfigFormat/);
  assert.match(cs, /ResolveClientIniTarget/);
  assert.match(cs, /FindExistingIniFile/);
  assert.match(cs, /DetectIniSchemaFromText/);
  assert.match(cs, /ApplySettingsIni/);
  assert.match(cs, /_configFormatBtn/);
  assert.match(cs, /_dockRegisterButton/);
  assert.match(cs, /_dockStoreButton/);
  assert.match(cs, /_dockRankingsButton/);
  assert.equal(/_dockServerCombo/.test(cs), false);
  assert.equal(/"""/.test(cs), false, 'Generated C# must not contain broken unescaped triple quotes');
  assert.match(cs, /UpsertIniKey\(lines, "\[AutoLogin\]", "User", "\\"" \+ accountUser \+ "\\"", " = "\);/);

  const bat = generateBuildBat(state);
  assert.match(bat, /:try_dotnet/);
  assert.match(bat, /\/codepage:65001/);
  assert.equal(/echo \[SUCCESS\].*[()]/.test(bat), false, 'build.bat echo lines must not contain raw parentheses');

  assert.match(cs, /DrawDiscordGlyph/);
  assert.match(cs, /DrawExternalArrow/);
  assert.match(cs, /DrawClampedLines/);
  assert.match(cs, /ApplyDarkScrollbars/);
  assert.match(cs, /DarkMode_Explorer/);
  assert.match(cs, /RunDetectIniFileDialog/);
  assert.match(cs, /_detectIniBtn/);
  assert.match(cs, /_settingsRawFrame/);
  assert.doesNotMatch(cs, /_iniEditorFrame/);
  assert.doesNotMatch(cs, /_iniTopButton/);
  assert.doesNotMatch(cs, /_iniModule/);
  assert.match(cs, /_settingsAccountWrap/);
  assert.match(cs, /ANTI-LAG LOW/);
  assert.match(cs, /_railNewsHoverIndex/);
  assert.match(cs, /_toolTip/);
  assert.match(cs, /_railScrollBody/);
  assert.match(cs, /_profileEditBadge/);
  assert.match(cs, /_portalFooterBtn/);
  assert.match(cs, /_discordFooterBtn/);
  assert.match(cs, /AvatarArt/);
  assert.match(cs, /\\u00b7/);
  assert.match(cs, /ControlStyles\.StandardDoubleClick, false/);
  const mouseUpBlocks = cs.match(/protected override void OnMouseUp\([\s\S]*?\n        \}/g) ?? [];
  assert.ok(mouseUpBlocks.length >= 3, 'Expected custom button OnMouseUp overrides');
  for (const block of mouseUpBlocks) {
    assert.doesNotMatch(block, /OnClick\(/, 'OnMouseUp must not invoke OnClick manually while ControlStyles.StandardClick is active');
  }
  assert.equal(/[^\x00-\x7F]/.test(cs), false, 'Generated Launcher.cs must not contain raw non-ASCII bytes that break ANSI csc.exe');

  const apiPhp = generateXamppApiPhp(state);
  assert.match(apiPhp, /serialize_settings_ini/);
  assert.match(apiPhp, /case 'settings_ini':/);
  assert.match(apiPhp, /case 'launcher_config':/);
  assert.match(apiPhp, /case 'launcher_assets':/);
  assert.match(apiPhp, /case 'launcher_asset':/);
  assert.match(apiPhp, /LAUNCHER_ASSETS_DIR/);

  const htaccess = generateXamppHtaccess('/mu-launcher');
  assert.match(htaccess, /api\/launcher-config/);
  assert.match(htaccess, /api\/launcher-assets/);
});

test('Single-EXE self-install, WebServer config/asset sync, smart client detection, and WebServer online/offline status', () => {
  const state = makeMockState();
  const cs = generateLauncherCs(state, 'https://mu.example.com');

  // Single-EXE self-installation & first-run bootstrap
  assert.match(cs, /EnsureFirstRunSetup/);
  assert.match(cs, /ResolveWritableRoot/);
  assert.match(cs, /BuildDefaultIniText/);
  assert.match(cs, /BootstrapFromWebServerAsync/);
  assert.match(cs, /SyncLauncherAssetsFromWebServerAsync/);
  assert.match(cs, /\/api\/launcher-config/);
  assert.match(cs, /\/api\/launcher-assets/);

  // Smart client detection + wrapper folder stripping + manual folder browse
  assert.match(cs, /FindExecutableDirectory/);
  assert.match(cs, /ResolveEffectiveClientDir/);
  assert.match(cs, /IsClientInstalled/);
  assert.match(cs, /install_paths\.ini/);
  assert.match(cs, /_browseClientDirBtn/);
  assert.match(cs, /RunBrowseClientFolderDialog/);
  assert.match(cs, /FolderBrowserDialog/);
  assert.match(cs, /commonPrefix/);

  // Real WebServer Online/Offline health telemetry
  assert.match(cs, /_webServerChecked/);
  assert.match(cs, /_webServerOnline/);
  assert.match(cs, /_webServerLatencyMs/);
  assert.match(cs, /WEB ONLINE/);
  assert.match(cs, /WEB OFFLINE/);
  assert.match(cs, /WEBSERVER OFFLINE/);

  const bat = generateBuildBat(state);
  assert.match(bat, /Single-EXE self-install enabled/);
});

test('Special drop folder sync (updateFolder.ts), Launcher.cs Update-Before-Play + Self-Updater, and PHP routes', async () => {
  const {
    compareVersions,
    inferPatchCategory,
    mergeDiskFilesIntoPatches,
    normalizeRelativePatchPath,
    shouldIgnoreUpdateFile,
  } = await import('./updateFolder');

  assert.equal(normalizeRelativePatchPath('\\\\Data\\\\World1\\\\EncTerrain1.att'), 'Data/World1/EncTerrain1.att');
  assert.equal(shouldIgnoreUpdateFile('DROP-FILES-HERE.txt'), true);
  assert.equal(shouldIgnoreUpdateFile('.DS_Store'), true);
  assert.equal(shouldIgnoreUpdateFile('Data/Local/ServerList.bmd'), false);
  assert.equal(inferPatchCategory('Main.exe'), 'executable');
  assert.equal(inferPatchCategory('Main.dll'), 'library');
  assert.equal(inferPatchCategory('Launcher.exe'), 'launcher');
  assert.equal(inferPatchCategory('Data/World1/EncTerrain1.att'), 'data');
  assert.equal(compareVersions('2.4.1', '2.4.0'), 1);
  assert.equal(compareVersions('2.4.0', '2.4.0'), 0);

  const state = makeMockState();
  const basePatches = state.servers[0].patches;
  const merged = mergeDiskFilesIntoPatches(
    basePatches,
    [
      {
        relativePath: 'Data/Local/ServerList.bmd',
        sizeBytes: 512,
        crc32: 'AABBCCDD',
        sha256: 'deadbeef01',
        updatedAt: '2026-11-16T08:00:00.000Z',
      },
      {
        relativePath: 'Data/World1/EncTerrain1.att',
        sizeBytes: 2048,
        crc32: '11223344',
        sha256: 'deadbeef02',
        updatedAt: '2026-11-16T08:00:00.000Z',
      },
    ],
    '1.04.23'
  );
  assert.equal(merged.added, 2);
  assert.equal(merged.changed, true);
  assert.equal(merged.patches.some((p) => p.relativePath === 'Data/Local/ServerList.bmd' && p.source === 'disk'), true);
  assert.equal(merged.patches.some((p) => p.relativePath === 'Data/World1/EncTerrain1.att' && p.category === 'data'), true);

  // Removing one disk file removes its disk entry cleanly while preserving seeded entries
  const mergedAfterDelete = mergeDiskFilesIntoPatches(
    merged.patches,
    [
      {
        relativePath: 'Data/World1/EncTerrain1.att',
        sizeBytes: 2048,
        crc32: '11223344',
        sha256: 'deadbeef02',
        updatedAt: '2026-11-16T08:00:00.000Z',
      },
    ],
    '1.04.23'
  );
  assert.equal(mergedAfterDelete.removed, 1);
  assert.equal(mergedAfterDelete.patches.some((p) => p.relativePath === 'Data/Local/ServerList.bmd'), false);
  assert.equal(mergedAfterDelete.patches.some((p) => p.relativePath === 'main.exe'), true);

  // Launcher C# Update-Before-Play + Update-On-Play + Self-Updater
  const cs = generateLauncherCs(state, 'https://mu.example.com');
  assert.match(cs, /CheckServerPendingUpdatesAsync/);
  assert.match(cs, /CheckLauncherSelfUpdateAsync/);
  assert.match(cs, /SelfUpdateLauncherAsync/);
  assert.match(cs, /CheckAndPlayAsync/);
  assert.match(cs, /"UPDATE \(" \+ activePending \+ "\)"/);
  assert.match(cs, /"UPDATE LAUNCHER"/);
  assert.match(cs, /mu_launcher_selfupdate_/);
  assert.match(cs, /ComputeBytesHex/);
  assert.equal(/[^\x00-\x7F]/.test(cs), false, 'Generated Launcher.cs must remain pure ASCII');

  // Verify C# 5 guards still hold after edits
  assert.equal(cs.includes('$"'), false);
  assert.equal(cs.includes('?.'), false);
  assert.equal(cs.includes('nameof('), false);
  assert.equal(/\bout\s+var\b/.test(cs), false);

  // Verify XAMPP PHP + apiBase mappings
  const apiPhp = generateXamppApiPhp(state);
  assert.match(apiPhp, /sync_server_updates_dir/);
  assert.match(apiPhp, /case 'launcher_update':/);
  assert.match(apiPhp, /case 'launcher_update_download':/);
  assert.match(apiPhp, /case 'admin_launcher_update':/);
  assert.equal(apiPhp.includes('str_ends_with'), false);

  assert.equal(mapApiPathToPhpQuery('/api/launcher-update'), 'api.php?route=launcher_update');
  assert.equal(
    mapApiPathToPhpQuery('/api/launcher-update/download'),
    'api.php?route=launcher_update_download'
  );
  assert.equal(
    mapApiPathToPhpQuery('/api/admin/scan-all-updates'),
    'api.php?route=admin_scan_all'
  );
  assert.equal(
    mapApiPathToPhpQuery('/api/admin/launcher-update'),
    'api.php?route=admin_launcher_update'
  );
});

test('WebServer-configurable button links resolve Portal, Discord, Register, Store, Rankings across INI, C# Launcher, and XAMPP PHP', () => {
  assert.equal(sanitizeExternalLinkInput('javascript:alert(1)'), '');
  assert.equal(sanitizeExternalLinkInput('data:text/html,xss'), '');
  assert.equal(sanitizeExternalLinkInput('  https://mu.example.com/shop  '), 'https://mu.example.com/shop');

  assert.equal(
    resolveExternalLink('/account/create', 'https://mu.example.com/', '/register'),
    'https://mu.example.com/account/create'
  );
  assert.equal(
    resolveExternalLink('https://shop.other.net/wcoins', 'https://mu.example.com', '/store'),
    'https://shop.other.net/wcoins'
  );
  assert.equal(
    resolveExternalLink('', 'https://mu.example.com', '/rankings'),
    'https://mu.example.com/rankings'
  );

  const state = makeMockState();
  state.servers[0] = {
    ...state.servers[0],
    config: {
      ...state.servers[0].config,
      websiteUrl: 'https://portal.custommu.net',
      discordUrl: 'https://discord.gg/custommu',
      registerUrl: 'https://auth.custommu.net/signup',
      storeUrl: '/webshop',
      rankingsUrl: 'https://ladder.custommu.net/top100',
    },
    discord: {
      ...state.servers[0].discord,
      inviteUrl: 'https://discord.gg/custommu',
    },
  };

  const resolved = resolveServerLinks(state.servers[0].config, state.servers[0].discord);
  assert.equal(resolved.portalUrl, 'https://portal.custommu.net');
  assert.equal(resolved.discordUrl, 'https://discord.gg/custommu');
  assert.equal(resolved.registerUrl, 'https://auth.custommu.net/signup');
  assert.equal(resolved.storeUrl, 'https://portal.custommu.net/webshop');
  assert.equal(resolved.rankingsUrl, 'https://ladder.custommu.net/top100');

  const ini = generateLauncherIni(state, 'http://localhost:3000');
  assert.match(ini, /WebsiteUrl=https:\/\/portal\.custommu\.net/);
  assert.match(ini, /RegisterUrl=https:\/\/auth\.custommu\.net\/signup/);
  assert.match(ini, /StoreUrl=https:\/\/portal\.custommu\.net\/webshop/);
  assert.match(ini, /RankingsUrl=https:\/\/ladder\.custommu\.net\/top100/);
  assert.match(ini, /DiscordInvite=https:\/\/discord\.gg\/custommu/);

  const parsedIni = parseLauncherIni(ini);
  assert.equal(parsedIni.websiteUrl, 'https://portal.custommu.net');
  assert.equal(parsedIni.registerUrl, 'https://auth.custommu.net/signup');
  assert.equal(parsedIni.storeUrl, 'https://portal.custommu.net/webshop');
  assert.equal(parsedIni.rankingsUrl, 'https://ladder.custommu.net/top100');

  const cs = generateLauncherCs(state, 'https://mu.example.com');
  assert.match(cs, /ResolveConfiguredUrl/);
  assert.match(cs, /RegisterUrl = "https:\/\/auth\.custommu\.net\/signup"/);
  assert.match(cs, /StoreUrl = "https:\/\/portal\.custommu\.net\/webshop"/);
  assert.match(cs, /RankingsUrl = "https:\/\/ladder\.custommu\.net\/top100"/);
  assert.match(cs, /DictStr\(cfgMap, "registerUrl"/);
  assert.match(cs, /DictStr\(cfgMap, "storeUrl"/);
  assert.match(cs, /DictStr\(cfgMap, "rankingsUrl"/);
  assert.match(cs, /DictStr\(cfgMap, "discordUrl"/);
  assert.equal(/[^\x00-\x7F]/.test(cs), false);
  assert.equal(cs.includes('$"'), false);
  assert.equal(cs.includes('?.'), false);

  const apiPhp = generateXamppApiPhp(state);
  assert.match(apiPhp, /resolve_external_link/);
  assert.match(apiPhp, /RegisterUrl=/);
  assert.match(apiPhp, /StoreUrl=/);
  assert.match(apiPhp, /RankingsUrl=/);
  assert.equal(apiPhp.includes('str_ends_with'), false);

  const adminPhp = generateXamppAdminPhp(state);
  assert.match(adminPhp, /save_links/);
  assert.match(adminPhp, /name="register_url"/);
  assert.match(adminPhp, /name="store_url"/);
  assert.match(adminPhp, /name="rankings_url"/);
});

test('Compilable Launcher.exe icon (app.ico) and embedded ZendaMU emblem logo across build kit & XAMPP', async () => {
  const fs = await import('node:fs');
  const path = await import('node:path');
  const { EMBEDDED_LAUNCHER_LOGO_PNG_BASE64, LAUNCHER_ICON_ASSET_URL, LAUNCHER_LOGO_ASSET_URL } =
    await import('./launcherBranding');

  const icoPath = path.resolve(process.cwd(), 'public/assets/aistudio/launcher_app.ico');
  assert.equal(fs.existsSync(icoPath), true, 'launcher_app.ico must exist on disk');
  const icoBuf = fs.readFileSync(icoPath);
  assert.equal(icoBuf.readUInt16LE(0), 0, 'ICO reserved header must be 0');
  assert.equal(icoBuf.readUInt16LE(2), 1, 'ICO type header must be 1');
  const imgCount = icoBuf.readUInt16LE(4);
  assert.ok(imgCount >= 6, `Expected multi-resolution ICO (>=6 sizes), found ${imgCount}`);

  assert.equal(LAUNCHER_ICON_ASSET_URL, '/assets/aistudio/launcher_app.ico');
  assert.equal(
    LAUNCHER_LOGO_ASSET_URL,
    '/assets/aistudio/Caballero_Alado_del_Emblema_ZENDA_MU_eceffcc0.png'
  );
  const embeddedPng = Buffer.from(EMBEDDED_LAUNCHER_LOGO_PNG_BASE64, 'base64');
  assert.equal(embeddedPng.subarray(0, 4).toString('hex'), '89504e47', 'Embedded logo must be valid PNG');

  const state = makeMockState();
  const bat = generateBuildBat(state);
  assert.match(bat, /\/win32icon:app\.ico/);

  const csproj472 = generateCsproj(state);
  assert.match(csproj472, /<ApplicationIcon Condition="Exists\('app\.ico'\)">app\.ico<\/ApplicationIcon>/);

  const net8State = makeMockState();
  net8State.servers[0] = {
    ...net8State.servers[0],
    mainExe: { ...net8State.servers[0].mainExe, targetArchitecture: 'net8-x64' },
  };
  const csprojNet8 = generateCsproj(net8State);
  assert.match(csprojNet8, /<ApplicationIcon Condition="Exists\('app\.ico'\)">app\.ico<\/ApplicationIcon>/);

  const cs = generateLauncherCs(state, 'https://mu.example.com');
  assert.match(cs, /EmbeddedLogoPngBase64/);
  assert.match(cs, /LoadEmbeddedLogoImage/);
  assert.match(cs, /ApplyLauncherWindowIcon/);
  assert.match(cs, /ExtractAssociatedIcon/);
  assert.match(cs, /Image cachedLogo;/);
  assert.equal(/[^\x00-\x7F]/.test(cs), false, 'Launcher.cs must remain pure ASCII');
  assert.equal(cs.includes('$"'), false);
  assert.equal(cs.includes('?.'), false);

  const apiPhp = generateXamppApiPhp(state);
  assert.match(apiPhp, /'image\/x-icon'/);
  assert.doesNotMatch(embeddedPng.subarray(0, 4).toString('hex'), /^00000100$/);

  // Verify every ICO entry uses classic Win32 BI_RGB DIB (size 40 = 0x28), never PNG-compressed chunk that breaks csc.exe v4.0.30319
  for (let i = 0; i < imgCount; i++) {
    const dirOff = 6 + i * 16;
    const dataOffset = icoBuf.readUInt32LE(dirOff + 12);
    assert.equal(icoBuf.readUInt32LE(dataOffset), 40, `ICO entry ${i} must start with 40-byte BITMAPINFOHEADER for csc.exe compatibility`);
  }
  assert.match(cs, /EmbeddedAppIcoBase64/);
  assert.match(cs, /LoadEmbeddedWindowIcon/);
  assert.match(bat, /EmbeddedAppIcoBase64/);
});

test('Task A-D: client.zip helpers, Lexend TTF embedding, CastleSiege Event.dat, TCP ConnectServer probe, Lucide icons, unclipped ONLINE & ProfileModal', async () => {
  const { createCrc32Stream } = await import('./crc32');
  const { isValidZipMagicBytes, sanitizeClientZipFilename } = await import('./updateFolder');
  const {
    computeCastleSiegeSchedule,
    normalizeCastleSiegeConfig,
    parseCastleSiegeEventDat,
    serializeCastleSiegeEventDat,
  } = await import('./castleSiege');
  const {
    EMBEDDED_LEXEND_BOLD_TTF_BASE64,
    EMBEDDED_LEXEND_REGULAR_TTF_BASE64,
  } = await import('./lexendFontAsset');

  // Task A: ZIP magic, filename sanitization, streaming CRC32
  assert.equal(isValidZipMagicBytes(Buffer.from([0x50, 0x4b, 0x03, 0x04, 0x00])), true);
  assert.equal(isValidZipMagicBytes(Buffer.from('NOTAZIP')), false);
  assert.equal(sanitizeClientZipFilename('../../Evil\\Client (S6).zip', 'srv-s6'), 'Client-S6-.zip');
  assert.equal(sanitizeClientZipFilename('my-client', 'srv-s6'), 'my-client.zip');
  const crcStream = createCrc32Stream();
  crcStream.update(Buffer.from('123456789'));
  assert.equal(crcStream.digestHex(), 'CBF43926');

  // Task B: Lexend TTF font assets + C# PrivateFontCollection + AddFontMemResourceEx
  const regFont = Buffer.from(EMBEDDED_LEXEND_REGULAR_TTF_BASE64, 'base64');
  const boldFont = Buffer.from(EMBEDDED_LEXEND_BOLD_TTF_BASE64, 'base64');
  assert.equal(regFont.subarray(0, 4).toString('hex'), '00010000', 'Lexend-Regular.ttf must be TrueType');
  assert.equal(boldFont.subarray(0, 4).toString('hex'), '00010000', 'Lexend-Bold.ttf must be TrueType');
  assert.equal(fs.existsSync(path.resolve(process.cwd(), 'public/assets/fonts/Lexend-Regular.ttf')), true);
  assert.equal(fs.existsSync(path.resolve(process.cwd(), 'public/assets/fonts/Lexend-Bold.ttf')), true);

  // Task C: Castle Siege Event.dat 9-line config roundtrip + scheduler + php routing
  const rawDat = [
    'CastleSiegeCycleStartYear =2026',
    'CastleSiegeCycleStartMonth =12',
    'CastleSiegeCycleStartDay =1',
    'CastleSiegeSpecificState =7',
    'CastleSiegeStateStartYear =2026',
    'CastleSiegeStateStartMonth =12',
    'CastleSiegeStateStartDay =6',
    'CastleSiegeStateStartHour =20',
    'CastleSiegeStateStartMinute =0',
  ].join('\n');
  const parsedCs = normalizeCastleSiegeConfig(parseCastleSiegeEventDat(rawDat));
  assert.equal(parsedCs.CastleSiegeCycleStartYear, 2026);
  assert.equal(parsedCs.CastleSiegeSpecificState, 7);
  assert.equal(parsedCs.CastleSiegeStateStartHour, 20);
  const serializedDat = serializeCastleSiegeEventDat(parsedCs);
  assert.match(serializedDat, /CastleSiegeCycleStartYear =2026/);
  assert.match(serializedDat, /CastleSiegeStateStartHour =20/);
  const sched = computeCastleSiegeSchedule(parsedCs, new Date('2026-12-06T20:15:00').getTime());
  assert.equal(sched.isLive, true);
  assert.equal(sched.stateCode, 7);

  // PHP routes & XAMPP helpers
  assert.equal(mapApiPathToPhpQuery('/api/admin/servers/srv-x/client-package-upload'), 'api.php?route=admin_upload_client_zip&serverId=srv-x');
  assert.equal(mapApiPathToPhpQuery('/api/admin/servers/srv-x/castle-siege'), 'api.php?route=admin_castle_siege&serverId=srv-x');
  assert.equal(mapApiPathToPhpQuery('/api/servers/srv-x/event.dat'), 'api.php?route=event_dat&serverId=srv-x');

  const state = makeMockState();
  const cs = generateLauncherCs(state, 'https://mu.example.com');
  assert.match(cs, /AddFontMemResourceEx/);
  assert.match(cs, /internal static class HextechFonts/);
  assert.match(cs, /CreateMono\(/);
  assert.match(cs, /cogPoints/);
  assert.match(cs, /Lucide RotateCcw/);
  assert.match(cs, /Lucide Maximize2/);
  assert.match(cs, /Crossed swords matching Lucide Swords/);
  assert.match(cs, /ProbeConnectServerAsync/);
  assert.match(cs, /new TcpClient\(\)/);
  assert.match(cs, /_connectServerOnline/);
  assert.match(cs, /remote\["castleSiege"\]/);
  assert.match(cs, /_dockOnlineLabel\.SetBounds\(statusPodX, dockPodY, statusPodW, 56\)/);
  assert.match(cs, /_dockOnlineText = "ONLINE"/);
  assert.match(cs, /dlg\.ClientSize = new Size\(648, 558\)/);
  assert.match(cs, /Width = 142, Height = 96/);
  assert.equal(/[^\x00-\x7F]/.test(cs), false, 'Launcher.cs must remain pure ASCII');
  assert.equal(cs.includes('$"'), false);
  assert.equal(cs.includes('?.'), false);

  const apiPhp = generateXamppApiPhp(state);
  const adminPhp = generateXamppAdminPhp(state);
  assert.match(apiPhp, /case 'admin_castle_siege':/);
  assert.match(apiPhp, /case 'event_dat':/);
  assert.match(apiPhp, /case 'admin_upload_client_zip':/);
  assert.match(adminPhp, /CastleSiegeCycleStartYear/);
  assert.match(adminPhp, /upload_client_zip/);
});

test('Production hardening: TCP ConnectServer status/probe, telemetry ingestion, webhook preservation, and PHP parity', () => {
  const state = makeMockState();
  assert.equal(mapApiPathToPhpQuery('/api/status'), 'api.php?route=server_status');
  assert.equal(
    mapApiPathToPhpQuery('/api/servers/srv-seasonx/status'),
    'api.php?route=server_status&serverId=srv-seasonx'
  );
  assert.equal(
    mapApiPathToPhpQuery('/api/admin/servers/srv-seasonx/probe'),
    'api.php?route=admin_probe&serverId=srv-seasonx'
  );
  assert.equal(
    mapApiPathToPhpQuery('/api/servers/srv-seasonx/telemetry'),
    'api.php?route=admin_telemetry&serverId=srv-seasonx'
  );
  assert.equal(
    mapApiPathToPhpQuery('/api/admin/servers/srv-seasonx/telemetry'),
    'api.php?route=admin_telemetry&serverId=srv-seasonx'
  );

  assert.equal(getStoredAdminKey(), '');
  setStoredAdminKey('non-browser-noop');
  assert.equal(getStoredAdminKey(), '');

  const htaccess = generateXamppHtaccess('/mu-launcher');
  assert.match(htaccess, /X-Admin-Key, X-Telemetry-Key/);
  assert.match(htaccess, /api\.php\?route=server_status&serverId=\$1/);
  assert.match(htaccess, /api\.php\?route=admin_probe&serverId=\$1/);
  assert.match(htaccess, /api\.php\?route=admin_telemetry&serverId=\$1/);

  const apiPhp = generateXamppApiPhp(state);
  assert.match(apiPhp, /function probe_tcp_port/);
  assert.match(apiPhp, /@fsockopen/);
  assert.match(apiPhp, /case 'server_status':/);
  assert.match(apiPhp, /case 'admin_probe':/);
  assert.match(apiPhp, /case 'admin_telemetry':/);
  assert.match(apiPhp, /\*\*\*CONFIGURED\*\*\*/);
  assert.equal(apiPhp.includes('str_ends_with'), false);
});

test('Deliverable A: WebServer password lock (LegitServer2026-), admin auth routes, and XAMPP password/rescan parity', () => {
  const serverSource = fs.readFileSync(path.resolve(process.cwd(), 'server.ts'), 'utf8');
  assert.match(serverSource, /DEFAULT_WEBSERVER_PASSWORD\s*=\s*'LegitServer2026-'/);
  assert.match(serverSource, /requireAdminAuth/);
  assert.match(serverSource, /\/api\/auth\/login/);
  assert.match(serverSource, /\/api\/auth\/admin-status/);
  assert.match(serverSource, /'bg_castles\.png'/);

  assert.equal(mapApiPathToPhpQuery('/api/auth/admin-status'), 'api.php?route=auth_status');
  assert.equal(mapApiPathToPhpQuery('/api/auth/login'), 'api.php?route=auth_login');

  const state = makeMockState();
  const apiPhp = generateXamppApiPhp(state);
  assert.match(apiPhp, /LegitServer2026-/);
  assert.match(apiPhp, /WEBSERVER_PASSWORD/);
  assert.match(apiPhp, /function require_admin_auth/);
  assert.match(apiPhp, /function require_telemetry_auth/);
  assert.match(apiPhp, /case 'auth_status':/);
  assert.match(apiPhp, /case 'auth_login':/);

  const adminPhp = generateXamppAdminPhp(state);
  assert.match(adminPhp, /mu_admin_unlocked/);
  assert.match(adminPhp, /LegitServer2026-/);
  assert.match(adminPhp, /Rescan updates\/ CRC32/);
  assert.match(adminPhp, /name="action" value="rescan_updates"/);
});

test('Deliverable B: Character-free transparent 32-bit RGBA castles background and WinForms alpha transparency compositing', async () => {
  const { EMBEDDED_CASTLES_BG_PNG_BASE64, LAUNCHER_CASTLES_BG_ASSET_URL, LAUNCHER_UPLOADED_CASTLES_BG_URL } =
    await import('./launcherBranding');
  const bundledAssetsSource = fs.readFileSync(path.resolve(process.cwd(), 'src/lib/bundledAssets.ts'), 'utf8');

  assert.equal(LAUNCHER_CASTLES_BG_ASSET_URL, '/assets/aistudio/bg_castles.png');
  assert.equal(LAUNCHER_UPLOADED_CASTLES_BG_URL, '/assets/aistudio/bg_image_launcher_d0058289.jpg');
  assert.match(bundledAssetsSource, /'bg_castles\.png':\s*'\/assets\/aistudio\/bg_castles\.png'/);
  assert.match(bundledAssetsSource, /'bg_image_launcher_d0058289\.jpg':\s*'\/assets\/aistudio\/bg_image_launcher_d0058289\.jpg'/);

  const diskPngPath = path.resolve(process.cwd(), 'public/assets/aistudio/bg_castles.png');
  assert.equal(fs.existsSync(diskPngPath), true, 'bg_castles.png must exist on disk');
  const diskPng = fs.readFileSync(diskPngPath);
  assert.equal(diskPng.subarray(0, 4).toString('hex'), '89504e47', 'bg_castles.png must be a valid PNG');
  assert.equal(diskPng[25], 6, 'bg_castles.png IHDR color type must be 6 (32-bit RGBA with alpha transparency)');

  const embeddedPng = Buffer.from(EMBEDDED_CASTLES_BG_PNG_BASE64, 'base64');
  assert.equal(embeddedPng.subarray(0, 4).toString('hex'), '89504e47', 'Embedded castles BG must be valid PNG');
  assert.equal(embeddedPng[25], 6, 'Embedded castles BG IHDR color type must be 6 (RGBA)');

  const state = makeMockState();
  const cs = generateLauncherCs(state, 'https://mu.example.com');
  assert.match(cs, /EmbeddedCastlesBgPngBase64/);
  assert.match(cs, /LoadEmbeddedCastlesBgImage/);
  assert.match(cs, /DrawTransparentCastleBackdrop/);
  assert.match(cs, /PixelFormat\.Format32bppArgb/);
  assert.match(cs, /SupportsTransparentBackColor/);
  assert.match(cs, /AllowTransparency\s*=\s*true/);
  assert.match(cs, /ColorMatrix/);
  assert.match(cs, /Color\.FromArgb\(\s*1[0-4][0-9],\s*15,\s*27,\s*51\)/);
  assert.equal(/[^\x00-\x7F]/.test(cs), false, 'Launcher.cs must remain pure ASCII');
  assert.equal(cs.includes('$"'), false, 'No C# 6+ string interpolation allowed');
  assert.equal(cs.includes('?.'), false, 'No C# 6+ null-conditional operator allowed');
  assert.equal(cs.includes('nameof('), false, 'No C# 6+ nameof() allowed');
  assert.equal(/\bout\s+var\b/.test(cs), false, 'No C# 7+ inline out var allowed');
});

test('Compiler hardening: zero await in catch/finally, chunked Base64 literals, SimpleJsonCodec (net472 + net8), and 3-pod bottom dock', () => {
  const state = makeMockState();
  const cs = generateLauncherCs(state, 'https://mu.example.com');
  const csproj = generateCsproj(state);
  const bat = generateBuildBat(state);

  // 1. Chunked Base64 strings keep every line well under legacy csc.exe buffer limits
  const lines = cs.split('\n');
  let maxLen = 0;
  for (const line of lines) {
    if (line.length > maxLen) maxLen = line.length;
  }
  assert.equal(maxLen <= 2500, true, `Expected all Launcher.cs lines <= 2500 chars, got ${maxLen}`);
  assert.match(cs, /EmbeddedAppIcoBase64\s*=\s*string\.Concat\(new string\[\]/);
  assert.match(cs, /EmbeddedCastlesBgPngBase64\s*=\s*string\.Concat\(new string\[\]/);

  // 2. Zero await inside catch/finally blocks (C# 5 csc.exe CS1985 prevention)
  let depth = 0;
  let inCatchOrFinally = false;
  let blockDepth = -1;
  const illegalAwaitLines: number[] = [];
  for (let i = 0; i < lines.length; i++) {
    const stripped = lines[i]
      .replace(/"(?:\\.|[^"\\])*"/g, '""')
      .replace(/'(?:\\.|[^'\\])*'/g, "''")
      .replace(/\/\/.*$/, '');
    if (/\b(?:catch|finally)\b/.test(stripped)) {
      inCatchOrFinally = true;
      blockDepth = depth;
    }
    for (const ch of stripped) {
      if (ch === '{') depth++;
      if (ch === '}') {
        depth--;
        if (inCatchOrFinally && depth === blockDepth) inCatchOrFinally = false;
      }
    }
    if (inCatchOrFinally && /\bawait\b/.test(stripped)) {
      illegalAwaitLines.push(i + 1);
    }
  }
  assert.equal(depth, 0, `Unbalanced braces in Launcher.cs: final depth=${depth}`);
  assert.deepEqual(illegalAwaitLines, [], 'C# 5 forbids await inside catch/finally blocks (CS1985)');

  // 3. Self-contained JSON parser avoids System.Web.Extensions dependency (works on both net472 and net8.0-windows)
  assert.match(cs, /internal sealed class SimpleJsonCodec/);
  assert.equal(cs.includes('JavaScriptSerializer'), false);
  assert.equal((cs + csproj + bat).includes('System.Web.Extensions'), false);

  // 4. Hardened csproj and bat for Windows csc.exe + MSBuild fallback
  assert.match(csproj, /Microsoft\.NETFramework\.ReferenceAssemblies/);
  assert.match(csproj, /Condition="'\$\(TargetFramework\)' == 'net472'"/);
  assert.match(bat, /Framework64\\v4\.0\.30319\\csc\.exe/);
  assert.match(bat, /-p:TargetFramework=net8\.0-windows/);
  assert.match(bat, /EmbeddedAppIcoBase64/);

  // 5. Compact 3-pod modular bottom dock geometry
  assert.match(cs, /int dockH = 78;/);
  assert.match(cs, /int dockPodY = 11;/);
  assert.match(cs, /Module 1 Pod Frame: Launch CTA \+ Readiness Progress/);
  assert.match(cs, /Module 2 Pod Frame: Segmented Portal \+ Launcher Modules/);

  // 6. Compact news-hidden rail is default across all resolutions; castle backdrop stops at News rail when expanded
  assert.match(cs, /bool compactRail = !_railExpanded;/);
  assert.match(cs, /int stageW = \(_railExpanded && _serverRail\.Width > 80\)/);
  assert.match(cs, /CollapseRail/);
});

test('Full-Page News Article reader: multi-paragraph NewsItem.content across seedState, Launcher.cs, server.ts, and XAMPP PHP', () => {
  const state = createInitialWebServerState();
  for (const srv of state.servers) {
    assert.ok(srv.news.length > 0, `Expected seeded news for ${srv.id}`);
    for (const item of srv.news) {
      assert.ok(item.content && item.content.length > item.summary.length, `Expected rich multi-paragraph content for ${item.id}`);
      assert.match(item.content, /\n\n/);
    }
  }

  const cs = generateLauncherCs(state, 'https://mu.example.com');
  assert.match(cs, /public string Content = "";/);
  assert.match(cs, /Content = DictStr\(nr, "content", ""\)/);
  assert.match(cs, /private int _selectedNewsIndex = -1;/);
  assert.match(cs, /RebuildFullNewsReader/);
  assert.match(cs, /< BACK TO ALL NEWS/);
  assert.match(cs, /< NEWER/);
  assert.match(cs, /OLDER >/);
  assert.match(cs, /READ FULL  >/);

  // Chunked Content literals keep all Launcher.cs lines strictly <= 2500 chars
  const maxLen = Math.max(...cs.split('\n').map((l) => l.length));
  assert.equal(maxLen <= 2500, true, `Expected max line <= 2500 chars, got ${maxLen}`);
  assert.equal(/[^\x00-\x7F]/.test(cs), false, 'Launcher.cs must remain pure ASCII');

  const apiPhp = generateXamppApiPhp(state);
  assert.match(apiPhp, /\$content\s*=\s*trim\(\(string\)\(\$body\['content'\]\s*\?\?\s*''\)\)/);
  assert.match(apiPhp, /'content'\s*=>\s*\$content/);
  assert.equal(apiPhp.includes('str_ends_with'), false);

  const serverSource = fs.readFileSync(path.resolve(process.cwd(), 'server.ts'), 'utf8');
  assert.match(serverSource, /content\?: string/);
});

test('1-second live chat polling and WhatsApp-style WebServer delivery verification across chatEngine, server.ts, XAMPP PHP, and Launcher.cs', async () => {
  const {
    CHAT_POLL_INTERVAL_MS,
    getChatFeedSignature,
    mergeChatWithPending,
  } = await import('./chatEngine');

  assert.equal(CHAT_POLL_INTERVAL_MS, 1000);

  const localPending: ChatMessage[] = [
    {
      id: 'cmsg-pending-1',
      clientMessageId: 'cmsg-pending-1',
      serverId: 'srv-seasonx',
      author: 'DarkLord99',
      role: 'player',
      channel: 'Global',
      text: 'Hello everyone!',
      timestamp: '2026-11-17T12:00:01.000Z',
      source: 'launcher',
      verifiedByServer: false,
      deliveryStatus: 'sending',
    },
    {
      id: 'cmsg-failed-2',
      clientMessageId: 'cmsg-failed-2',
      serverId: 'srv-seasonx',
      author: 'DarkLord99',
      role: 'player',
      channel: 'Trade',
      text: 'Offline attempt',
      timestamp: '2026-11-17T12:00:02.000Z',
      source: 'launcher',
      verifiedByServer: false,
      deliveryStatus: 'failed',
    },
  ];

  // 1. Before server confirms cmsg-pending-1, both local pending & failed remain alongside verified server messages
  const mergedBeforeConfirm = mergeChatWithPending(
    [
      {
        id: 'chat-srv-1',
        serverId: 'srv-seasonx',
        author: 'ElfQueen',
        role: 'player',
        channel: 'Global',
        text: 'Welcome!',
        timestamp: '2026-11-17T12:00:00.000Z',
        source: 'launcher',
      },
    ],
    localPending,
    true
  );
  assert.equal(mergedBeforeConfirm.length, 3);
  assert.equal(mergedBeforeConfirm[0].deliveryStatus, 'verified');
  assert.equal(mergedBeforeConfirm[0].verifiedByServer, true);
  assert.equal(mergedBeforeConfirm[1].deliveryStatus, 'sending');
  assert.equal(mergedBeforeConfirm[2].deliveryStatus, 'failed');

  // 2. Once WebServer echoes back cmsg-pending-1 with verifiedByServer, duplicate optimistic copy collapses into the single verified row
  const mergedAfterConfirm = mergeChatWithPending(
    [
      {
        id: 'chat-srv-1',
        serverId: 'srv-seasonx',
        author: 'ElfQueen',
        role: 'player',
        channel: 'Global',
        text: 'Welcome!',
        timestamp: '2026-11-17T12:00:00.000Z',
        source: 'launcher',
      },
      {
        id: 'chat-srv-2',
        clientMessageId: 'cmsg-pending-1',
        serverId: 'srv-seasonx',
        author: 'DarkLord99',
        role: 'player',
        channel: 'Global',
        text: 'Hello everyone!',
        timestamp: '2026-11-17T12:00:01.200Z',
        source: 'launcher',
      },
    ],
    mergedBeforeConfirm,
    true
  );
  assert.equal(mergedAfterConfirm.length, 3);
  assert.equal(mergedAfterConfirm[1].id, 'chat-srv-2');
  assert.equal(mergedAfterConfirm[1].deliveryStatus, 'verified');
  assert.equal(mergedAfterConfirm[1].verifiedByServer, true);
  assert.equal(mergedAfterConfirm[2].deliveryStatus, 'failed');
  assert.notEqual(
    getChatFeedSignature(mergedBeforeConfirm),
    getChatFeedSignature(mergedAfterConfirm)
  );

  // 3. Server & PHP mark messages verifiedByServer + deliveryStatus = 'verified'
  const serverSource = fs.readFileSync(path.resolve(process.cwd(), 'server.ts'), 'utf8');
  assert.match(serverSource, /verifiedByServer:\s*true/);
  assert.match(serverSource, /deliveryStatus:\s*'verified'/);
  assert.match(serverSource, /cleanClientMessageId/);

  const state = makeMockState();
  const apiPhp = generateXamppApiPhp(state);
  assert.match(apiPhp, /'verifiedByServer'\s*=>\s*true/);
  assert.match(apiPhp, /'deliveryStatus'\s*=>\s*'verified'/);

  // 4. Launcher.cs polls chat every 1s and renders WhatsApp-style checkmarks cleanly in pure ASCII
  const cs = generateLauncherCs(state, 'https://mu.example.com');
  assert.equal(/_chatPollTicks/.test(cs), false, 'Launcher.cs should poll every 1s tick directly instead of 8s throttle');
  assert.match(cs, /LIVE 1s SYNC/);
  assert.match(cs, /\\u2713\\u2713/);
  assert.match(cs, /\[! LOCAL ONLY\]/);
  assert.match(cs, /ComputeChatSignature/);
  assert.equal(/[^\x00-\x7F]/.test(cs), false, 'Launcher.cs must remain pure ASCII');
});

test('WebServer isolation and launcher-only config.ini vs Settings.ini autodetection', () => {
  assert.equal(mapApiPathToPhpQuery('/api/admin/network'), 'api.php?route=admin_network');
  assert.equal(mapApiPathToPhpQuery('/api/admin/state/export'), 'api.php?route=admin_state_export');
  assert.equal(mapApiPathToPhpQuery('/api/admin/state/import'), 'api.php?route=admin_state_import');
  assert.equal(
    mapApiPathToPhpQuery('/api/admin/servers/srv-seasonx/realms'),
    'api.php?route=admin_realms&serverId=srv-seasonx'
  );
  assert.equal(
    mapApiPathToPhpQuery('/api/admin/servers/srv-seasonx/client-defaults').includes('admin_client_defaults'),
    false
  );

  // Client-side file autodetection (case-insensitive Settings.ini vs config.ini, content schema, and overrides)
  assert.equal(
    inferClientConfigFormatFromFiles({
      localFileNames: ['main.exe', 'Settings.ini', 'Data/Player/player.bmd'],
      serverId: 'srv-custom',
      shortCode: 'CUSTOM',
      seasonLabel: 'Season X',
    }).format,
    'settings_ini_s6'
  );
  assert.equal(
    inferClientConfigFormatFromFiles({
      localFileNames: ['main.exe', 'Config.ini', 'Data/Local/Eng/text.bmd'],
      serverId: 'srv-season6',
      shortCode: 'S6E3',
      seasonLabel: 'Season 6',
    }).format,
    'config_ini_v4'
  );
  assert.equal(
    inferClientConfigFormatFromFiles({
      manualFormat: 'config_ini_v4',
      localFileNames: ['Settings.ini'],
      serverId: 'srv-season6',
    }).source,
    'override'
  );
  assert.equal(
    inferClientConfigFormatFromFiles({
      localFileNames: ['main.exe'],
      serverId: 'srv-custom',
      shortCode: 'MU-S6',
      seasonLabel: 'Season 6 Ep 3',
    }).format,
    'settings_ini_s6'
  );

  // Content schema autodetection even when filenames differ from typical conventions
  const altS6ContentDetected = detectClientConfigVersion('[AntiLag]\nReduceMemory = 1\n[AutoLogin]\nUser = "hero"', 'config.ini');
  assert.equal(altS6ContentDetected.format, 'settings_ini_s6');
  const altV4ContentDetected = detectClientConfigVersion('[Graphics]\nConfigVersion=4\n[CEffect]\nCEffect=1', 'Settings.ini');
  assert.equal(altV4ContentDetected.format, 'config_ini_v4');

  const state = makeMockState();
  const apiPhp = generateXamppApiPhp(state);
  assert.match(apiPhp, /case 'admin_network':/);
  assert.match(apiPhp, /case 'admin_state_export':/);
  assert.match(apiPhp, /case 'admin_state_import':/);
  assert.equal(/case 'admin_client_defaults':/.test(apiPhp), false);
  assert.match(apiPhp, /case 'admin_realms':/);
  assert.match(apiPhp, /case 'admin_realm_item':/);
  assert.match(apiPhp, /case 'admin_news_item':/);
  assert.match(apiPhp, /shortCode/);
  assert.match(apiPhp, /heroAssetName/);
  assert.equal(apiPhp.includes('str_ends_with'), false);

  const serverSource = fs.readFileSync(path.resolve(process.cwd(), 'server.ts'), 'utf8');
  assert.match(serverSource, /\/api\/admin\/network/);
  assert.match(serverSource, /\/api\/admin\/state\/export/);
  assert.match(serverSource, /\/api\/admin\/state\/import/);
  assert.equal(/\/api\/admin\/servers\/:serverId\/client-defaults/.test(serverSource), false);
  assert.equal(/\/api\/admin\/servers\/:serverId\/root-config-ini/.test(serverSource), false);
  assert.match(serverSource, /app\.post\('\/api\/admin\/servers\/:serverId\/realms'/);
  assert.match(serverSource, /app\.delete\('\/api\/admin\/servers\/:serverId\/realms\/:id'/);
  assert.match(serverSource, /app\.put\('\/api\/admin\/servers\/:serverId\/news\/:id'/);

  const cs = generateLauncherCs(state, 'https://mu.example.com');
  assert.equal(/public string ClientConfigFormat = "";/.test(cs), false);
  assert.match(cs, /LoadClientIniIntoControls/);
  assert.match(cs, /LoadWebzenRegistryIntoControls/);
  assert.match(cs, /GetWebzenRegistrySubkeys/);
  assert.match(cs, /Software\\Webzen\\Mu\\Config/);
  assert.match(cs, /Software\\Webzen\\Mu2\\Config/);
  assert.match(cs, /SoundOnOFF/);
  assert.match(cs, /MusicOnOFF/);
  assert.match(cs, /"3840x2160"/);
  assert.match(cs, /"Chs"/);
  assert.match(cs, /LoadClientIniTextIntoControls/);
  assert.match(cs, /private bool ApplyMuRegistryAndConfigIni/);
  assert.match(cs, /ResolveClientIniTarget/);
  assert.match(cs, /FindExistingIniFile/);
  assert.match(cs, /_detectedIniPathByServer/);
  assert.match(cs, /ApplyRemoteServerFields/);
  assert.match(cs, /_installPathOverrides/);
  assert.equal(/[^\x00-\x7F]/.test(cs), false, 'Launcher.cs must remain pure ASCII');
  assert.equal(cs.includes('$"'), false);
  assert.equal(cs.includes('?.'), false);
  const longLines = cs.split(/\r?\n/).filter((l) => l.length > 2500);
  assert.equal(longLines.length, 0, 'Launcher.cs lines must be <= 2500 chars for csc.exe');

  const appSource = fs.readFileSync(path.resolve(process.cwd(), 'src/App.tsx'), 'utf8');
  assert.match(appSource, /useState<string>\(''\)/);
  assert.match(appSource, /prev && data\.servers\.some/);
  assert.equal(/activeSrv\.clientConfigFormat/.test(appSource), false);

  const clientViewSource = fs.readFileSync(
    path.resolve(process.cwd(), 'src/components/LauncherClientView.tsx'),
    'utf8'
  );
  assert.match(clientViewSource, /inferClientConfigFormatFromFiles/);
  assert.equal(/srv\.clientConfigFormat/.test(clientViewSource), false);

  const adminViewSource = fs.readFileSync(
    path.resolve(process.cwd(), 'src/components/ServerAdminView.tsx'),
    'utf8'
  );
  assert.match(adminViewSource, /AdminNetworkAndIsolationBar/);
  assert.match(adminViewSource, /AdminRealmsSection/);
  assert.match(adminViewSource, /AdminNewsSection/);
  assert.match(adminViewSource, /AdminBackupSection/);
  assert.equal(/AdminDefaultsAndBackupSection/.test(adminViewSource), false);
});

test('configurable server cardColor themes sync across seed state, WebServer APIs, INI, and Launcher.cs', () => {
  assert.equal(SERVER_COLOR_PRESETS.length >= 7, true);
  assert.equal(normalizeServerCardColor('GOLD'), 'gold');
  assert.equal(normalizeServerCardColor('#ff5500'), '#FF5500');
  assert.equal(normalizeServerCardColor('invalid', 2), 'gold');

  const crimsonTheme = resolveServerColorTheme('crimson');
  assert.equal(crimsonTheme.id, 'crimson');
  assert.equal(crimsonTheme.isCustomHex, false);

  const customTheme = resolveServerColorTheme('#FF5500');
  assert.equal(customTheme.id, '#FF5500');
  assert.equal(customTheme.isCustomHex, true);
  assert.equal(customTheme.borderSelected, '#FF5500');

  const state = makeMockState();
  assert.equal(state.servers[0].cardColor, 'blue');
  assert.equal(state.servers[1].cardColor, 'indigo');
  assert.equal(state.servers[2].cardColor, 'gold');

  state.servers[0].cardColor = 'crimson';
  state.servers[1].cardColor = '#4CD49A';

  const ini = generateLauncherIni(state, 'https://mu.example.com');
  assert.match(ini, /CardColor=crimson/);
  assert.match(ini, /CardColor=#4CD49A/);

  const apiPhp = generateXamppApiPhp(state);
  assert.match(apiPhp, /CardColor=/);
  assert.match(apiPhp, /nextCardColor/);

  const cs = generateLauncherCs(state, 'https://mu.example.com');
  assert.match(cs, /using System\.Globalization;/);
  assert.match(cs, /WindowPresetChip/);
  assert.match(cs, /BuildWindowFrameBar/);
  assert.match(cs, /ApplyWindowPreset/);
  assert.match(cs, /ZENDA MU LAUNCHER/);
  assert.match(cs, /1000\\u00d7640/);
  assert.match(cs, /1280\\u00d7800/);
  assert.match(cs, /1600\\u00d71000/);
  assert.match(cs, /public string CardColor = "blue";/);
  assert.match(cs, /CardColor = "crimson"/);
  assert.match(cs, /CardColor = "#4CD49A"/);
  assert.match(cs, /ResolveCardColorPalette/);
  assert.match(cs, /DictStr\(remote, "cardColor"/);
  assert.equal(/[^\x00-\x7F]/.test(cs), false, 'Launcher.cs must remain pure ASCII');
});

test('Launcher.cs 1:1 production parity, net8 fallback build script, and strict C# 5 lexer validation', () => {
  const state = makeMockState();
  state.servers[0].mainExe.targetArchitecture = 'net8-x64';
  const net8Csproj = generateCsproj(state);
  assert.match(net8Csproj, /<Nullable>disable<\/Nullable>/);
  assert.match(net8Csproj, /<ImplicitUsings>disable<\/ImplicitUsings>/);

  state.servers[0].mainExe.targetArchitecture = 'x86-universal';
  const bat = generateBuildBat(state);
  assert.match(bat, /dotnet restore MuLauncher\.csproj --force -p:TargetFramework=net8\.0-windows/);
  assert.match(bat, /dotnet build MuLauncher\.csproj -c Release --no-restore -p:TargetFramework=net8\.0-windows/);

  const cs = generateLauncherCs(state, 'https://mu.example.com');
  // EmbeddedAppIcoBase64 must be public on LauncherIniConfig for EnsureFirstRunSetup + Form icon loading
  assert.match(cs, /public static readonly string EmbeddedAppIcoBase64/);
  assert.equal(/private static readonly string EmbeddedAppIcoBase64/.test(cs), false);
  assert.match(cs, /LauncherIniConfig\.EmbeddedAppIcoBase64/);
  assert.match(cs, /_toolTip\.SetToolTip\(_chatSyncStatusLabel, _chatSyncOnline/);
  assert.match(cs, /DownloadHttp/);
  assert.match(cs, /TimeSpan\.FromMinutes\(30\)/);
  assert.match(cs, /Utf8NoBom = new UTF8Encoding\(false\)/);
  assert.match(cs, /AppLog\(/);
  assert.match(cs, /UnhandledExceptionMode\.CatchException/);
  assert.match(cs, /IsPathInsideRoot/);
  assert.match(cs, /\.part/);
  assert.match(cs, /0x50.*0x4B/);
  assert.match(cs, /\(SecurityProtocolType\)12288/);

  // 1:1 Visual & S6 Settings.ini + .REG export parity
  assert.match(cs, /ShowMaximizeGlyph/);
  assert.match(cs, /GetHexImage\(/);
  assert.match(cs, /DrawMaterialHexRing/);
  assert.match(cs, /CASTLE SIEGE \\u00b7 S/);
  assert.match(cs, /Online " \+ _connectServerPingMs \+ "ms"/);
  assert.match(cs, /_settingsS6GfxCard/);
  assert.match(cs, /_settingsS6AntiLagCard/);
  assert.match(cs, /_s6CustomIfaceBox/);
  assert.match(cs, /_s6MaxAnisoBtn/);
  assert.match(cs, /UpsertIniKey/);
  assert.match(cs, /_exportRegBtn/);
  assert.match(cs, /ExportWebzenRegScript/);
  assert.match(cs, /new string\[\] \{ "\\r\\n", "\\n" \}/);

  // Strict C# 5 lexer validation (catches CS1010 newline-in-constant, unbalanced braces/parens, C# 6+ syntax)
  const lines = cs.split(/\r?\n/);
  let inBlockComment = false;
  let braceDepth = 0;
  let parenDepth = 0;
  let bracketDepth = 0;
  const lexerErrors: string[] = [];

  for (let li = 0; li < lines.length; li++) {
    const line = lines[li];
    if (line.length > 2500) lexerErrors.push(`Line ${li + 1} exceeds 2500 chars (${line.length})`);
    let i = 0;
    let inString = false;
    let inChar = false;
    while (i < line.length) {
      const c = line[i];
      const next = i + 1 < line.length ? line[i + 1] : '';
      if (inBlockComment) {
        if (c === '*' && next === '/') { inBlockComment = false; i += 2; continue; }
        i++; continue;
      }
      if (inString) {
        if (c === '\\') { i += 2; continue; }
        if (c === '"') { inString = false; i++; continue; }
        i++; continue;
      }
      if (inChar) {
        if (c === '\\') { i += 2; continue; }
        if (c === "'") { inChar = false; i++; continue; }
        i++; continue;
      }
      if (c === '/' && next === '/') break;
      if (c === '/' && next === '*') { inBlockComment = true; i += 2; continue; }
      if (c === '@' && next === '"') {
        i += 2;
        let closed = false;
        while (i < line.length) {
          if (line[i] === '"') {
            if (i + 1 < line.length && line[i + 1] === '"') { i += 2; continue; }
            closed = true; i++; break;
          }
          i++;
        }
        if (!closed) lexerErrors.push(`Unclosed @" literal at line ${li + 1}`);
        continue;
      }
      if (c === '"') { inString = true; i++; continue; }
      if (c === "'") { inChar = true; i++; continue; }
      if (c === '{') braceDepth++;
      else if (c === '}') {
        braceDepth--;
        if (braceDepth < 0) lexerErrors.push(`Negative brace depth at line ${li + 1}`);
      } else if (c === '(') parenDepth++;
      else if (c === ')') {
        parenDepth--;
        if (parenDepth < 0) lexerErrors.push(`Negative paren depth at line ${li + 1}`);
      } else if (c === '[') bracketDepth++;
      else if (c === ']') {
        bracketDepth--;
        if (bracketDepth < 0) lexerErrors.push(`Negative bracket depth at line ${li + 1}`);
      }
      i++;
    }
    if (inString) lexerErrors.push(`Unterminated string literal at line ${li + 1}: ${line}`);
    if (inChar) lexerErrors.push(`Unterminated char literal at line ${li + 1}: ${line}`);
  }

  assert.deepEqual(lexerErrors, []);
  assert.equal(braceDepth, 0);
  assert.equal(parenDepth, 0);
  assert.equal(bracketDepth, 0);
  assert.equal(cs.includes('$' + '"'), false);
  assert.equal(cs.includes('?.'), false);
  assert.equal(cs.includes('nameof('), false);
  assert.equal(/\bout\s+var\b/.test(cs), false);
  assert.equal(/[^\x00-\x7F]/.test(cs), false);
});

test('WinForms High-DPI pixel fonts, HextechVolumeSlider, UseMnemonic=false, widened bounds, and Chat deduplication guards', () => {
  const state = makeMockState();
  const cs = generateLauncherCs(state, 'https://mu.example.com');

  // 1. High-DPI Pixel Fonts
  assert.match(cs, /GraphicsUnit\.Pixel/);

  // 2. Custom HextechVolumeSlider replacing WinForms TrackBar (no TickStyle left behind)
  assert.match(cs, /public sealed class HextechVolumeSlider : Control/);
  assert.match(cs, /private readonly HextechVolumeSlider _volumeTrack = new HextechVolumeSlider\(\);/);
  assert.equal(/TickStyle/.test(cs), false, 'HextechVolumeSlider must not reference WinForms TrackBar.TickStyle');

  // 3. Mnemonic & prefix stripping prevented across settings headers and labels
  assert.match(cs, /_settingsHeaderLabel\.UseMnemonic = false;/);
  assert.match(cs, /UseMnemonic = false, Text = "DISPLAY & RESOLUTION"/);
  assert.match(cs, /UseMnemonic = false, Text = "FRAME CAP & SHADERS"/);
  assert.match(cs, /UseMnemonic = false, Text = "\[ANTILAG\] & \[OPTIONS\] FLAGS"/);

  // 4. Widened chat, dock, telemetry, and server card layout bounds + underscore-safe TextBox heights
  assert.match(cs, /_chatChannelCombo\.ItemHeight = 22;/);
  assert.match(cs, /_chatAuthorWrap\.SetBounds\(186, inputY, 156, 30\)/);
  assert.match(cs, /_chatAuthorBox\.SetBounds\(8, 6, 140, 20\)/);
  assert.match(cs, /_accountIdBox\.MaxLength = 24;/);
  assert.match(cs, /_accountIdBox\.SetBounds\(8, 5, rightAccountW - 16, 20\)/);
  assert.match(cs, /int telemetryH = 64;/);
  assert.match(cs, /card\.SetBounds\(0, cardY, cardW, 122\)/);
  assert.match(cs, /int pTileW = narrowDock \? 68 : 76;/);
  assert.match(cs, /"UPDATE \(" \+ activePending \+ "\): "/);

  // 5. Chat duplicate & race guards
  assert.match(cs, /ChatEntriesMatchPending\(/);
  assert.match(cs, /ApplyChatMessagesDto\(/);
  assert.match(cs, /if \(_sendingChat\) return;/);
  assert.match(cs, /_sendingChat = true;/);
  assert.match(cs, /while \(_loadingChat\) await Task\.Delay\(40\);/);
  assert.match(cs, /_pendingLocalChat\.Remove\(optimistic\);/);

  // 6. Strict C# 5 + ASCII + short line guard after edits
  const longLines = cs.split(/\r?\n/).filter((l) => l.length > 2500);
  assert.equal(longLines.length, 0, 'Launcher.cs lines must be <= 2500 chars for csc.exe');
  assert.equal(/[^\x00-\x7F]/.test(cs), false, 'Launcher.cs must remain strictly ASCII');
  assert.equal(cs.includes('?.'), false);
  assert.equal(cs.includes('$' + '"'), false);
});


