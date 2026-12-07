// @vitest-environment jsdom
import { readFileSync } from 'node:fs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { noteToQuote, notesToMarkdown } from '../src/shared/markdown';
import { addNote, listNotes } from '../src/shared/storage';
import type { Note } from '../src/shared/types';
import { flush, installChromeMock } from './helpers/chromeMock';

const note = (over: Partial<Note> = {}): Note => ({
  id: '1',
  text: "Web'de seçtiğin metni kaynağıyla birlikte",
  comment: '',
  url: '',
  title: '',
  tags: [],
  createdAt: 1_700_000_000_000,
  updatedAt: 1_700_000_000_000,
  ...over,
});

describe('noteToQuote (Kopyala)', () => {
  it('adres ve başlık varsa alıntı + kaynak linki üretir', () => {
    expect(noteToQuote(note({ text: 'a\nb', url: 'https://ornek.com/a', title: 'Başlık' }))).toBe('> a\n> b\n\n— [Başlık](https://ornek.com/a)');
  });

  it('adres ve başlık yoksa yalnızca alıntıyı verir, boş link ([]()) üretmez', () => {
    const out = noteToQuote(note());
    expect(out).toBe("> Web'de seçtiğin metni kaynağıyla birlikte");
    expect(out).not.toContain('[]');
    expect(out).not.toContain('()');
  });

  it('adres yok, başlık varsa başlığı düz yazı olarak ekler', () => {
    expect(noteToQuote(note({ title: 'Eklentiler' }))).toBe("> Web'de seçtiğin metni kaynağıyla birlikte\n\n— Eklentiler");
  });

  it('başlık yok, adres varsa adresi hem etiket hem hedef yapar', () => {
    expect(noteToQuote(note({ url: 'https://a.com/x' }))).toContain('— [https://a.com/x](https://a.com/x)');
  });

  it('başlıktaki köşeli parantez ve adresteki parantez linki bozmaz; boş satırlar ">" olur', () => {
    const out = noteToQuote(note({ text: 'a\n\nb', title: 'X [y]', url: 'https://a.com/f_(1)' }));
    expect(out).toBe('> a\n>\n> b\n\n— [X \\[y\\]](https://a.com/f_%281%29)');
  });

  it('yalnızca boşluktan oluşan başlık/adres yok sayılır', () => {
    expect(noteToQuote(note({ title: '   ', url: '  ' }))).not.toContain('—');
  });
});

describe('notesToMarkdown — kaynaksız notlar', () => {
  it('"Kaynağa git" linki ve boş link üretmez; kendi başlığı altında toplar', () => {
    const md = notesToMarkdown([note({ id: 'a' }), note({ id: 'b', text: 'ikinci', createdAt: 1_700_000_100_000 })], new Date(0));
    expect(md).toContain('## Kaynağı bilinmeyen notlar');
    expect(md.match(/^## /gm)).toHaveLength(1);
    expect(md).not.toContain('Kaynağa git');
    expect(md).not.toMatch(/\]\(\)/);
    expect(md).toContain('<sub>');
  });

  it('kaynaksız ve kaynaklı notlar birlikte doğru gruplanır; etiketler korunur', () => {
    const md = notesToMarkdown([note({ tags: ['x'] }), note({ id: '2', url: 'https://a.com/', title: 'A' })], new Date(0));
    expect(md.match(/^## /gm)).toHaveLength(2);
    expect(md).toContain('## [A](https://a.com/)');
    expect(md).toContain('#x');
    expect(md.match(/Kaynağa git/g)).toHaveLength(1);
  });

  it('adresi olmayıp başlığı olan notta başlığı düz başlık yapar', () => {
    expect(notesToMarkdown([note({ title: 'Eklentiler' })], new Date(0))).toContain('## Eklentiler');
  });
});

describe('arka plan — adresi alınamayan sekme', () => {
  let mock: ReturnType<typeof installChromeMock>;
  const hiddenTab = { id: 9 } as chrome.tabs.Tab; // chrome:// sayfası: url ve title yok
  beforeEach(async () => {
    vi.resetModules();
    mock = installChromeMock();
    mock.chrome.scripting.executeScript.mockImplementation(async (inj: { args?: unknown[] }) => {
      if (inj.args) return [];
      throw new Error('Cannot access a chrome:// URL');
    });
    await import('../src/background/index');
  });
  afterEach(() => vi.unstubAllGlobals());

  it('menü verisindeki pageUrl yedeği kullanılır', async () => {
    mock.onMenuClicked.emit({ menuItemId: 'save-selection', selectionText: 'metin', pageUrl: 'chrome://extensions/#x' } as never, hiddenTab);
    await flush();
    const [n] = await listNotes();
    expect(n).toMatchObject({ text: 'metin', url: 'chrome://extensions/' });
  });

  it('sekmenin kendi adresi varsa o önceliklidir', async () => {
    mock.onMenuClicked.emit({ menuItemId: 'save-selection', selectionText: 'metin', pageUrl: 'https://yedek.com/' } as never, { id: 9, url: 'https://asil.com/' } as chrome.tabs.Tab);
    await flush();
    expect((await listNotes())[0]?.url).toBe('https://asil.com/');
  });

  it('pageUrl de yoksa yine de kaydeder (adressiz)', async () => {
    mock.onMenuClicked.emit({ menuItemId: 'save-selection', selectionText: 'metin' } as never, hiddenTab);
    await flush();
    expect(await listNotes()).toHaveLength(1);
    expect((await listNotes())[0]?.url).toBe('');
  });
});

describe('popup — kaynaksız not', () => {
  const html = readFileSync('src/popup/popup.html', 'utf8');
  const body = html.match(/<body>([\s\S]*)<\/body>/)![1]!.replace(/<script[\s\S]*?<\/script>/, '');
  let mock: ReturnType<typeof installChromeMock>;
  beforeEach(async () => {
    mock = installChromeMock();
    document.body.innerHTML = body;
    vi.resetModules();
    mock.chrome.tabs.query.mockResolvedValue([{ url: 'https://baska.com/' } as chrome.tabs.Tab]);
  });
  afterEach(() => vi.unstubAllGlobals());

  it('kartta tıklanamaz "Kaynak bilinmiyor" etiketi gösterir; Kopyala boş link üretmez', async () => {
    const writeText = vi.fn(async () => {});
    vi.stubGlobal('navigator', { clipboard: { writeText } });
    await addNote({ text: "Web'de seçtiğin metni kaynağıyla birlikte", url: '', title: '' });
    await import('../src/popup/popup');
    await flush();

    const card = document.querySelector('#list .card')!;
    expect(card.querySelector('a.source')).toBeNull();
    expect(card.querySelector('.source.none')!.textContent).toBe('Kaynak bilinmiyor');

    (card.querySelector('[aria-label="Kopyala"]') as HTMLButtonElement).click();
    await flush();
    expect(writeText).toHaveBeenCalledWith("> Web'de seçtiğin metni kaynağıyla birlikte");
  });

  it('başlığı boş ama adresi olan notta adres görünür ve link çalışır', async () => {
    await addNote({ text: 'x', url: 'https://a.com/yazi', title: '' });
    await import('../src/popup/popup');
    await flush();
    const a = document.querySelector<HTMLAnchorElement>('#list a.source')!;
    expect(a.textContent).toBe('https://a.com/yazi');
    a.click();
    expect(mock.chrome.tabs.create).toHaveBeenCalledOnce();
  });
});
