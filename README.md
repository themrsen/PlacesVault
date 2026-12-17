# PlacesVault

[English](#english) · [Türkçe](#türkçe)

## English

Keep a personal copy of your saved Google Maps places in your browser. Bring lists together, organize places into categories, see them on a map, and export them for your next trip.

PlacesVault is a free, open-source Chrome extension. No account, subscription, or PlacesVault server is required. Choose **English (US)** or **Türkçe** in the popup or archive sidebar. Confirmed built-in categories follow the display language. Personal labels, source lists, Google types, and original backup names are preserved.

![PlacesVault archive with fictional places, source lists, ratings, and personal categories](docs/screenshots/archive.png)

### What you can do

- Import an open Google Maps list, import saved lists in sequence, or choose a Google Takeout ZIP, CSV, or GeoJSON file.
- Filter by country, city, rating, review count, tags, or visit status. Switch between the list and the map to explore the same results.
- Keep personal notes, tags, and plans. Edits stay in PlacesVault and never change your Google Maps lists.
- Reimport a list to see what’s new, what’s missing, and which places have closed. Check **Archive health** for missing details and duplicate records.
- Download CSV for spreadsheets, KML for Google My Maps and Google Earth, GPX for offline maps, or GeoJSON for mapping tools. Map exports include places with coordinates. Use a JSON backup to keep the full archive.

### Install in Chrome

1. [Download the ZIP](https://github.com/themrsen/PlacesVault/archive/refs/heads/main.zip) and extract it, or run `git clone https://github.com/themrsen/PlacesVault.git`.
2. Open `chrome://extensions` in desktop Chrome and turn on **Developer mode**.
3. Click **Load unpacked** and select the folder containing `manifest.json`.

Keep that folder in the same location. Loading an unpacked copy from another path can open a separate, empty archive.

### Import your first list

1. In Google Maps, open a list under **Saved**. A shared list works too.
2. Open PlacesVault from the Chrome toolbar and click **Import list**. Keep the Maps tab open. You can close the popup while the import runs.
3. Click **View my places** to open your archive. To stop a long import, click **Stop** and choose whether to save the places already read or pause if that option is available.

**Have several lists?** On Google Maps, click **Import all lists**. PlacesVault opens **Saved → Lists** and imports the lists it can identify one at a time in the same tab. If the panel isn't recognized, open it yourself and retry. Keep that tab open and use another tab while it runs. The counter shows overall progress. Each list has a separate receipt in **Import history**.

By default, the extension opens individual place cards when Maps can't supply locations in bulk. This can include every place in a list such as Starred places. Check **Open place cards to look up missing types** before importing if you also want to look up missing Google types. This takes longer and some cards have no type. The receipt counts types read from cards.

**Stop → Skip details and save** ends the queue and saves the places already read. A partial import, pause, or error stops the queue. Completed lists stay in the archive. Resume a draft from its own list. Import identical list names individually. Google can change its layout, so compare the detected total with your panel before relying on the result.

**On the map**, numbered circles group nearby places. Individual pins show your category emoji when available. Tap a pin for details.

<img src="docs/screenshots/popup.png" width="340" alt="PlacesVault popup with Import list, Import all lists and optional type lookup">

For a bulk import, select **Saved** and **Maps (your places)** in [Google Takeout](https://takeout.google.com/). In PlacesVault, choose **Add places → Choose files** and select the ZIP.

To try the archive without installing the extension, download [PlacesVault.html](PlacesVault.html) and open it in your browser. You can explore a sample or import files. Direct imports from a Maps tab require the extension. The standalone file and extension have separate archives and language settings.

### Review category suggestions

Open **Uncategorized → Categorize**. PlacesVault checks the Google type, place name, and list names. It also learns from confirmed categories in your archive. A recurring word or pair of words in three distinct, consistently labeled names can suggest a category even if a later import lacks a Google type. Review these unchecked guesses before applying them. For example, if you file several dry cleaners under “Errands,” another dry cleaner can appear there as a suggestion.

Review the checked groups, edit names, and select any extra suggestions you want. Click **Confirm selection** to apply them. You can undo the result from the confirmation message.

- **Keep the sidebar short.** With more than eight categories, the sidebar shows the most used ones and keeps the current category visible. Choose **Show all categories** to see the rest.
- **Stay in control.** PlacesVault uses 19 built-in categories. New groups that would take your archive past 19 start unchecked, including groups from **Ask AI**. You can select them yourself or add custom categories with **+**.
- **Review what changed.** Under **Archive health**, see how many local suggestions you accepted, edited, or removed. If you consistently move places of the same type to another category, PlacesVault can suggest that choice for review next time.

![Category preview with editable names and suggestions waiting for review](docs/screenshots/categories.png)

Local suggestions run in your browser without an API key or model download. **Ask AI** is optional. If you paste a prompt into another service, that service receives the text you share. Review the prompt first.

### Back up and update

- Click the backup status in the sidebar and choose **Download backup**. Store the JSON somewhere safe. Removing the extension also removes its archive.
- With **Back up weekly** enabled, opening your archive when a backup is due saves a copy in `Downloads/PlacesVault`. Chrome asks for download permission.
- Before updating, make a backup. Copy the new files into the original folder or run `git pull`. Reload PlacesVault at `chrome://extensions`, then refresh the Maps tab.
- To move to a new browser or computer, use **Restore from backup** and review the changes before confirming.

![Download options for spreadsheets, maps, printing, and full backups](docs/screenshots/export.png)

### Privacy and support

Opening the popup checks for an open list. Only **Import all lists** navigates through saved lists in your existing Google session. There are no ads or analytics. The optional map asks for permission before loading tiles from OpenFreeMap, which can see your IP address and the area you view. The standalone HTML file also downloads and verifies MapLibre from jsDelivr when you enable the map.

Read the [privacy policy](docs/gizlilik-politikasi.md#english) in English. The [user guide](docs/kullanim-kilavuzu.md) and [changelog](CHANGELOG.md) are in Turkish. [Share an idea](https://github.com/themrsen/PlacesVault/discussions/categories/fikirler), [ask a question](https://github.com/themrsen/PlacesVault/discussions/categories/sorular), or [report a bug](https://github.com/themrsen/PlacesVault/issues/new/choose). For security issues, follow [SECURITY.md](SECURITY.md).

PlacesVault is available under the [MIT license](LICENSE). MapLibre GL JS uses BSD-3-Clause. Natural Earth boundaries are in the public domain. Map credits © [OpenFreeMap](https://openfreemap.org/), © [OpenMapTiles](https://openmaptiles.org/), © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright).

## Türkçe

Google Haritalar’da kaydettiğin yerleri bilgisayarındaki kişisel bir arşive al. Listelerini tek yerde topla, kategorilere ayır, haritada gör, yedekle ve CSV, KML ya da GPX olarak dışa aktar.

PlacesVault ücretsiz ve açık kaynak bir Chrome eklentisi. Sunucusu yok, hesap açmazsın. Yerlerin yalnız kendi tarayıcında durur.

Arayüzü eklenti penceresindeki veya arşivin kenar çubuğundaki dil menüsünden **Türkçe** ya da **English (US)** olarak kullanabilirsin.

### Ne işe yarar?

Haritalar’da kaydettiğin yerler zamanla onlarca listeye dağılır ve Google’ın dışına almak zordur. PlacesVault bu kayıtların bir kopyasını senin bilgisayarında tutar.

- Açtığın Haritalar listesini adres, konum, puan ve yer türüyle birlikte arşive aktarır.
- Google Takeout ZIP’ini, CSV ve GeoJSON dosyalarını da okur.
- Yerleri kategorilere ayırmayı önerir. Son kararı sen verirsin.
- Ülkeye, şehre, puana ya da ziyaret durumuna göre filtreler ve yerleri haritada gösterir.
- Her yere kendi notunu, etiketini ve ziyaret durumunu (Planlandı, Ziyaret edildi) eklersin.
- Aynı listeyi yeniden aktardığında neyin eklendiğini, neyin listeden çıktığını ve hangi yerlerin kalıcı olarak kapandığını söyler.
- Arşivi tek bir JSON dosyasına yedekler. Yerleri Google My Maps, Google Earth ve Organic Maps için KML ya da GPX, tablolar için CSV olarak verir.

### Kurulum

PlacesVault Chrome Web Store’da yok, bu sayfadan kurulur.

1. [ZIP’i indir](https://github.com/themrsen/PlacesVault/archive/refs/heads/main.zip) ve bir klasöre aç. Git kullanıyorsan `git clone https://github.com/themrsen/PlacesVault.git` da olur.
2. Chrome’da `chrome://extensions` adresini aç ve sağ üstten **Geliştirici modu**nu aç.
3. **Paketlenmemiş öğe yükle** (Load unpacked) düğmesine tıkla ve içinde `manifest.json` olan klasörü seç (`PlacesVault-main` ya da `PlacesVault`).

Bu klasörü kurduktan sonra taşıma. Chrome eklentinin kimliğini klasörün yolundan belirler ve arşiv o kimliğe bağlıdır; başka bir yoldan yüklenen kopya boş bir arşivle açılır.

### İlk aktarma

1. Google Haritalar’da **Kaydedilenler**’den bir liste aç. Paylaşım bağlantısıyla açtığın bir liste de olur.
2. Chrome’un eklenti menüsünden PlacesVault’u aç ve **Listeyi aktar**’a tıkla. Aktarma bitene kadar Haritalar sekmesini açık tut; eklenti penceresini kapatabilirsin.
3. **Yerlerimi gör** ile arşivini aç. Her listenin sonucunu **Aktarma geçmişi** bölümünde görebilirsin.

**Birden fazla listen varsa** Haritalar sekmesinde **Tüm listeleri aktar**’a tıkla. PlacesVault **Kaydedilenler → Listeler** panelini açar ve tanıyabildiği listeleri aynı sekmede sırayla aktarır. Panel bulunamazsa kendin açıp tekrar dene. Sekmeyi açık tut ve işlem sürerken başka bir sekme kullan. Google’ın sayfa düzeni değişebildiği için bulunan liste sayısını paneldeki sayıyla karşılaştır.

Google konumları toplu veremediğinde yerlerin kartları tek tek açılabilir. Yıldızlı yerler gibi listelerde bu işlem tüm yerleri kapsayabilir. Eksik Google türlerini de aramak istersen başlamadan önce **Eksik yer türleri için kartları tek tek aç** seçeneğini işaretle. Bu işlem daha uzun sürer ve her kartta tür bilgisi bulunmaz. Sonuçta kaç karttan tür okunduğunu görebilirsin.

**Durdur → Ayrıntıları atla, kaydet** sırayı bitirir ve okunan yerleri kaydeder. Kısmi aktarmada, duraklatmada veya hatada sıra durur. Tamamlanan listeler arşivde kalır. Taslağa yalnız ait olduğu listeden devam edebilirsin. Aynı adlı listeleri tek tek aktar.

**Haritada** yakın yerler sayılı gruplar halinde görünür. Tekil iğnelerde varsa kategori emojisi gösterilir. Ayrıntılar için iğneye tıkla.

Büyük listelerde ayrıntıların okunması birkaç dakika sürebilir. **Durdur**’a basarak o ana kadar okunanları kaydedebilirsin. Duraklatma seçeneği görünüyorsa daha sonra kaldığın yerden devam edebilirsin.

Bütün kayıtlarını bir seferde almak istersen [Google Takeout](https://takeout.google.com/)’ta **Saved** ve **Maps (your places)** seçeneklerini işaretle, indirdiğin ZIP’i arşivde **Yer ekle → Dosya seç** ile ekle.

Eklentiyi kurmadan denemek için [PlacesVault.html](PlacesVault.html) dosyasını indirip tarayıcında açabilirsin. Bu dosya Takeout ve diğer dosyalarla çalışır; Haritalar’dan doğrudan aktarma için eklenti gerekir.

### Kategori önerilerini gözden geçir

**Kategorisiz → Kategorilere ayır** yolunu izle. PlacesVault yerin Google türünü, adını ve liste adlarını değerlendirir. Onayladığın kategorilerden de öğrenir. Aynı kategorideki üç farklı yer adında tekrar eden bir kelime veya kelime çifti, türü eksik yeni bir yer için öneri sağlayabilir. Bu tahminler işaretsiz gelir. Örneğin birkaç kuru temizlemeciyi “Günlük işler” altında topladıysan bir sonrakinde aynı kategoriyi önerebilir.

Önerileri gözden geçir, gerekirse kategori adını düzenle ve **Seçilenleri onayla**’ya bas. Sonuç bildirimindeki **Geri al** ile işlemi geri alabilirsin.

- **Kısa liste.** Sekizden fazla kategorin varsa kenar çubuğunda en çok kullandıkların ve açık olan kategori görünür. **Tüm kategorileri göster** ile diğerlerine ulaşabilirsin.
- **Kategori sınırı.** PlacesVault 19 hazır kategori kullanır. Yapay zekadan gelenler dahil, arşivindeki kategori sayısını 19’un üzerine çıkaracak yeni gruplar işaretsiz gelir. İstediğini seçebilir veya **+** ile kendi kategorini ekleyebilirsin.
- **Düzeltmeler.** **Arşiv sağlığı** bölümünde kaç yerel öneriyi kabul ettiğini, değiştirdiğini veya kaldırdığını görebilirsin. Aynı türdeki yerleri tutarlı biçimde başka bir kategoriye taşırsan PlacesVault bir sonraki sefer bu tercihi önerebilir.

Yerel öneriler için internet, API anahtarı veya model indirmen gerekmez. **Yapay zekaya sor** seçeneğinde başka bir hizmete yapıştırdığın metni o hizmet görür.

[Eklenti penceresi](docs/screenshots/popup.png) · [Arşiv](docs/screenshots/archive.png) · [Kategori önizlemesi](docs/screenshots/categories.png) · [İndirme seçenekleri](docs/screenshots/export.png)

### Arşivini koru

Arşiv yalnız bu bilgisayardaki Chrome’da durur ve başka bir yere kopyalanmaz. Yedeği sen alırsın:

- Sol alttaki yedek durumuna tıkla ve **Yedek indir** ile tek bir JSON dosyası al. Bir haftadan uzun süre yedek almazsan bu alan turuncuya döner.
- **Her hafta otomatik yedekle**’yi açarsan Chrome yedeği haftada bir, İndirilenler klasöründeki `PlacesVault` klasörüne kaydeder.
- Eklentiyi Chrome’dan **Kaldır** ile silersen arşiv de silinir. Önce yedek al; yedeği yeni arşive **Yedekten geri yükle** ile eklersin.

### Güncelleme

Önce bir yedek al. ZIP ile kurduysan yeni ZIP’teki dosyaları eski klasörün üzerine kopyala, `git clone` ile kurduysan klasörde `git pull` çalıştır. Sonra `chrome://extensions` sayfasında PlacesVault’u yeniden yükle ve Haritalar sekmesini yenile. Her sürümde neyin değiştiği [CHANGELOG.md](CHANGELOG.md)’de.

### Gizlilik

PlacesVault senden hesap, şifre ya da kişisel bilgi istemez. Geliştiriciye hiçbir veri gelmez; reklam ya da analiz aracı yoktur. Eklenti penceresi açıldığında açık liste olup olmadığı kontrol edilir. Yalnız **Tüm listeleri aktar** seçeneği kayıtlı listeler arasında gezinir. Haritayı açmayı seçersen harita görüntüleri OpenFreeMap’ten indirilir ve bunun için önce onayın sorulur. Yerlerin, notların ve listelerin hiçbir sunucuya gönderilmez. Ayrıntılar [gizlilik politikasında](docs/gizlilik-politikasi.md).

### Sık sorulanlar

**Telefonda çalışır mı?** Hayır, PlacesVault masaüstündeki Chrome için. Yerlerini telefonda kullanmak için KML ya da GPX olarak dışa aktarıp Google My Maps’e veya Organic Maps gibi çevrimdışı çalışan bir harita uygulamasına ekleyebilirsin.

**Haritalar’daki listelerimi değiştirir mi?** Hayır. PlacesVault listeleri yalnız okur. Arşivde yaptığın düzenlemeler Google’a yazılmaz.

**Arayüz başka dillerde var mı?** Türkçe ve Amerikan İngilizcesi var. Onaylanan hazır kategoriler seçtiğin dilde görünür. Kişisel adlar, kaynak listeler, Google türleri ve yedekteki özgün adlar korunur.

**Ücretli mi?** Hayır. MIT lisanslı: kullanabilir, değiştirebilir ve paylaşabilirsin.

### Daha fazlası

- [Kullanım kılavuzu](docs/kullanim-kilavuzu.md): filtreler, kategoriler, yapay zekayla kategori önerisi, harita, Takeout ile eksikleri tamamlama, kopya kayıtlar, dışa aktarma ve yazdırma. Arşivdeki **Nasıl çalışır?** penceresi de kısa bir özet verir.
- Bir fikrin varsa [Tartışmalar’daki Fikirler](https://github.com/themrsen/PlacesVault/discussions/categories/fikirler) bölümünde paylaş ya da başkalarının fikirlerine oy ver. Kurulum ve kullanım soruları [Sorular](https://github.com/themrsen/PlacesVault/discussions/categories/sorular) bölümüne.
- Hata bulduysan bir [konu (issue)](https://github.com/themrsen/PlacesVault/issues/new/choose) aç. Kod göndermek istersen [CONTRIBUTING.md](CONTRIBUTING.md)’ye bak.
- Güvenlik açıklarını herkese açık bir konuda yazma; nasıl bildirileceği [SECURITY.md](SECURITY.md)’de.

### Lisans

PlacesVault [MIT lisansıyla](LICENSE) dağıtılır. İçindeki başka projelerin kendi lisansları geçerlidir: harita çizimi için MapLibre GL JS (BSD-3-Clause, `vendor/maplibre-gl/`) ve ülke sınırları için Natural Earth (kamu malı). Harita görüntüleri ve verisi: © [OpenFreeMap](https://openfreemap.org/), © [OpenMapTiles](https://openmaptiles.org/), © [OpenStreetMap katkıcıları](https://www.openstreetmap.org/copyright).
