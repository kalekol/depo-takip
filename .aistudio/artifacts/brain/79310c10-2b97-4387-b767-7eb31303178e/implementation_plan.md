# Stok Trendlerini Kaldırma, Arama Odaklı Ana Ekran ve Ayrı Eksik Koliler Görünümü

Bu plan, stok trend grafiğinin uygulamadan tamamen kaldırılmasını, ana ekranda tüm ürünlerin listelenmesi yerine yalnızca arama yapıldığında eşleşen ürünlerin gösterilmesini ve eksik kolilerin ayrı bir bölümde takip edilip ana ekranda sadece uyarı olarak bildirilmesini kapsar.

## Kullanıcı Onayı ve Kritik Kararlar

> [!IMPORTANT]
> İlk aşamada yanıtladığınız tercihler plana doğrudan işlenmiştir. Onayınız sonrası uygulama aşamasına geçilecektir.

- **Arama Koşulu (Onaylandı):** Arama kutusu boşken kategori veya stok durumu filtresi seçilse bile ürün listesi gösterilmeyecektir. Ürünler yalnızca arama kutusuna metin girildiğinde (`mobilya adı`, `SKU`, `kategori`, `konum`, `koli tanımı` veya `koli barkodu`) listelenecek; seçili filtreler bu arama sonuçlarını daraltacaktır.
- **"Tüm Ürünleri Göster" Butonu (Onaylandı):** Ana ekranda tüm ürünleri toplu gösteren bir buton yer almayacaktır. Sonuç bulunamadığında ise liste temizleme için **"Aramayı Temizle"** aksiyonu sunulacaktır.
- **Eksik Koliler & Uyarı (Onaylandı):** Eksik koliler ana ekranın altından kaldırılıp ayrı bir sekmeye/görünüme taşınacaktır. Ana ekranda ise eksik koli varsa dikkat çekici, sade bir **"Eksik koli var"** uyarı çubuğu görünecek ve tek tıkla ayrı **Eksik Koliler** bölümüne geçiş sağlanacaktır.
- **Stok Trendleri ve Kullanılmayan Paket Temizliği (Önerilen Varsayılan):** Trend grafiği, üst araç çubuğundaki "Stok Trendleri" aç/kapat butonu ve sadece bu grafik için kullanılan grafik kütüphanesi tamamen temizlenerek uygulama yükü hafifletilecektir.

---

## 1. Genel Bakış ve Temel Konsept

- **Ne Yapar:** Depo personelinin ana ekranı açtığında gereksiz uzun ürün listesi ve grafiklerle karşılaşmadan doğrudan üst özet rakamlara, eksik koli uyarısına ve hızlı arama/barkod tarama alanına odaklanmasını sağlar.
- **Hedef Kullanıcı:** Bilgisayar, iOS ve Android tarayıcılarından hızlı stok sorgulama, barkod okutma ve eksik parça tamamlama yapan depo çalışanları ve yöneticileri.
- **Temel Değer:** Daha sade ve hızlı açılan bir ana ekran, yalnızca aranan ürüne net odaklanma ve eksik kolilerin gözden kaçmasını önlerken listeyi kalabalıklaştırmayan ayrılmış bir takip ekranı.

---

## 2. Kullanıcı Deneyimi ve Görsel Tasarım

### Temel Kullanıcı Akışları

1. **Ana Ekran (Arama Yapılmadığında):**
   - Üstte mevcut 4'lü özet istatistik şeridi (Kayıtlı Takım & Koli, Sevk Edilebilir Tam Set, Toplam Fiziksel Koli, Eksik Kolili Takım) görünür.
   - Eksik koli varsa hemen altında sade, dikkat çekici bir **Eksik Koli Uyarısı** çubuğu yer alır (ör. toplam eksik koli ve etkilenen takım sayısı ile **"Eksik Kolileri Gör"** butonu).
   - **Eksik Kolili Takım** özet kartına tıklandığında da doğrudan ayrı **Eksik Koliler** görünümüne geçilir.
   - Arama ve barkod tarama çubuğu merkezî odak noktasıdır. Altında "Stok Trendleri" butonu artık yer almaz.
   - Ürün alanı temiz ve yönlendirici bir arama boş durumu gösterir (ürün adı, koli adı veya barkod ile arama yapma rehberi + hızlı **Barkod Tara** ve **Yeni Ürün Ekle** aksiyonları).

2. **Arama Yapıldığında:**
   - Kullanıcı arama kutusuna en az bir karakter yazdığı anda eşleşen ürünler listelenir.
   - Kategori ve stok durumu filtreleri ile görünüm değiştirici (**Detaylı**, **Sadece Ürün**, **Koli Listesi**) aktif olarak sonuçlar üzerinde çalışır.
   - Eşleşme bulunamazsa "Arama kriterlerine uygun ürün bulunamadı" durumu ve **"Aramayı Temizle"** butonu gösterilir.

