# Ortak Barkod Ürün Seçim Penceresi Düzeltmesi

**Sevkiyat Al**, **Sevkiyat Çıkar** ve **Depo Sayım** ekranlarında ortak bir barkod okutulduğunda üst sabit alana sıkışıp aşağı inmeyen **"Bu hangi ürünün?"** seçim bölümünü, ekranın ortasında açılan ve rahatça kaydırılabilen bağımsız bir pencereye taşıyoruz.

---

## Kullanıcı Kararları ve Kapsam

> [!IMPORTANT]
> Onaylanan tercihlerinize göre yalnızca aşağıdaki kapsam uygulanacaktır.

- **Onaylanan Karar 1 (Sunum Şekli):** Ortak barkod eşleşmeleri ekranın ortasında açılan, sabit başlıklı ve iç listesi serbestçe kaydırılabilen bağımsız bir pencere olarak açılacaktır.
- **Onaylanan Karar 2 (Kapsam):** Bu değişiklik yalnızca **Sevkiyat Al**, **Sevkiyat Çıkar** ve **Depo Sayım** ekranlarında uygulanacaktır; **Hızlı Barkod Okut** ekranına dokunulmayacaktır.

---

## 1. Sorunun Nedeni ve Sağlanan İyileştirme

- **Mevcut Sorun:** Ortak barkod seçim kartı kamera ve arama çubuğunun bulunduğu sabit üst şeridin içinde açıldığı için çok sayıda eşleşen ürün olduğunda pencere dışına taşıyor ve kaydırılamıyordu; özellikle mobilde kamera açıkken alt sıradaki ürünlere ulaşılamıyordu.
- **Çözüm:** Seçim listesi üst alandan tamamen çıkarılarak ekranın ortasında açılan `max-h` sınırlı bir seçim penceresine taşınır. Başlık ve **Vazgeç** düğmesi sabit kalır; ürün listesi telefon, tablet ve masaüstünde dokunmatik/fare ile pürüzsüzce aşağı yukarı kaydırılır.
- **Yanlış Okuma Koruması:** Seçim penceresi açıkken kamera arka planda başka bir barkod okursa mevcut seçim ekranını ezmeden bekler; kullanıcı ürün seçtiğinde veya pencereyi kapattığında tarama kaldığı yerden devam eder.

---

## 2. Kullanıcı Deneyimi ve Görsel Tasarım

### Kullanıcı Akışı
1. Kullanıcı **Sevkiyat Al**, **Sevkiyat Çıkar** veya **Depo Sayım** ekranında kamera veya barkod okuyucuyla birden fazla ürüne ait ortak bir barkod okutur.
2. Arka plan hafif karartılır ve ekranın ortasında **"Bu hangi ürünün?"** penceresi açılır.
3. Üst bölümde barkod numarası, toplam eşleşen ürün sayısı ve kapatma (`X`) düğmesi sabit görünür.
4. Orta bölümdeki ürün listesi tek eksende kaydırılır; her satırda ürün adı, koli sırası (`Koli X/Y`), mevcut stok ve varsa bu oturumda eklenen/sayılan adet net ve yan yana (`tabular-nums`) yer alır.
5. Kullanıcı bir ürüne dokunduğunda işlem ilgili ürüne işlenir, pencere kapanır ve odak yeniden taramaya döner.
6. Dış alana dokunma, `ESC` tuşu veya alttaki **Vazgeç** düğmesi ile seçim iptal edilebilir.

### Görsel Düzen
- **Duyarlı Boyutlandırma:** Mobilde kenarlardan rahat boşluklu (`max-w-lg`, en fazla ekran yüksekliğinin `%85`'i); tablet ve masaüstünde dengeli ortalanmış tek sütun/iki sütunlu temiz satır listesi.
- **Tek Kaydırma Alanı:** İç içe kaydırma kullanılmaz; yalnızca ürün listesi alanı kayar (`overscroll-contain`), böylece mobilde dokunmatik kaydırma takılmaz.
- **Tutarlı Renk Vurgusu:** Aktif oturum moduna uygun vurgu rengi kullanılır (Sevkiyat Al: zümrüt yeşili, Sevkiyat Çıkar: gül kırmızısı, Depo Sayım: mavi).

---

## 3. Önemli Kararlar ve Gerekçeler

- **Bağımsız Ortalanmış Pencere**
  - *Seçilen Yaklaşım:* Sabit üst kontrol şeridi yerine üst katmanda açılan ortalanmış seçim penceresi.
  - *Neden:* Kamera görüntüsü ve arama çubuğu açıkken bile kullanılabilir ekran yüksekliğinin tamamını ürün seçimine ayırır; tüm ekran boyutlarında en alttaki ürünlere kesin erişim sağlar.
- **Kamera Çakışmasını Önleme**
  - *Seçilen Yaklaşım:* Seçim penceresi açıkken yeni kamera okumalarının geçici olarak yok sayılması.
  - *Neden:* Kullanıcı listeden doğru ürünü kaydırıp seçerken kameranın başka bir koliyi algılayıp listeyi kapatmasını önler.

---

## 4. Teknik Akış Diyagramı

```text
Barkod Okutma (Kamera / Lazer / Manuel)
                 │
                 ▼
      Birden fazla ürün eşleşti mi?
         ├── Hayır ──► Doğrudan ilgili koliye uygula
         └── Evet  ──► Kamera okumalarını geçici beklet
                            │
                            ▼
              ┌───────────────────────────────┐
              │   Ortalanmış Seçim Penceresi  │
              │  • Sabit üst başlık & barkod  │
              │  • Kaydırılabilir ürün listesi│
              │    (ad, koli, stok, mevcut)   │
              │  • Sabit Vazgeç / kapatma     │
              └───────────────┬───────────────┘
                              │
                Seçim yapıldı / İptal edildi
                              │
                              ▼
             Pencere kapanır, işlem uygulanır
             ve barkod okumaya devam edilir
```

### Doğrulama Kapsamı
- Çok sayıda eşleşen ürün olduğunda pencere içinde en üstten en alta kaydırma ve seçim akışı.
- Kamera açıkken ortak barkod okutup seçim sırasında başka barkodun pencereyi bozmaması.
- `ESC`, dışarı tıklama ve **Vazgeç** ile iptal akışları.
- Derleme ve tip kontrolü (`compile_applet` ve `lint_applet`).
