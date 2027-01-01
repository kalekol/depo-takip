# Excel Sadeleştirme, Minimal Özet Şeridi ve Yatay/Dikey PDF Düzeni

Uygulamanın tüm Excel/CSV dışa aktarma çıktılarından **Kategori** sütununu kaldırıyor, büyük/yüksek özet kutucuklarını uygulama genelinde ince tek satırlık duyarlı bir özet şeridine dönüştürüyor ve PDF indirme/yazdırma işlemlerine **Yatay / Dikey (A4)** yön seçimi ekleyerek mobil, tablet ve masaüstü ekranlarla tam uyum sağlıyoruz.

---

## Kullanıcı Kararları ve Önemli Tercihler

> [!IMPORTANT]
> İlk aşamada onayladığınız üç temel karar planın tamamına uygulanacaktır.

- **Onaylanan Karar 1 (Excel/CSV Sadeleştirme):** Kategori sütunu yalnızca sevkiyat/sayım raporlarından değil, genel envanter dışa aktarma dahil **tüm rapor ve stok Excel (.xlsx) ve CSV çıktılarından** kaldırılacaktır. Ekran içi kategori filtreleme ve yeni ürün içeri aktarma şablonu (ürünlerin kategori bilgisiyle eklenebilmesi için) korunacaktır.
- **Onaylanan Karar 2 (Özet Şeridi Tasarımı):** Uygulama genelindeki tüm özet kartları (ana ekran, stok durum raporu, sevkiyat/sayım inceleme ekranı, PDF önizleme ekranları ve indirilen PDF belgeleri) **ince, tek satırlık özet şeridi** düzenine geçirilecektir; her kalemde etiket ve sayısal değer yan yana, yüksekliği düşük ve kırılmadan sarılan yapıda olacaktır.
- **Onaylanan Karar 3 (PDF ve Yazdırma Yönü):** PDF indirme ve yazdırma araç çubuklarına **Yatay / Dikey** seçici eklenecektir. Hem indirilen PDF dosyası hem de önizleme kağıdı ve tarayıcı yazdırma çıktısı seçilen A4 yönüne göre sütun genişliklerini, yazı boyutlarını ve satır başına sayfa kapasitesini otomatik yeniden hesaplayacaktır.

---

## 1. Genel Bakış ve Temel Konsept

- **Ne Yapar:** Raporların Excel/CSV tarafında PDF ile birebir tutarlı sade tablolar üretmesini sağlar; tüm ekranlarda gereksiz dikey yer kaplayan büyük istatistik kutularını kompakt, hızlı okunabilir bir şeride indirgeyerek ürün/koli tablolarına daha fazla alan açar; mobil, tablet ve masaüstünde hem canlı önizleme hem de PDF/yazdırma çıktısını seçilen sayfa yönüne göre otomatik ölçekler.
- **Hedef Kullanıcı:** Depo ve sevkiyat görevlileri (telefonla barkod okutan saha personeli ve tablet/bilgisayardan rapor alıp yazdıran yöneticiler).
- **Sağladığı Değer:** Daha fazla ürün satırının ilk bakışta görünmesi, daha temiz ve okunaklı çıktılar, tek tıkla yazıcıya uygun Yatay veya Dikey A4 raporu.

---

## 2. Kullanıcı Deneyimi ve Görsel Tasarım

### Temel Kullanıcı Akışları
1. **Excel / CSV Dışa Aktarma:** Kullanıcı *Dışa Aktar* penceresinden veya sevkiyat/sayım rapor ekranından dosya indirdiğinde tabloda **Kategori** sütunu olmadan doğrudan Ürün Adı, Koli/Adet, Barkod ve Durum bilgileriyle karşılaşır; barkod sütunu metin formatını korur.
2. **Kompakt Özet Şeridi (Mobil · Tablet · Masaüstü):**
   - **Masaüstünde:** Tüm özet metrikleri tek yatay şeritte, ince dikey ayırıcılarla yan yana dizilir (~40–44px yükseklik).
   - **Tablette:** Gerektiğinde iki dengeli satıra veya esnek kaydırmaya düzgünce oturur, etiketler kesilmeden yan yana durur.
   - **Mobilde:** Yatay boşlukları verimli kullanan 2 sütunlu kompakt satırlar veya esnek sarmalı şerit olarak gösterilir; ekran dışına taşma yaşanmaz.
   - Ana ekrandaki etkileşimli özet kalemleri (*Sevk Edilebilir Tam Set* ve *Eksik Kolili Takım*) tıklanabilirliğini ve aktif vurgu stilini korur.
