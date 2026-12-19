import { compareNotes, isNote, normalizeUrl, type NewNote, type Note, type NotePatch } from './types';

/**
 * Her not ayrı bir anahtarda tutulur ("note:<id>").
 * Böylece popup ve service worker aynı anda yazsa bile birbirinin
 * değişikliğini ezmez (tek dizi tutmanın klasik yarış durumu sorunu).
 */
const PREFIX = 'note:';
const keyOf = (id: string) => PREFIX + id;

/** Silinen notlar ayrı önekle tutulur; böylece not listesi, arama ve yedek onları görmez. */
const TRASH_PREFIX = 'trash:';
const trashKeyOf = (id: string) => TRASH_PREFIX + id;
export const TRASH_DAYS = 30;
const TRASH_TTL = TRASH_DAYS * 24 * 60 * 60 * 1000;

export type TrashedNote = Note & { deletedAt: number };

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
  await deleteNotes([id]);
}

/** Notları geri dönüşüm kutusuna taşır. Önce kopya yazılır, sonra asıl silinir (yarıda kalırsa veri kaybolmaz). */
export async function deleteNotes(ids: string[]): Promise<void> {
  if (!ids.length) return;
  const found = await chrome.storage.local.get(ids.map(keyOf));
  const deletedAt = Date.now();
  const trashed = Object.fromEntries(
    Object.values(found).filter(isNote).map((n) => [trashKeyOf(n.id), { ...n, deletedAt }]),
  );
  if (Object.keys(trashed).length) await chrome.storage.local.set(trashed);
  await chrome.storage.local.remove(ids.map(keyOf));
}

/** Kutudaki notlar, en son silinen en üstte. Süresi dolanlar bu sırada kalıcı olarak silinir. */
export async function listTrash(): Promise<TrashedNote[]> {
  const all = await chrome.storage.local.get(null);
  const trashed = Object.entries(all)
    .filter(([key, value]) => key.startsWith(TRASH_PREFIX) && isNote(value))
    .map(([, value]) => value as TrashedNote);
  const limit = Date.now() - TRASH_TTL;
  await purgeNotes(trashed.filter((n) => !(n.deletedAt > limit)).map((n) => n.id));
  return trashed.filter((n) => n.deletedAt > limit).sort((a, b) => b.deletedAt - a.deletedAt);
}

export async function restoreNote(id: string): Promise<void> {
  const key = trashKeyOf(id);
  const current = (await chrome.storage.local.get(key))[key];
  if (!isNote(current)) return;
  const { deletedAt: _, ...note } = current as TrashedNote;
  await chrome.storage.local.set({ [keyOf(id)]: note });
  await chrome.storage.local.remove(key);
}

/** Kutudan kalıcı olarak siler. */
export async function purgeNotes(ids: string[]): Promise<void> {
  if (ids.length) await chrome.storage.local.remove(ids.map(trashKeyOf));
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
  await purgeNotes(valid.map((n) => n.id)); // yedekten dönen not kutuda da kalmasın
  return valid.length;
}

export function onNotesChanged(callback: () => void): void {
  chrome.storage.onChanged.addListener((changes, area) => {
    if (area === 'local' && Object.keys(changes).some((k) => k.startsWith(PREFIX) || k.startsWith(TRASH_PREFIX))) callback();
  });
}
