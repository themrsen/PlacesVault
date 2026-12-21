# Katkı rehberi

PlacesVault’a hata bildirimi, öneri ya da kod ile katkı verebilirsin. Bu sayfa kodla çalışacaklar için.

## Hata, fikir ve soru

Hata bulduysan GitHub’da bir [konu (issue)](https://github.com/themrsen/PlacesVault/issues/new/choose) aç. Ne yaptığını, ne beklediğini ve ne olduğunu yaz; PlacesVault sürümünü (`chrome://extensions` sayfasında görünür) ve Chrome sürümünü ekle.

Yeni bir özellik fikrini [Tartışmalar’daki Fikirler](https://github.com/themrsen/PlacesVault/discussions/categories/fikirler) bölümüne yaz; orada başkaları oy verip yorum yapabilir. Yapılmasına karar verilen fikir bir konuya dönüşür ve [yol haritasına](docs/ROADMAP.md) girer. Kurulum ve kullanım soruları [Sorular](https://github.com/themrsen/PlacesVault/discussions/categories/sorular) bölümüne.

Konulara ve tartışmalara kendi yer listelerini, yedeklerini, Takeout dosyalarını ya da adresini gösteren ekran görüntülerini ekleme; hepsi herkese açık. Bir örnek gerekiyorsa uydurma yer adları kullan.

Güvenlik açıkları için konu açma; [SECURITY.md](SECURITY.md)’deki yolu kullan.

## Klasörler

- `extension/`: Chrome eklentisi: eklenti penceresi, arka plan işçisi, sağ tık menüsü ve Haritalar listesini okuyan kod.
- `src/`: Arşiv sayfasının arayüzü ve veri işlemleri. Eklenti ve tek dosyalık `PlacesVault.html` aynı kaynağı kullanır.
- `tools/`: Derleme, ülke sınırları, kategori ölçümü ve Google Data Portability pilotu.
- `test/`: Testler ve uydurma yerlerden oluşan örnek veriler.
- `vendor/maplibre-gl/`: Değiştirilmemiş MapLibre GL JS dosyaları.
- `vendor/qrcode-generator/`: QR Code Generator for JavaScript 2.0.4 (MIT). Kaynak [js2.0.4 etiketi](https://github.com/kazuhikoarase/qrcode-generator/tree/js2.0.4) altındaki `js/dist/qrcode.mjs` ve lisans dosyası. Tek dosyalık derleme kodu ve lisansı içine alır.
- `docs/`: Kullanım kılavuzu, gizlilik politikası ve yol haritası.

## Derleme

`extension/archive.html` ve `PlacesVault.html`, `src/` içindeki dosyalardan oluşturulur; bu iki dosyayı elle düzenleme.

```bash
node tools/build.mjs          # iki dosyayı yeniden oluşturur
node tools/build.mjs --check  # dosyaların kaynakla eşleştiğini kontrol eder
```

Eklentiyi denemek için Chrome’da `chrome://extensions` sayfasından repo klasörünü yükle ve her derlemeden sonra yeniden yükle.

## Testler

Node.js 22.22.2 veya üzeri bir 22.x, 24.15 veya üzeri bir 24.x ya da 26 ve üzeri bir sürüm gerekir.

```bash
npm ci
npm test                       # bütün testler
npm run test:coverage:strict   # her dosyada %100 satır, ifade, fonksiyon ve dal kapsamı
npm run test:layout            # gerçek bir tarayıcıda görünüm testi
```

`npm run test:coverage` ayrıntılı raporu `coverage/index.html` dosyasına yazar. Eşik sağlanmazsa `test:coverage:strict` hata koduyla çıkar.

`npm run test:layout` arşivi 640, 800, 1024, 1280, 1440 ve 1920 piksel genişlikte açar. Uzun adlı yerler, kategoriler ve listelerle hiçbir sayfanın ve pencerenin yana kaymadığını, denetimlerin üst üste binmediğini, kenardan taşmadığını ve düğmelerin üzerine gelince yazılarının okunur kaldığını ölçer. İlk kez çalıştırmadan önce `npx playwright install chromium` ile tarayıcıyı kur ya da `CHROME_PATH` ile kendi Chrome’unu göster. Ekran görüntüleri `test/layout/output/` klasörüne kaydedilir.

Testler şu tekniklerle yazılır:

| Teknik | Örnekler |
| --- | --- |
| Koşul ve çoklu koşul | Geçerli Haritalar bağlantıları, koordinat çiftleri, tekrar kayıt eşleşmesi |
| Yol ve döngü | Boş, tek satırlı ve çok satırlı listeler, ZIP girişleri, indirme ve yeniden deneme |
| Sınır değer ve eşdeğer bölümleme | Puan aralığı, yorum sayısı, CSV satırları, dosya boyutu |
| Durum geçişi | Aktarmayı başlatma, duraklatma, devam etme, iptal ve arşiv yazımı |
| Karar tablosu | Kısmi aktarma, çakışan kimlikler, filtrelenen satırlar, geçersiz ZIP |

`node tools/category-eval.mjs`, otomatik kategori önerilerini `test/fixtures/` içindeki örnek yerlerle ölçer.

### Bağımsız marka testi

[Name Suggestion Index'in sabitlenmiş sürümünü](https://github.com/osmlab/name-suggestion-index/tree/6b987efa1cf8f8640541f232da7be27fcb04d626) ayrı bir klasöre çıkar. `node tools/brand-eval.mjs /path/to/name-suggestion-index` komutuna `data` klasörünün üst dizinini ver. Veri seti eklentiye dahil edilmez. Test çevrimdışı çalışır ve yalnız toplu sonuçları yazar.

17 dosyanın yolları 10 ana kategori için referans sağlar. Her tahminde yalnızca bir marka adı kullanılır. Aynı adın yazım varyantları tek sayılır. Birden fazla ana kategoriye ait 55 ad değerlendirme dışında kalır. Bu veriyi sözlüğü ayarlamak veya eğitmek için kullanma.

| Sürüm | Doğru | Yanlış | Boş | Önerilerde doğruluk | Doğru kapsama |
| --- | ---: | ---: | ---: | ---: | ---: |
| 0.20.0 | 772 | 74 | 4.873 | %91,25 | %13,50 |
| 0.21.0 | 892 | 81 | 4.746 | %91,68 | %15,60 |

Önerilerde doğruluk, doğru önerilerin yapılan önerilere oranıdır. Doğru kapsama, doğru önerilerin 5.719 örneğin tümüne oranıdır. Bu deney yalnızca marka adından kategori tahminini ölçer. Google türleri, kişisel öğrenme ve etiket önerileri bu ölçüme dahil değildir. Referans kategorileri kusursuz olmayabilir.

## Kod göndermeden önce

- `npm test`, `npm run test:coverage:strict` ve `node tools/build.mjs --check` geçmeli. GitHub Actions aynı kontrolleri ve görünüm testini her PR’da çalıştırır.
- Gerçek yer verisi, yedek, Takeout dosyası ya da Google giriş dosyası ekleme. Testlerde uydurma yerler kullan.
- Arayüz metinleri Türkçe ve kullanıcıya “sen” diye seslenir. Davranışı değiştiren bir şey yaptıysan README’yi, [kullanım kılavuzunu](docs/kullanim-kilavuzu.md) ve CHANGELOG.md’yi güncelle.
- Veri işleme biçimini değiştiren her özellik [gizlilik politikasına](docs/gizlilik-politikasi.md) da yazılır.

## Dışarıdan gelen veriler

Adresinde ülke yazmayan yerlerin ülkesi koordinatlardan bulunur. Ülke sınırları [Natural Earth](https://www.naturalearthdata.com/) 1:50m Admin 0 verisinden (kamu malı) sadeleştirilerek `src/country-shapes.mjs` dosyasına yazılır. Dosyayı yenilemek için:

```bash
node tools/country-shapes.mjs ne_50m_admin_0_countries.geojson src/country-shapes.mjs
```

Harita [MapLibre GL JS](https://maplibre.org/) 6.22.0 ile çizilir (BSD-3-Clause, lisansı `vendor/maplibre-gl/LICENSE.txt`). Eklenti `vendor/maplibre-gl/` klasöründeki dosyaları kullanır; `PlacesVault.html` aynı sürümü jsDelivr’den indirir ve `src/map-view.mjs` içindeki SHA-384 özetleriyle doğrular. MapLibre’yi güncellerken dosyaları npm paketinin `dist/` klasöründen kopyala, sürümü ve özetleri `src/map-view.mjs` içinde değiştir; `test/map-view.test.mjs` özetlerin dosyalarla eşleştiğini denetler. Harita görüntüleri ve verisi: [OpenFreeMap](https://openfreemap.org/), © [OpenMapTiles](https://openmaptiles.org/), © [OpenStreetMap katkıcıları](https://www.openstreetmap.org/copyright).

## Lisans

Gönderdiğin kod, projenin geri kalanı gibi [MIT lisansıyla](LICENSE) dağıtılır.