3. **PDF / Yazdırma Yön Seçimi (Yatay / Dikey):**
   - *Stok Durum Raporu* ve *Rapor Önizleme* üst çubuğunda kompakt bir **Yatay | Dikey** anahtarı yer alır.
   - Seçim değiştiğinde canlı önizleme sayfasının genişlik/oran çerçevesi anında güncellenir (*Yatay*: geniş A4 görünümü, *Dikey*: daraltılmış dikey A4 görünümü).
   - **PDF İndir** tıklandığında ilgili A4 yönüyle sütun oranları, başlık boşlukları, ince tek satırlık özet şeridi ve sayfa başına satır sayısı otomatik ayarlanır.
   - **Yazdır** tıklandığında dinamik `@page` yön kuralı uygulanarak tarayıcı yazdırma önizlemesi seçilen Yatay veya Dikey A4 ölçüsüyle açılır.

### Görsel Kimlik ve Tema
- **Estetik Yön:** Sade, yüksek yoğunluklu endüstriyel depo paneli; kutu içinde kutu kalabalığından arındırılmış tek katmanlı yüzeyler.
- **Renk Kullanımı:** Nötr beyaz/açık gri zemin ve ince sınır çizgileri (`slate-200`, `slate-900` koyu başlıklar); durum renkleri yalnızca anlamsal veri değerlerinde kullanılır (tamam/ekleme için zümrüt yeşili, çıkış/eksik uyarısı için gül kırmızısı, eksik koli uyarısı için kehribar/turuncu, sayım için mavi). Renk tek başına anlam taşımaz, daima metin etiketi veya işaret (`+`, `−`) eşlik eder.
- **Tipografi ve Sayısal Hiza:** Tüm rakamlar, barkodlar ve sayaçlar eşit genişlikli (`tabular-nums` / monospace) dizilir; etiketler okunaklı küçük puntoda, sayılar belirgin kalınlıkta tek satırda yan yana yerleşir.
- **Duyarlılık ve Dokunma Hedefleri:** Mobil ve tablette üst araç çubuğu kontrolleri en az 40px dokunma yüksekliğini korur ve taşmadan yeni satıra sığar; tablolar dar ekranlarda yatay kaydırmalıdır.

---

## 3. Önemli Ürün Kararları ve Gerekçeler

- **Tek Tip İnce Özet Şeridi Bileşeni**
  - *Seçilen Yaklaşım:* Büyük ikon kutulu/üç satırlı istatistik kartları yerine etiket + sayı yan yana duran ince, esnek bir şerit düzeni hem web arayüzünde hem de PDF belgelerinde kullanılacaktır.
  - *Neden:* Kullanıcı özellikle kutucukların büyük ve uzun olmasından yakındı; dikey alanı yaklaşık %55–65 oranında geri kazandırıp ürün listelerini ve PDF tablolarını öne çıkarır.
- **Dışa Aktarmada Barkod Güvenliği**
  - *Seçilen Yaklaşım:* Kategori sütunu çıkarıldığında sola kayan barkod sütunu dizini yeniden hedeflenerek tüm Excel dosyalarında metin (`@`) biçimi korunacaktır.
  - *Neden:* Uzun sayısal barkodların Excel tarafından bilimsel gösterime (`8.69E+12`) çevrilmesini önlemek.
- **PDF'de Dinamik Yön ve Sayfa Matematiği**
  - *Seçilen Yaklaşım:* Dikey modda sayfa genişliği daraldığı için yazı boyutları, hücre iç boşlukları, özet şeridi yerleşimi (tek satırda sığmazsa 2 satırlı ince şerit) ve sütun genişlikleri oransal olarak dikey A4'e uyarlanacak; yatay modda geniş tablo düzeni kullanılacaktır.
  - *Alternatif:* Sadece yatay görüntüyü küçültüp dikey sayfaya basmak düşünüldü ancak yazılar gereksiz küçüleceğinden doğrudan yön bazlı yerleşim tercih edildi.
