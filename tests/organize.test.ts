// @vitest-environment jsdom
import { readFileSync } from 'node:fs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { addNote, deleteNotes, importNotes, listNotes, setOrder, updateNote, updateNotes } from '../src/shared/storage';
import { compareNotes, isNote, moveInOrder, type Note } from '../src/shared/types';
import { flush, installChromeMock } from './helpers/chromeMock';

const note = (over: Partial<Note> = {}): Note => ({
  id: 'x',
  text: 't',
  comment: '',
  url: 'https://a.com/',
  title: 'T',
  tags: [],
  createdAt: 1_700_000_000_000,
  updatedAt: 1_700_000_000_000,
  ...over,
});

let mock: ReturnType<typeof installChromeMock>;
beforeEach(() => {
  mock = installChromeMock();
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe('compareNotes', () => {
  const sort = (list: Note[]) => [...list].sort(compareNotes).map((n) => n.id);

  it('order yoksa yeniden eskiye, sabitliler her zaman önce', () => {
    expect(sort([note({ id: 'a', createdAt: 1 }), note({ id: 'b', createdAt: 3 }), note({ id: 'c', createdAt: 2, pinned: true })])).toEqual(['c', 'b', 'a']);
  });

  it('elle sıralananlar order’a göre dizilir; yeni (order’sız) not hepsinin üstünde çıkar', () => {
    const list = [note({ id: 'a', order: 1 }), note({ id: 'b', order: 3 }), note({ id: 'c', order: 2 }), note({ id: 'yeni', createdAt: Date.now() })];
    expect(sort(list)).toEqual(['yeni', 'b', 'c', 'a']);
  });

  it('sabitlilerin kendi içinde de order geçerlidir', () => {
    expect(sort([note({ id: 'a', pinned: true, order: 1 }), note({ id: 'b', pinned: true, order: 2 }), note({ id: 'c', order: 99 })])).toEqual(['b', 'a', 'c']);
  });

  it('pinned: false sabit sayılmaz', () => {
    expect(sort([note({ id: 'a', pinned: false, createdAt: 5 }), note({ id: 'b', createdAt: 1, pinned: true })])).toEqual(['b', 'a']);
  });
});

describe('moveInOrder', () => {
  const ids = ['a', 'b', 'c', 'd'];
  it.each([
    ['d', 'a', false, 'd,a,b,c'],
    ['a', 'd', true, 'b,c,d,a'],
    ['a', 'c', false, 'b,a,c,d'],
    ['a', 'c', true, 'b,c,a,d'],
    ['c', 'b', false, 'a,c,b,d'],
    ['b', 'a', true, 'a,b,c,d'],
  ])('%s → %s (arkasına=%s)', (id, target, after, expected) => {
    expect(moveInOrder(ids, id, target, after).join()).toBe(expected);
  });
  it('kendi üstüne ya da bilinmeyen id’ye bırakılırsa sıra değişmez; girdiyi bozmaz', () => {
    expect(moveInOrder(ids, 'a', 'a', true)).toEqual(ids);
    expect(moveInOrder(ids, 'z', 'a', true)).toEqual(ids);
    expect(moveInOrder(ids, 'a', 'z', true)).toEqual(ids);
    expect(ids).toEqual(['a', 'b', 'c', 'd']);
  });
});

describe('isNote — pinned/order', () => {
  it('eski kayıtlar (alansız) ve geçerli değerler kabul edilir; yanlış tipler reddedilir', () => {
    expect(isNote(note())).toBe(true);
    expect(isNote(note({ pinned: true, order: 3 }))).toBe(true);
    expect(isNote({ ...note(), pinned: 'evet' })).toBe(false);
    expect(isNote({ ...note(), order: '3' })).toBe(false);
    expect(isNote({ ...note(), order: NaN })).toBe(false);
  });
});

describe('storage — toplu işlemler ve sıralama', () => {
  const seed = async (n: number) => {
    const out: Note[] = [];
    for (let i = 0; i < n; i++) {
      out.push(await addNote({ text: `n${i}`, url: 'https://a.com', title: 'a' }));
      await new Promise((r) => setTimeout(r, 2));
    }
    return out;
  };

  it('setOrder verilen sırayı kalıcı yapar; yalnızca değişen kayıtları yazar; updatedAt’i değiştirmez', async () => {
    const [a, b, c] = await seed(3); // listede: c, b, a
    const before = await listNotes();
    expect(before.map((n) => n.id)).toEqual([c!.id, b!.id, a!.id]);

    await setOrder([a!.id, c!.id, b!.id]);
    const after = await listNotes();
    expect(after.map((n) => n.id)).toEqual([a!.id, c!.id, b!.id]);
    expect(after.map((n) => n.updatedAt)).toEqual([a!.updatedAt, c!.updatedAt, b!.updatedAt]);

    mock.chrome.storage.local.set.mockClear();
    await setOrder([a!.id, c!.id, b!.id]);
    expect(mock.chrome.storage.local.set).not.toHaveBeenCalled();
  });

  it('sıralamadan sonra eklenen yeni not en üstte çıkar', async () => {
    const [a, b] = await seed(2);
    await setOrder([a!.id, b!.id]);
    const fresh = await addNote({ text: 'yeni', url: 'https://a.com', title: 'a' });
    expect((await listNotes())[0]?.id).toBe(fresh.id);
  });

  it('çok sayıda ardışık taşımadan sonra da sıra doğru kalır (hassasiyet kaybı yok)', async () => {
    const list = await seed(6);
    let ids = (await listNotes()).map((n) => n.id);
    for (let i = 0; i < 80; i++) {
      ids = moveInOrder(ids, ids[ids.length - 1]!, ids[0]!, false);
      await setOrder(ids);
    }
    expect((await listNotes()).map((n) => n.id)).toEqual(ids);
    expect(new Set(ids).size).toBe(list.length);
  });

  it('setOrder olmayan id’leri yok sayar', async () => {
    const [a] = await seed(1);
    await setOrder(['yok', a!.id]);
    expect(Object.keys(mock.data).filter((k) => k.startsWith('note:'))).toHaveLength(1);
  });

  it('updateNotes tek yazmayla birden çok notu günceller; olmayanları atlar', async () => {
    const [a, b, c] = await seed(3);
    mock.chrome.storage.local.set.mockClear();
    const count = await updateNotes([a!.id, c!.id, 'yok'], { pinned: true });
    expect(count).toBe(2);
    expect(mock.chrome.storage.local.set).toHaveBeenCalledTimes(1);
    const byId = Object.fromEntries((await listNotes()).map((n) => [n.id, n.pinned]));
    expect(byId).toEqual({ [a!.id]: true, [b!.id]: undefined, [c!.id]: true });
    expect(await updateNotes([], { pinned: true })).toBe(0);
  });

  it('deleteNotes seçilenleri tek seferde siler, diğerlerine dokunmaz; boş listede çağrı yapmaz', async () => {
    const [a, b, c] = await seed(3);
    mock.chrome.storage.local.remove.mockClear();
    await deleteNotes([a!.id, c!.id]);
    expect((await listNotes()).map((n) => n.id)).toEqual([b!.id]);
    mock.chrome.storage.local.remove.mockClear();
    await deleteNotes([]);
    expect(mock.chrome.storage.local.remove).not.toHaveBeenCalled();
  });

  it('pinned/order içeren yedek geri yüklenince korunur; eski yedekler de yüklenir', async () => {
    await importNotes([note({ id: '1', pinned: true, order: 5 }), note({ id: '2' })]);
    const all = await listNotes();
    expect(all.map((n) => [n.id, n.pinned, n.order])).toEqual([
      ['1', true, 5],
      ['2', undefined, undefined],
    ]);
  });

  it('updateNote pinned değerini yazar', async () => {
    const [a] = await seed(1);
    expect((await updateNote(a!.id, { pinned: true }))?.pinned).toBe(true);
  });
});

// ------------------------------------------------------------------ popup

const html = readFileSync('src/popup/popup.html', 'utf8');
const body = html.match(/<body>([\s\S]*)<\/body>/)![1]!.replace(/<script[\s\S]*?<\/script>/, '');
const $ = <T extends HTMLElement = HTMLElement>(sel: string) => document.querySelector(sel) as T;
const $$ = (sel: string, root: ParentNode = document) => [...root.querySelectorAll<HTMLElement>(sel)];
// Simgeli düğmeler erişilebilir adıyla (aria-label), yazılı düğmeler metniyle bulunur.
const button = (label: string, root: ParentNode = document) =>
  [...root.querySelectorAll('button')].find((b) => b.textContent === label || b.getAttribute('aria-label') === label) as HTMLButtonElement;
const cards = () => $$('#list .card');
const texts = () => cards().map((c) => c.querySelector('blockquote')!.textContent);

async function openPopup(url = 'https://yok.com/') {
  vi.resetModules();
  document.body.innerHTML = body;
  mock.chrome.tabs.query.mockResolvedValue([{ url } as chrome.tabs.Tab]);
  await import('../src/popup/popup');
  await flush();
}

/** Listede (yeniden eskiye): C, B, A */
async function seedABC() {
  for (const t of ['A', 'B', 'C']) {
    await addNote({ text: t, url: 'https://ornek.com/a', title: 'Sayfa' });
    await new Promise((r) => setTimeout(r, 2));
  }
}

const drag = async (from: string, to: string, where: 'before' | 'after') => {
  const src = cards().find((c) => c.querySelector('blockquote')!.textContent === from)!;
  const dst = cards().find((c) => c.querySelector('blockquote')!.textContent === to)!;
  src.querySelector('.handle')!.dispatchEvent(new Event('dragstart', { bubbles: true }));
  const y = where === 'after' ? 1 : -1; // jsdom'da kart yüksekliği 0 → orta nokta 0
  dst.dispatchEvent(new MouseEvent('dragover', { bubbles: true, cancelable: true, clientY: y }));
  const marked = dst.classList.contains(`drop-${where}`);
  dst.dispatchEvent(new MouseEvent('drop', { bubbles: true, cancelable: true, clientY: y }));
  await flush();
  return marked;
};

describe('popup — sabitleme', () => {
  it('Sabitle notu en üste taşır, rozet gösterir; Sabiti kaldır eski yerine döndürür', async () => {
    await seedABC();
    await openPopup('https://ornek.com/a');
    expect(texts()).toEqual(['C', 'B', 'A']);

    button('Sabitle', cards().find((c) => c.textContent!.includes('A') && c.querySelector('blockquote')!.textContent === 'A')!).click();
    await flush();
    expect(texts()).toEqual(['A', 'C', 'B']);
    expect(cards()[0]!.classList.contains('pinned')).toBe(true);
    expect(cards()[0]!.querySelector('.pin-mark')!.getAttribute('title')).toBe('Sabitlendi');
    expect((await listNotes())[0]?.text).toBe('A');

    button('Sabiti kaldır', cards()[0]!).click();
    await flush();
    expect(texts()).toEqual(['C', 'B', 'A']);
    expect($$('.pin-mark')).toHaveLength(0);
  });

  it('arama sonuçlarında da sabitliler önce gelir', async () => {
    await seedABC();
    await updateNotes([(await listNotes()).find((n) => n.text === 'A')!.id], { pinned: true });
    await openPopup('https://ornek.com/a');
    const s = $<HTMLInputElement>('#search');
    s.value = 'sayfa';
    s.dispatchEvent(new Event('input'));
    expect(texts()).toEqual(['A', 'C', 'B']);
  });
});

describe('popup — sürükle bırak', () => {
  it('bir notu üste taşır ve sıra kalıcı olur (popup yeniden açılınca da)', async () => {
    await seedABC();
    await openPopup('https://ornek.com/a');
    expect(texts()).toEqual(['C', 'B', 'A']);
    expect(await drag('A', 'C', 'before')).toBe(true);
    expect(texts()).toEqual(['A', 'C', 'B']);

    await openPopup('https://ornek.com/a');
    expect(texts()).toEqual(['A', 'C', 'B']);
  });

  it('ortaya ve sona da taşınabilir', async () => {
    await seedABC();
    await openPopup('https://ornek.com/a');
    await drag('C', 'A', 'after');
    expect(texts()).toEqual(['B', 'A', 'C']);
    await drag('C', 'B', 'after');
    expect(texts()).toEqual(['B', 'C', 'A']);
  });

  it('her kartta tutamaç vardır ve yalnızca tutamaç sürüklenebilir', async () => {
    await seedABC();
    await openPopup('https://ornek.com/a');
    expect($$('.handle')).toHaveLength(3);
    expect($$('.handle').every((h) => h.getAttribute('draggable') === 'true')).toBe(true);
    expect(cards().some((c) => c.getAttribute('draggable') === 'true')).toBe(false);
  });

  it('sabitli ve sabitsiz gruplar arasında taşıma yapılmaz', async () => {
    await seedABC();
    await updateNotes([(await listNotes()).find((n) => n.text === 'B')!.id], { pinned: true });
    await openPopup('https://ornek.com/a');
    expect(texts()).toEqual(['B', 'C', 'A']);
    expect(await drag('A', 'B', 'before')).toBe(false); // bırakma hedefi olarak işaretlenmez
    expect(texts()).toEqual(['B', 'C', 'A']);
  });

  it('arama yapılırken tutamaç gösterilmez', async () => {
    await seedABC();
    await openPopup('https://ornek.com/a');
    const s = $<HTMLInputElement>('#search');
    s.value = 'sayfa';
    s.dispatchEvent(new Event('input'));
    expect($$('.handle')).toHaveLength(0);
    s.value = '';
    s.dispatchEvent(new Event('input'));
    expect($$('.handle')).toHaveLength(3);
  });

  it('düzenleme sırasında diğer kartlarda tutamaç yoktur', async () => {
    await seedABC();
    await openPopup('https://ornek.com/a');
    button('Düzenle', cards()[0]!).click();
    expect($$('.handle')).toHaveLength(0);
  });

  it('sürükleme bitince işaretler temizlenir', async () => {
    await seedABC();
    await openPopup('https://ornek.com/a');
    const [first, , last] = cards();
    last!.querySelector('.handle')!.dispatchEvent(new Event('dragstart', { bubbles: true }));
    first!.dispatchEvent(new MouseEvent('dragover', { bubbles: true, cancelable: true, clientY: -1 }));
    expect(first!.classList.contains('drop-before')).toBe(true);
    last!.querySelector('.handle')!.dispatchEvent(new Event('dragend', { bubbles: true }));
    expect($$('.drop-before, .drop-after, .dragging')).toHaveLength(0);
    expect(texts()).toEqual(['C', 'B', 'A']);
  });
});

describe('popup — toplu seçim', () => {
  const pick = (text: string) => {
    const c = cards().find((x) => x.querySelector('blockquote')!.textContent === text)!;
    const box = c.querySelector<HTMLInputElement>('.pick')!;
    box.checked = !box.checked;
    box.dispatchEvent(new Event('change', { bubbles: true }));
  };
  const bar = () => $('#bulkbar');

  it('Seç modu eylem çubuğunu ve onay kutularını açar; Bitti kapatır ve seçimi temizler', async () => {
    await seedABC();
    await openPopup('https://ornek.com/a');
    expect(bar().hidden).toBe(true);
    $('#selectToggle').click();
    expect(bar().hidden).toBe(false);
    expect($('#selectToggle').textContent).toBe('Bitti');
    expect($$('.pick')).toHaveLength(3);
    expect($$('.handle')).toHaveLength(0); // seçim modunda sürükleme kapalı
    pick('A');
    expect($('#bulkCount').textContent).toBe('1 seçili');
    $('#selectToggle').click();
    expect(bar().hidden).toBe(true);
    expect($$('.pick')).toHaveLength(0);
    $('#selectToggle').click();
    expect($('#bulkCount').textContent).toBe('0 seçili');
  });

  it('hiçbir şey seçili değilken eylem düğmeleri kapalıdır', async () => {
    await seedABC();
    await openPopup('https://ornek.com/a');
    $('#selectToggle').click();
    for (const id of ['bulkPin', 'bulkUnpin', 'bulkMd', 'bulkDelete']) expect($<HTMLButtonElement>(`#${id}`).disabled, id).toBe(true);
    pick('B');
    for (const id of ['bulkPin', 'bulkUnpin', 'bulkMd', 'bulkDelete']) expect($<HTMLButtonElement>(`#${id}`).disabled, id).toBe(false);
  });

  it('karta (boş bir yerine) tıklamak da seçer; link ve butonlar seçimi değiştirmez', async () => {
    vi.stubGlobal('navigator', { clipboard: { writeText: vi.fn(async () => {}) } });
    await seedABC();
    await openPopup('https://ornek.com/a');
    $('#selectToggle').click();
    cards()[0]!.querySelector<HTMLElement>('.date')!.click();
    expect($('#bulkCount').textContent).toBe('1 seçili');
    expect(cards()[0]!.classList.contains('selected')).toBe(true);
    cards()[0]!.querySelector<HTMLElement>('a.source')!.click();
    button('Kopyala', cards()[0]!).click();
    expect($('#bulkCount').textContent).toBe('1 seçili');
  });

  it('Tümünü seç / Seçimi kaldır', async () => {
    await seedABC();
    await openPopup('https://ornek.com/a');
    $('#selectToggle').click();
    $('#bulkAll').click();
    expect($('#bulkCount').textContent).toBe('3 seçili');
    expect($('#bulkAll').textContent).toBe('Seçimi kaldır');
    $('#bulkAll').click();
    expect($('#bulkCount').textContent).toBe('0 seçili');
    expect($('#bulkAll').textContent).toBe('Tümünü seç');
  });

  it('Tümünü seç yalnızca görünen (süzülmüş) notları seçer; işlemler de yalnızca onlara uygulanır', async () => {
    await addNote({ text: 'elma', url: 'https://ornek.com/a', title: 'Meyve' });
    await addNote({ text: 'armut', url: 'https://ornek.com/a', title: 'Meyve' });
    await addNote({ text: 'kalem', url: 'https://ornek.com/a', title: 'Kırtasiye' });
    await openPopup('https://ornek.com/a');
    $('#selectToggle').click();
    const s = $<HTMLInputElement>('#search');
    s.value = 'meyve';
    s.dispatchEvent(new Event('input'));
    $('#bulkAll').click();
    expect($('#bulkCount').textContent).toBe('2 seçili');
    s.value = '';
    s.dispatchEvent(new Event('input'));
    expect($('#bulkCount').textContent).toBe('2 seçili');
    $('#bulkAll').click(); // 3 görünür, 2 seçili → hepsini seç
    expect($('#bulkCount').textContent).toBe('3 seçili');
    s.value = 'kırtasiye';
    s.dispatchEvent(new Event('input'));
    $('#bulkDelete').click();
    $('#bulkDelete').click();
    await flush();
    expect((await listNotes()).map((n) => n.text).sort()).toEqual(['armut', 'elma']);
  });

  it('seçilenleri sabitler ve sabitlemesini kaldırır', async () => {
    await seedABC();
    await openPopup('https://ornek.com/a');
    $('#selectToggle').click();
    pick('A');
    pick('B');
    $('#bulkPin').click();
    await flush();
    expect((await listNotes()).filter((n) => n.pinned).map((n) => n.text).sort()).toEqual(['A', 'B']);
    expect(texts()).toEqual(['B', 'A', 'C']);
    $('#bulkAll').click();
    $('#bulkUnpin').click();
    await flush();
    expect((await listNotes()).some((n) => n.pinned)).toBe(false);
  });

  it('silme iki adımlıdır: ilk tık onay ister (sayıyı gösterir), ikinci tık seçilenleri siler', async () => {
    await seedABC();
    await openPopup('https://ornek.com/a');
    $('#selectToggle').click();
    pick('A');
    pick('C');
    $('#bulkDelete').click();
    await flush();
    expect($('#bulkDelete').textContent).toBe('Emin misin? (2)');
    expect(await listNotes()).toHaveLength(3);
    $('#bulkDelete').click();
    await flush();
    expect((await listNotes()).map((n) => n.text)).toEqual(['B']);
    expect(texts()).toEqual(['B']);
    expect($('#bulkCount').textContent).toBe('0 seçili');
    expect($('#bulkDelete').textContent).toBe('Sil');
  });

  it('onay 2,5 sn içinde verilmezse ya da seçim değişirse geri alınır', async () => {
    await seedABC();
    await openPopup('https://ornek.com/a');
    $('#selectToggle').click();
    pick('A');
    vi.useFakeTimers();
    $('#bulkDelete').click();
    vi.advanceTimersByTime(2600);
    expect($('#bulkDelete').textContent).toBe('Sil');
    $('#bulkDelete').click();
    expect($('#bulkDelete').textContent).toBe('Emin misin? (1)');
    pick('B');
    expect($('#bulkDelete').textContent).toBe('Sil');
    expect(await listNotes()).toHaveLength(3);
  });

  it('seçilenleri Markdown olarak indirir (seçilmeyenler dışarıda)', async () => {
    const blobs: Blob[] = [];
    vi.stubGlobal('URL', Object.assign(URL, { createObjectURL: (b: Blob) => (blobs.push(b), 'blob:x'), revokeObjectURL: () => {} }));
    const names: string[] = [];
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (this: HTMLAnchorElement) {
      names.push(this.download);
    });
    await seedABC();
    await openPopup('https://ornek.com/a');
    $('#selectToggle').click();
    pick('B');
    $('#bulkMd').click();
    expect(names[0]).toMatch(/^notlar-secili-\d{4}-\d{2}-\d{2}\.md$/);
    const md = await blobs[0]!.text();
    expect(md).toContain('> B');
    expect(md).not.toContain('> A');
    expect(md).not.toContain('> C');
  });

  it('arka planda silinen not seçimden düşer', async () => {
    await seedABC();
    await openPopup('https://ornek.com/a');
    $('#selectToggle').click();
    $('#bulkAll').click();
    await deleteNotes([(await listNotes())[0]!.id]);
    await flush();
    expect($('#bulkCount').textContent).toBe('2 seçili');
  });

  it('Seç moduna girmek düzenlemeyi kapatır', async () => {
    await seedABC();
    await openPopup('https://ornek.com/a');
    button('Düzenle', cards()[0]!).click();
    expect($$('.card.edit')).toHaveLength(1);
    $('#selectToggle').click();
    expect($$('.card.edit')).toHaveLength(0);
  });

  it('hiç not yokken Tümünü seç kapalıdır', async () => {
    await openPopup();
    $('#selectToggle').click();
    expect($<HTMLButtonElement>('#bulkAll').disabled).toBe(true);
  });
});

describe('popup — simgeli işlem düğmeleri', () => {
  it('Sabitle/Kopyala/Düzenle/Sil yalnızca simge gösterir; her birinin adı ve ipucu vardır', async () => {
    await seedABC();
    await openPopup('https://ornek.com/a');
    const actions = cards()[0]!.querySelectorAll<HTMLButtonElement>('.actions button');
    expect([...actions].map((b) => b.getAttribute('aria-label'))).toEqual(['Sabitle', 'Kopyala', 'Düzenle', 'Sil']);
    for (const b of actions) {
      expect(b.textContent, b.getAttribute('aria-label')!).toBe('');
      expect(b.title).toBe(b.getAttribute('aria-label'));
      expect(b.querySelectorAll('svg path').length).toBeGreaterThan(0);
    }
  });

  it('sabitli notun düğmesi "Sabiti kaldır" adını alır ve dolu (aktif) görünür', async () => {
    await seedABC();
    await updateNotes([(await listNotes())[0]!.id], { pinned: true });
    await openPopup('https://ornek.com/a');
    const pin = cards()[0]!.querySelector<HTMLButtonElement>('.actions button')!;
    expect(pin.getAttribute('aria-label')).toBe('Sabiti kaldır');
    expect(pin.classList.contains('on')).toBe(true);
  });

  it('silme onayında düğme "Emin misin?" yazısını gösterir, sonra yine yalnızca simgeye döner', async () => {
    await seedABC();
    await openPopup('https://ornek.com/a');
    vi.useFakeTimers();
    const del = button('Sil', cards()[0]!);
    del.click();
    expect(del.textContent).toBe('Emin misin?');
    expect(del.querySelector('svg')).not.toBeNull();
    vi.advanceTimersByTime(2600);
    expect(del.textContent).toBe('');
  });

  it('kopyalayınca simge geçici olarak onay işaretine döner', async () => {
    vi.stubGlobal('navigator', { clipboard: { writeText: vi.fn(async () => {}) } });
    await seedABC();
    await openPopup('https://ornek.com/a');
    const copy = button('Kopyala', cards()[0]!);
    const before = copy.querySelector('path')!.getAttribute('d');
    vi.useFakeTimers();
    copy.click();
    await Promise.resolve();
    await Promise.resolve();
    expect(copy.getAttribute('aria-label')).toBe('Kopyalandı');
    expect(copy.querySelector('path')!.getAttribute('d')).toBe('M20 6 9 17l-5-5');
    vi.advanceTimersByTime(1300);
    expect(copy.getAttribute('aria-label')).toBe('Kopyala');
    expect(copy.querySelector('path')!.getAttribute('d')).toBe(before);
  });
});
