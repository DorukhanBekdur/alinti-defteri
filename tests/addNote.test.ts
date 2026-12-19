// @vitest-environment jsdom
import { readFileSync } from 'node:fs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { listNotes } from '../src/shared/storage';
import { flush, installChromeMock } from './helpers/chromeMock';

const html = readFileSync('src/popup/popup.html', 'utf8');
const body = html.match(/<body>([\s\S]*)<\/body>/)![1]!.replace(/<script[\s\S]*?<\/script>/, '');
const $ = <T extends HTMLElement = HTMLElement>(sel: string) => document.querySelector(sel) as T;
const save = () => $<HTMLButtonElement>('#list .add .primary');
const type = (sel: string, value: string) => {
  const el = $<HTMLInputElement>(sel);
  el.value = value;
  el.dispatchEvent(new Event('input'));
};

beforeEach(async () => {
  installChromeMock();
  localStorage.clear();
  document.body.innerHTML = body;
  vi.resetModules();
  await import('../src/popup/popup');
  await flush();
  $('#addBtn').click();
});
afterEach(() => vi.unstubAllGlobals());

describe('elle not ekleme', () => {
  it('notu kaynaksız kaydeder ve listede gösterir', async () => {
    type('#list .add textarea', '  Elle yazılan not  ');
    type('#list .add input', 'Bir kitap');
    save().click();
    await flush();
    const [note] = await listNotes();
    expect(note).toMatchObject({ text: 'Elle yazılan not', title: 'Bir kitap', url: '' });
    expect($('#list .add')).toBeNull();
    expect($('#list blockquote').textContent).toBe('Elle yazılan not');
  });

  it('boş metin kaydedilemez; Vazgeç formu kapatır', async () => {
    type('#list .add textarea', '   ');
    expect(save().disabled).toBe(true);
    $('#list .add .ghost').click();
    expect($('#list .add')).toBeNull();
    expect(await listNotes()).toEqual([]);
  });

  it('arama yapınca yazılan taslak kaybolmaz; çift tıklama tek not ekler', async () => {
    type('#list .add textarea', 'taslak');
    type('#search', 'xyz');
    expect($<HTMLTextAreaElement>('#list .add textarea').value).toBe('taslak');
    save().click();
    save().click();
    await flush();
    expect(await listNotes()).toHaveLength(1);
  });
});
