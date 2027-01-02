# Depo Sayım Sonrası Geçmiş Stokla Kıyaslama ve Mutabakat Planı

Bu plan, **Depo Sayım** oturumunda sayım tamamlandıktan sonra **Geçmiş Stokla Kıyasla** ekranına tüm depoyu kapsayan tam bir eski/yeni stok kıyaslaması, iki net mutabakat seçeneği ve sayılmayan ürünler için görünür uyarı ve filtre desteği ekler.

---

## Kullanıcı Onayları ve Kritik Kararlar

> [!IMPORTANT]
> Aşağıdaki kararlar kullanıcı yanıtlarıyla netleştirilmiştir ve uygulama sırasında birebir korunacaktır:

- **Sayım Sonrası İki Seçenek:** Karşılaştırma ekranında yalnızca iki temel işlem seçeneği sunulacaktır:
  1. **Sayılanları Güncelle (Sayılmayanları Koru):** Yalnızca bu oturumda sayımı girilen kolilerin stoku yeni sayım adedine güncellenir; sayılmayan eski stoklar mevcut hâliyle korunur.
  2. **Tam Sayım: Sayılanları Güncelle, Sayılmayanları Sıfırla (0 Yap):** Sayılan koliler yeni sayım adedini alırken, bu sayımda hiç okutulmayan/girilmeyen tüm mevcut kolilerin stoku **0** olarak güncellenir (ürün kartları katalogdan silinmez, her stok değişimi işlem geçmişine kaydedilir).
- **Varsayılan Kıyas Tablosu:** **Geçmiş Stokla Kıyasla** ekranı açıldığında varsayılan olarak **Tümü** görünümü açılır; hem sayılan hem de sayılmayan tüm ürün ve koliler listelenir, her satır için **Eski Stok**, **Yeni / Şimdiki Stok** ve **Fark (+/−)** değerleri yan yana gösterilir.
- **Özet, Filtre ve Kıyas Uyarısı:** Sayım özet şeridine **Sayılmayan** koli sayısı eklenir; filtre çubuğuna **Sayılmayanlar** sekmesi eklenir; seçilen işleme göre stokta yapılacak etkiyi net anlatan dinamik bir **Kıyas Uyarısı** kutusu gösterilir.

---

## 1. Genel Bakış ve Temel Kavram

- **Ne Yapar:** Depoda fiziksel sayım yapıldıktan sonra kullanıcıya elindeki sayım listesini sistemdeki önceki stoklarla tek ekranda kıyaslama imkânı verir. Kullanıcı ister kısmi sayım mantığıyla yalnızca sayılan rafları günceller, ister tam sayım mantığıyla sayımda çıkmayan eski stokları tek onayda sıfırlar.
- **Kimler Kullanır:** Depo sorumluları ve stok sayımı yapan ekip üyeleri (hem mobil cihazda kamera/barkodla hem masaüstünde toplu kontrol sırasında).
- **Sağladığı Değer:** Eski stokların yanlışlıkla unutulmasını veya gerçekte sıfırlanmış ürünlerin sistemde hâlâ var görünmesini önler; onay öncesinde net sayısal farkı, takım (set) etkisini ve sıfırlanacak koli sayısını açıkça gösterir.

---

## 2. Kullanıcı Deneyimi ve Görsel Tasarım

### Temel Kullanıcı Akışı
1. **Sayım Girişi:** Kullanıcı barkod okutarak, kamera ile tarayarak veya arama kutusundan koli ekleyerek yeni sayım adetlerini girer. Sayım alt çubuğundaki ana devam düğmesi **"Geçmiş Stokla Kıyasla"** olarak adlandırılır.
2. **Geçmiş Stokla Kıyasla (Varsayılan Tümü Görünümü):** Ekran açıldığında sayım boyunca tüm depodaki ürünler **Eski**, **Yeni Sayım** ve **Fark** sütunlarıyla listelenir.
3. **Mutabakat Seçeneği Belirleme:** Tablonun hemen üstündeki iki seçenekli seçiciden kullanıcı şu iki moddan birini seçer:
   - **Sayılanları Güncelle (Sayılmayanları Koru)** *(güvenli başlangıç modu)*
   - **Tam Sayım: Sayılmayanları Sıfırla (0 Yap)**
