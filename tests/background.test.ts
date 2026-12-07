// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { listNotes } from '../src/shared/storage';
import { flush, installChromeMock } from './helpers/chromeMock';

let mock: ReturnType<typeof installChromeMock>;
const tab = { id: 7, url: 'https://ornek.com/yazi#bolum', title: 'Örnek' } as chrome.tabs.Tab;

/** executeScript: seçim okuma çağrısına `selection`, toast çağrısına `toast` davranışı verir. */
function stubScripting(selection: unknown[] | Error, toast: 'ok' | Error = 'ok') {
  mock.chrome.scripting.executeScript.mockImplementation(async (inj: { args?: unknown[] }) => {
    if (inj.args) {
      if (toast instanceof Error) throw toast;
      return [];
    }
    if (selection instanceof Error) throw selection;
    return selection.map((result) => ({ result }));
  });
}

const toastCalls = () => mock.chrome.scripting.executeScript.mock.calls.filter(([inj]) => inj.args).map(([inj]) => inj.args as [string, boolean]);

beforeEach(async () => {
  vi.resetModules();
  mock = installChromeMock();
  await import('../src/background/index');
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe('kurulum', () => {
  it('yüklenince yalnızca seçim bağlamında sağ tık menüsü oluşturur', () => {
    mock.onInstalled.emit();
    expect(mock.chrome.contextMenus.create).toHaveBeenCalledWith({
      id: 'save-selection',
      title: 'Seçili metni not al',
      contexts: ['selection'],
    });
  });
});

describe('sağ tık menüsü', () => {
  it('seçimi sayfadan okur, kaydeder ve başarı bildirimi gösterir', async () => {
    stubScripting(['Satır 1\nSatır 2']);
    mock.onMenuClicked.emit({ menuItemId: 'save-selection', selectionText: 'Satır 1 Satır 2', frameId: 0 } as never, tab);
    await flush();
    const notes = await listNotes();
    expect(notes).toHaveLength(1);
    expect(notes[0]).toMatchObject({ text: 'Satır 1\nSatır 2', url: 'https://ornek.com/yazi', title: 'Örnek' });
    expect(toastCalls()).toEqual([['Not kaydedildi ✓', true]]);
  });

  it('tıklanan iframe’i hedefler', async () => {
    stubScripting(['x']);
    mock.onMenuClicked.emit({ menuItemId: 'save-selection', frameId: 5 } as never, tab);
    await flush();
    expect(mock.chrome.scripting.executeScript.mock.calls[0]?.[0].target).toEqual({ tabId: 7, frameIds: [5] });
  });

  it('script çalışmazsa (chrome:// sayfası) menünün selectionText’ine düşer', async () => {
    stubScripting(new Error('Cannot access'));
    mock.onMenuClicked.emit({ menuItemId: 'save-selection', selectionText: 'yedek metin' } as never, tab);
    await flush();
    expect((await listNotes())[0]?.text).toBe('yedek metin');
  });

  it('başka menü öğelerini ve sekmesiz tıklamayı yok sayar', async () => {
    stubScripting(['x']);
    mock.onMenuClicked.emit({ menuItemId: 'baska' } as never, tab);
    mock.onMenuClicked.emit({ menuItemId: 'save-selection' } as never, undefined);
    await flush();
    expect(await listNotes()).toHaveLength(0);
    expect(mock.chrome.scripting.executeScript).not.toHaveBeenCalled();
  });
});

describe('klavye kısayolu', () => {
  it('tüm frame’lerden seçimi arar ve ilk dolu olanı kaydeder', async () => {
    stubScripting(['', '  ', 'iframe içindeki seçim', 'başka']);
    mock.onCommand.emit('save-selection', tab);
    await flush();
    expect(mock.chrome.scripting.executeScript.mock.calls[0]?.[0].target).toEqual({ tabId: 7, allFrames: true });
    expect((await listNotes())[0]?.text).toBe('iframe içindeki seçim');
  });

  it('seçim yoksa uyarı gösterir ve not eklemez', async () => {
    stubScripting(['', '   ']);
    mock.onCommand.emit('save-selection', tab);
    await flush();
    expect(await listNotes()).toHaveLength(0);
    expect(toastCalls()).toEqual([['Önce kaydetmek istediğin metni seç.', false]]);
  });

  it('result string değilse (null/undefined) çökmez', async () => {
    stubScripting([null, undefined, 42]);
    mock.onCommand.emit('save-selection', tab);
    await flush();
    expect(await listNotes()).toHaveLength(0);
  });

  it('başka komutları ve sekmesiz çağrıyı yok sayar', async () => {
    stubScripting(['x']);
    mock.onCommand.emit('baska', tab);
    mock.onCommand.emit('save-selection', undefined);
    await flush();
    expect(await listNotes()).toHaveLength(0);
  });

  it('başlıksız/URL’siz sekmede çökmez', async () => {
    stubScripting(['x']);
    mock.onCommand.emit('save-selection', { id: 1 } as chrome.tabs.Tab);
    await flush();
    expect(await listNotes()).toHaveLength(1);
  });
});

describe('hata durumları', () => {
  it('depolama hatasında "kaydedilemedi" gösterir', async () => {
    const err = vi.spyOn(console, 'error').mockImplementation(() => {});
    stubScripting(['x']);
    mock.chrome.storage.local.set.mockRejectedValueOnce(new Error('QUOTA_BYTES'));
    mock.onCommand.emit('save-selection', tab);
    await flush();
    expect(toastCalls()).toEqual([['Not kaydedilemedi', false]]);
    err.mockRestore();
  });

  it('sayfada bildirim gösterilemezse rozet kullanır ve 2 sn sonra temizler', async () => {
    vi.useFakeTimers();
    stubScripting(['x'], new Error('no toast'));
    mock.onCommand.emit('save-selection', tab);
    await vi.advanceTimersByTimeAsync(10);
    expect(mock.chrome.action.setBadgeText).toHaveBeenCalledWith({ text: '✓', tabId: 7 });
    expect(mock.chrome.action.setBadgeBackgroundColor).toHaveBeenCalledWith({ color: '#2d6a4f', tabId: 7 });
    await vi.advanceTimersByTimeAsync(2000);
    expect(mock.chrome.action.setBadgeText).toHaveBeenLastCalledWith({ text: '', tabId: 7 });
  });
});

describe('sayfaya enjekte edilen toast', () => {
  it('sayfa bağlamında tek başına çalışır, tekrarında eskisini değiştirir ve kendini kaldırır', async () => {
    stubScripting(['x']);
    mock.onCommand.emit('save-selection', tab);
    await flush();
    // executeScript fonksiyonu serileştirilip sayfada çalışır: dış değişkene erişememeli.
    const inj = mock.chrome.scripting.executeScript.mock.calls.find(([i]) => i.args)?.[0] as { func: (...a: unknown[]) => void; args: unknown[] };
    const standalone = new Function(`return (${inj.func.toString()})`)() as (m: string, ok: boolean) => void;

    vi.useFakeTimers();
    vi.stubGlobal('requestAnimationFrame', (cb: () => void) => cb());
    standalone('Merhaba', true);
    standalone('İkinci', false);
    const toasts = document.querySelectorAll('#__akilli_not_alici_toast');
    expect(toasts).toHaveLength(1);
    expect(toasts[0]?.textContent).toBe('İkinci');
    expect(toasts[0]?.getAttribute('role')).toBe('status');
    vi.advanceTimersByTime(3000);
    expect(document.getElementById('__akilli_not_alici_toast')).toBeNull();
  });
});
