# Barkod Okuma ve Uygulama Geneli Hızlandırma Planı

Kamera ile barkod okuma hızını belirgin şekilde artırıyor, arama ve oturum listelerindeki gereksiz yeniden çizimleri ortadan kaldırıyor ve ağır modülleri yalnızca gerektiğinde yükleyerek uygulamanın ilk açılışını hızlandırıyoruz.

---

## Kullanıcı Kararları ve Kapsam

> [!IMPORTANT]
> İlk aşamada onayladığınız üç tercih planın tamamına uygulanacaktır.

- **Onaylanan Karar 1 (Seri Okuma Aralığı):** Aynı barkod arka arkaya okutulurken bekleme süresi `1.1 sn` yerine **`0.6 sn`** olarak ayarlanacaktır (aynı koliden birden fazla adet okuturken çok daha seri tepki).
- **Onaylanan Karar 2 (Optimizasyon Odağı):** İyileştirmeler **kamera barkod okuyucu**, **liste/arama akıcılığı** ve **ilk açılış hızı** olmak üzere üç alanda birden uygulanacaktır.
- **Onaylanan Karar 3 (Barkod Formatları):** Tüm yaygın **1D koli barkodları** ve **QR kodlar** desteklenmeye devam edecek; tarama sırası ve görüntü işleme bu formatlarda maksimum hıza ayarlanacaktır.

---

## 1. Tespit Edilen Yavaşlık Kaynakları

1. **Kamera Tarama Motoru:**
   - Aynı barkod için `1.1 sn` bekleme süresi seri okutmayı yavaşlatıyordu.
   - Destekli tarayıcılarda donanım hızlandırmalı okuyucu barkodu kaçırdığında yedek tarayıcı **10 karede bir** devreye giriyordu; bu da eğik veya parlayan etiketlerde gecikmeye yol açıyordu.
   - Donanım okuyucusuz cihazlarda (ör. iOS Safari) her karede yapay bekleme (`setTimeout` + `requestAnimationFrame`), geniş görüntü alanı ve sık yapılan ağır tam-ekran gölgeleme taraması işlemciyi yoruyordu.
   - Kamera akışı başlatılırken hedef kare hızı (`30 fps`) belirtilmiyordu ve fotoğraf taramasında algılayıcı her seferinde yeniden oluşturuluyordu.
2. **Liste ve Oturum Akıcılığı:**
   - *Sevkiyat Al / Çıkar / Depo Sayım* ekranlarında her `+` dokunuşu veya barkod okutması sonrası taslak kaydı ana ekranı da yeniden çiziyordu (taslak durumu değişmemiş olsa bile).
   - Ana ekrandaki arama kutusuna her harf yazıldığında tüm ürün ve koli listesi anlık yeniden taranıyordu.
   - Ürün kartları ve koli satırları gereksiz yere baştan çiziliyordu.
3. **İlk Açılış Ağırlığı:**
   - Excel dışa/içe aktarma, PDF oluşturma, barkod yazdırma, kategori/silme yönetimi ve rapor pencereleri açılışta hep birlikte yükleniyordu; bu da özellikle mobilde ilk açılış süresini uzatıyordu.

---

## 2. Yapılacak Hızlandırma ve Optimizasyonlar

### A. Kamera ve Barkod Motoru
- **Seri Okuma Hızı:** Tekrar okuma eşiği `1100 ms` → **`600 ms`** değerine indirilir (kamera açılışında da `frameRate: { ideal: 30 }` ve hızlı odaklama istenir).
- **Daha Çabuk Yedek Tarama:** Donanım hızlandırmalı okuyucu olan cihazlarda yedek tarama **10 karede bir yerine 5 karede bir** daha hafif orta şerit (ROI) üzerinde çalışır; böylece açılı/parlak etiketler yarı sürede yakalanır.
- **Akıcı Kare Döngüsü:** Donanım okuyucusuz cihazlarda `setTimeout` beklemesi yalnızca uzun süren karelerden sonra devreye alınır; işlem hızlı biterse doğrudan bir sonraki karede taranır.
- **Odaklı Tarama Alanı:** Orta tarama şeridi yatay 1D barkod ve QR kodlara uygun orana çekilip genişlik üst sınırı optimize edilir (`520 px`); hızlı histogram taraması her karede, ağır ışık dengeleme taraması ise daha seyrek çalıştırılır. Tam kare kenar kontrolü sıklığı dengelenerek telefonlarda ısınma ve takılma azaltılır.
- **Önbellekli Algılayıcı ve Hızlı Fotoğraf Tarama:** Fotoğraftan barkod okuturken donanım algılayıcısı bir kez oluşturulup tekrar kullanılır; böylece ardışık fotoğraf okumaları hızlanır.
- **Akıllı Kamera Modu:** Kamera açıldığında ortak barkod seçim penceresi veya eşleşmeyen barkod uyarısı açıksa gereksiz arka plan barkod eşleştirmeleri yapılmaz.

