import { normalizeCrc32 } from './crc32';
import { DEFAULT_MU_CLASS_ID } from './muClasses';
import type {
  ClientOptions,
  LocalFileMap,
  MainExeRequirements,
  PatchEntry,
  PreflightCheckStep,
  RegistryWriteEntry,
  ResolutionPreset,
  ServerConfig,
  WebServerState,
} from './types';

export const RESOLUTION_PRESETS: Record<
  ResolutionPreset,
  { index: number; width: number; height: number; label: string }
> = {
  '640x480': { index: 0, width: 640, height: 480, label: '640 x 480 (Legacy Safe)' },
  '800x600': { index: 1, width: 800, height: 600, label: '800 x 600 (4:3 Classic)' },
  '1024x768': { index: 2, width: 1024, height: 768, label: '1024 x 768 (4:3)' },
  '1280x1024': { index: 3, width: 1280, height: 1024, label: '1280 x 1024 (5:4)' },
  '1366x768': { index: 4, width: 1366, height: 768, label: '1366 x 768 (16:9)' },
  '1600x900': { index: 5, width: 1600, height: 900, label: '1600 x 900 (16:9 HD+)' },
  '1920x1080': { index: 6, width: 1920, height: 1080, label: '1920 x 1080 (16:9 FHD)' },
  '2560x1440': { index: 7, width: 2560, height: 1440, label: '2560 x 1440 (16:9 QHD)' },
  '3840x2160': { index: 8, width: 3840, height: 2160, label: '3840 x 2160 (16:9 4K UHD)' },
};

export const DEFAULT_CLIENT_OPTIONS: ClientOptions = {
  resolution: '1920x1080',
  windowMode: true,
  colorDepth: 32,
  soundEnabled: true,
  musicEnabled: true,
  volumeLevel: 7,
  language: 'Eng',
  rememberAccount: '',
  characterClassId: DEFAULT_MU_CLASS_ID,
};

export const WEBZEN_MU_REGISTRY_PATH = 'HKEY_CURRENT_USER\\Software\\Webzen\\Mu\\Config';
export const WEBZEN_MU2_REGISTRY_PATH = 'HKEY_CURRENT_USER\\Software\\Webzen\\Mu2\\Config';

export function resolveWebzenRegistryKeys(req?: Pick<MainExeRequirements, 'registryPath'>): string[] {
  const keys: string[] = [];
  const addUnique = (candidate: string) => {
    const trimmed = candidate.trim();
    if (!trimmed) return;
    if (!keys.some((k) => k.toLowerCase() === trimmed.toLowerCase())) {
      keys.push(trimmed);
    }
  };
  if (req?.registryPath) addUnique(req.registryPath);
  addUnique(WEBZEN_MU_REGISTRY_PATH);
  addUnique(WEBZEN_MU2_REGISTRY_PATH);
  return keys;
}

export function buildMainExeCliArgs(
  req: MainExeRequirements,
  config: ServerConfig,
  options: { launchToken?: string; language?: string; accountId?: string } = {}
): string {
  const token = options.launchToken ?? 'PENDING_HANDSHAKE_TOKEN';
  const lang = options.language ?? 'Eng';
  const account = options.accountId ?? '';

  return req.cliTemplate
    .replaceAll('{HOST}', config.connectServerHost)
    .replaceAll('{PORT}', String(config.connectServerPort))
    .replaceAll('{TOKEN}', token)
    .replaceAll('{LANG}', lang)
    .replaceAll('{ACCOUNT}', account)
    .trim();
}

export function buildRegistryEntries(
  req: MainExeRequirements,
  clientOpts: ClientOptions
): RegistryWriteEntry[] {
  const preset = RESOLUTION_PRESETS[clientOpts.resolution] ?? RESOLUTION_PRESETS['1920x1080'];
  const keyPaths = resolveWebzenRegistryKeys(req);
  const volume = Math.min(10, Math.max(0, Math.round(clientOpts.volumeLevel)));

  const entries: RegistryWriteEntry[] = [];
  for (const keyPath of keyPaths) {
    entries.push(
      { keyPath, valueName: 'Resolution', valueType: 'REG_DWORD', value: preset.index },
      { keyPath, valueName: 'ResolutionWidth', valueType: 'REG_DWORD', value: preset.width },
      { keyPath, valueName: 'ResolutionHeight', valueType: 'REG_DWORD', value: preset.height },
      { keyPath, valueName: 'WindowMode', valueType: 'REG_DWORD', value: clientOpts.windowMode ? 1 : 0 },
      { keyPath, valueName: 'ColorDepth', valueType: 'REG_DWORD', value: clientOpts.colorDepth === 32 ? 1 : 0 },
      { keyPath, valueName: 'SoundOnOFF', valueType: 'REG_DWORD', value: clientOpts.soundEnabled ? 1 : 0 },
      { keyPath, valueName: 'MusicOnOFF', valueType: 'REG_DWORD', value: clientOpts.musicEnabled ? 1 : 0 },
      { keyPath, valueName: 'VolumeLevel', valueType: 'REG_DWORD', value: volume },
      { keyPath, valueName: 'LangSelection', valueType: 'REG_SZ', value: clientOpts.language },
      { keyPath, valueName: 'ID', valueType: 'REG_SZ', value: clientOpts.rememberAccount }
    );
  }

  const layerFlags: string[] = [];
  if (req.dpiAwareness !== 'unaware') layerFlags.push('HIGHDPIAWARE');
  if (req.windowsCompatLayer && req.windowsCompatLayer !== 'none') {
    layerFlags.push(req.windowsCompatLayer);
  }
  if (req.requireAdmin) layerFlags.push('RUNASADMIN');

  if (layerFlags.length > 0) {
    entries.push({
      keyPath: 'HKEY_CURRENT_USER\\Software\\Microsoft\\Windows NT\\CurrentVersion\\AppCompatFlags\\Layers',
      valueName: req.executableName || 'main.exe',
      valueType: 'REG_SZ',
      value: `~ ${layerFlags.join(' ')}`,
    });
  }

  return entries;
}

