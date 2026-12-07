import { compareNotes, isNote, normalizeUrl, type NewNote, type Note, type NotePatch } from './types';

/**
 * Her not ayrı bir anahtarda tutulur ("note:<id>").
 * Böylece popup ve service worker aynı anda yazsa bile birbirinin
 * değişikliğini ezmez (tek dizi tutmanın klasik yarış durumu sorunu).
 */
const PREFIX = 'note:';
const keyOf = (id: string) => PREFIX + id;

export async function listNotes(): Promise<Note[]> {
  const all = await chrome.storage.local.get(null);
  return Object.entries(all)
    .filter(([key, value]) => key.startsWith(PREFIX) && isNote(value))
    .map(([, value]) => value as Note)
    .sort(compareNotes);
}

export async function addNote(input: NewNote): Promise<Note> {
  const now = Date.now();
  const note: Note = {
    id: crypto.randomUUID(),
    text: input.text.trim(),
    comment: input.comment ?? '',
    url: normalizeUrl(input.url),
    title: input.title || input.url,
    tags: input.tags ?? [],
    createdAt: now,
    updatedAt: now,
  };
  await chrome.storage.local.set({ [keyOf(note.id)]: note });
  return note;
}

export async function updateNote(id: string, patch: NotePatch): Promise<Note | null> {
  const key = keyOf(id);
  const current = (await chrome.storage.local.get(key))[key];
  if (!isNote(current)) return null;
  const updated: Note = { ...current, ...patch, updatedAt: Date.now() };
  await chrome.storage.local.set({ [key]: updated });
  return updated;
}

export async function deleteNote(id: string): Promise<void> {
  await chrome.storage.local.remove(keyOf(id));
}

/** Birden çok notu tek yazmada siler. */
export async function deleteNotes(ids: string[]): Promise<void> {
  if (ids.length) await chrome.storage.local.remove(ids.map(keyOf));
}

/** Aynı değişikliği birden çok nota tek yazmada uygular. Güncellenen not sayısını döner. */
export async function updateNotes(ids: string[], patch: NotePatch): Promise<number> {
  const keys = ids.map(keyOf);
  const found = await chrome.storage.local.get(keys);
  const now = Date.now();
  const updated = Object.fromEntries(
    keys.filter((k) => isNote(found[k])).map((k) => [k, { ...(found[k] as Note), ...patch, updatedAt: now }]),
  );
  const count = Object.keys(updated).length;
  if (count) await chrome.storage.local.set(updated);
  return count;
}

/**
 * Verilen id sırasını kalıcı yapar: en üstteki en büyük `order` değerini alır.
 * Her seferinde baştan numaralandırıldığı için kayan nokta hassasiyeti sorunu olmaz.
 * Sıralama içerik değişikliği sayılmadığından updatedAt'e dokunulmaz.
 */
export async function setOrder(orderedIds: string[]): Promise<void> {
  const byId = new Map((await listNotes()).map((n) => [n.id, n]));
  const changes: Record<string, Note> = {};
  orderedIds.forEach((id, i) => {
    const note = byId.get(id);
    const order = orderedIds.length - i;
    if (note && note.order !== order) changes[keyOf(id)] = { ...note, order };
  });
  if (Object.keys(changes).length) await chrome.storage.local.set(changes);
}

/** Geçerli kayıtları içe aktarır (aynı id varsa günceller). Aktarılan sayıyı döner. */
export async function importNotes(data: unknown): Promise<number> {
  const list = Array.isArray(data) ? data : [];
  const valid = list.filter(isNote);
  if (valid.length === 0) return 0;
  const entries = Object.fromEntries(valid.map((n) => [keyOf(n.id), n]));
  await chrome.storage.local.set(entries);
  return valid.length;
}

export function onNotesChanged(callback: () => void): void {
  chrome.storage.onChanged.addListener((changes, area) => {
    if (area === 'local' && Object.keys(changes).some((k) => k.startsWith(PREFIX))) callback();
  });
}
