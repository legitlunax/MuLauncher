/**
 * Resolves API URLs cleanly across:
 * 1) Node/Express dev & prod servers at root (`/api/...`)
 * 2) XAMPP Apache + PHP subfolder installs (`http://localhost/mu-launcher/api/...`)
 * 3) XAMPP installs with mod_rewrite disabled (`api.php?route=...`), missing trailing slash, or `/dist/` subpath
 */

let phpRewriteBypassed = false;
let phpEndpointPrefix = '';

const ADMIN_KEY_STORAGE = 'mu_webserver_admin_key_v1';

export function getStoredAdminKey(): string {
  if (typeof window === 'undefined') return '';
  try {
    return window.sessionStorage.getItem(ADMIN_KEY_STORAGE) || '';
  } catch {
    return '';
  }
}

export function setStoredAdminKey(key: string): void {
  if (typeof window === 'undefined') return;
  try {
    if (key.trim()) {
      window.sessionStorage.setItem(ADMIN_KEY_STORAGE, key.trim());
    } else {
      window.sessionStorage.removeItem(ADMIN_KEY_STORAGE);
    }
  } catch {
    // Ignore storage errors
  }
}

export function isPhpFallbackActive(): boolean {
  return phpRewriteBypassed;
}

export function resolveApiUrl(apiPath: string): string {
  const clean = apiPath.startsWith('/') ? apiPath.slice(1) : apiPath;
  return clean;
}

export function getBrowserAppBaseUrl(fallback: string = 'http://localhost:3000'): string {
  if (typeof window === 'undefined') return fallback;
  try {
    const u = new URL(window.location.href);
    const cleanedPath = u.pathname
      .replace(/\/(index\.(html|php)|admin\.php|dist\/?)$/i, '')
      .replace(/\/+$/, '');
    return `${u.origin}${cleanedPath}`;
  } catch {
    return window.location.origin || fallback;
  }
}

