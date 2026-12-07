import type { Note } from './types';
import { buildTextFragmentUrl } from './textFragment';

export function formatDate(ts: number): string {
  return new Date(ts).toLocaleString('tr-TR', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function escapeLinkText(s: string): string {
  return s.replace(/\s+/g, ' ').trim().replace(/([\[\]\\])/g, '\\$1');
}

/** Markdown link hedefinde parantez ve boşluk bırakmaz. */
function linkUrl(url: string): string {
  return url.replace(/\s/g, '%20').replace(/\(/g, '%28').replace(/\)/g, '%29');
}

function quote(text: string): string {
  return text
    .split(/\r?\n/)
    .map((line) => `> ${line}`.trimEnd())
    .join('\n');
}

/** Tek bir notu "alıntı + kaynak" Markdown'ı olarak verir (Kopyala düğmesi). Adresi/başlığı olmayan notta boş link üretmez. */
export function noteToQuote(note: Note): string {
  const text = quote(note.text);
  const label = note.title.trim() || note.url.trim();
  if (!label) return text;
  return note.url.trim() ? `${text}\n\n— [${escapeLinkText(label)}](${linkUrl(note.url)})` : `${text}\n\n— ${escapeLinkText(label)}`;
}

/** Notları kaynak sayfaya göre gruplayıp Obsidian/Notion uyumlu Markdown üretir. */
export function notesToMarkdown(notes: Note[], exportedAt: Date = new Date()): string {
  const groups = new Map<string, Note[]>();
  for (const note of [...notes].sort((a, b) => a.createdAt - b.createdAt)) {
    const list = groups.get(note.url) ?? [];
    list.push(note);
    groups.set(note.url, list);
  }

  const out: string[] = ['# Notlarım', '', `_Dışa aktarma: ${formatDate(exportedAt.getTime())} · ${notes.length} not_`, ''];

  for (const [url, list] of groups) {
    const title = list[list.length - 1]?.title || url;
    if (url) out.push(`## [${escapeLinkText(title)}](${linkUrl(url)})`, '');
    else out.push(`## ${escapeLinkText(title) || 'Kaynağı bilinmeyen notlar'}`, '');
    for (const note of list) {
      out.push(quote(note.text), '');
      if (note.comment.trim()) out.push(note.comment.trim(), '');
      const meta = [formatDate(note.createdAt)];
      if (note.url) meta.unshift(`[Kaynağa git](${linkUrl(buildTextFragmentUrl(note.url, note.text))})`);
      if (note.tags.length) meta.push(note.tags.map((t) => `#${t.replace(/\s+/g, '-')}`).join(' '));
      out.push(`<sub>${meta.join(' · ')}</sub>`, '', '---', '');
    }
  }
  return out.join('\n');
}
