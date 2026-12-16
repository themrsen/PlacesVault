# PlacesVault

Google Haritalar’da kaydettiğin yerleri bilgisayarındaki kişisel bir arşive al. Listelerini tek yerde topla, kategorilere ayır, haritada gör, yedekle ve CSV, KML ya da GPX olarak dışa aktar.

PlacesVault ücretsiz ve açık kaynak bir Chrome eklentisi. Sunucusu yok, hesap açmazsın. Yerlerin yalnız kendi tarayıcında durur.

> **In English:** PlacesVault is a free, open-source Chrome extension that copies the places you saved in Google Maps into a private archive in your own browser. You can sort them into categories, see them on a map, back them up and export them as CSV, KML or GPX. It has no server and no account. The interface is in Turkish for now.

## Ne işe yarar?

Haritalar’da kaydettiğin yerler zamanla onlarca listeye dağılır ve Google’ın dışına almak zordur. PlacesVault bu kayıtların bir kopyasını senin bilgisayarında tutar.

- Açtığın Haritalar listesini adres, konum, puan ve yer türüyle birlikte arşive aktarır.
- Google Takeout ZIP’ini, CSV ve GeoJSON dosyalarını da okur.
- Yerleri kategorilere ayırmayı önerir. Son kararı sen verirsin.
- Ülkeye, şehre, puana ya da ziyaret durumuna göre filtreler ve yerleri haritada gösterir.
- Her yere kendi notunu, etiketini ve ziyaret durumunu (Planlandı, Ziyaret edildi) eklersin.
- Aynı listeyi yeniden aktardığında neyin eklendiğini, neyin listeden çıktığını ve hangi yerlerin kalıcı olarak kapandığını söyler.
- Arşivi tek bir JSON dosyasına yedekler. Yerleri Google My Maps, Google Earth ve Organic Maps için KML ya da GPX, tablolar için CSV olarak verir.

## Kurulum

PlacesVault Chrome Web Store’da yok, bu sayfadan kurulur.

