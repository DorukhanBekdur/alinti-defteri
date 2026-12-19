import { formatDate, noteToQuote, notesToMarkdown } from '../shared/markdown';
import { addNote, deleteNote, deleteNotes, importNotes, listNotes, listTrash, onNotesChanged, purgeNotes, restoreNote, setOrder, updateNote, updateNotes, type TrashedNote } from '../shared/storage';
import { buildTextFragmentUrl } from '../shared/textFragment';
import { moveInOrder, parseTags, type Note } from '../shared/types';
import { applyMode, applyTheme, loadMode, loadTheme, saveTheme, toggleMode, watchSystemMode } from './theme';

const state = {
  notes: [] as Note[],
  trash: [] as TrashedNote[],
  showTrash: false,
  /** Açık olan "yeni not" formu. Öğe saklanır ki yeniden çizimde yazılanlar kaybolmasın. */
  addForm: null as HTMLElement | null,
  query: '',
  editingId: null as string | null,
  selectMode: false,
  selected: new Set<string>(),
  dragId: null as string | null,
};

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const listEl = $<HTMLElement>('list');
const searchEl = $<HTMLInputElement>('search');
const countEl = $<HTMLElement>('count');

/** Küçük, güvenli DOM yardımcısı: kullanıcı içeriği her zaman textContent ile yazılır (XSS yok). */
function h<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  props: Partial<HTMLElementTagNameMap[K]> & { className?: string } = {},
  ...children: (Node | string | null | false)[]
): HTMLElementTagNameMap[K] {
  const el = Object.assign(document.createElement(tag), props);
  for (const c of children) if (c) el.append(c);
  return el;
}

const lower = (s: string) => s.toLocaleLowerCase('tr');

function visibleNotes(): Note[] {
  const q = lower(state.query.trim());
  return state.notes.filter((n) => {
    if (!q) return true;
    if (q.startsWith('#')) return n.tags.some((t) => t.startsWith(q.slice(1)));
    return [n.text, n.comment, n.title, n.url, ...n.tags].some((f) => lower(f).includes(q));
  });
}

/** Sürükleme yalnızca süzülmemiş listede, seçim/düzenleme modunda değilken açıktır. */
const canDrag = () => !state.query.trim() && !state.selectMode && state.editingId === null && !state.addForm;

function render(): void {
  const notes = visibleNotes();
  countEl.textContent = state.notes.length ? `${state.notes.length}` : '';
  listEl.replaceChildren();
  updateBulkBar();
  $('trashbar').hidden = !state.showTrash;
  document.querySelector<HTMLElement>('.controls')!.hidden = state.showTrash;
  $('trashBtn').setAttribute('aria-pressed', String(state.showTrash));
  if (state.showTrash) return renderTrash();

  if (state.addForm) listEl.append(state.addForm);

  if (notes.length === 0 && !state.addForm) {
    listEl.append(
      h(
        'div',
        { className: 'empty' },
        h('strong', {
          textContent: state.query ? 'Sonuç bulunamadı' : 'Henüz not yok',
        }),
        state.query ? 'Farklı bir kelime ya da #etiket dene.' : 'Bir metin seç ve sağ tıkla ya da + ile ekle.',
      ),
    );
    return;
  }

  for (const note of notes) listEl.append(state.editingId === note.id ? editCard(note) : viewCard(note));
}

function renderTrash(): void {
  $<HTMLButtonElement>('trashEmpty').disabled = state.trash.length === 0;
  if (state.trash.length === 0) {
    listEl.append(h('div', { className: 'empty' }, h('strong', { textContent: 'Kutu boş' }), 'Sildiğin notlar burada görünür.'));
    return;
  }
  for (const note of state.trash) listEl.append(trashCard(note));
}

