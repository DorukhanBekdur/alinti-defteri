import { describe, expect, it } from 'vitest';
import { notesToMarkdown } from '../src/shared/markdown';
import { buildTextFragmentUrl } from '../src/shared/textFragment';
import { isNote, normalizeUrl, parseTags, type Note } from '../src/shared/types';

const note = (over: Partial<Note> = {}): Note => ({
  id: '1',
  text: 'Merhaba dünya',
  comment: '',
  url: 'https://ornek.com/yazi',
  title: 'Örnek Yazı',
  tags: [],
  createdAt: 1_700_000_000_000,
  updatedAt: 1_700_000_000_000,
  ...over,
});

describe('buildTextFragmentUrl', () => {
  it('kısa metni tam olarak kodlar', () => {
    expect(buildTextFragmentUrl('https://a.com/x#eski', 'çok-güzel bir şey')).toBe(
      'https://a.com/x#:~:text=%C3%A7ok%2Dg%C3%BCzel%20bir%20%C5%9Fey',
    );
  });

  it('uzun metinde başlangıç,bitiş biçimini kullanır', () => {
    const long = Array.from({ length: 40 }, (_, i) => `kelime${i}`).join(' ');
    const url = buildTextFragmentUrl('https://a.com/x', long);
    expect(url).toBe('https://a.com/x#:~:text=kelime0%20kelime1%20kelime2%20kelime3,kelime36%20kelime37%20kelime38%20kelime39');
  });

  it('boş metinde düz URL döner', () => {
    expect(buildTextFragmentUrl('https://a.com/x', '   ')).toBe('https://a.com/x');
  });
});

describe('parseTags', () => {
  it('kırpar, küçültür, tekrarları ve # işaretini atar', () => {
    expect(parseTags('İş, okuma , ,#okuma, Yapay Zeka')).toEqual(['iş', 'okuma', 'yapay zeka']);
  });
});

describe('normalizeUrl', () => {
  it('hash kısmını kaldırır', () => {
    expect(normalizeUrl('https://a.com/x?y=1#bolum')).toBe('https://a.com/x?y=1');
  });
});

describe('isNote', () => {
  it('geçerli notu kabul eder, bozuk veriyi reddeder', () => {
    expect(isNote(note())).toBe(true);
    expect(isNote({ ...note(), tags: [1] })).toBe(false);
    expect(isNote(null)).toBe(false);
  });
});

describe('notesToMarkdown', () => {
  it('notları sayfaya göre gruplar ve çok satırlı alıntıyı korur', () => {
    const md = notesToMarkdown(
      [
        note({ id: '1', text: 'satır 1\nsatır 2', comment: 'Önemli', tags: ['okuma listesi'] }),
        note({ id: '2', text: 'ikinci', createdAt: 1_700_000_100_000 }),
        note({ id: '3', url: 'https://baska.com', title: 'Başka [site]' }),
      ],
      new Date(1_700_000_000_000),
    );
    expect(md.match(/^## /gm)).toHaveLength(2);
    expect(md).toContain('> satır 1\n> satır 2');
    expect(md).toContain('Önemli');
    expect(md).toContain('#okuma-listesi');
    expect(md).toContain('## [Başka \\[site\\]](https://baska.com)');
    expect(md).toContain('_Dışa aktarma:');
  });
});
