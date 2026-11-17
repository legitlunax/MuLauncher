import type { MuClassId } from './muClasses';
import type { RootConfigIni } from './rootConfigIni';
import type { ClientConfigFormat, SettingsIniConfig } from './settingsIni';
import type { CastleSiegeConfig } from './castleSiege';

export type ResolutionPreset =
  | '640x480'
  | '800x600'
  | '1024x768'
  | '1280x1024'
  | '1366x768'
  | '1600x900'
  | '1920x1080'
  | '2560x1440'
  | '3840x2160';

export type ClientLanguage = 'Eng' | 'Por' | 'Spn' | 'Chs' | 'Kor' | 'Vtm';

export type PatchCategory = 'executable' | 'library' | 'data' | 'launcher';

export type ChatChannel = 'Global' | 'Trade' | 'Guild' | 'Discord';

export type ChatRole = 'player' | 'gm' | 'discord' | 'guild';

export type ChatDeliveryStatus = 'sending' | 'verified' | 'failed';

export interface ChatMessage {
  id: string;
  serverId: string;
  author: string;
  role: ChatRole;
  channel: ChatChannel;
  characterClassId?: MuClassId;
  characterClass?: string;
  text: string;
  timestamp: string;
  source: 'launcher' | 'ingame' | 'discord';
  verifiedByServer?: boolean;
  deliveryStatus?: ChatDeliveryStatus;
  clientMessageId?: string;
}

export interface DiscordConfig {
  enabled: boolean;
  inviteUrl: string;
  guildId: string;
  channelName: string;
  webhookUrl: string;
  bridgeChatToDiscord: boolean;
  richPresenceEnabled: boolean;
}

export interface ServerConfig {
  serverName: string;
  seasonLabel: string;
  expRate: string;
  dropRate: string;
  clientVersion: string;
  minLauncherVersion: string;
  connectServerHost: string;
  connectServerPort: number;
  launcherWebHost: string;
  launcherWebPort: number;
  launcherWebProtocol: 'http' | 'https';
  launcherWebBasePath?: string;
  webServerMode?: 'node' | 'xampp';
  launcherAssetsDir: string;
  updateBaseUrl: string;
  websiteUrl: string;
  discordUrl: string;
  registerUrl?: string;
  storeUrl?: string;
  rankingsUrl?: string;
  maintenanceMode: boolean;
  maintenanceMessage: string;
}

export interface MainExeRequirements {
  executableName: string;
  requiredParentProcess: string;
  enforceParentCheck: boolean;
  cliTemplate: string;
  mutexName: string;
  enforceMutex: boolean;
  requireAdmin: boolean;
  enforceWorkingDir: boolean;
  registryPath: string;
  writeRegistryOnLaunch: boolean;
  requireLaunchToken: boolean;
  maxMultiClient: number;
  antiCheatDll: string;
  verifyCriticalDlls: boolean;
  customMainDll: string;
  targetArchitecture: 'x86-universal' | 'net8-x86' | 'net8-x64';
  dpiAwareness: 'system' | 'perMonitorV2' | 'unaware';
  windowsCompatLayer: 'none' | 'WIN7RTM' | 'WIN8RTM';
  forceTls12Legacy: boolean;
  registry32BitView: boolean;
}

export interface FullClientZipPackage {
  packageName: string;
  archiveUrl: string;
  clientArchiveVersion: string;
  displayArchiveSize: string;
  displayExtractedSize: string;
  includesConfigIni: boolean;
  includesMainExe: boolean;
  uploadedFileName?: string;
  uploadedSizeBytes?: number;
  uploadedCrc32?: string;
  uploadedSha256?: string;
  uploadedAt?: string;
}

export interface PatchEntry {
  id: string;
  relativePath: string;
  category: PatchCategory;
  version: string;
  sizeBytes: number;
  crc32: string;
  sha256: string;
  required: boolean;
  updatedAt: string;
  content?: string;
  source?: 'seed' | 'manual' | 'disk';
}