export function buildWebzenRegScript(
  req: MainExeRequirements,
  clientOpts: ClientOptions
): string {
  const preset = RESOLUTION_PRESETS[clientOpts.resolution] ?? RESOLUTION_PRESETS['1920x1080'];
  const keyPaths = resolveWebzenRegistryKeys(req);
  const volume = Math.min(10, Math.max(0, Math.round(clientOpts.volumeLevel)));
  const toDwordHex = (n: number) => `dword:${Math.max(0, n >>> 0).toString(16).padStart(8, '0')}`;
  const escReg = (s: string) => s.replace(/\\/g, '\\\\').replace(/"/g, '\\"');

  const lines: string[] = ['Windows Registry Editor Version 5.00', ''];
  for (const keyPath of keyPaths) {
    lines.push(`[${keyPath}]`);
    lines.push(`"Resolution"=${toDwordHex(preset.index)}`);
    lines.push(`"ResolutionWidth"=${toDwordHex(preset.width)}`);
    lines.push(`"ResolutionHeight"=${toDwordHex(preset.height)}`);
    lines.push(`"WindowMode"=${toDwordHex(clientOpts.windowMode ? 1 : 0)}`);
    lines.push(`"ColorDepth"=${toDwordHex(clientOpts.colorDepth === 32 ? 1 : 0)}`);
    lines.push(`"SoundOnOFF"=${toDwordHex(clientOpts.soundEnabled ? 1 : 0)}`);
    lines.push(`"MusicOnOFF"=${toDwordHex(clientOpts.musicEnabled ? 1 : 0)}`);
    lines.push(`"VolumeLevel"=${toDwordHex(volume)}`);
    lines.push(`"LangSelection"="${escReg(clientOpts.language)}"`);
    if (clientOpts.rememberAccount.trim()) {
      lines.push(`"ID"="${escReg(clientOpts.rememberAccount.trim())}"`);
    }
    lines.push('');
  }
  return lines.join('\r\n');
}

export function validateMainExeConfig(req: MainExeRequirements): string[] {
  const errors: string[] = [];
  if (!req.executableName.trim().toLowerCase().endsWith('.exe')) {
    errors.push('Executable name must end with .exe (e.g. main.exe).');
  }
  if (req.enforceMutex && !req.mutexName.trim()) {
    errors.push('Mutex name is required when Named Mutex enforcement is enabled.');
  }
  if (!req.cliTemplate.includes('{HOST}') || !req.cliTemplate.includes('{PORT}')) {
    errors.push('CLI template must include {HOST} and {PORT} placeholders for ConnectServer handoff.');
  }
  if (req.requireLaunchToken && !req.cliTemplate.includes('{TOKEN}')) {
    errors.push('CLI template must include {TOKEN} when Launch Token handshake is enabled.');
  }
  if (req.maxMultiClient < 1 || req.maxMultiClient > 16) {
    errors.push('Max multi-client limit must be between 1 and 16.');
  }
  return errors;
}

export function evaluateLaunchPreflight(
  target: {
    config: ServerConfig;
    mainExe: MainExeRequirements;
    patches: PatchEntry[];
  },
  localFiles: LocalFileMap,
  launcherVersion: string
): { allowed: boolean; reason?: string; checks: PreflightCheckStep[] } {
  const checks: PreflightCheckStep[] = [];

  // 1. Maintenance check
  const notInMaintenance = !target.config.maintenanceMode;
  checks.push({
    id: 'maintenance',
    label: 'Server Availability',
    passed: notInMaintenance,
    detail: notInMaintenance
      ? `ConnectServer ${target.config.connectServerHost}:${target.config.connectServerPort} accepting connections`
      : target.config.maintenanceMessage || 'Server is currently under maintenance',
  });

  // 2. Launcher version check
  const versionOk = compareSemver(launcherVersion, target.config.minLauncherVersion) >= 0;
  checks.push({
    id: 'launcher_version',
    label: 'Launcher Version',
    passed: versionOk,
    detail: versionOk
      ? `v${launcherVersion} meets minimum v${target.config.minLauncherVersion}`
      : `v${launcherVersion} is below required v${target.config.minLauncherVersion}`,
  });

  // 3. Critical main.exe & DLL CRC32 verification
  const criticalFiles = target.patches.filter((p) => {
    const lower = p.relativePath.toLowerCase();
    return (
      p.required ||
      lower === target.mainExe.executableName.toLowerCase() ||
      lower === target.mainExe.customMainDll.toLowerCase() ||
      lower === target.mainExe.antiCheatDll.toLowerCase()
    );
  });

  const mismatchedCritical: string[] = [];
  for (const file of criticalFiles) {
    const key = file.relativePath.replace(/\\/g, '/').toLowerCase();
    const local = Object.entries(localFiles).find(
      ([k]) => k.replace(/\\/g, '/').toLowerCase() === key
    )?.[1];
    if (!local || normalizeCrc32(local.crc32) !== normalizeCrc32(file.crc32)) {
      mismatchedCritical.push(file.relativePath);
    }
  }

  const integrityOk = mismatchedCritical.length === 0;
  checks.push({
    id: 'integrity',
    label: 'Client & Anti-Cheat Integrity',
    passed: integrityOk,
    detail: integrityOk
      ? `${criticalFiles.length} protected files verified via IEEE CRC32`
      : `Mismatch or missing: ${mismatchedCritical.slice(0, 3).join(', ')}`,
  });

  // 4. Mutex & Launch Requirements check
  const mutexOk = !target.mainExe.enforceMutex || target.mainExe.mutexName.trim().length > 0;
  checks.push({
    id: 'mutex',
    label: 'Named Mutex Guard',
    passed: mutexOk,
    detail: target.mainExe.enforceMutex
      ? `Acquiring ${target.mainExe.mutexName} (max ${target.mainExe.maxMultiClient} client${target.mainExe.maxMultiClient > 1 ? 's' : ''})`
      : 'Mutex guard disabled by administrator',
  });

  // 5. Working Directory & UAC Elevation
  checks.push({
    id: 'elevation',
    label: 'Execution Context',
    passed: true,
    detail: `${target.mainExe.requireAdmin ? 'UAC Administrator' : 'Standard User'} · WorkingDir ${target.mainExe.enforceWorkingDir ? 'Locked' : 'Inherited'}`,
  });

  const failed = checks.find((c) => !c.passed);
  return {
    allowed: !failed,
    reason: failed?.detail,
    checks,
  };
}

export function compareSemver(a: string, b: string): number {
  const pa = a.replace(/^v/i, '').split('.').map((n) => parseInt(n, 10) || 0);
  const pb = b.replace(/^v/i, '').split('.').map((n) => parseInt(n, 10) || 0);
  const len = Math.max(pa.length, pb.length);
  for (let i = 0; i < len; i++) {
    const va = pa[i] ?? 0;
    const vb = pb[i] ?? 0;
    if (va > vb) return 1;
    if (va < vb) return -1;
  }
  return 0;
}

export function formatPatchListTxt(patches: PatchEntry[], baseUrl: string): string {
  const cleanBase = baseUrl.replace(/\/+$/, '');
  const header = [
    '; MuOnline AutoUpdate PatchList',
    `; BaseURL=${cleanBase}`,
    `; Entries=${patches.length}`,
    '; Format: <RelativePath>|<SizeBytes>|<CRC32>|<SHA256>|<Required>',
    '',
  ];
  const lines = patches.map(
    (p) =>
      `${p.relativePath}|${p.sizeBytes}|${normalizeCrc32(p.crc32)}|${p.sha256}|${p.required ? '1' : '0'}`
  );
  return [...header, ...lines].join('\n');
}

export function bumpPatchVersion(version: string): string {
  const clean = version.trim();
  const parts = clean.split('.');
  if (parts.length === 0) return '1.0.1';
  const last = parseInt(parts[parts.length - 1], 10);
  if (Number.isNaN(last)) return `${clean}.1`;
  parts[parts.length - 1] = String(last + 1).padStart(parts[parts.length - 1].length, '0');
  return parts.join('.');
}

export function getNextEventCountdown(
  intervalMinutes: number,
  offsetMinutes: number,
  nowMs: number
): { remainingSeconds: number; formatted: string } {
  const intervalSec = Math.max(60, intervalMinutes * 60);
  const offsetSec = offsetMinutes * 60;
  const epochSec = Math.floor(nowMs / 1000);
  const mod = ((epochSec - offsetSec) % intervalSec + intervalSec) % intervalSec;
  const remainingSeconds = mod === 0 ? 0 : intervalSec - mod;

  const hrs = Math.floor(remainingSeconds / 3600);
  const mins = Math.floor((remainingSeconds % 3600) / 60);
  const secs = remainingSeconds % 60;
  const formatted = `${String(hrs).padStart(2, '0')}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  return { remainingSeconds, formatted };
}