4. **Anlık Özet ve Kıyas Uyarısı:** Seçim değiştirildiği anda özet şeridi, tablo değerleri ve kıyas uyarısı canlı güncellenir:
   - **Sayılmayanları Koru** seçiliyse sayılmayan satırlar kendi eski stok değerini korur (`Fark: 0`, durum: `Sayılmadı`). Uyarı kutusu sayılmayan kolilerin mevcut stokunun korunacağını belirtir.
   - **Sayılmayanları Sıfırla** seçiliyse eski stoku `0`’dan büyük olan sayılmayan satırlar canlı olarak `Yeni Sayım: 0`, `Fark: −Eski Stok` ve `Sıfırlanacak` durumunda gösterilir; kıyas uyarısı kaç sayılmayan kolinin ve toplam kaç adet stokun `0`’a çekileceğini vurgular.
5. **Filtreleme ve Raporlama:** Kullanıcı **Tümü**, **Sayılanlar**, **Sayılmayanlar** ve **Fark Olanlar** sekmeleri ile **Koli Bazlı / Ürün Bazlı** görünümler arasında geçiş yapabilir; aynı mutabakat hesaplamaları **PDF Önizle**, **PDF İndir** ve **Excel İndir** çıktılarına birebir yansır.
6. **Güvenli Onay:** Alt onay kutusundaki açıklama metni seçili mutabakat moduna göre güncellenir; onay verilmeden stoklar değiştirilmez.

### Görsel Kimlik ve Tasarım Kuralları
- **Estetik Duruş:** Mevcut sade, yüksek kontrastlı operasyonel depo arayüzü korunur; açık zemin (`#FFFFFF` / `#F8FAFC`), koyu arduvaz tipografi (`#0F172A`) ve tek ana eylem vurgusu (`#2563EB`) kullanılır.
- **Sayısal Okunabilirlik:** Tüm **Eski**, **Yeni Sayım**, **Fark**, **Takım (E→Y)** ve özet sayaçları hizalı sabit genişlikli rakamlarla (`tabular-nums`) gösterilir; artı farklar zümrüt yeşili, eksi/sıfırlanacak farklar kırmızı/turuncu tonlarla ve açık durum metinleriyle eşleştirilir.
- **Temiz Kart ve Uyarı Dili:** Kıyas uyarısı ve mod seçici kalın sol şeritler olmadan ince tam kenarlık ve hafif arka plan tonlamasıyla ayrılır; statik bilgilerde kapsül/rozet yığını yerine sade ayraçlı metin kullanılır.
- **Mobil ve Masaüstü Uyum:** Mobilde en az 44px dokunma yüksekliğine sahip butonlar, yatay kaydırılabilir karşılaştırma tablosu ve tek satırda kırılmayan filtre sekmeleri korunur.

---

## 3. Temel Ürün Kararları ve Ödünleşimler

- **Katalogdan Ürün Silmek Yerine Stok Sıfırlama:**
  - *Seçilen Yaklaşım:* Sayılmayan ürün veya koliler katalogdan kalıcı olarak silinmez, yalnızca stoku **0** yapılır.
  - *Neden:* Ürün ve barkod tanımlarının silinmesi geçmiş işlem kayıtlarını koparır ve aynı ürün tekrar depoya geldiğinde yeniden kart açma yükü doğurur. Stok sıfırlama hem temiz devir sağlar hem geri izlenebilirliği korur.
- **Güvenli Varsayılan Seçenek (Sayılmayanları Koru):**
  - *Seçilen Yaklaşım:* Karşılaştırma ekranı ilk açıldığında **Sayılanları Güncelle (Sayılmayanları Koru)** seçili gelir; tam sıfırlama kullanıcının bilinçli seçimi ve onay kutusu ile uygulanır.
  - *Neden:* Tek bir ürünün raf sayımı yapılırken kullanıcının diğer tüm depo stoklarını yanlışlıkla sıfırlamasını engeller.