function trashCard(note: TrashedNote): HTMLElement {
  const restore = h('button', { className: 'ghost', textContent: 'Geri yükle' });
  restore.addEventListener('click', async () => {
    await restoreNote(note.id);
    await refresh();
  });
  const purge = h('button', { className: 'ghost danger', textContent: 'Kalıcı sil' });
  confirmTwice(purge, 'Emin misin?', async () => {
    await purgeNotes([note.id]);
    await refresh();
  });
  return h(
    'article',
    { className: 'card' },
    h('blockquote', { textContent: note.text }),
    note.comment ? h('p', { className: 'comment', textContent: note.comment }) : null,
    h('span', { className: 'source none', textContent: note.title || 'Kaynak bilinmiyor' }),
    h(
      'div',
      { className: 'row' },
      h('span', { className: 'date', textContent: `Silindi: ${formatDate(note.deletedAt)}` }),
      h('div', { className: 'actions' }, restore, purge),
    ),
  );
}

/** İki adımlı onay: ilk tık uyarır, 2,5 sn içinde ikinci tık işlemi yapar. */
function confirmTwice(btn: HTMLButtonElement, question: string, action: () => Promise<void>): void {
  const label = btn.textContent;
  let timer = 0;
  btn.addEventListener('click', async () => {
    if (btn.textContent !== question) {
      btn.textContent = question;
      timer = window.setTimeout(() => (btn.textContent = label), 2500);
      return;
    }
    clearTimeout(timer);
    btn.textContent = label;
    await action();
  });
}

function newNoteForm(): HTMLElement {
  const text = h('textarea', { rows: 3, placeholder: 'Notun…' });
  const title = h('input', { placeholder: 'Kaynak (isteğe bağlı): kitap, kişi, ders…' });
  const comment = h('textarea', { rows: 2, placeholder: 'Yorumun… (isteğe bağlı)' });
  const tags = h('input', { placeholder: 'Etiketler (virgülle): iş, okuma' });
  const saveBtn = h('button', { className: 'primary', textContent: 'Kaydet', disabled: true });
  const cancelBtn = h('button', { className: 'ghost', textContent: 'Vazgeç' });
  text.addEventListener('input', () => (saveBtn.disabled = !text.value.trim()));

  const close = () => {
    state.addForm = null;
    render();
  };
  const save = async () => {
    if (!text.value.trim() || saveBtn.disabled) return;
    saveBtn.disabled = true; // çift tıklama aynı notu iki kez eklemesin
    await addNote({
      text: text.value,
      url: '',
      title: title.value.trim() || 'Elle eklendi',
      comment: comment.value.trim(),
      tags: parseTags(tags.value),
    });
    state.addForm = null;
    searchEl.value = state.query = ''; // yeni not süzgece takılmasın
    await refresh();
  };
  saveBtn.addEventListener('click', () => void save());
  cancelBtn.addEventListener('click', close);

  const form = h(
    'article',
    { className: 'card edit add' },
    text,
    title,
    comment,
    tags,
    h('div', { className: 'row' }, h('span'), h('div', { className: 'actions' }, cancelBtn, saveBtn)),
  );
  form.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) void save();
    if (e.key === 'Escape') {
      e.preventDefault();
      close();
    }
  });
  return form;
}

function openAddForm(): void {
  state.addForm ??= newNoteForm();
  state.showTrash = false;
  state.selectMode = false;
  state.selected.clear();
  state.editingId = null;
  disarmBulkDelete();
  render();
  listEl.scrollTop = 0;
  state.addForm.querySelector('textarea')!.focus();
}

function setShowTrash(on: boolean): void {
  state.showTrash = on;
  state.addForm = null;
  setSelectMode(false); // seçim ve düzenleme durumunu sıfırlayıp yeniden çizer
}

// Simgeler: Lucide (ISC lisansı), 24x24, çizgi tabanlı.
const ICONS = {
  pin: ['M12 17v5', 'M9 10.76a2 2 0 0 1-1.11 1.79l-1.78.9A2 2 0 0 0 5 15.24V16a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-.76a2 2 0 0 0-1.11-1.79l-1.78-.9A2 2 0 0 1 15 10.76V7a1 1 0 0 1 1-1 2 2 0 0 0 0-4H8a2 2 0 0 0 0 4 1 1 0 0 1 1 1z'],
  copy: ['M11 9h9a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2h-9a2 2 0 0 1-2-2v-9a2 2 0 0 1 2-2z', 'M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1'],
  check: ['M20 6 9 17l-5-5'],
  edit: ['M12 20h9', 'M16.5 3.5a2.121 2.121 0 0 1 3 3L7 19l-4 1 1-4Z'],
  trash: ['M3 6h18', 'M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6', 'M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2', 'M10 11v6', 'M14 11v6'],
} as const;

