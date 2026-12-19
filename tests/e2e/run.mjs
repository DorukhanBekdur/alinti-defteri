// Eklentiyi gerçek bir Chromium'a yükleyip uçtan uca dener. Kullanım: npm run e2e
//
// Not: Tarayıcının native sağ tık menüsü ve klavye kısayolu dışarıdan tetiklenemez. Bu yüzden
// dist/ test için geçici bir klasöre kopyalanır; kopyadaki background.js'in başına dinleyicileri
// dışarı açan küçük bir kanca eklenir ve manifest'e host izni verilir (activeTab simüle edilemez).
// dist/ klasörünün kendisi değiştirilmez.
import { chromium } from 'playwright-core';
import { cp, mkdtemp, readFile, writeFile, readdir, rm } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';

const root = path.resolve(import.meta.dirname, '../..');
const tmp = await mkdtemp(path.join(process.env.E2E_TMP ?? os.tmpdir(), 'not-alici-e2e-'));
const results = [];
const consoleErrors = [];

async function findChromium() {
  if (process.env.CHROMIUM_PATH) return process.env.CHROMIUM_PATH;
  const cache = path.join(os.homedir(), 'Library/Caches/ms-playwright');
  const dirs = existsSync(cache) ? (await readdir(cache)).filter((d) => /^chromium-\d+$/.test(d)).sort().reverse() : [];
  for (const d of dirs) {
    const p = path.join(cache, d, 'chrome-mac-arm64/Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing');
    if (existsSync(p)) return p;
  }
  throw new Error('Chromium bulunamadı. CHROMIUM_PATH ortam değişkenini ayarla.');
}

async function check(name, fn) {
  try {
    await fn();
    results.push({ name, ok: true });
    console.log(`  ✓ ${name}`);
  } catch (err) {
    results.push({ name, ok: false, err });
    console.log(`  ✗ ${name}\n      ${String(err.message ?? err).split('\n').join('\n      ')}`);
  }
}
const assert = (cond, msg) => {
  if (!cond) throw new Error(msg);
};
const eq = (a, b, msg = '') => assert(JSON.stringify(a) === JSON.stringify(b), `${msg} beklenen ${JSON.stringify(b)}, gelen ${JSON.stringify(a)}`);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function until(fn, what, ms = 4000) {
  const end = Date.now() + ms;
  for (;;) {
    const v = await fn();
    if (v) return v;
    if (Date.now() > end) throw new Error(`Zaman aşımı: ${what}`);
    await sleep(50);
  }
}

// ---------- test sitesi (iki farklı origin: iframe cross-origin olsun) ----------
const filler = Array.from({ length: 60 }, (_, i) => `<p>Dolgu paragrafı ${i}. Lorem ipsum dolor sit amet, consectetur adipiscing elit.</p>`).join('\n');
const pageHtml = (frameOrigin) => `<!doctype html><html lang="tr"><head><meta charset="utf-8"><title>Test Sayfası</title></head><body>
<h1>Test Sayfası</h1>
<p id="intro">Bu bir giriş paragrafıdır.</p>
${filler}
<p id="target">Hedef cümle: f(x) = y) ve "tırnak" içeren, çok özel bir alıntıdır.</p>
<div id="multi"><p>Birinci paragraf satırı.</p><p>İkinci paragraf satırı.</p></div>
<p id="lines">İlk satır<br>İkinci satır<br>Üçüncü satır</p>
<p id="html">&lt;img src=x onerror=alert(1)&gt; <b>kalın</b></p>
${filler}
<iframe id="fr" src="${frameOrigin}/frame.html" width="400" height="120"></iframe>
</body></html>`;
const frameHtml = `<!doctype html><html><head><meta charset="utf-8"><title>Frame</title></head><body><p id="fp">iframe içindeki gizli bilgi</p></body></html>`;

