import { describe, expect, it } from 'vitest';
import { notesToMarkdown } from '../src/shared/markdown';
import { buildTextFragmentUrl } from '../src/shared/textFragment';
import { isNote, normalizeUrl, parseTags, type Note } from '../src/shared/types';

const note = (over: Partial<Note> = {}): Note => ({
  id: '1',
  text: 'metin',
  comment: '',
  url: 'https://ornek.com/yazi',
  title: 'Başlık',
  tags: [],
  createdAt: 1_700_000_000_000,
  updatedAt: 1_700_000_000_000,
  ...over,
});

/** Markdown linkinin hedefini ( ... ) çıkarır: ilk "](" den, dengeli parantezle. */
function linkTargets(md: string): string[] {
  const out: string[] = [];
  for (let i = md.indexOf(']('); i !== -1; i = md.indexOf('](', i + 2)) {
    let depth = 1;
    let j = i + 2;
    for (; j < md.length && depth > 0; j++) {
      if (md[j] === '(') depth++;
      else if (md[j] === ')') depth--;
      else if (md[j] === '\n') break;
    }
    out.push(md.slice(i + 2, j - 1));
  }
  return out;
}

describe('buildTextFragmentUrl — özel karakterler', () => {
  it.each([
    ['f(x) = y)', 'dengesiz parantez'],
    ["it's *önemli*!", 'tırnak, yıldız, ünlem'],
    ['a&b=c, d', '& , ='],
    ['100% güvenli #1', '% ve #'],
    ['a   b  c d', 'çoklu boşluk'],
  ])('"%s" (%s) linkte ham halde kalmaz', (text) => {
    const url = buildTextFragmentUrl('https://a.com/x', text);
    const directive = url.split('#:~:text=')[1]!;
    expect(directive).not.toMatch(/[\s()&=#!'*]/);
    // Geri çözüldüğünde (boşluklar tekilleştirilmiş) özgün metin elde edilir.
    expect(decodeURIComponent(directive)).toBe(text.replace(/\s+/g, ' ').trim());
  });

  it('uzun metnin başlangıç/bitiş parçaları virgülle ayrılır, parçaların içinde ham virgül olmaz', () => {
    const long = Array.from({ length: 40 }, (_, i) => `a,b${i}`).join(' ');
    const directive = buildTextFragmentUrl('https://a.com/', long).split('#:~:text=')[1]!;
    expect(directive.split(',')).toHaveLength(2);
  });

  it('geçersiz URL’yi olduğu gibi döner', () => {
    expect(buildTextFragmentUrl('not a url', 'x')).toBe('not a url');
  });

  it('sorgu parametreli URL’de hash’i doğru ekler', () => {
    expect(buildTextFragmentUrl('https://a.com/x?q=1&r=2#eski', 'merhaba')).toBe('https://a.com/x?q=1&r=2#:~:text=merhaba');
  });

  it('tam 120 karakterlik ve 121 karakterlik metin sınırını doğru ele alır', () => {
    const words = (n: number) => Array.from({ length: n }, () => 'abcdefghi').join(' ');
    const exact = words(12).slice(0, 120);
    expect(buildTextFragmentUrl('https://a.com/', exact)).not.toContain(',');
    expect(buildTextFragmentUrl('https://a.com/', words(13))).toContain(',');
  });
});

describe('notesToMarkdown — bozulmaması gerekenler', () => {
  it('boş listede yalnızca başlık üretir', () => {
    const md = notesToMarkdown([], new Date(0));
    expect(md).toContain('# Notlarım');
    expect(md).toContain('0 not');
    expect(md).not.toContain('##');
  });

  it('girdi dizisini değiştirmez', () => {
    const list = [note({ id: 'b', createdAt: 2 }), note({ id: 'a', createdAt: 1 })];
    notesToMarkdown(list);
    expect(list.map((n) => n.id)).toEqual(['b', 'a']);
  });

  it('başlıktaki satır sonları başlığı bölmez', () => {
    const md = notesToMarkdown([note({ title: 'Satır 1\nSatır 2' })]);
    const heading = md.split('\n').find((l) => l.startsWith('## '))!;
    expect(heading).toContain('Satır 1');
    expect(heading).toContain('Satır 2');
  });

  it('URL’de parantez olsa da link hedefi bozulmaz', () => {
    const md = notesToMarkdown([note({ url: 'https://tr.wikipedia.org/wiki/Foo_(bar)', text: 'a (b' })]);
    const targets = linkTargets(md);
    expect(targets).toHaveLength(2);
    for (const target of targets) expect(target).toMatch(/^https:\/\/tr\.wikipedia\.org\/wiki\/Foo_%28bar%29/);
  });

  it('metindeki parantez "Kaynağa git" linkini kırmaz', () => {
    const md = notesToMarkdown([note({ text: 'f(x) = y)' })]);
    const line = md.split('\n').find((l) => l.includes('Kaynağa git'))!;
    const target = linkTargets(line)[0]!;
    expect(target.startsWith('https://ornek.com/yazi#:~:text=')).toBe(true);
    expect(target).not.toContain(' ');
    expect(target).not.toMatch(/[()]/);
  });

  it('boş satırlı alıntıda her satır ">" ile başlar', () => {
    const md = notesToMarkdown([note({ text: 'bir\n\niki\r\nüç' })]);
    expect(md).toContain('> bir\n>\n> iki\n> üç');
  });

  it('yorumu kırpar, boş yorumu yazmaz', () => {
    expect(notesToMarkdown([note({ comment: '  yorum  ' })])).toContain('\n\nyorum\n\n');
    expect(notesToMarkdown([note({ comment: '   ' })])).not.toMatch(/\n\n\s+\n/);
  });

  it('başlığı olmayan not için URL’yi başlık yapar', () => {
    expect(notesToMarkdown([note({ title: '' })])).toContain('## [https://ornek.com/yazi](https://ornek.com/yazi)');
  });

  it('aynı sayfanın notları kronolojik sırayla, farklı sayfalar ilk nottan itibaren gruplanır', () => {
    const md = notesToMarkdown([
      note({ id: '3', text: 'C', url: 'https://x.com', createdAt: 3 }),
      note({ id: '1', text: 'A', createdAt: 1 }),
      note({ id: '2', text: 'B', createdAt: 2 }),
    ]);
    expect(md.indexOf('> A')).toBeLessThan(md.indexOf('> B'));
    expect(md.indexOf('> B')).toBeLessThan(md.indexOf('> C'));
  });

  it('etiketlerdeki boşluğu tireye çevirir', () => {
    expect(notesToMarkdown([note({ tags: ['yapay   zeka', 'iş'] })])).toContain('#yapay-zeka #iş');
  });
});

describe('parseTags / normalizeUrl / isNote — sınırlar', () => {
  it('Türkçe büyük harfleri doğru küçültür (I→ı, İ→i)', () => {
    expect(parseTags('IŞIK, İSTANBUL')).toEqual(['ışık', 'istanbul']);
  });
  it('boş ve yalnızca ayraçlı girdide boş liste döner', () => {
    expect(parseTags('')).toEqual([]);
    expect(parseTags(' , ,, # ')).toEqual([]);
  });
  it('ilk # dışındakileri korur', () => {
    expect(parseTags('c#, ##x')).toEqual(['c#', '#x']);
  });
  it('geçersiz URL’yi olduğu gibi döner; boş hash’i de temizler', () => {
    expect(normalizeUrl('bozuk')).toBe('bozuk');
    expect(normalizeUrl('https://a.com/x#')).toBe('https://a.com/x');
  });
  it('isNote eksik/yanlış tipli her alanı reddeder', () => {
    const good = note();
    for (const key of Object.keys(good) as (keyof Note)[]) {
      const copy: Record<string, unknown> = { ...good };
      delete copy[key];
      expect(isNote(copy), `${key} eksik`).toBe(false);
      copy[key] = key === 'tags' ? 'x' : typeof good[key] === 'string' ? 1 : 'x';
      expect(isNote(copy), `${key} yanlış tip`).toBe(false);
    }
    expect(isNote([])).toBe(false);
    expect(isNote('x')).toBe(false);
  });
});

describe('buildTextFragmentUrl — birden çok bloğa yayılan seçim', () => {
  const frag = (text: string) => buildTextFragmentUrl('https://a.com/', text).split('#:~:text=')[1]!;

  it('paragraflar arası seçimde ilk bloğun başı ile son bloğun sonunu kullanır', () => {
    expect(frag('Birinci paragraf satırı.\n\nİkinci paragraf satırı.')).toBe(
      `${encodeURIComponent('Birinci paragraf satırı.')},${encodeURIComponent('İkinci paragraf satırı.')}`,
    );
  });

  it('<br> ile ayrılmış satırlarda ilk ve son satırı kullanır', () => {
    expect(frag('İlk satır\nİkinci satır\nÜçüncü satır')).toBe(`${encodeURIComponent('İlk satır')},${encodeURIComponent('Üçüncü satır')}`);
  });

  it('uzun ilk/son blokta yalnızca uçlardaki 4 kelimeyi alır', () => {
    const a = Array.from({ length: 20 }, (_, i) => `a${i}`).join(' ');
    const b = Array.from({ length: 20 }, (_, i) => `b${i}`).join(' ');
    expect(decodeURIComponent(frag(`${a}\n${b}`))).toBe('a0 a1 a2 a3,b16 b17 b18 b19');
  });

  it('tablo hücresi (sekme) ve CRLF de blok sınırı sayılır', () => {
    expect(frag('hücre bir\tcell iki\r\nson')).toBe(`${encodeURIComponent('hücre bir')},${encodeURIComponent('son')}`);
  });

  it('metnin başındaki/sonundaki satır sonları tek bloklu seçimi çok bloklu yapmaz', () => {
    expect(frag('\n  tek satır metin \n')).toBe(encodeURIComponent('tek satır metin'));
  });
});