function iconSvg(name: keyof typeof ICONS): SVGElement {
  const ns = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(ns, 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('aria-hidden', 'true');
  for (const d of ICONS[name]) {
    const path = document.createElementNS(ns, 'path');
    path.setAttribute('d', d);
    svg.append(path);
  }
  return svg;
}

/** Düğmenin simgesini ve (varsa) yanındaki kısa yazıyı günceller; erişilebilir ad ve ipucu `label` olur. */
function setIconButton(btn: HTMLButtonElement, icon: keyof typeof ICONS, label: string, text?: string): void {
  btn.setAttribute('aria-label', label);
  btn.title = label;
  btn.replaceChildren(iconSvg(icon), ...(text ? [h('span', { textContent: text })] : []));
}

function iconButton(icon: keyof typeof ICONS, label: string, className = 'ghost'): HTMLButtonElement {
  const btn = h('button', { className: `${className} icon-btn` });
  setIconButton(btn, icon, label);
  return btn;
}

function viewCard(note: Note): HTMLElement {
  const quote = h('blockquote', { textContent: note.text, title: 'Genişletmek için tıkla' });
  quote.addEventListener('click', () => quote.classList.toggle('expanded'));

  // Adresi olmayan notlar (ör. chrome:// sayfasından alınanlar) için tıklanamaz bir etiket gösterilir.
  const source = note.url
    ? h('a', { className: 'source', href: buildTextFragmentUrl(note.url, note.text), textContent: note.title || note.url, title: note.url })
    : h('span', { className: 'source none', textContent: note.title || 'Kaynak bilinmiyor', title: 'Bu notun bir sayfa bağlantısı yok.' });
  if (source instanceof HTMLAnchorElement) {
    source.addEventListener('click', (e) => {
      e.preventDefault();
      void chrome.tabs.create({ url: source.href });
    });
  }

  const tags = note.tags.length
    ? h(
        'div',
        { className: 'tags' },
        ...note.tags.map((t) => {
          const b = h('button', { className: 'tag', textContent: `#${t}`, title: 'Bu etikete göre filtrele' });
          b.addEventListener('click', () => {
            searchEl.value = state.query = `#${t}`;
            render();
          });
          return b;
        }),
      )
    : null;

  const editBtn = iconButton('edit', 'Düzenle');
  editBtn.addEventListener('click', () => {
    state.editingId = note.id;
    render();
  });

  const pinBtn = iconButton('pin', note.pinned ? 'Sabiti kaldır' : 'Sabitle', note.pinned ? 'ghost on' : 'ghost');
  pinBtn.addEventListener('click', async () => {
    await updateNote(note.id, { pinned: !note.pinned });
    await refresh();
  });

  const copyBtn = iconButton('copy', 'Kopyala');
  copyBtn.addEventListener('click', async () => {
    await navigator.clipboard.writeText(noteToQuote(note));
    setIconButton(copyBtn, 'check', 'Kopyalandı');
    setTimeout(() => setIconButton(copyBtn, 'copy', 'Kopyala'), 1200);
  });

  // İki adımlı silme: yanlışlıkla silmeyi önler, tarayıcı diyaloğu açmaz.
  const delBtn = iconButton('trash', 'Sil', 'ghost danger');
  let armed = false;
  delBtn.addEventListener('click', async () => {
    if (!armed) {
      armed = true;
      setIconButton(delBtn, 'trash', 'Silmeyi onayla', 'Emin misin?');
      setTimeout(() => {
        armed = false;
        setIconButton(delBtn, 'trash', 'Sil');
      }, 2500);
      return;
    }
    await deleteNote(note.id);
  });

  const card = h(
    'article',
    { className: note.pinned ? 'card pinned' : 'card' },
    quote,
    note.comment ? h('p', { className: 'comment', textContent: note.comment }) : null,
    tags,
    source,
    h(
      'div',
      { className: 'row' },
      h('span', { className: 'date', textContent: formatDate(note.createdAt) }),
      h('div', { className: 'actions' }, pinBtn, copyBtn, editBtn, delBtn),
    ),
    note.pinned ? h('span', { className: 'pin-mark', textContent: '📌', title: 'Sabitlendi' }) : null,
  );

  if (state.selectMode) makeSelectable(card, note);
  else if (canDrag()) makeDraggable(card, note);
  return card;
}

function makeSelectable(card: HTMLElement, note: Note): void {
  const box = h('input', { type: 'checkbox', className: 'pick', checked: state.selected.has(note.id) });
  box.setAttribute('aria-label', 'Notu seç');
  const apply = (on: boolean) => {
    if (on) state.selected.add(note.id);
    else state.selected.delete(note.id);
    box.checked = on;
    card.classList.toggle('selected', on);
    disarmBulkDelete();
    updateBulkBar();
  };
  box.addEventListener('change', () => apply(box.checked));
  card.addEventListener('click', (e) => {
    // Kartın boş bir yerine tıklamak da seçer; link/buton/onay kutusu kendi işini yapar.
    if ((e.target as HTMLElement).closest('a, button, input')) return;
    apply(!state.selected.has(note.id));
  });
  card.classList.add('selectable');
  card.classList.toggle('selected', state.selected.has(note.id));
  card.prepend(box);
}

const clearDropMarks = () => listEl.querySelectorAll('.drop-before, .drop-after').forEach((c) => c.classList.remove('drop-before', 'drop-after'));

/** Sabitli ve sabitsiz notlar kendi gruplarında sıralanır; gruplar arası taşıma yoktur. */
function dragTarget(note: Note): Note | null {
  const dragged = state.notes.find((n) => n.id === state.dragId);
  return dragged && dragged.id !== note.id && !!dragged.pinned === !!note.pinned ? dragged : null;
}

function makeDraggable(card: HTMLElement, note: Note): void {
  const handle = h('span', { className: 'handle', textContent: '⋮⋮', title: 'Sürükleyerek sırala', draggable: true });
  handle.setAttribute('aria-label', 'Sıralamak için sürükle');
  card.classList.add('has-handle');
  card.prepend(handle);

  handle.addEventListener('dragstart', (e) => {
    state.dragId = note.id;
    card.classList.add('dragging');
    if (e.dataTransfer) {
      e.dataTransfer.effectAllowed = 'move';
      e.dataTransfer.setData('text/plain', note.id);
      e.dataTransfer.setDragImage?.(card, 16, 16);
    }
  });
  handle.addEventListener('dragend', () => {
    state.dragId = null;
    card.classList.remove('dragging');
    clearDropMarks();
  });

  const isAfter = (e: DragEvent) => {
    const r = card.getBoundingClientRect();
    return e.clientY > r.top + r.height / 2;
  };
  card.addEventListener('dragover', (e) => {
    if (!dragTarget(note)) return;
    e.preventDefault();
    if (e.dataTransfer) e.dataTransfer.dropEffect = 'move';
    clearDropMarks();
    card.classList.add(isAfter(e) ? 'drop-after' : 'drop-before');
  });
  card.addEventListener('dragleave', (e) => {
    if (!card.contains(e.relatedTarget as Node | null)) card.classList.remove('drop-before', 'drop-after');
  });
  card.addEventListener('drop', (e) => {
    const dragged = dragTarget(note);
    if (!dragged) return;
    e.preventDefault();
    clearDropMarks();
    void moveNote(dragged.id, note.id, isAfter(e));
  });
}

async function moveNote(id: string, targetId: string, after: boolean): Promise<void> {
  state.dragId = null;
  const ids = moveInOrder(state.notes.map((n) => n.id), id, targetId, after);
  await setOrder(ids);
  await refresh();
}

// ---- Toplu seçim ----

const bulk = {
  bar: $<HTMLElement>('bulkbar'),
  count: $<HTMLElement>('bulkCount'),
  all: $<HTMLButtonElement>('bulkAll'),
  pin: $<HTMLButtonElement>('bulkPin'),
  unpin: $<HTMLButtonElement>('bulkUnpin'),
  md: $<HTMLButtonElement>('bulkMd'),
  del: $<HTMLButtonElement>('bulkDelete'),
  delArmed: false,
  delTimer: 0,
};

/** Toplu işlemler yalnızca ekrandaki (süzüldükten sonra görünen) seçili notlara uygulanır. */
const selectedNotes = () => visibleNotes().filter((n) => state.selected.has(n.id));

function disarmBulkDelete(): void {
  clearTimeout(bulk.delTimer);
  bulk.delArmed = false;
}

function updateBulkBar(): void {
  $('selectToggle').textContent = state.selectMode ? 'Bitti' : 'Seç';
  $('selectToggle').classList.toggle('active', state.selectMode);
  bulk.bar.hidden = !state.selectMode;
  if (!state.selectMode) return;

  const visible = visibleNotes();
  const picked = selectedNotes();
  bulk.count.textContent = `${picked.length} seçili`;
  bulk.all.textContent = visible.length > 0 && picked.length === visible.length ? 'Seçimi kaldır' : 'Tümünü seç';
  bulk.all.disabled = visible.length === 0;
  for (const b of [bulk.pin, bulk.unpin, bulk.md, bulk.del]) b.disabled = picked.length === 0;
  bulk.del.textContent = bulk.delArmed ? `Emin misin? (${picked.length})` : 'Sil';
}

function setSelectMode(on: boolean): void {
  state.selectMode = on;
  if (on) state.addForm = null;
  state.selected.clear();
  state.editingId = null;
  disarmBulkDelete();
  render();
}

function editCard(note: Note): HTMLElement {
  const comment = h('textarea', { rows: 3, placeholder: 'Yorumun…', value: note.comment });
  const tags = h('input', { placeholder: 'Etiketler (virgülle): iş, okuma', value: note.tags.join(', ') });

  // Düzenleme sırasında gelen depolama değişiklikleri yok sayılır (form silinmesin diye);
  // bu yüzden düzenleme bitince listeyi depodan yeniden yükleriz.
  const save = async () => {
    await updateNote(note.id, { comment: comment.value.trim(), tags: parseTags(tags.value) });
    state.editingId = null;
    await refresh();
  };
  const cancel = () => {
    state.editingId = null;
    render();
    void refresh();
  };

  const saveBtn = h('button', { className: 'primary', textContent: 'Kaydet' });
  saveBtn.addEventListener('click', () => void save());
  const cancelBtn = h('button', { className: 'ghost', textContent: 'Vazgeç' });
  cancelBtn.addEventListener('click', cancel);

  const card = h(
    'article',
    { className: 'card edit' },
    h('blockquote', { textContent: note.text }),
    comment,
    tags,
    h('div', { className: 'row' }, h('span'), h('div', { className: 'actions' }, cancelBtn, saveBtn)),
  );
  card.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) void save();
    if (e.key === 'Escape') {
      e.preventDefault();
      cancel();
    }
  });
  queueMicrotask(() => comment.focus());
  return card;
}

