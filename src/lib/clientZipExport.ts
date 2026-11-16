import JSZip from 'jszip';
import {
  generateAppManifest,
  generateBuildBat,
  generateCsproj,
  generateLauncherCs,
  generateReadmeMd,
} from './launcherGenerator';
import { generateLauncherIni, generateVersionDat, normalizeAssetsDir } from './launcherIni';
import { serializeRootConfigIni } from './rootConfigIni';
import { getActiveServer } from './seedState';
import type { WebServerState } from './types';

export function buildLauncherKitFiles(
  state: WebServerState,
  origin: string,
  activeServerId?: string
): Record<string, string> {
  const primary = getActiveServer(state, activeServerId);
  const assetsDir = normalizeAssetsDir(primary.config.launcherAssetsDir);

  return {
    'Launcher.cs': generateLauncherCs(state, origin),
    'MuLauncher.csproj': generateCsproj(state),
    'app.manifest': generateAppManifest(state),
    'build-launcher.bat': generateBuildBat(state),
    'README.md': generateReadmeMd(state, origin),
    'config.ini': serializeRootConfigIni(primary.rootConfigIni),
    [`${assetsDir}/launcher.ini`]: generateLauncherIni(state, origin, primary.id),
    [`${assetsDir}/version.dat`]: generateVersionDat(primary),
  };
}

export function triggerBlobDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2500);
}

export function downloadTextBlob(filename: string, content: string): void {
  const blob = new Blob([content], { type: 'text/plain;charset=utf-8' });
  triggerBlobDownload(blob, filename);
}

export async function downloadLauncherKitZip(
  state: WebServerState,
  origin: string,
  activeServerId?: string
): Promise<string> {
  const zip = new JSZip();
  const primary = getActiveServer(state, activeServerId);
  const assetsDir = normalizeAssetsDir(primary.config.launcherAssetsDir);
  const files = buildLauncherKitFiles(state, origin, activeServerId);
  for (const [filePath, fileContent] of Object.entries(files)) {
    zip.file(filePath, fileContent);
  }

  // Embed compiled Windows .ico icon + Lexend TTF fonts at kit Data/launcher/assets/
  try {
    const { LAUNCHER_ICON_ASSET_URL } = await import('./launcherBranding');
    const icoResp = await fetch(LAUNCHER_ICON_ASSET_URL);
    if (icoResp.ok) {
      const icoBuf = await icoResp.arrayBuffer();
      zip.file('app.ico', icoBuf);
      zip.file(`${assetsDir}/assets/app.ico`, icoBuf);
    }
    const { LEXEND_REGULAR_ASSET_URL, LEXEND_BOLD_ASSET_URL } = await import('./lexendFontAsset');
    const [regResp, boldResp] = await Promise.all([
      fetch(LEXEND_REGULAR_ASSET_URL),
      fetch(LEXEND_BOLD_ASSET_URL),
    ]);
    if (regResp.ok) {
      zip.file(`${assetsDir}/assets/Lexend-Regular.ttf`, await regResp.arrayBuffer());
    }
    if (boldResp.ok) {
      zip.file(`${assetsDir}/assets/Lexend-Bold.ttf`, await boldResp.arrayBuffer());
    }
  } catch {
    // Non-browser environment skips fetch
  }

  // Embed bundled hero, crest, logo, and siege artwork into Data/launcher/assets/
  try {
    const { BUNDLED_LAUNCHER_ASSETS } = await import('./bundledAssets');
    await Promise.all(
      Object.entries(BUNDLED_LAUNCHER_ASSETS).map(async ([assetName, assetUrl]) => {
        try {
          const resp = await fetch(assetUrl);
          if (resp.ok) {
            zip.file(`${assetsDir}/assets/${assetName}`, await resp.arrayBuffer());
          }
        } catch {
          // Skip unreadable asset silently
        }
      })
    );
  } catch {
    // Non-browser environment skips image fetch
  }

  const blob = await zip.generateAsync({
    type: 'blob',
    compression: 'DEFLATE',
    compressionOptions: { level: 6 },
  });

  const safeName =
    state.networkName.replace(/[^a-z0-9]+/gi, '-').replace(/^-|-$/g, '') || 'MuOnline';
  const filename = `${safeName}-Launcher-Bootstrapper.zip`;
  triggerBlobDownload(blob, filename);
  return filename;
}
