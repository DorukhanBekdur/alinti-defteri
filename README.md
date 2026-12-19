<div align="center">

<img src="public/icons/icon128.png" alt="Alıntı Defteri simgesi" width="96" height="96">

# Alıntı Defteri

**Web'de okuduğun bir metni seç, tek hareketle kaynağıyla birlikte kaydet.**
Etiketle, ara, sırala ve Markdown olarak dışa aktar. Verilerin yalnızca kendi tarayıcında kalır.

Chrome eklentisi · Manifest V3 · TypeScript · Framework'süz arayüz

<br>

<img src="docs/screenshots/acik.png" alt="Açık temada not listesi" width="300">
&nbsp;&nbsp;
<img src="docs/screenshots/koyu.png" alt="Koyu temada not listesi" width="300">

</div>

---

## Neden ?

Bir yazıdan alıntı kopyaladığında genellikle yalnızca metni alırsın; nereden aldığını birkaç gün sonra bulamazsın. Alıntı Defteri metni **adresi ve başlığıyla** birlikte kaydeder. **Kaynağa git** dediğinde sayfayı açıp alıntıladığın cümleye kaydırarak vurgular.

## Özellikler

**Kaydetme**
- Üstteki **+** düğmesiyle sayfadan seçmeden, elle not ekle.
- Metni seçip **sağ tık → Seçili metni not al** ya da **`Alt+Shift+S`** ile kaydet.
- Satır sonları korunur; `iframe` içindeki seçimler de çalışır.
- Sayfada küçük bir "Not kaydedildi ✓" bildirimi görünür.

