# Sevkiyat Al ve Depo Sayım Modülleri

Menüye eklenecek **Sevkiyat Al** ve **Depo Sayım** ekranları ile mal kabul ve dönemsel envanter sayımları kontrollü biçimde yönetilir. Her iki akışta barkod okutma ve manuel adet girişi birlikte çalışır, yarım kalan işlemler taslak olarak saklanır, raporlar uygulama içinde **PDF önizleme** olarak açılıp istenirse **Excel (.xlsx)** veya **PDF** olarak indirilebilir ve kullanıcı onay vermeden gerçek stok asla değiştirilmez.

---

### User Review & Critical Decisions

> [!IMPORTANT]
> İlk aşamada verdiğiniz cevaplar doğrultusunda aşağıdaki kurallar sabitlenmiştir.

- **Onaylanan Karar 1 — Giriş Yöntemi**: Hem **kamera / el terminali barkod okutma** hem de **arama üzerinden manuel adet girişi** birlikte sunulacaktır.
- **Onaylanan Karar 2 — Sayılmayan Ürünler (Depo Sayım)**: Depo Sayım sırasında hiç sayılmayan ürün ve kolilerin mevcut stoku **değişmeyecektir**.
- **Onaylanan Karar 3 — Taslak Saklama**: Sevkiyat Al ve Depo Sayım oturumları birbirinden bağımsız olarak otomatik taslak olarak saklanır; ekran kapanırsa kaldığı yerden devam edilebilir veya tek tıkla sıfırlanabilir.
- **Onaylanan Karar 4 — Rapor Sunumu**: Sonuçlar önce temiz bir **PDF önizleme** ekranında sunulur; kullanıcı oradan ister sadece inceler, ister **PDF İndir** veya **Excel İndir** seçeneğini kullanır.
- **Varsayılan Optimizasyon — Sade Giriş & Hızlı Kamera**: Giriş ekranı açılışta tüm kataloğu doldurmaz; yalnızca eklenen/sayılan kalemleri ve arama sonuçlarını gösterir. Kamera mobilde üstte kompakt bir alan olarak açılır ve kesintisiz yüksek hızda tarama yapar.

---

### 1. Overview & Core Concept

- **Ne Yapar?**
  - **Sevkiyat Al (Stok Girişi)**: Gelen malı koli koli veya ürün bazlı toplar; onay öncesinde **Mevcut → +Gelen → Yeni Stok** tablosunu gösterir ve onay sonrası gelen adetleri stoka **ekler**.
  - **Depo Sayım (Stok Güncelleme & Fark)**: Depodaki fiili miktarı saydırır; **Eski Stok**, **Yeni Sayım** ve **Fark (`+` Fazla / `-` Eksik / `0` Eşit)** değerlerini net olarak gösterir ve onay sonrası yalnızca sayılan kolileri **yeni değere günceller**.
- **Hedef Kullanıcı**: Telefonda, tablette veya bilgisayarda günlük mal kabul ve sayım yapan depo personeli.
- **Temel Değer**: Hatalı stok güncellemelerini engeller, ortak barkodlu kolilerde doğru ürünü seçtirir (*"Bu hangi ürünün?"*), resmi raporları tek tıkla sunar ve tüm hareketleri işlem geçmişine atomik olarak kaydeder.

---

### 2. User Experience & Visual Design

- **Temel Kullanıcı Akışı (3 Adım)**:
  1. **Adım 1 — Sade Sayım / Giriş**:
     - Üstte tek satır **Barkod Kutusu + Okut + Kamera** düğmesi. Kamera açıldığında üstte kompakt, geniş yatay hedef çerçeveli, **Flaş / Çevir / Kapat** kontrollü tarayıcı görünür.
     - Ortak barkod okutulursa *"Bu hangi ürünün?"* seçim paneli açılır ve sadece seçilen ürünün sayım satırına yazılır.
     - Altında tek satır **Arama Kutusu** ve isteğe bağlı açılan **Not** alanı yer alır.
     - Arama yokken yalnızca **Eklenenler / Sayılanlar** listelenir; arama yapıldığında eşleşen ürünler/koliler anında gelir.
     - **Depo Sayım** satırlarında hızlı **Eşit**, **0**, `- / +` ve satırdan çıkarma kontrolleri bulunur.
  2. **Adım 2 — Gözden Geçir & Raporla**:
     - **Koli Bazlı** ve **Ürün Bazlı** görünüm anahtarı, **Kategori** filtresi ve **Gelenler / Sayılanlar / Fark Olanlar / Tümü** filtreleri bu adımda düzenli bir şeritte yer alır.
     - **PDF Önizle**, **PDF İndir** ve **Excel İndir** butonları ile tam rapor her zaman elinizin altındadır.
     - PDF Önizleme penceresi A4 düzeninde temiz bir belge görünümü sunar; üst çubuğunda **Excel İndir** ve **PDF İndir** butonları yer alır.
  3. **Adım 3 — Kullanıcı Onayı & Tamamlama**:
     - Mevcut silme ekranındaki güvenli onay düzeni korunarak **zorunlu onay kutusu** işaretlenmeden **Onayla ve Stoğa Ekle** / **Onayla ve Stoku Güncelle** butonu aktif olmaz.
     - Onay sonrasında atomik olarak stok ve işlem geçmişi güncellenir, taslak temizlenir ve raporun hâlâ indirilebildiği temiz bir tamamlama ekranı gösterilir.