1. [ZIP’i indir](https://github.com/themrsen/PlacesVault/archive/refs/heads/main.zip) ve bir klasöre aç. Git kullanıyorsan `git clone https://github.com/themrsen/PlacesVault.git` da olur.
2. Chrome’da `chrome://extensions` adresini aç ve sağ üstten **Geliştirici modu**nu aç.
3. **Paketlenmemiş öğe yükle** (Load unpacked) düğmesine tıkla ve içinde `manifest.json` olan klasörü seç (`PlacesVault-main` ya da `PlacesVault`).

Bu klasörü kurduktan sonra taşıma. Chrome eklentinin kimliğini klasörün yolundan belirler ve arşiv o kimliğe bağlıdır; başka bir yoldan yüklenen kopya boş bir arşivle açılır.

## İlk aktarma

1. Google Haritalar’da **Kaydedilenler**’den bir liste aç. Paylaşım bağlantısıyla açtığın bir liste de olur.
2. Chrome’un eklenti menüsünden PlacesVault’u aç ve **Listeyi aktar**’a tıkla. Aktarma bitene kadar Haritalar sekmesini açık tut; eklenti penceresini kapatabilirsin.
3. **Yerlerimi gör** ile arşivini aç. Başka listeler için aynı adımları tekrarla.

Büyük listelerde yer ayrıntılarının okunması birkaç dakika sürer. Durdurursan o ana kadar okunanları kaydedebilir ya da daha sonra kaldığın yerden devam edebilirsin.

Bütün kayıtlarını bir seferde almak istersen [Google Takeout](https://takeout.google.com/)’ta **Saved** ve **Maps (your places)** seçeneklerini işaretle, indirdiğin ZIP’i arşivde **Yer ekle → Dosya seç** ile ekle.

Eklentiyi kurmadan denemek için [PlacesVault.html](PlacesVault.html) dosyasını indirip tarayıcında açabilirsin. Bu dosya Takeout ve diğer dosyalarla çalışır; Haritalar’dan doğrudan aktarma için eklenti gerekir.

## Arşivini koru

Arşiv yalnız bu bilgisayardaki Chrome’da durur ve başka bir yere kopyalanmaz. Yedeği sen alırsın:

- Sol alttaki yedek durumuna tıkla ve **Yedek indir** ile tek bir JSON dosyası al. Bir haftadan uzun süre yedek almazsan bu alan turuncuya döner.
- **Her hafta otomatik yedekle**’yi açarsan Chrome yedeği haftada bir, İndirilenler klasöründeki `PlacesVault` klasörüne kaydeder.
- Eklentiyi Chrome’dan **Kaldır** ile silersen arşiv de silinir. Önce yedek al; yedeği yeni arşive **Yedekten geri yükle** ile eklersin.

## Güncelleme

Önce bir yedek al. ZIP ile kurduysan yeni ZIP’teki dosyaları eski klasörün üzerine kopyala, `git clone` ile kurduysan klasörde `git pull` çalıştır. Sonra `chrome://extensions` sayfasında PlacesVault’u yeniden yükle ve Haritalar sekmesini yenile. Her sürümde neyin değiştiği [CHANGELOG.md](CHANGELOG.md)’de.

## Gizlilik

PlacesVault senden hesap, şifre ya da kişisel bilgi istemez. Geliştiriciye hiçbir veri gelmez; reklam ya da analiz aracı yoktur. Aktarırken liste, açık Haritalar sekmesinde senin Google oturumunla okunur. Haritayı açmayı seçersen harita görüntüleri OpenFreeMap’ten indirilir ve bunun için önce onayın sorulur. Yerlerin, notların ve listelerin hiçbir sunucuya gönderilmez. Ayrıntılar [gizlilik politikasında](docs/gizlilik-politikasi.md).

## Sık sorulanlar

**Telefonda çalışır mı?** Hayır, PlacesVault masaüstündeki Chrome için. Yerlerini telefonda kullanmak için KML ya da GPX olarak dışa aktarıp Google My Maps’e veya Organic Maps gibi çevrimdışı çalışan bir harita uygulamasına ekleyebilirsin.

**Haritalar’daki listelerimi değiştirir mi?** Hayır. PlacesVault listeleri yalnız okur. Arşivde yaptığın düzenlemeler Google’a yazılmaz.

**Arayüz başka dillerde var mı?** Şimdilik yalnız Türkçe.

**Ücretli mi?** Hayır. MIT lisanslı: kullanabilir, değiştirebilir ve paylaşabilirsin.

## Daha fazlası

- [Kullanım kılavuzu](docs/kullanim-kilavuzu.md): filtreler, kategoriler, yapay zekayla kategori önerisi, harita, Takeout ile eksikleri tamamlama, kopya kayıtlar, dışa aktarma ve yazdırma. Arşivdeki **Nasıl çalışır?** penceresi de kısa bir özet verir.
- Bir fikrin varsa [Tartışmalar’daki Fikirler](https://github.com/themrsen/PlacesVault/discussions/categories/fikirler) bölümünde paylaş ya da başkalarının fikirlerine oy ver. Kurulum ve kullanım soruları [Sorular](https://github.com/themrsen/PlacesVault/discussions/categories/sorular) bölümüne.
- Hata bulduysan bir [konu (issue)](https://github.com/themrsen/PlacesVault/issues/new/choose) aç. Kod göndermek istersen [CONTRIBUTING.md](CONTRIBUTING.md)’ye bak.
- Güvenlik açıklarını herkese açık bir konuda yazma; nasıl bildirileceği [SECURITY.md](SECURITY.md)’de.

## Lisans

PlacesVault [MIT lisansıyla](LICENSE) dağıtılır. İçindeki başka projelerin kendi lisansları geçerlidir: harita çizimi için MapLibre GL JS (BSD-3-Clause, `vendor/maplibre-gl/`) ve ülke sınırları için Natural Earth (kamu malı). Harita görüntüleri ve verisi: © [OpenFreeMap](https://openfreemap.org/), © [OpenMapTiles](https://openmaptiles.org/), © [OpenStreetMap katkıcıları](https://www.openstreetmap.org/copyright).
