# Alıntı Defteri

Web'de okuduğun bir metni seçip tek hareketle **kaynağıyla birlikte** kaydeden Chrome eklentisi (Manifest V3).

## Özellikler (v0.2)

- **Hızlı kaydetme:** Metni seçtikten sonra sağ tıklayıp *Seçili metni not al* diyebilir ya da `Alt+Shift+S` kısayolunu kullanabilirsin. Satır sonları korunur ve iframe içindeki seçimler de çalışır.
- **Kaynağa geri dönüş:** Not kartındaki link sayfayı açar, alıntıladığın metne kaydırır ve vurgular. Bunun için Chrome'un *Text Fragment* özelliği kullanılıyor.
- **Yorum ve etiketler:** Notları düzenleyebilirsin; `Ctrl+Enter` kaydeder, `Esc` vazgeçer. Bir etikete tıklayınca o etikete göre filtreleme yapılır.
- **Arama:** Metin, yorum, başlık ve URL içinde arar. `#etiket` yazarak sadece etiketlerde arama yapabilirsin. *Bu sayfa / Tümü* geçişi de var.
- **Dışa aktarma:** Notlar Markdown olarak dışa aktarılır (Obsidian/Notion uyumlu, sayfaya göre gruplu). JSON yedek alıp geri yükleme de destekleniyor.
- **Sabitleme:** *Sabitle* ile bir not listenin en üstünde kalır (📌).
- **Elle sıralama:** Kartın sağ üstündeki `⋮⋮` tutamacından sürükleyip bırakarak notları istediğin sıraya diz. Sabitli ve sabitsiz notlar kendi gruplarında sıralanır; arama yaparken sürükleme kapalıdır. Yeni notlar her zaman en üstte başlar.
- **Toplu seçim:** *Seç* ile moda gir; notları işaretleyip (ya da *Tümünü seç*) toplu sabitle, sabitlemesini kaldır, Markdown olarak indir veya sil (iki adımlı onay). İşlemler yalnızca ekranda görünen seçili notlara uygulanır.
- Açık/koyu tema ve `Alt+Shift+N` ile popup'ı açma.

## Kurulum (geliştirici)

```bash
npm install
npm run build      # dist/ klasörünü üretir
npm run dev        # izleme modu
npm run check      # tip kontrolü + testler + build
npm run e2e        # eklentiyi gerçek Chromium'a yükleyip uçtan uca dener
```

`npm run e2e` için bir Chromium gerekir (Playwright önbelleğinden otomatik bulunur; yoksa `CHROMIUM_PATH` ver).
Native sağ tık menüsü ve kısayol dışarıdan tetiklenemediği için test, `dist/` kopyasına dinleyicileri dışarı açan bir kanca ekler; `dist/` değişmez.

Ardından Chrome'da şu adımları izle:
1. `chrome://extensions` adresini aç ve **Geliştirici modu**nu etkinleştir.
2. **Paketlenmemiş öğe yükle** butonuna tıklayıp `dist/` klasörünü seç.
3. Kod değiştirdikten sonra eklenti kartındaki ↻ simgesine bas.

## Mimari

```
src/
  background/index.ts   Service worker: sağ tık menüsü, kısayol, seçimi okuma, bildirim
  popup/                Arayüz (vanilla TS, framework yok)
  shared/
    types.ts            Note modeli, doğrulama, etiket/URL yardımcıları
    storage.ts          chrome.storage.local erişim katmanı
    markdown.ts         Markdown dışa aktarma
    textFragment.ts     #:~:text= linkleri
tests/                  Vitest birim testleri
public/                 manifest.json ve ikonlar
build.mjs               esbuild derleme betiği
```

**Tasarım kararları**

- **Her not ayrı bir anahtarda tutulur** (`note:<id>`). Tüm notlar tek bir dizide olsaydı, popup ile service worker aynı anda yazdığında biri diğerinin değişikliğini ezebilirdi.
- **Minimum izin:** `host_permissions` istenmiyor. Sayfaya sadece kullanıcı eyleminden sonra, `activeTab` + `scripting` ile erişiliyor. Bu sayede Web Store incelemesi kolaylaşıyor ve kullanıcıya "tüm sitelerdeki verilerinizi okuyabilir" uyarısı gösterilmiyor.
- **XSS güvenliği:** Kullanıcı içeriği DOM'a yalnızca `textContent` ile yazılıyor, `innerHTML` hiç kullanılmıyor.
- Depolama katmanı tek bir modülde toplandı. İleride senkronizasyon ya da bir backend eklemek için yalnızca `storage.ts` dosyasının değişmesi yeterli olacak.

## Yol haritası

- [ ] **Side Panel:** Notları sayfanın yanında açık tutma (`chrome.sidePanel`)
- [ ] **Sayfada vurgulama:** Sayfaya geri dönüldüğünde daha önce alınan notların sayfada işaretli görünmesi
- [ ] **Hızlı not penceresi:** Kaydetme anında yorum ve etiket ekleme
- [ ] **Cihazlar arası senkronizasyon:** Kendi backend'in ya da Google Drive
- [ ] **Yapay zekâ özelliği:** Seçilen metnin özetini çıkarma ve otomatik etiket önerme
- [ ] **i18n:** `_locales/tr`, `_locales/en`
- [ ] **CI ve yayın:** GitHub Actions + Chrome Web Store
