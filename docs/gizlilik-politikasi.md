# PlacesVault gizlilik politikası

Bu politika PlacesVault'un 0.21.0 sürümünü anlatır. / This policy describes PlacesVault 0.21.0.

## Türkçe

**Yürürlük tarihi:** 21 Aralık 2026

PlacesVault, Google Haritalar'da kaydettiğin yerleri kendi bilgisayarında arşivlemene, düzenlemene ve dışa aktarmana yarayan bir Chrome eklentisi ve tek dosyalık bir arşiv sayfasıdır. Bu politika hangi bilgileri işlediğini ve nerede tuttuğunu anlatır.

### Kısaca

- PlacesVault'un sunucusu yok. Hesap açmazsın, oturum açmazsın.
- Arşivin yalnız senin tarayıcında durur. Geliştiriciye hiçbir veri gelmez.
- Reklam, analiz, izleme ya da hata raporlama aracı yok.
- Veri satılmaz, paylaşılmaz, reklam için kullanılmaz.
- Haritayı açmayı seçersen harita görüntüleri OpenFreeMap'ten indirilir; yerlerin gönderilmez.

### Hangi bilgiler işlenir

- **Haritalar'dan aktardığın yerler:** Açtığın Google Haritalar listesindeki yerlerin adı, adresi, koordinatı, Google bağlantısı ve yer kimliği, liste adı, Google'da yazdığın notlar, puan ve yorum sayısı, Google'ın yer türü, telefon, web sitesi, çalışma saatleri ve "kalıcı olarak kapandı" gibi durumlar.
- **Senin eklediklerin:** Kişisel kategori, etiket, not ve ziyaret durumu.
- **İçe aktardığın dosyalar:** Google Takeout dosyaları, kendi CSV, GeoJSON ve JSON yedeklerin. Dosyalar tarayıcında okunur; hiçbir yere yüklenmez.
- **Kategori tercihleri:** Onayladığın yerel önerinin kabul edildiği, değiştirildiği veya kaldırıldığı bilgisi ilgili yerle birlikte tutulur. Bu bilgi ve varsa özgün kaynak türü JSON yedeğinde, CSV ve GeoJSON çıktılarında yer alır. Yer adı, adres, liste, tür, kategori kararları ve kişisel etiketler öneriler için tarayıcında değerlendirilir. Etiket önerileri yalnız sen ekleyip kaydedersen saklanır. Ayrı bir işlem geçmişi tutulmaz.
- **Yer önerileri:** Sana özel bölümü tarihleri, kategorileri, koordinatları ve liste üyeliklerini cihazında değerlendirir. Çeşitlilik için son gösterilen en fazla 200 yerin arşiv içi kimlikleri tarayıcı tercihleri arasında saklanır. Bu liste JSON yedeğine dahil değildir.
- **Kullanım kayıtları:** Aktarma geçmişi (ne zaman, hangi kaynaktan, kaç yer), son yedeğin tarihi ve arayüz tercihleri (dil, gizlediğin sütunlar, harita onayı). Bunlar da yalnız tarayıcında tutulur.

### Nerede tutulur

- **Arşiv:** Tarayıcının bu eklentiye ayırdığı yerel veritabanında (IndexedDB). Tek dosyalık arşiv sayfasını kullanıyorsan, tarayıcının o sayfa için ayırdığı yerel depoda.
- **Yarım kalan aktarma:** Aktarmayı kaldığı yerden sürdürmek için eklentinin yerel deposunda kısa bir kayıt tutulur ve aktarma bitince silinir.
- **Geçici durum:** Aktarma ilerlemesi ve sağ tık menüsüyle başlatılan yer ekleme taslakları tarayıcının oturum deposunda tutulur. Taslaklar 30 dakikada, oturum deposu tarayıcı kapanınca silinir.
- **Yedekler:** Otomatik yedeği açarsan yedek dosyaları bilgisayarındaki İndirilenler klasörünün içinde `PlacesVault` klasörüne kaydedilir. Elle aldığın yedekler ve dışa aktardığın dosyalar (CSV, KML, GeoJSON, GPX, JSON, PDF) de bilgisayarına kaydedilir. Bu dosyaları kiminle paylaşacağına sen karar verirsin. KML, CSV, GeoJSON ve JSON dosyaları kişisel notlarını da içerir.

