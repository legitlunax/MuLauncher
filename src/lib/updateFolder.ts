import type { PatchCategory, PatchEntry } from './types';

export interface DiskUpdateFileInfo {
  relativePath: string;
  sizeBytes: number;
  crc32: string;
  sha256: string;
  updatedAt: string;
}

const IGNORED_FILENAMES = new Set([
  '.ds_store',
  'thumbs.db',
  'desktop.ini',
  '.gitkeep',
  'drop_files_here.txt',
  'drop-files-here.txt',
  '.update-meta.json',
]);

export function normalizeRelativePatchPath(relPath: string): string {
  return relPath.replace(/\\/g, '/').replace(/^\/+/, '').replace(/\/+/g, '/').trim();
}

export function shouldIgnoreUpdateFile(relPath: string): boolean {
  const norm = normalizeRelativePatchPath(relPath);
  if (!norm || norm.includes('..')) return true;
  const parts = norm.split('/');
  const base = (parts[parts.length - 1] ?? '').toLowerCase();
  if (!base || IGNORED_FILENAMES.has(base)) return true;
  if (parts.some((seg) => seg.startsWith('.') && seg !== '.htaccess')) return true;
  return false;
}

export function inferPatchCategory(relativePath: string): PatchCategory {
  const norm = normalizeRelativePatchPath(relativePath).toLowerCase();
  const base = norm.split('/').pop() ?? '';
  if (base === 'launcher.exe' || norm.startsWith('data/launcher/')) {
    return 'launcher';
  }
  if (base.endsWith('.exe')) return 'executable';
  if (base.endsWith('.dll') || base.endsWith('.asi') || base.endsWith('.ocx')) return 'library';
  return 'data';
}

export function compareVersions(a: string, b: string): number {
  const pa = a
    .replace(/^v/i, '')
    .split(/[^0-9]+/)
    .filter(Boolean)
    .map((n) => parseInt(n, 10) || 0);
  const pb = b
    .replace(/^v/i, '')
    .split(/[^0-9]+/)
    .filter(Boolean)
    .map((n) => parseInt(n, 10) || 0);
  const len = Math.max(pa.length, pb.length);
  for (let i = 0; i < len; i++) {
    const va = pa[i] ?? 0;
    const vb = pb[i] ?? 0;
    if (va > vb) return 1;
    if (va < vb) return -1;
  }
  return 0;
}

export function mergeDiskFilesIntoPatches(
  existingPatches: PatchEntry[],
  diskFiles: DiskUpdateFileInfo[],
  clientVersion: string
): {
  patches: PatchEntry[];
  added: number;
  updated: number;
  removed: number;
  changed: boolean;
} {
  const diskByKey = new Map<string, DiskUpdateFileInfo>();
  for (const df of diskFiles) {
    const norm = normalizeRelativePatchPath(df.relativePath);
    if (shouldIgnoreUpdateFile(norm)) continue;
    diskByKey.set(norm.toLowerCase(), { ...df, relativePath: norm });
  }

  let added = 0;
  let updated = 0;
  let removed = 0;

  const nextPatches: PatchEntry[] = [];
  const seenKeys = new Set<string>();

  for (const existing of existingPatches) {
    const normExisting = normalizeRelativePatchPath(existing.relativePath);
    const key = normExisting.toLowerCase();
    const diskMatch = diskByKey.get(key);

    if (diskMatch) {
      seenKeys.add(key);
      const isSameHash =
        existing.crc32.toUpperCase() === diskMatch.crc32.toUpperCase() &&
        existing.sha256.toLowerCase() === diskMatch.sha256.toLowerCase() &&
        existing.sizeBytes === diskMatch.sizeBytes &&
        existing.source === 'disk';

      if (!isSameHash) {
        updated++;
        nextPatches.push({
          ...existing,
          relativePath: diskMatch.relativePath,
          category: existing.category || inferPatchCategory(diskMatch.relativePath),
          version: clientVersion || existing.version,
          sizeBytes: diskMatch.sizeBytes,
          crc32: diskMatch.crc32.toUpperCase(),
          sha256: diskMatch.sha256.toLowerCase(),
          updatedAt: diskMatch.updatedAt,
          content: undefined,
          source: 'disk',
        });
      } else {
        nextPatches.push(existing);
      }
    } else if (existing.source === 'disk') {
      // Previously auto-detected from disk folder, now deleted from disk
      removed++;
    } else {
      nextPatches.push(existing);
    }
  }

  for (const [key, df] of diskByKey.entries()) {
    if (seenKeys.has(key)) continue;
    added++;
    const safeId = key.replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 28) || 'file';
    nextPatches.push({
      id: `disk-${safeId}`,
      relativePath: df.relativePath,
      category: inferPatchCategory(df.relativePath),
      version: clientVersion || '1.00.00',
      sizeBytes: df.sizeBytes,
      crc32: df.crc32.toUpperCase(),
      sha256: df.sha256.toLowerCase(),
      required: true,
      updatedAt: df.updatedAt,
      source: 'disk',
    });
  }

  return {
    patches: nextPatches,
    added,
    updated,
    removed,
    changed: added > 0 || updated > 0 || removed > 0,
  };
}

export function sanitizeClientZipFilename(rawName: string, serverId: string): string {
  const base = rawName.replace(/\\/g, '/').split('/').pop() ?? '';
  const cleaned = base.replace(/[^a-zA-Z0-9._-]+/g, '-').replace(/^-+|-+$/g, '');
  const safeServer = serverId.replace(/[^a-zA-Z0-9._-]+/g, '') || 'server';
  const fallback = `${safeServer}-FullClient.zip`;
  if (!cleaned) return fallback;
  const withExt = cleaned.toLowerCase().endsWith('.zip') ? cleaned : `${cleaned}.zip`;
  return withExt.slice(0, 120);
}

export function isValidZipMagicBytes(bytes: Uint8Array): boolean {
  if (bytes.length < 4) return false;
  return (
    bytes[0] === 0x50 &&
    bytes[1] === 0x4b &&
    ((bytes[2] === 0x03 && bytes[3] === 0x04) ||
      (bytes[2] === 0x05 && bytes[3] === 0x06) ||
      (bytes[2] === 0x07 && bytes[3] === 0x08))
  );
}
