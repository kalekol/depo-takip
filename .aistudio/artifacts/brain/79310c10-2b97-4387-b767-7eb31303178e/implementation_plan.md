# Sadeleştirilmiş Üst Menü, Arama Alanı ve Mobil Tam Ekran Barkod Tarayıcı

Bu plan, ana ekrandaki üst menü ve arama alanını gereksiz kalabalıktan arındırarak yalnızca temel arama ve barkod tarama deneyimine odaklamayı, ayrıca mobil cihazlarda canlı kamera tarama ekranını tam ekran ve rahat takip edilebilir hale getirmeyi hedefler.

## Kullanıcı Onayı ve Kritik Kararlar

> [!IMPORTANT]
> İlk aşamada seçtiğiniz tercihler plana birebir yansıtılmıştır. Onayınızın ardından uygulama adımına geçilecektir.

- **Mobil Kamera Yerleşimi (Onaylandı):** Mobil ekranlarda canlı kamera açıldığında pencere içi dar kutu yerine **tam ekran** kamera görüntüsü, üstte tek satır kompakt işlem modları ve altta okunan ürün sonucu gösterilecektir.
- **Varsayılan Açılış Sekmesi (Onaylandı):** **Barkod Tara** butonuna basıldığında mobil cihazlarda doğrudan **Canlı Kamera**, masaüstünde ise **USB / Manuel Giriş** sekmesi açılacaktır.
- **Üst Menü ve Arama Alanı (Onaylandı):** Ana ekrandaki arama alanında yalnızca **Arama Kutusu** (temizleme X butonuyla) ve **Barkod Tara** butonu kalacaktır. **Yeni Ürün Ekle**, **Excel Yükle**, **Etiket Yazdır**, **Kategoriler**, **İşlem Geçmişi**, **Dışa Aktar (CSV)** ve koşullu **Uygulamayı Yükle** aksiyonları üst menüdeki tek bir açılır **Menü** altında toplanacaktır.

> [!NOTE]
> Önceki çalışma anında yapılan ve geri alınan özellikler bu planın kapsamı dışındadır; yalnızca bu talepte belirttiğiniz üst menü, arama alanı ve mobil barkod kamera düzeni uygulanacaktır.

---

## 1. Genel Bakış ve Temel Konsept

- **Ne Yapar:** Ana ekranı telefondan veya bilgisayardan açıldığında saniyeler içinde arama yapılıp barkod okutulabilen ultra sade bir arayüze dönüştürür. Mobil kamera tarayıcı ise telefonun tüm ekran yüksekliğini kullanarak loş depo koşullarında bile rahat odaklama, flaş kontrolü ve hızlı sonuç takibi sunar.
- **Hedef Kullanıcı:** Dar depo koridorlarında tek elle telefon tutarak barkod okutan, hızlı stok giriş/çıkış yapan ve gerektiğinde bilgisayardan toplu yönetim gerçekleştiren depo ekibi.
- **Temel Değer:** Daha az görsel karmaşa, tekrarlayan butonların tamamen ortadan kalkması ve mobilde gerçekten kullanılabilir tam ekran canlı kamera deneyimi.

---

## 2. Kullanıcı Deneyimi ve Görsel Tasarım

### Temel Kullanıcı Akışları

1. **Sade Ana Ekran ve Üst Menü:**
   - Üst çubukta sol tarafta uygulama başlığı, sağ tarafta tek bir **Menü** butonu (`44px` dokunmatik hedef) yer alır.
   - **Menü** açıldığında tüm ikincil yönetim araçları temiz ve gruplu bir liste olarak görünür: *Yeni Ürün Ekle*, *Excel ile Yükle*, *Etiket Yazdır*, *Kategoriler*, *İşlem Geçmişi*, *Dışa Aktar (CSV)* ve uygunsa *Uygulamayı Yükle*. Menü dışına tıklandığında veya bir işlem seçildiğinde otomatik kapanır.
   - Arama kartında yalnızca **Arama Kutusu** (yazı varken sağda `X` temizleme butonu) ve yanında **Barkod Tara** butonu bulunur.
   - Kategori, stok durumu filtreleri ve görünüm değiştirici (**Detaylı / Sadece Ürün / Koli Listesi**) yalnızca arama yazıldığında açılır; ana ekran boşken sade ve ferah kalır.
   - Eksik koliler için ayrı **Eksik Koliler** sekmesi ve ana ekrandaki **"Depoda eksik koli var"** uyarı çubuğu olduğu gibi korunur.

