# Uygulama Genelinde Performans Optimizasyonu ve Barkod Süresi Geri Alma

Bu plan, uygulamanın hiçbir ekranını veya görsel düzenini değiştirmeden yalnızca aynı barkod bekleme süresini 0.6 saniyeden eski değeri olan 1.1 saniyeye geri çeker ve uygulama genelindeki gerçek yavaşlık kaynaklarını arka planda giderir.

## Kullanıcı Onayı ve Kritik Kararlar

> [!IMPORTANT]
> Aşağıdaki tercihler ilk aşamada onaylanmıştır ve tüm teknik kararların temelini oluşturur.

- **Barkod Okuma Süresi:** Sadece aynı barkodun art arda okunması için bekleme süresi `0.6 sn` değerinden eski `1.1 sn` değerine çekilecektir. Diğer kamera hızlandırma ayarları (kare sıklığı, uyarlanabilir zamanlama, hızlı yedek tarama) korunacaktır.
- **Optimizasyon Kapsamı:** Gereksiz yeniden çizim ve hesaplamaların azaltılması, büyük listelerde arka plan çizim yükünün hafifletilmesi (parçalı boyama), yerel depolama ile bulut kayıt işlemlerinin hafifletilmesi ve arama/filtre hızının artırılması birlikte uygulanacaktır.
- **Görsel Koruma:** Mevcut ekran düzeni, kart tasarımları, tablolar ve butonlar değiştirilmeden yalnızca arka planda hızlandırılacaktır (ekrana ek "Daha fazla göster" gibi görsel değişiklikler yapılmayacaktır).

## 1. Genel Bakış ve Temel Amaç

- **Ne Yapar:** Seri barkod okutmada istenmeyen çift kayıtları önlemek için bekleme süresini `1.1 sn` olarak ayarlar; aynı anda ürün arama, eksik/hazır sekmesi geçişleri, hızlı stok +/- dokunuşları ve bulut eşitleme sırasında arayüzde hissedilen donma ve takılmaları azaltır.
- **Hedef Kullanıcı:** Yüzlerce mobilya takımı ve çok sayıda koli barındıran depolarda mobil, tablet ve masaüstü cihazlardan çalışan personel.
- **Temel Kazanım:** Daha kararlı barkod okuma, anında tepki veren arama/filtreleme, akıcı liste kaydırma ve daha az işlemci/ağ tüketimi.

## 2. Kullanıcı Deneyimi ve Görsel Tutarlılık

- **Mevcut Akışlar Korunur:** Arama, Barkod Tara, Sevkiyat Al/Çıkar, Depo Sayım, Eksik Koliler, Sevke Hazır Ürünler, Raporlar ve Excel/PDF çıktılarının tüm görsel yapısı ve işleyişi birebir aynı kalır.
- **Sadece Hissedilen Hız Artar:**
  - Aynı koli barkodu kamerada tutulduğunda artık `1.1 sn` aralıkla okunarak yanlışlıkla çift sayım yapılmasını engeller.
  - Büyük kataloglarda arama yazarken harf gecikmesi yaşanmaz.
  - Çok ürünlü Eksik Koliler, Sevke Hazır ve Arama listelerinde kaydırma sırasında tarayıcı yalnızca görünür alandaki kartları/satırları boyayarak akıcılık sağlar.
  - Peş peşe yapılan +/- stok düzeltmelerinde arayüz beklemeden güncellenir; disk ve bulut yazımları arka planda birleştirilerek gerçekleştirilir.
- **Hata ve Veri Güvenliği:** Sayfa kapatılırken, arka plana alınırken veya sekme değiştirilirken bekleyen yerel/bulut kayıtlar anında tamamlanır; hiçbir stok değişikliği kaybolmaz.

## 3. Temel Kararlar ve Denge Değerlendirmeleri

