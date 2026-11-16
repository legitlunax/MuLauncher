import { buildLauncherKitFiles } from './clientZipExport';
import { normalizeBasePath } from './launcherIni';
import { getActiveServer } from './seedState';
import type { ServerProfile, WebServerState } from './types';

export function generateXamppHtaccess(basePath?: string): string {
  const bp = normalizeBasePath(basePath);
  const exampleSubdir = bp ? bp.replace(/\//g, '\\\\') : '\\mu-launcher';

  return `# ============================================================================
# MuOnline Hextech Launcher — XAMPP Apache (.htaccess)
# Place inside C:\\xampp\\htdocs${exampleSubdir}\\
# Works in ANY subfolder automatically (no hardcoded RewriteBase needed)
# ============================================================================

# Always execute index.php BEFORE index.html so repo copies never serve dev /src/main.tsx
DirectoryIndex index.php index.html

# CORS headers for web preview + launcher clients
<IfModule mod_headers.c>
  Header set Access-Control-Allow-Origin "*"
  Header set Access-Control-Allow-Methods "GET, POST, PUT, DELETE, OPTIONS"
  Header set Access-Control-Allow-Headers "Content-Type, Authorization"
</IfModule>

# Proper MIME types for MuOnline client binaries & configs
<IfModule mod_mime.c>
  AddType application/zip .zip
  AddType text/plain .ini .dat .txt
  AddType application/octet-stream .bmd .dll .exe .att .ogg
</IfModule>

<IfModule mod_rewrite.c>
  RewriteEngine On
  # RewriteBase ${bp ? `${bp}/` : '/'}

  # Handle CORS preflight
  RewriteCond %{REQUEST_METHOD} OPTIONS
  RewriteRule ^(.*)$ api.php [QSA,L]

  # Map REST api/* routes seamlessly to api.php (relative to current folder)
  RewriteRule ^api/state$ api.php?route=state [QSA,L]
  RewriteRule ^api/launcher-config$ api.php?route=launcher_config [QSA,L]
  RewriteRule ^api/launcher-update$ api.php?route=launcher_update [QSA,L]
  RewriteRule ^api/launcher-update/download$ api.php?route=launcher_update_download [QSA,L]
  RewriteRule ^api/launcher-assets$ api.php?route=launcher_assets [QSA,L]
  RewriteRule ^api/launcher-assets/([^/]+)$ api.php?route=launcher_asset&file=$1 [QSA,L]
  RewriteRule ^api/launcher\\.ini$ api.php?route=launcher_ini [QSA,L]
  RewriteRule ^api/config\\.ini$ api.php?route=config_ini [QSA,L]
  RewriteRule ^api/settings\\.ini$ api.php?route=settings_ini [QSA,L]
  RewriteRule ^api/manifest$ api.php?route=manifest [QSA,L]
  RewriteRule ^api/patchlist\\.txt$ api.php?route=patchlist [QSA,L]
  RewriteRule ^api/launch-handshake$ api.php?route=handshake [QSA,L]
  RewriteRule ^api/export-launcher-kit$ api.php?route=export_launcher_kit [QSA,L]
  RewriteRule ^api/export-xampp-package$ api.php?route=export_xampp_package [QSA,L]

  RewriteRule ^api/servers/([^/]+)/manifest$ api.php?route=manifest&serverId=$1 [QSA,L]
  RewriteRule ^api/servers/([^/]+)/patchlist\\.txt$ api.php?route=patchlist&serverId=$1 [QSA,L]
  RewriteRule ^api/servers/([^/]+)/config\\.ini$ api.php?route=config_ini&serverId=$1 [QSA,L]
  RewriteRule ^api/servers/([^/]+)/settings\\.ini$ api.php?route=settings_ini&serverId=$1 [QSA,L]
  RewriteRule ^api/servers/([^/]+)/client-package\\.zip$ api.php?route=client_zip&serverId=$1 [QSA,L]
  RewriteRule ^api/servers/([^/]+)/launch-handshake$ api.php?route=handshake&serverId=$1 [QSA,L]
  RewriteRule ^api/servers/([^/]+)/chat$ api.php?route=chat&serverId=$1 [QSA,L]
  RewriteRule ^api/servers/([^/]+)/discord/inbound$ api.php?route=discord_inbound&serverId=$1 [QSA,L]
  RewriteRule ^api/servers/([^/]+)/discord/widget$ api.php?route=discord_widget&serverId=$1 [QSA,L]
  RewriteRule ^api/servers/([^/]+)/updates/(.*)$ api.php?route=update_file&serverId=$1&file=$2 [QSA,L]

  # Admin routes
  RewriteRule ^api/admin/active-server$ api.php?route=admin_active_server [QSA,L]
  RewriteRule ^api/admin/servers$ api.php?route=admin_servers [QSA,L]
  RewriteRule ^api/admin/scan-all-updates$ api.php?route=admin_scan_all [QSA,L]
  RewriteRule ^api/admin/launcher-update$ api.php?route=admin_launcher_update [QSA,L]
  RewriteRule ^api/admin/servers/([^/]+)$ api.php?route=admin_delete_server&serverId=$1 [QSA,L]
  RewriteRule ^api/admin/servers/([^/]+)/config$ api.php?route=admin_config&serverId=$1 [QSA,L]
  RewriteRule ^api/admin/servers/([^/]+)/full-client-zip$ api.php?route=admin_full_client_zip&serverId=$1 [QSA,L]
  RewriteRule ^api/admin/servers/([^/]+)/main-exe$ api.php?route=admin_main_exe&serverId=$1 [QSA,L]
  RewriteRule ^api/admin/servers/([^/]+)/patches$ api.php?route=admin_patches&serverId=$1 [QSA,L]
  RewriteRule ^api/admin/servers/([^/]+)/patches/([^/]+)$ api.php?route=admin_patch_item&serverId=$1&itemId=$2 [QSA,L]
  RewriteRule ^api/admin/servers/([^/]+)/bump-version$ api.php?route=admin_bump_version&serverId=$1 [QSA,L]
  RewriteRule ^api/admin/servers/([^/]+)/realms/([^/]+)$ api.php?route=admin_realm_item&serverId=$1&itemId=$2 [QSA,L]
  RewriteRule ^api/admin/servers/([^/]+)/news$ api.php?route=admin_news&serverId=$1 [QSA,L]
  RewriteRule ^api/admin/servers/([^/]+)/news/([^/]+)$ api.php?route=admin_news_item&serverId=$1&itemId=$2 [QSA,L]
  RewriteRule ^api/admin/servers/([^/]+)/discord/test$ api.php?route=admin_discord_test&serverId=$1 [QSA,L]
  RewriteRule ^api/admin/servers/([^/]+)/discord$ api.php?route=admin_discord&serverId=$1 [QSA,L]
  RewriteRule ^api/admin/servers/([^/]+)/scan-updates$ api.php?route=admin_scan&serverId=$1 [QSA,L]
</IfModule>
`;
}

function encodeBase64Utf8(text: string): string {
  const bytes = new TextEncoder().encode(text);
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}

export function generateXamppApiPhp(state: WebServerState): string {
  const primary = getActiveServer(state);
  const seedB64 = encodeBase64Utf8(JSON.stringify(state));
  const kitFiles = buildLauncherKitFiles(state, 'http://127.0.0.1', primary.id);
  const kitB64 = encodeBase64Utf8(JSON.stringify(kitFiles));
  return `<?php
/**
 * ============================================================================
 * ${state.networkName} — XAMPP Apache + PHP 7.4/8.x Launcher API
 * Works out-of-the-box in C:\\xampp\\htdocs\\<subfolder>\\api.php (zero MySQL needed)
 * Handles:
 *   - Multi-Server AutoUpdate Manifest + IEEE CRC32 file verification
 *   - Streaming Full Client .zip Packages (clients/<packageName> or ZipArchive)
 *   - Game Chat (last 30 messages) + Discord Webhook & Widget Integration
 *   - main.exe Launch Handshake + Token Issuance + launcher.ini / config.ini
 * ============================================================================
 */
declare(strict_types=1);
error_reporting(E_ALL & ~E_NOTICE);

define('DATA_FILE', __DIR__ . '/data/webserver-state.json');
define('UPDATES_DIR', __DIR__ . '/updates');
define('LAUNCHER_UPDATES_DIR', __DIR__ . '/updates/launcher');
define('CLIENTS_DIR', __DIR__ . '/clients');
define('LAUNCHER_ASSETS_DIR', __DIR__ . '/launcher-assets');
define('MAX_CHAT_MESSAGES', 30);
define('DEFAULT_STATE_B64', '${seedB64}');
define('LAUNCHER_KIT_B64', '${kitB64}');

header('Access-Control-Allow-Origin: *');
header('Access-Control-Allow-Methods: GET, POST, PUT, DELETE, OPTIONS');
header('Access-Control-Allow-Headers: Content-Type, Authorization');

if ($_SERVER['REQUEST_METHOD'] === 'OPTIONS') {
    http_response_code(204);
    exit;
}

function json_out($payload, int $status = 200): void {
    http_response_code($status);
    header('Content-Type: application/json; charset=utf-8');
    echo json_encode($payload, JSON_PRETTY_PRINT | JSON_UNESCAPED_SLASHES);
    exit;
}

function load_state(): array {
    if (file_exists(DATA_FILE)) {
        $raw = file_get_contents(DATA_FILE);
        $decoded = json_decode($raw ?: '{}', true);
        if (is_array($decoded) && !empty($decoded['servers'])) {
            return $decoded;
        }
    }
    $fallback = json_decode(base64_decode(DEFAULT_STATE_B64) ?: '{}', true);
    if (is_array($fallback) && !empty($fallback['servers'])) {
        @save_state($fallback);
        return $fallback;
    }
    json_out(['error' => 'Unable to initialize webserver-state.json.'], 500);
}

function save_state(array $state): void {
    $dir = dirname(DATA_FILE);
    if (!is_dir($dir)) mkdir($dir, 0775, true);
    file_put_contents(DATA_FILE, json_encode($state, JSON_PRETTY_PRINT | JSON_UNESCAPED_SLASHES), LOCK_EX);
}

function find_server(array &$state, ?string $serverId): ?array {
    $target = $serverId ?: ($state['activeServerId'] ?? '${primary.id}');
    foreach ($state['servers'] as $srv) {
        if ($srv['id'] === $target) return $srv;
    }
    return $state['servers'][0] ?? null;
}

function base_url(): string {
    $https = (!empty($_SERVER['HTTPS']) && $_SERVER['HTTPS'] !== 'off') || (($_SERVER['SERVER_PORT'] ?? '') === '443');
    $scheme = $https ? 'https' : 'http';
    $host = $_SERVER['HTTP_HOST'] ?? 'localhost';
    $scriptDir = rtrim(str_replace('\\\\', '/', dirname($_SERVER['SCRIPT_NAME'] ?? '')), '/');
    return $scheme . '://' . $host . $scriptDir;
}

function compute_crc32_hex(string $filePath): string {
    return strtoupper(hash_file('crc32b', $filePath));
}

function post_discord_webhook(string $webhookUrl, array $payload): array {
    if (!$webhookUrl) return ['ok' => false, 'error' => 'No Discord Webhook URL configured.'];
    $json = json_encode($payload, JSON_UNESCAPED_SLASHES);
    if (function_exists('curl_init')) {
        $ch = curl_init($webhookUrl);
        curl_setopt_array($ch, [
            CURLOPT_POST => true,
            CURLOPT_POSTFIELDS => $json,
            CURLOPT_HTTPHEADER => ['Content-Type: application/json'],
            CURLOPT_RETURNTRANSFER => true,
            CURLOPT_TIMEOUT => 6,
        ]);
        $resp = curl_exec($ch);
        $code = (int)curl_getinfo($ch, CURLINFO_HTTP_CODE);
        $err = curl_error($ch);
        curl_close($ch);
        return ['ok' => $code >= 200 && $code < 300, 'status' => $code, 'error' => $err ?: (string)$resp];
    }
    $ctx = stream_context_create([
        'http' => [
            'method' => 'POST',
            'header' => "Content-Type: application/json\\r\\n",
            'content' => $json,
            'timeout' => 6,
        ],
    ]);
    $res = @file_get_contents($webhookUrl, false, $ctx);
    return ['ok' => $res !== false, 'error' => $res === false ? 'HTTP stream request failed.' : ''];
}

function ends_with_ci(string $haystack, string $needle): bool {
    $len = strlen($needle);
    if ($len === 0) return true;
    return strtolower(substr($haystack, -$len)) === strtolower($needle);
}

function recent_chat(array $messages): array {
    usort($messages, function ($a, $b) {
        return strtotime($a['timestamp'] ?? '0') <=> strtotime($b['timestamp'] ?? '0');
    });
    return array_slice($messages, -MAX_CHAT_MESSAGES);
}

function sanitize_rel_path(string $rel): string {
    $clean = str_replace(['\\\\', '..'], ['/', ''], ltrim($rel, '/'));
    return trim($clean, '/');
}

function should_ignore_drop_file(string $rel): bool {
    $norm = strtolower(str_replace('\\\\', '/', $rel));
    $base = basename($norm);
    if ($base === '' || $base[0] === '.') return true;
    $ignored = ['drop-files-here.txt', 'drop_files_here.txt', 'thumbs.db', 'desktop.ini'];
    return in_array($base, $ignored, true);
}

function infer_patch_category(string $rel): string {
    $norm = strtolower($rel);
    $base = basename($norm);
    if ($base === 'launcher.exe' || strpos($norm, 'data/launcher/') === 0) return 'launcher';
    if (ends_with_ci($base, '.exe')) return 'executable';
    if (ends_with_ci($base, '.dll') || ends_with_ci($base, '.asi') || ends_with_ci($base, '.ocx')) return 'library';
    return 'data';
}

function sync_server_updates_dir(array &$state, ?string $targetServerId = null, bool $autoBump = true): array {
    $added = 0; $updated = 0; $removed = 0; $totalDisk = 0; $stateChanged = false;
    foreach ($state['servers'] as &$item) {
        if ($targetServerId !== null && $item['id'] !== $targetServerId) continue;
        $srvDir = UPDATES_DIR . '/' . $item['id'];
        if (!is_dir($srvDir)) @mkdir($srvDir, 0775, true);
        $diskMap = [];
        $it = new RecursiveIteratorIterator(new RecursiveDirectoryIterator($srvDir, FilesystemIterator::SKIP_DOTS));
        foreach ($it as $file) {
            if (!$file->isFile()) continue;
            $rel = ltrim(str_replace([$srvDir, '\\\\'], ['', '/'], $file->getPathname()), '/');
            if (should_ignore_drop_file($rel)) continue;
            $totalDisk++;
            $diskMap[strtolower($rel)] = [
                'relativePath' => $rel,
                'sizeBytes' => $file->getSize(),
                'crc32' => compute_crc32_hex($file->getPathname()),
                'sha256' => hash_file('sha256', $file->getPathname()),
                'updatedAt' => gmdate('c', $file->getMTime()),
            ];
        }

        $nextPatches = [];
        $seen = [];
        $srvChanged = false;
        foreach (($item['patches'] ?? []) as $p) {
            $rel = sanitize_rel_path((string)($p['relativePath'] ?? ''));
            $k = strtolower($rel);
            if (isset($diskMap[$k])) {
                $df = $diskMap[$k];
                $seen[$k] = true;
                if (strtoupper((string)($p['crc32'] ?? '')) !== $df['crc32'] || (int)($p['sizeBytes'] ?? -1) !== (int)$df['sizeBytes'] || (($p['source'] ?? '') !== 'disk')) {
                    $srvChanged = true;
                    $updated++;
                    $p['relativePath'] = $df['relativePath'];
                    $p['sizeBytes'] = $df['sizeBytes'];
                    $p['crc32'] = $df['crc32'];
                    $p['sha256'] = $df['sha256'];
                    $p['updatedAt'] = $df['updatedAt'];
                    $p['source'] = 'disk';
                    unset($p['content']);
                }
                $nextPatches[] = $p;
            } elseif (($p['source'] ?? '') === 'disk') {
                $srvChanged = true;
                $removed++;
            } else {
                $nextPatches[] = $p;
            }
        }
        foreach ($diskMap as $k => $df) {
            if (isset($seen[$k])) continue;
            $srvChanged = true;
            $added++;
            $nextPatches[] = [
                'id' => 'disk-' . substr(md5($k), 0, 8),
                'relativePath' => $df['relativePath'],
                'category' => infer_patch_category($df['relativePath']),
                'version' => (string)($item['config']['clientVersion'] ?? '1.00.00'),
                'sizeBytes' => $df['sizeBytes'],
                'crc32' => $df['crc32'],
                'sha256' => $df['sha256'],
                'required' => true,
                'updatedAt' => $df['updatedAt'],
                'source' => 'disk',
            ];
        }
        if ($srvChanged) {
            $stateChanged = true;
            $item['patches'] = $nextPatches;
            if ($autoBump) {
                $parts = explode('.', (string)($item['config']['clientVersion'] ?? '1.00.00'));
                $last = (int)array_pop($parts);
                $parts[] = str_pad((string)($last + 1), 2, '0', STR_PAD_LEFT);
                $item['config']['clientVersion'] = implode('.', $parts);
            }
        }
    }
    unset($item);
    if ($stateChanged) @save_state($state);
    return ['added' => $added, 'updated' => $updated, 'removed' => $removed, 'totalDiskFiles' => $totalDisk, 'changed' => $stateChanged];
}

function get_launcher_update_info(array $state, string $base): array {
    $primary = $state['servers'][0] ?? [];
    $existing = $state['launcherUpdate'] ?? [];
    $ver = (string)($existing['version'] ?? ($primary['config']['minLauncherVersion'] ?? '2.4.0'));
    $verFile = LAUNCHER_UPDATES_DIR . '/version.txt';
    if (is_file($verFile)) {
        $v = trim((string)file_get_contents($verFile));
        if ($v !== '') $ver = ltrim($v, 'vV');
    }
    $exePath = '';
    $exeName = 'Launcher.exe';
    if (is_dir(LAUNCHER_UPDATES_DIR)) {
        foreach (scandir(LAUNCHER_UPDATES_DIR) ?: [] as $f) {
            if (strcasecmp($f, 'Launcher.exe') === 0 && is_file(LAUNCHER_UPDATES_DIR . '/' . $f)) {
                $exePath = LAUNCHER_UPDATES_DIR . '/' . $f;
                $exeName = $f;
                break;
            }
        }
    }
    $hasBin = $exePath !== '' && is_file($exePath);
    return [
        'version' => $ver,
        'executableName' => $exeName,
        'sizeBytes' => $hasBin ? filesize($exePath) : 0,
        'crc32' => $hasBin ? compute_crc32_hex($exePath) : '',
        'sha256' => $hasBin ? hash_file('sha256', $exePath) : '',
        'releaseNotes' => (string)($existing['releaseNotes'] ?? 'Launcher.exe update hosted in updates/launcher/.'),
        'updatedAt' => $hasBin ? gmdate('c', filemtime($exePath)) : gmdate('c'),
        'hasDiskBinary' => $hasBin,
        'source' => $hasBin ? 'disk' : 'kit',
        'downloadUrl' => $base . '/api/launcher-update/download',
        'phpDownloadUrl' => $base . '/api.php?route=launcher_update_download',
        'filePath' => $exePath,
    ];
}

function serialize_config_ini(array $cfg): string {
    $g = $cfg['graphics'] ?? [];
    $f = $cfg['settingsFont'] ?? [];
    $c = $cfg['ceffect'] ?? [];
    $lines = [
        '[SettingsFont]',
        'Enable=' . ($f['Enable'] ?? 0),
        'Size=' . ($f['Size'] ?? 12),
        'Bold=' . ($f['Bold'] ?? 0),
        'Italic=' . ($f['Italic'] ?? 0),
        '',
        '[Graphics]',
        'GraphicsPreset=' . ($g['GraphicsPreset'] ?? 2),
        'NewEngine=' . ($g['NewEngine'] ?? 1),
        'FpsTarget=' . ($g['FpsTarget'] ?? 60),
        'FpsLimitMode=' . ($g['FpsLimitMode'] ?? 60),
        'Borderless=' . ($g['Borderless'] ?? 0),
        'ShadowQuality=' . ($g['ShadowQuality'] ?? 2),
        'TextureQuality=' . ($g['TextureQuality'] ?? 2),
        '',
        '[CEffect]',
        'Enable=' . ($c['Enable'] ?? 1),
        '',
        '[Language]',
        'LangSelection=' . ($cfg['languageCode'] ?? 'Eng'),
    ];
    return implode("\\r\\n", $lines) . "\\r\\n";
}

function serialize_settings_ini(array $cfg): string {
    $al = $cfg['antiLag'] ?? [];
    $g = $cfg['graphics'] ?? [];
    $o = $cfg['other'] ?? [];
    $f = $cfg['font'] ?? [];
    $op = $cfg['options'] ?? [];
    $cf = $cfg['configuracion'] ?? [];
    $au = $cfg['autoLogin'] ?? [];
    $dc = $cfg['discord'] ?? [];
    $lines = [
        '[AntiLag]',
        'DisableStaticEffect = ' . ($al['DisableStaticEffect'] ?? 0),
        'DisableDynamicEffect = ' . ($al['DisableDynamicEffect'] ?? 0),
        'DisableSkillEffect = ' . ($al['DisableSkillEffect'] ?? 0),
        'DisableGlowEffect = ' . ($al['DisableGlowEffect'] ?? 0),
        'DisableWings = ' . ($al['DisableWings'] ?? 0),
        'DisableCloak = ' . ($al['DisableCloak'] ?? 0),
        'DisableObject = ' . ($al['DisableObject'] ?? 0),
        'DisableBlur = ' . ($al['DisableBlur'] ?? 0),
        'DisableShadow = ' . ($al['DisableShadow'] ?? 0),
        'DisablePet = ' . ($al['DisablePet'] ?? 0),
        'DisableLeaves = ' . ($al['DisableLeaves'] ?? 0),
        'ReduceMemory = ' . ($al['ReduceMemory'] ?? 1),
        '',
        '[Graphics]',
        'Anisotropy = ' . ($g['Anisotropy'] ?? 1),
        'MaxAnisotropy = ' . ($g['MaxAnisotropy'] ?? 32),
        'Linear = ' . ($g['Linear'] ?? 1),
        'Fog = ' . ($g['Fog'] ?? 1),
        'TronEffects = ' . ($g['TronEffects'] ?? 1),
        'MiniMap = ' . ($g['MiniMap'] ?? 2),
        'DisableNewFPS = ' . ($g['DisableNewFPS'] ?? 0),
        'MinimizeOptimization = ' . ($g['MinimizeOptimization'] ?? 0),
        '',
        '[Other]',
        'CustomInterface = ' . ($o['CustomInterface'] ?? 6),
        'ServerTime = ' . ($o['ServerTime'] ?? 2),
        'DisablePing = ' . ($o['DisablePing'] ?? 0),
        'CloseMessageBox = ' . ($o['CloseMessageBox'] ?? 0),
        'DisableAutoCtrl = ' . ($o['DisableAutoCtrl'] ?? 0),
        'WideScreenMode = ' . ($o['WideScreenMode'] ?? 1),
        'Debug = ' . ($o['Debug'] ?? 1),
        '',
        '[Font]',
        'FontEnable = ' . ($f['FontEnable'] ?? 1),
        'FontName1 = "' . ($f['FontName1'] ?? 'Tahoma') . '"',
        'FontSize1 = ' . ($f['FontSize1'] ?? 14),
        '',
        '[Options]',
        'HealthBarPlayer = ' . ($op['HealthBarPlayer'] ?? 1),
        'HealthBarMonster = ' . ($op['HealthBarMonster'] ?? 1),
        'HudNumberFormat = ' . ($op['HudNumberFormat'] ?? 3),
        'MoveFavorite=' . ($op['MoveFavorite'] ?? '7,8,'),
        '',
        '[Configuracion]',
        'SkyBox = ' . ($cf['SkyBox'] ?? 0),
        'DayNight = ' . ($cf['DayNight'] ?? 0),
        '',
        '[AutoLogin]',
        'User = "' . ($au['User'] ?? 'newbie') . '"',
        'Password = "' . ($au['Password'] ?? '12345') . '"',
        'SaveData = ' . ($au['SaveData'] ?? 1),
        '',
        '[Discord]',
        'DiscordShowPresence = ' . ($dc['DiscordShowPresence'] ?? 1),
    ];
    return implode("\\r\\n", $lines) . "\\r\\n";
}

function build_zip_bytes(array $entries): string {
    $local = '';
    $central = '';
    $offset = 0;
    $count = 0;
    foreach ($entries as $name => $data) {
        $name = str_replace('\\\\', '/', ltrim((string)$name, '/'));
        $data = (string)$data;
        $crc = crc32($data);
        $len = strlen($data);
        $nameLen = strlen($name);
        $localHeader = pack('VvvvvvVVVvv', 0x04034b50, 20, 0, 0, 0, 0, $crc, $len, $len, $nameLen, 0);
        $local .= $localHeader . $name . $data;
        $centralHeader = pack('VvvvvvvVVVvvvvvVV', 0x02014b50, 20, 20, 0, 0, 0, 0, $crc, $len, $len, $nameLen, 0, 0, 0, 0, 0, $offset);
        $central .= $centralHeader . $name;
        $offset += strlen($localHeader) + $nameLen + $len;
        $count++;
    }
    $eocd = pack('VvvvvVVv', 0x06054b50, 0, 0, $count, $count, strlen($central), $offset, 0);
    return $local . $central . $eocd;
}

function stream_zip_entries(string $downloadName, array $entries): void {
    $bytes = build_zip_bytes($entries);
    header('Content-Type: application/zip');
    header('Content-Length: ' . strlen($bytes));
    header('Content-Disposition: attachment; filename="' . basename($downloadName) . '"');
    echo $bytes;
    exit;
}

function sanitize_external_link(string $raw): string {
    $trimmed = trim($raw);
    if ($trimmed === '') return '';
    if (preg_match('/^(javascript|vbscript|data):/i', $trimmed)) return '';
    return $trimmed;
}

function resolve_external_link(string $rawOrPath, string $websiteBase, string $defaultPath): string {
    $safeBase = sanitize_external_link($websiteBase);
    if ($safeBase === '') $safeBase = 'https://aethelgardmu.net';
    if (!preg_match('/^https?:\\/\\//i', $safeBase)) $safeBase = 'https://' . $safeBase;
    $normalizedBase = rtrim($safeBase, '/');
    $candidate = sanitize_external_link($rawOrPath);
    if ($candidate === '') {
        if ($defaultPath === '') return $normalizedBase;
        return $normalizedBase . ($defaultPath[0] === '/' ? $defaultPath : '/' . $defaultPath);
    }
    if (preg_match('/^https?:\\/\\//i', $candidate)) return $candidate;
    if ($candidate[0] === '/') return $normalizedBase . $candidate;
    $slashPos = strpos($candidate, '/');
    $head = $slashPos === false ? $candidate : substr($candidate, 0, $slashPos);
    if (strpos($head, '.') !== false && strpos($head, ' ') === false) {
        return 'https://' . $candidate;
    }
    return $normalizedBase . '/' . $candidate;
}

function build_launcher_ini_text(array $state, array $srv, string $base): string {
    $parsed = parse_url($base);
    $host = $parsed['host'] ?? '127.0.0.1';
    $proto = $parsed['scheme'] ?? 'http';
    $port = $parsed['port'] ?? ($proto === 'https' ? 443 : 80);
    $bp = rtrim($parsed['path'] ?? '', '/');
    $pCfg = $srv['config'] ?? [];
    $pWeb = resolve_external_link((string)($pCfg['websiteUrl'] ?? ''), 'https://aethelgardmu.net', '');
    $pReg = resolve_external_link((string)($pCfg['registerUrl'] ?? ''), $pWeb, '/register');
    $pStore = resolve_external_link((string)($pCfg['storeUrl'] ?? ''), $pWeb, '/store');
    $pRank = resolve_external_link((string)($pCfg['rankingsUrl'] ?? ''), $pWeb, '/rankings');
    $pDiscord = resolve_external_link((string)($srv['discord']['inviteUrl'] ?? ($pCfg['discordUrl'] ?? '')), $pWeb, '');

    $out = "[WebServer]\\r\\nHost={$host}\\r\\nPort={$port}\\r\\nProtocol={$proto}\\r\\nBasePath={$bp}\\r\\nEngine=xampp\\r\\n";
    $out .= "ManifestPath={$bp}/api/servers/{$srv['id']}/manifest\\r\\n";
    $out .= "ChatPath={$bp}/api/servers/{$srv['id']}/chat\\r\\n";
    $out .= "ClientZipPath={$bp}/api/servers/{$srv['id']}/client-package.zip\\r\\n\\r\\n";
    $out .= "[Launcher]\\r\\nNetworkName={$state['networkName']}\\r\\nDefaultServerId={$srv['id']}\\r\\nAssetsDir=Data\\\\launcher\\r\\n";
    $out .= "WebsiteUrl={$pWeb}\\r\\nRegisterUrl={$pReg}\\r\\nStoreUrl={$pStore}\\r\\nRankingsUrl={$pRank}\\r\\n\\r\\n";
    $out .= "[Discord]\\r\\nEnabled=" . (!empty($srv['discord']['enabled']) ? '1' : '0') . "\\r\\n";
    $out .= "InviteUrl={$pDiscord}\\r\\n";
    $out .= "Channel=" . ($srv['discord']['channelName'] ?? '#global-chat') . "\\r\\n\\r\\n";

    $servers = $state['servers'] ?? [];
    $out .= "[ServerList]\\r\\nCount=" . count($servers) . "\\r\\n";
    foreach ($servers as $idx => $item) {
        $out .= "Server{$idx}={$item['id']}\\r\\n";
    }
    foreach ($servers as $item) {
        $c = $item['config'] ?? [];
        $sWeb = resolve_external_link((string)($c['websiteUrl'] ?? ''), 'https://aethelgardmu.net', '');
        $sReg = resolve_external_link((string)($c['registerUrl'] ?? ''), $sWeb, '/register');
        $sStore = resolve_external_link((string)($c['storeUrl'] ?? ''), $sWeb, '/store');
        $sRank = resolve_external_link((string)($c['rankingsUrl'] ?? ''), $sWeb, '/rankings');
        $sDisc = resolve_external_link((string)($item['discord']['inviteUrl'] ?? ($c['discordUrl'] ?? '')), $sWeb, '');
        $out .= "\\r\\n[Server.{$item['id']}]\\r\\n";
        $out .= "Name=" . ($c['serverName'] ?? $item['id']) . "\\r\\n";
        $out .= "ShortCode=" . ($item['shortCode'] ?? $item['id']) . "\\r\\n";
        $out .= "Season=" . ($c['seasonLabel'] ?? '') . "\\r\\n";
        $out .= "InstallDir=" . ($item['defaultInstallDir'] ?? '') . "\\r\\n";
        $out .= "ClientZipUrl={$base}/api/servers/{$item['id']}/client-package.zip\\r\\n";
        $out .= "ClientZipName=" . ($item['fullClientZip']['packageName'] ?? ($item['id'] . '-FullClient.zip')) . "\\r\\n";
        $out .= "ManifestUrl={$base}/api/servers/{$item['id']}/manifest\\r\\n";
        $out .= "HandshakeUrl={$base}/api/servers/{$item['id']}/launch-handshake\\r\\n";
        $out .= "ChatUrl={$base}/api/servers/{$item['id']}/chat\\r\\n";
        $out .= "UpdateBaseUrl=" . (!empty($c['updateBaseUrl']) ? $c['updateBaseUrl'] : "{$base}/api/servers/{$item['id']}/updates") . "\\r\\n";
        $out .= "Executable=" . ($item['mainExe']['executableName'] ?? 'main.exe') . "\\r\\n";
        $out .= "ConnectServerHost=" . ($c['connectServerHost'] ?? '') . "\\r\\n";
        $out .= "ConnectServerPort=" . ($c['connectServerPort'] ?? 44405) . "\\r\\n";
        $out .= "CliTemplate=" . ($item['mainExe']['cliTemplate'] ?? 'connect /u{HOST} /p{PORT} /t{TOKEN}') . "\\r\\n";
        $out .= "MutexName=" . ($item['mainExe']['mutexName'] ?? '') . "\\r\\n";
        $out .= "ClientVersion=" . ($c['clientVersion'] ?? '1.00.00') . "\\r\\n";
        $out .= "WebsiteUrl={$sWeb}\\r\\n";
        $out .= "RegisterUrl={$sReg}\\r\\n";
        $out .= "StoreUrl={$sStore}\\r\\n";
        $out .= "RankingsUrl={$sRank}\\r\\n";
        $out .= "DiscordInvite={$sDisc}\\r\\n";
    }
    return $out;
}

$route = $_GET['route'] ?? '';
$serverId = $_GET['serverId'] ?? ($_POST['serverId'] ?? null);
$method = $_SERVER['REQUEST_METHOD'] ?? 'GET';
$bodyRaw = file_get_contents('php://input');
$body = json_decode($bodyRaw ?: '{}', true) ?: [];

$state = load_state();
$srv = find_server($state, $serverId);

switch ($route) {
    case 'state':
        sync_server_updates_dir($state, null, false);
        // Strip private webhookUrl from public state response
        $safe = $state;
        foreach ($safe['servers'] as &$s) {
            if (!empty($s['discord']['webhookUrl'])) {
                $s['discord']['webhookUrl'] = '***CONFIGURED***';
            }
        }
        unset($s);
        json_out($safe);
        break;

    case 'launcher_config':
        sync_server_updates_dir($state, null, false);
        $base = base_url();
        $safe = $state;
        foreach ($safe['servers'] as &$s) {
            if (!empty($s['discord']['webhookUrl'])) {
                $s['discord']['webhookUrl'] = '***CONFIGURED***';
            }
        }
        unset($s);
        $assetList = [];
        if (is_dir(LAUNCHER_ASSETS_DIR)) {
            foreach (scandir(LAUNCHER_ASSETS_DIR) ?: [] as $f) {
                $full = LAUNCHER_ASSETS_DIR . '/' . $f;
                if ($f === '.' || $f === '..' || !is_file($full)) continue;
                $assetList[] = [
                    'name' => $f,
                    'sizeBytes' => filesize($full),
                    'crc32' => compute_crc32_hex($full),
                    'url' => $base . '/api/launcher-assets/' . rawurlencode($f),
                    'phpUrl' => $base . '/api.php?route=launcher_asset&file=' . rawurlencode($f),
                ];
            }
        }
        $lu = get_launcher_update_info($state, $base);
        unset($lu['filePath']);
        json_out([
            'networkName' => $safe['networkName'] ?? 'MuOnline',
            'activeServerId' => $safe['activeServerId'] ?? ($srv['id'] ?? ''),
            'launcherAssetsDir' => $srv['config']['launcherAssetsDir'] ?? 'Data/launcher',
            'launcherIni' => $srv ? build_launcher_ini_text($state, $srv, $base) : '',
            'launcherUpdate' => $lu,
            'assets' => $assetList,
            'servers' => $safe['servers'] ?? [],
            'generatedAt' => gmdate('c'),
        ]);
        break;

    case 'launcher_update':
        $lu = get_launcher_update_info($state, base_url());
        unset($lu['filePath']);
        json_out($lu);
        break;

    case 'launcher_update_download':
        $lu = get_launcher_update_info($state, base_url());
        $disk = (string)($lu['filePath'] ?? '');
        if (!$lu['hasDiskBinary'] || $disk === '' || !is_file($disk)) {
            json_out(['error' => 'No Launcher.exe binary found in updates/launcher/.'], 404);
        }
        header('Content-Type: application/octet-stream');
        header('Content-Length: ' . filesize($disk));
        header('X-Mu-CRC32: ' . $lu['crc32']);
        header('X-Mu-SHA256: ' . $lu['sha256']);
        header('X-Mu-Launcher-Version: ' . $lu['version']);
        header('Content-Disposition: attachment; filename="' . basename($disk) . '"');
        readfile($disk);
        exit;

    case 'launcher_assets':
        $base = base_url();
        $assetList = [];
        if (is_dir(LAUNCHER_ASSETS_DIR)) {
            foreach (scandir(LAUNCHER_ASSETS_DIR) ?: [] as $f) {
                $full = LAUNCHER_ASSETS_DIR . '/' . $f;
                if ($f === '.' || $f === '..' || !is_file($full)) continue;
                $assetList[] = [
                    'name' => $f,
                    'sizeBytes' => filesize($full),
                    'crc32' => compute_crc32_hex($full),
                    'url' => $base . '/api/launcher-assets/' . rawurlencode($f),
                    'phpUrl' => $base . '/api.php?route=launcher_asset&file=' . rawurlencode($f),
                ];
            }
        }
        json_out(['assets' => $assetList]);
        break;

    case 'launcher_asset':
        $fileName = basename((string)($_GET['file'] ?? ''));
        $disk = $fileName !== '' ? (LAUNCHER_ASSETS_DIR . '/' . $fileName) : '';
        if ($fileName === '' || !is_file($disk)) {
            json_out(['error' => 'Launcher asset not found.'], 404);
        }
        $assetContentType = ends_with_ci($fileName, '.ico')
            ? 'image/x-icon'
            : (ends_with_ci($fileName, '.png') ? 'image/png' : 'image/jpeg');
        header('Content-Type: ' . $assetContentType);
        header('Content-Length: ' . filesize($disk));
        header('X-Mu-CRC32: ' . compute_crc32_hex($disk));
        readfile($disk);
        exit;

    case 'manifest':
        if (!$srv) json_out(['error' => 'Server not found.'], 404);
        sync_server_updates_dir($state, $srv['id'], true);
        $srv = find_server($state, $srv['id']);
        $base = base_url();
        $srvDir = UPDATES_DIR . '/' . $srv['id'];
        $files = [];
        foreach (($srv['patches'] ?? []) as $p) {
            $rel = sanitize_rel_path($p['relativePath']);
            $disk = $srvDir . '/' . $rel;
            if (is_file($disk)) {
                $p['sizeBytes'] = filesize($disk);
                $p['crc32'] = compute_crc32_hex($disk);
                $p['sha256'] = hash_file('sha256', $disk);
            }
            unset($p['content']);
            $files[] = $p;
        }
        $zipUrl = !empty($srv['fullClientZip']['archiveUrl'])
            ? $srv['fullClientZip']['archiveUrl']
            : $base . '/api/servers/' . $srv['id'] . '/client-package.zip';
        $updUrl = !empty($srv['config']['updateBaseUrl'])
            ? $srv['config']['updateBaseUrl']
            : $base . '/api/servers/' . $srv['id'] . '/updates';
        json_out([
            'serverId' => $srv['id'],
            'serverName' => $srv['config']['serverName'],
            'shortCode' => $srv['shortCode'],
            'clientVersion' => $srv['config']['clientVersion'],
            'minLauncherVersion' => $srv['config']['minLauncherVersion'],
            'maintenanceMode' => (bool)$srv['config']['maintenanceMode'],
            'maintenanceMessage' => $srv['config']['maintenanceMessage'],
            'connectServerHost' => $srv['config']['connectServerHost'],
            'connectServerPort' => (int)$srv['config']['connectServerPort'],
            'updateBaseUrl' => $updUrl,
            'clientZipUrl' => $zipUrl,
            'mainExe' => $srv['mainExe'],
            'files' => $files,
            'generatedAt' => gmdate('c'),
        ]);
        break;

    case 'patchlist':
        if (!$srv) { http_response_code(404); exit('Server not found'); }
        header('Content-Type: text/plain; charset=utf-8');
        $updUrl = !empty($srv['config']['updateBaseUrl'])
            ? rtrim($srv['config']['updateBaseUrl'], '/')
            : base_url() . '/api/servers/' . $srv['id'] . '/updates';
        echo "BaseURL={$updUrl}\\r\\n";
        foreach (($srv['patches'] ?? []) as $p) {
            echo "{$p['relativePath']}|{$p['sizeBytes']}|{$p['crc32']}|" . (!empty($p['required']) ? '1' : '0') . "\\r\\n";
        }
        exit;

    case 'update_file':
        if (!$srv) json_out(['error' => 'Server not found.'], 404);
        $rel = sanitize_rel_path((string)($_GET['file'] ?? ''));
        $disk = UPDATES_DIR . '/' . $srv['id'] . '/' . $rel;
        if ($rel && is_file($disk)) {
            header('Content-Type: application/octet-stream');
            header('Content-Length: ' . filesize($disk));
            header('X-Mu-CRC32: ' . compute_crc32_hex($disk));
            readfile($disk);
            exit;
        }
        foreach (($srv['patches'] ?? []) as $p) {
            if (strcasecmp(sanitize_rel_path($p['relativePath']), $rel) === 0) {
                $content = $p['content'] ?? $p['relativePath'];
                header('Content-Type: application/octet-stream');
                header('X-Mu-CRC32: ' . $p['crc32']);
                echo $content;
                exit;
            }
        }
        json_out(['error' => 'Patch file not found.'], 404);
        break;

    case 'client_zip':
        if (!$srv) json_out(['error' => 'Server not found.'], 404);
        $pkgName = $srv['fullClientZip']['packageName'] ?: ($srv['id'] . '-FullClient.zip');
        $preBuilt = CLIENTS_DIR . '/' . basename($pkgName);
        if (is_file($preBuilt)) {
            header('Content-Type: application/zip');
            header('Content-Length: ' . filesize($preBuilt));
            header('Content-Disposition: attachment; filename="' . basename($pkgName) . '"');
            readfile($preBuilt);
            exit;
        }
        if (!class_exists('ZipArchive')) {
            json_out(['error' => 'Enable extension=zip in XAMPP php.ini or place pre-built .zip in /clients/.'], 500);
        }
        $tmp = tempnam(sys_get_temp_dir(), 'muzip_');
        $zip = new ZipArchive();
        $zip->open($tmp, ZipArchive::OVERWRITE);
        $srvDir = UPDATES_DIR . '/' . $srv['id'];
        foreach (($srv['patches'] ?? []) as $p) {
            $rel = sanitize_rel_path($p['relativePath']);
            $disk = $srvDir . '/' . $rel;
            if (is_file($disk)) $zip->addFile($disk, $rel);
            else $zip->addFromString($rel, $p['content'] ?? $rel);
        }
        if (($srv['clientConfigFormat'] ?? '') === 'settings_ini_s6') {
            $zip->addFromString('Settings.ini', serialize_settings_ini($srv['settingsIni'] ?? []));
        } else {
            $zip->addFromString('config.ini', serialize_config_ini($srv['rootConfigIni'] ?? []));
        }
        $zip->close();
        header('Content-Type: application/zip');
        header('Content-Length: ' . filesize($tmp));
        header('Content-Disposition: attachment; filename="' . basename($pkgName) . '"');
        readfile($tmp);
        @unlink($tmp);
        exit;

    case 'config_ini':
        if (!$srv) { http_response_code(404); exit('Server not found'); }
        header('Content-Type: text/plain; charset=utf-8');
        header('Content-Disposition: attachment; filename="config.ini"');
        echo serialize_config_ini($srv['rootConfigIni'] ?? []);
        exit;

    case 'settings_ini':
        if (!$srv) { http_response_code(404); exit('Server not found'); }
        header('Content-Type: text/plain; charset=utf-8');
        header('Content-Disposition: attachment; filename="Settings.ini"');
        echo serialize_settings_ini($srv['settingsIni'] ?? []);
        exit;

    case 'launcher_ini':
        if (!$srv) { http_response_code(404); exit('Server not found'); }
        header('Content-Type: text/plain; charset=utf-8');
        header('Content-Disposition: attachment; filename="launcher.ini"');
        echo build_launcher_ini_text($state, $srv, base_url());
        exit;

    case 'export_launcher_kit':
        $entries = json_decode(base64_decode(LAUNCHER_KIT_B64) ?: '{}', true);
        if (!is_array($entries) || empty($entries)) {
            json_out(['error' => 'Launcher kit template missing.'], 500);
        }
        if ($srv) {
            $assetsRel = trim(str_replace('\\\\', '/', (string)($srv['config']['launcherAssetsDir'] ?? 'Data/launcher')), '/');
            $entries[$assetsRel . '/launcher.ini'] = build_launcher_ini_text($state, $srv, base_url());
        }
        $safe = preg_replace('/[^a-z0-9]+/i', '-', (string)($state['networkName'] ?? 'MuOnline'));
        $safe = trim((string)$safe, '-') ?: 'MuOnline';
        stream_zip_entries($safe . '-Launcher-Bootstrapper.zip', $entries);
        break;

    case 'export_xampp_package':
        $entries = [];
        foreach (['index.php', '.htaccess', 'api.php', 'admin.php', 'XAMPP-SETUP.md', 'index.html'] as $rootFile) {
            $fp = __DIR__ . '/' . $rootFile;
            if (is_file($fp)) {
                $content = file_get_contents($fp);
                if ($rootFile === 'index.html' && strpos((string)$content, '/src/main.tsx') !== false) {
                    continue;
                }
                $entries[$rootFile] = $content;
            }
        }
        if (!isset($entries['index.html']) && is_file(__DIR__ . '/dist/index.html')) {
            $entries['index.html'] = file_get_contents(__DIR__ . '/dist/index.html');
        }
        $assetDirs = [
            __DIR__ . '/assets' => 'assets',
            __DIR__ . '/dist/assets' => 'assets',
            __DIR__ . '/launcher-assets' => 'launcher-assets',
        ];
        foreach ($assetDirs as $dirPath => $zipPrefix) {
            if (!is_dir($dirPath)) continue;
            foreach (scandir($dirPath) ?: [] as $f) {
                if ($f === '.' || $f === '..') continue;
                $full = $dirPath . '/' . $f;
                if (is_file($full) && !isset($entries[$zipPrefix . '/' . $f])) {
                    $entries[$zipPrefix . '/' . $f] = file_get_contents($full);
                }
            }
        }
        $entries['data/webserver-state.json'] = json_encode($state, JSON_PRETTY_PRINT | JSON_UNESCAPED_SLASHES);
        $entries['clients/README.txt'] = "Drop pre-packaged full client .zip archives here.\\n";
        $safe = preg_replace('/[^a-z0-9]+/i', '-', (string)($state['networkName'] ?? 'MuOnline'));
        $safe = trim((string)$safe, '-') ?: 'MuOnline';
        stream_zip_entries($safe . '-XAMPP-htdocs.zip', $entries);
        break;

    case 'chat':
        if (!$srv) json_out(['error' => 'Server not found.'], 404);
        if ($method === 'GET') {
            $msgs = recent_chat($srv['chatMessages'] ?? []);
            $disc = $srv['discord'] ?? [];
            unset($disc['webhookUrl']);
            json_out(['messages' => $msgs, 'discord' => $disc]);
        }
        if ($method === 'POST') {
            $author = trim((string)($body['author'] ?? 'Adventurer'));
            $text = trim((string)($body['text'] ?? ''));
            $channel = (string)($body['channel'] ?? 'Global');
            $classId = trim((string)($body['characterClassId'] ?? 'dark-knight'));
            $className = trim((string)($body['characterClass'] ?? 'Dark Knight'));
            if (strlen($author) < 2 || strlen($text) === 0 || strlen($text) > 240) {
                json_out(['error' => 'Author (2-24 chars) and message (1-240 chars) required.'], 400);
            }
            $msg = [
                'id' => 'chat-' . bin2hex(random_bytes(4)),
                'serverId' => $srv['id'],
                'author' => $author,
                'role' => 'player',
                'channel' => $channel,
                'characterClassId' => $classId !== '' ? $classId : 'dark-knight',
                'characterClass' => $className !== '' ? $className : 'Dark Knight',
                'text' => $text,
                'timestamp' => gmdate('c'),
                'source' => 'launcher',
            ];
            $relayed = false;
            foreach ($state['servers'] as &$item) {
                if ($item['id'] === $srv['id']) {
                    $item['chatMessages'] = recent_chat(array_merge($item['chatMessages'] ?? [], [$msg]));
                    if (!empty($item['discord']['enabled']) && !empty($item['discord']['bridgeChatToDiscord']) && !empty($item['discord']['webhookUrl'])) {
                        $res = post_discord_webhook($item['discord']['webhookUrl'], [
                            'username' => $item['config']['serverName'] . ' Launcher',
                            'content' => "**[{$channel}] {$author}**: {$text}",
                        ]);
                        $relayed = (bool)$res['ok'];
                    }
                    $updated = $item['chatMessages'];
                    break;
                }
            }
            save_state($state);
            json_out(['messages' => $updated ?? [], 'discordRelayed' => $relayed]);
        }
        break;

    case 'discord_inbound':
        if (!$srv) json_out(['error' => 'Server not found.'], 404);
        $author = trim((string)($body['author'] ?? 'DiscordUser'));
        $text = trim((string)($body['text'] ?? ''));
        if (!$text) json_out(['error' => 'Message text required.'], 400);
        $msg = [
            'id' => 'dc-' . bin2hex(random_bytes(4)),
            'serverId' => $srv['id'],
            'author' => $author,
            'role' => 'discord',
            'channel' => 'Discord',
            'characterClass' => 'Discord',
            'text' => substr($text, 0, 240),
            'timestamp' => gmdate('c'),
            'source' => 'discord',
        ];
        foreach ($state['servers'] as &$item) {
            if ($item['id'] === $srv['id']) {
                $item['chatMessages'] = recent_chat(array_merge($item['chatMessages'] ?? [], [$msg]));
                $updated = $item['chatMessages'];
                break;
            }
        }
        save_state($state);
        json_out(['messages' => $updated ?? []]);
        break;

    case 'discord_widget':
        if (!$srv) json_out(['error' => 'Server not found.'], 404);
        $guildId = trim((string)($srv['discord']['guildId'] ?? ''));
        if (!$guildId) json_out(['enabled' => false, 'presenceCount' => 0]);
        $raw = @file_get_contents("https://discord.com/api/guilds/{$guildId}/widget.json");
        $widget = $raw ? json_decode($raw, true) : null;
        json_out([
            'enabled' => is_array($widget),
            'name' => $widget['name'] ?? $srv['config']['serverName'],
            'presenceCount' => (int)($widget['presence_count'] ?? 0),
            'instantInvite' => $widget['instant_invite'] ?? ($srv['discord']['inviteUrl'] ?? ''),
        ]);
        break;

    case 'handshake':
        if (!$srv) json_out(['error' => 'Server not found.'], 404);
        $maint = !empty($srv['config']['maintenanceMode']);
        $token = $maint ? '' : ('MU-' . strtoupper(bin2hex(random_bytes(6))));
        $args = str_replace(
            ['{HOST}', '{PORT}', '{TOKEN}'],
            [$srv['config']['connectServerHost'], (string)$srv['config']['connectServerPort'], $token],
            $srv['mainExe']['cliTemplate'] ?? 'connect /u{HOST} /p{PORT} /t{TOKEN}'
        );
        $clientDir = (string)($body['clientDirectory'] ?? $srv['defaultInstallDir'] ?? 'C:\\\\Games\\\\AethelgardMU');
        $exeName = (string)($srv['mainExe']['executableName'] ?? 'main.exe');
        $rootCfg = $body['rootConfigIni'] ?? $srv['rootConfigIni'] ?? [];
        $g = $rootCfg['graphics'] ?? [];
        $presetMap = [0 => 'Low', 1 => 'Medium', 2 => 'High', 3 => 'Ultra'];
        $presetIdx = (int)($g['GraphicsPreset'] ?? 2);
        $cfgFmt = (string)($body['configFormat'] ?? $srv['clientConfigFormat'] ?? 'config_ini_v4');
        $isS6 = $cfgFmt === 'settings_ini_s6';
        json_out([
            'allowed' => !$maint,
            'serverId' => $srv['id'],
            'serverName' => $srv['config']['serverName'],
            'reason' => $maint ? ($srv['config']['maintenanceMessage'] ?? 'Server maintenance active.') : null,
            'launchToken' => $token,
            'commandLine' => $exeName . ' ' . $args,
            'executablePath' => rtrim($clientDir, '\\\\/') . '\\\\' . $exeName,
            'workingDirectory' => $clientDir,
            'mutexName' => (string)($srv['mainExe']['mutexName'] ?? 'WZ_MU_CLIENT'),
            'uacElevation' => !empty($srv['mainExe']['requireAdmin']) ? 'requireAdministrator' : 'asInvoker',
            'registryWrites' => [],
            'rootConfigSummary' => [
                'path' => rtrim($clientDir, '\\\\/') . '\\\\' . ($isS6 ? 'Settings.ini' : 'config.ini'),
                'configFileName' => $isS6 ? 'Settings.ini' : 'config.ini',
                'presetLabel' => $isS6 ? 'Settings.ini (S6)' : ($presetMap[$presetIdx] ?? 'High'),
                'fpsTarget' => (int)($g['FpsTarget'] ?? 60),
                'newEngine' => ((int)($g['NewEngine'] ?? 1)) === 1,
                'borderless' => ((int)($g['Borderless'] ?? 0)) === 1,
                'languageCode' => (string)($rootCfg['languageCode'] ?? 'Eng'),
            ],
            'checks' => [
                [
                    'id' => 'maintenance',
                    'label' => 'Server Availability Gate',
                    'passed' => !$maint,
                    'detail' => $maint ? ($srv['config']['maintenanceMessage'] ?? 'Maintenance') : 'Online and accepting connections.',
                ],
                [
                    'id' => 'xampp-api',
                    'label' => 'XAMPP Apache/PHP Token Authority',
                    'passed' => true,
                    'detail' => $maint ? 'Blocked' : "Session token {$token} issued via PHP.",
                ],
            ],
            'issuedAt' => gmdate('c'),
        ], $maint ? 403 : 200);
        break;

    case 'admin_active_server':
        $nextId = trim((string)($body['serverId'] ?? ''));
        $found = false;
        foreach ($state['servers'] as $candidate) {
            if ($candidate['id'] === $nextId) {
                $found = true;
                break;
            }
        }
        if (!$found) json_out(['error' => 'Server not found.'], 404);
        $state['activeServerId'] = $nextId;
        save_state($state);
        json_out($state);
        break;

    case 'admin_servers':
        $name = trim((string)($body['serverName'] ?? ''));
        $host = trim((string)($body['connectServerHost'] ?? ''));
        $port = (int)($body['connectServerPort'] ?? 44405);
        if (!$name || !$host) json_out(['error' => 'serverName and connectServerHost are required.'], 400);
        $baseSrv = $srv ?: $state['servers'][0];
        $newId = 'srv-' . bin2hex(random_bytes(3));
        $clone = $baseSrv;
        $clone['id'] = $newId;
        $clone['shortCode'] = strtoupper(trim((string)($body['shortCode'] ?? 'NEW')));
        $clone['seasonBadge'] = (string)($body['seasonLabel'] ?? $clone['seasonBadge']);
        $clone['tagline'] = (string)($body['tagline'] ?? $clone['tagline']);
        $clone['config']['serverName'] = $name;
        $clone['config']['connectServerHost'] = $host;
        $clone['config']['connectServerPort'] = $port > 0 ? $port : 44405;
        $clone['config']['seasonLabel'] = $clone['seasonBadge'];
        $state['servers'][] = $clone;
        $state['activeServerId'] = $newId;
        save_state($state);
        json_out($state);
        break;

    case 'admin_delete_server':
        if (!$srv) json_out(['error' => 'Server not found.'], 404);
        if (count($state['servers']) <= 1) json_out(['error' => 'Cannot delete the last server.'], 400);
        $state['servers'] = array_values(array_filter($state['servers'], function ($s) use ($srv) {
            return $s['id'] !== $srv['id'];
        }));
        if ($state['activeServerId'] === $srv['id']) {
            $state['activeServerId'] = $state['servers'][0]['id'];
        }
        save_state($state);
        json_out($state);
        break;

    case 'admin_config':
        if (!$srv) json_out(['error' => 'Server not found.'], 404);
        foreach (['websiteUrl', 'discordUrl', 'registerUrl', 'storeUrl', 'rankingsUrl'] as $lk) {
            if (isset($body[$lk]) && trim((string)$body[$lk]) !== '' && sanitize_external_link((string)$body[$lk]) === '') {
                json_out(['error' => "Invalid URL scheme for {$lk}."], 400);
            }
        }
        foreach ($state['servers'] as &$item) {
            if ($item['id'] === $srv['id']) {
                $item['config'] = array_merge($item['config'], $body);
                foreach (['websiteUrl', 'discordUrl', 'registerUrl', 'storeUrl', 'rankingsUrl'] as $lk) {
                    if (isset($item['config'][$lk])) {
                        $item['config'][$lk] = sanitize_external_link((string)$item['config'][$lk]);
                    }
                }
                if (isset($body['discordUrl']) && trim((string)$body['discordUrl']) !== '') {
                    $item['discord']['inviteUrl'] = sanitize_external_link((string)$body['discordUrl']);
                }
                break;
            }
        }
        unset($item);
        save_state($state);
        json_out($state);
        break;

    case 'admin_full_client_zip':
        if (!$srv) json_out(['error' => 'Server not found.'], 404);
        foreach ($state['servers'] as &$item) {
            if ($item['id'] === $srv['id']) {
                if (isset($body['defaultInstallDir'])) {
                    $item['defaultInstallDir'] = (string)$body['defaultInstallDir'];
                    unset($body['defaultInstallDir']);
                }
                $item['fullClientZip'] = array_merge($item['fullClientZip'], $body);
                break;
            }
        }
        save_state($state);
        json_out($state);
        break;

    case 'admin_main_exe':
        if (!$srv) json_out(['error' => 'Server not found.'], 404);
        foreach ($state['servers'] as &$item) {
            if ($item['id'] === $srv['id']) {
                $item['mainExe'] = array_merge($item['mainExe'], $body);
                break;
            }
        }
        save_state($state);
        json_out($state);
        break;

    case 'admin_discord':
        if (!$srv) json_out(['error' => 'Server not found.'], 404);
        foreach ($state['servers'] as &$item) {
            if ($item['id'] === $srv['id']) {
                $item['discord'] = array_merge($item['discord'] ?? [], $body);
                if (!empty($body['inviteUrl'])) {
                    $item['config']['discordUrl'] = trim((string)$body['inviteUrl']);
                }
                break;
            }
        }
        save_state($state);
        json_out($state);
        break;

    case 'admin_news':
        if (!$srv) json_out(['error' => 'Server not found.'], 404);
        $title = trim((string)($body['title'] ?? ''));
        $summary = trim((string)($body['summary'] ?? ''));
        if (!$title || !$summary) json_out(['error' => 'Title and summary required.'], 400);
        $newsItem = [
            'id' => 'news-' . bin2hex(random_bytes(4)),
            'title' => $title,
            'category' => (string)($body['category'] ?? 'Notice'),
            'summary' => $summary,
            'publishedAt' => gmdate('Y-m-d'),
        ];
        foreach ($state['servers'] as &$item) {
            if ($item['id'] === $srv['id']) {
                array_unshift($item['news'], $newsItem);
                break;
            }
        }
        save_state($state);
        json_out($state);
        break;

    case 'admin_news_item':
        if (!$srv) json_out(['error' => 'Server not found.'], 404);
        $itemId = (string)($_GET['itemId'] ?? '');
        foreach ($state['servers'] as &$item) {
            if ($item['id'] === $srv['id']) {
                $item['news'] = array_values(array_filter($item['news'], function ($n) use ($itemId) {
                    return $n['id'] !== $itemId;
                }));
                break;
            }
        }
        save_state($state);
        json_out($state);
        break;

    case 'admin_realm_item':
        if (!$srv) json_out(['error' => 'Server not found.'], 404);
        $itemId = (string)($_GET['itemId'] ?? '');
        foreach ($state['servers'] as &$item) {
            if ($item['id'] === $srv['id']) {
                foreach ($item['realms'] as &$realm) {
                    if ($realm['id'] === $itemId && isset($body['online'])) {
                        $realm['online'] = (bool)$body['online'];
                    }
                }
                break;
            }
        }
        save_state($state);
        json_out($state);
        break;

    case 'admin_bump_version':
        if (!$srv) json_out(['error' => 'Server not found.'], 404);
        foreach ($state['servers'] as &$item) {
            if ($item['id'] === $srv['id']) {
                $parts = explode('.', (string)$item['config']['clientVersion']);
                $last = (int)array_pop($parts);
                $parts[] = str_pad((string)($last + 1), 2, '0', STR_PAD_LEFT);
                $item['config']['clientVersion'] = implode('.', $parts);
                break;
            }
        }
        save_state($state);
        json_out($state);
        break;

    case 'admin_patches':
        if (!$srv) json_out(['error' => 'Server not found.'], 404);
        $rel = sanitize_rel_path((string)($body['relativePath'] ?? ''));
        if (!$rel) json_out(['error' => 'relativePath required.'], 400);
        $content = (string)($body['content'] ?? $rel);
        $patchEntry = [
            'id' => 'p-' . bin2hex(random_bytes(4)),
            'relativePath' => $rel,
            'category' => (string)($body['category'] ?? 'data'),
            'version' => (string)($body['version'] ?? $srv['config']['clientVersion']),
            'sizeBytes' => strlen($content),
            'crc32' => strtoupper(hash('crc32b', $content)),
            'sha256' => hash('sha256', $content),
            'required' => isset($body['required']) ? (bool)$body['required'] : true,
            'updatedAt' => gmdate('c'),
            'content' => $content,
        ];
        foreach ($state['servers'] as &$item) {
            if ($item['id'] === $srv['id']) {
                $item['patches'][] = $patchEntry;
                break;
            }
        }
        save_state($state);
        json_out(['state' => $state, 'patch' => $patchEntry]);
        break;

    case 'admin_patch_item':
        if (!$srv) json_out(['error' => 'Server not found.'], 404);
        $itemId = (string)($_GET['itemId'] ?? '');
        foreach ($state['servers'] as &$item) {
            if ($item['id'] === $srv['id']) {
                $item['patches'] = array_values(array_filter($item['patches'], function ($p) use ($itemId) {
                    return $p['id'] !== $itemId;
                }));
                break;
            }
        }
        save_state($state);
        json_out($state);
        break;

    case 'admin_scan':
        if (!$srv) json_out(['error' => 'Server not found.'], 404);
        $scanStats = sync_server_updates_dir($state, $srv['id'], true);
        json_out(['ok' => true, 'serverId' => $srv['id'], 'scannedCount' => $scanStats['totalDiskFiles'], 'stats' => $scanStats, 'state' => $state]);
        break;

    case 'admin_scan_all':
        $scanStats = sync_server_updates_dir($state, null, true);
        json_out(['ok' => true, 'scannedCount' => $scanStats['totalDiskFiles'], 'stats' => $scanStats, 'state' => $state]);
        break;

    case 'admin_launcher_update':
        if (!is_dir(LAUNCHER_UPDATES_DIR)) @mkdir(LAUNCHER_UPDATES_DIR, 0775, true);
        if (!empty($body['contentBase64'])) {
            $rawB64 = (string)$body['contentBase64'];
            if (strpos($rawB64, ',') !== false) {
                $partsB64 = explode(',', $rawB64);
                $rawB64 = (string)end($partsB64);
            }
            $decoded = base64_decode($rawB64);
            if ($decoded !== false && strlen($decoded) > 0) {
                file_put_contents(LAUNCHER_UPDATES_DIR . '/Launcher.exe', $decoded);
            }
        }
        if (!empty($body['version'])) {
            file_put_contents(LAUNCHER_UPDATES_DIR . '/version.txt', trim((string)$body['version']) . "\\n");
        }
        $lu = get_launcher_update_info($state, base_url());
        unset($lu['filePath']);
        $state['launcherUpdate'] = $lu;
        @save_state($state);
        json_out(['launcherUpdate' => $lu, 'state' => $state]);
        break;

    case 'admin_discord_test':
        if (!$srv) json_out(['error' => 'Server not found.'], 404);
        $hook = (string)($srv['discord']['webhookUrl'] ?? '');
        $res = post_discord_webhook($hook, [
            'username' => $srv['config']['serverName'] . ' Launcher',
            'content' => "XAMPP Discord Bridge test ping from **{$srv['config']['serverName']}** ({$srv['shortCode']})!",
        ]);
        json_out($res, $res['ok'] ? 200 : 400);
        break;

    default:
        json_out(['service' => 'MuOnline XAMPP Launcher API', 'servers' => count($state['servers'])]);
}
`;
}

export function generateXamppIndexPhp(state: WebServerState): string {
  return `<?php
/**
 * ============================================================================
 * ${state.networkName} — XAMPP Web Entrypoint (index.php)
 * Prevents white/blank pages in Apache:
 *   1) Serves the compiled SPA (index.html or dist/index.html) when present.
 *   2) Otherwise renders a ready-to-use PHP WebServer & Launcher status portal.
 * ============================================================================
 */
$builtLocal = __DIR__ . '/index.html';
$builtDist = __DIR__ . '/dist/index.html';

if (is_file($builtLocal)) {
    $html = file_get_contents($builtLocal);
    if ($html !== false && strpos($html, '/src/main.tsx') === false) {
        header('Content-Type: text/html; charset=utf-8');
        echo $html;
        exit;
    }
}

if (is_file($builtDist)) {
    $html = file_get_contents($builtDist);
    if ($html !== false) {
        $html = str_replace(['href="./assets/', 'src="./assets/', 'href="/assets/', 'src="/assets/'], ['href="./dist/assets/', 'src="./dist/assets/', 'href="./dist/assets/', 'src="./dist/assets/'], $html);
        header('Content-Type: text/html; charset=utf-8');
        echo $html;
        exit;
    }
}

$stateFile = __DIR__ . '/data/webserver-state.json';
$state = is_file($stateFile) ? json_decode(file_get_contents($stateFile), true) : null;
$servers = is_array($state['servers'] ?? null) ? $state['servers'] : [];
?>
<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${state.networkName} — XAMPP WebServer Portal</title>
  <style>
    body { margin: 0; font-family: system-ui, -apple-system, sans-serif; background: #010A13; color: #F0E6D2; padding: 32px 20px; }
    .wrap { max-width: 820px; margin: 0 auto; }
    .panel { background: #091428; border: 1px solid #785A28; padding: 24px; border-radius: 4px; margin-bottom: 20px; }
    h1 { margin: 0 0 8px; color: #C8AA6E; font-size: 22px; letter-spacing: 0.04em; text-transform: uppercase; }
    p { color: #A09B8C; font-size: 14px; line-height: 1.5; }
    code { background: #010A13; border: 1px solid #1E2837; padding: 2px 6px; color: #0AC8B9; font-size: 13px; }
    .btn { display: inline-block; background: #C8AA6E; color: #010A13; font-weight: 700; text-decoration: none; padding: 10px 16px; border-radius: 3px; font-size: 13px; margin-right: 10px; margin-top: 10px; }
    .btn-cyan { background: #0AC8B9; }
    .srv { border-top: 1px solid #1E2837; padding-top: 12px; margin-top: 12px; display: flex; justify-content: space-between; align-items: center; gap: 12px; flex-wrap: wrap; }
  </style>
</head>
<body>
  <div class="wrap">
    <div class="panel">
      <h1>${state.networkName} — XAMPP WebServer Ready</h1>
      <p>
        Apache + PHP <?= PHP_VERSION ?> is active. To load the full interactive Hextech web UI directly in XAMPP, run
        <code>npm run build</code> (or extract the <strong>XAMPP htdocs (.zip)</strong> download into this folder so the compiled <code>index.html</code> + <code>assets/</code> are present).
      </p>
      <a class="btn btn-cyan" href="admin.php">Open PHP Control Panel (admin.php)</a>
      <a class="btn" href="api.php?route=state">Inspect JSON API (api.php?route=state)</a>
    </div>
    <?php if (!empty($servers)): ?>
    <div class="panel">
      <h2 style="margin-top:0; font-size:15px; color:#C8AA6E;">Configured Game Servers (<?= count($servers) ?>)</h2>
      <?php foreach ($servers as $srv): ?>
      <div class="srv">
        <div>
          <strong><?= htmlspecialchars($srv['config']['serverName']) ?></strong>
          <span style="color:#A09B8C; font-size:13px;">(<?= htmlspecialchars($srv['shortCode']) ?> · v<?= htmlspecialchars($srv['config']['clientVersion']) ?>)</span>
        </div>
        <div>
          <a class="btn" style="margin-top:0; padding:6px 10px; font-size:12px;" href="api.php?route=launcher_ini&serverId=<?= urlencode($srv['id']) ?>">launcher.ini</a>
          <a class="btn btn-cyan" style="margin-top:0; padding:6px 10px; font-size:12px;" href="api.php?route=client_zip&serverId=<?= urlencode($srv['id']) ?>">Download .zip</a>
        </div>
      </div>
      <?php endforeach; ?>
    </div>
    <?php endif; ?>
  </div>
</body>
</html>
`;
}

export function generateXamppAdminPhp(state: WebServerState): string {
  return `<?php
/**
 * Standalone XAMPP Apache + PHP Admin Console for ${state.networkName}
 * Open: http://localhost/<your-folder>/admin.php
 */
$stateFile = __DIR__ . '/data/webserver-state.json';
$state = file_exists($stateFile) ? json_decode(file_get_contents($stateFile), true) : ['networkName' => '${state.networkName}', 'servers' => []];
$message = '';

if ($_SERVER['REQUEST_METHOD'] === 'POST' && isset($_POST['action'])) {
    $srvId = $_POST['serverId'] ?? '';
    foreach ($state['servers'] as &$srv) {
        if ($srv['id'] !== $srvId) continue;
        if ($_POST['action'] === 'save_links') {
            $clean = function ($v) {
                $t = trim((string)$v);
                return preg_match('/^(javascript|vbscript|data):/i', $t) ? '' : $t;
            };
            $srv['config']['websiteUrl'] = $clean($_POST['website_url'] ?? '');
            $srv['config']['discordUrl'] = $clean($_POST['discord_url'] ?? '');
            $srv['config']['registerUrl'] = $clean($_POST['register_url'] ?? '');
            $srv['config']['storeUrl'] = $clean($_POST['store_url'] ?? '');
            $srv['config']['rankingsUrl'] = $clean($_POST['rankings_url'] ?? '');
            if ($srv['config']['discordUrl'] !== '') {
                $srv['discord']['inviteUrl'] = $srv['config']['discordUrl'];
            }
            file_put_contents($stateFile, json_encode($state, JSON_PRETTY_PRINT | JSON_UNESCAPED_SLASHES), LOCK_EX);
            $message = "Saved Portal/Discord/Register/Store/Rankings links for {$srv['config']['serverName']}.";
        }
        if ($_POST['action'] === 'save_discord') {
            $srv['discord']['enabled'] = isset($_POST['discord_enabled']);
            $srv['discord']['inviteUrl'] = trim($_POST['discord_invite'] ?? '');
            $srv['discord']['guildId'] = trim($_POST['discord_guild'] ?? '');
            $srv['discord']['channelName'] = trim($_POST['discord_channel'] ?? '#global-chat');
            if (trim($_POST['discord_webhook'] ?? '') !== '') {
                $srv['discord']['webhookUrl'] = trim($_POST['discord_webhook']);
            }
            $srv['discord']['bridgeChatToDiscord'] = isset($_POST['discord_bridge']);
            $srv['config']['discordUrl'] = $srv['discord']['inviteUrl'];
            file_put_contents($stateFile, json_encode($state, JSON_PRETTY_PRINT | JSON_UNESCAPED_SLASHES), LOCK_EX);
            $message = "Saved Discord settings for {$srv['config']['serverName']}.";
        }
    }
}
?>
<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <title>${state.networkName} — XAMPP WebServer Admin</title>
  <style>
    body { font-family: system-ui, sans-serif; background: #010A13; color: #F0E6D2; margin: 0; padding: 24px; }
    .wrap { max-width: 960px; margin: 0 auto; }
    .card { background: #091428; border: 1px solid #463714; padding: 18px; margin-bottom: 18px; border-radius: 4px; }
    h1, h2 { color: #C8AA6E; margin-top: 0; }
    input[type="text"], input[type="url"] { width: 100%; padding: 8px; background: #010A13; border: 1px solid #1E2837; color: #F0E6D2; margin: 6px 0 12px; box-sizing: border-box; }
    button, .btn { background: #C8AA6E; color: #010A13; border: 0; padding: 8px 14px; font-weight: 700; cursor: pointer; text-decoration: none; display: inline-block; font-size: 13px; }
    .btn-cyan { background: #0AC8B9; }
    .muted { color: #A09B8C; font-size: 13px; }
    .ok { background: #033A47; border: 1px solid #0AC8B9; padding: 10px; margin-bottom: 16px; }
  </style>
</head>
<body>
<div class="wrap">
  <h1>${state.networkName} — XAMPP Control Panel</h1>
  <p class="muted">Running under Apache + PHP <?= PHP_VERSION ?> · mod_rewrite API + CRC32 AutoUpdate + Game Chat + Discord Bridge</p>
  <?php if ($message): ?><div class="ok"><?= htmlspecialchars($message) ?></div><?php endif; ?>

  <?php foreach ($state['servers'] as $srv): ?>
  <div class="card">
    <h2><?= htmlspecialchars($srv['config']['serverName']) ?> (<?= htmlspecialchars($srv['shortCode']) ?> · v<?= htmlspecialchars($srv['config']['clientVersion']) ?>)</h2>
    <p class="muted">
      Updates Folder: <code>updates/<?= htmlspecialchars($srv['id']) ?>/</code> ·
      Client .zip: <code>clients/<?= htmlspecialchars($srv['fullClientZip']['packageName']) ?></code>
    </p>
    <p>
      <a class="btn btn-cyan" href="api.php?route=manifest&serverId=<?= urlencode($srv['id']) ?>" target="_blank">View JSON Manifest</a>
      <a class="btn" href="api.php?route=launcher_ini&serverId=<?= urlencode($srv['id']) ?>">Download launcher.ini</a>
      <a class="btn" href="api.php?route=admin_scan&serverId=<?= urlencode($srv['id']) ?>" target="_blank">Rescan updates/ CRC32</a>
    </p>
    <form method="post" style="margin-bottom:18px; border-bottom:1px solid #1E2837; padding-bottom:16px;">
      <input type="hidden" name="action" value="save_links" />
      <input type="hidden" name="serverId" value="<?= htmlspecialchars($srv['id']) ?>" />
      <h3 style="color:#0AC8B9; font-size:14px; margin:0 0 10px;">Launcher Button Links (Portal, Discord, Register, Store, Rankings)</h3>
      <label>Portal URL</label>
      <input type="text" name="website_url" value="<?= htmlspecialchars($srv['config']['websiteUrl'] ?? '') ?>" placeholder="https://aethelgardmu.net" />
      <label>Discord Invite URL</label>
      <input type="text" name="discord_url" value="<?= htmlspecialchars($srv['config']['discordUrl'] ?? ($srv['discord']['inviteUrl'] ?? '')) ?>" placeholder="https://discord.gg/..." />
      <label>Register Button URL</label>
      <input type="text" name="register_url" value="<?= htmlspecialchars($srv['config']['registerUrl'] ?? '') ?>" placeholder="/register or https://..." />
      <label>Store Button URL</label>
      <input type="text" name="store_url" value="<?= htmlspecialchars($srv['config']['storeUrl'] ?? '') ?>" placeholder="/store or https://..." />
      <label>Rankings Button URL</label>
      <input type="text" name="rankings_url" value="<?= htmlspecialchars($srv['config']['rankingsUrl'] ?? '') ?>" placeholder="/rankings or https://..." />
      <button type="submit">Save Button Links</button>
    </form>
    <form method="post">
      <input type="hidden" name="action" value="save_discord" />
      <input type="hidden" name="serverId" value="<?= htmlspecialchars($srv['id']) ?>" />
      <label><input type="checkbox" name="discord_enabled" <?= !empty($srv['discord']['enabled']) ? 'checked' : '' ?> /> Enable Discord Integration</label><br />
      <label><input type="checkbox" name="discord_bridge" <?= !empty($srv['discord']['bridgeChatToDiscord']) ? 'checked' : '' ?> /> Bridge Launcher Chat to Discord Webhook</label><br /><br />
      <label>Discord Invite URL</label>
      <input type="url" name="discord_invite" value="<?= htmlspecialchars($srv['discord']['inviteUrl'] ?? '') ?>" />
      <label>Discord Guild ID (for live online widget)</label>
      <input type="text" name="discord_guild" value="<?= htmlspecialchars($srv['discord']['guildId'] ?? '') ?>" />
      <label>Channel Label</label>
      <input type="text" name="discord_channel" value="<?= htmlspecialchars($srv['discord']['channelName'] ?? '#global-chat') ?>" />
      <label>Discord Webhook URL (leave blank to keep current)</label>
      <input type="url" name="discord_webhook" placeholder="https://discord.com/api/webhooks/..." />
      <button type="submit">Save Discord Settings</button>
    </form>
  </div>
  <?php endforeach; ?>
</div>
</body>
</html>
`;
}

export function generateXamppSetupMd(state: WebServerState, basePath?: string): string {
  const folder = normalizeBasePath(basePath).replace(/^\//, '') || 'mu-launcher';
  return `# ${state.networkName} — XAMPP (Apache + PHP) Deployment Guide

Run the entire Multi-Server AutoUpdate, .zip Client Installer, 30-Message Game Chat, and Discord Bridge directly on **XAMPP for Windows/Linux** with zero Node.js required.

## 1. Extract into XAMPP \`htdocs\`
1. Extract this archive into \`C:\\xampp\\htdocs\\${folder}\\\`.
2. Ensure \`C:\\xampp\\php\\php.ini\` has \`extension=zip\` and \`extension=curl\` uncommented (enabled by default in modern XAMPP).
3. Start **Apache** in the XAMPP Control Panel (MySQL is optional — state persists in \`data/webserver-state.json\`).

## 2. Place Real Game Files & Full Client \`.zip\`
- Put your patch files per server inside \`C:\\xampp\\htdocs\\${folder}\\updates\\<serverId>\\\` (e.g. \`updates/srv-seasonx/main.exe\`).
- Put your pre-packed full client \`.zip\` archives inside \`C:\\xampp\\htdocs\\${folder}\\clients\\\` (e.g. \`Aethelgard-SeasonX-FullClient.zip\`) or let \`api.php\` build them dynamically.
- Open \`http://localhost/${folder}/admin.php\` and click **Rescan updates/ CRC32** whenever you drop new patch files.

## 3. Configure Discord Integration
1. In Discord Server Settings -> **Integrations -> Webhooks**, create a Webhook for your chat channel and paste it into \`admin.php\` (or Server Admin before exporting).
2. Optional: Enable **Server Widget** in Discord Server Settings and copy your Guild ID so the launcher shows live Discord online member counts.
3. Launcher Chat messages (last 30 kept) automatically relay to Discord, and external Discord bots can push messages back via \`POST /${folder}/api/servers/<id>/discord/inbound\`.

## 4. Connect \`Launcher.exe\`
1. Place \`Data\\launcher\\launcher.ini\` inside your Launcher folder with:
   - \`Host=127.0.0.1\` (or your public domain/IP)
   - \`Port=80\`
   - \`Protocol=http\`
   - \`BasePath=/${folder}\`
   - \`Engine=xampp\`
`;
}