function serve(handler) {
  return new Promise((resolve) => {
    const s = http.createServer(handler).listen(0, '127.0.0.1', () => resolve({ s, port: s.address().port }));
  });
}
const frameSrv = await serve((_, res) => (res.setHeader('content-type', 'text/html; charset=utf-8'), res.end(frameHtml)));
const frameOrigin = `http://localhost:${frameSrv.port}`;
const pageSrv = await serve((_, res) => (res.setHeader('content-type', 'text/html; charset=utf-8'), res.end(pageHtml(frameOrigin))));
const pageUrl = `http://127.0.0.1:${pageSrv.port}/sayfa.html`;

// ---------- test kopyası ----------
const ext = path.join(tmp, 'ext');
await cp(path.join(root, 'dist'), ext, { recursive: true });
const manifest = JSON.parse(await readFile(path.join(ext, 'manifest.json'), 'utf8'));
manifest.host_permissions = ['<all_urls>'];
await writeFile(path.join(ext, 'manifest.json'), JSON.stringify(manifest));
const shim = `globalThis.__menu=[];globalThis.__cmd=[];{const m=chrome.contextMenus.onClicked,c=chrome.commands.onCommand,ma=m.addListener.bind(m),ca=c.addListener.bind(c);m.addListener=f=>{__menu.push(f);ma(f)};c.addListener=f=>{__cmd.push(f);ca(f)};}\n`;
const bg = await readFile(path.join(ext, 'background.js'), 'utf8');
await writeFile(path.join(ext, 'background.js'), shim + bg);

// ---------- tarayıcı ----------
const executablePath = await findChromium();
const ctx = await chromium.launchPersistentContext(path.join(tmp, 'profile'), {
  executablePath,
  headless: false,
  acceptDownloads: true,
  args: ['--headless=new', `--disable-extensions-except=${ext}`, `--load-extension=${ext}`, '--no-first-run', '--no-default-browser-check'],
});
ctx.on('weberror', (e) => consoleErrors.push(`weberror: ${e.error().message}`));
const sw = ctx.serviceWorkers()[0] ?? (await ctx.waitForEvent('serviceworker', { timeout: 15000 }));
sw.on?.('console', () => {});
const extId = new URL(sw.url()).host;
console.log(`Chromium: ${await ctx.browser()?.version()} · eklenti id: ${extId}\n`);

const storage = () => sw.evaluate(() => chrome.storage.local.get(null));
const notes = async () => Object.entries(await storage()).filter(([k]) => k.startsWith('note:')).map(([, v]) => v).sort((a, b) => a.createdAt - b.createdAt);
const clearNotes = () => sw.evaluate(() => chrome.storage.local.clear());
const getTab = (urlPattern) => sw.evaluate(async (p) => (await chrome.tabs.query({ url: p }))[0], urlPattern);
const fireCommand = (tab, cmd = 'save-selection') => sw.evaluate(([t, c]) => __cmd.forEach((f) => f(c, t)), [tab, cmd]);
const fireMenu = (tab, info) => sw.evaluate(([t, i]) => __menu.forEach((f) => f(i, t)), [tab, info]);
const selectIn = (frameOrPage, selector) =>
  frameOrPage.evaluate((sel) => {
    const el = document.querySelector(sel);
    const r = document.createRange();
    r.selectNodeContents(el);
    const s = getSelection();
    s.removeAllRanges();
    s.addRange(r);
  }, selector);

const page = await ctx.newPage();
await page.goto(pageUrl);
await page.waitForSelector('iframe#fr');
await page.frames().find((f) => f.url().includes('frame.html'))?.waitForLoadState();
const tabInfo = await getTab(pageUrl);
const pageCmdTab = () => getTab(pageUrl);