- **İçeri Aktarma Şablonunun Korunması**
  - *Seçilen Yaklaşım:* Örnek içeri aktarma şablonunda kategori sütunu bırakılırken, tüm dışa aktarma (rapor + genel stok Excel/CSV) çıktılarından kaldırılır.
  - *Neden:* Yeni ürün ekleme akışı kategori eşleştirmesiyle çalışmaya devam ederken kullanıcının dışarı aldığı hiçbir raporda kategori yer almaz.

---

## 4. Teknik Mimari ve Veri Stratejisi

### Bileşen ve Veri Akışı Diyagramı
```text
┌──────────────────────────────────────────────────────────────────────┐
│                         VERİ VE HESAPLAMA                            │
│  Ürün & Koli Stoku  ──►  Rapor Oluşturucular (Sevkiyat/Sayım/Durum)  │
│                              │                                       │
│            ┌─────────────────┼─────────────────┐                     │
│            ▼                 ▼                 ▼                     │
│   Excel / CSV Çıktısı    PDF Motoru       Canlı Önizleme / Yazdır    │
│   (Kategori YOK,         (Yatay/Dikey     (A4 oranlı önizleme +      │
│    barkod metin @)        A4 + ince        dinamik @page yönü)       │
│                           özet şeridi)                               │
└──────────────────────────────────────────────────────────────────────┘
                               │
                               ▼
┌──────────────────────────────────────────────────────────────────────┐
│                      DUYARLI ARAYÜZ KATMANI                          │
│  • Ana Ekran: İnce tek satırlık tıklanabilir özet şeridi             │
│  • Dışa Aktar Penceresi: Kategori sütunsuz Excel/CSV önizleme        │
│  • Sevkiyat / Sayım İnceleme: Kompakt şerit + kategori sütunsuz      │
│  • Rapor Önizleme (Sevkiyat/Sayım): Yatay/Dikey seçici + ince şerit  │
│  • Stok Durum Raporu: Yatay/Dikey seçici + ince şerit + yazdırma     │
└──────────────────────────────────────────────────────────────────────┘
```

### Etkileşimli Bileşen ve Durum Eşleşmesi
- **Özet Şeridi (Tüm Ekranlar):** Ana ekranda `READY` ve `MISSING` sekmelerine geçiş yapan düğme işlevleri korunur; sevkiyat/sayım inceleme ve rapor ekranlarında mevcut istatistik verilerini doğrudan tek satırlık `etiket · değer` çiftleri halinde yansıtır.
- **Excel / CSV Dışa Aktarma:** Hem sevkiyat/sayım/çıkış hem genel envanter (ürün özeti ve koli detay) dışa aktarımları kategori sütununu atlar; kolon genişlikleri (`!cols`) kalan sütun sayısına göre güncellenir; barkod sütunu yeni indeksine göre metin (`@`) olarak işaretlenir. *Dışa Aktar* canlı önizleme tablosu da kategori sütunu olmadan aynı yapıyı gösterir.
- **Yatay / Dikey Yön Seçici:** `orientation: 'landscape' | 'portrait'` durumu rapor önizleme ve stok durum raporu araç çubuklarında yönetilir; varsayılan değer geniş tablolar için `landscape` olarak başlar, tek tıkla `portrait` moduna geçer. Değişiklik anında:
  - Önizleme sayfasının maksimum genişliği ve iç boşlukları güncellenir.
  - Yazdırma sırasında dinamik bir `<style>` kuralı (`@page { size: A4 landscape|portrait; margin: 6mm–8mm; }`) uygulanır ve yazdırma bittiğinde temizlenir.
  - İndirilen PDF dosyası sayfa boyutlarını, ince tek satırlık özet şeridini, başlık sarma/kesme limitlerini ve sayfa başına düşen satır sayısını seçilen yöne göre hesaplar.
- **Ekran Boyutlarına Göre Uyarlama:** Özet şeritleri ve rapor araç çubukları esnek `flex-wrap` / duyarlı sütun geçişleriyle `375px` telefon, `768px` tablet ve `1280px+` masaüstünde yatay taşma veya kesilme olmadan düzenlenir.

### Doğrulama Kapsamı
- Derleme ve tip kontrolü (`compile_applet` ve `lint_applet`) ile sıfır hata teyidi.
- Tüm Excel/CSV ve PDF dışa aktarım fonksiyonlarında `Kategori` başlığı/sütunu kalmadığının ve barkod metin biçimi indekslerinin doğru sütuna baktığının doğrulanması.
