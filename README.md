# PlacesVault

Google Haritalar’da kaydettiğin yerleri, notları ve kaynak listeleri bilgisayarındaki kişisel arşivde topla.

PlacesVault ücretsiz ve açık kaynak (MIT lisansı). Sunucusu yok: arşivin yalnız senin tarayıcında durur, hesap açmazsın, hiçbir yere veri gönderilmez. Ayrıntılar [gizlilik politikasında](docs/gizlilik-politikasi.md).

> **In English:** PlacesVault collects the places you saved in Google Maps into a private archive in your own browser, where you can categorize, filter, map and export them. It has no server and sends your places nowhere. The interface is in Turkish for now. Free and open source under the MIT license.

## Chrome’a kur

PlacesVault, Chrome Web Store’da değil; doğrudan bu repodan kurulur.

1. [PlacesVault ZIP’ini indir](https://github.com/themrsen/PlacesVault/archive/refs/heads/main.zip) ve aç. Git kullanıyorsan ZIP yerine `git clone https://github.com/themrsen/PlacesVault.git` de olur.
2. Chrome’un adres çubuğuna `chrome://extensions` yaz. Sağ üstten **Geliştirici modu**nu aç.
3. **Paketlenmemiş öğe yükle / Load unpacked** düğmesine tıkla ve içinde `manifest.json` bulunan klasörü (`PlacesVault-main` ya da `PlacesVault`) seç.

Güncellemeden önce **İndir → JSON yedeği** ile arşivini kaydet. ZIP ile kurduysan yeni ZIP’teki dosyaları Chrome’a daha önce yüklediğin klasöre kopyala; `git clone` ile kurduysan klasörde `git pull` çalıştır. Klasörün yolunu koru. `chrome://extensions` sayfasında PlacesVault’u yeniden yükle ve ardından Google Haritalar sekmesini yenile.

> **Arşivini korumak için:** Arşiv, eklentinin Chrome’daki kimliğine bağlıdır ve Chrome bu kimliği yüklediğin klasörün yolundan belirler. Eklentiyi **Kaldır** düğmesiyle silersen arşiv de silinir. Başka bir klasörden yüklenen kopya ayrı ve boş bir arşivle açılır. Klasörü taşımadan veya eklentiyi kaldırmadan önce JSON yedeği al. Yedeği yeni arşivde sol alttaki yedek durumuna tıklayıp **Yedekten geri yükle** bölümünden ekleyebilirsin.

## Google Haritalar’dan doğrudan aktar

1. Google Haritalar’da kendi hesabınla **Kaydedilenler** bölümünden bir listeyi aç. Bir paylaşım bağlantısıyla açılan listeyi de kullanabilirsin.
2. Chrome’un eklentiler menüsünden **PlacesVault**’u aç ve **Listeyi aktar**’a tıkla. Aktarma sırasında Haritalar sekmesini açık tut; eklenti penceresini kapatabilirsin, aktarma sürer.
3. **Yerlerimi gör** ile kişisel arşivini aç. Başka bir listeyi eklemek için Haritalar’da o listeyi aç ve aynı işlemi tekrarla.

Eklenti penceresi, sonuç yokken bu üç adımı gösterir ve Haritalar’da olup olmadığına göre sıradakini öne çıkarır. Aktarma bitince adımların yerine sonuç kartı gelir: liste adı, durum etiketi (Tamamlandı, Kısmi, Duraklatıldı…) ve sayılar. Kartı köşesindeki **×** ile kapatabilirsin; kapatmazsan yarım saat sonra kendiliğinden kaybolur ve pencere bir sonraki liste için temiz açılır. Devam ettirilebilecek bir taslak, sen devam edene ya da silene kadar kalır.

Liste boşsa aktarma 0 yer olarak kaydedilir. Bu listeden daha önce aktarılan kayıtlar **Aktarma geçmişi**’nde bu okumada görülmeyen kayıtlar olarak listelenir.

PlacesVault listenin sonuna inip Haritalar’ın kartları yüklemesini bekler. Ardından yukarı doğru ilerleyip görünen satırları yeniden okur ve listeyi doğrular. Son aşamada açılabilen yer ayrıntılarını sırayla kontrol eder. Tam yer türü, doğrudan bağlantı, konum, adres, şehir, puan ve yorum sayısı bulunduğunda arşive eklenir. Bir alan Haritalar’da gösterilmediğinde boş kalabilir. Kişisel not, etiket ve ziyaret durumunu arşivden düzenleyebilirsin.

Google türü, okunabildiğinde ayrıntı panelinde görünen metindir. Yalnızca liste etiketi okunabildiğinde o metin kullanılır. **Kaynak bilgileri** alanı etiketin nereden okunduğunu gösterir. Önceki sürümlerde kaydedilen etiketleri güncellemek için aynı listeyi yeniden aktar.

Ayrıntı kontrolü, özellikle büyük listelerde birkaç dakika sürebilir. **Durdur**’a basınca üç seçenek çıkar: **Okunanları kaydet** o ana kadar okunabilen yerleri kaydeder, **Duraklat, sonra devam et** taslağı saklar, **Kaydetmeden çık** aktarmayı bırakır. **Vazgeç, devam etsin** ile aktarmaya dönersin. Doğrudan bağlantı eksik kaldığında **Yer ekle → Takeout ile eksikleri tamamla** aynı yeri bulmaya yardımcı olur.

Özet, listeden okunan, arşive yeni eklenen ve arşivde zaten bulunan yerleri ayrı gösterir. Okunan yer sayısı Haritalar’ın gösterdiği toplamı aşarsa o denemedeki yerler kaydedilmez.

Aynı listeyi yeniden aktardığında özet son aktarmadan beri neyin değiştiğini söyler: yeni eklenen yerler, listede artık görünmeyen yerler ve Haritalar’da kalıcı olarak kapanan ya da kaldırılan yerler. Hiçbir şey değişmediyse “Son aktarmadan beri listede değişiklik yok.” yazar. Listede artık görünmeyen yerler arşivinde kalır; **Aktarma geçmişi**’nden onları inceleyebilirsin. Kapanan yerleri **Arşiv sağlığı** listeler.

Haritalar listenin kimliğini gösteriyorsa **Durdur → Duraklat, sonra devam et** ile okunanları yerel aktarma taslağına kaydet. Aynı listeyi aç, eklentiye tıkla ve **Aktarmaya devam et**’i seç. Açık sekmede son konum doğrulanabildiğinde oradan sürdürülür. Sekme yeniden açıldığında veya liste değiştiğinde liste baştan doğrulanır. Bekleyen taslağı kaldırmak için **Taslağı sil**’i kullan.

## Dosyadan ekle

Chrome eklentisinin arşiv ekranında veya [PlacesVault.html](./PlacesVault.html) dosyasında **Dosya seç** ile Google Takeout ZIP’i, yer listesi CSV’si, GeoJSON veya PlacesVault JSON yedeği ekleyebilirsin. HTML dosyasını tek başına kullanmak için indirip çift tıkla. GitHub’da dosya görünümünde **Download raw file** düğmesi bulunur.

[Google Takeout](https://takeout.google.com/) sayfasında listeler için **Saved / Kaydedilenler**, yıldızlı yerler ve kişisel değerlendirmeler için **Maps (your places)** seçeneğini işaretle. Yıldızlı yerler ve Google’da yazdığın yorumlar yalnızca **Maps (your places)** ile gelir. ZIP’i seçebilir veya arşivi açıp ilgili CSV, `Saved Places.json` ve `Reviews.json` dosyalarını ekleyebilirsin.

HTML dosyasının ve Chrome eklentisinin arşivleri ayrı tarayıcı konumlarında saklanır. Güncellerken HTML dosyasını aynı tarayıcı profili ve dosya yolundan aç. Arşivler arasında geçiş için **İndir → JSON yedeği** ile yedeği indir ve hedef arşive ekle.

Dosya okuma sırasında hangi dosyanın işlendiği gösterilir. **Okumayı iptal et** düğmesi hazırlanan içe aktarmayı bırakır. Her metin dosyası için 24 MB, seçilen konum dosyalarının toplamı için 64 MB sınırı vardır. Büyük Takeout ZIP’lerinde yalnızca ilgili konum dosyaları okunur. ZIP açılamazsa arşivden çıkarılan CSV ve JSON dosyalarını ayrı ayrı seçebilirsin.

### Takeout ile arşivi tamamla

Google Takeout ZIP’ini **Yer ekle → Dosya seç** ile ya da sürükleyerek eklediğinde bu önizleme kendiliğinden açılır. ZIP’i açıp içindeki CSV ve JSON dosyalarını tek tek eklemek istersen **Yer ekle → Takeout ile eksikleri tamamla**’yı kullan; düz bir CSV de böylece içe aktarılmak yerine arşivdeki yerlerle eşleştirilir. PlacesVault yeni yer sayısını, kaç mevcut kaydın bağlantı, koordinat ya da adres alacağını ve kaç yerin kontrol beklediğini gösterir.

Bir yer önce Google konum bağlantısındaki kimliğiyle, bu yoksa aynı listedeki benzersiz adıyla eşleştirilir. Belirsiz yerlerde mevcut kaydı seçebilir, ayrı kaydı açıkça ekleyebilir veya kararı sonraya bırakabilirsin. **Arşivi tamamla** düğmesi onayladığın eşleşmeleri ve yeni yerleri kaydeder. Kişisel notlar, kategoriler ve mevcut Google puanları korunur.

Takeout’taki `Reviews.json`, arşivde aynı Google kimliğiyle eşleşen yerlere kişisel puan, yorum, değerlendirme tarihi ve eksik konum bilgisi ekleyebilir. Önizlemede bu seçeneği açıp kapatabilirsin. Yer ayrıntısındaki kişisel puan, Google’ın ortalama puanından ayrı bir alandır. **Değerlendirdiklerim** filtresi bu yerleri gösterir. Fotoğraf ve video dosyaları arşivdeki yer kayıtları okunurken açılmaz.

### Google hesabından liste alma pilotu

Pilot için Node.js 22 veya üzeri gerekir. Kendi hesabında denemek için [Google Data Portability API](https://developers.google.com/data-portability/user-guide/overview) etkin bir Google Cloud test projesi ve Masaüstü OAuth istemcisi oluştur. Google, projeye etkin bir faturalandırma hesabı bağlamanı ister. OAuth kapsamı `https://www.googleapis.com/auth/dataportability.saved.collections` olmalı. Hesabını test kullanıcısı olarak ekle ve istemci JSON’unu indir.

```bash
node tools/google-saved-export.mjs /istemci/dosyasi.json /mevcut/hedef/klasor
```

Terminalde verilen Google bağlantısını açıp tek seferlik onayı ver. Google arşivi hazırladıktan sonra araç ZIP’i seçtiğin klasöre indirir. İndirilen `PlacesVault-Google-Saved-1.zip` dosyasını **Yer ekle** menüsünden seç ve eşleşmeleri önizle. Google’ın Kaydedilenler dosyası başka Google hizmetlerinde sakladığın bağlantıları da içerebilir. Pilot ZIP’teki Haritalar bağlantıları arşiv önizlemesine alınır. Kayıtların adını, bağlantısını ve liste notunu dosyadan alabilirsin.

Arşiv hazırlanırken terminal kapanırsa aynı komutun sonuna terminalde gösterilen Google iş kimliğini ekleyip mevcut işlemi kontrol edebilirsin. İstemci JSON’unu kendi cihazında, proje klasörünün dışında sakla. Yerel denemede erişim bilgileri oturum belleğinde tutulur. Uygulama içinden herkesin Google hesabıyla bağlanabilmesi için Google’ın yayın doğrulaması gerekir.

## Aktarma geçmişini gör

Arşivin kenar çubuğunun altındaki **Aktarma geçmişi**’ni veya eklentideki **Aktarma geçmişi** bağlantısını aç. Her aktarma üç satırla görünür: üstte adı ve tarihi; altında kaynağı, okunan yer sayısını ve kaç yeni yer eklendiğini (yeşil) söyleyen tek bir satır; yalnız bakılması gereken bir şey varsa en altta turuncu bir uyarı satırı: kısmi aktarma, eksik kalan, kontrol bekleyen ya da Haritalar’da kapanan yerler. Eksik alanlar, silindiği için eklenmeyen yerler ve diğer ayrıntılar aktarmaya tıklayınca açılır. Google Haritalar liste toplamını gösterdiğinde eksik sayı da görünür. Karşılaştırma, yapıldıysa aynı Google listesi ve değişmeyen liste toplamı için önceki denemeyi kullanır. Okunan yerler, arşive yeni eklenen yerler ve eşleşme bekleyenler ayrı sayılır.

Her sonucu açarak eşleşen kayıtları, tekrar satırlarını veya dosyadan okunan kaynak listeleri görebilirsin. 0.10.0 ile başlayan **Eksik alanlar** özeti, aktarma sonunda arşivde kaydedilen veya eşleşen yerleri sayar. Harita bağlantısı, koordinat, Google puanı, yorum sayısı ve kategori için boş kalan alanları gösterir. Haritada işaretlenen noktaların koordinat bağlantısı tam bağlantı sayılır. Geçmiş 0.6.0 ile kaydedilen işlemlerden başlar ve JSON yedeğine dahil edilir.

## Arşivini yedekle

Arşiv yalnız bu tarayıcıda saklanır. Sol alttaki yedek durumu son yedeğin ne zaman alındığını gösterir. Bir haftadan uzun süre yedek alınmadıysa turuncuya döner. Tıklayınca **Yedekleme** penceresi açılır:

- **Yedek indir** yerleri, kategorileri ve simgelerini, notları ve aktarma geçmişini tek bir JSON dosyasına indirir. **İndir → JSON yedeği** de yedek sayılır.
- Chrome eklentisinde **Her hafta otomatik yedekle** seçeneğini açabilirsin. Chrome indirme izni ister. Arşivi açtığında son yedek bir haftadan eskiyse yenisi İndirilenler klasöründeki `PlacesVault` klasörüne kaydedilir. Seçeneği kapatınca izin de geri verilir. **Arşiv sağlığı** otomatik yedeğin açık olup olmadığını da yazar.
- Disk dolduğunda Chrome bazı sitelerin verilerini silebilir. Eklenti, arşivin bu yüzden silinmemesi için `unlimitedStorage` iznini kullanır; tek dosyalık `PlacesVault.html` de tarayıcıdan verisini saklamasını ister. Bu korumalar yedeğin yerini tutmaz.
- **Yedekten geri yükle → Yedek dosyası seç** önce dosyayı okur ve yedekte kaç yer olduğunu söyler. Sonra iki seçenekten birini seçersin: **Eksik yerleri ekle** yedekte olup arşivde olmayan yerleri ekler, şu anki yerlerin ve seçtiğin kategori simgeleri kalır; **Yedekteki haline döndür** arşivi yedekteki haline getirir ve yedekten sonra eklenen kaç yerin silineceğini önceden yazar. Değiştirmeden önce mevcut arşivin yedeği ayrıca indirilir.

## Arşivini düzenle

### Ekranın düzeni

- Kenar çubuğunda görünümler (**Tüm yerler**, **Kategorisiz**, **Otomatik atananlar**), kişisel kategorilerin ve kaynak listelerin var. Altında arşivin bakımı için **Arşiv sağlığı**, **Aktarma geçmişi** ve **Nasıl çalışır?** ile yedek durumu durur.
- Sayfa başlığında yalnız **İndir** ve **Yer ekle** var. Altındaki tek satırda arama, **Liste / Harita**, sıralama ve **Filtreler** bulunur. Kategori sayfalarında **Sütunlar** da bu satıra gelir.
- Yer seçince pencerenin altında bir çubuk belirir: **Kategori ata**, **Sil** ve **Seçimi kaldır**. Kategori sayfasında **Kategoriden çıkar** da çıkar.
- Görünüm, arama, filtreler, sıralama, harita ve sayfa adres çubuğunda tutulur. Sayfayı yenilediğinde veya yer imi olarak kaydettiğin adresi açtığında aynı görünüm gelir. Tarayıcının geri ve ileri tuşları görünümler arasında gezinir. Başka bir pencereden açılan pencerelerde başlığın üstündeki **←** bağlantısı geldiğin pencereye döner.

### Ara, filtrele, sırala

- Yerleri ad, adres, liste veya notla ara. Arama kutusuna geçmek için klavyede **/** tuşuna bas.
- **Filtreler** düğmesi filtre panelini açar. Düğmede kaç filtrenin açık olduğu yazar. Panelin açık ya da kapalı kalması hatırlanır; filtreli bir adresle gelince panel açık gelir. **Filtreleri temizle** aramaya dokunmadan bütün filtreleri kaldırır.
- Ülkeye, şehre, en düşük puana, en az yorum sayısına, kişisel etikete ve ziyaret durumuna göre filtrele. Ülke ve şehirde birden çok seçim yapılabilir; şehir listesi seçili ülkelere göre daralır. Şehri ya da ülkesi kayıtlı olmayan yerlerde ikisi adresten okunur; adreste ülke yoksa ülke koordinatlardan bulunur.
- **Tüm kayıtlar** menüsündeki **Eksik alanlar** filtreleri bağlantı, koordinat, Google puanı, yorum sayısı veya Google kategorisi eksik yerleri bulur. **Değerlendirdiklerim** Takeout’tan kişisel puanı gelen yerleri gösterir.
- Yerleri ada, eklenme sırasına, kategoriye, puana veya yorum sayısına göre sırala. **En eski kaydedilenler**, Google’a en uzun zaman önce kaydettiğin yerleri başa getirir; ziyaret durumu filtresiyle birlikte unutulmuş kayıtları bulmaya yarar. Kaydetme tarihi Haritalar’dan aktarırken gelir; Takeout ve dosyadan gelen yerlerde bu tarih yok, onlar sona dizilir.
- Bir kaynak listenin sayfasındaki kırmızı çöp kutusu listeyi kaldırır. İki seçenek var: **Yalnız listeyi kaldır** yerleri arşivde bırakır, yalnız o listede oldukları bilgisini siler; **Listeyi ve yerlerini sil** yalnız o listede olan yerleri de siler, başka listelerde de olan yerler kalır. İkisini de bildirimdeki **Geri al** geri alır.
- Kategori sayfalarında tablo **Puan**, **Yorum**, **Ziyaret**, **Kişisel etiketler** ve **Google kategorisi** sütunlarını gösterir. **Sütunlar** menüsünden istemediğini gizle; gizlenen sütun sen yeniden gösterene kadar gizli kalır.

### Kategoriler

- Bir yerin kategorisini değiştirmek için tablodaki kategorisine ya da “Kategorisiz” yazısına tıkla. Birden çok yer için onları seç ve alttaki çubukta **Kategori ata**’ya bas. İkisi de aynı seçiciyi açar: kategoriler simgeleri ve yer sayılarıyla listelenir, yazdıkça liste daralır. Listede olmayan bir ad yazınca ilk satır **“…” kategorisini oluştur** olur. Yön tuşları ve Enter ile de seçebilirsin. Kategoriyi kaldırmak için **Kategorisiz bırak**’ı seç.
- Kenar çubuğundaki **+** yeni bir kategori ekler. Kategori sayfasındaki kalem simgesi kategoriyi yeniden adlandırır ya da siler. Bu pencerelerde ve yeni bir kategori oluştururken kategorinin **Simge**’sini seçebilirsin; listede olmayan bir emojiyi **Başka bir emoji** alanına yazabilir ya da yapıştırabilirsin. Emoji listesini Windows’ta Windows + nokta (.), Mac’te Control + Command + Boşluk açar. **Otomatik**, simgeyi kategorinin adından bulur; bulduğu simgeyi başka bir kategori zaten kullanıyorsa adın ilk harfini gösterir. Seçtiğin simge kenar çubuğunda, satırlarda, haritada ve önizlemelerde kullanılır, kategoriyle birlikte yeniden adlandırılır ve JSON yedeğine girer.
- Yer eklemek kategori yazmaz; PlacesVault önerir, sen karar verirsin. Aktarma sonucundaki **Önizle** ya da **Kategorisiz** sayfasının üstündeki **Kategorilere ayır** önizlemeyi açar; kurallarla önerilecek yer yoksa düğme pasif olur ve aynı yerde **Yapay zekaya sor** durur. Önce Google Haritalar’daki yer türüne bakılır; “Arkeoloji müzesi” gibi uzun türler asıl kelimelerinden tanınır. Bu öneriler işaretli gelir. Tür eksik veya genelse yer adı ve Google liste adın kullanılır; örneğin “Madrid - Pizza” listesindeki yerler **Restoranlar** için tahmin edilir. Tahminler **Kontrol etmen gerekenler** bölümünde işaretsiz bekler. Ad ile liste farklı türleri gösteriyorsa öneri yapılmaz; hastane, klinik ve eczaneler bunun dışında: listen ne derse desin **Sağlık Hizmetleri**’ne önerilir. Kategori adını önizlemede değiştirebilir, istemediğin yeri çıkarabilirsin. Seçtiklerini **Seçilenleri onayla** uygular, işaretlemediklerin bir sonraki sefer yine önerilir. Bildirimdeki **Geri al** hepsini geri alır. Kişisel kategorin varsa değiştirilmez; bir yerin kategorisini kendin kaldırdıysan ona yeniden öneri yapılmaz. Bir kategoriyi sildiğinde ise yerleri yeniden önerilebilir. Öneriler tarayıcında hesaplanır.
- Onay kutuları kategori satırında hepsini, yer satırında tek yeri seçer; satırdaki kutu yerlerin bir kısmı seçiliyse yarım görünür.
- Kurallarla kategorisi bulunamayan yerleri kendi yapay zekana sordurabilirsin. **Kategorisiz** sayfasındaki ya da **Arşiv sağlığı**’ndaki **Yapay zekaya sor**’a bas. **Kategorisiz yerler** ya da **Tüm yerler**’i seç, **İstemi kopyala** ve istemi kullandığın yapay zeka sohbetine (ChatGPT, Claude, Gemini…) yapıştır. Gelen cevabı pencereye yapıştırınca kaç yerin okunduğu hemen yazar; **Önerileri önizle** cevabı **Kategorilere ayır** önizlemesinde açar. Şu anki kategorisini değiştirecek öneriler ayrı ve işaretsiz gelir. İstemde yalnız yerin adı, Google türü, şehri ve ülkesi (tüm yerlerde şu anki kategorisi de) var; notlar, adresler, koordinatlar ve listeler istemde yok. PlacesVault hiçbir yapay zekaya kendisi bağlanmaz.
- PlacesVault senin alışkanlıklarından öğrenir. Restoranları kendi **Yeme içme** kategorine koyuyorsan, sonraki restoranlar da oraya önerilir; ayrıca **Restoranlar** kategorisi açılmaz. Bir Google listesindeki yerlerin çoğunu kategorilediysen ve neredeyse hepsi aynı kategorideyse, o listeye gelen ve listede zaten olan türden yeni yerler için de o kategori önerilir. Türü bilinmeyen yerler için bu yalnız bir tahmindir; listedekilerden farklı türde bir yer, örneğin pizza listesine kaydedilmiş bir hastane, listeden kategori almaz. Bilinmeyen bir Google türünden en az 8 yer varsa o tür adıyla yeni bir kategori önerilir.
- Eski sürümlerin içe aktarırken atadığı kategoriler satırlarda **Otomatik** etiketiyle görünür. Sol menüdeki **Otomatik atananlar** görünümünde hepsini birlikte kontrol et. Yanlış olanları seçip **Kategori ata** ile değiştir, kalanlar için **Kategorileri onayla**’ya tıkla.

### Yerleri düzenle

- Bir yerin adına tıklayınca yer penceresi açılır. En üstte **Google Haritalar’da aç** ve koordinatı olan yerlerde **Yakındaki kayıtlar** bağlantıları var. Altında kişisel kategori, ziyaret durumu (**Planlandı**, **Ziyaret edildi**), kişisel etiketler ve not durur. Bu bilgiler aramada, filtrelerde ve dışa aktarılan dosyalarda kullanılır.
- **Yer ekle → Elle ekle** ile bir yer adı ve istersen Google Haritalar bağlantısı ekle; **← Yer ekle** ile önceki pencereye dönebilirsin. Mevcut kayıtlarda **Yeri düzenle → Harita bağlantısı** alanından yerin paylaşım bağlantısını ekleyebilirsin.
- Chrome’da bir yer adını seçip sağ tıkla ve **Seçili metinden yer ekle**’yi seç. Bir Google Haritalar bağlantısına sağ tıkladığında **Haritalar bağlantısından yer ekle** seçeneği de görünür. Açılan formu kontrol edip kaydet.
- Yer penceresinde **Puanı ve yorum sayısını güncelle**’yi seç. Haritalar’daki yeri aç, gördüğün değerleri gir veya puan satırını puan alanına yapıştır. Değerleri kontrol edip **Kaydet**’e tıkla.
- **Yakındaki kayıtlar** diğer kayıtlarını kuş uçuşu mesafeye göre sıralar. Yarıçapı başlığın altındaki **1 / 5 / 20 / 50 km** düğmeleriyle değiştir; **← Tüm yerler** ile arşive dön.
- Eşleşen kayıtların kaynak listeleri ve notları birleştirilir. Aynı listeyi tekrar aktardığında görünen Google puanı, yorum sayısı ve kategori mevcut kayda eklenir veya güncellenir.

### Sil ve geri al

- Bir yeri silmek için satırın sağındaki kırmızı çöp kutusunu ya da birkaç yer seçip **Sil**’i kullan. Yer silme onay sormaz; bildirimdeki **Geri al** ile o kaydı geri getirebilirsin.
- Silinen yerler hatırlanır: listeyi yeniden aktarınca eklenmezler; aktarma sonucu kaç yerin dışarıda kaldığını söyler ve **Geri getir** ile geri alınabilir. Bir yeri yalnız kategoriden çıkarmak için kategori sayfasında seçip **Kategoriden çıkar**’ı kullan.
- Kategori silerken ve bir pencereyi kaydetmeden kapatırken PlacesVault kendi onay penceresiyle sorar.

### Harita

- **Liste / Harita** düğmesi görünümdeki konumu olan bütün yerleri haritada gösterir. Yakın yerler sayılı gruplarda toplanır; bir iğneye tıklayınca yerin kartı açılır, aynı noktadaki yerler tek kartta listelenir. Arama ve filtreler haritayı da daraltır. En uzak görünümde tek bir dünya pencereyi doldurur.
- Haritayı kaydırdığında ya da yakınlaştırdığında üstte **Bu alanda ara** düğmesi çıkar. Basınca liste ve harita yalnız ekranda görünen bölgedeki yerleri gösterir; listeye geçtiğinde de bu daralma kalır ve tablonun üstünde yazar. **Alanı kaldır** daralmayı kaldırır. Seçilen alan adres çubuğunda tutulur. Bir yerin çevresindeki kayıtlar için yer penceresindeki **Yakındaki kayıtlar**’ı kullan.
- Harita ilk kez açılırken onay ister: harita görüntüleri [OpenFreeMap](https://openfreemap.org/)’ten indirilir ve OpenFreeMap IP adresini ve baktığın bölgeyi görebilir; yerlerin, notların ve listelerin gönderilmez. Tek dosyalık `PlacesVault.html` haritayı çizen MapLibre’yi de ilk açılışta jsDelivr’den indirir ve değişmediğini doğrulamadan çalıştırmaz. Onayı haritanın altındaki **Harita onayını geri al** ile kaldırabilirsin.
- Satırlardaki harita düğmesi kayıtlı Google bağlantısını veya konum kimliğini açar. Elindeki bilgi koordinatsa haritada bir işaret gösterir. Arama gerektiğinde yer adını, mevcut adresi veya yer türünü kullanır.

### Arşiv sağlığı

- Kenar çubuğundaki **Arşiv sağlığı** yedek durumunu, kopya kayıtları, onay bekleyen eski otomatik kategorileri, kategorisiz yerleri ve Haritalar’da kapanan yerleri tek pencerede, düz cümlelerle gösterir (“7 yer kalıcı olarak kapanmış”). Yanındaki sayı bakman gereken konuları sayar. Her satırdaki düğme ilgili düzeltmeyi veya filtreyi açar; açılan pencereden **← Arşiv sağlığı** ile dönersin. Eksik Google bilgileri kapalı bir grupta durur; grup kaç yerde bilgi eksik olduğunu sayar, içinde her bilgi için bir filtre ve tek bir tamamlama yolu (**Haritalar’dan tamamla** ya da **Takeout ile tamamla**) var.
- Aynı Google yerini gösteren birden fazla kayıt olduğunda **Kopya kayıtlar** satırı görünür; **Birleştir** önizlemeyi açar. Önizlemede her grubun kalacak kaydını ve birleşecek kayıtları görürsün. **Seçilenleri birleştir** listeleri, notları, etiketleri, kişisel kategoriyi ve ziyaret durumunu tek kayıtta toplar. En dolu Google ayrıntılarına sahip kayıt kalır. Kişisel kategorileri farklı olan veya Google kimlikleri uyuşmayan kayıtlar birleştirilmez; bunları elle düzenleyebilirsin. Bildirimdeki **Geri al** birleştirmeyi geri alır.

### Dışa aktar ve yazdır

- **İndir** menüsünde CSV, KML, GeoJSON, GPX veya yazdırma için seçili yerleri, mevcut görünümü ya da tüm arşivi kullanabilirsin. KML, GeoJSON ve GPX, seçilen kapsamın koordinatlı yerlerini içerir.
- **KML** dosyasında kategoriler klasör olur. Google My Maps her klasörü bir katman yapar ve en çok 10 katman alır; bu yüzden 10’dan fazla kategori varsa küçük olanlar “Diğer kategoriler” klasöründe toplanır. Her yerin açıklamasında adres, kişisel notun, Google notların ve hem Google hem Apple Haritalar bağlantısı bulunur. Dosyanın adı kapsamı izler: bir kategori görünümünden aktarırsan liste o kategorinin adını taşır.
- Yerleri telefonda açmak için KML’i Google My Maps veya Organic Maps’e, GPX’i Organic Maps gibi çevrimdışı çalışan bir harita uygulamasına aktar. KML bilgisayarda Google Earth’te de açılır. Organic Maps her dosyayı tek bir liste yapar; kategorileri ayrı listeler olarak istiyorsan her kategoriyi kendi görünümünden ayrı aktar. [Organic Maps içe aktarma kılavuzu](https://organicmaps.app/faq/bookmarks/how-to-import/)
- **Yazdır veya PDF kaydet** seçtiğin yerlerin adlarını, adreslerini ve Haritalar bağlantılarını hazırlar. Birden fazla kategori varsa listeyi kategorilere göre gruplar ve her yerin altına Google ve Apple Haritalar bağlantısı koyar. Kişisel notlarını eklemeyi ayrıca seçebilirsin. Yazdırma penceresinde **PDF olarak kaydet** seçeneğini kullan; PDF’i telefona atıp gezide kullanabilirsin.
- **JSON yedeği** tüm arşivi, kategorileri, kategori simgelerini ve aktarma geçmişini saklar.

## Kaynak kod

`extension/` Chrome eklentisini, `src/` ortak arayüzü ve veri işlemlerini içerir. `PlacesVault.html` ile eklentinin arşiv sayfasını yeniden oluşturmak için `node tools/build.mjs` çalıştır. `node tools/build.mjs --check` dağıtım dosyalarının kaynakla eşleştiğini kontrol eder. Uygulamayı kullanmak için ayrıca paket kurman gerekmez.

Adresinde ülke yazmayan yerlerin ülkesi koordinatlardan bulunur. Ülke sınırları [Natural Earth](https://www.naturalearthdata.com/) 1:50m Admin 0 verisinden (kamu malı) sadeleştirilerek `src/country-shapes.mjs` dosyasına yazılır. Bu dosyayı yenilemek için `node tools/country-shapes.mjs ne_50m_admin_0_countries.geojson src/country-shapes.mjs` çalıştır.

Harita görünümü [MapLibre GL JS](https://maplibre.org/) 6.22.0 ile çizilir (BSD-3-Clause, lisansı `vendor/maplibre-gl/LICENSE.txt`). Eklenti `vendor/maplibre-gl/` klasöründeki değiştirilmemiş npm dosyalarını kullanır; `PlacesVault.html` aynı sürümü jsDelivr'den indirir ve `src/map-view.mjs` içindeki SHA-384 özetleriyle doğrular. MapLibre'yi güncellerken dosyaları npm paketinin `dist/` klasöründen kopyala, sürümü ve özetleri `src/map-view.mjs` içinde değiştir; `test/map-view.test.mjs` özetlerin dosyalarla eşleştiğini denetler. Harita görüntüleri ve verisi: [OpenFreeMap](https://openfreemap.org/), © [OpenMapTiles](https://openmaptiles.org/), © [OpenStreetMap katkıcıları](https://www.openstreetmap.org/copyright).

Değişiklik geçmişi `CHANGELOG.md` dosyasında. Yol haritası ve diğer belgelerin dizini `docs/README.md` dosyasında.

## Testler ve kapsam

Test araçları için Node.js 22.22.2 veya üzeri bir 22.x sürümü, 24.15 veya üzeri bir 24.x sürümü ya da Node.js 26 veya üzeri kullan. `npm ci` ile geliştirme bağımlılıklarını kurduktan sonra `npm test` komutuyla tüm testleri çalıştır.

`npm run test:layout` arşivi gerçek bir tarayıcıda 640, 800, 1024, 1280, 1440 ve 1920 piksel genişlikte açar; uzun adlı yerler, kategoriler ve listelerle her sayfanın ve pencerenin yana kaymadığını, denetimlerin üst üste binmediğini ve kenardan taşmadığını ölçer. İlk kez çalıştırmadan önce `npx playwright install chromium` ile tarayıcıyı kur ya da `CHROME_PATH` ile kendi Chrome’unu göster. Her ekranın görüntüsü `test/layout/output/` klasörüne kaydedilir.

`npm run test:coverage` komutu `src/`, `extension/` ve `tools/` altındaki JavaScript dosyalarını ölçer ve ayrıntılı raporu `coverage/index.html` dosyasına yazar. `npm run test:coverage:strict` her dosyada satır, ifade, fonksiyon ve dal kapsamı için %100 eşiğini uygular. Eşik sağlanmadığında komut hata koduyla çıkar.

| Teknik | Test edilen örnekler |
| --- | --- |
| Koşul ve çoklu koşul | Geçerli Haritalar bağlantıları, koordinat çiftleri, tekrar kayıt eşleşmesi |
| Yol ve döngü | Boş, tek satırlı ve çok satırlı listeler, ZIP girişleri, indirme ve yeniden deneme |
| Sınır değer ve eşdeğer bölümleme | Puan aralığı, yorum sayısı, CSV satırları, dosya boyutu |
| Durum geçişi | Aktarmayı başlatma, duraklatma, devam etme, iptal ve arşiv yazımı |
| Karar tablosu | Kısmi aktarma, çakışan kimlikler, filtrelenen satırlar, geçersiz ZIP |

## Katkı ve güvenlik

Hata bildirimleri ve öneriler için GitHub’da bir konu (issue) aç. Kod önerisi gönderirsen testlerin (`npm test`, `npm run test:coverage:strict`) ve `node tools/build.mjs --check` kontrolünün geçmesi gerekir. Gerçek yer verisi, yedek ya da Takeout dosyası ekleme; testlerde uydurma yerler kullanılır.

Bir güvenlik açığı bulduysan herkese açık bir konu açma; nasıl bildirileceği [`SECURITY.md`](SECURITY.md) dosyasında.

## Lisans

PlacesVault [MIT lisansıyla](LICENSE) dağıtılır: ücretsizdir, herkes kullanabilir, değiştirebilir ve paylaşabilir; lisans metni kopyalarla birlikte kalmalıdır. İçindeki başka projelerin kendi lisansları geçerlidir: MapLibre GL JS (`vendor/maplibre-gl/`, BSD-3-Clause), Natural Earth sınırları (`src/country-shapes.mjs`, kamu malı). Harita görüntüleri ve verisi OpenFreeMap, OpenMapTiles ve OpenStreetMap katkıcılarına aittir.