### Ağ bağlantıları

- Arşiv sayfası, harita dışında hiçbir ağ bağlantısı kurmaz. Sayfanın güvenlik kuralı (Content Security Policy) yalnız aşağıdaki harita sunucularına izin verir; geri kalan bütün bağlantıları kapatır.
- **Harita:** Haritayı yalnız sen açarsın ve ilk açılışta onayın istenir. Onay verirsen tarayıcın harita görüntülerini, yazı tiplerini ve harita stilini OpenFreeMap'ten (tiles.openfreemap.org) indirir. Her web isteğinde olduğu gibi OpenFreeMap IP adresini, tarayıcı bilgisini ve haritada baktığın bölgeyi görebilir. Yerlerin, notların, listelerin ve kategorilerin gönderilmez; iğneler tarayıcında çizilir. Tek dosyalık arşiv sayfası, haritayı çizen açık kaynak MapLibre programını da ilk açılışta jsDelivr'den (cdn.jsdelivr.net) indirir; bu istek de yalnız IP adresini ve tarayıcı bilgisini taşır. Eklenti MapLibre'yi kendi içinde taşır, jsDelivr'e bağlanmaz. Onay tarayıcında saklanır ve haritanın altındaki düğmeyle geri alınabilir.
- **Yapay zekayla ayırma:** PlacesVault hiçbir yapay zeka hizmetine bağlanmaz. Bu özellik yalnız panoya kopyalayabileceğin bir metin hazırlar: yerlerin adı, Google türü, şehri ve ülkesi (istersen şu anki kategorisi). Notlar, adresler, koordinatlar ve listeler bu metinde yoktur. Metni bir yapay zeka sohbetine yapıştırırsan, o hizmetin gizlilik politikası geçerli olur.
- Eklentiyi Haritalar sekmesinde açtıktan sonra sayfa yenilenene veya kapanana kadar liste panelindeki değişiklikler yerel olarak kontrol edilir. Düğmeleri ve yeşil tiki güncellemek için yalnızca panelin durumu eklentiye bildirilir. Listeyi aktar seçeneği açık listeyi okur. Tüm listeleri aktar seçeneği açık Listeler panelindeki liste adlarını okur ve listeleri sırayla açıp aktarır. Konumları okumak için listenin verisini o sekmeden Google'a yeniden sorar; bu istek Google'ın kendi sayfasının yaptığı istekle aynıdır, mevcut Google oturumunla yapılır ve yalnız Google'a gider. Gerekirse yerleri aynı sekmede tek tek açar.
- Arşivdeki Google Haritalar, Apple Haritalar ya da web sitesi bağlantılarına tıkladığında o site açılır. O andan sonrası o sitenin gizlilik politikasına tabidir.
- **Planla ve paylaş:** QR kod ve takvim dosyası cihazda oluşturulur. QR kod seçilen yerlerin harita bağlantısını içerir. Takvim dosyası seçilen yerlerin adı, adresi, bağlantısı, tarih ve saatini içerir. Kişisel notlar ve özel liste adları eklenmez. Bağlantıyı açtığında veya dosyayı bir takvim uygulamasına aktardığında ilgili hizmetin politikası geçerlidir.
- Google Haritalar'ı kullanman Google'ın gizlilik politikasına tabidir; PlacesVault Google'ın topladığı verileri değiştirmez ve onlara ayrıca erişmez.

### İzinler ve nedenleri

