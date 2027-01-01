# Sevkiyat Çıkar (Stoktan Düşme ve Eksik Koli Kontrolü)

Depodan çıkış yapılan ürün ve kolilerin barkod veya manuel adetle taranıp eksik koli riskine karşı kontrol edilmesini, son onaydan sonra atomik olarak stoktan düşülmesini sağlayan **Sevkiyat Çıkar** akışı eklenir. **Sevkiyat Al** (yeşil/giriş) ve **Depo Sayım** (mavi/güncelleme) ekranlarıyla karışmaması için tamamen ayırt edici **mercan/turuncu-kırmızı çıkış kimliği**, belirgin yön ikonları ve takım bütünlüğü uyarı sistemi kullanılır.

## Kullanıcı Onayları ve Kritik Kararlar

> [!IMPORTANT]
> Aşağıdaki üç kritik karar kullanıcı tarafından onaylanmıştır ve tasarım bu kurallara göre şekillendirilir:

- **Eksik koli / takım bütünlüğü davranışı**: Bir ürünün kolileri eksik okutulduğunda veya adetler birbirini tutmadığında sistem eksik kolileri açıkça uyararak gösterir; kullanıcı isterse geri dönüp eksik koliyi ekleyebilir, isterse bilinçli şekilde onaylayarak çıkış yapabilir.
- **Mevcut stoku aşan çıkışlar**: Çıkarılmak istenen adet mevcut stoktan fazlaysa stok eksiye düşürülmez; sistem ilgili satırda **Stok 0'a inecek** uyarısını gösterir ve onay sonrası stoku `0` olarak günceller.
- **Taslak kaydı ve raporlama**: Yarım kalan çıkış oturumu cihazda taslak olarak saklanır ve menüde `· Taslak` notuyla gösterilir; **Gözden Geçir** ekranında ve işlem sonunda **PDF Önizle**, **PDF İndir** ve **Excel İndir** seçenekleri sunulur.

---

## 1. Genel Bakış ve Temel Kavram

- **Ne Yapar**: Kullanıcının sevkiyata giden ürünleri koli barkodlarıyla veya manuel aramayla listeye eklemesini, her ürünün tüm kolilerinin tam ve eşit adetlerde çıkıp çıkmadığını anlık olarak denetlemesini, olası eksik koli veya stok yetersizliği durumlarını gözden geçirmesini ve son onayla stoktan topluca düşmesini sağlar.
- **Hedef Kullanıcı**: Depo sorumluları ve sevkiyat personeli (mobil telefon kamerasıyla hızlı okutma veya masaüstü/el terminali ile kontrol).
- **Temel Değer**: Eksik koli gönderilmesini sevkiyat kapıdan çıkmadan yakalamak, yanlışlıkla stok ekleme/çıkarma karışıklığını sıfırlamak ve her çıkışı PDF/Excel belgesiyle kayıt altına almak.

---

## 2. Kullanıcı Deneyimi ve Görsel Tasarım

### Ayırt Edici Görsel Kimlik (Sevkiyat Al ile Karışmaması İçin)

Mevcut depo uygulamasının sade, yüksek kontrastlı endüstriyel SaaS ve mobil dokunmatik estetiği korunarak üç oturum modu birbirinden renk, ikon, başlık ve fiil diliyle net şekilde ayrıştırılır:

| Özellik | Sevkiyat Al (Giriş) | Sevkiyat Çıkar (Çıkış) | Depo Sayım (Güncelleme) |
| :--- | :--- | :--- | :--- |
| **Vurgu Rengi** | Zümrüt Yeşili (`emerald`) | Kızıl-Turuncu / Koyu Gül (`rose` / `orange`) | Gök Mavisi (`sky`) |
| **İşaret & Yön** | İçe gelen kamyon + `+` | Çıkış yapan paket/kamyon (`PackageMinus`) + `−` | Kontrol panosu (`ClipboardCheck`) |
| **Adet İşareti** | `+3` (stoka eklenecek) | `−3` (stoktan düşülecek) | `Eski → Yeni (Fark)` |
| **Birincil Onay Butonu** | `Onayla ve Stoğa Ekle` | `Onayla ve Stoktan Düş` | `Onayla ve Stoku Güncelle` |
| **Üst Şerit Metni** | `Stok Girişi` | `Stok Çıkışı · Eksik Koli Korumalı` | `Sayım Güncellemesi` |