- **Görsel Kimlik ve Tema**:
  - **Sevkiyat Al** ana vurgusu: zümrüt yeşili (`#059669`).
  - **Depo Sayım** ana vurgusu: mavi (`#2563EB`).
  - Nötr açık zemin, koyu arduvaz üst şerit, tek katmanlı kenarlıklar, tüm sayılarda `tabular-nums / monospace`, en az `44px` mobil dokunma hedefleri.
  - Fark ve durum bilgileri yalnızca renkle değil, her zaman açık işaret ve metinle (`+3 Fazla`, `-2 Eksik`, `0 Eşit`, `Sayılmadı`) belirtilir.

---

### 3. Key Product Decisions & Trade-Offs

- **Karar 1 — Türkçe Karakter Garantili Gerçek PDF ve Metin Korumalı Excel**
  - *Seçilen Yaklaşım*: A4 yatay yüksek çözünürlüklü PDF sayfaları doğrudan istemci tarafında oluşturulur; Excel (`.xlsx`) çıktısında barkod sütunu metin olarak kilitlenir.
  - *Neden*: `ğ, Ğ, ş, Ş, ı, İ, ö, Ö, ü, Ü, ç, Ç` karakterleri tüm cihazlarda kusursuz görünür ve barkodlar Excel'de bilimsel gösterime dönüşmez.

- **Karar 2 — Hızlı ve Kesintisiz Kamera Taraması**
  - *Seçilen Yaklaşım*: Destekleyen tarayıcılarda doğrudan video akışı üzerinden GPU barkod algılama, diğer cihazlarda (iOS Safari dahil) 640px ölçekli geniş yatay odak alanlı hızlı yazılım taraması kullanılır. Tarama işleyicisi kamera yaşam döngüsünden ayrıldığı için her okutmada kamera kapanıp açılmaz.
  - *Neden*: Mobilde art arda hızlı okutma yaparken takılma ve gecikmeyi ortadan kaldırır.

- **Karar 3 — Hafif Hesaplama ve Otomatik Taslak Güvenliği**
  - *Seçilen Yaklaşım*: Giriş ekranında ağır katalog raporu çalıştırılmaz, taslak kaydı kısa gecikmeyle (debounce) yazılır ve kapanışta anında diske aktarılır. Kapalı pencereler bellekte gereksiz hesaplama yapmaz.
  - *Neden*: Büyük ürün listelerinde bile anlık tepki süresi sağlar.

---

### 4. Technical Architecture & Data Strategy

```text
┌──────────────────────────────────────────────────────────────────────┐
│                         Üst Menü (Navbar)                            │
│   Sevkiyat Al (Stok Girişi)     │     Depo Sayım (Stok Güncelleme)   │
│         (Varsa · Taslak)        │           (Varsa · Taslak)         │
└────────────────┬────────────────────────────────┬────────────────────┘
                 └────────────────┬───────────────┘
                                  ▼
┌──────────────────────────────────────────────────────────────────────┐
│              Birleşik Oturum Ekranı (SHIPMENT | COUNT)               │
│  ┌────────────────────────────────────────────────────────────────┐  │
│  │ 1. Sade Giriş: Barkod + Kompakt Kamera + Arama + Eklenen Liste │  │
│  │    • Ortak Barkod Seçici   • Hızlı Özet   • Otomatik Taslak    │  │
│  └──────────────────────────────┬─────────────────────────────────┘  │
│                                 ▼                                    │
│  ┌────────────────────────────────────────────────────────────────┐  │
│  │ 2. Gözden Geçir & Raporla                                      │  │
│  │    • Koli / Ürün Bazlı · Kategori · Fark / Sayılan / Tümü      │  │
│  │    • PDF Önizle (İncele + İndir) · PDF İndir · Excel (.xlsx)   │  │
│  └──────────────────────────────┬─────────────────────────────────┘  │
│                                 ▼                                    │
│  ┌────────────────────────────────────────────────────────────────┐  │
│  │ 3. Onay Kutusu + Atomik Stok ve Geçmiş Kaydı                   │  │
│  └────────────────────────────────────────────────────────────────┘  │
└──────────────────────────────────────────────────────────────────────┘
```

- **Rapor Tek Kaynak Mimarisi**: Ekran tablosu, Excel (`.xlsx`), PDF Önizleme ve indirilen PDF aynı ortak veri üreticisinden beslenir; rakamlar hiçbir zaman çelişmez.
- **Canlı Stok Sapma Koruması**: Depo Sayım sırasında bir kolinin sistemdeki stoku değişirse onay ekranında açık uyarı verilir ve farklar güncel canlı stokla yeniden hesaplanır.
- **Atomik Kayıt**: Onay verildiğinde stok değişiklikleri ve detaylı işlem geçmişi kayıtları (Sevkiyat: `IN`, Depo Sayım: `SET_ADJUST` + eski/yeni/fark + not) tek seferde yerel hafızaya ve buluta yazılır.
