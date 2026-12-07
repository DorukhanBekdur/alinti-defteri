import { vi } from 'vitest';

type Listener<A extends unknown[]> = (...args: A) => void;

function event<A extends unknown[]>() {
  const listeners: Listener<A>[] = [];
  return {
    addListener: (fn: Listener<A>) => void listeners.push(fn),
    emit: (...args: A) => listeners.forEach((fn) => fn(...args)),
  };
}

/** Testlerde kullanılan, bellekte çalışan minimal `chrome` API'si. */
export function installChromeMock() {
  const data: Record<string, unknown> = {};
  const onChanged = event<[Record<string, chrome.storage.StorageChange>, string]>();

  const storage = {
    get: vi.fn(async (keys?: string | string[] | null) => {
      if (keys == null) return structuredClone(data);
      const list = Array.isArray(keys) ? keys : [keys];
      return structuredClone(Object.fromEntries(list.filter((k) => k in data).map((k) => [k, data[k]])));
    }),
    set: vi.fn(async (items: Record<string, unknown>) => {
      const changes: Record<string, chrome.storage.StorageChange> = {};
      for (const [k, v] of Object.entries(items)) {
        changes[k] = { oldValue: data[k], newValue: v };
        data[k] = structuredClone(v);
      }
      onChanged.emit(changes, 'local');
    }),
    remove: vi.fn(async (keys: string | string[]) => {
      const changes: Record<string, chrome.storage.StorageChange> = {};
      for (const k of Array.isArray(keys) ? keys : [keys]) {
        if (k in data) changes[k] = { oldValue: data[k] };
        delete data[k];
      }
      onChanged.emit(changes, 'local');
    }),
  };

  const onInstalled = event<[]>();
  const onMenuClicked = event<[chrome.contextMenus.OnClickData, chrome.tabs.Tab | undefined]>();
  const onCommand = event<[string, chrome.tabs.Tab | undefined]>();

  const chromeMock = {
    storage: { local: storage, onChanged: { addListener: onChanged.addListener } },
    runtime: { onInstalled: { addListener: onInstalled.addListener } },
    contextMenus: { create: vi.fn(), onClicked: { addListener: onMenuClicked.addListener } },
    commands: { onCommand: { addListener: onCommand.addListener } },
    scripting: { executeScript: vi.fn() },
    action: { setBadgeText: vi.fn(async () => {}), setBadgeBackgroundColor: vi.fn(async () => {}) },
    tabs: { query: vi.fn(async () => [] as chrome.tabs.Tab[]), create: vi.fn(async () => ({}) as chrome.tabs.Tab) },
  };

  vi.stubGlobal('chrome', chromeMock);
  return { chrome: chromeMock, data, onInstalled, onMenuClicked, onCommand, onChanged };
}

/** Bekleyen promise zincirlerinin bitmesini bekler. */
export const flush = () => new Promise<void>((resolve) => setTimeout(resolve, 0));