3. **Ayrı Eksik Koliler Bölümü:**
   - Ana ekran ve Eksik Koliler arasında tek tıkla geçiş yapılabilen sade bir bölüm başlığı/sekme çubuğu (veya uyarı banner'ı bağlantısı) bulunur.
   - Yalnızca eksik olan koliler, ürün/kategori bilgisi, barkod, mevcut-hedef-eksik adetleri ve hızlı **`+1`** tamamlama butonu ile listelenir.
   - Eksik kalmadığında "Harika! Eksik Koli Bulunmamaktadır" onay durumu gösterilir ve ana ekrandaki uyarı banner'ı otomatik olarak kalkar.

### Görsel Kimlik ve Tema

- **Estetik Yön:** Mevcut sade, işlevsel ve yüksek okunabilirlikli depo yönetim dili korunur (açık gri zemin, beyaz düz kartlar, ince kenarlıklar).
- **Renk Paleti:**
  - Baskın nötr zemin (`--background` açık gri/beyaz yüzeyler, 60-30-10 dengesi).
  - Ana vurgu rengi: Kehribar (`amber-500`) yalnızca barkod tarama ve aktif arama odak noktalarında.
  - Durum renkleri (yalnızca metin ve simge eşliğinde): Zümrüt (`emerald`) hazır/tam setler, Gül/Kırmızı (`rose`) eksik koli uyarısı ve aksiyonları.
- **Tipografi ve Sayısal Hizalama:** Mevcut font hiyerarşisi korunur; tüm stok adetleri, eksik sayıları ve barkodlar dikey hizalama için `tabular-nums` / monospace disiplininde tutulur.
- **Bileşen Düzeni:** Kart içinde kart yığılmasından ve kalın sol şerit kenarlıklardan kaçınılır. Uyarı çubuğu ince çepeçevre kenarlık (`border-rose-200`), yumuşak yüzey rengi ve net eylem butonuyla sunulur. Mobil dokunmatik hedefler en az `44px` yüksekliğinde korunur.

---

## 3. Temel Ürün Kararları ve Ödünleşimler

- **Karar 1: Eksik Kolilerin Ayrı Bölümde Gösterimi**
  - *Seçilen Yaklaşım:* Ana ekran içinde sayfa geçişli ayrı bir görünüm modu (`Arama & Stok` ↔ `Eksik Koliler`) ve ana ekranda koşullu uyarı banner'ı.
  - *Neden:* Hem kullanıcının istediği ayrı görünümü sağlar hem de yeni sayfa yönlendirme (URL router) karmaşıklığı eklemeden anında ve çevrimdışı (PWA) uyumlu çalışır.
  - *Değerlendirilen Alternatifler:* Yeni bir modal pencere (mobilde uzun liste taraması için daha dar kalacağı için elendi) veya ana ekranın en altında kalıcı liste (ana ekranı kalabalıklaştırdığı ve kullanıcı talebine uymadığı için elendi).

- **Karar 2: Sıkı Arama-Öncelikli Listeleme**
  - *Seçilen Yaklaşım:* Yalnızca arama metni (`trim()`) dolu olduğunda sonuç listesi render edilir; kategori ve stok durumu filtreleri aktif arama sonuçlarını daraltmak için çalışır.
  - *Neden:* Kullanıcının ilk aşamadaki net tercihi budur; büyük envanterde ana ekranın sade ve hızlı kalmasını sağlar.

- **Karar 3: Stok Trendleri ve Grafik Kütüphanesinin Kaldırılması**
  - *Seçilen Yaklaşım:* Trend bileşeni, ilişkili açma/kapatma durumu ve kullanılmayan grafik paketi tamamen kaldırılır; mevcut stok işlem tarihçesi (`StockHistoryModal`) ve tüm stok log kayıtları korunur.
  - *Neden:* İşlem geçmişi verisi kaybolmazken arayüz ve uygulama boyutu sadeleşir (PWA önbellek boyutu da küçülür).

---

## 4. Teknik Mimari ve Veri Stratejisi

### Sistem ve Görünüm Akışı

```text
┌────────────────────────────────────────────────────────────────────┐
│  Veri Katmanı (LocalStorage + Firebase Firestore Canlı Senkron)    │
│  products[]  ·  logs[]  ·  storedCategories[]                      │
└───────────────────────────────┬────────────────────────────────────┘
                                │
                                ▼
┌────────────────────────────────────────────────────────────────────┐
│  Ana Uygulama Kabuğu ve Özet Hesaplamalar                          │
│  stats (toplam/tam set/fiziksel koli/eksik)                        │
│  missingList (tüm ürünlerdeki eksik koliler)                       │
│  activeSection: 'SEARCH' | 'MISSING'                               │
└───────────┬────────────────────────────────────────┬───────────────┘
            │                                        │
            ▼ activeSection === 'SEARCH'             ▼ activeSection === 'MISSING'
┌──────────────────────────────────┐     ┌──────────────────────────────────┐
│  Ana Ekran (Arama Odaklı)        │     │  Ayrı Eksik Koliler Görünümü     │
│  ┌────────────────────────────┐  │     │  • Geri dön / Arama sekmesi      │
│  │ 4'lü KPI Özet Kartları     │  │     │  • Tüm eksik koliler listesi     │
│  │ (Eksik kartı tıklanabilir) │  │     │  • Mevcut / Eksik / Hedef adet   │
│  └────────────────────────────┘  │     │  • Hızlı "+1 Tamamla" butonu     │
│  ┌────────────────────────────┐  │     │  • Eksik yoksa onay boş durumu   │
│  │ Eksik Koli Uyarı Çubuğu    │──┼────►└──────────────────────────────────┘
│  │ (Yalnızca missingList > 0) │  │
│  └────────────────────────────┘  │
│  ┌────────────────────────────┐  │
│  │ Arama Çubuğu + Filtreler   │  │
│  │ (Trend butonu kaldırıldı)  │  │
│  └────────────────────────────┘  │
│  ┌────────────────────────────┐  │
│  │ Sonuç Alanı:               │  │
│  │ • Arama boş → Rehber ekran │  │
│  │ • Arama dolu → Eşleşenler  │  │
│  │   (Detaylı/Ürün/Koli)      │  │
│  └────────────────────────────┘  │
└──────────────────────────────────┘
```

### Veri Modeli ve Durum Yönetimi

- **Mevcut Veri Modelleri:** Değişmez (`Product`, `PackageItem`, `StockLogItem`). Firebase ve LocalStorage senkronizasyonu aynen korunur.
- **Kaldırılan Durum ve Bileşen:** Trend görünürlük durumu, trend grafiği bileşeni, ilişkili ikon import'u ve kullanılmayan grafik paketi kaldırılır.
- **Yeni / Güncellenen Etkileşim Durumları:**
  - `activeSection: 'SEARCH' | 'MISSING'` — Ana ekran ile ayrı **Eksik Koliler** görünümü arasında geçiş sağlar.
  - `hasActiveSearch: boolean` (`searchTerm.trim().length > 0`) — Arama sonuçlarının gösterilip gösterilmeyeceğini belirler.
  - `missingList` (`useMemo`) — Tüm ürünlerdeki eksik kolileri tek seferde hesaplar; hem ana ekrandaki uyarı çubuğunu hem de ayrı Eksik Koliler görünümünü besler.

### Etkileşimli Kontroller ve Akış Eşlemesi

- **Uyarı Banner'ı & "Eksik Kolileri Gör" Butonu:** Yalnızca `missingList.length > 0` iken görünür; tıklandığında `activeSection` değerini `'MISSING'` yapar ve kullanıcıyı doğrudan eksik listesine götürür.
- **4. KPI Kartı ("Eksik Kolili Takım"):** Tıklandığında `activeSection` değerini `'MISSING'` yaparak aynı ayrı görünüme geçiş sağlar.
- **Görünüm Sekmeleri (`Arama & Stok` / `Eksik Koliler`):** İki bölüm arasında kesintisiz geçiş sunar; eksik koli sayısı sekme üzerinde sade metin sayacı olarak gösterilir.
- **Eksik Koli `+1` Butonu:** Mevcut `handleQuickCardAdjust` işleyicisini kullanır; stok güncellenince ilgili eksik koli adedi ve ana ekrandaki uyarı sayısı otomatik olarak yeniden hesaplanır.
- **Arama Kutusu & "Aramayı Temizle":** Yazım anında filtreleme yapar; sonuç yoksa yalnızca arama metnini (veya filtreleri) temizleyen **Aramayı Temizle** butonu çıkar.
- **Korunan Tüm Mevcut Özellikler:** Kamera/USB barkod tarayıcı (flaş desteği ve kamera seçimi dahil), mobil kaydırmalı +1/-1 hareketleri, boş varsayılan koli barkodları, Excel içe/dışa aktarma, kategori yöneticisi, etiket yazdırma, işlem tarihçesi ve PWA desteği eksiksiz korunur.
