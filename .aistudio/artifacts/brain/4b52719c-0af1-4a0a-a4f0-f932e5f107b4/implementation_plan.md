# Kategori, Etiket Yazdır ve Menüden Excel İndir Alanlarını Kaldırma Planı

Bu plan, **Koli & Depo Takip** uygulamasından kategori sisteminin tamamının, menü/alt bilgi üzerindeki **Etiket Yazdır** özelliğinin ve menüdeki **Excel / Rapor İndir** seçeneğinin arayüzü bozmadan ve mevcut verileri kaybetmeden kaldırılmasını kapsar.

---

## Kullanıcı Onayları ve Kritik Kararlar

- **Kategori Kaldırma Kapsamı (Uygulamanın Her Yeri):** Menüdeki **Kategoriler** sekmesiyle birlikte arama filtresi, ürün kartları, tablo başlıkları, ürün ekleme/düzenleme formu, Excel içe aktarma sütun eşleştirme ve örnek şablon, toplu silme filtresi, hızlı barkod okutma seçicileri, **Stok Durum Raporu** ve **Sevkiyat / Depo Sayım** ekranlarındaki tüm kategori etiketleri ve filtreleri kaldırılacaktır.
- **Mevcut Kayıtlarla Geriye Dönük Uyumluluk:** Daha önce kaydedilmiş ürünlerde eski kategori bilgisi varsa uygulama bunları sorunsuz okumaya devam edecek ancak hiçbir ekranda göstermeyecek ve yeni kayıtlarda kategori sormayacaktır.
- **Etiket Yazdır Kaldırma Kapsamı:** Menüdeki **Etiket Yazdır** ve sayfa altındaki **Koli Etiketleri Yazdır** butonları ile barkod etiketi yazdırma ekranı kaldırılacaktır. **Stok Durum Raporu** içindeki **Yazdır** ve **PDF İndir** özellikleri tamamen korunacaktır.
- **Excel / Rapor İndir Kaldırma Kapsamı:** Yalnızca menüdeki genel **Excel / Rapor İndir** butonu ve dışa aktarma penceresi kaldırılacaktır. **Excel ile Yükle** ve **Sevkiyat Al / Sevkiyat Çıkar / Depo Sayım** oturumlarındaki **Excel İndir** / **PDF İndir** butonları çalışmaya devam edecektir.

---

## Güncellenecek Arayüz ve Menü Mimarisi

```text
+-------------------------------------------------------------------+
| KOLİ & DEPOTAKİP                                    [ Menü v ]    |
+-------------------------------------------------------------------+
| Menü Öğeleri (Sadeleştirilmiş):                                   |
|  • Yeni Ürün Ekle                                                 |
|  • Ürün / Koli Sil                                                |
|  ---------------------------------------------------------------  |
|  • Sevkiyat Al        (Excel İndir & PDF İndir KORUNUR)           |
|  • Sevkiyat Çıkar     (Excel İndir & PDF İndir KORUNUR)           |
|  • Depo Sayım         (Excel İndir & PDF İndir KORUNUR)           |
|  • Stok Durum Raporu  (Yazdır & PDF İndir KORUNUR)                |
|  ---------------------------------------------------------------  |
|  • Excel ile Yükle    (KORUNUR - kategori sütunu olmadan)         |
|  • İşlem Geçmişi                                                  |
|  • Uygulamayı Yükle   (uygun cihazlarda)                          |
+-------------------------------------------------------------------+

+-------------------------------------------------------------------+
| Arama ve Filtre Çubuğu:                                           |
|  [ Ürün adı, koli veya barkod ara... ]  [ Durum Filtresi v ]      |
|  (Kategori açılır listesi kaldırılır, kalan alanlar dengelenir)   |
+-------------------------------------------------------------------+

+-------------------------------------------------------------------+
| Ürün Kartları & Tablolar & Alt Bilgi:                             |
|  • Kartlarda yalnızca Ürün Adı, Tam Takım / Eksik durumu ve       |
|    koliler yer alır (kategori rozet/etiketi gösterilmez).         |
|  • Alt bilgide yalnızca İşlem Tarihçesi bağlantısı kalır.         |
+-------------------------------------------------------------------+
```

---

## Yapılacak Değişiklikler

### 1. Menü ve Ana Ekran Sadeleştirmesi
- Menüden **Etiket Yazdır**, **Kategoriler** ve **Excel / Rapor İndir** seçenekleri kaldırılacak; ayraç çizgileri kalan öğeler için görsel olarak yeniden dengelenecek.
- Sayfa alt bilgisindeki **Koli Etiketleri Yazdır** bağlantısı ve ayırıcı nokta kaldırılarak yalnızca **İşlem Tarihçesi** korunacak.
- Arama çubuğu yanındaki **Tüm Kategoriler** seçicisi ile **Kategori / Ürün Adı** sütun başlıkları **Ürün Adı** olarak sadeleştirilecek; hazır ve eksik koli listelerindeki ürün üstü kategori yazıları kaldırılacak.

### 2. Ürün Kartları, Ekleme/Düzenleme ve Hızlı Okutma
- Ürün kartlarının üst kısmındaki kategori etiketi kaldırılarak kart başlığı tekil ve temiz bir tipografiyle gösterilecek.
- **Yeni Ürün Ekle / Düzenle** penceresindeki kategori seçimi ve **"+ Yeni Kategori Ekle"** alanı tamamen kaldırılacak; ürün formu yalnızca **Ürün Adı**, **Notlar** ve **Koliler** bölümlerinden oluşacak.
- **Hızlı Barkod Okutma** penceresindeki koli bağlama açılır listesi ve ortak barkod seçim kartlarında ürün adının yanında yazan kategori metinleri kaldırılacak.

### 3. Toplu İşlemler, Excel İçe Aktarma ve Rapor Filtreleri
- **Excel ile Yükle** ekranında **Kategori Sütunu** eşleştirme kutusu, önizleme tablosundaki kategori sütunu ve indirilebilir örnek Excel şablonundaki **Kategori** kolonu kaldırılacak.
- **Ürün / Koli Sil** penceresindeki kategori filtresi, kategori arama eşleşmesi ve onay listesindeki kategori bilgisi kaldırılacak.
- **Stok Durum Raporu** ve **Sevkiyat Al / Çıkar / Depo Sayım** ekranlarındaki **Tüm Kategoriler** filtresi ile arama içindeki kategori eşleşmeleri kaldırılacak; tüm PDF, yazdırma ve oturum Excel çıktıları eksiksiz çalışmaya devam edecek.
- Kullanılmayan kategori yönetimi, etiket yazdırma ve genel dışa aktarma bileşenleri ile yalnızca etiket yazdırmaya ait stil kuralları temizlenerek gereksiz kod yükü ortadan kaldırılacak.

---

## Doğrulama Planı

1. **Derleme ve Statik Kontrol:** Değişiklikler sonrası uygulamanın hatasız derlendiği ve tip/yazım hatası bulunmadığı doğrulanacak.
2. **Görünür Metin ve Kapsam Taraması:** Uygulama arayüzünde kategori, etiket yazdırma veya menüden Excel/rapor indirme ibaresinin kalmadığı kontrol edilecek.
3. **Korunan Akışların Kontrolü:**
   - **Excel ile Yükle** şablon indirme ve içe aktarma akışı,
   - **Sevkiyat Al / Çıkar / Depo Sayım** ekranlarındaki **Excel İndir** ve **PDF İndir**,
   - **Stok Durum Raporu** ekranındaki **Yazdır** ve **PDF İndir**
   işlevlerinin eksiksiz çalıştığı doğrulanacak.