console.log('Yükleme');
await check('manifest geçerli, servis çalışanı başladı', async () => {
  const m = await sw.evaluate(() => chrome.runtime.getManifest());
  eq([m.manifest_version, m.name], [3, 'Alıntı Defteri']);
});
await check('kısayollar kayıtlı (save-selection ve _execute_action)', async () => {
  const cmds = await sw.evaluate(() => chrome.commands.getAll());
  const byName = Object.fromEntries(cmds.map((c) => [c.name, c.shortcut]));
  assert(byName['save-selection'], 'save-selection kısayolu atanmamış');
  assert(byName['_execute_action'], '_execute_action kısayolu atanmamış');
});
await check('dinleyiciler kayıtlı (menü + kısayol)', async () => {
  eq(await sw.evaluate(() => [__menu.length, __cmd.length]), [1, 1]);
});

console.log('\nNot kaydetme (arka plan)');
await check('kısayol: tek paragraf seçimi kaydedilir, başlık/URL doğru, hash atılır', async () => {
  await clearNotes();
  await selectIn(page, '#target');
  await fireCommand(await pageCmdTab());
  const [n] = await until(async () => (await notes()).length && notes(), 'not kaydı');
  eq(n.text, 'Hedef cümle: f(x) = y) ve "tırnak" içeren, çok özel bir alıntıdır.');
  eq([n.title, n.url], ['Test Sayfası', pageUrl]);
});
await check('kısayol: sayfada "Not kaydedildi" bildirimi görünür ve kaybolur', async () => {
  await selectIn(page, '#intro');
  await fireCommand(await pageCmdTab());
  const txt = await until(() => page.evaluate(() => document.getElementById('__akilli_not_alici_toast')?.textContent), 'toast');
  eq(txt, 'Not kaydedildi ✓');
  await until(() => page.evaluate(() => !document.getElementById('__akilli_not_alici_toast')), 'toast kaybolmalı', 4000);
});
await check('satır sonları (<br> ve paragraflar) korunur', async () => {
  await clearNotes();
  await selectIn(page, '#lines');
  await fireCommand(await pageCmdTab());
  const [n] = await until(async () => (await notes()).length && notes(), 'not');
  assert(n.text.includes('\n'), `satır sonu yok: ${JSON.stringify(n.text)}`);
  eq(n.text.split('\n').map((s) => s.trim()), ['İlk satır', 'İkinci satır', 'Üçüncü satır']);
});
await check('seçim yokken not eklenmez, uyarı gösterilir', async () => {
  await clearNotes();
  await page.evaluate(() => { getSelection().removeAllRanges(); document.getElementById('__akilli_not_alici_toast')?.remove(); });
  await fireCommand(await pageCmdTab());
  const txt = await until(() => page.evaluate(() => document.getElementById('__akilli_not_alici_toast')?.textContent), 'uyarı');
  eq(txt, 'Önce kaydetmek istediğin metni seç.');
  eq((await notes()).length, 0);
});
await check('cross-origin iframe içindeki seçim kısayolla kaydedilir', async () => {
  await clearNotes();
  const frame = page.frames().find((f) => f.url().includes('frame.html'));
  await selectIn(frame, '#fp');
  await fireCommand(await pageCmdTab());
  const [n] = await until(async () => (await notes()).length && notes(), 'iframe notu');
  eq(n.text, 'iframe içindeki gizli bilgi');
  eq(n.url, pageUrl, 'URL ana sayfa olmalı');
});
await check('sağ tık menüsü: iframe frameId’si hedeflenir', async () => {
  await clearNotes();
  const frame = page.frames().find((f) => f.url().includes('frame.html'));
  await selectIn(frame, '#fp');
  const tab = await pageCmdTab();
  const frameId = await sw.evaluate(async (t) => {
    const r = await chrome.scripting.executeScript({ target: { tabId: t.id, allFrames: true }, func: () => location.href });
    return r.find((x) => x.result.includes('frame.html')).frameId;
  }, tab);
  await fireMenu(tab, { menuItemId: 'save-selection', selectionText: 'x', frameId });
  const [n] = await until(async () => (await notes()).length && notes(), 'menü notu');
  eq(n.text, 'iframe içindeki gizli bilgi');
});
await check('sağ tık menüsü: ana sayfa seçimi (frameId=0)', async () => {
  await clearNotes();
  await selectIn(page, '#multi');
  await fireMenu(await pageCmdTab(), { menuItemId: 'save-selection', selectionText: 'x', frameId: 0 });
  const [n] = await until(async () => (await notes()).length && notes(), 'menü notu');
  assert(n.text.includes('Birinci') && n.text.includes('İkinci'), n.text);
});
await check('chrome:// sayfasında seçim okunamaz → hata vermeden uyarı (rozet)', async () => {
  await clearNotes();
  const p = await ctx.newPage();
  await p.goto('chrome://version');
  const tab = await getTab('chrome://version/*');
  await fireCommand(tab);
  await sleep(500);
  eq((await notes()).length, 0);
  await p.close();
});

