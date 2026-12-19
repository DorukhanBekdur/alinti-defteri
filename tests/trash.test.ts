// @vitest-environment jsdom
import { readFileSync } from 'node:fs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { addNote, deleteNote, importNotes, listNotes, listTrash, purgeNotes, restoreNote, updateNote } from '../src/shared/storage';
import { flush, installChromeMock } from './helpers/chromeMock';

const html = readFileSync('src/popup/popup.html', 'utf8');
const body = html.match(/<body>([\s\S]*)<\/body>/)![1]!.replace(/<script[\s\S]*?<\/script>/, '');
const $ = (sel: string) => document.querySelector(sel) as HTMLElement;
const button = (text: string) => [...document.querySelectorAll('button')].find((b) => b.textContent === text)!;
const make = (text = 'alıntı') => addNote({ text, url: 'https://ornek.com/a', title: 'A' });

beforeEach(() => {
  installChromeMock();
  localStorage.clear();
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe('geri dönüşüm kutusu: depolama', () => {
  it('silinen not listeden çıkar, kutuya girer ve aynen geri gelir', async () => {
    const note = await make();
    await updateNote(note.id, { pinned: true, tags: ['x'] });
    const before = await listNotes();
    await deleteNote(note.id);
    expect(await listNotes()).toEqual([]);
    expect((await listTrash()).map((n) => n.id)).toEqual([note.id]);
    await restoreNote(note.id);
    expect(await listNotes()).toEqual(before);
    expect(await listTrash()).toEqual([]);
  });

  it('30 günü geçen not kalıcı olarak silinir', async () => {
    vi.useFakeTimers();
    const note = await make();
    await deleteNote(note.id);
    vi.advanceTimersByTime(29 * 86_400_000);
    expect(await listTrash()).toHaveLength(1);
    vi.advanceTimersByTime(2 * 86_400_000);
    expect(await listTrash()).toEqual([]);
    await restoreNote(note.id);
    expect(await listNotes()).toEqual([]);
  });

  it('kalıcı silinen geri gelmez; yedekten yüklenen not kutudan çıkar', async () => {
    const a = await make('a');
    const b = await make('b');
    await deleteNote(a.id);
    await deleteNote(b.id);
    await purgeNotes([a.id]);
    await importNotes([b]);
    expect(await listTrash()).toEqual([]);
    expect((await listNotes()).map((n) => n.id)).toEqual([b.id]);
  });
});

describe('geri dönüşüm kutusu: arayüz', () => {
  async function openTrash() {
    const note = await make('silinecek');
    await deleteNote(note.id);
    document.body.innerHTML = body;
    vi.resetModules();
    await import('../src/popup/popup');
    await flush();
    $('#trashBtn').click();
  }

  it('silineni gösterir ve geri yükler', async () => {
    await openTrash();
    expect($('#list blockquote').textContent).toBe('silinecek');
    button('Geri yükle').click();
    await flush();
    expect($('#list .empty strong').textContent).toBe('Kutu boş');
    $('#trashBack').click();
    expect($('#list blockquote').textContent).toBe('silinecek');
  });

  it('kutuyu boşaltmak iki tık ister', async () => {
    await openTrash();
    $('#trashEmpty').click();
    await flush();
    expect(await listTrash()).toHaveLength(1);
    $('#trashEmpty').click();
    await flush();
    expect(await listTrash()).toEqual([]);
  });
});