- **Karar 1: Barkod Bekleme Süresinin Geri Alınması**
  - *Seçilen Yaklaşım:* Aynı barkod tekrar okuma eşiği yalnızca `0.6 sn` → `1.1 sn` olarak değiştirilir; hızlı kare işleme ve tüm 1D/QR format desteği korunur.
  - *Neden:* Kullanıcı yalnızca bekleme süresini eski haline çekmeyi, okuma hızı iyileştirmelerini korumayı tercih etti.
- **Karar 2: Tek Seferde Hesaplama ve Önbellekli Arama İndeksi**
  - *Seçilen Yaklaşım:* Şu anda aynı ürün listesi üzerinde istatistikler, Eksik Koliler, Sevke Hazır ürünler ve arama sonuçları için ayrı ayrı tekrarlanan takım/eksik koli hesaplamaları tek bir geçişte üretilen merkezi bir özet önbellekte toplanır. Arama için de ürün ve koli metinlerinin küçük harfe çevrilmiş halleri ürünler değiştiğinde yalnızca bir kez hazırlanır.
  - *Neden:* Yüzlerce ürün varken her tuş vuruşunda veya stok güncellemesinde aynı hesaplamaların 4–5 kez tekrarlanmasını ve her aramada tüm metinlerin yeniden dönüştürülmesini önler.
  - *Elenen Alternatif:* Her bileşenin kendi içinde bağımsız hesaplama yapmaya devam etmesi işlemciyi gereksiz yoruyordu.
- **Karar 3: Görünümü Bozmadan Parçalı Liste Akıcılığı**
  - *Seçilen Yaklaşım:* Mevcut tüm öğeler ekranda kalır; ancak arama kartları, Eksik Koliler ve Sevke Hazır kartları için tarayıcının yerleşik ekran-dışı çizim atlama özelliği (CSS `content-visibility: auto` ve boyut tahmini) ile liste akıcılığı sağlanır. Ayrıca her kart için her çizimde yeni fonksiyon oluşturulması engellenerek sabit geri çağrılar kullanılır.
  - *Neden:* Kullanıcının "Mevcut görünümü koru, sadece arkaplanda hızlandır" tercihine tam uyum sağlar ve ekrandan hiçbir veri gizlemeden kaydırma/ilk çizim yükünü düşürür.
  - *Elenen Alternatif:* Manuel sayfalama veya "Daha fazla göster" düğmesi eklemek arayüzü değiştireceği için elendi.
- **Karar 4: Hafifletilmiş Yerel Depolama ve Bulut Eşitleme**
  - *Seçilen Yaklaşım:* Hızlı art arda gelen stok değişikliklerinde arayüz belleği anında güncellenir; yerel depolama yazımı kısa bir birleştirme gecikmesiyle, bulut gönderimi ise daha uzun bir nefes payıyla tek seferde gönderilir. Ayrıca buluttan gelen anlık güncellemelerde son güncelleme zamanı ve kısa sürüm imzası karşılaştırılarak pahalı tam metin karşılaştırması çoğu durumda tamamen atlanır.
  - *Neden:* Seri +/- basışlarında veya hızlı taramalarda her tekil hareketin tüm ürün ve kayıt dizisini diske yazıp buluta yüklemesi ana iş parçacığını ve ağ kotasını kilitliyordu.
  - *Güvenlik Önlemi:* Sekme gizlendiğinde (`visibilitychange`) veya sayfa kapanırken (`pagehide`) bekleyen kayıtlar zorunlu olarak hemen diske ve buluta iletilir.

## 4. Teknik Mimari ve Veri Akışı

