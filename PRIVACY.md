# Gizlilik Politikası · Privacy Policy

**Alıntı Defteri** · Son güncelleme / Last updated: 7 Aralık 2026

## Türkçe

Alıntı Defteri, web sayfalarında seçtiğin metni kaynağıyla birlikte kaydeden bir Chrome eklentisidir. Gizliliğin bu eklentinin temel ilkesidir.

### Hangi verilere erişilir?
Eklenti yalnızca **sen kaydetme komutunu verdiğinde** (sağ tık menüsü ya da `Alt+Shift+S`) şunları okur ve kaydeder:

- Sayfada seçtiğin **metin**,
- O sayfanın **adresi (URL)** ve **başlığı**,
- Senin eklediğin **yorum** ve **etiketler**.

### Veriler nerede tutulur?
Tüm veriler yalnızca **kendi cihazında, tarayıcının yerel deposunda** (`chrome.storage.local`) tutulur. Eklenti bu verileri **hiçbir sunucuya göndermez**, üçüncü kişilerle paylaşmaz, satmaz ve reklam ya da analiz amacıyla kullanmaz. Eklentinin kodunda ağ isteği yoktur.

### Hesap, izleme ve çerezler
Hesap oluşturman gerekmez. Eklenti analitik, izleme, çerez ya da kullanıcı kimliği kullanmaz.

### İzinler
- `contextMenus`: sağ tık menüsündeki "Seçili metni not al" öğesi.
- `activeTab` ve `scripting`: yalnızca kaydetme komutunu verdiğinde, o sekmedeki seçili metni okumak ve "Not kaydedildi" bildirimini göstermek. Eklenti belirli sitelere kalıcı erişim istemez.
- `storage` ve `unlimitedStorage`: notları yerel olarak saklamak.

### Verilerini yönetme
Notlarını eklentinin içinden istediğin zaman silebilir, **JSON** ya da **Markdown** olarak dışa aktarabilirsin. Eklentiyi kaldırdığında yerel veriler de silinir.

### Değişiklikler ve iletişim
Bu politika değişirse bu sayfa güncellenir. Sorular için: <https://github.com/DorukhanBekdur/alinti-defteri/issues>

## English

Alıntı Defteri ("Quote Notebook") is a Chrome extension that saves text you select on web pages together with its source. Your privacy is a core principle of this extension.

**What it accesses.** Only when *you* trigger the save command (context menu or `Alt+Shift+S`), the extension reads and stores: the text you selected, the page's URL and title, and the comment and tags you add.

**Where data lives.** All data is stored **only on your device**, in the browser's local storage (`chrome.storage.local`). The extension **never sends data to any server**, does not share or sell it, and does not use it for advertising or analytics. The extension's code makes no network requests.

**No accounts or tracking.** No sign-up, analytics, tracking, cookies or user identifiers.

**Permissions.** `contextMenus` (the context-menu item); `activeTab` and `scripting` (read the selection and show a confirmation, only after you trigger the command; no persistent site access); `storage` and `unlimitedStorage` (keep notes locally).

**Your control.** Delete notes at any time, or export them as JSON or Markdown. Uninstalling the extension removes the local data.

**Contact.** <https://github.com/DorukhanBekdur/alinti-defteri/issues>