export function mapApiPathToPhpQuery(apiPath: string, prefix: string = ''): string {
  const normalized = apiPath.startsWith('/') ? apiPath : `/${apiPath}`;
  const [pathname, rawQuery = ''] = normalized.split('?');
  const params = new URLSearchParams(rawQuery);

  let route = 'state';
  const pushParam = (key: string, val: string) => {
    if (val) params.set(key, val);
  };

  let m: RegExpMatchArray | null = null;

  if (pathname === '/api/state') {
    route = 'state';
  } else if (pathname === '/api/auth/admin-status') {
    route = 'auth_status';
  } else if (pathname === '/api/auth/login') {
    route = 'auth_login';
  } else if (pathname === '/api/launcher-config') {
    route = 'launcher_config';
  } else if (pathname === '/api/launcher-update') {
    route = 'launcher_update';
  } else if (pathname === '/api/launcher-update/download') {
    route = 'launcher_update_download';
  } else if (pathname === '/api/launcher-assets') {
    route = 'launcher_assets';
  } else if (pathname === '/api/launcher.ini') {
    route = 'launcher_ini';
  } else if (pathname === '/api/config.ini') {
    route = 'config_ini';
  } else if (pathname === '/api/manifest') {
    route = 'manifest';
  } else if (pathname === '/api/patchlist.txt') {
    route = 'patchlist';
  } else if (pathname === '/api/status') {
    route = 'server_status';
  } else if (pathname === '/api/launch-handshake') {
    route = 'handshake';
  } else if (pathname === '/api/export-xampp-package') {
    route = 'export_xampp_package';
  } else if (pathname === '/api/export-launcher-kit') {
    route = 'export_launcher_kit';
  } else if (pathname === '/api/admin/network') {
    route = 'admin_network';
  } else if (pathname === '/api/admin/state/export') {
    route = 'admin_state_export';
  } else if (pathname === '/api/admin/state/import') {
    route = 'admin_state_import';
  } else if (pathname === '/api/admin/active-server') {
    route = 'admin_active_server';
  } else if (pathname === '/api/admin/servers') {
    route = 'admin_servers';
  } else if (pathname === '/api/admin/scan-all-updates') {
    route = 'admin_scan_all';
  } else if (pathname === '/api/admin/launcher-update') {
    route = 'admin_launcher_update';
  } else if ((m = pathname.match(/^\/api\/admin\/servers\/([^/]+)$/))) {
    route = 'admin_delete_server';
    pushParam('serverId', decodeURIComponent(m[1]));
  } else if ((m = pathname.match(/^\/api\/admin\/servers\/([^/]+)\/config$/))) {
    route = 'admin_config';
    pushParam('serverId', decodeURIComponent(m[1]));
  } else if ((m = pathname.match(/^\/api\/admin\/servers\/([^/]+)\/probe$/))) {
    route = 'admin_probe';
    pushParam('serverId', decodeURIComponent(m[1]));
  } else if ((m = pathname.match(/^\/api\/admin\/servers\/([^/]+)\/telemetry$/))) {
    route = 'admin_telemetry';
    pushParam('serverId', decodeURIComponent(m[1]));
  } else if ((m = pathname.match(/^\/api\/admin\/servers\/([^/]+)\/full-client-zip$/))) {
    route = 'admin_full_client_zip';
    pushParam('serverId', decodeURIComponent(m[1]));
  } else if ((m = pathname.match(/^\/api\/admin\/servers\/([^/]+)\/client-package-upload$/))) {
    route = 'admin_upload_client_zip';
    pushParam('serverId', decodeURIComponent(m[1]));
  } else if ((m = pathname.match(/^\/api\/admin\/servers\/([^/]+)\/castle-siege$/))) {
    route = 'admin_castle_siege';
    pushParam('serverId', decodeURIComponent(m[1]));
  } else if ((m = pathname.match(/^\/api\/admin\/servers\/([^/]+)\/main-exe$/))) {
    route = 'admin_main_exe';
    pushParam('serverId', decodeURIComponent(m[1]));
  } else if ((m = pathname.match(/^\/api\/admin\/servers\/([^/]+)\/patches$/))) {
    route = 'admin_patches';
    pushParam('serverId', decodeURIComponent(m[1]));
  } else if ((m = pathname.match(/^\/api\/admin\/servers\/([^/]+)\/patches\/([^/]+)$/))) {
    route = 'admin_patch_item';
    pushParam('serverId', decodeURIComponent(m[1]));
    pushParam('itemId', decodeURIComponent(m[2]));
  } else if ((m = pathname.match(/^\/api\/admin\/servers\/([^/]+)\/bump-version$/))) {
    route = 'admin_bump_version';
    pushParam('serverId', decodeURIComponent(m[1]));
  } else if ((m = pathname.match(/^\/api\/admin\/servers\/([^/]+)\/realms$/))) {
    route = 'admin_realms';
    pushParam('serverId', decodeURIComponent(m[1]));
  } else if ((m = pathname.match(/^\/api\/admin\/servers\/([^/]+)\/realms\/([^/]+)$/))) {
    route = 'admin_realm_item';
    pushParam('serverId', decodeURIComponent(m[1]));
    pushParam('itemId', decodeURIComponent(m[2]));
  } else if ((m = pathname.match(/^\/api\/admin\/servers\/([^/]+)\/news$/))) {
    route = 'admin_news';
    pushParam('serverId', decodeURIComponent(m[1]));
  } else if ((m = pathname.match(/^\/api\/admin\/servers\/([^/]+)\/news\/([^/]+)$/))) {
    route = 'admin_news_item';
    pushParam('serverId', decodeURIComponent(m[1]));
    pushParam('itemId', decodeURIComponent(m[2]));
  } else if ((m = pathname.match(/^\/api\/admin\/servers\/([^/]+)\/discord\/test$/))) {
    route = 'admin_discord_test';
    pushParam('serverId', decodeURIComponent(m[1]));
  } else if ((m = pathname.match(/^\/api\/admin\/servers\/([^/]+)\/discord$/))) {
    route = 'admin_discord';
    pushParam('serverId', decodeURIComponent(m[1]));
  } else if ((m = pathname.match(/^\/api\/admin\/servers\/([^/]+)\/scan-updates$/))) {
    route = 'admin_scan';
    pushParam('serverId', decodeURIComponent(m[1]));
  } else if ((m = pathname.match(/^\/api\/servers\/([^/]+)\/status$/))) {
    route = 'server_status';
    pushParam('serverId', decodeURIComponent(m[1]));
  } else if ((m = pathname.match(/^\/api\/servers\/([^/]+)\/telemetry$/))) {
    route = 'admin_telemetry';
    pushParam('serverId', decodeURIComponent(m[1]));
  } else if ((m = pathname.match(/^\/api\/servers\/([^/]+)\/manifest$/))) {
    route = 'manifest';
    pushParam('serverId', decodeURIComponent(m[1]));
  } else if ((m = pathname.match(/^\/api\/servers\/([^/]+)\/patchlist\.txt$/))) {
    route = 'patchlist';
    pushParam('serverId', decodeURIComponent(m[1]));
  } else if ((m = pathname.match(/^\/api\/servers\/([^/]+)\/config\.ini$/))) {
    route = 'config_ini';
    pushParam('serverId', decodeURIComponent(m[1]));
  } else if ((m = pathname.match(/^\/api\/servers\/([^/]+)\/event\.dat$/))) {
    route = 'event_dat';
    pushParam('serverId', decodeURIComponent(m[1]));
  } else if ((m = pathname.match(/^\/api\/servers\/([^/]+)\/client-package\.zip$/))) {
    route = 'client_zip';
    pushParam('serverId', decodeURIComponent(m[1]));
  } else if ((m = pathname.match(/^\/api\/servers\/([^/]+)\/launch-handshake$/))) {
    route = 'handshake';
    pushParam('serverId', decodeURIComponent(m[1]));
  } else if ((m = pathname.match(/^\/api\/servers\/([^/]+)\/chat$/))) {
    route = 'chat';
    pushParam('serverId', decodeURIComponent(m[1]));
  } else if ((m = pathname.match(/^\/api\/servers\/([^/]+)\/discord\/inbound$/))) {
    route = 'discord_inbound';
    pushParam('serverId', decodeURIComponent(m[1]));
  } else if ((m = pathname.match(/^\/api\/servers\/([^/]+)\/discord\/widget$/))) {
    route = 'discord_widget';
    pushParam('serverId', decodeURIComponent(m[1]));
  } else if ((m = pathname.match(/^\/api\/servers\/([^/]+)\/updates\/(.+)$/))) {
    route = 'update_file';
    pushParam('serverId', decodeURIComponent(m[1]));
    pushParam('file', decodeURIComponent(m[2]));
  }

  const out = new URLSearchParams();
  out.set('route', route);
  params.forEach((v, k) => {
    out.set(k, v);
  });
  return `${prefix}api.php?${out.toString()}`;
}

