import { formatDate, noteToQuote, notesToMarkdown } from '../shared/markdown';
import { deleteNote, deleteNotes, importNotes, listNotes, onNotesChanged, setOrder, updateNote, updateNotes } from '../shared/storage';
import { buildTextFragmentUrl } from '../shared/textFragment';
import { moveInOrder, normalizeUrl, parseTags, type Note } from '../shared/types';

type Scope = 'page' | 'all';

const state = {
  notes: [] as Note[],
  query: '',
  scope: 'page' as Scope,
  currentUrl: '',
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
    if (state.scope === 'page' && n.url !== state.currentUrl) return false;
    if (!q) return true;
    if (q.startsWith('#')) return n.tags.some((t) => t.startsWith(q.slice(1)));
    return [n.text, n.comment, n.title, n.url, ...n.tags].some((f) => lower(f).includes(q));
  });
}

/** Sürükleme yalnızca süzülmemiş listede, seçim/düzenleme modunda değilken açıktır. */
const canDrag = () => !state.query.trim() && !state.selectMode && state.editingId === null;

function render(): void {
  const notes = visibleNotes();
  countEl.textContent = state.notes.length ? `${state.notes.length}` : '';
  listEl.replaceChildren();
  updateBulkBar();

  if (notes.length === 0) {
    const pageEmpty = state.scope === 'page' && !state.query;
    listEl.append(
      h(
        'div',
        { className: 'empty' },
        h('strong', {
          textContent: state.query ? 'Sonuç bulunamadı' : pageEmpty ? 'Bu sayfada henüz not yok' : 'Henüz not yok',
        }),
        state.query ? 'Farklı bir kelime ya da #etiket dene.' : 'Bir metin seç ve sağ tıkla.',
      ),
    );
    return;
  }

  for (const note of notes) listEl.append(state.editingId === note.id ? editCard(note) : viewCard(note));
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
    : h('span', { className: 'source none', textContent: note.title || 'Kaynak bilinmiyor', title: 'Bu not, sayfa adresi alınamadığı için kaynaksız kaydedildi (ör. chrome:// sayfaları).' });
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
            setScope('all');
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

function setScope(scope: Scope): void {
  state.scope = scope;
  $('scopePage').classList.toggle('active', scope === 'page');
  $('scopeAll').classList.toggle('active', scope === 'all');
  render();
}

function download(filename: string, content: string, type: string): void {
  const url = URL.createObjectURL(new Blob([content], { type }));
  const a = h('a', { href: url, download: filename });
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

const today = () => new Date().toISOString().slice(0, 10);

async function refresh(): Promise<void> {
  state.notes = await listNotes();
  const existing = new Set(state.notes.map((n) => n.id));
  for (const id of state.selected) if (!existing.has(id)) state.selected.delete(id);
  render();
}

async function init(): Promise<void> {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  state.currentUrl = tab?.url ? normalizeUrl(tab.url) : '';

  await refresh();
  // Bu sayfada not yoksa doğrudan tüm notları göster.
  if (!state.notes.some((n) => n.url === state.currentUrl)) setScope('all');

  searchEl.addEventListener('input', () => {
    state.query = searchEl.value;
    render();
  });
  $('scopePage').addEventListener('click', () => setScope('page'));
  $('scopeAll').addEventListener('click', () => setScope('all'));

  $('selectToggle').addEventListener('click', () => setSelectMode(!state.selectMode));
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