- **Tipografi ve Hizalama**: Tüm adet, eski/yeni stok ve fark sütunları dikey hizalama için `tabular-nums` (sabit genişlikli rakam) kullanır. Eksik koli uyarıları yalnızca renkle değil, belirgin uyarı ikonu ve açık Türkçe metinle (`2/3 koli · 1 eksik`) gösterilir; statik etiketler kutucuksuz sade metin (`·` ayraçlı) olarak yer alır.
- **Mobil Ergonomi**: Üst başlıkta sabit kompakt kamera aç/kapat alanı, altta en az `44px` dokunma hedefli ana aksiyon çubuğu ve tek elle kolay erişilebilir `− / +` adet kontrolleri korunur.
- **Anti-Karmaşa Disiplini**: Giriş ekranında yalnızca girilen koliler ve arama sonuçları (40 kayıt sınırıyla) görünür; tüm kategoriler, koli/ürün görünümü ve durum filtreleri yalnızca **Gözden Geçir** ekranında açılır.

### Adım Adım Kullanıcı Akışı

1. **Menüden Başlatma**: Menüde **Sevkiyat Al**'ın hemen altında ayırt edici kırmızı-turuncu ikonlu **Sevkiyat Çıkar** yer alır. Taslak varsa satır sonunda sade `· Taslak` notu gösterilir.
2. **Giriş Adımı (Barkod Okutma + Manuel Arama)**:
   - Kullanıcı üstteki kompakt kamerayı açıp kolileri okutabilir veya arama kutusundan ürün/koli ekleyebilir; ortak barkodlu kolilerde mevcut *"Bu hangi ürünün?"* seçicisi çalışır.
   - Her eklenen ürün grubunun başında anlık **Takım Bütünlüğü Özeti** gösterilir (ör. `Tam: 2/2 koli (×2 takım)` veya uyarı tonlu `Eksik: 1/3 koli — Koli 2 ve Koli 3 okutulmadı`).
   - Eksik ürün satırında tek dokunuşla eksik kalan koliyi listeye eklemek için kısa **`+ Eksik Koliyi Ekle`** aksiyonu sunulur; kullanıcı barkodla da tarayabilir.
   - Mevcut stoktan fazla adet girildiğinde satırda **`Stok yetersiz · 0'a inecek`** uyarısı belirir (eksiye düşmez).
   - İsteğe bağlı **`+ Not`** alanında müşteri, irsaliye veya araç plakası gibi çıkış notu yazılabilir.
3. **Gözden Geçir Adımı (Son Kontrol ve Onay)**:
   - Üstte özet şerit: Çıkacak Ürün Sayısı, Çıkacak Koli Kalemi, Toplam Çıkacak Adet (`−N`), **Eksik Koli Uyarılı Ürün**, **0'a İnecek Koli** sayısı.
   - Eğer herhangi bir üründe eksik koli veya dengesiz adet (ör. Koli 1'den 2 adet, Koli 2'den 1 adet) varsa üstte dikkat çekici bir **Eksik Koli Uyarısı** kutusu listeyi tek tek adlandırır ve eksik ürünleri filtreleme imkânı verir.
   - Eğer bir kolide çıkarılacak adet mevcut stoku aşıyorsa **Stok Sınırı Uyarısı** kutusu mevcut stoktan düşülerek `0` yapılacağını belirtir (ör. `Mevcut: 2, İstenen: 5 → Düşülecek: 2, Kalan: 0`).
   - Kullanıcı **Koli Bazlı** ve **Ürün Bazlı** görünümler arasında geçiş yapabilir; kategori ve durum filtreleriyle (`Tümü`, `Eksik / Dengesiz`, `Stok 0'a İnecek`, `Tam Takım`) kontrol edebilir.
   - **PDF Önizle**, **PDF İndir** ve **Excel İndir** butonları tek kaynaklı güncel veriyi üretir (çıkan adet, eski stok, yeni kalan stok, takım durumu ve uyarı sütunlarıyla).
   - Son onayda zorunlu onay kutusu işaretlenir:
     - Her şey tamsa: *"Çıkış listesini kontrol ettim, stoktan düşülmesini onaylıyorum."*
     - Eksik koli veya 0'a inme uyarısı varsa metin daha açık olur: *"Eksik koli / stok uyarısını gördüm, yine de listelenen ürünlerin stoktan düşülmesini onaylıyorum."*