export function getCandidatePhpPrefixes(pathname: string): string[] {
  const candidates: string[] = [''];
  if (pathname && !pathname.endsWith('/') && !/\.(html|php|htm)$/i.test(pathname)) {
    candidates.push(`${pathname}/`);
  }
  if (/\/dist(\/|$)/i.test(pathname)) {
    candidates.push('../');
  }
  return Array.from(new Set(candidates));
}

export function apiDownloadHref(apiPath: string): string {
  return phpRewriteBypassed
    ? mapApiPathToPhpQuery(apiPath, phpEndpointPrefix)
    : resolveApiUrl(apiPath);
}

export async function apiDownloadFile(
  apiPath: string,
  fallbackFilename: string
): Promise<void> {
  const res = await apiFetch(apiPath);
  if (!res.ok) {
    let msg = `Download failed (HTTP ${res.status}).`;
    try {
      const payload = (await res.json()) as { error?: string };
      if (payload?.error) msg = payload.error;
    } catch {
      // Non-JSON error response
    }
    throw new Error(msg);
  }
  const blob = await res.blob();
  const disposition = res.headers.get('content-disposition') || '';
  const match = disposition.match(/filename="?([^";]+)"?/i);
  const fileName = match?.[1]?.trim() || fallbackFilename;
  const url = URL.createObjectURL(blob);
  try {
    const a = document.createElement('a');
    a.href = url;
    a.download = fileName;
    document.body.appendChild(a);
    a.click();
    a.remove();
  } finally {
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
}

export async function apiFetch(apiPath: string, init?: RequestInit): Promise<Response> {
  const adminKey = getStoredAdminKey();
  const headers = new Headers(init?.headers || {});
  if (adminKey && !headers.has('X-Admin-Key')) {
    headers.set('X-Admin-Key', adminKey);
  }
  const reqInit: RequestInit = { ...init, headers };

  if (phpRewriteBypassed) {
    return fetch(mapApiPathToPhpQuery(apiPath, phpEndpointPrefix), reqInit);
  }

  const primaryUrl = resolveApiUrl(apiPath);
  const res = await fetch(primaryUrl, reqInit);
  const contentType = res.headers.get('content-type') || '';

  // Detect XAMPP when mod_rewrite / .htaccess is missing/disabled OR missing trailing slash
  const isUnexpectedHtml =
    contentType.includes('text/html') && !apiPath.endsWith('.html');

  if (res.status === 404 || isUnexpectedHtml) {
    const pathname = typeof window !== 'undefined' ? window.location.pathname : '/';
    const prefixes = getCandidatePhpPrefixes(pathname);

    for (const prefix of prefixes) {
      const phpUrl = mapApiPathToPhpQuery(apiPath, prefix);
      try {
        const phpRes = await fetch(phpUrl, reqInit);
        const phpCt = phpRes.headers.get('content-type') || '';
        if (phpRes.status !== 404 && !phpCt.includes('text/html')) {
          phpRewriteBypassed = true;
          phpEndpointPrefix = prefix;
          return phpRes;
        }
      } catch {
        // Try next candidate prefix
      }
    }
  }

  return res;
}