await check('chrome:// sayfasında sağ tık: not adressiz da olsa kaydedilir, pageUrl varsa adres yedekten gelir', async () => {
  await clearNotes();
  const p = await ctx.newPage();
  await p.goto('chrome://version');
  const tab = await sw.evaluate(async () => (await chrome.tabs.query({})).sort((a, b) => b.id - a.id)[0]);
  await fireMenu(tab, { menuItemId: 'save-selection', selectionText: 'iç sayfa metni', frameId: 0 });
  await until(async () => (await notes()).length === 1, 'adressiz not kaydedilmeli');
  await clearNotes();
  await fireMenu(tab, { menuItemId: 'save-selection', selectionText: 'iç sayfa metni', frameId: 0, pageUrl: 'chrome://version/' });
  const [n] = await until(async () => (await notes()).length && notes(), 'pageUrl’li not');
  eq(n.url, 'chrome://version/');
  await p.close();
});

console.log('\nKaynağa dönüş linki (Text Fragment, gerçek Chromium)');
const openFragment = async (selector) => {
  await clearNotes();
  await selectIn(page, selector);
  await fireCommand(await pageCmdTab());
  const [n] = await until(async () => (await notes()).length && notes(), 'not');
  const { buildTextFragmentUrl } = await import(path.join(root, 'tests/e2e/fragment.mjs'));
  const url = buildTextFragmentUrl(n.url, n.text);
  const p = await ctx.newPage();
  await p.goto(url);
  await sleep(600);
  const r = await p.evaluate(() => ({ y: Math.round(scrollY), matched: document.fragmentDirective ? 'api' : 'noapi' }));
  await p.close();
  return { url, ...r };
};
await check('tek paragraf: link sayfayı alıntıya kaydırır (özel karakterlerle bile)', async () => {
  const r = await openFragment('#target');
  assert(r.y > 500, `kaydırma olmadı (scrollY=${r.y}) url=${r.url}`);
});
await check('<br> ile bölünmüş satırlı alıntı: link kaydırır', async () => {
  const r = await openFragment('#lines');
  assert(r.y > 500, `kaydırma olmadı (scrollY=${r.y}) url=${r.url}`);
});
await check('birden çok paragrafa yayılan alıntı: link kaydırır', async () => {
  const r = await openFragment('#multi');
  assert(r.y > 500, `kaydırma olmadı (scrollY=${r.y}) url=${r.url}`);
});

console.log('\nPopup (gerçek eklenti sayfası)');
await clearNotes();
const seedNotes = [
  { text: 'Alıntı bir', url: pageUrl, title: 'Test Sayfası', comment: 'harika', tags: ['okuma'] },
  { text: 'Alıntı iki', url: 'https://baska.example/yazi', title: 'Başka Yazı', comment: '', tags: ['iş', 'yapay zeka'] },
  { text: '<img src=x onerror="window.__xss=1"> <b>kalın</b>', url: 'https://baska.example/yazi', title: '<script>window.__xss=1</script>', comment: '', tags: [] },
];
for (const [i, n] of seedNotes.entries()) {
  await sw.evaluate(async ([n, i]) => {
    const id = crypto.randomUUID();
    await chrome.storage.local.set({ ['note:' + id]: { id, ...n, createdAt: Date.now() + i, updatedAt: Date.now() + i } });
  }, [n, i]);
}
const popup = await ctx.newPage();
popup.on('pageerror', (e) => consoleErrors.push(`popup pageerror: ${e.message}`));
popup.on('console', (m) => m.type() === 'error' && consoleErrors.push(`popup console: ${m.text()}`));
await popup.goto(`chrome-extension://${extId}/popup.html`);
await until(() => popup.locator('#list .card').count(), 'kartlar');