- **activeTab:** Eklentiyi açtığın sekmeye geçici olarak erişmek için.
- **scripting:** Haritalar sekmesinde açık listeyi algılamak, seçtiğin aktarmayı yapmak ve toplu aktarmada listeleri açmak için.
- **storage:** Aktarma ilerlemesini ve yarım kalan aktarmayı yerel olarak tutmak için.
- **contextMenus:** Seçili metinden ya da bir Haritalar bağlantısından sağ tıkla yer eklemek için.
- **unlimitedStorage:** Disk dolduğunda Chrome’un arşivi kendiliğinden silmemesi için. Bu izin yalnız tarayıcındaki yerel depoyla ilgilidir; hiçbir veri dışarı gönderilmez.
- **downloads (isteğe bağlı):** Yalnız otomatik yedeği açarsan istenir; yedek dosyasını İndirilenler klasörüne kaydetmek için. Otomatik yedeği kapatınca kullanılmaz.

### Saklama ve silme

Veriler sen silene kadar tarayıcında kalır. Yerleri arşivden tek tek silebilirsin. Eklentiyi Chrome'dan kaldırmak, eklentinin tuttuğu bütün verileri siler. İndirdiğin yedek ve dışa aktarma dosyaları bilgisayarında kalır; onları sen silersin.

### Çocuklar

PlacesVault çocuklara yönelik değildir ve bilerek çocuklardan bilgi toplamaz. Zaten hiçbir kullanıcıdan bilgi toplamaz.

### Değişiklikler

Bu politika değişirse yeni metin bu dosyada, yürürlük tarihiyle ve değişiklik geçmişinde görünür biçimde yayımlanır. Veri işleme biçimini değiştiren bir değişiklik (örneğin sunucuya veri gönderen yeni bir özellik) olursa, özellik açılmadan önce eklentide ayrıca bildirilir ve izin istenir.

### İletişim

Sorular için GitHub'da bir konu (issue) aç: https://github.com/themrsen/PlacesVault/issues. Bir güvenlik açığını herkese açık bir konuda yazma; nasıl bildirileceği `SECURITY.md` dosyasında.

## English

**Effective date:** 21 December 2026

PlacesVault is a Chrome extension and a single-file archive page that let you archive, organize and export the places you saved in Google Maps on your own computer. This policy explains what information it handles and where it is kept.

### In short

- PlacesVault has no server. There is no account and no sign-in.
- Your archive stays in your browser. No data reaches the developer.
- There are no ads, analytics, tracking or crash-reporting tools.
- Data is never sold, shared or used for advertising.
- If you choose to open the map, map images are downloaded from OpenFreeMap; your places are not sent.

### What information is handled

- **Places you import from Maps:** For the places in a Google Maps list you open: name, address, coordinates, Google link and place ID, list name, notes you wrote in Google, rating and review count, Google's place type, phone, website, opening hours, and statuses such as "permanently closed".
- **What you add:** Personal category, tags, notes and visit status.
- **Files you import:** Google Takeout files and your own CSV, GeoJSON and JSON backups. Files are read in your browser and never uploaded.
- **Category preferences:** Each place can record whether you accepted, edited, or removed a local suggestion. JSON backups, CSV and GeoJSON exports include this status and the original source type when available. Suggestions use names, addresses, lists, types, category choices and personal tags in your browser. Suggested tags are stored only when you add and save them. PlacesVault keeps no separate log of these decisions.
- **Place suggestions:** For you uses saved dates, categories, coordinates and list memberships on your device. To vary suggestions, the browser remembers the internal IDs of up to 200 recently suggested places as a preference. This list is excluded from JSON backups.
- **Activity records:** Import history (when, from which source, how many places), the date of your last backup and interface preferences (language, hidden columns, map consent). These also stay in your browser.

### Where it is kept