4. **Tamamlandı Ekranı**:
   - Düşülen toplam koli/adet ve varsa `0`'a inen/eksik uyarılı özet gösterilir.
   - PDF/Excel indirme, **Yeni Çıkış Başlat** ve **Tamam** aksiyonları sunulur.

---

## 3. Temel Ürün Kararları ve Gerekçeler

- **Ortak Oturum Altyapısını Genişletme**:
  - *Seçilen Yaklaşım*: Mevcut `Sevkiyat Al` ve `Depo Sayım` oturum ekranı, rapor motoru ve PDF önizleme altyapısı **üçüncü mod (`OUTBOUND`)** eklenerek genişletilir.
  - *Neden*: Kamera hızı optimizasyonu, ortak barkod seçici, taslak otomatik kaydı, Türkçe karakterli PDF üretimi ve Excel format güvenliği (metin barkod) tek yerde bakımı kolay ve tutarlı kalır.
  - *Alternatif*: Ayrı bir çıkış ekranı kopyalamak — bakım yükünü ikiye katlar ve iyileştirmelerin ayrışmasına yol açar.
- **Takım Bütünlüğü Hesabı (Hem Eksik Koli Hem Dengesiz Adet)**:
  - *Seçilen Yaklaşım*: Bir üründen en az 1 koli listeye eklendiğinde, o ürünün tüm kayıtlı kolileri kontrol edilir. (1) Hiç okutulmayan/eklenmeyen koli varsa **Eksik Koli**, (2) tüm koliler ekli ama çıkış adetleri birbirine eşit değilse **Dengesiz Adet** uyarısı verilir.
  - *Neden*: Sadece "koli var mı" kontrolü, 2 takımlık sevkiyatta Koli 1'den 2, Koli 2'den 1 adet gitmesini kaçırır; her iki kontrol birlikte gerçek eksik sevkiyat riskini yakalar.
