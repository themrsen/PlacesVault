# PlacesVault

[English](#english) · [Türkçe](#türkçe) · [Download ZIP / ZIP’i indir][zip]

## English

**Keep your saved Google Maps places in one searchable archive.** Find a café across several lists, add a note, or see your picks on a map. Your edits stay in your browser and leave Google Maps unchanged.

PlacesVault is a free, open-source extension for desktop Chrome. Switch between **English (US)** and **Türkçe** in the popup or archive.

![PlacesVault archive showing saved places, ratings, source lists, and categories](docs/screenshots/archive.png)

### Install in Chrome

1. [Download the ZIP][zip] and extract it to a folder you’ll keep.
2. Open `chrome://extensions` in Chrome and turn on **Developer mode**.
3. Click **Load unpacked** and select the folder containing `manifest.json`.

Want to try it first? Download [PlacesVault.html](PlacesVault.html) and open it in your browser. It uses a separate archive. Direct imports from Google Maps require the extension.

### Import from Google Maps

Open the screen below in [Google Maps][maps] before clicking the PlacesVault icon in Chrome. Each import button becomes available when its panel is ready.

| To import | Open in Google Maps | Click in PlacesVault |
| --- | --- | --- |
| One list | **Saved → Lists**, then open the list | **Import list** |
| All lists | **Saved → Lists** and stay on that screen | **Import all lists** |

Keep the Maps tab open until the import finishes. You can close the popup. Click **View my places** to see your archive.

### Organize and back up

- Open **For you** to rediscover saved places, find two nearby stops for an outing, and see your archive activity. **Plan & share** creates a phone QR code and a calendar file.
- Review suggestions under **Uncategorized → Categorize** or create your own categories. Click a place name to review suggested tags. PlacesVault learns from your edits in your browser.
- Import a [Google Takeout][takeout] ZIP with **Add places → Choose files**. Use **Download** to export CSV, KML, GPX, or GeoJSON.
- Choose **Download → JSON backup** before updating or removing PlacesVault. Removing the extension deletes your local archive.

<details>
<summary>Screenshots and update instructions</summary>

**To update**, copy the new files into the original folder, reload PlacesVault at `chrome://extensions`, then refresh Google Maps.

<img src="docs/screenshots/popup.png" width="340" alt="Import all lists enabled on the Lists screen">

![For you with local recommendations, two nearby places, and archive statistics](docs/screenshots/discover.png)

![Reviewing category suggestions before applying them](docs/screenshots/categories.png)

![Download options for spreadsheets, maps, and backups](docs/screenshots/export.png)

</details>

[Privacy][privacy-en] · [Report a bug][bugs] · [Ask a question][questions] · [Contribute](CONTRIBUTING.md)

## Türkçe

**Google Haritalar’da kaydettiğin yerleri tek bir arşivde topla.** Hangi listeye kaydettiğini hatırlamadığın bir kafeyi bul, not ekle veya seçtiğin yerleri haritada gör. Değişiklikler tarayıcında kalır ve Google Haritalar’daki listelerini etkilemez.

PlacesVault, masaüstü Chrome için ücretsiz ve açık kaynaklı bir eklentidir. Eklenti penceresinden veya arşivden **Türkçe** ya da **English (US)** seçebilirsin.

![PlacesVault arşivinde kayıtlı yerler, puanları, kaynak listeleri ve kategorileri](docs/screenshots/archive-tr.png)

### Chrome’a kur

1. [ZIP’i indir][zip] ve dosyaları kalıcı olarak kullanacağın bir klasöre çıkar.
2. Chrome’da `chrome://extensions` adresine git ve **Geliştirici modu** seçeneğini aç.
3. **Paketlenmemiş öğe yükle** düğmesine tıkla ve içinde `manifest.json` bulunan klasörü seç.

Kurulumdan önce denemek istersen [PlacesVault.html](PlacesVault.html) dosyasını indirip tarayıcında aç. Bu dosya ayrı bir arşiv kullanır. Google Haritalar’dan doğrudan aktarım için eklenti gerekir.

### Google Haritalar’dan aktar

Önce [Google Haritalar’da][maps] aşağıdaki ekranlardan birini aç, ardından Chrome araç çubuğundaki PlacesVault simgesine tıkla. Ekran hazır olduğunda ilgili düğme etkinleşir.

| Ne aktarmak istiyorsun? | Google Haritalar’da | PlacesVault’ta |
| --- | --- | --- |
| Tek liste | **Kaydedildi → Listeler** bölümünden bir liste aç | **Listeyi aktar** |
| Tüm listeler | **Kaydedildi → Listeler** ekranında kal | **Tüm listeleri aktar** |

Aktarım bitene kadar Haritalar sekmesini açık tut. Eklenti penceresini kapatabilirsin. Arşivini açmak için **Yerlerimi gör** düğmesine tıkla.

### Düzenle ve yedekle

- **Sana özel** bölümünde eski kayıtlarını yeniden keşfet, yakın iki yerden plan oluştur ve arşiv özetini gör. **Planla ve paylaş** ile telefonun için QR kod ve takvim dosyası oluştur.
- **Kategorisiz → Kategorilere ayır** bölümünde önerileri incele veya kendi kategorilerini oluştur. Etiket önerilerini görmek için bir yerin adına tıkla. PlacesVault düzeltmelerinden tarayıcında öğrenir.
- [Google Takeout][takeout] ZIP dosyanı **Yer ekle → Dosya seç** ile arşivine ekle. **İndir** menüsünden yerlerini CSV, KML, GPX veya GeoJSON olarak kaydet.
- Güncellemeden veya eklentiyi kaldırmadan önce **İndir → JSON yedeği** ile arşivini yedekle. Eklentiyi kaldırdığında yerel arşivin de silinir.

<details>
<summary>Ekran görüntüleri ve güncelleme adımları</summary>

**Güncellemek için** yeni dosyaları ilk kurulumdaki klasöre kopyala. `chrome://extensions` sayfasında PlacesVault’u yeniden yükle ve Google Haritalar sekmesini yenile.

<img src="docs/screenshots/popup-tr.png" width="340" alt="Listeler ekranında etkinleşen Tüm listeleri aktar düğmesi">

![Sana özel yer önerileri, birbirine yakın iki yer ve arşiv özeti](docs/screenshots/discover-tr.png)

![Kategori önerilerini onaylamadan önce inceleme ekranı](docs/screenshots/categories-tr.png)

![Tablo, harita ve yedek indirme seçenekleri](docs/screenshots/export-tr.png)

</details>

[Kullanım kılavuzu](docs/kullanim-kilavuzu.md) · [Gizlilik][privacy-tr] · [Hata bildir][bugs] · [Soru sor][questions] · [Katkıda bulun](CONTRIBUTING.md)

---

[MIT](LICENSE) · [Security / Güvenlik](SECURITY.md) · [MapLibre GL JS](vendor/maplibre-gl/) (BSD-3-Clause) · [QR Code Generator](vendor/qrcode-generator/) (MIT) · [Natural Earth](https://www.naturalearthdata.com/) (public domain)<br>
© [OpenFreeMap](https://openfreemap.org/), © [OpenMapTiles](https://openmaptiles.org/), © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright)

[zip]: https://github.com/themrsen/PlacesVault/archive/refs/heads/main.zip
[maps]: https://www.google.com/maps/
[takeout]: https://takeout.google.com/
[privacy-en]: docs/gizlilik-politikasi.md#english
[privacy-tr]: docs/gizlilik-politikasi.md#türkçe
[bugs]: https://github.com/themrsen/PlacesVault/issues/new/choose
[questions]: https://github.com/themrsen/PlacesVault/discussions/categories/sorular
