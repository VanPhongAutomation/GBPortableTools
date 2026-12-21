// Portable runtime bridge for Tauri Desktop & Single-File HTML builds
// - In Tauri Desktop: persists settings/history/stats to `gbcalculator-data.json` beside the executable,
//   exposes Always-on-Top window pinning, and uses native OS Save dialogs for QR exports.
// - In Browser / Single-File HTML: falls back seamlessly to localStorage and standard Blob downloads.

import { invoke } from '@tauri-apps/api/core';

const PORTABLE_KEYS = [
  'gbcalc-lang',
  'gbcalc-theme',
  'gbcalc-fx-rates-v1',
  'gbcalc-calc-history-v1',
  'gbcalc-calc-memory-v1',
  'gbcalc-practice-stats-v1',
  'gbcalc-scale-state-v1',
] as const;

export function isTauriApp(): boolean {
  return typeof window !== 'undefined' && '__TAURI_INTERNALS__' in window;
}

const memoryStore: Record<string, string> = {};
let saveTimer: ReturnType<typeof setTimeout> | null = null;

function collectStoreSnapshot(): Record<string, string> {
  const out: Record<string, string> = { ...memoryStore };
  try {
    for (const key of PORTABLE_KEYS) {
      const val = localStorage.getItem(key);
      if (val !== null) {
        out[key] = val;
      }
    }
  } catch {
    // ignore storage access issues
  }
  return out;
}

function scheduleTauriPersist(): void {
  if (!isTauriApp()) return;
  if (saveTimer !== null) clearTimeout(saveTimer);
  saveTimer = setTimeout(() => {
    saveTimer = null;
    const payload = JSON.stringify(collectStoreSnapshot(), null, 2);
    invoke('save_portable_store', { content: payload }).catch(() => {
      // ignore if directory is read-only
    });
  }, 150);
}

/**
 * Hydrates localStorage from `gbcalculator-data.json` when running in Tauri.
 * Must be awaited once before mounting React so initial state reads portable values synchronously.
 */
export async function initPortableStorage(): Promise<void> {
  if (!isTauriApp()) return;
  try {
    const raw = await invoke<string | null>('load_portable_store');
    if (raw) {
      const parsed = JSON.parse(raw) as Record<string, unknown>;
      if (parsed && typeof parsed === 'object') {
        for (const [key, val] of Object.entries(parsed)) {
          if (typeof val === 'string') {
            memoryStore[key] = val;
            try {
              localStorage.setItem(key, val);
            } catch {
              // ignore
            }
          }
        }
      }
    }
  } catch {
    // ignore first-run or corrupt JSON
  }
}

export function portableGetItem(key: string): string | null {
  if (key in memoryStore) return memoryStore[key];
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

export function portableSetItem(key: string, value: string): void {
  memoryStore[key] = value;
  try {
    localStorage.setItem(key, value);
  } catch {
    // ignore
  }
  scheduleTauriPersist();
}

export function portableReadJson<T>(key: string, fallback: T): T {
  try {
    const raw = portableGetItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

export function portableWriteJson(key: string, value: unknown): void {
  try {
    portableSetItem(key, JSON.stringify(value));
  } catch {
    // ignore
  }
}

export async function setWindowAlwaysOnTop(pinned: boolean): Promise<boolean> {
  if (!isTauriApp()) return false;
  try {
    await invoke('set_always_on_top', { pinned });
    return pinned;
  } catch {
    return false;
  }
}

export async function saveBlobPortable(
  blob: Blob,
  defaultFilename: string,
  filterName: string,
  extension: string
): Promise<boolean> {
  if (isTauriApp()) {
    try {
      const buf = await blob.arrayBuffer();
      const bytes = Array.from(new Uint8Array(buf));
      const saved = await invoke<boolean>('save_file_bytes', {
        defaultFilename,
        filterName,
        extension,
        bytes,
      });
      return saved;
    } catch {
      // fall through to browser download if native dialog fails
    }
  }

  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = defaultFilename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  return true;
}