- **Stoktan Fazla Çıkışta Güvenli Kırpma (`0`'a İndirme)**:
  - *Seçilen Yaklaşım*: Kullanıcının onayı doğrultusunda `newQty = Math.max(0, oldQty - requestedQty)` ve gerçek düşülen miktar `actualDeducted = oldQty - newQty` olarak hesaplanır; işlem geçmişine hem istenen hem fiilen düşülen adet net yazılır.
  - *Neden*: Depo stoğu hiçbir zaman anlamsız negatif değerlere düşmez ve denetim geçmişi gerçeği yansıtır.
- **Tamamen Ayrı Taslak Anahtarı ve Kayıt Geçmişi**:
  - *Seçilen Yaklaşım*: `Sevkiyat Çıkar` kendi bağımsız taslak deposuna sahiptir; aynı anda hem yarım kalmış bir **Sevkiyat Al**, hem **Sevkiyat Çıkar**, hem **Depo Sayım** taslağı birbirini ezmeden saklanabilir.
  - *Neden*: Gerçek depoda mal kabul sürerken acil bir sevkiyat çıkışı hazırlanabilir.

---

## 4. Teknik Mimari ve Veri Stratejisi *(Teknik Referans)*

```text
┌──────────────────────────────────────────────────────────────────────┐
│                         Üst Menü (Navbar)                            │
│  [Sevkiyat Al · Taslak]  [Sevkiyat Çıkar · Taslak]  [Depo Sayım]     │
└──────────────┬────────────────────────┬───────────────────┬──────────┘
               │ SHIPMENT (yeşil)       │ OUTBOUND (kızıl)  │ COUNT (mavi)
               ▼                        ▼                   ▼
┌──────────────────────────────────────────────────────────────────────┐
│                 Ortak Oturum Ekranı (Moda Göre Tema)                 │
│                                                                      │
│  1. GİRİŞ ADIMI              2. GÖZDEN GEÇİR          3. TAMAMLANDI  │
│  • Kompakt Kamera / USB      • Eksik Koli Uyarısı     • Özet & Rapor │
│  • Arama & Ortak Barkod      • Stok 0'a İnecek Uyarısı• Yeni Oturum  │
│  • Eksik Koli Hızlı Ekleme   • Koli / Ürün Görünümü                  │
│  • Çıkış Notu (Opsiyonel)    • Durum & Kategori Filtre               │
│  • Otomatik Taslak Kaydı     • Zorunlu Onay Kutusu                   │
└──────────────┬────────────────────────┬───────────────────┬──────────┘
               │                        │                   │
               ▼                        ▼                   ▼
┌─────────────────────────┐  ┌─────────────────────┐  ┌────────────────┐
│  Oturum & Rapor Motoru  │  │ PDF Önizleme / .xlsx│  │ Yerel Depo &   │
│  • Takım bütünlüğü      │  │ • Aynı veri kaynağı │  │ Bulut (Atomik) │
│  • 0'a kırpma hesabı    │  │ • Eksik/Dengesiz    │  │ • OUT log kaydı│
│  • Filtreli özet stats  │  │   durum sütunu      │  │ • Anlık senk.  │
└─────────────────────────┘  └─────────────────────┘  └────────────────┘
```

### Veri Modeli ve Durum Haritalama

- **Oturum Modu**: `SHIPMENT | OUTBOUND | COUNT` — her modun kendi bağımsız taslak anahtarı bulunur.
- **Takım Bütünlüğü Analizi (Ürün Bazlı)**:
  - `expectedKoliCount`: Ürünün kayıtlı toplam koli sayısı.
  - `includedKoliCount`: Oturuma dahil edilmiş (adet > 0) koli sayısı.
  - `missingPackages`: Oturumda olmayan veya adedi `0` olan kolilerin listesi (`koliId`, `name`, `koliOrder`, `liveQty`).
  - `isQuantityBalanced`: Tüm koliler dahil ve hepsinin çıkış adedi eşit mi?
  - `integrityStatus`: `COMPLETE` (Tam Takım) | `MISSING_BOX` (Eksik Koli) | `UNBALANCED_QTY` (Dengesiz Adet).
- **Satır Seviyesi Çıkış Hesabı (`OUTBOUND`)**:
  - `requestedQty`: Kullanıcının okuttuğu/girdiği çıkış adedi.
  - `actualChange`: `Math.min(oldQty, requestedQty)` (fiilen stoktan düşülecek miktar).
  - `newQty`: `Math.max(0, oldQty - requestedQty)`.
  - `willClampToZero`: `requestedQty > oldQty` (uyarı bayrağı).
  - `diff`: `newQty - oldQty` (negatif veya `0`).
- **Etkileşimli Bileşen ve İşleyici Eşlemesi**:
  - Menüdeki **Sevkiyat Çıkar** butonu → oturumu `OUTBOUND` modunda açar; taslak durum göstergesi anlık güncellenir.
  - Kamera/USB barkod tarama veya arama sonucu ekleme → ilgili koliyi çıkış listesine ekler/artırır; ortak barkodda seçim penceresini açar.
  - **`+ Eksik Koliyi Ekle`** aksiyonu → aynı ürünün okutulmamış kolisini tek dokunuşla listeye ekler (varsayılan adet: aynı ürünün diğer kolilerindeki en yüksek çıkış adediyle eşit veya `1`).
  - **Gözden Geçir** geçişi → taslağı kaydedip tüm ürünlerin takım bütünlüğü ve stok sınırı denetimini tek seferde hesaplar; uyarı yoksa normal onay, uyarı varsa güçlendirilmiş uyarı onayı ister.
  - **PDF Önizle / PDF İndir / Excel İndir** → aynı rapor nesnesini kullanır; PDF başlığında **Sevkiyat Çıkış Raporu** ve belirgin çıkış rengi (`rose/crimson`), eksik koli ve `0`'a inme uyarı satırları yer alır.
  - **Onayla ve Stoktan Düş** → tüm ürünleri tek seferde atomik olarak günceller, her etkilenen koli için `'OUT'` tipinde işlem geçmişi kaydı ekler (istenen adet, fiilen düşülen adet, eski → yeni stok, varsa `Stok 0'a çekildi` ve `Eksik koli uyarısıyla onaylandı` bilgisi ile çıkış notu), taslağı temizler ve yerel + bulut depoya eşzamanlı yazar.
