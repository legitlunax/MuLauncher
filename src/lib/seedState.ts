import { computeCrc32Bytes } from './crc32';
import { applyGraphicsPreset, createDefaultRootConfigIni } from './rootConfigIni';
import { createDefaultSettingsIni } from './settingsIni';
import { createDefaultCastleSiegeConfig } from './castleSiege';
import type { ChatMessage, PatchEntry, ServerProfile, WebServerState } from './types';

function makeSeedPatch(
  id: string,
  relativePath: string,
  category: PatchEntry['category'],
  version: string,
  required: boolean,
  payloadSeed: string,
  sha256: string
): PatchEntry {
  const bytes = new TextEncoder().encode(payloadSeed);
  return {
    id,
    relativePath,
    category,
    version,
    sizeBytes: bytes.byteLength,
    crc32: computeCrc32Bytes(bytes),
    sha256,
    required,
    updatedAt: '2026-11-12T18:30:00.000Z',
    content: payloadSeed,
  };
}

function makeSeedChat(
  serverId: string,
  entries: Array<Omit<ChatMessage, 'serverId'>>
): ChatMessage[] {
  return entries.map((e) => ({ ...e, serverId }));
}

export function getActiveServer(state: WebServerState, serverId?: string): ServerProfile {
  const id = serverId ?? state.activeServerId;
  return state.servers.find((s) => s.id === id) ?? state.servers[0];
}