**Kaynağa dönüş**
- Not kartındaki kaynak linki, sayfayı açıp alıntıya kaydırır ve vurgular (Chrome'un *Text Fragment* özelliği).
- Alıntı birden çok paragrafa yayılsa bile çalışır.

**Düzenleme ve düzen**
- Her nota **yorum** ve **etiket** ekle (`Ctrl+Enter` kaydeder, `Esc` vazgeçer).
- **Sabitle** 📌 ile önemli notlar listenin en üstünde kalır.
- Kartın sağ üstündeki **`⋮⋮`** tutamacından **sürükleyip bırakarak** notları istediğin sıraya diz. Sabitli ve sabitsiz notlar kendi gruplarında sıralanır; yeni notlar her zaman en üstte başlar.
- **Geri dönüşüm kutusu:** silinen notlar 30 gün saklanır; geri yüklenebilir ya da kalıcı silinebilir.
- **Toplu seçim:** *Seç* ile moda gir; seçili notları toplu sabitle, Markdown olarak indir ya da sil (iki adımlı onay). İşlemler yalnızca ekranda görünen seçili notlara uygulanır.

**Bulma**
- Metin, yorum, başlık, adres ve etiketlerde arar; Türkçe büyük/küçük harf duyarsızdır (`İ/i`, `I/ı`).
- `#etiket` yazarak yalnızca etiketlerde ara; bir etikete tıklayınca o etikete göre süzülür.

**Dışa aktarma ve yedek**
- **Markdown** (Obsidian / Notion uyumlu, sayfaya göre gruplu).
- **JSON yedeği** al, istediğin zaman geri yükle.
- Kartlardaki **Kopyala** düğmesi, alıntıyı kaynak linkiyle Markdown olarak panoya koyar.

**Görünüm**
- Beş renk teması: Orman (varsayılan), Indigo, Kehribar, Okyanus, Gül. Üstteki **palet** simgesinden seçilir.
- Açık ve koyu görünüm: varsayılan olarak sistem ayarını izler, üstteki **ay / güneş** düğmesiyle değiştirilebilir.
- `Alt+Shift+N` ile popup'ı klavyeden aç.

<div align="center">
<img src="docs/screenshots/secim.png" alt="Toplu seçim modu" width="300">
<br><sub>Toplu seçim modu</sub>
<br><br>
<img src="docs/screenshots/tema.png" alt="Renk teması menüsü" width="300">
<br><sub>Renk temaları</sub>
</div>

## Kurulum

Eklenti Chrome Web Store'da yayında. Geliştirmek için kaynak koddan da kurabilirsin. **Node.js 18 veya üzeri** gerekir.

```bash
git clone https://github.com/DorukhanBekdur/alinti-defteri.git
cd alinti-defteri
npm install
npm run build        # dist/ klasörünü üretir
```

Ardından Chrome'da:

1. `chrome://extensions` adresini aç.
2. Sağ üstten **Geliştirici modu**nu etkinleştir.
3. **Paketlenmemiş öğe yükle** düğmesine bas ve projedeki **`dist/`** klasörünü seç.
4. İstersen eklenti simgesini araç çubuğuna sabitle (🧩 menüsünden).

> Kodu güncelledikten sonra `npm run build` çalıştırıp eklenti kartındaki **↻** simgesine bas.

## Kullanım

| Yapmak istediğin | Nasıl |
|---|---|
| Metni kaydetmek | Metni seç → sağ tık → **Seçili metni not al** ya da `Alt+Shift+S` |
| Notlarını görmek | Araç çubuğundaki simgeye tıkla ya da `Alt+Shift+N` |
| Kaynağa dönmek | Kartın başlığına (kaynak linkine) tıkla |
| Yorum / etiket eklemek | Kartta ✏️ düzenle simgesi → alanları doldur → `Ctrl+Enter` |
| Üste sabitlemek | Kartta 📌 simgesi |
| Sıralamak | `⋮⋮` tutamacından sürükle (arama yaparken kapalıdır) |
| Birçok notla işlem yapmak | Üstte **Seç** → notları işaretle → eylem çubuğu |
| Silmek | 🗑️ simgesi → **Emin misin?** yazısı çıkınca tekrar tıkla |
| Silineni geri almak | Üstteki çöp kutusu simgesi → **Geri yükle** (notlar 30 gün saklanır) |
| Yedek almak / yüklemek | **⚙ Ayarlar** menüsü → **Yedekle** / **Yükle** |
| Markdown indirmek | **⚙ Ayarlar** menüsü → **Markdown olarak indir** |
| Renk temasını değiştirmek | **Palet** simgesi → temayı seç |

Kısayolları `chrome://extensions/shortcuts` adresinden değiştirebilirsin.

### Dışa aktarma çıktısı

```markdown
# Notlarım

_Dışa aktarma: 07.12.2026 17:52 · 1 not_

## [Yazılım Mühendisliği](https://ornek.com/yazilim)

> Yazılım bitmez; yalnızca bırakılır.

Toplantıda anlat

<sub>[Kaynağa git](https://ornek.com/yazilim#:~:text=Yaz%C4%B1l%C4%B1m%20bitmez%3B%20yaln%C4%B1zca%20b%C4%B1rak%C4%B1l%C4%B1r.) · 07.12.2026 17:52 · #mühendislik #okuma</sub>

---
```

## Gizlilik

- Notlar yalnızca **tarayıcının yerel deposunda** (`chrome.storage.local`) tutulur.
- Eklenti **hiçbir sunucuya veri göndermez**; kodda ağ isteği yoktur.
- Hesap, analitik ya da izleme yoktur.

### İstenen izinler

| İzin | Neden gerekli |
|---|---|
| `contextMenus` | Sağ tık menüsündeki **Seçili metni not al** öğesi |
| `activeTab` | Yalnızca sen kaydetme komutunu verdiğinde, o sekmedeki seçimi okumak |
| `scripting` | Seçili metni sayfadan okumak ve kaydedildi bildirimini göstermek |
| `storage`, `unlimitedStorage` | Notları yerel olarak saklamak (çok sayıda not için kota sınırı olmasın diye) |

Eklenti belirli sitelere kalıcı erişim (`host_permissions`) **istemez**; sayfaya yalnızca sen kaydetme komutunu verdiğinde erişir.

## Bilinen sınırlamalar

- **`chrome://` gibi iç sayfalarda** Chrome, eklentiye sayfanın adresini ve başlığını vermez. Bu sayfalardan alınan notlar kaydedilir ancak kaynaksız olur ("Kaynak bilinmiyor" görünür) ve **Kaynağa git** linki çalışmaz.
- **Kaynağa kaydırma** Chrome'un *Text Fragment* özelliğine dayanır. Sayfa içeriği sonradan değiştiyse (dinamik sayfalar) ya da metin bulunamazsa sayfa yine açılır, ama vurgu yapılmaz.
- Senkronizasyon yoktur; notlar cihaza özeldir. Cihazlar arası taşımak için JSON yedeğini kullan.

## Geliştirme

```bash
npm run dev          # izleme modu (değişiklikte yeniden derler)
npm run typecheck    # TypeScript tip kontrolü
npm test             # birim testleri (Vitest)
npm run e2e          # eklentiyi gerçek bir Chromium'a yükleyip uçtan uca dener
npm run check        # tip kontrolü + testler + build
```

### Mimari

```
src/
  background/index.ts   Service worker: sağ tık menüsü, kısayol, seçimi okuma, bildirim
  popup/                Arayüz (vanilla TS, framework yok): popup.ts, theme.ts, popup.html, popup.css
  shared/
    types.ts            Note modeli, doğrulama, sıralama, etiket/URL yardımcıları
    storage.ts          chrome.storage.local erişim katmanı (notlar ve geri dönüşüm kutusu)
    markdown.ts         Markdown dışa aktarma ve kopyalama
    textFragment.ts     #:~:text= linkleri
public/                 manifest.json ve simgeler
scripts/                Simge ve ekran görüntüsü üreten yardımcı betikler
tests/                  Birim testleri (Vitest) ve e2e/ (Playwright)
docs/screenshots/       README görselleri
build.mjs               esbuild derleme betiği
```

**Tasarım kararları**

- **Her not ayrı bir anahtarda tutulur** (`note:<id>`). Tüm notlar tek bir dizide olsaydı, popup ile service worker aynı anda yazdığında biri diğerinin değişikliğini ezebilirdi.
- **Minimum izin:** `host_permissions` istenmiyor. Sayfaya sadece kullanıcı eyleminden sonra, `activeTab` + `scripting` ile erişiliyor. Bu sayede Web Store incelemesi kolaylaşıyor ve kullanıcıya "tüm sitelerdeki verilerinizi okuyabilir" uyarısı gösterilmiyor.
- **XSS güvenliği:** Kullanıcı içeriği DOM'a yalnızca `textContent` ile yazılıyor, `innerHTML` hiç kullanılmıyor.
- **Sıralama:** Elle sıralama `order` alanıyla tutulur; her taşımada liste baştan numaralandırılır, böylece kayan nokta hassasiyeti sorunu çıkmaz. Yeni notlarda `order` olmadığı için `createdAt` esas alınır ve hepsinin üstünde çıkar.
- Depolama katmanı tek bir modülde toplandı. İleride senkronizasyon ya da bir backend eklemek için yalnızca `storage.ts` dosyasının değişmesi yeterli olacak.

### Veri modeli

| Alan | Tür | Açıklama |
|---|---|---|
| `id` | `string` | Benzersiz kimlik (UUID) |
| `text` | `string` | Sayfadan seçilen metin |
| `comment` | `string` | Senin yorumun |
| `url` | `string` | Kaynak sayfa (`#hash` olmadan) |
| `title` | `string` | Kaynak sayfa başlığı |
| `tags` | `string[]` | Etiketler (küçük harf, tekrarsız) |
| `createdAt`, `updatedAt` | `number` | Zaman damgaları (ms) |
| `pinned` | `boolean?` | Üstte sabit mi |
| `order` | `number?` | Elle sıralama değeri (büyük olan üstte) |

### Testler

- **Birim testleri** (`tests/*.test.ts`): depolama, arka plan betiği, popup arayüzü (jsdom) ve uç durumlar; `chrome` API'si bellekte taklit edilir.
- **Uçtan uca testler** (`tests/e2e/run.mjs`): eklenti gerçek bir Chromium'a yüklenir; kaydetme, kaynağa kaydırma, düzenleme, sürükle-bırak, toplu seçim, yedekleme ve indirme akışları çalıştırılır. Bir Chromium gerekir (Playwright önbelleğinden bulunur; yoksa `CHROMIUM_PATH` ver).
  Tarayıcının yerel sağ tık menüsü ve klavye kısayolu dışarıdan tetiklenemediği için test, `dist/` kopyasına dinleyicileri dışarı açan bir kanca ekler; `dist/` klasörünün kendisi değişmez.

### Görselleri yenileme

```bash
npm run build
node scripts/make-icons.mjs        # scripts/icon.svg → public/icons/*.png
node scripts/make-screenshots.mjs  # docs/screenshots/*.png
```

## Yol haritası

- [ ] **Side Panel:** Notları sayfanın yanında açık tutma (`chrome.sidePanel`)
- [ ] **Sayfada vurgulama:** Sayfaya geri dönüldüğünde daha önce alınan notların sayfada işaretli görünmesi
- [ ] **Hızlı not penceresi:** Kaydetme anında yorum ve etiket ekleme
- [ ] **Cihazlar arası senkronizasyon:** Kendi backend'in ya da Google Drive
- [ ] **Yapay zekâ özelliği:** Seçilen metnin özetini çıkarma ve otomatik etiket önerme
- [ ] **i18n:** `_locales/tr`, `_locales/en`
- [ ] **CI ve yayın:** GitHub Actions + Chrome Web Store

## Katkı

Hata bildirimi ve öneriler için bir issue açabilirsin. Değişiklik göndermeden önce `npm run check` ile `npm run e2e` komutlarının geçtiğinden emin ol.

## Lisans

[MIT](LICENSE) © 2026 Dorukhan Bekdur. Kodu özgürce kullanabilir, değiştirebilir ve dağıtabilirsin.
