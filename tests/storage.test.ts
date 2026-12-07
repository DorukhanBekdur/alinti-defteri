import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { addNote, deleteNote, importNotes, listNotes, onNotesChanged, updateNote } from '../src/shared/storage';
import type { Note } from '../src/shared/types';
import { installChromeMock } from './helpers/chromeMock';

let mock: ReturnType<typeof installChromeMock>;

beforeEach(() => {
  mock = installChromeMock();
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

const valid = (over: Partial<Note> = {}): Note => ({
  id: 'x',
  text: 't',
  comment: '',
  url: 'https://a.com/',
  title: 'T',
  tags: [],
  createdAt: 1,
  updatedAt: 1,
  ...over,
});

describe('addNote', () => {
  it('metni kırpar, hash’i atar, boş başlıkta URL’yi kullanır', async () => {
    const n = await addNote({ text: '  merhaba \n', url: 'https://a.com/x#bolum', title: '' });
    expect(n.text).toBe('merhaba');
    expect(n.url).toBe('https://a.com/x');
    expect(n.title).toBe('https://a.com/x#bolum');
    expect(n.comment).toBe('');
    expect(n.tags).toEqual([]);
    expect(n.createdAt).toBe(n.updatedAt);
    expect(mock.data[`note:${n.id}`]).toEqual(n);
  });

  it('her not için benzersiz id üretir', async () => {
    const ids = new Set((await Promise.all(Array.from({ length: 50 }, () => addNote({ text: 'a', url: 'https://a.com', title: 'a' })))).map((n) => n.id));
    expect(ids.size).toBe(50);
  });

  it('aynı anda eklenen notların hiçbiri kaybolmaz (yarış durumu yok)', async () => {
    await Promise.all(Array.from({ length: 20 }, (_, i) => addNote({ text: `n${i}`, url: 'https://a.com', title: 'a' })));
    expect(await listNotes()).toHaveLength(20);
  });

  it('geçersiz URL’de (ör. boş) çökmez', async () => {
    const n = await addNote({ text: 'a', url: '', title: '' });
    expect(n.url).toBe('');
  });
});

describe('listNotes', () => {
  it('yeniden eskiye sıralar, note: dışındaki ve bozuk kayıtları atlar', async () => {
    mock.data['note:a'] = valid({ id: 'a', createdAt: 1 });
    mock.data['note:b'] = valid({ id: 'b', createdAt: 3 });
    mock.data['note:c'] = valid({ id: 'c', createdAt: 2 });
    mock.data['note:bozuk'] = { id: 'bozuk' };
    mock.data['ayar'] = valid({ id: 'ayar' });
    expect((await listNotes()).map((n) => n.id)).toEqual(['b', 'c', 'a']);
  });

  it('boş depoda boş liste döner', async () => {
    expect(await listNotes()).toEqual([]);
  });
});

describe('updateNote', () => {
  it('yalnızca verilen alanları günceller ve updatedAt’i yeniler', async () => {
    vi.useFakeTimers();
    vi.setSystemTime(1000);
    const n = await addNote({ text: 'a', url: 'https://a.com', title: 'a' });
    vi.setSystemTime(5000);
    const u = await updateNote(n.id, { comment: 'yorum', tags: ['x'] });
    expect(u).toMatchObject({ id: n.id, text: 'a', comment: 'yorum', tags: ['x'], createdAt: 1000, updatedAt: 5000 });
  });

  it('olmayan not için null döner ve kayıt oluşturmaz', async () => {
    expect(await updateNote('yok', { comment: 'x' })).toBeNull();
    expect(Object.keys(mock.data)).toHaveLength(0);
  });

  it('bozuk kaydı güncellemez', async () => {
    mock.data['note:bad'] = { id: 'bad' };
    expect(await updateNote('bad', { comment: 'x' })).toBeNull();
  });
});

describe('deleteNote', () => {
  it('notu siler, diğerlerine dokunmaz; olmayan id hata vermez', async () => {
    const a = await addNote({ text: 'a', url: 'https://a.com', title: 'a' });
    const b = await addNote({ text: 'b', url: 'https://a.com', title: 'a' });
    await deleteNote(a.id);
    await deleteNote('yok');
    expect((await listNotes()).map((n) => n.id)).toEqual([b.id]);
  });
});

describe('importNotes', () => {
  it('geçerli kayıtları alır, bozukları atlar, sayıyı döner', async () => {
    const count = await importNotes([valid({ id: '1' }), { id: '2' }, null, 'x', valid({ id: '3' })]);
    expect(count).toBe(2);
    expect((await listNotes()).map((n) => n.id).sort()).toEqual(['1', '3']);
  });

  it('aynı id varsa üzerine yazar (çoğaltmaz)', async () => {
    await importNotes([valid({ id: '1', comment: 'eski' })]);
    await importNotes([valid({ id: '1', comment: 'yeni' })]);
    const all = await listNotes();
    expect(all).toHaveLength(1);
    expect(all[0]?.comment).toBe('yeni');
  });

  it.each([[{}], [null], ['metin'], [42], [[]], [[{ foo: 1 }]]])('dizi olmayan/boş girdide (%j) 0 döner', async (input) => {
    expect(await importNotes(input)).toBe(0);
    expect(mock.chrome.storage.local.set).not.toHaveBeenCalled();
  });

  it('dışa aktarılan yedek geri yüklenince aynı notlar elde edilir', async () => {
    await addNote({ text: 'bir', url: 'https://a.com/1', title: 'A', tags: ['x'] });
    await addNote({ text: 'iki', url: 'https://a.com/2', title: 'B', comment: 'c' });
    const backup = JSON.parse(JSON.stringify(await listNotes()));
    for (const k of Object.keys(mock.data)) delete mock.data[k];
    expect(await importNotes(backup)).toBe(2);
    expect(await listNotes()).toEqual(backup);
  });
});

describe('onNotesChanged', () => {
  it('yalnızca local alandaki note: değişikliklerinde tetiklenir', () => {
    const cb = vi.fn();
    onNotesChanged(cb);
    mock.onChanged.emit({ 'note:1': { newValue: 1 } }, 'local');
    expect(cb).toHaveBeenCalledTimes(1);
    mock.onChanged.emit({ ayar: { newValue: 1 } }, 'local');
    mock.onChanged.emit({ 'note:1': { newValue: 1 } }, 'sync');
    expect(cb).toHaveBeenCalledTimes(1);
  });
});