- **Tek Hesaplama Kaynağı (Tablo, Önizleme, PDF ve Excel Uyumu):**
  - *Seçilen Yaklaşım:* Ekrandaki özet şeridi, koli/ürün tabloları, PDF önizleme, PDF indirme, Excel indirme ve stok onay işlemi aynı mutabakat kuralını kullanır.
  - *Neden:* Ekranda görülen farklar ile indirilen rapordaki veya stoğa işlenen değerlerin birbirinden sapmasını tamamen engeller.

---

## 4. Sistem Mimarisi ve Veri Akışı

```text
┌────────────────────────────────────────────────────────────────────────────┐
│                           DEPO SAYIM OTURUMU                               │
│                                                                            │
│  [1. Sayım Girişi] ──(En az 1 sayım girildi veya tam sıfırlama hazır)──▶  │
│        │                                                                   │
│        ▼  "Geçmiş Stokla Kıyasla"                                          │
│  [2. Kıyas & Mutabakat Ekranı]                                             │
│   ├── Mutabakat Seçeneği (Oturum Taslağında Saklanır)                       │
│   │     ├── (A) Sayılanları Güncelle, Sayılmayanları Koru                  │
│   │     └── (B) Tam Sayım: Sayılmayanları Sıfırla (0 Yap)                  │
│   ├── Dinamik Kıyas Uyarısı (Etki Özeti & Sıfırlanacak Stok Uyarısı)       │
│   ├── 6'lı Özet Şeridi: Sayılan | Sayılmayan | Fazla | Eksik | Eşit | Net │
│   ├── Görünüm & Filtre: [Koli / Ürün] · [Tümü | Sayılanlar | Sayılmayanlar │
│   │                      | Fark Olanlar]  (Varsayılan: Tümü)               │
│   ├── Kıyas Tablosu: Eski Stok │ Yeni Sayım │ Fark (+/−) │ Durum           │
│   └── Çıktılar: PDF Önizle · PDF İndir · Excel İndir (Seçili Modla Birebir)│
│        │                                                                   │
│        ▼  "Onayla ve Stoku Güncelle"                                       │
│  [3. Kalıcı Stok Güncelleme & Tarihçe Kaydı]                               │
│   ├── Sayılan koliler ──▶ Yeni sayım adedine güncellenir + loglanır        │
│   ├── Mod (A) ise sayılmayanlar ──▶ Değişmez                               │
│   └── Mod (B) ise eski stoku > 0 olan sayılmayanlar ──▶ 0 yapılır + loglanır│
└────────────────────────────────────────────────────────────────────────────┘
```

### Durum ve Etkileşim Eşleşmesi
- **Oturum Taslağı:** Sayım notu ve sayım girişlerinin yanında seçilen mutabakat modu da tarayıcı taslağında saklanır; oturum kapatılıp tekrar açıldığında kullanıcı kaldığı seçenekle devam eder.
- **Sayılmayanlar Hesaplaması:**
  - *Sayılanları Koru* modunda: Sayılmayan kolide `Yeni = Eski`, `Fark = 0`, `Durum = Sayılmadı`.
  - *Sayılmayanları Sıfırla* modunda: Eski stoku `> 0` olan sayılmayan kolide `Yeni = 0`, `Fark = −Eski`, `Durum = Sıfırlanacak`; eski stoku zaten `0` olan sayılmayan kolide `Yeni = 0`, `Fark = 0`, `Durum = Sayılmadı`. Ürün bazlı satırlarda toplam stok, takım (set) sayısı ve ürün farkı bu gerçek sonuçlara göre hesaplanır.
- **Sevkiyat Akışlarının Korunması:** **Sevkiyat Al** ve **Sevkiyat Çıkar** oturumlarının kendi filtreleri, uyarıları ve onay akışları değiştirilmez; yeni kıyaslama ve sıfırlama seçenekleri yalnızca **Depo Sayım** modunda devreye girer.
