# Eksik Koli Kuralı ve Barkodla Tek Koli Arama Planı

Eksik koli hesabını verdiğiniz kurala göre (en az bir kolide stok varken kolilerin eksik/dengesiz olması, tamamı sıfır olan stoksuz ürünlerin hariç tutulması) hizalamak ve bir koli barkoduyla arama yapıldığında sadece eşleşen koliyi göstermek için hazırlanmıştır.

## Kullanıcı Onayı ve Kesinleşen Kararlar

> [!IMPORTANT]
> Verdiğiniz yanıtlar doğrultusunda kapsam aşağıdaki şekilde kesinleştirilmiştir.

- **Eksik koli dahil edilme kuralı**:
  - Bir ürünün **en az bir kolisi stokta varsa** (`> 0`) **ve** koliler arasında eksik/dengesizlik varsa (örneğin 3 kolili üründe `2-2-0`, `1-0-0` ya da 2 kolili üründe `3-2`, `3-6`), ürün **Eksik Koliler** listesine alınır.
  - **Tüm kolileri `0` olan** (hiç bulunmayan) ürünler **Eksik Koliler** listesine **alınmaz**.
- **Özet kartı ve uyarı bandı tutarlılığı**: Ana ekrandaki **EKSİK KOLİLİ TAKIM** kartı, **Eksik Koliler** sekme sayısı ve **Depoda eksik koli var** uyarı bandı birebir aynı kurala göre sayılır.
- **Koli barkoduyla arama**: Bir koli barkodu arandığında yalnızca o barkodla eşleşen koli gösterilir; yanında **Tüm Kolileri Gör** butonu ile istenirse ürünün diğer kolileri açılabilir.

## 1. Genel Bakış ve Temel Amaç

- **Ne Sağlar**:
  - Hiç stoğu olmayan ürünler eksik koli uyarısını gereksiz kalabalıklaştırmaz; gerçekten yarım/dengesiz kalan takımlar öne çıkar.
  - Eksik ürün kartında ürünün tüm kolileri alt alta listelenir; yalnızca eksik olan koli(ler) net şekilde **Eksik** olarak vurgulanırken diğer koli(ler) açıkça **Tamam** olarak işaretlenir.
  - Belirli bir kolinin barkodunu aradığınızda ekran kalabalığı olmadan sadece o koliye odaklanırsınız; ihtiyaç duyduğunuzda tek tıkla ürünün tüm kolilerini görüntüleyebilirsiniz.

## 2. Kullanıcı Deneyimi ve Görsel Tasarım

### Temel Akışlar

- **Eksik Koliler Görünümü**:
  - Örnek `3` kolili üründe Koli 1 (`2 adet`), Koli 2 (`2 adet`), Koli 3 (`0 adet`):
    - Koli 1 ve Koli 2 → yeşil vurgu ile **Tamam**
    - Koli 3 → kırmızı vurgu ile **Eksik (-2 eksik · Hedef: 2)**
  - Örnek `2` kolili üründe Koli 1 (`3 adet`), Koli 2 (`6 adet`):
    - Koli 1 → kırmızı vurgu ile **Eksik (-3 eksik · Hedef: 6)**
    - Koli 2 → yeşil vurgu ile **Tamam**
  - Örnek tamamı sıfır (`0-0-0`) ürün → **Eksik Koliler** listesinde ve uyarı sayısında **yer almaz**.
- **Barkodla Tek Koli Arama**:
  - Kullanıcı arama kutusuna bir kolinin barkodunu yazar veya okutur.
  - Eğer arama bir ürün adına değil de belirli bir kolinin barkoduna uyuyorsa, ürün kartında (ve Koli Listesi tablosunda) **yalnızca eşleşen koli** gösterilir.
  - Kartın üst kısmında **Eşleşen koli gösteriliyor** bilgisi ve **Tüm Kolileri Gör** butonu bulunur; butona tıklandığında diğer koliler açılır ve buton **Sadece Eşleşen Koli** olarak değişir.
  - Arama bir ürün adına veya kategoriye göre yapıldığında her zamanki gibi tüm koliler görünür.

### Görsel Düzen ve Tema

- Mevcut açık zemin, net kontrastlı renk dili korunur (`rose` = sadece eksik koli, `emerald` = tamam/dengeli koli, `amber` = arama ve vurgu aksiyonları).
- Ürün başlığı, koli sırası (`1/3`, `2/3`, `3/3`), adetler ve barkodlar `tabular-nums` / monospaced hizayla gösterilir.

## 3. Teknik Mimari ve Veri Akışı *(Referans)*

```text
┌─────────────────────────────────────────────────────────────────┐
│                    Hesaplama ve Arama Katmanı                   │
│                                                                 │
│  Ürünler ──► Eksik Koli Kuralı (maxQty > 0 && eksik > 0)       │
│               ├──► EKSİK KOLİLİ TAKIM Kartı Sayısı              │
│               ├──► Uyarı Bandı ve Sekme Sayacı                  │
│               └──► Eksik Koliler Listesi (Tamam / Eksik Ayrı)   │
│                                                                 │
│  Arama   ──► Barkod Eşleşme Tespiti                             │
│               ├──► Eşleşen Koli Barkodu Var ──► Sadece O Koli   │
│               │     └──► "Tüm Kolileri Gör" ile genişlet        │
│               └──► Ürün Adı / Kategori Arama ──► Tüm Koliler    │
└─────────────────────────────────────────────────────────────────┘
```

### Etkileşim ve Durum Eşleşmesi

- **Eksik Koli Kuralı**: `missingPackagesToReachMax.length > 0` koşulu tek başına `maxQty > 0` ve dengesiz stok durumunu yakalar (`0-0-0` otomatik dışarıda kalır). Bu kural depo istatistikleri, arama durumu filtresi, uyarı bandı, sekme sayacı ve Eksik Koliler bölümünün tamamında ortak uygulanır.
- **Barkod Filtreleme Durumu**: Arama metni yalnızca bir kolinin barkoduyla eşleştiğinde (ve ürün adında birebir geçmiyorsa) o ürün için eşleşen koli kimlikleri listeye aktarılır. Kullanıcı **Tüm Kolileri Gör** dediğinde ilgili ürün kartı veya tablo satırı o ürünün tüm kolilerini gösterir; arama metni değiştiğinde seçim sıfırlanır.
- **Mevcut Özelliklerin Korunması**: `Sevke Hazır Ürünler` ekranı, sade üst menü, yalnızca arama yazıldığında sonuç gösterimi ve tam ekran mobil barkod kamerası aynen korunur.