- **Archive:** In the local database (IndexedDB) your browser provides to this extension. If you use the single-file archive page, in the local storage your browser provides to that page.
- **Unfinished imports:** A short record is kept in the extension's local storage so an import can resume, and it is deleted when the import finishes.
- **Temporary state:** Import progress and place drafts started from the right-click menu are kept in the browser's session storage. Drafts expire after 30 minutes; session storage is cleared when the browser closes.
- **Backups:** If you turn on automatic backups, backup files are saved to a `PlacesVault` folder inside your Downloads folder. Backups you take by hand and files you export (CSV, KML, GeoJSON, GPX, JSON, PDF) are also saved on your computer. You decide whom to share them with. KML, CSV, GeoJSON and JSON files include your personal notes.

### Network connections

- Apart from the map, the archive page makes no network connections. Its Content Security Policy allows only the map servers below and blocks every other connection.
- **Map:** Only you open the map, and you are asked to agree the first time. If you agree, your browser downloads map images, fonts and the map style from OpenFreeMap (tiles.openfreemap.org). As with any web request, OpenFreeMap can see your IP address, browser details and the area of the map you look at. Your places, notes, lists and categories are not sent; the pins are drawn in your browser. The single-file archive page also downloads MapLibre, the open-source program that draws the map, from jsDelivr (cdn.jsdelivr.net) the first time; that request too carries only your IP address and browser details. The extension carries MapLibre itself and does not contact jsDelivr. Your agreement is kept in your browser and can be withdrawn with the button under the map.
- **Sorting with AI:** PlacesVault does not connect to any AI service. This feature only prepares text you can copy: the places' names, Google types, cities and countries (and, if you choose, their current categories). Notes, addresses, coordinates and lists are not included. If you paste the text into an AI chat, that service's privacy policy applies.
- After you open the popup in a Maps tab, PlacesVault checks the visible panel locally until you reload or leave the page. Only the panel state is sent to the extension to update the buttons and green check. Import list reads the open list. Import all lists reads the list names in the open Lists panel and opens and imports each detected list in turn. To read locations, it asks Google again for the list data from that tab. This is the same request Google's own page makes, it uses your existing Google session, and it goes only to Google. When needed, it opens places one by one in the same tab.
- When you click a Google Maps, Apple Maps or website link in the archive, that site opens, and its own privacy policy applies from then on.
- **Plan & share:** QR codes and calendar files are generated on your device. The QR contains the map link for the selected places. A calendar file contains their names, addresses, link, date and time. Personal notes and private list names are excluded. The map or calendar service's policy applies when you open the link or import the file.
- Your use of Google Maps is subject to Google's privacy policy. PlacesVault does not change what Google collects and has no separate access to it.

### Permissions and why

- **activeTab:** For temporary access to the tab where you opened the extension.
- **scripting:** To detect an open list, run the chosen import and navigate between lists during a batch in that tab.
- **storage:** To keep import progress and unfinished imports locally.
- **contextMenus:** To add a place from selected text or a Maps link with a right-click.
- **unlimitedStorage:** So that Chrome does not clear the archive by itself when the disk runs low. It concerns only the local storage in your browser; no data leaves it.
- **downloads (optional):** Requested only if you turn on automatic backups, to save the backup file to your Downloads folder. Not used when automatic backups are off.

### Retention and deletion

Data stays in your browser until you delete it. You can delete places one at a time in the archive. Removing the extension from Chrome deletes everything the extension stored. Backup and export files you downloaded stay on your computer until you delete them.

### Children

PlacesVault is not directed at children and does not knowingly collect information from children. It does not collect information from any user.

### Changes

If this policy changes, the new text will be published in this file with its effective date, visible in the change history. If a change affects how data is handled (for example, a new feature that sends data to a server), the extension will tell you and ask for your permission before that feature is turned on.

### Contact

For questions, open an issue on GitHub: https://github.com/themrsen/PlacesVault/issues. Do not report a security vulnerability in a public issue; `SECURITY.md` explains how to report one.
