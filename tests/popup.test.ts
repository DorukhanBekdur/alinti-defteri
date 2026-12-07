// @vitest-environment jsdom
import { readFileSync } from 'node:fs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { addNote, listNotes } from '../src/shared/storage';
import { flush, installChromeMock } from './helpers/chromeMock';

let mock: ReturnType<typeof installChromeMock>;

const html = readFileSync('src/popup/popup.html', 'utf8');
const body = html.match(/<body>([\s\S]*)<\/body>/)![1]!.replace(/<script[\s\S]*?<\/script>/, '');

const $ = <T extends HTMLElement = HTMLElement>(sel: string) => document.querySelector(sel) as T;
const $$ = (sel: string, root: ParentNode = document) => [...root.querySelectorAll<HTMLElement>(sel)];
// Simgeli düğmeler erişilebilir adıyla (aria-label), yazılı düğmeler metniyle bulunur.
const button = (label: string, root: ParentNode = document) =>
  [...root.querySelectorAll('button')].find((b) => b.textContent === label || b.getAttribute('aria-label') === label) as HTMLButtonElement;
const cards = () => $$('#list .card');

async function openPopup(currentUrl = 'https://ornek.com/a#x') {
  vi.resetModules();
  mock.chrome.tabs.query.mockResolvedValue([{ url: currentUrl } as chrome.tabs.Tab]);
  await import('../src/popup/popup');
  await flush();
}

const seed = async () => {
  await addNote({ text: 'Birinci alıntı', url: 'https://ornek.com/a', title: 'Sayfa A', tags: ['okuma'], comment: 'harika' });
  await new Promise((r) => setTimeout(r, 2));
  await addNote({ text: 'İkinci alıntı', url: 'https://baska.com/b', title: 'Sayfa B', tags: ['iş', 'yapay zeka'] });
  await new Promise((r) => setTimeout(r, 2));
  await addNote({ text: 'Üçüncü alıntı', url: 'https://ornek.com/a', title: 'Sayfa A' });
};

