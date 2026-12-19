# Chrome Web Store mağaza bilgileri

Bu dosya, Developer Dashboard'daki formu doldururken kopyalanacak metinleri içerir.

## Temel bilgiler

| Alan | Değer |
|---|---|
| Öğe adı | Alıntı Defteri |
| Kategori | Üretkenlik (Productivity) |
| Dil | Türkçe |
| Gizlilik politikası URL'si | https://github.com/DorukhanBekdur/alinti-defteri/blob/main/PRIVACY.md |
| Web sitesi / destek URL'si | https://github.com/DorukhanBekdur/alinti-defteri |

## Kısa açıklama (en fazla 132 karakter; manifest'ten gelir)

Web'de seçtiğin metni kaynağıyla birlikte kaydet, etiketle, ara ve Markdown olarak dışa aktar.

## Ayrıntılı açıklama

Web'de okuduğun bir metni seç, tek hareketle kaynağıyla birlikte kaydet. Alıntı Defteri, kopyaladığın cümlenin nereden geldiğini bir daha kaybetmemeni sağlar.

NASIL ÇALIŞIR
• Metni seç, sağ tıkla ve "Seçili metni not al" de. Ya da Alt+Shift+S kısayolunu kullan.
• Not, sayfanın adresi ve başlığıyla birlikte kaydedilir. Satır sonları korunur, iframe içindeki seçimler de çalışır.
• Kartın başlığına tıkladığında sayfa açılır, alıntıladığın cümleye kaydırılır ve vurgulanır.

ÖZELLİKLER
• Yorum ve etiket ekle; #etiket yazarak yalnızca etiketlerde ara.
• Önemli notları sabitle, tutamaçtan sürükleyip bırakarak istediğin sıraya diz.
• Toplu seçimle birçok notu aynı anda sabitle, dışa aktar veya sil.
• + düğmesiyle sayfadan seçmeden elle not ekle.
• Silinen notları geri dönüşüm kutusundan 30 gün içinde geri al.
• Notları Obsidian ve Notion uyumlu Markdown olarak dışa aktar; JSON yedeği al ve geri yükle.
• Beş renk teması, açık ve koyu görünüm; Alt+Shift+N ile popup'ı klavyeden aç.

GİZLİLİK
• Notların yalnızca kendi tarayıcında, yerel olarak saklanır.
• Hesap, izleme ya da analiz yoktur; hiçbir veri sunucuya gönderilmez.
• Siteler üzerinde kalıcı erişim istemez; sayfaya yalnızca sen kaydetme komutunu verdiğinde erişir.

Açık kaynaktır (MIT): https://github.com/DorukhanBekdur/alinti-defteri

## Yenilikler (0.3.0)

• Elle not ekleme (+)
• Geri dönüşüm kutusu: silinen notlar 30 gün saklanır
• Beş renk teması ve açık/koyu düğmesi
• Sadeleşen üst çubuk: dışa aktarma ve yedek çark menüsünde
• "Bu sayfa / Tümü" geçişi kaldırıldı; tüm notlar tek listede

## Gizlilik sekmesi

**Tek amaç (single purpose):**
Kullanıcının web sayfalarında seçtiği metni, kaynak sayfa bilgisiyle birlikte not olarak kaydetmek, düzenlemek, aramak ve dışa aktarmak.

**İzin gerekçeleri:**

| İzin | Gerekçe |
|---|---|
| `contextMenus` | Seçili metin üzerinde sağ tık menüsüne "Seçili metni not al" öğesini eklemek için. |
| `activeTab` | Kullanıcı kaydetme komutunu verdiğinde (sağ tık menüsü ya da kısayol), yalnızca o anki sekmede seçili metni okuyabilmek için. Siteler üzerinde kalıcı erişim gerekmez. |
| `scripting` | Seçili metni sayfadan okumak (satır sonlarını korumak için) ve sayfada kısa bir "Not kaydedildi" bildirimi göstermek için. |
| `storage` | Notları kullanıcının cihazında yerel olarak saklamak için. |
| `unlimitedStorage` | Kullanıcı çok sayıda not biriktirdiğinde varsayılan depolama kotasına takılmamak için. Veri yalnızca yerelde tutulur. |

**Uzak kod:** Kullanmıyor. Tüm kod pakete dahildir; `eval` ve harici betik yoktur.

**Veri kullanımı beyanı:** Eklenti, kullanıcının seçtiği metni ve o sayfanın adresini/başlığını yalnızca **cihazda yerel olarak** saklar; hiçbir yere iletmez. Formdaki veri türü sorularını (ör. *Web sitesi içeriği*, *Web geçmişi*) yanıtlarken şunu esas al: veri satılmıyor, ana işlev dışında kullanılmıyor, kredi değerliliği/borç verme amacıyla kullanılmıyor ve sunucuya aktarılmıyor. Formdaki ipuçlarını okuyup, yerel saklamanın "toplama" sayılıp sayılmadığını orada kontrol et.

## Görseller (docs/store/)

| Dosya | Kullanım |
|---|---|
| `screenshot-1.png` … `screenshot-4.png` | Ekran görüntüleri (1280×800) |
| `promo-small.png` | Küçük tanıtım kutusu (440×280) |
| `../../public/icons/icon128.png` | Mağaza simgesi (128×128) |