### B. Liste, Arama ve Oturum Akıcılığı
- **Ana Ekranı Koruyan Taslak Güncellemesi:** Oturum ekranında taslak bayrağı (taslak var/yok) gerçekten değişmedikçe ana ekran yeniden çizilmez; barkod okutma ve adet artırıp azaltma anında tepki verir.
- **Gecikmesiz Arama:** Ana ekran ve oturum aramalarında `useDeferredValue` kullanılarak yazı yazma akıcılığı korunurken büyük listeler arayüzü kilitlemeden filtrelenir.
- **Kart Önbellekleme (`React.memo`):** Ürün kartları ve ortak durum hesaplamaları yalnızca ilgili ürünün verisi değiştiğinde yeniden çizilir.
- **Oturum İçi Tek Seferlik Hesap:** Ortak barkod haritası ve ürün başlangıç stok tabloları gereksiz tekrar hesaplanmadan tutulur.

### C. İlk Açılış ve Paket Boyutu Optimizasyonu
- **İhtiyaç Anında Yükleme (Lazy Loading):** Yalnızca kullanıcı tıkladığında açılan ağır pencereler (*Dışa Aktar*, *Excel İçeri Aktar*, *Barkod Yazdır*, *Stok Durum Raporu*, *Stok Geçmişi*, *Kategori Yönetimi*, *Silme Yönetimi*, *Sevkiyat/Sayım Oturumu*, *Hızlı Barkod Okut*) ana açılış paketinden ayrılır ve açıldığında anında yüklenir.
- **Derleme Paket Bölümleme:** Büyük kütüphaneler (Excel, PDF, barkod motoru, veritabanı) ayrı önbelleklenebilir parçalara bölünür; güncelleme sonrası bile tarayıcı değişmeyen kütüphaneleri yeniden indirmez.

---

## 3. Mimari Akış

```text
İlk Açılış (Hafif Ana Paket)
  ├── Ana Ekran + Özet Şeridi + Arama (useDeferredValue + memo kartlar)
  └── İhtiyaç Anında Yüklenen Modüller (React.lazy + Suspense)
        ├── Kamera Tarama ──► Donanım Hızlı Yol (600ms seri okuma)
        │                        └── Kaçarsa 5 karede bir hızlı ROI yedek
        ├── Excel / CSV Araçları (yalnızca açılınca yüklenir)
        └── PDF / Yazdırma Araçları (yalnızca açılınca yüklenir)
```

---

## 4. Önemli Kararlar ve Gerekçeler

- **600ms Seri Okuma + Farklı Barkodda Sıfır Bekleme**
  - *Neden:* Aynı koliden hızlıca 3–4 adet okutmak akıcı olur; farklı koliler okutulduğunda ise zaten hiç bekleme uygulanmaz.
- **Tüm Yaygın 1D ve QR Formatlarını Koruyarak ROI Optimizasyonu**
  - *Neden:* Kullanıcı QR ve tüm 1D barkodları kullandığı için format eksiltmeden, taranan piksel alanını ve yedek tarama sıklığını iyileştirerek güvenli hız artışı elde edilir.
- **Ağır Modüllerin Sonradan Yüklenmesi**
  - *Neden:* Mobilde açılışta Excel ve PDF kütüphanelerinin indirilip çalıştırılmasına gerek kalmaz; kullanıcı rapor veya dışa aktarma açtığında yüklenir ve tarayıcı önbelleğinde kalır.

### Doğrulama Kapsamı
- Kamera tarama motorunun mevcut tüm yaygın 1D + QR formatlarıyla `600 ms` tekrar aralığında çalışması.
- Oturum ekranında barkod okutma ve adet değişimlerinde ana ekranın gereksiz yeniden çizilmemesi.
- Derleme (`compile_applet`) ve tip kontrolü (`lint_applet`) ile tüm lazy-load ve paket bölme yapılandırmasının hatasız doğrulanması.