function download(filename: string, content: string, type: string): void {
  const url = URL.createObjectURL(new Blob([content], { type }));
  const a = h('a', { href: url, download: filename });
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

const today = () => new Date().toISOString().slice(0, 10);

/** Başlıktaki açılır menüler: [açan düğme, menü]. Aynı anda yalnızca biri açıktır. */
const MENUS = [
  ['themeBtn', 'themeMenu'],
  ['moreBtn', 'moreMenu'],
] as const;

/** Verilen menüyü açar, diğerlerini kapatır; `null` hepsini kapatır. */
function openMenu(menuId: string | null): void {
  for (const [btnId, id] of MENUS) {
    $(id).hidden = id !== menuId;
    $(btnId).setAttribute('aria-expanded', String(id === menuId));
  }
}

function initMenus(): void {
  for (const [btnId, id] of MENUS) {
    $(btnId).addEventListener('click', () => openMenu($(id).hidden ? id : null));
  }
  document.addEventListener('click', (e) => {
    const target = e.target as Node;
    const inside = MENUS.some((pair) => pair.some((id) => $(id).contains(target)));
    if (!inside && target !== $('importFile')) openMenu(null);
  });
  document.addEventListener('keydown', (e) => {
    const open = MENUS.find(([, id]) => !$(id).hidden);
    if (e.key !== 'Escape' || !open) return;
    e.preventDefault(); // popup'ın kapanmasını engelle, yalnızca menüyü kapat
    openMenu(null);
    $(open[0]).focus();
  });
  // "Yükle" menüyü açık bırakır: sonuç (+N / Geçersiz) düğmenin üstünde gösterilir.
  for (const id of ['exportMd', 'exportJson']) $(id).addEventListener('click', () => openMenu(null));
  for (const b of $('themeMenu').querySelectorAll<HTMLButtonElement>('button.theme')) {
    b.addEventListener('click', () => saveTheme(b.dataset.theme));
  }
  $('modeBtn').addEventListener('click', toggleMode);
}

async function refresh(): Promise<void> {
  state.notes = await listNotes();
  state.trash = await listTrash();
  const existing = new Set(state.notes.map((n) => n.id));
  for (const id of state.selected) if (!existing.has(id)) state.selected.delete(id);
  render();
}

async function init(): Promise<void> {
  applyTheme(loadTheme()); // ilk await'ten önce: renk sıçraması olmasın
  applyMode(loadMode());
  watchSystemMode();
  initMenus();

  await refresh();
  searchEl.addEventListener('input', () => {
    state.query = searchEl.value;
    render();
  });
  $('selectToggle').addEventListener('click', () => setSelectMode(!state.selectMode));
  $('addBtn').addEventListener('click', openAddForm);
  $('trashBtn').addEventListener('click', () => setShowTrash(!state.showTrash));
  $('trashBack').addEventListener('click', () => setShowTrash(false));
  confirmTwice($<HTMLButtonElement>('trashEmpty'), 'Emin misin?', async () => {
    await purgeNotes(state.trash.map((n) => n.id));
    await refresh();
  });
  bulk.all.addEventListener('click', () => {
    const visible = visibleNotes();
    const allPicked = visible.length > 0 && selectedNotes().length === visible.length;
    for (const n of visible) {
      if (allPicked) state.selected.delete(n.id);
      else state.selected.add(n.id);
    }
    disarmBulkDelete();
    render();
  });
  const setPinned = (pinned: boolean) => async () => {
    await updateNotes(selectedNotes().map((n) => n.id), { pinned });
    await refresh();
  };
  bulk.pin.addEventListener('click', setPinned(true));
  bulk.unpin.addEventListener('click', setPinned(false));
  bulk.md.addEventListener('click', () => download(`notlar-secili-${today()}.md`, notesToMarkdown(selectedNotes()), 'text/markdown'));
  // İki adımlı silme: ilk tık onay ister, 2,5 sn içinde ikinci tık siler.
  bulk.del.addEventListener('click', async () => {
    if (!bulk.delArmed) {
      bulk.delArmed = true;
      updateBulkBar();
      bulk.delTimer = window.setTimeout(() => {
        bulk.delArmed = false;
        updateBulkBar();
      }, 2500);
      return;
    }
    disarmBulkDelete();
    await deleteNotes(selectedNotes().map((n) => n.id));
    await refresh();
  });

  $('exportMd').addEventListener('click', () =>
    download(`notlar-${today()}.md`, notesToMarkdown(visibleNotes()), 'text/markdown'),
  );
  $('exportJson').addEventListener('click', () =>
    download(`notlar-yedek-${today()}.json`, JSON.stringify(state.notes, null, 2), 'application/json'),
  );

  const fileInput = $<HTMLInputElement>('importFile');
  $('importBtn').addEventListener('click', () => fileInput.click());
  fileInput.addEventListener('change', async () => {
    const file = fileInput.files?.[0];
    if (!file) return;
    try {
      const count = await importNotes(JSON.parse(await file.text()));
      $('importBtn').textContent = count ? `+${count}` : 'Geçersiz';
    } catch {
      $('importBtn').textContent = 'Geçersiz';
    }
    setTimeout(() => ($('importBtn').textContent = 'Yükle'), 2000);
    fileInput.value = '';
  });

  onNotesChanged(() => {
    if (!state.editingId) void refresh();
  });
  searchEl.focus();
}

void init();
