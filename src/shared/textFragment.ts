/**
 * Chrome'un "Scroll to Text Fragment" özelliğini kullanarak, açıldığında
 * sayfayı alıntılanan metne kaydırıp vurgulayan bir link üretir.
 * Örn: https://site.com/yazi#:~:text=başlangıç,bitiş
 */
const MAX_EXACT_LENGTH = 120;
const EDGE_WORDS = 4;

function encodePart(s: string): string {
  // encodeURIComponent '-' karakterini kodlamaz ama text fragment sözdiziminde özeldir.
  // Parantezler Markdown linklerini, !'* ise bazı link ayrıştırıcılarını bozabildiği için onlar da kodlanır.
  return encodeURIComponent(s).replace(/[-!'()*]/g, (c) => '%' + c.charCodeAt(0).toString(16).toUpperCase().padStart(2, '0'));
}

/** Aynı bloktaki (satır/paragraf) kelimeleri boşlukla birleştirilmiş tek parça olarak döner. */
const collapse = (s: string) => s.replace(/\s+/g, ' ').trim();

export function buildTextFragmentUrl(url: string, text: string): string {
  const clean = collapse(text);
  let base: string;
  try {
    const u = new URL(url);
    u.hash = '';
    base = u.toString();
  } catch {
    return url;
  }
  if (!clean) return base;

  let directive: string;
  const words = clean.split(' ');
  // Chrome düz metin eşleşmesini blok sınırları (<p>, <br>, <li>, tablo hücresi…) boyunca yapmaz;
  // seçim birden çok bloğa yayılıyorsa ilk ve son bloğun uçlarından "başlangıç,bitiş" aralığı kurulur.
  const blocks = text.split(/[\r\n\t]+/).map(collapse).filter(Boolean);
  const first = blocks[0]?.split(' ') ?? [];
  const last = blocks[blocks.length - 1]?.split(' ') ?? [];
  if (blocks.length > 1) {
    directive = `${encodePart(first.slice(0, EDGE_WORDS).join(' '))},${encodePart(last.slice(-EDGE_WORDS).join(' '))}`;
  } else if (clean.length <= MAX_EXACT_LENGTH || words.length <= EDGE_WORDS * 2) {
    directive = encodePart(clean);
  } else {
    const start = words.slice(0, EDGE_WORDS).join(' ');
    const end = words.slice(-EDGE_WORDS).join(' ');
    directive = `${encodePart(start)},${encodePart(end)}`;
  }
  return `${base}#:~:text=${directive}`;
}