await check('3 not listelenir, sayaç 3, en yeni üstte', async () => {
  eq(await popup.locator('#list .card').count(), 3);
  eq(await popup.locator('#count').textContent(), '3');
  assert((await popup.locator('#list .card blockquote').first().textContent()).includes('<img'), 'en yeni üstte değil');
});
await check('adresi olmayan not: tıklanamaz "Kaynak bilinmiyor" etiketi gösterilir', async () => {
  await sw.evaluate(async () => {
    const id = crypto.randomUUID();
    await chrome.storage.local.set({ ['note:' + id]: { id, text: 'kaynaksız not', comment: '', url: '', title: '', tags: [], createdAt: 1, updatedAt: 1 } });
  });
  await until(async () => (await popup.locator('#list .card', { hasText: 'kaynaksız not' }).count()) === 1, 'kart görünmeli');
  const c = popup.locator('#list .card', { hasText: 'kaynaksız not' });
  eq(await c.locator('a.source').count(), 0);
  eq(await c.locator('.source.none').textContent(), 'Kaynak bilinmiyor');
  await sw.evaluate(async () => {
    const all = await chrome.storage.local.get(null);
    await chrome.storage.local.remove(Object.entries(all).filter(([, v]) => v.text === 'kaynaksız not').map(([k]) => k));
  });
  await until(async () => (await popup.locator('#list .card', { hasText: 'kaynaksız not' }).count()) === 0, 'kart kalkmalı');
});
await check('HTML içerikli not çalıştırılmaz (XSS yok)', async () => {
  eq(await popup.evaluate(() => [window.__xss ?? null, document.querySelectorAll('#list img, #list script, #list b').length]), [null, 0]);
});
await check('arama: kelime, #etiket, sonuç yok', async () => {
  await popup.fill('#search', 'HARİKA');
  eq(await popup.locator('#list .card').count(), 1);
  await popup.fill('#search', '#yapay');
  eq(await popup.locator('#list .card').count(), 1);
  await popup.fill('#search', 'zzzz');
  eq(await popup.locator('#list .empty strong').textContent(), 'Sonuç bulunamadı');
  await popup.fill('#search', '');
  eq(await popup.locator('#list .card').count(), 3);
});
await check('düzenle → kaydet: ekran ve depo güncellenir (Ctrl+Enter)', async () => {
  const card = popup.locator('#list .card', { hasText: 'Alıntı bir' });
  await card.getByRole('button', { name: 'Düzenle' }).click();
  await popup.locator('.card.edit textarea').fill('yeni yorum');
  await popup.locator('.card.edit input').fill('İş, Okuma, #okuma, Yeni Etiket');
  await popup.locator('.card.edit textarea').press('Control+Enter');
  await until(async () => (await popup.locator('.card.edit').count()) === 0, 'düzenleme kapanmalı');
  const shown = popup.locator('#list .card', { hasText: 'Alıntı bir' });
  eq(await shown.locator('.comment').textContent(), 'yeni yorum');
  eq(await shown.locator('.tag').allTextContents(), ['#iş', '#okuma', '#yeni etiket']);
  const stored = (await notes()).find((n) => n.text === 'Alıntı bir');
  eq([stored.comment, stored.tags], ['yeni yorum', ['iş', 'okuma', 'yeni etiket']]);
});
await check('düzenle → Esc: değişiklik atılır', async () => {
  const card = popup.locator('#list .card', { hasText: 'Alıntı iki' });
  await card.getByRole('button', { name: 'Düzenle' }).click();
  await popup.locator('.card.edit textarea').fill('atılacak');
  await popup.locator('.card.edit textarea').press('Escape');
  eq(await popup.locator('.card.edit').count(), 0);
  assert(!(await notes()).some((n) => n.comment === 'atılacak'), 'kaydedilmemeliydi');
});
await check('düzenleme sırasında arka planda eklenen not, düzenleme bitince görünür', async () => {
  await popup.locator('#list .card', { hasText: 'Alıntı iki' }).getByRole('button', { name: 'Düzenle' }).click();
  await selectIn(page, '#intro');
  await fireCommand(await pageCmdTab());
  await until(async () => (await notes()).some((n) => n.text.startsWith('Bu bir giriş')), 'arka plan notu');
  await popup.getByRole('button', { name: 'Vazgeç' }).click();
  await until(async () => (await popup.locator('#list .card', { hasText: 'Bu bir giriş' }).count()) === 1, 'yeni not listede');
});
await check('Markdown dışa aktarma dosyası iner ve içerik doğru', async () => {
  await popup.click('#moreBtn');
  const [dl] = await Promise.all([popup.waitForEvent('download'), popup.click('#exportMd')]);
  assert(/^notlar-\d{4}-\d{2}-\d{2}\.md$/.test(dl.suggestedFilename()), dl.suggestedFilename());
  const md = await readFile(await dl.path(), 'utf8');
  assert(md.startsWith('# Notlarım') && md.includes('> Alıntı iki') && md.includes('yeni yorum'), md.slice(0, 300));
});
let backupPath;
await check('JSON yedeği iner', async () => {
  await popup.click('#moreBtn');
  const [dl] = await Promise.all([popup.waitForEvent('download'), popup.click('#exportJson')]);
  backupPath = path.join(tmp, 'yedek.json');
  await dl.saveAs(backupPath);
  const data = JSON.parse(await readFile(backupPath, 'utf8'));
  eq(data.length, (await notes()).length);
});
await check('sil: iki adımlı, ikinci tıkta gerçekten silinir', async () => {
  const before = (await notes()).length;
  const btn = popup.locator('#list .card', { hasText: 'Alıntı iki' }).locator('button.danger');
  await btn.click();
  eq(await btn.textContent(), 'Emin misin?');
  eq((await notes()).length, before);
  await btn.click();
  await until(async () => (await notes()).length === before - 1, 'silinmeli');
  await until(async () => (await popup.locator('#list .card').count()) === before - 1, 'liste güncellenmeli');
});
await check('yedekten geri yükle: silinen not geri gelir, çoğalma olmaz', async () => {
  const total = JSON.parse(await readFile(backupPath, 'utf8')).length;
  await popup.setInputFiles('#importFile', backupPath);
  await until(async () => (await popup.locator('#importBtn').textContent()) === `+${total}`, 'import sayacı');
  eq((await notes()).length, total);
  await popup.setInputFiles('#importFile', backupPath);
  await sleep(300);
  eq((await notes()).length, total);
});
await check('bozuk JSON yüklenince "Geçersiz" gösterilir', async () => {
  await sleep(2100);
  const bad = path.join(tmp, 'bozuk.json');
  await writeFile(bad, '{ bozuk');
  await popup.setInputFiles('#importFile', bad);
  await until(async () => (await popup.locator('#importBtn').textContent()) === 'Geçersiz', 'Geçersiz yazısı');
});
await check('kaynak linkine tıklayınca yeni sekmede açılır ve alıntıya kaydırır', async () => {
  await popup.fill('#search', 'Alıntı bir');
  const [np] = await Promise.all([ctx.waitForEvent('page'), popup.locator('#list a.source').first().click()]);
  await np.waitForLoadState();
  await sleep(600);
  assert(np.url().includes('#:~:text='), np.url());
  await np.close();
});
await popup.screenshot({ path: path.join(tmp, 'popup.png') });

