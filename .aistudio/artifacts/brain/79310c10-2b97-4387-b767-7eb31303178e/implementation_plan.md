# Ürün ve Koli Silme Merkezi Planı

Menüde **Yeni Ürün Ekle** seçeneğinin hemen altına **Ürün / Koli Sil** seçeneği eklenerek ürünlerin tek tek, çoklu seçimle, toplu olarak veya ürün içine girilip koli bazlı silinebilmesi sağlanacaktır. Tüm silme işlemleri onay kutusu ve ikinci onay butonuyla güvence altına alınacak, işlem geçmişi korunarak yapılan silmeler kayıt altına alınacaktır.

## Kullanıcı Onaylı Kararlar

> [!IMPORTANT]
> Aşağıdaki kararlar soru-cevap aşamasında onaylanmış olup uygulama sırasında birebir uygulanacaktır:

- **Silme Onayı**: Her silme işleminden önce (tekli, çoklu, tümü veya koli bazlı) bir **onay kutusu** işaretlenmeden aktif olmayan **ikinci onay butonu** gösterilecektir.
- **Tüm Koliler Silinirse**: Bir ürünün içindeki tüm koliler seçilip silinirse, onay ekranında ürünün de kalıcı olarak silineceği açıkça belirtilecek ve kullanıcı onayıyla ürün kaydı kaldırılacaktır.
- **İşlem Geçmişi**: Mevcut geçmiş kayıtları silinmeyecek; her silme işlemi için ürün/koli bilgisini içeren yeni bir silme kaydı geçmişe eklenecektir.

## 1. Genel Bakış ve Amaç

- **Ne Yapar**: Kullanıcının mevcut envanteri tek bir merkezi ekrandan arayıp filtreleyerek **ürün bazlı** (tek tek, birkaçını seçerek, hepsini) veya **koli bazlı** (ilgili ürünün içine girip seçili kolileri) güvenle silmesini sağlar.
- **Hedef Kullanıcı**: Depoda hatalı açılmış, üretimi durmuş veya artık kullanılmayan ürün ve koli kayıtlarını hızlı ve hatasız temizlemek isteyen depo yöneticileri.
- **Temel Değer**: Yanlışlıkla veri kaybını önleyen iki aşamalı onay ve işlem geçmişi izlenebilirliği sunarken toplu temizlik işini saniyeler içinde tamamlatır.

## 2. Kullanıcı Deneyimi ve Görsel Tasarım

### Temel Kullanıcı Akışları

1. **Menüden Giriş**: Üst çubuktaki **Menü** açılır listesinde **Yeni Ürün Ekle** seçeneğinin hemen altında kırmızı vurgulu **Ürün / Koli Sil** seçeneği yer alır.
2. **Ürün Listesi Modu (Varsayılan)**:
   - Arama kutusu ve kategori filtresiyle silinecek ürünler hızla bulunur.
   - Her ürün satırında seçim kutusu, ürün adı, kategori, koli sayısı, toplam stok adedi ve sağda iki net düğme bulunur: **Kolileri Gör** (ürünün içine girer) ve **Sil** (tekil ürün silme onayını açar).
   - Üst/alt eylem çubuğunda **Tümünü Seç / Seçimi Kaldır**, **Seçilileri Sil (N)** ve **Tüm Ürünleri Sil** seçenekleri sunulur.
3. **Koli Bazlı Silme Modu (Ürünün İçine Girme)**:
   - Bir ürünün **Kolileri Gör** düğmesine dokunulduğunda geri dönülebilir koli listesi açılır.
   - Her kolide seçim kutusu, sıra numarası, koli adı, barkod, ortak parça rozeti (varsa), mevcut adet ve tekil **Sil** düğmesi yer alır.
   - Seçilen koliler **Seçili Kolileri Sil (N)** ile veya tek tek silinir. Ürünün tüm kolileri seçilirse uyarı bandı ürünün kendisinin de silineceğini önceden bildirir.
   - Bir veya birkaç koli silinip ürün ayakta kaldığında kalan kolilerin sıra numaraları ve varsayılan `Koli X/Y` isimleri otomatik güncellenir; özel koli isimleri korunur.
4. **İki Aşamalı Güvenli Onay Ekranı**:
   - Silme kapsamı (ör. "2 ürün (toplam 5 koli)", "Tüm ürünler (14 ürün)" veya "Alesta Dolap ürününün 2 kolisi") ve etkilenecek isimler özetlenir.
   - Kullanıcı **Ortak barkodlu koli** siliyorsa diğer ürünlerin etkilenmeyeceği bilgisi not olarak gösterilir.
   - **"Bu silme işleminin geri alınamayacağını ve onayladığımı kabul ediyorum"** onay kutusu işaretlenmeden **Kalıcı Olarak Sil** düğmesi pasiftir.
   - **Vazgeç** düğmesi hiçbir veriyi değiştirmeden bir önceki görünüme döndürür; **Kalıcı Olarak Sil** işlemi atomik olarak uygular ve işlem sonunda kısa bir başarı bildirimi gösterir.

### Görsel Kimlik

