import { addNote } from '../shared/storage';

const MENU_ID = 'save-selection';

chrome.runtime.onInstalled.addListener(() => {
  chrome.contextMenus.create({
    id: MENU_ID,
    title: 'Seçili metni not al',
    contexts: ['selection'],
  });
});

chrome.contextMenus.onClicked.addListener((info, tab) => {
  if (info.menuItemId !== MENU_ID || !tab?.id) return;
  void saveFromTab(tab, info.frameId, info.selectionText, info.pageUrl);
});

chrome.commands.onCommand.addListener((command, tab) => {
  if (command !== 'save-selection' || !tab?.id) return;
  void saveFromTab(tab);
});

/**
 * Seçimi sayfadan okur (satır sonlarını korumak için; contextMenus'un
 * selectionText'i satır sonlarını siler) ve not olarak kaydeder.
 */
async function saveFromTab(tab: chrome.tabs.Tab, frameId?: number, fallbackText?: string, pageUrl?: string): Promise<void> {
  const tabId = tab.id!;
  let text = '';
  try {
    const results = await chrome.scripting.executeScript({
      target: frameId !== undefined ? { tabId, frameIds: [frameId] } : { tabId, allFrames: true },
      func: () => window.getSelection()?.toString() ?? '',
    });
    text = results.map((r) => (typeof r.result === 'string' ? r.result : '')).find((t) => t.trim()) ?? '';
  } catch {
    // chrome:// sayfaları, Web Store vb. yerlerde script çalıştırılamaz.
  }
  if (!text.trim()) text = fallbackText ?? '';

  if (!text.trim()) {
    await notify(tabId, 'Önce kaydetmek istediğin metni seç.', false);
    return;
  }

  try {
    // chrome:// gibi sayfalarda Chrome sekmenin url/başlığını eklentiye vermez; sağ tık verisindeki pageUrl yedeğe alınır.
    await addNote({ text, url: tab.url || pageUrl || '', title: tab.title ?? '' });
    await notify(tabId, 'Not kaydedildi ✓', true);
  } catch (err) {
    console.error('Not kaydedilemedi', err);
    await notify(tabId, 'Not kaydedilemedi', false);
  }
}

/** Sayfada küçük bir bildirim gösterir; mümkün değilse rozet (badge) kullanır. */
async function notify(tabId: number, message: string, ok: boolean): Promise<void> {
  try {
    await chrome.scripting.executeScript({
      target: { tabId },
      func: showToast,
      args: [message, ok],
    });
  } catch {
    await chrome.action.setBadgeBackgroundColor({ color: ok ? '#2d6a4f' : '#b3261e', tabId });
    await chrome.action.setBadgeText({ text: ok ? '✓' : '!', tabId });
    setTimeout(() => void chrome.action.setBadgeText({ text: '', tabId }), 2000);
  }
}

// Sayfa bağlamında çalışır: dışarıdaki hiçbir değişkene erişmemeli.
function showToast(message: string, ok: boolean): void {
  const ID = '__akilli_not_alici_toast';
  document.getElementById(ID)?.remove();
  const el = document.createElement('div');
  el.id = ID;
  el.textContent = message;
  el.setAttribute('role', 'status');
  Object.assign(el.style, {
    position: 'fixed',
    bottom: '24px',
    right: '24px',
    zIndex: '2147483647',
    padding: '10px 16px',
    borderRadius: '10px',
    font: '500 14px system-ui, -apple-system, Segoe UI, sans-serif',
    color: '#fff',
    background: ok ? '#2d6a4f' : '#b3261e',
    boxShadow: '0 6px 20px rgba(0,0,0,.25)',
    opacity: '0',
    transform: 'translateY(8px)',
    transition: 'opacity .2s, transform .2s',
  });
  document.documentElement.appendChild(el);
  requestAnimationFrame(() => {
    el.style.opacity = '1';
    el.style.transform = 'translateY(0)';
  });
  setTimeout(() => {
    el.style.opacity = '0';
    setTimeout(() => el.remove(), 250);
  }, 2000);
}
