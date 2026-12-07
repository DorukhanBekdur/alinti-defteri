export interface Note {
  id: string;
  /** Sayfadan seçilen metin */
  text: string;
  /** Kullanıcının eklediği yorum */
  comment: string;
  /** Kaynak sayfa (hash olmadan) */
  url: string;
  /** Kaynak sayfa başlığı */
  title: string;
  tags: string[];
  createdAt: number;
  updatedAt: number;
  /** Listenin en üstünde sabit tutulur */
  pinned?: boolean;
  /** Elle sıralamada kullanılır (büyük olan üstte). Yoksa createdAt esas alınır. */
  order?: number;
}

export type NewNote = Pick<Note, 'text' | 'url' | 'title'> & Partial<Pick<Note, 'comment' | 'tags'>>;

export type NotePatch = Partial<Pick<Note, 'comment' | 'tags' | 'text' | 'pinned'>>;

/** İçe aktarılan JSON'daki kayıtları doğrular. */
export function isNote(value: unknown): value is Note {
  if (typeof value !== 'object' || value === null) return false;
  const n = value as Record<string, unknown>;
  return (
    typeof n.id === 'string' &&
    typeof n.text === 'string' &&
    typeof n.comment === 'string' &&
    typeof n.url === 'string' &&
    typeof n.title === 'string' &&
    Array.isArray(n.tags) &&
    n.tags.every((t) => typeof t === 'string') &&
    typeof n.createdAt === 'number' &&
    typeof n.updatedAt === 'number' &&
    (n.pinned === undefined || typeof n.pinned === 'boolean') &&
    (n.order === undefined || (typeof n.order === 'number' && Number.isFinite(n.order)))
  );
}

/**
 * Liste sırası: sabitlenenler önce; sonra order (yoksa createdAt) büyükten küçüğe.
 * Yeni notlarda order olmadığı için createdAt (çok büyük bir sayı) onları elle sıralananların üstüne koyar.
 */
export function compareNotes(a: Note, b: Note): number {
  if (!!a.pinned !== !!b.pinned) return a.pinned ? -1 : 1;
  return (b.order ?? b.createdAt) - (a.order ?? a.createdAt) || b.createdAt - a.createdAt;
}

/** `id`'yi `targetId`'nin önüne (ya da `after` ise arkasına) taşıyıp yeni id sırasını döner. */
export function moveInOrder(ids: string[], id: string, targetId: string, after: boolean): string[] {
  if (id === targetId || !ids.includes(id) || !ids.includes(targetId)) return ids;
  const rest = ids.filter((x) => x !== id);
  const at = rest.indexOf(targetId) + (after ? 1 : 0);
  return [...rest.slice(0, at), id, ...rest.slice(at)];
}

/** "iş, Okuma , ,okuma" → ["iş", "okuma"] */
export function parseTags(input: string): string[] {
  const seen = new Set<string>();
  for (const raw of input.split(',')) {
    const tag = raw.trim().replace(/^#/, '').toLocaleLowerCase('tr');
    if (tag) seen.add(tag);
  }
  return [...seen];
}

/** URL'deki #hash kısmını atar; aynı sayfanın notlarını gruplamak için. */
export function normalizeUrl(url: string): string {
  try {
    const u = new URL(url);
    u.hash = '';
    return u.toString();
  } catch {
    return url;
  }
}