export interface LauncherUpdateInfo {
  version: string;
  executableName: string;
  sizeBytes: number;
  crc32: string;
  sha256: string;
  releaseNotes: string;
  updatedAt: string;
  hasDiskBinary: boolean;
  source: 'disk' | 'kit';
}

export interface NewsItem {
  id: string;
  title: string;
  category: 'Patch Notes' | 'Event' | 'Notice';
  summary: string;
  content?: string;
  publishedAt: string;
}

export interface EventScheduleItem {
  id: string;
  name: string;
  intervalMinutes: number;
  offsetMinutes: number;
  mapName: string;
}

export interface ServerRealm {
  id: string;
  name: string;
  subCode: number;
  type: 'Non-PVP' | 'PVP' | 'Castle Siege';
  online: boolean;
  playersOnline: number;
  maxPlayers: number;
}

export interface ServerProfile {
  id: string;
  shortCode: string;
  cardColor?: string;
  heroImageUrl: string;
  heroAssetName: string;
  defaultInstallDir: string;
  installedByDefault: boolean;
  fullClientZip: FullClientZipPackage;
  config: ServerConfig;
  mainExe: MainExeRequirements;
  patches: PatchEntry[];
  news: NewsItem[];
  events: EventScheduleItem[];
  realms: ServerRealm[];
  rootConfigIni: RootConfigIni;
  clientConfigFormat?: ClientConfigFormat;
  settingsIni?: SettingsIniConfig;
  castleSiege?: CastleSiegeConfig;
  discord: DiscordConfig;
  chatMessages: ChatMessage[];
}

export interface ClientOptions {
  resolution: ResolutionPreset;
  windowMode: boolean;
  colorDepth: 16 | 32;
  soundEnabled: boolean;
  musicEnabled: boolean;
  volumeLevel: number;
  language: ClientLanguage;
  rememberAccount: string;
  characterClassId?: MuClassId;
}

export interface RegistryWriteEntry {
  keyPath: string;
  valueName: string;
  valueType: 'REG_DWORD' | 'REG_SZ';
  value: number | string;
}

export interface PreflightCheckStep {
  id: string;
  label: string;
  passed: boolean;
  detail: string;
}

export interface LaunchHandshakeResponse {
  allowed: boolean;
  serverId?: string;
  serverName?: string;
  reason?: string;
  launchToken?: string;
  commandLine: string;
  executablePath: string;
  workingDirectory: string;
  mutexName: string;
  uacElevation: 'requireAdministrator' | 'asInvoker';
  registryWrites: RegistryWriteEntry[];
  rootConfigSummary?: {
    path: string;
    configFileName?: string;
    detectedConfigVersion?: string;
    presetLabel: string;
    fpsTarget: number;
    newEngine: boolean;
    borderless: boolean;
    languageCode: string;
  };
  checks: PreflightCheckStep[];
  issuedAt: string;
}

export interface AutoUpdateManifest {
  serverId: string;
  serverName: string;
  shortCode: string;
  clientVersion: string;
  minLauncherVersion: string;
  maintenanceMode: boolean;
  maintenanceMessage: string;
  connectServerHost: string;
  connectServerPort: number;
  updateBaseUrl: string;
  clientZipUrl: string;
  mainExe: MainExeRequirements;
  files: PatchEntry[];
  generatedAt: string;
}

export interface WebServerState {
  networkName: string;
  activeServerId: string;
  servers: ServerProfile[];
  launcherUpdate?: LauncherUpdateInfo;
}

export type LocalFileMap = Record<string, { crc32: string; sizeBytes: number }>;

export interface ClientInstallRecord {
  installed: boolean;
  installDir: string;
  installedAt?: string;
  archiveFileName?: string;
  extractedFilesCount?: number;
}

export interface ConnectServerProbeResult {
  host: string;
  port: number;
  online: boolean;
  latencyMs: number | null;
  error?: string;
  checkedAt: string;
}

export interface ServerLiveStatus {
  serverId: string;
  serverName: string;
  shortCode: string;
  maintenanceMode: boolean;
  online: boolean;
  playersOnline: number;
  maxPlayers: number;
  connectServer: ConnectServerProbeResult;
  realms: ServerRealm[];
}