beforeEach(() => {
  mock = installChromeMock();
  document.body.innerHTML = body;
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe('listeleme', () => {
  it('hiç not yokken boş durumu gösterir', async () => {
    await openPopup();
    expect($('#list .empty strong').textContent).toBe('Henüz not yok');
    expect($('#count').textContent).toBe('');
  });

  it('bu sayfada not varsa önce yalnızca onları gösterir; en yeni en üstte', async () => {
    await seed();
    await openPopup('https://ornek.com/a#baska-bolum');
    expect(cards().map((c) => c.querySelector('blockquote')!.textContent)).toEqual(['Üçüncü alıntı', 'Birinci alıntı']);
    expect($('#scopePage').classList.contains('active')).toBe(true);
    expect($('#count').textContent).toBe('3');
  });

  it('bu sayfada not yoksa otomatik olarak "Tümü" görünümüne geçer', async () => {
    await seed();
    await openPopup('https://hic-notu-yok.com/');
    expect(cards()).toHaveLength(3);
    expect($('#scopeAll').classList.contains('active')).toBe(true);
  });

  it('sekme URL’si okunamıyorsa çökmez', async () => {
    await seed();
    vi.resetModules();
    mock.chrome.tabs.query.mockResolvedValue([]);
    await import('../src/popup/popup');
    await flush();
    expect(cards()).toHaveLength(3);
  });

  it('kaynak linki text fragment içerir ve yeni sekmede açılır', async () => {
    await seed();
    await openPopup();
    const link = $<HTMLAnchorElement>('#list .card a.source');
    expect(link.href).toContain('#:~:text=');
    link.click();
    expect(mock.chrome.tabs.create).toHaveBeenCalledWith({ url: link.href });
  });

  it('HTML içeren not metni DOM’a eleman olarak eklenmez (XSS yok)', async () => {
    await addNote({ text: '<img src=x onerror=alert(1)><b>kalın</b>', url: 'https://ornek.com/a', title: '<script>x</script>', comment: '<i>y</i>' });
    await openPopup();
    expect($$('#list img, #list b, #list script, #list i')).toHaveLength(0);
    expect($('#list blockquote').textContent).toContain('<img src=x');
  });

  it('metne tıklayınca genişler/daralır', async () => {
    await seed();
    await openPopup();
    const q = $('#list blockquote');
    q.click();
    expect(q.classList.contains('expanded')).toBe(true);
    q.click();
    expect(q.classList.contains('expanded')).toBe(false);
  });
});

describe('arama', () => {
  const type = (v: string) => {
    const s = $<HTMLInputElement>('#search');
    s.value = v;
    s.dispatchEvent(new Event('input'));
  };
  const texts = () => cards().map((c) => c.querySelector('blockquote')!.textContent);

  it('metin, yorum, başlık, URL ve etiketlerde arar (Türkçe büyük/küçük harf duyarsız)', async () => {
    await seed();
    await openPopup('https://yok.com');
    type('HARİKA');
    expect(texts()).toEqual(['Birinci alıntı']);
    type('sayfa b');
    expect(texts()).toEqual(['İkinci alıntı']);
    type('baska.com');
    expect(texts()).toEqual(['İkinci alıntı']);
    type('İŞ');
    expect(texts()).toEqual(['İkinci alıntı']);
  });

  it('#etiket yalnızca etiketlerde arar (metinde geçen kelimeyi bulmaz)', async () => {
    await seed();
    await openPopup('https://yok.com');
    type('#okuma');
    expect(texts()).toEqual(['Birinci alıntı']);
    type('#yapay');
    expect(texts()).toEqual(['İkinci alıntı']);
    type('#alıntı');
    expect(texts()).toEqual([]);
  });

  it('sonuç yoksa mesaj gösterir; aramayı silince liste geri gelir', async () => {
    await seed();
    await openPopup('https://yok.com');
    type('zzzz');
    expect($('#list .empty strong').textContent).toBe('Sonuç bulunamadı');
    type('');
    expect(cards()).toHaveLength(3);
  });

  it('"Bu sayfa / Tümü" geçişi çalışır', async () => {
    await seed();
    await openPopup('https://ornek.com/a');
    expect(cards()).toHaveLength(2);
    $('#scopeAll').click();
    expect(cards()).toHaveLength(3);
    $('#scopePage').click();
    expect(cards()).toHaveLength(2);
  });

  it('etikete tıklayınca aramayı doldurur ve "Tümü"nde filtreler', async () => {
    await seed();
    await openPopup('https://ornek.com/a');
    button('#okuma')!.click();
    expect($<HTMLInputElement>('#search').value).toBe('#okuma');
    expect($('#scopeAll').classList.contains('active')).toBe(true);
    expect(texts()).toEqual(['Birinci alıntı']);
  });

  it('boşluklu etikete tıklayınca da filtreler', async () => {
    await seed();
    await openPopup('https://yok.com');
    button('#yapay zeka')!.click();
    expect(texts()).toEqual(['İkinci alıntı']);
  });
});

describe('düzenleme', () => {
  const edit = (card: HTMLElement) => button('Düzenle', card).click();

  it('yorum ve etiketleri kaydeder; kart güncel veriyle yeniden çizilir', async () => {
    await seed();
    await openPopup('https://ornek.com/a');
    const card = cards().find((c) => c.textContent!.includes('Birinci'))!;
    edit(card);
    const editing = $('#list .card.edit');
    editing.querySelector('textarea')!.value = 'yeni yorum';
    editing.querySelector('input')!.value = 'İş, Okuma, , #okuma, Yeni Etiket';
    button('Kaydet', editing).click();
    await flush();

    const updated = (await listNotes()).find((n) => n.text === 'Birinci alıntı')!;
    expect(updated.comment).toBe('yeni yorum');
    expect(updated.tags).toEqual(['iş', 'okuma', 'yeni etiket']);

    // Ekran da yeni veriyi göstermeli (eski veriyle kalmamalı).
    expect($$('#list .card.edit')).toHaveLength(0);
    const shown = cards().find((c) => c.textContent!.includes('Birinci'))!;
    expect(shown.querySelector('.comment')!.textContent).toBe('yeni yorum');
    expect($$('.tag', shown).map((t) => t.textContent)).toEqual(['#iş', '#okuma', '#yeni etiket']);
  });

  it('Ctrl+Enter kaydeder, Esc vazgeçer', async () => {
    await seed();
    await openPopup('https://ornek.com/a');
    edit(cards()[0]!);
    let editing = $('#list .card.edit');
    editing.querySelector('textarea')!.value = 'ctrl ile';
    editing.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', ctrlKey: true, bubbles: true }));
    await flush();
    expect((await listNotes()).some((n) => n.comment === 'ctrl ile')).toBe(true);
    expect($$('#list .card.edit')).toHaveLength(0);

    edit(cards()[0]!);
    editing = $('#list .card.edit');
    editing.querySelector('textarea')!.value = 'vazgeçilecek';
    editing.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    expect($$('#list .card.edit')).toHaveLength(0);
    expect((await listNotes()).some((n) => n.comment === 'vazgeçilecek')).toBe(false);
  });

  it('Cmd+Enter (Mac) de kaydeder', async () => {
    await seed();
    await openPopup('https://ornek.com/a');
    edit(cards()[0]!);
    const editing = $('#list .card.edit');
    editing.querySelector('textarea')!.value = 'cmd ile';
    editing.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', metaKey: true, bubbles: true }));
    await flush();
    expect((await listNotes()).some((n) => n.comment === 'cmd ile')).toBe(true);
  });

  it('düzenlerken başka bir yerden gelen değişiklik formu silmez', async () => {
    await seed();
    await openPopup('https://ornek.com/a');
    edit(cards()[0]!);
    $('#list .card.edit textarea').setAttribute('data-marker', '1');
    await addNote({ text: 'arka plandan', url: 'https://ornek.com/a', title: 'Sayfa A' });
    await flush();
    expect($('#list .card.edit textarea').getAttribute('data-marker')).toBe('1');
  });

  it('düzenleme bitince arka planda eklenen not listeye yansır', async () => {
    await seed();
    await openPopup('https://ornek.com/a');
    edit(cards()[0]!);
    await addNote({ text: 'arka plandan', url: 'https://ornek.com/a', title: 'Sayfa A' });
    await flush();
    button('Vazgeç')!.click();
    await flush();
    expect(cards().map((c) => c.querySelector('blockquote')!.textContent)).toContain('arka plandan');
  });
});

describe('silme', () => {
  it('iki adımlıdır: ilk tık onay ister, ikinci tık siler', async () => {
    await seed();
    await openPopup('https://ornek.com/a');
    const del = button('Sil', cards()[0]!);
    del.click();
    await flush();
    expect(del.textContent).toBe('Emin misin?');
    expect(await listNotes()).toHaveLength(3);
    del.click();
    await flush();
    expect(await listNotes()).toHaveLength(2);
    expect(cards()).toHaveLength(1);
  });

  it('onay 2,5 sn içinde verilmezse geri alınır', async () => {
    await seed();
    await openPopup('https://ornek.com/a');
    vi.useFakeTimers();
    const del = button('Sil', cards()[0]!);
    del.click();
    vi.advanceTimersByTime(2600);
    expect(del.getAttribute('aria-label')).toBe('Sil');
    del.click();
    expect(del.textContent).toBe('Emin misin?');
    expect(await listNotes()).toHaveLength(3);
  });
});

describe('kopyala', () => {
  it('alıntıyı kaynağıyla birlikte Markdown olarak panoya koyar', async () => {
    const writeText = vi.fn(async () => {});
    vi.stubGlobal('navigator', { clipboard: { writeText } });
    await addNote({ text: 'a\nb', url: 'https://ornek.com/a', title: 'Başlık' });
    await openPopup();
    button('Kopyala')!.click();
    await flush();
    expect(writeText).toHaveBeenCalledWith('> a\n> b\n\n— [Başlık](https://ornek.com/a)');
    expect(button('Kopyalandı')).toBeTruthy();
  });
});

describe('dışa/içe aktarma', () => {
  let blobs: Blob[];
  let downloads: { name: string; href: string }[];

  beforeEach(() => {
    blobs = [];
    downloads = [];
    vi.stubGlobal('URL', Object.assign(URL, {
      createObjectURL: (b: Blob) => (blobs.push(b), `blob:test/${blobs.length}`),
      revokeObjectURL: () => {},
    }));
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (this: HTMLAnchorElement) {
      if (this.download) downloads.push({ name: this.download, href: this.href });
    });
  });

  it('.md yalnızca görünen (filtrelenmiş) notları indirir', async () => {
    await seed();
    await openPopup('https://ornek.com/a');
    $('#exportMd').click();
    expect(downloads[0]?.name).toMatch(/^notlar-\d{4}-\d{2}-\d{2}\.md$/);
    const md = await blobs[0]!.text();
    expect(md).toContain('Birinci alıntı');
    expect(md).toContain('Üçüncü alıntı');
    expect(md).not.toContain('İkinci alıntı');
  });

  it('JSON yedeği tüm notları içerir ve geri yüklenebilir', async () => {
    await seed();
    await openPopup('https://ornek.com/a');
    $('#exportJson').click();
    expect(downloads[0]?.name).toMatch(/^notlar-yedek-\d{4}-\d{2}-\d{2}\.json$/);
    const backup = JSON.parse(await blobs[0]!.text());
    expect(backup).toHaveLength(3);
    expect(backup).toEqual(await listNotes());
  });

  const pick = async (content: string) => {
    const input = $<HTMLInputElement>('#importFile');
    const file = new File([content], 'yedek.json', { type: 'application/json' });
    Object.defineProperty(input, 'files', { value: [file], configurable: true });
    Object.defineProperty(input, 'value', { value: '', writable: true, configurable: true });
    input.dispatchEvent(new Event('change'));
    await flush();
    await flush();
  };

  it('geçerli yedeği içe aktarır ve sayıyı gösterir', async () => {
    await openPopup();
    const note = { id: 'i1', text: 'içe', comment: '', url: 'https://x.com/', title: 'X', tags: [], createdAt: 1, updatedAt: 1 };
    await pick(JSON.stringify([note, { bozuk: true }]));
    expect($('#importBtn').textContent).toBe('+1');
    expect(await listNotes()).toHaveLength(1);
    expect(cards()).toHaveLength(1);
  });

  it.each([['bozuk json {{'], ['{"a":1}'], ['[]'], ['[{"x":1}]']])('geçersiz dosyada (%s) "Geçersiz" yazar', async (content) => {
    await openPopup();
    await pick(content);
    expect($('#importBtn').textContent).toBe('Geçersiz');
    expect(await listNotes()).toHaveLength(0);
  });

  it('Yükle butonu dosya seçiciyi açar', async () => {
    await openPopup();
    const click = vi.spyOn($('#importFile'), 'click');
    $('#importBtn').click();
    expect(click).toHaveBeenCalled();
  });
});