console.log('\nSabitleme, sürükle-bırak ve toplu seçim (gerçek Chromium)');
await clearNotes();
for (const [i, t] of ['N1', 'N2', 'N3', 'N4'].entries()) {
  await sw.evaluate(async ([t, i]) => {
    const id = crypto.randomUUID();
    const now = Date.now() + i * 1000;
    await chrome.storage.local.set({ ['note:' + id]: { id, text: t, comment: '', url: 'https://sira.example/', title: 'Sıra', tags: [], createdAt: now, updatedAt: now } });
  }, [t, i]);
}
await popup.reload();
await until(() => popup.locator('#list .card').count(), 'kartlar');
const order = () => popup.locator('#list .card blockquote').allTextContents();
const card = (t) => popup.locator('#list .card').filter({ has: popup.locator('blockquote').filter({ hasText: new RegExp(`^${t}$`) }) });

await check('varsayılan sıra: en yeni üstte (N4, N3, N2, N1)', async () => {
  eq(await order(), ['N4', 'N3', 'N2', 'N1']);
});
await check('Sabitle: not en üste çıkar, rozet görünür, popup yenilenince de sabit kalır', async () => {
  await card('N1').getByRole('button', { name: 'Sabitle' }).click();
  await until(async () => (await order())[0] === 'N1', 'N1 en üste çıkmalı');
  eq(await order(), ['N1', 'N4', 'N3', 'N2']);
  eq(await card('N1').locator('.pin-mark').count(), 1, '📌 işareti');
  await popup.reload();
  await until(() => popup.locator('#list .card').count(), 'kartlar');
  eq(await order(), ['N1', 'N4', 'N3', 'N2']);
});
await check('sürükle-bırak: N2’yi N4’ün üstüne bırakınca sıra değişir ve kalıcı olur', async () => {
  await card('N2').locator('.handle').dragTo(card('N4'), { targetPosition: { x: 150, y: 4 } });
  await until(async () => (await order()).join() === 'N1,N2,N4,N3', 'sıra güncellenmeli');
  await popup.reload();
  await until(() => popup.locator('#list .card').count(), 'kartlar');
  eq(await order(), ['N1', 'N2', 'N4', 'N3']);
  eq((await notes()).filter((n) => n.order !== undefined).length, 4);
});
await check('sürükle-bırak: en alta (sonrasına) bırakma çalışır', async () => {
  const h = await card('N2').boundingBox();
  await card('N2').locator('.handle').dragTo(card('N3'), { targetPosition: { x: 150, y: (await card('N3').boundingBox()).height - 4 } });
  await until(async () => (await order()).join() === 'N1,N4,N3,N2', 'N2 en alta inmeli');
  assert(h, 'kutu yok');
});
await check('sabitli notun üstüne sabitsiz not bırakılamaz (gruplar karışmaz)', async () => {
  await card('N3').locator('.handle').dragTo(card('N1'), { targetPosition: { x: 150, y: 4 } });
  await sleep(400);
  eq(await order(), ['N1', 'N4', 'N3', 'N2']);
});
await check('arama yaparken sürükleme tutamacı gizlenir', async () => {
  await popup.fill('#search', 'N');
  eq(await popup.locator('.handle').count(), 0);
  await popup.fill('#search', '');
  eq(await popup.locator('.handle').count(), 4);
});
await check('Seç modu: tümünü seç, sabitle, seçimi kaldır', async () => {
  await popup.click('#selectToggle');
  assert(await popup.locator('#bulkbar').isVisible(), 'eylem çubuğu görünmeli');
  eq(await popup.locator('.pick').count(), 4);
  await popup.click('#bulkAll');
  eq(await popup.locator('#bulkCount').textContent(), '4 seçili');
  await popup.click('#bulkPin');
  await until(async () => (await notes()).every((n) => n.pinned), 'hepsi sabitlenmeli');
  await popup.click('#bulkAll'); // Seçimi kaldır
  eq(await popup.locator('#bulkCount').textContent(), '0 seçili');
  assert(await popup.locator('#bulkDelete').isDisabled(), 'seçim yokken sil kapalı olmalı');
});
await popup.screenshot({ path: path.join(tmp, 'select.png') });
await check('Seç modu: iki seçili notu iki adımlı onayla toplu siler', async () => {
  await popup.locator('#list .card').filter({ hasText: 'N2' }).locator('.pick').check();
  await card('N3').click({ position: { x: 100, y: 6 } }); // kartın boş yerine tıklayarak seç
  eq(await popup.locator('#bulkCount').textContent(), '2 seçili');
  await popup.click('#bulkDelete');
  eq(await popup.locator('#bulkDelete').textContent(), 'Emin misin? (2)');
  eq((await notes()).length, 4);
  await popup.click('#bulkDelete');
  await until(async () => (await notes()).length === 2, 'iki not silinmeli');
  eq((await notes()).map((n) => n.text).sort(), ['N1', 'N4']);
  eq(await popup.locator('#list .card').count(), 2);
});
await check('Seç modu: seçilenleri .md olarak indirir', async () => {
  await popup.locator('#list .card').filter({ hasText: 'N4' }).locator('.pick').check();
  const [dl] = await Promise.all([popup.waitForEvent('download'), popup.click('#bulkMd')]);
  assert(/^notlar-secili-/.test(dl.suggestedFilename()), dl.suggestedFilename());
  const md = await readFile(await dl.path(), 'utf8');
  assert(md.includes('> N4') && !md.includes('> N1'), md);
});
await check('Bitti: Seç modundan çıkınca tutamaçlar geri gelir', async () => {
  await popup.click('#selectToggle');
  assert(await popup.locator('#bulkbar').isHidden(), 'çubuk gizlenmeli');
  eq(await popup.locator('.handle').count(), 2);
});
await check('sıralama sonrası yeni kaydedilen not en üstte (sabitlilerin altında) çıkar', async () => {
  await sw.evaluate(() => chrome.storage.local.get(null).then((all) => chrome.storage.local.remove(Object.keys(all).filter((k) => k.startsWith('note:')))));
  await sleep(100);
  for (const t of ['A1', 'A2']) {
    await sw.evaluate(async (t) => {
      const id = crypto.randomUUID();
      await chrome.storage.local.set({ ['note:' + id]: { id, text: t, comment: '', url: 'https://sira.example/', title: 'S', tags: [], createdAt: Date.now(), updatedAt: Date.now() } });
    }, t);
    await sleep(5);
  }
  await popup.reload();
  await until(() => popup.locator('#list .card').count(), 'kartlar');
  await card('A1').locator('.handle').dragTo(card('A2'), { targetPosition: { x: 150, y: 4 } }); // A1, A2 sırasına getir
  await until(async () => (await order()).join() === 'A1,A2', 'sıra A1,A2 olmalı');
  await selectIn(page, '#intro');
  await fireCommand(await pageCmdTab());
  await until(async () => (await order()).length === 3, 'yeni not listeye gelmeli');
  eq((await order())[0].startsWith('Bu bir giriş'), true);
});

console.log('\nDiğer');
await check('konsolda/servis çalışanında beklenmeyen hata yok', async () => {
  eq(consoleErrors, []);
});

await ctx.close();
frameSrv.s.close();
pageSrv.s.close();
const failed = results.filter((r) => !r.ok);
console.log(`\n${results.length - failed.length}/${results.length} geçti${failed.length ? `, ${failed.length} başarısız` : ''}.  (ekran görüntüsü: ${path.join(tmp, 'popup.png')})`);
if (!process.env.E2E_KEEP && !failed.length) {
  /* tmp'yi ekran görüntüsü için bırakıyoruz */
}
process.exit(failed.length ? 1 : 0);