export function createInitialWebServerState(): WebServerState {
  const seasonX: ServerProfile = {
    id: 'srv-seasonx',
    shortCode: 'Season X',
    cardColor: 'blue',
    heroImageUrl: '/src/assets/images/mu_launcher_hero_1794593914592.jpg',
    heroAssetName: 'hero_seasonx.jpg',
    defaultInstallDir: 'C:\\Games\\AethelgardMU\\SeasonX',
    installedByDefault: true,
    fullClientZip: {
      packageName: 'Aethelgard-SeasonX-FullClient.zip',
      archiveUrl: '',
      clientArchiveVersion: '1.04.22',
      displayArchiveSize: '1.68 GB',
      displayExtractedSize: '2.45 GB',
      includesConfigIni: true,
      includesMainExe: true,
    },
    config: {
      serverName: 'Aethelgard Season X',
      seasonLabel: 'Season X · Ep 20',
      expRate: '150x Dynamic',
      dropRate: '40%',
      clientVersion: '1.04.22',
      minLauncherVersion: '2.4.0',
      connectServerHost: 'cs-sx.aethelgardmu.net',
      connectServerPort: 44405,
      launcherWebHost: '',
      launcherWebPort: 443,
      launcherWebProtocol: 'https',
      launcherWebBasePath: '',
      webServerMode: 'node',
      launcherAssetsDir: 'Data/launcher',
      updateBaseUrl: '',
      websiteUrl: 'https://aethelgardmu.net',
      discordUrl: 'https://discord.gg/aethelgardmu',
      registerUrl: 'https://aethelgardmu.net/register',
      storeUrl: 'https://aethelgardmu.net/store',
      rankingsUrl: 'https://aethelgardmu.net/rankings',
      maintenanceMode: false,
      maintenanceMessage:
        'Scheduled realm maintenance in progress. Castle Siege database backup completing shortly.',
    },
    mainExe: {
      executableName: 'main.exe',
      requiredParentProcess: 'Launcher.exe',
      enforceParentCheck: true,
      cliTemplate: 'connect /u{HOST} /p{PORT} /t{TOKEN}',
      mutexName: 'WZ_MU_AETHELGARD_SX',
      enforceMutex: true,
      requireAdmin: true,
      enforceWorkingDir: true,
      registryPath: 'HKEY_CURRENT_USER\\Software\\Webzen\\Mu\\Config',
      writeRegistryOnLaunch: true,
      requireLaunchToken: true,
      maxMultiClient: 3,
      antiCheatDll: 'MHPClient.dll',
      verifyCriticalDlls: true,
      customMainDll: 'Main.dll',
      targetArchitecture: 'x86-universal',
      dpiAwareness: 'system',
      windowsCompatLayer: 'none',
      forceTls12Legacy: true,
      registry32BitView: true,
    },
    patches: [
      makeSeedPatch(
        'sx-main-exe',
        'main.exe',
        'executable',
        '1.04.22',
        true,
        'MZ_WEBZEN_MU_SEASONX_MAIN_EXE_BUILD_10422',
        '8e7d4b3a91c05e28f3d67a19b24c8e0f5a123456789abcdef0123456789abcde'
      ),
      makeSeedPatch(
        'sx-main-dll',
        'Main.dll',
        'library',
        '1.04.22',
        true,
        'AETHELGARD_SEASONX_MAIN_DLL_V24',
        '1f3a9d7c5e8b2046a1c3e5f7091b3d5f7a9c1e3b5d7f90123456789abcdef012'
      ),
      makeSeedPatch(
        'sx-mhp-dll',
        'MHPClient.dll',
        'library',
        '1.04.22',
        true,
        'MHP_ANTICHEAT_SX_CRC_GUARD',
        '4c8e2a6f0b9d1357e9a1c3e5f7091b3d5f7a9c1e3b5d7f90123456789abcdef0'
      ),
      makeSeedPatch(
        'sx-item-bmd',
        'Data/Local/Eng/Item_eng.bmd',
        'data',
        '1.04.22',
        true,
        'MU_BMD_ITEM_TABLE_SX_MASTERY_SETS_V10422',
        '9a2c4e6f80123456789abcdef0123456789abcdef0123456789abcdef0123456'
      ),
      makeSeedPatch(
        'sx-text-bmd',
        'Data/Local/Eng/Text_eng.bmd',
        'data',
        '1.04.22',
        false,
        'MU_BMD_LOCALIZATION_SX_ENG_V10422',
        '7b5d3f1a9c8e7d6c5b4a3f2e1d0c9b8a7f6e5d4c3b2a19081726354453627180'
      ),
      makeSeedPatch(
        'sx-launcher-exe',
        'Launcher.exe',
        'launcher',
        '2.4.0',
        true,
        'AETHELGARD_HEXTECH_LAUNCHER_SELF_UPDATE_V240',
        '3e5a7c9d1b3f5a7c9e1d3b5f7a9c1e3d5b7f9a1c3e5d7b9f1a3c5e7d9b1f3a5c'
      ),
      makeSeedPatch(
        'sx-version-dat',
        'Data/launcher/version.dat',
        'launcher',
        '1.04.22',
        true,
        'Version=1.04.22\nServerId=srv-seasonx',
        '4a1c8e2d9b7f5031c8e2d9b7f50314a1c8e2d9b7f50314a1c8e2d9b7f50314a1'
      ),
      makeSeedPatch(
        'sx-asset-hero',
        'Data/launcher/assets/hero_seasonx.jpg',
        'launcher',
        '2.4.0',
        false,
        'ASSET_HERO_SEASONX_BACKDROP',
        '5b2d9f3e0c8a6142d9f3e0c8a61425b2d9f3e0c8a61425b2d9f3e0c8a61425b2'
      ),
    ],
    news: [
      {
        id: 'sx-news-1',
        title: 'Season X Patch 1.04.22: Blood Angel & Apocalypse Socket Balancing',
        category: 'Patch Notes',
        summary:
          'Refined Dark Wizard AoE cooldown scaling, balanced Blood Angel mastery sets, and reinforced anti-cheat guard.',
        content: `Maintainers applied build v1.04.22 across all Season X channels (SeasonX-1 Non-PVP, SeasonX-PVP, and Loren-Siege). Restart Launcher.exe so AutoUpdate downloads the updated Item_eng.bmd and Main.dll files before connecting.

Balance & Mastery Updates:
- Dark Wizard: Reduced Meteor Strike & Evil Spirit AoE global recovery by 120ms at 18,000+ Agility breakpoints to match Rune Wizard clear speeds.
- Blood Angel & Dark Angel Sets: Normalized mastery stamina bonus on ancient pieces (+8% Boss Damage -> +6% Boss Damage, +10% PvP Defense Rate).
- Apocalypse Weapons: Adjusted socket bonus probability when slotting Fire (Level) and Lightning (Excellent) Seeds.

Client & Security Hardening:
- Upgraded MHPClient.dll hook verification and mutex enforcement (WZ_MU_AETHELGARD_SX).
- Fixed rare DirectX windowed borderless alt-tab flicker when running at 144 FPS or Uncapped frame pacing.`,
        publishedAt: '2026-11-12',
      },
      {
        id: 'sx-news-2',
        title: 'Castle Siege Registration Open for Sunday 20:00 UTC',
        category: 'Event',
        summary:
          'Guild Masters with 200+ members may submit Sign of Lord seals at Lorencia Guards before Saturday midnight.',
        content: `Castle Siege preparation for the weekly Aethelgard Season X cycle is officially underway on Loren-Siege (SubCode 19). Make sure your alliance roster is locked before registration closes.

Siege Schedule Overview:
- Registration Period: Active now until Saturday 23:59 UTC via Guardsman NPC outside Valley of Loren.
- Sign of Lord Submission: Top 3 defending/challenging alliances by registered Sign of Lord count earn attacking slots.
- Live Battle Window: Sunday 20:00 UTC (120 minutes continuous siege warfare).

Rewards & Castle Owner Benefits:
- Senior Mix & Lord Mix access enabled inside Land of Trials for the victorious alliance.
- Custom 20% Chaos Goblin Ruud bonus and exclusive Senior Castle Guard drops unlocked throughout the week.`,
        publishedAt: '2026-11-11',
      },
      {
        id: 'sx-news-3',
        title: 'Discord Live Chat Bridge & Multi-Realm Launcher Ready',
        category: 'Notice',
        summary:
          'Speak directly with in-game parties and Discord #global-chat from the Launcher Chat tab.',
        content: `Launcher v2.4.0 introduces bidirectional synchronization between our #seasonx-global Discord channel and the in-launcher Lobby Chat module.

How to Connect & Customize Your Profile:
- Open the Chat tab or click Lobby Chat in the sidebar to filter by Global, Trade, Guild, or Discord channels.
- Click your Character Crest in the top-right rail (or inside the Chat compose bar) to pick any of the 16 MuOnline classes from Season 1 through Season 22 and set your Commander Display Name.
- Portable Multi-Server Builds: Each server maintains its own isolated client directory and config.ini / Settings.ini graphics presets automatically.`,
        publishedAt: '2026-11-09',
      },
    ],
    events: [
      { id: 'sx-ev-1', name: 'Blood Castle', intervalMinutes: 120, offsetMinutes: 15, mapName: 'Devias Church' },
      { id: 'sx-ev-2', name: 'Devil Square', intervalMinutes: 180, offsetMinutes: 45, mapName: 'Noria Portal' },
      { id: 'sx-ev-3', name: 'Chaos Castle', intervalMinutes: 240, offsetMinutes: 30, mapName: 'Lorencia Ring' },
      { id: 'sx-ev-4', name: 'Castle Siege', intervalMinutes: 10080, offsetMinutes: 1200, mapName: 'Valley of Loren' },
    ],
    realms: [
      { id: 'sx-r1', name: 'SeasonX-1', subCode: 0, type: 'Non-PVP', online: true, playersOnline: 218, maxPlayers: 400 },
      { id: 'sx-r2', name: 'SeasonX-PVP', subCode: 1, type: 'PVP', online: true, playersOnline: 164, maxPlayers: 350 },
      { id: 'sx-r3', name: 'Loren-Siege', subCode: 19, type: 'Castle Siege', online: true, playersOnline: 42, maxPlayers: 500 },
    ],
    rootConfigIni: createDefaultRootConfigIni(),
    clientConfigFormat: 'config_ini_v4',
    settingsIni: createDefaultSettingsIni(),
    castleSiege: createDefaultCastleSiegeConfig({
      defaultDayOfWeek: 0,
      defaultStartHour: 20,
      defaultStartMinute: 0,
      siegeDurationMinutes: 120,
    }),
    discord: {
      enabled: true,
      inviteUrl: 'https://discord.gg/aethelgardmu',
      guildId: '112233445566778899',
      channelName: '#seasonx-global',
      webhookUrl: '',
      bridgeChatToDiscord: true,
      richPresenceEnabled: true,
    },
    chatMessages: makeSeedChat('srv-seasonx', [
      {
        id: 'sx-c1',
        author: 'GM_Kundun',
        role: 'gm',
        channel: 'Global',
        characterClassId: 'white-wizard',
        characterClass: 'White Wizard',
        text: 'Welcome to Season X! Double Jewel of Bless drop active in Kanturu Ruins.',
        timestamp: '2026-11-13T17:12:00.000Z',
        source: 'ingame',
      },
      {
        id: 'sx-c2',
        author: 'DarkViper',
        role: 'discord',
        channel: 'Discord',
        characterClassId: 'magic-gladiator',
        characterClass: 'Discord',
        text: 'Anyone hosting a Blood Castle 8 party on SeasonX-1? Need EE + Soul Master.',
        timestamp: '2026-11-13T17:18:00.000Z',
        source: 'discord',
      },
      {
        id: 'sx-c3',
        author: 'AureliaELF',
        role: 'player',
        channel: 'Global',
        characterClassId: 'fairy-elf',
        characterClass: 'Fairy Elf',
        text: 'Buffing at Lorencia fountain for the next 10 minutes before Devil Square.',
        timestamp: '2026-11-13T17:24:00.000Z',
        source: 'ingame',
      },
      {
        id: 'sx-c4',
        author: 'KaelenBK',
        role: 'player',
        channel: 'Trade',
        characterClassId: 'dark-knight',
        characterClass: 'Dark Knight',
        text: 'WTT +13 Dragon Knight Helm Luck+DD for 45 Bless or Ruud.',
        timestamp: '2026-11-13T17:31:00.000Z',
        source: 'ingame',
      },
      {
        id: 'sx-c5',
        author: 'ValkyrieGuild',
        role: 'guild',
        channel: 'Guild',
        characterClassId: 'grow-lancer',
        characterClass: 'Grow Lancer',
        text: 'Castle Siege Sign of Lord turn-ins start tonight at 20:00 server time.',
        timestamp: '2026-11-13T17:40:00.000Z',
        source: 'launcher',
      },
      {
        id: 'sx-c6',
        author: 'MorgathSM',
        role: 'discord',
        channel: 'Discord',
        characterClassId: 'dark-wizard',
        characterClass: 'Discord',
        text: 'Just downloaded the client, logging onto SeasonX-PVP now!',
        timestamp: '2026-11-13T17:46:00.000Z',
        source: 'discord',
      },
    ]),
  };

  const classic99bRootCfg = applyGraphicsPreset(createDefaultRootConfigIni(), 0);
  classic99bRootCfg.graphics.NewEngine = 0;
  classic99bRootCfg.graphics.FpsTarget = 30;
  classic99bRootCfg.graphics.FpsLimitMode = 30;

  const classic99b: ServerProfile = {
    id: 'srv-99b',
    shortCode: '99b',
    cardColor: 'indigo',
    heroImageUrl: '/src/assets/images/mu_classic_99b_hero_1794594850590.jpg',
    heroAssetName: 'hero_99b.jpg',
    defaultInstallDir: 'C:\\Games\\AethelgardMU\\Classic99b',
    installedByDefault: false,
    fullClientZip: {
      packageName: 'Lorencia-99b-FullClient.zip',
      archiveUrl: '',
      clientArchiveVersion: '0.99.62',
      displayArchiveSize: '214 MB',
      displayExtractedSize: '390 MB',
      includesConfigIni: true,
      includesMainExe: true,
    },
    config: {
      serverName: 'Lorencia Classic 99b',
      seasonLabel: 'Version 0.99b+',
      expRate: '15x Hardcore',
      dropRate: '25%',
      clientVersion: '0.99.62',
      minLauncherVersion: '2.4.0',
      connectServerHost: 'cs-99b.aethelgardmu.net',
      connectServerPort: 44406,
      launcherWebHost: '',
      launcherWebPort: 443,
      launcherWebProtocol: 'https',
      launcherWebBasePath: '',
      webServerMode: 'node',
      launcherAssetsDir: 'Data/launcher',
      updateBaseUrl: '',
      websiteUrl: 'https://99b.aethelgardmu.net',
      discordUrl: 'https://discord.gg/aethelgardmu',
      registerUrl: 'https://99b.aethelgardmu.net/register',
      storeUrl: 'https://99b.aethelgardmu.net/store',
      rankingsUrl: 'https://99b.aethelgardmu.net/rankings',
      maintenanceMode: false,
      maintenanceMessage: 'Lorencia 99b maintenance window.',
    },
    mainExe: {
      executableName: 'main.exe',
      requiredParentProcess: 'Launcher.exe',
      enforceParentCheck: true,
      cliTemplate: 'connect /u{HOST} /p{PORT} /t{TOKEN}',
      mutexName: 'WZ_MU_CLASSIC_99B',
      enforceMutex: true,
      requireAdmin: true,
      enforceWorkingDir: true,
      registryPath: 'HKEY_CURRENT_USER\\Software\\Webzen\\Mu\\Config',
      writeRegistryOnLaunch: true,
      requireLaunchToken: true,
      maxMultiClient: 2,
      antiCheatDll: 'MHPClient99b.dll',
      verifyCriticalDlls: true,
      customMainDll: 'Main99b.dll',
      targetArchitecture: 'x86-universal',
      dpiAwareness: 'system',
      windowsCompatLayer: 'WIN7RTM',
      forceTls12Legacy: true,
      registry32BitView: true,
    },
    patches: [
      makeSeedPatch(
        '99b-main-exe',
        'main.exe',
        'executable',
        '0.99.62',
        true,
        'MZ_WEBZEN_CLASSIC_099B_MAIN_EXE_BUILD_09962',
        'a1b2c3d4e5f60718293a4b5c6d7e8f90a1b2c3d4e5f60718293a4b5c6d7e8f90'
      ),
      makeSeedPatch(
        '99b-main-dll',
        'Main99b.dll',
        'library',
        '0.99.62',
        true,
        'CLASSIC_99B_MAIN_DLL_CAMERA_GLOW_V62',
        'b2c3d4e5f60718293a4b5c6d7e8f90a1b2c3d4e5f60718293a4b5c6d7e8f90a1'
      ),
      makeSeedPatch(
        '99b-mhp-dll',
        'MHPClient99b.dll',
        'library',
        '0.99.62',
        true,
        'MHP_99B_ANTICHEAT_MODULE',
        'c3d4e5f60718293a4b5c6d7e8f90a1b2c3d4e5f60718293a4b5c6d7e8f90a1b2'
      ),
      makeSeedPatch(
        '99b-item-bmd',
        'Data/Local/Item.bmd',
        'data',
        '0.99.62',
        true,
        'MU_99B_CLASSIC_ITEM_BMD_NO_SOCKETS',
        'd4e5f60718293a4b5c6d7e8f90a1b2c3d4e5f60718293a4b5c6d7e8f90a1b2c3'
      ),
      makeSeedPatch(
        '99b-version-dat',
        'Data/launcher/version.dat',
        'launcher',
        '0.99.62',
        true,
        'Version=0.99.62\nServerId=srv-99b',
        'e5f60718293a4b5c6d7e8f90a1b2c3d4e5f60718293a4b5c6d7e8f90a1b2c3d4'
      ),
    ],
    news: [
      {
        id: '99b-news-1',
        title: 'Classic 99b+ Nostalgia Server: Pure 3-Class Meta & +11 Glow',
        category: 'Notice',
        summary:
          'Install the lightweight 214 MB full client directly into its own folder alongside your Season X installation.',
        content: `Relive classic early-2000s MU gameplay without bloated cash shops or Overpowered sockets. Lorencia Classic 99b stays faithful to Version 0.99b+ rules.

Server Rates & Progression:
- Experience: 15x Hardcore dynamic scaling (no Reset stat inflation past 32,767).
- Drop Rate: 25% — Jewel of Bless, Soul, and Chaos maintain real player-driven Bar Lorencia trade value.
- Max Item Enhancement: +11 +16 Option with classic high-contrast +11 armor radiance.

One-Click Side-by-Side Installation:
- Select Lorencia Classic 99b and click INSTALL .ZIP in the bottom Launch Pod to stream and unpack the complete client cleanly into its own isolated directory.`,
        publishedAt: '2026-11-11',
      },
      {
        id: '99b-news-2',
        title: 'Patch 0.99.62: Stadium Spot Respawn & Chaos Mix Rate Polish',
        category: 'Patch Notes',
        summary:
          'Balanced Arena/Stadium monster density and verified Win7-Win11 DirectX compatibility.',
        content: `A maintenance update for Classic 99b+ focused on smoother leveling progression in Tarkan, Icarus, and Stadium Arenas.

Key Changes in v0.99.62:
- Adjusted Stadium corner cage respawn timers from 14s to 10s so full 5-member parties stay synchronized.
- Verified Chaos Machine Mix display percentages match actual server-side probabilities for Wings Level 1 & +10/+11 upgrades.
- Applied Windows 10/11 DPI scaling compatibility inside main.exe so 1024x768 and 1280x1024 windowed modes remain razor sharp.`,
        publishedAt: '2026-11-08',
      },
    ],
    events: [
      { id: '99b-ev-1', name: 'Blood Castle +6', intervalMinutes: 60, offsetMinutes: 0, mapName: 'Devias Church' },
      { id: '99b-ev-2', name: 'Devil Square +4', intervalMinutes: 120, offsetMinutes: 30, mapName: 'Noria Portal' },
      { id: '99b-ev-3', name: 'Golden Invasion', intervalMinutes: 180, offsetMinutes: 10, mapName: 'Lorencia / Noria' },
    ],
    realms: [
      { id: '99b-r1', name: 'Classic-1', subCode: 0, type: 'PVP', online: true, playersOnline: 192, maxPlayers: 250 },
      { id: '99b-r2', name: 'Classic-VIP', subCode: 1, type: 'Non-PVP', online: true, playersOnline: 84, maxPlayers: 150 },
    ],
    rootConfigIni: classic99bRootCfg,
    clientConfigFormat: 'config_ini_v4',
    settingsIni: createDefaultSettingsIni(),
    castleSiege: createDefaultCastleSiegeConfig({
      defaultDayOfWeek: 0,
      defaultStartHour: 19,
      defaultStartMinute: 0,
      siegeDurationMinutes: 90,
    }),
    discord: {
      enabled: true,
      inviteUrl: 'https://discord.gg/aethelgardmu',
      guildId: '112233445566778899',
      channelName: '#classic-99b',
      webhookUrl: '',
      bridgeChatToDiscord: true,
      richPresenceEnabled: true,
    },
    chatMessages: makeSeedChat('srv-99b', [
      {
        id: '99b-c1',
        author: 'OldSchoolGM',
        role: 'gm',
        channel: 'Global',
        characterClassId: 'dark-lord',
        characterClass: 'Dark Lord',
        text: 'Golden Tantallos invading Tarkan in 15 minutes!',
        timestamp: '2026-11-13T17:10:00.000Z',
        source: 'ingame',
      },
      {
        id: '99b-c2',
        author: 'SorenDK',
        role: 'player',
        channel: 'Trade',
        characterClassId: 'dark-knight',
        characterClass: 'Dark Knight',
        text: 'B> Black Dragon Armor +9+L+12 at Lorencia Bar.',
        timestamp: '2026-11-13T17:22:00.000Z',
        source: 'ingame',
      },
      {
        id: '99b-c3',
        author: 'NoriaElf',
        role: 'discord',
        channel: 'Discord',
        characterClassId: 'fairy-elf',
        characterClass: 'Discord',
        text: 'Need 1 Soul Master for Stadium spot 3, full party bonus!',
        timestamp: '2026-11-13T17:35:00.000Z',
        source: 'discord',
      },
    ]),
  };

  const season6RootCfg = applyGraphicsPreset(createDefaultRootConfigIni(), 3);

  const season6: ServerProfile = {
    id: 'srv-season6',
    shortCode: 'S6E3',
    cardColor: 'gold',
    heroImageUrl: '/src/assets/images/mu_season6_hero_1794594850943.jpg',
    heroAssetName: 'hero_s6.jpg',
    defaultInstallDir: 'C:\\Games\\AethelgardMU\\Season6Ep3',
    installedByDefault: false,
    fullClientZip: {
      packageName: 'Valhalla-S6Ep3-FullClient.zip',
      archiveUrl: '',
      clientArchiveVersion: '1.03.52',
      displayArchiveSize: '745 MB',
      displayExtractedSize: '1.12 GB',
      includesConfigIni: true,
      includesMainExe: true,
    },
    config: {
      serverName: 'Valhalla Season 6 Ep 3',
      seasonLabel: 'Season 6 · Ep 3',
      expRate: '500x Fast PVP',
      dropRate: '60%',
      clientVersion: '1.03.52',
      minLauncherVersion: '2.4.0',
      connectServerHost: 'cs-s6.aethelgardmu.net',
      connectServerPort: 44407,
      launcherWebHost: '',
      launcherWebPort: 443,
      launcherWebProtocol: 'https',
      launcherWebBasePath: '',
      webServerMode: 'node',
      launcherAssetsDir: 'Data/launcher',
      updateBaseUrl: '',
      websiteUrl: 'https://s6.aethelgardmu.net',
      discordUrl: 'https://discord.gg/aethelgardmu',
      registerUrl: 'https://s6.aethelgardmu.net/register',
      storeUrl: 'https://s6.aethelgardmu.net/store',
      rankingsUrl: 'https://s6.aethelgardmu.net/rankings',
      maintenanceMode: false,
      maintenanceMessage: 'Season 6 Ep 3 maintenance.',
    },
    mainExe: {
      executableName: 'main.exe',
      requiredParentProcess: 'Launcher.exe',
      enforceParentCheck: true,
      cliTemplate: 'connect /u{HOST} /p{PORT} /t{TOKEN}',
      mutexName: 'WZ_MU_VALHALLA_S6E3',
      enforceMutex: true,
      requireAdmin: true,
      enforceWorkingDir: true,
      registryPath: 'HKEY_CURRENT_USER\\Software\\Webzen\\Mu\\Config',
      writeRegistryOnLaunch: true,
      requireLaunchToken: true,
      maxMultiClient: 4,
      antiCheatDll: 'MHPClient.dll',
      verifyCriticalDlls: true,
      customMainDll: 'Main.dll',
      targetArchitecture: 'x86-universal',
      dpiAwareness: 'perMonitorV2',
      windowsCompatLayer: 'none',
      forceTls12Legacy: true,
      registry32BitView: true,
    },
    patches: [
      makeSeedPatch(
        's6-main-exe',
        'main.exe',
        'executable',
        '1.03.52',
        true,
        'MZ_WEBZEN_S6E3_MAIN_EXE_BUILD_10352',
        '11223344556677889900aabbccddeeff11223344556677889900aabbccddeeff'
      ),
      makeSeedPatch(
        's6-main-dll',
        'Main.dll',
        'library',
        '1.03.52',
        true,
        'VALHALLA_S6E3_MAIN_DLL_CUSTOM_WINGS',
        '223344556677889900aabbccddeeff11223344556677889900aabbccddeeff11'
      ),
      makeSeedPatch(
        's6-item-bmd',
        'Data/Local/Eng/Item_eng.bmd',
        'data',
        '1.03.52',
        true,
        'MU_S6E3_ITEM_BMD_ENG',
        '3344556677889900aabbccddeeff11223344556677889900aabbccddeeff1122'
      ),
      makeSeedPatch(
        's6-version-dat',
        'Data/launcher/version.dat',
        'launcher',
        '1.03.52',
        true,
        'Version=1.03.52\nServerId=srv-season6',
        '44556677889900aabbccddeeff11223344556677889900aabbccddeeff112233'
      ),
    ],
    news: [
      {
        id: 's6-news-1',
        title: 'Valhalla S6 Ep3: Crywolf Fortress & Kanturu Maya Boss',
        category: 'Event',
        summary:
          'Download the full 745 MB Season 6 Ep3 client and dive straight into Rage Fighter & Summoner arenas.',
        content: `Valhalla Season 6 Ep 3 brings fast 500x PvP progression with full support for custom Wings, Rage Fighter, and Summoner builds.

Featured End-Game Boss Encounters:
- Crywolf Fortress Defense: Form Elf Altar parties every 6 hours to defend the wolf statue and earn Exc/Ancient Jewels.
- Kanturu Maya & Nightmare Boss: Unlock the Refining Tower (Jewel of Harmony gemstone purification) after clearing Nightmare hands.
- Weekend Castle Siege on Valhalla-Castle every Saturday at 21:00 UTC.`,
        publishedAt: '2026-11-10',
      },
    ],
    events: [
      { id: 's6-ev-1', name: 'Crywolf Fortress', intervalMinutes: 360, offsetMinutes: 60, mapName: 'Crywolf' },
      { id: 's6-ev-2', name: 'Kanturu Maya', intervalMinutes: 480, offsetMinutes: 120, mapName: 'Kanturu Relics' },
    ],
    realms: [
      { id: 's6-r1', name: 'Valhalla-PVP', subCode: 0, type: 'PVP', online: true, playersOnline: 148, maxPlayers: 400 },
      { id: 's6-r2', name: 'Valhalla-Castle', subCode: 19, type: 'Castle Siege', online: true, playersOnline: 38, maxPlayers: 400 },
    ],
    rootConfigIni: season6RootCfg,
    clientConfigFormat: 'settings_ini_s6',
    settingsIni: createDefaultSettingsIni(),
    castleSiege: createDefaultCastleSiegeConfig({
      defaultDayOfWeek: 6,
      defaultStartHour: 21,
      defaultStartMinute: 0,
      siegeDurationMinutes: 120,
    }),
    discord: {
      enabled: true,
      inviteUrl: 'https://discord.gg/aethelgardmu',
      guildId: '112233445566778899',
      channelName: '#valhalla-s6',
      webhookUrl: '',
      bridgeChatToDiscord: true,
      richPresenceEnabled: true,
    },
    chatMessages: makeSeedChat('srv-season6', [
      {
        id: 's6-c1',
        author: 'ValhallaGM',
        role: 'gm',
        channel: 'Global',
        characterClassId: 'white-wizard',
        characterClass: 'White Wizard',
        text: 'Crywolf Fortress Balgass raid begins in 45 minutes!',
        timestamp: '2026-11-13T17:15:00.000Z',
        source: 'ingame',
      },
      {
        id: 's6-c2',
        author: 'RageFury',
        role: 'player',
        channel: 'Global',
        characterClassId: 'rage-fighter',
        characterClass: 'Rage Fighter',
        text: 'LFG Kanturu Relics boss run, 18k agi RF ready.',
        timestamp: '2026-11-13T17:38:00.000Z',
        source: 'ingame',
      },
    ]),
  };

  return {
    networkName: 'Aethelgard MU Network',
    activeServerId: 'srv-seasonx',
    servers: [seasonX, classic99b, season6],
  };
}