```text
┌──────────────────────────────────────────────────────────────────────┐
│                         Kamera / Barkod Akışı                        │
│   Hızlı 1D/QR Okuma (Mevcut) + 1.1 sn Tekrar Okuma Bekleme Eşiği     │
└──────────────────────────────────┬───────────────────────────────────┘
                                   ▼
┌──────────────────────────────────────────────────────────────────────┐
│                     Bellekteki Durum ve Hesaplama                    │
│                                                                      │
│   Ürün Listesi ──► Tek Geçişli Takım/Durum Önbelleği (Map)           │
│        │                 ├──► Depo Özet İstatistikleri               │
│        │                 ├──► Eksik Koliler Grupları                 │
│        │                 ├──► Sevke Hazır Grupları                   │
│        │                 └──► Kart Bileşenleri (Yeniden Hesaplamaz)  │
│        │                                                             │
│        └──► Önbellekli Arama İndeksi (Küçük Harf + Barkod Dizisi)    │
│                          └──► Gecikmeli Arama ve Kategori/Durum Süzme│
│                                                                      │
│   Sabit Geri Çağrılar ──► Memoize Ürün Kartları (Gereksiz Çizim Yok) │
│   Tarayıcı Görünür Alan Çizimi ──► Ekran Dışı Kartlar Ertelenir      │
└──────────────────────────────────┬───────────────────────────────────┘
                                   ▼
┌──────────────────────────────────────────────────────────────────────┐
│                Birleştirilmiş Kayıt ve Eşitleme Katmanı              │
│                                                                      │
│   Stok Değişikliği ──► Arayüz Anında Güncellenir                     │
│                    ├──► Yerel Depolama (Kısa Gecikmeli Yazım)        │
│                    ├──► Bulut Eşitleme (Birleştirilmiş Tek Gönderim) │
│                    └──► Sayfa Gizleme/Kapanmada Anında Kayıt         │
│                                                                      │
│   Bulut Dinleyici ──► Hızlı İmza / Zaman Damgası Kontrolü            │
│                        (Gereksiz Tam Veri Karşılaştırması Atlanır)   │
└──────────────────────────────────────────────────────────────────────┘
```

### Veri ve Etkileşim Eşleştirmesi

- **Tek Geçişli Durum Haritası:** Ürünler güncellendiğinde her ürün için tam takım sayısı, toplam fiziki koli adedi, en yüksek koli miktarı ve eksik koli bilgisi tek bir döngüde hesaplanıp kimlik bazlı bir haritada saklanır. Özet şeridi, Eksik Koliler sekmesi, Sevke Hazır sekmesi, tablo görünümleri ve tekil ürün kartları bu hazır sonucu doğrudan okur.
- **Arama İndeksi:** Ürünler değiştiğinde her ürün için birleştirilmiş küçük harf arama metni (ürün adı, kod, kategori, konum, koli adları) ve normalize edilmiş barkod listesi tek seferde oluşturulur. Kullanıcı yazı yazdığında yalnızca basit metin eşleştirmesi ve hazır durum haritası üzerinden filtreleme yapılır.
- **Kart Bazlı Çizim Koruması:** Ürün kartlarına gönderilen düzenleme, silme, stok açma, hızlı +/- ve tüm kolileri gösterme işlevleri sabit referanslara alınır; böylece bir üründe veya üst ekranda değişiklik olduğunda etkilenmeyen diğer ürün kartları yeniden çizilmez.
- **Arka Plan Çizim Yükü:** Arama sonuçlarındaki kartlar ile Eksik Koliler ve Sevke Hazır ekranındaki ürün grupları, görsel boyutları ve boşlukları bozulmadan tarayıcının görünmeyen bölümleri erteleme desteğiyle daha akıcı kaydırılır.
- **Kayıt Kuyruğu ve Güvenli Kapanış:** Yerel depolama yazımı kısa bir gecikmeyle (örn. `~150 ms`), bulut eşitleme ise peş peşe işlemleri tek pakete indirgeyecek bir gecikmeyle (örn. `~800 ms`) çalıştırılır. `pagehide` ve `visibilitychange` olaylarında bekleyen her kayıt derhal boşaltılır. Buluttan gelen anlık verilerde son gönderilen/alınan güncelleme zaman damgası eşleşiyorsa pahalı tam veri karşılaştırması yapılmaz.