2. **Mobil Tam Ekran Canlı Kamera Akışı:**
   - Telefonda **Barkod Tara** açıldığında tam ekran (`100dvh`) koyu tarayıcı ekranı doğrudan **Canlı Kamera** modunda açılır.
   - Üst şerit (~52px) içinde sadece: *Kapat*, kısa başlık, *Ses*, tekil *Flaş* ve *Kamera Çevir* butonları bulunur (tekrarlanan ikinci flaş butonu kaldırılır).
   - Hemen altında tek satır kompakt mod şeridi yer alır: **+1 Giriş**, **-1 Çıkış**, **Miktar**, **Sorgula**.
   - Kamera görüntüsü siyah boşluk bırakmadan kalan geniş alanı kaplar (`object-cover`); ortasında belirgin hedef çerçevesi ve tarama çizgisi bulunur.
   - Alt başparmak bölgesinde kompakt kontrol çubuğu (*Kamera / Manuel* geçişi, *Fotoğraf Çek*, *Galeri*, *Kamera Seçimi*) yer alır.
   - Bir barkod okunduğunda veya bulunamadığında, kamerayı boğmadan alt kısımda kaydırılabilir/kapatılabilir sade bir **sonuç kartı** (ürün adı, koli bilgisi, önceki→yeni stok, `+1` / `-1` hızlı butonları veya yeni ürün / barkod bağlama seçeneği) belirir.
   - Kamera izni reddedildiğinde sade izin rehberi ve doğrudan *Fotoğraf Çek & Okut* veya *Manuel Giriş* kısayolu gösterilir.

3. **Masaüstü Barkod Terminali:**
   - Geniş ekranlarda mevcut rahat modal pencere korunur ve varsayılan olarak **USB / Manuel Giriş** sekmesinde açılır. Kullanıcı dilerse tek tıkla **Canlı Kamera** sekmesine geçebilir.

### Görsel Kimlik ve Tema

- **Estetik Yön:** Sade, yüksek kontrastlı ve depo ortamında tek bakışta okunabilir endüstriyel araç dili (açık gri ana zemin, beyaz düz kartlar; kamera ekranında odak bozmayan koyu arayüz).
- **Renk Paleti:**
  - Ana zemin ve yüzeyler: Nötr açık gri / beyaz (60-30-10 dengesi).
  - Birincil vurgu: Kehribar (`amber-500`) — **Barkod Tara** ve kamera hedef çerçevesi.
  - İşlevsel durum renkleri (her zaman metinle birlikte): Zümrüt (`emerald`) giriş/hazır, Gül (`rose`) çıkış/eksik uyarısı, Mor (`purple`) miktar güncelleme, Mavi (`blue`) sorgulama.
- **Tipografi ve Ergonomi:** Mevcut font düzeni korunur; stok sayıları ve barkodlar `tabular-nums` / monospace ile hizalanır. Mobilde tüm dokunmatik hedefler en az `44×44px` olur; sabit üst çubuk yüksekliği ekranın %15'ini geçmez.

---

## 3. Temel Ürün Kararları ve Ödünleşimler

- **Karar 1: Tekil "Menü" Altında İkincil Aksiyonlar**
  - *Seçilen Yaklaşım:* Üst menüde dağınık 6–7 buton yerine tek bir **Menü** açılır paneli kullanmak ve arama kartında sadece **Arama + Barkod Tara** bırakmak.
  - *Neden:* Kullanıcının açık tercihidir; mobilde yatay sıkışmayı bitirir ve ana ekranda bilişsel yükü ciddi ölçüde azaltır.
  - *Değerlendirilen Alternatifler:* Tüm butonları üst menüde tutmak veya alt sabit sekme çubuğu eklemek (ana ekran yüksekliğini daralttığı için tercih edilmedi).

- **Karar 2: Mobilde Gerçek Tam Ekran Canlı Kamera**
  - *Seçilen Yaklaşım:* Kamera modunda mobilde modal kenar boşluklarını ve dev 2×2 mod kutularını kaldırıp `100dvh` tam ekran kamera düzeni + alt sonuç kartı kullanmak.
  - *Neden:* Önceki tasarımda üst başlık ve 2×2 butonlar ekranın yarısına yakınını kapladığı için canlı görüntü 250px'lik dar bir kutuya sıkışıyordu.

- **Karar 3: Tekil Kamera Kontrolleri ve Cihaz Duyarlı Varsayılan**
  - *Seçilen Yaklaşım:* Tek bir flaş butonu bırakmak; açılışta ekran genişliği / dokunmatik durumuna göre mobilde **Canlı Kamera**, masaüstünde **USB / Manuel** seçmek.
  - *Neden:* Barkod tararken gereksiz sekme tıklamasını kaldırır ve kamera altındaki karmaşık buton yığınını ortadan kaldırır.

