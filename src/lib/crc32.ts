import type { LocalFileMap, PatchEntry } from './types';

const CRC32_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let i = 0; i < 256; i++) {
    let c = i;
    for (let k = 0; k < 8; k++) {
      c = (c & 1) !== 0 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
    table[i] = c >>> 0;
  }
  return table;
})();

export function computeCrc32Bytes(bytes: Uint8Array): string {
  const stream = createCrc32Stream();
  stream.update(bytes);
  return stream.digestHex();
}

export function createCrc32Stream(): {
  update: (bytes: Uint8Array) => void;
  digestHex: () => string;
} {
  let crc = 0xffffffff;
  return {
    update(bytes: Uint8Array) {
      for (let i = 0; i < bytes.length; i++) {
        crc = CRC32_TABLE[(crc ^ bytes[i]) & 0xff] ^ (crc >>> 8);
      }
    },
    digestHex() {
      return ((crc ^ 0xffffffff) >>> 0).toString(16).toUpperCase().padStart(8, '0');
    },
  };
}

export function computeCrc32Text(input: string): string {
  const encoder = new TextEncoder();
  return computeCrc32Bytes(encoder.encode(input));
}

export function normalizeCrc32(crc: string): string {
  return crc.trim().toUpperCase().padStart(8, '0');
}

export interface ManifestDiffItem {
  entry: PatchEntry;
  status: 'missing' | 'mismatch' | 'valid';
  localCrc32: string | null;
}

export function diffClientManifest(
  remoteFiles: PatchEntry[],
  localFiles: LocalFileMap
): {
  items: ManifestDiffItem[];
  pendingDownloads: PatchEntry[];
  totalDownloadBytes: number;
  isUpToDate: boolean;
} {
  const items: ManifestDiffItem[] = remoteFiles.map((entry) => {
    const key = entry.relativePath.replace(/\\/g, '/').toLowerCase();
    const localMatch = Object.entries(localFiles).find(
      ([k]) => k.replace(/\\/g, '/').toLowerCase() === key
    )?.[1];

    if (!localMatch) {
      return { entry, status: 'missing', localCrc32: null };
    }
    const sameCrc = normalizeCrc32(localMatch.crc32) === normalizeCrc32(entry.crc32);
    const sameSize = localMatch.sizeBytes === entry.sizeBytes;
    if (!sameCrc || !sameSize) {
      return { entry, status: 'mismatch', localCrc32: normalizeCrc32(localMatch.crc32) };
    }
    return { entry, status: 'valid', localCrc32: normalizeCrc32(localMatch.crc32) };
  });

  const pendingDownloads = items
    .filter((item) => item.status !== 'valid')
    .map((item) => item.entry);

  const totalDownloadBytes = pendingDownloads.reduce(
    (sum, entry) => sum + entry.sizeBytes,
    0
  );

  return {
    items,
    pendingDownloads,
    totalDownloadBytes,
    isUpToDate: pendingDownloads.length === 0,
  };
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  if (bytes < 1024 * 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
  return `${(bytes / (1024 * 1024 * 1024)).toFixed(2)} GB`;
}