- Mevcut depo teması korunur: koyu gri modal başlığı, beyaz yüzeyler, ince gri kenarlıklar ve yıkıcı işlemler için yüksek kontrastlı gül kırmızısı (`rose-600/700`) vurguları.
- Mobil cihazlarda en az 44px dokunma yüksekliği, tek elle kolay seçim ve taşmayan dikey kaydırma düzeni kullanılır.
- `window.alert` veya `window.confirm` kesinlikle kullanılmaz; tüm onay ve bildirimler pencere içinde gösterilir.

## 3. Ürün Kararları ve Gerekçeler

- **Tek Merkezde Hem Ürün Hem Koli Silme**
  - *Seçilen Yaklaşım*: Ayrı ayrı ekranlar yerine tek bir silme penceresinde **Ürün Listesi ↔ Ürün İçi Koli Listesi** geçişi.
  - *Neden*: Kullanıcı ister tek/çoklu/toplu ürün silsin, ister bir ürünün içine girip tek bir koliyi silsin, aynı arama ve onay deneyimiyle kaybolmadan işlem yapar.
  - *Elenen Alternatif*: Sadece ürün düzenleme ekranına yönlendirmek (çoklu ve hızlı koli silme akışını yavaşlatacağı için elendi).
- **Onay Kutusu + İkinci Onay Butonu**
  - *Seçilen Yaklaşım*: Her silme tipinde özet listesi, zorunlu onay kutusu ve ardından aktifleşen silme düğmesi.
  - *Neden*: Kullanıcı tarafından seçildi; mobilde yanlışlıkla çift dokunma kaynaklı veri kaybını güçlü şekilde engeller.
- **Atomik Durum Güncelleme ve Geçmiş Kaydı**
  - *Seçilen Yaklaşım*: Ürün/koli silme ve geçmiş kayıtları tek seferde yerel depolama ve bulut veritabanına yazılır; silinen ürün diğer açık seçimlerde varsa otomatik temizlenir.
  - *Neden*: Kısmi senkronizasyon hatalarını ve silinmiş ürüne bağlı eski arayüz durumlarını ortadan kaldırır.

## 4. Teknik Mimari ve Veri Akışı

```text
┌──────────────────────────────────────────────────────────┐
│                      Üst Menü (Navbar)                   │
│   [ Yeni Ürün Ekle ]  [ Ürün / Koli Sil ]  ...           │
└───────────────────────────┬──────────────────────────────┘
                            │ açar
                            ▼
┌──────────────────────────────────────────────────────────┐
│                Ürün & Koli Silme Penceresi               │
│  ┌────────────────────────────────────────────────────┐  │
│  │ Mod: Ürün Listesi   ↔   Ürün İçi Koli Listesi      │  │
│  │  • Arama & kategori filtresi                       │  │
│  │  • Tekil / Çoklu / Tümü seçim durumu               │  │
│  │  • Ortak barkod bilgilendirme rozetleri            │  │
│  └────────────────────────┬───────────────────────────┘  │
│                           │ silme talebi                 │
│                           ▼                              │
│  ┌────────────────────────────────────────────────────┐  │
│  │ İki Aşamalı Onay Paneli                            │  │
│  │  • Kapsam özeti & etkilenen öğe listesi            │  │
│  │  • [ ] Zorunlu onay kutusu                         │  │
│  │  • [ Vazgeç ]  [ Kalıcı Olarak Sil ]               │  │
│  └────────────────────────┬───────────────────────────┘  │
└───────────────────────────┼──────────────────────────────┘
                            │ atomik silme + geçmiş kaydı
                            ▼
┌──────────────────────────────────────────────────────────┐
│   Ana Uygulama Durumu  →  Yerel Depolama + Firestore     │
│   (Kalan kolileri yeniden numaralandır, seçili eski      │
│    ürün referanslarını temizle, silme loglarını ekle)    │
└──────────────────────────────────────────────────────────┘
```

### Durum ve Etkileşim Eşlemesi

- **Silme İşlem Hedefi (`PendingDeleteTarget`)**: Onay ekranına geçildiğinde silinecek hedef türü (`SINGLE_PRODUCT`, `MULTI_PRODUCTS`, `ALL_PRODUCTS`, `PACKAGES`) ve ilgili ürün/koli kimlikleri tutulur.
- **Kalan Koli Sıralama**: Koli bazlı silmede ürünün bazı kolileri kalırsa sıra numaraları (`1..N`) ve varsayılan `Koli X/Y` adları yeniden düzenlenir; özel adlar korunur.
- **Tüm Kolilerin Silinmesi**: Seçilen koli sayısı ürünün toplam koli sayısına eşitse işlem otomatik olarak ilgili ürünün tamamen silinmesine dönüşür ve onay panelinde açıkça belirtilir.
- **Geçmiş Kayıtları**: Her silinen ürün veya koli için `SET_ADJUST` tipinde, yeni stoğu `0` olan ve nedeni `"Ürün Silindi"` / `"Toplu Silme"` / `"Koli Silindi"` şeklinde açıklanan kayıtlar mevcut geçmiş listesinin başına eklenir (eski geçmiş korunur).
- **Ortak Barkod Güvenliği**: Bir kolinin silinmesi yalnızca o ürünün ilgili kolisini etkiler; aynı barkodu kullanan diğer ürünlere dokunulmaz.