---

## 4. Teknik Mimari ve Veri Stratejisi

### Arayüz ve Akış Diyagramı

```text
┌────────────────────────────────────────────────────────────────────┐
│  Sade Üst Çubuk (Header)                                           │
│  [ KOLİ & DEPO TAKİP ]                                [ Menü ▾ ]   │
└───────────────────────────────────────────────────────────┬────────┘
                                                            │ açılır menü
                                   ┌────────────────────────┴────────┐
                                   │ • Yeni Ürün Ekle                │
                                   │ • Excel ile Yükle               │
                                   │ • Etiket Yazdır                 │
                                   │ • Kategoriler                   │
                                   │ • İşlem Geçmişi                 │
                                   │ • Dışa Aktar (CSV)              │
                                   │ • Uygulamayı Yükle (koşullu)    │
                                   └─────────────────────────────────┘

┌────────────────────────────────────────────────────────────────────┐
│  Ana Ekran (Arama Odaklı)                                          │
│  • 4'lü Özet Kartlar (mevcut)                                      │
│  • Eksik Koli Uyarısı + [ Arama & Stok | Eksik Koliler ]           │
│  • Arama Alanı: [ 🔍 Ara... (X) ]  [ Barkod Tara ]                 │
│  • (Yalnızca arama yazılınca) Filtreler + Görünüm Seçici           │
│  • Boş durum: sade rehber · Arama dolu: eşleşen ürünler            │
└────────────────────────────────────┬───────────────────────────────┘
                                     │ Barkod Tara tıklandığında
                                     ▼
          ┌──────────────────────────────────────────────────┐
          │  Cihaz Algılama (mobil < 768px / masaüstü)       │
          └─────────────┬────────────────────────┬───────────┘
                        │ Mobil                  │ Masaüstü
                        ▼                        ▼
┌────────────────────────────────────┐  ┌────────────────────────────┐
│  Tam Ekran Kamera (100dvh)         │  │  Rahat Modal Pencere       │
│  ┌──────────────────────────────┐  │  │  • Varsayılan: USB/Manuel  │
│  │ Üst: X · Başlık · Ses·Flaş·⇄ │  │  │  • Sekme: Canlı Kamera     │
│  ├──────────────────────────────┤  │  │  • Sonuç Kartı & Geçmiş    │
│  │ Mod: +1 | -1 | Ayar | Bilgi  │  │  └────────────────────────────┘
│  ├──────────────────────────────┤  │
│  │                              │  │
│  │   Geniş Canlı Video Alanı    │  │
│  │   [    Hedef Çerçevesi    ]  │  │
│  │                              │  │
│  ├──────────────────────────────┤  │
│  │ Alt: Sonuç Kartı (varsa)     │  │
│  │ Kamera|Manuel · Çek · Galeri │  │
│  └──────────────────────────────┘  │
└────────────────────────────────────┘
```

### Veri Modeli ve Durum Yönetimi

- **Mevcut Veri ve Kalıcılık:** `Product`, `PackageItem`, `StockLogItem`, LocalStorage ve Firebase Firestore canlı senkronizasyonu **hiç değiştirilmez**.
- **Yeni / Güncellenen Arayüz Durumları:**
  - *Menü Açılır Panel Durumu:* Üst menüdeki `isMenuOpen` kontrolü (dışarı tıklama ve `Escape` tuşuyla kapanma).
  - *Tarayıcı Cihaz Algılama:* `QuickScanModal` her açıldığında ekran boyutuna göre başlangıç `inputSource` değerini belirler (`CAMERA` veya `USB_KEYBOARD`).
  - *Alt Sonuç Kartı Görünürlüğü:* Tam ekran mobilde son okunan barkod kartını kapatıp kameraya tam odaklanabilmek için hafif bir kapatma/açma davranışı.
  - *Arama Alanı Temizleme:* `searchTerm` dolu olduğunda arama kutusu içinde beliren `X` ikonu ile tek tıkla sıfırlama; filtre satırı yalnızca `hasActiveSearch` durumunda render edilir.
- **Mevcut Kamera Motoru Korunur:** `startCameraStream`, `scanBarcodeFromImageFile`, `getCameraDevices`, flaş ve kamera değiştirme işlevlerinin tamamı mevcut haliyle korunur; yalnızca görsel yerleşim ve mobil ergonomi yenilenir.
