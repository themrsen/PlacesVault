# Değişiklikler

## Yayımlanmadı

- **Yer türleri ve etiketler (0.21.0)** 19 ana kategoride 72 alt tür, Türkçe ve İngilizce arama, yer düzenlerken en fazla üç etiket önerisi ve farklı dillerdeki eşdeğer türlerden öğrenme eklendi.
- Özgün kısa kaynak türü ve yerel kategori kararları JSON, CSV ve GeoJSON ile korunuyor. Adresle doğrulanan şehir tahminleri onay bekliyor.
- Bağımsız marka adı değerlendirmesi için `tools/brand-eval.mjs` eklendi.

- **Sana özel (0.20.0):** Seçilen bölge ve etkinliğe göre kaydedilmiş yerlerden en fazla üç öneri, eski kayıtları yeniden keşfetme, birbirinden 30 ile 800 metre uzaktaki tamamlayıcı mekânları eşleştirme ve kişisel arşiv özeti.
- **Planla ve paylaş:** Önerilerden ya da yer ayrıntılarından harita bağlantısının QR kodunu oluştur ve takvim dosyasını indir. Bütün işlemler cihazda yapılır.
- **Tartışmalar:** Fikirler, sorular, anketler ve duyurular GitHub Tartışmalar’ında. Fikirler bölümünde yazı açarken durumu, fikri ve bugün nasıl idare edildiğini soran bir form var. Konu açma sayfası fikirleri ve soruları oraya yönlendiriyor; konular (issue) hatalar ve yapılmasına karar verilen işler için kaldı.
- Yol haritasına sosyal medyada kaydedilen mekanları arşive alma üzerine yapılan araştırmanın özeti eklendi.

## 0.19.0

### Belgeler

- **Kısa README:** README artık PlacesVault’un ne olduğunu, nasıl kurulduğunu, ilk aktarmayı, yedeklemeyi ve gizliliği birkaç ekranda anlatıyor. Özelliklerin ayrıntısı `docs/kullanim-kilavuzu.md` dosyasına, derleme ve test bilgileri `CONTRIBUTING.md` dosyasına taşındı.
- **Hata ve öneri şablonları:** GitHub’da konu açarken sürüm bilgisini soran ve kişisel yer verisi eklememeyi hatırlatan şablonlar var. Güvenlik açıkları için gizli bildirim bağlantısı da aynı yerde.
- **Güvenlik:** `SECURITY.md` sürümün nerede görüldüğünü, neyin kapsam dışında olduğunu ve düzeltmelerin nerede duyurulduğunu söylüyor.
- Test örneklerindeki gerçek yer ve liste adları uydurma adlarla değiştirildi.

### Açık kaynak

- **Ücretsiz ve açık kaynak:** PlacesVault artık MIT lisanslı açık kaynak bir proje ve Chrome Web Store yerine doğrudan GitHub'dan kurulur (ZIP ya da `git clone`). Kod herkese açık bir repoda, temiz bir geçmişle başlıyor.
- **Gizlilik politikası:** Taslak olmaktan çıktı. Yürürlük tarihi var; iletişim GitHub üzerinden. Web Store'a özgü bölüm kaldırıldı.
- **Güvenlik:** Açıkların nasıl bildirileceği `SECURITY.md` dosyasında. Yedeklerin, dışa aktarılan dosyaların, Takeout arşivlerinin ve Google giriş dosyalarının repoya yanlışlıkla eklenmesini `.gitignore` engelliyor.

### Kullanım geri bildirimleri

- **Liste pizza dese de hastane hastanedir:** Bir listeyi hep aynı kategoriye ayırdıysan, o listeye gelen yeni yerler o kategoriyi alıyordu; “Napoli - Pizza” listesine kaydedilen bir hastane bu yüzden **Restoranlar**’a önerildi. Liste alışkanlığı artık yalnız listede zaten olan türden yerlere geçiyor. Türü bilinmeyen yerler için bir tahmin olarak işaretsiz geliyor, farklı türden bir yer ise listeden hiçbir şey almıyor. Hastane, klinik, eczane, diş hekimi ve veteriner için **Sağlık Hizmetleri** kategorisi eklendi. Bu yerlerin adı, kaydedildikleri listeden önce geliyor.
- **Kategoriyi silmek önerileri kapatmıyor:** Silinen bir kategorinin yerleri “bir daha önerme” diye işaretleniyordu; bu yüzden **Kategorilere ayır** onlar için görünmüyordu. Artık yeniden önerilebiliyorlar.
- **Kategorilere ayır, Kategorisiz sayfasında:** Düğme kenar çubuğundan Kategorisiz sayfasının üstüne taşındı; yanında **Yapay zekaya sor** var. Kurallarla önerilecek yer yoksa düğme pasif kalıyor ve nedenini yazıyor.
- **Önizleme sadeleşti:** “Önerim olmayan N yer için yapay zekaya sor” ve “Ayır, kalan N yeri bir daha önerme” düğmeleri kaldırıldı. Metinler: “Kategorisiz 40 yerin 39 tanesi için öneri bulundu. Düzenlemek için kategori adına tıkla.”, **Kontrol etmen gerekenler**, **Seçilenleri onayla (38)**. İşaretlenmeyen yerler bir sonraki sefer yine öneriliyor.
- **Kaynak listeyi kaldırma:** Liste sayfasındaki çöp kutusu iki seçenek sunuyor: yalnız listeyi kaldırmak ya da listeyi ve yalnız o listede olan yerleri silmek. Başka listelerde de olan yerler her durumda kalıyor; ikisi de geri alınabiliyor.
- **Kendi emojin:** Kategori penceresinde **Başka bir emoji** alanına sistemin emoji listesinden herhangi bir emoji yazılabiliyor. **Otomatik** kutusunun içindeki simge ikinci bir kutu gibi çiziliyordu; düzeltildi.
- **Aktarma geçmişi:** Her aktarma artık üç düzeyde okunuyor: ad ve tarih; okunan ve yeni eklenen yerleri söyleyen tek satır; yalnız bakılacak bir şey varsa turuncu bir uyarı satırı. Yan yana duran çok sayıda benzer etiket kaldırıldı, “Tamamlandı” etiketi yalnız sorun olduğunda yerini bir uyarıya bırakıyor.
- **Eklentide düğme üzerine gelince:** Dolu düğmenin (**Listeyi aktar**, **Haritalar’ı aç**) üzerine gelince yazısı neredeyse görünmez oluyordu. Düzeltildi; görünüm testi artık her düğmenin üzerine gelip yazının okunur kaldığını ölçüyor.
- Arşiv sağlığındaki **Yerleri gör** düğmesi kaldırıldı. Haritadaki alan çubuğunun metni: “Liste ve harita yalnızca haritada seçtiğin alandaki yerleri gösteriyor.”
- Kuş uçuşu mesafeler bilinen şehir arası uzaklıklarla (Londra–Paris 343,6 km, Madrid–Barselona 505 km) sınanıyor.

### Kasa ve gezi defteri

- **Arşiv silinmeye karşı korunuyor:** Disk dolduğunda Chrome bazı sitelerin verilerini kendiliğinden silebilir. Eklenti artık `unlimitedStorage` iznini kullanıyor; tek dosyalık sayfa da tarayıcıdan verisini saklamasını istiyor. Gizlilik politikasının izin listesine eklendi.
- **Ne değişti?** Aynı listeyi yeniden aktarınca özet son aktarmadan beri değişenleri gösteriyor: yeni yerler, listede artık görünmeyen yerler ve Haritalar’da kalıcı olarak kapanan ya da kaldırılan yerler. Değişiklik yoksa bunu söylüyor. Kapanan yerler Aktarma geçmişinde de turuncu bir etiketle görünüyor. “Bu okumada görünmeyen eski kayıt” satırının adı “Listede artık görünmeyen” oldu.
- **Bu alanda ara:** Haritayı kaydırınca ya da yakınlaştırınca çıkan düğme, listeyi ve haritayı ekrandaki bölgeye daraltıyor. Daralma listeye geçince de kalıyor, tablonun üstünde yazıyor ve adres çubuğunda tutuluyor. Boş bir bölgede harita açık kalıyor; başka yere kaydırıp yeniden arayabilirsin.
- **Otomatik yedek görünür:** Arşiv sağlığı, yedeğin yanında otomatik yedeğin açık olup olmadığını yazıyor. Yedek alındığında ya da otomatik yedek açılıp kapandığında Arşiv sağlığı ve kenar çubuğundaki sayı hemen güncelleniyor; önceden sayfa yenilenene kadar eski durumda kalıyordu.
- **Simge çakışması:** Otomatik simge, başka bir kategorinin zaten kullandığı bir simgeyi tekrar vermiyor; onun yerine adın ilk harfini gösteriyor. Elle seçilen simge her zaman önce gelir. Antikacılar artık müzelerle aynı simgeyi değil 🏺 alıyor.
- **Telefona taşıma:** İndir penceresinde GPX satırı telefondaki çevrimdışı harita uygulamalarını anıyor; README telefonda açmanın yolunu anlatıyor.
- **Görünüm testi:** `npm run test:layout` arşivi gerçek bir tarayıcıda altı genişlikte açıp sayfaların yana kaymadığını, denetimlerin üst üste binmediğini ve kenardan taşmadığını ölçüyor. CI’da ayrı bir iş olarak çalışıyor ve ekran görüntülerini saklıyor. İlk çalıştırmada bir hata buldu: kategori sayfasında dar pencerede ekran okuyucu etiketi tablonun dışına taşıyor, sayfa yaklaşık 300 piksel yana kayıyordu. Düzeltildi.

### Arayüz yenilemesi

Bu turda masaüstü ekranlar baştan sona denetlendi: 1024, 1280, 1440 ve 1920 piksel genişlikte her ekran, pencere ve eklenti penceresi ele alındı. Amaç, aynı işi yapan öğelerin her yerde aynı görünmesi, ekranın sadeleşmesi ve her pencereden geri dönülebilmesi.

- **Tek satırlık araç çubuğu:** Arama, Liste/Harita, sıralama ve **Filtreler** tek satırda. Filtreler kendi panelinde açılıp kapanır. Düğmede kaç filtrenin açık olduğu yazar, panelde **Filtreleri temizle** bulunur ve bu düğme aramaya dokunmaz. Panelin açık mı kapalı mı olduğu hatırlanır. Filtreli bir adresle ya da Arşiv sağlığından gelindiğinde panel açık gelir.
- **Sade sayfa başlığı:** Başlıkta yalnız **İndir** ve **Yer ekle** kaldı. **Arşiv sağlığı** ve **Aktarma geçmişi** kenar çubuğunun altına, **Nasıl çalışır?** bağlantısının yanına taşındı. Sayfa başlığı kenar çubuğundaki adla aynı: **Tüm yerler**. Yakındaki kayıtlar ile görülmeyen kayıtlar görünümlerinde başlığın üstünde **← Tüm yerler** bağlantısı var.
- **Kategori seçici:** **Kategori ata** penceresindeki tarayıcı listesi, çalışan bir seçiciyle değiştirildi. Kategoriler simgeleri ve kaç yer içerdikleriyle listelenir. Yazdıkça liste daralır. Yeni bir ad yazınca ilk satır **“…” kategorisini oluştur** olur. Yön tuşları ve Enter çalışır. Escape önce listeyi, ikinci basışta pencereyi kapatır. Kategoriyi kaldırmak artık boş alanla olmuyor; açıkça **Kategorisiz bırak** seçiliyor. Yer düzenleme penceresi aynı seçiciyi kullanır.
- **Satırdan kategori:** Tablodaki kategoriye ya da “Kategorisiz” yazısına tıklamak o yer için seçiciyi açar. Bir yerin kategorisini değiştirmek için onu seçip alttaki çubuğu kullanmak gerekmez.
- **Kategori simgeleri:** Yeni bir kategori eklerken ya da bir kategoriyi düzenlerken simgesini seçebilirsin. **Otomatik** seçeneği, simgeyi eskisi gibi addan bulur. Seçilen simge kenar çubuğunda, satırlarda, haritada ve önizlemelerde kullanılır. Kategoriyle birlikte yeniden adlandırılır ve JSON yedeğine girer. Yedekten eklerken, bu arşivde zaten seçili olan simgeler korunur.
- **Seçili yerler çubuğu:** Yer seçince açılan çubuk artık tablonun üstünde yer açmıyor; pencerenin altında yüzer. Böylece seçim yapınca tablo aşağı kaymıyor.
- **Geri dönülebilen pencereler:** Başka bir pencereden açılan pencere, başlığının üstünde geri dönüş bağlantısı gösterir. Bu yollar eklendi:
  - **Yer ekle → Elle ekle** ekranından Yer ekle penceresine
  - **Kategorilere ayır → Yapay zekaya sor** ekranından önizlemeye
  - **Yapay zeka → Önce Kategorilere ayır** ekranından yapay zeka penceresine
- **Yer ekle penceresi:** Simgeler küçüldü. Her yol tek satırda: simge, ne olduğu ve başlatan düğme. Başlıklar yeniden yazıldı: **Google Haritalar listesi**, **Dosya yükle**, **Tek yer**. **Takeout ile tamamla** düğmesinin adı **Takeout ile eksikleri tamamla** oldu ve ne yaptığı altında yazıyor. Elle eklenen yerin penceresinin başlığı artık **Yeni yer**; önceden Yer ekle penceresiyle aynı başlığı taşıyordu.
- **Aktarma geçmişi:** Her aktarmada kaynağın simgesi ve durum etiketi var. Sayılar yan yana küçük etiketler (çip) olarak duruyor; yeni eklenenler yeşil, eksikler turuncu. Açılan ayrıntılar başlığın hizasında başlar. Listenin başında kaç aktarma olduğu yazar. Boş geçmiş için açıklayıcı bir boş durum eklendi.
- **Yakındaki kayıtlar:** Yarıçap seçicisinin yazısı üç satıra kırılıyordu. Yerine 1 / 5 / 20 / 50 km düğmeleri geldi (segmented control). Başlığın altında seçilen yarıçap yazar. **Yakındaki kayıtlar** ve **Google Haritalar’da aç** yer penceresinin en üstüne taşındı.
- **Yapay zekayla ayır:** Adımlar numaralı. Kapsam seçenekleri kart görünümünde. Cevabı yapıştırırken kaç yerin okunduğu hemen yazar. **Cevabı oku** düğmesinin adı **Önerileri önizle** oldu. Kurallarla önerilecek yer varken kenar çubuğunda yalnız **Kategorilere ayır** görünür; önizleme kalan yerler için yapay zekayı kendisi önerir.
- **Nasıl çalışır?** penceresinin başlığı artık düğmeyle aynı. Pencere üç bölüme ayrıldı: Google Haritalar’dan aktarma, Google Takeout ve yerlerin nerede durduğu. Açıldığı yere göre ilgili bölüm açık gelir.
- **Harita:** Geniş pencerede uzaklaşınca dünya iki kez yan yana görünüyordu. Artık en uzak görünümde tek bir dünya pencereyi doldurur ve bu sınır pencere boyutuyla birlikte değişir.
- **Eklenti penceresi:**
  - Son aktarmanın sonucu artık hep açık kalmıyor. Kartın köşesindeki **×** ile kapatılabilir ve yarım saat sonra kendiliğinden kaybolur. Devam ettirilebilecek bir taslak ise, devam edilene ya da silinene kadar kalır.
  - Sonuç yokken üç adımlık bir rehber görünür. Haritalar’da olup olmadığına göre sıradaki adım öne çıkar.
  - Kartın başında liste adı ve durum etiketi var: Aktarılıyor, Tamamlandı, Kısmi, Duraklatıldı.
  - Aktarma sürerken “Haritalar sekmesini açık tut, bu pencereyi kapatabilirsin” notu görünür.
  - Başka bir sitedeyken iki dolu düğme yan yana çıkıyordu; artık yalnız biri dolu.
  - Düğmeler, boşluklar ve yazı boyları arşivle aynı ölçülerde.
- **Daha okunur metinler:** “Yerlerim’e eklenen” yerine “Arşive eklenen”, sağlık penceresinde “Yedek” yerine “Henüz yedek yok” ya da “Yedek güncel” yazıyor. Önizlemedeki “yeni” etiketi büyük harfle başlıyor. Sıralamada “Ada göre (A–Z)” ve “En yakın” seçenekleri var.
- **Tarayıcının Geri ve İleri tuşları:** Bir pencere açıkken Geri’ye basınca arkadaki sayfa değişiyor, pencere açık kalıyordu. **Kategoriyi düzenle** penceresinde bu yüzden **Kaydet**, pencerenin açıldığı kategoriyi değil o an arkada görünen kategoriyi yeniden adlandırabiliyordu. Artık Geri ve İleri, açık pencereyi köşesindeki × gibi kapatır; kaydedilmemiş bir değişiklik varsa önce sorar. Kategori penceresi de her durumda hangi kategori için açıldıysa onu değiştirir ya da siler.
- **Dar pencereler:** 960 pikselden dar pencerelerde kategori sütunu genişledi. Kategori adı sütuna sığmazsa artık kelimenin ortasından bölünmüyor, sonu “…” ile kısalıyor ve tam ad düğmenin ipucunda görünüyor.
- **Tek bir ses:** Uygulama bazı yerlerde birinci tekil şahısla konuşuyordu (“önerim var”, “tahmin ettim”, “göstermeyeceğim”), bazı yerlerde konuşmuyordu. Aynı bilgi Arşiv sağlığında “önerim var”, önizlemede “öneri var” diye geçiyordu. Hepsi tek bir dile çekildi: “öneri var”, “tahmin edildi”, “bir daha önerilmeyecek”. Böylece kopyala-yapıştırla kullanılan yapay zekayla PlacesVault’un kendisi birbirine karışmıyor.
- **Bir daha önerme:** Önizlemedeki **Ayır, kalan N yeri kategorisiz bırak** düğmesi, birincil düğmeyle aynı işi yapıyormuş gibi okunuyordu; işaretlenmeyen yerler iki durumda da kategorisiz kalıyor. Asıl fark bu yerlerin bir daha önerilmemesi. Düğmenin adı artık **Ayır, kalan N yeri bir daha önerme**.
- Arşiv sağlığında otomatik kategoriler satırının açıklaması “Eski sürüm eklerken otomatik atadı” yerine “PlacesVault’un eski bir sürümü aktarırken atadı”.

### Tasarım sistemi

- **Kontrast:** Form alanlarının, açılır listelerin ve görünüm düğmelerinin kenarlığı arka plana karşı 1,3:1’den 3,2:1’e çıktı (WCAG 1.4.11). Soluk metin rengi kenar çubuğunda da 4,5:1’i geçiyor. Kenar çubuğundaki kaydırma gölgesi kısaldı ve hiçbir zaman tam şeffaflaşmıyor; son görünen menü öğesi artık devre dışıymış gibi durmuyor.
- **Tek ok simgesi:** Yer penceresi, İndir ve Takeout önizlemesindeki açılır kutular artık tarayıcının kenara yapışık okunu değil, arşivin kendi okunu kullanıyor. Açılır bölümlerin (“Harita bağlantısı”, “İstemi göster”…) üçgen işaretleri de açılınca dönen aynı oka döndü.
- **Token’lar:** Yazı boyutları elle yazılan 109 piksel değeri yerine `--text-*` ve `--heading-*` token’larını kullanıyor. Hareket (`--ease-out`, `--duration-*`), kontrol yüksekliği, onay kutusu boyutu, yükseltilmiş gölge ve form kenarlığı için yeni token’lar eklendi. Neredeyse aynı tondaki iki yeşil metin rengi birleştirildi. Kullanılmayan renkler (`--success`, `--attention`, `--neutral-mark`) kaldırıldı.
- **Düğmeler:** İkincil düğmelerin kenarlığı belirginleşti. Sil düğmelerinde çöp kutusu simgesi var. Satırdaki çöp kutusu kırmızı ve üzerine gelince kırmızı zemin alıyor. Tablo onay kutuları 24 pikselden 18 piksele indi. Kategori ve yer pencerelerine **Vazgeç** düğmesi eklendi.
- **Hareket:** Pencereler hafifçe yükselerek açılıyor; arka plan aynı hızda kararıyor. Bildirimler, filtre paneli, açılır listeler ve seçili yerler çubuğu kısa bir geçişle geliyor. Basılan düğme bir piksel iniyor. “Daha az hareket” tercihi olanlarda hepsi kapalı.
- **Boşluklar:** Pencere başlıkları, gövdeleri ve altlıkları 4 piksellik ızgaraya oturtuldu (16/24/12). Ana içerik genişliği 1400’den 1480 piksele çıktı.

### Düzeltmeler

- **Yapay zekanın cevabı her zaman doğru yere gider:** 0.18.0'da yerlerin kodları birbirine bağlıydı. Aynı kodu alacak iki yerden biri silinince ya da sonradan eklenince öbürünün kodu değişebiliyordu. Bu yüzden daha önce kopyalanan bir istemin cevabı başka bir yere öneri olarak düşebiliyordu. Artık her yerin kodu yalnız kendi kimliğinden çıkıyor. Silinen bir yerin kodu "bu arşivde yok" sayılıyor. Sonradan eklenen bir yer bir kodu paylaşırsa o kod hiçbir yere eşlenmiyor. Kodların çoğu 0.18.0'dakiyle aynı kalıyor. Yalnız aynı beş harfle başlayan yerlerin kodu altı ya da daha çok harfli oluyor.

## 0.18.0

Bu sürümde iki yeni özellik var: yerleri **haritada görmek** ve kategorisiz kalan yerleri **kendi yapay zekana sordurmak**. İkisi de sen istemeden hiçbir şeyi dışarı göndermez. Harita, açmayı onayladığında OpenFreeMap'ten harita görüntüleri indirir; yerlerin, notların ve listelerin gönderilmez. Yapay zeka için PlacesVault yalnız kopyalayabileceğin bir metin hazırlar; metni nereye yapıştıracağına sen karar verirsin.

### Harita

- **Liste ve Harita:** Arama kutusunun yanındaki **Liste / Harita** düğmesi, görünümdeki konumu olan bütün yerleri (yalnız o sayfadakileri değil) bir OpenStreetMap haritasında gösterir. Yakın yerler sayılı gruplarda toplanır; gruba tıklayınca harita yaklaşır. Bir iğneye tıklayınca yerin kategorisi, puanı, yorum sayısı, adresi, **Ayrıntılar** ve Google Haritalar bağlantısı açılır. Aynı noktaya kaydedilmiş yerler ("Burada 3 yer var") tek kartta listelenir. Arama ve filtreler haritayı da daraltır; harita yeni yerlere göre yakınlaşır. Haritanın altı kaç yerin haritada olduğunu ve kaçının konumu olmadığını yazar. Seçim adres çubuğunda `gorunum=harita` olarak durur.
- **Önce onay:** Harita ilk açılışta ne olacağını anlatan bir kart gösterir ve **Haritayı aç** demeden hiçbir şey indirmez. Harita görüntüleri ücretsiz ve hesap gerektirmeyen OpenFreeMap'ten gelir; OpenFreeMap IP adresini ve baktığın bölgeyi görebilir. Onay bu tarayıcıda hatırlanır; haritanın altındaki **Harita onayını geri al** ile kaldırılır.
- **Tek dosyada doğrulanmış indirme:** Eklenti haritayı çizen MapLibre GL JS 6.22.0'ı kendi içinde taşır. Tek dosyalık `PlacesVault.html` dosyayı büyütmemek için MapLibre'yi harita ilk açıldığında jsDelivr'den indirir; tarayıcı dosyayı ancak sabit SHA-384 özetiyle eşleşirse çalıştırır. Bağlantı yoksa ya da bir dosya değişmişse harita açılmaz, **Yeniden dene** düğmesi çıkar.

### Yapay zekayla kategorilere ayır

- **Kopyala, yapıştır, önizle:** Kenar çubuğundaki **Yapay zekayla ayır** (ve Arşiv sağlığındaki **Yapay zekaya sor**) bir istem hazırlar. İstemi kullandığın yapay zeka sohbetine (ChatGPT, Claude, Gemini…) yapıştırıp cevabı geri yapıştırırsın; **Cevabı oku** cevabı **Kategorilere ayır** önizlemesinde açar ve neyin uygulanacağına sen karar verirsin. **Geri al** hepsini geri alır.
- **Kapsam:** **Kategorisiz yerler** ya da **Tüm yerler**. Tüm yerlerde yapay zekanın değiştirmek istediği kategoriler ayrı ve işaretsiz bir **Kategorisi değişecekler** bölümünde gelir; aynı kalanlar gösterilmez. Kurallarla önerilebilecek yerler varsa pencere önce **Kategorilere ayır**'ı önerir; yapay zeka geri kalanlar içindir.
- **Ne gider:** İstemde yalnız yerin adı, Google türü, şehri ve ülkesi (tüm yerlerde şu anki kategorisi de) bulunur. Notlar, adresler, koordinatlar ve listeler bulunmaz. Konumu yalnız koordinat olan iğneler istemin dışında kalır. 150'den fazla yer bölümlere ayrılır; cevaplar alt alta yapıştırılabilir.
- **Esnek okuma:** Cevap satır satır, Markdown tablosu, liste ya da JSON olabilir. Her yerin kısa ve sabit bir kodu olduğu için eski bir istemin cevabı da eşleşir. Emin olunmayan cevaplar ("?", "Kategorisiz"), bu arşivde olmayan kodlar ve ikinci kez verilen cevaplar sayılır ve önizlemenin başında yazılır. Önizleme açıkken elle değiştirdiğin bir yere dokunulmaz.

### Kategoriler

- **Doğru çalışan onay kutuları:** **Kategorilere ayır** önizlemesinde her kategori satırının kutusu yerlerini temsil eder: hepsi seçiliyse işaretli, bir kısmı seçiliyse yarım, hiçbiri seçili değilse boş. Önceden tahmin satırları işaretsiz gelirken altındaki yerler işaretli geliyordu; tek bir yeri seçmek bütün satırı uygulayabiliyordu.
- **Kalanları kategorisiz bırak:** Önizlemenin altındaki yeni düğme ("Ayır, kalan 5 yeri kategorisiz bırak") seçtiklerini uygular, kalanları kategorisiz bırakır ve onlar için öneri göstermeyi bırakır. Hiçbir kategoriye girmeyen ya da sonraya bırakmak istediğin yerler için. **Geri al** ikisini de geri getirir.
- **Daha çok Google türü:** En sık kategorisiz kalan Türkçe türler tanınıyor: tatlıcı, pastane, kurabiyeci ve şekerci; kafeterya, gastropub ve şarap evi; büfe; bakkal ve küçük dükkanlar; bazilika ve manastır; stadyum ve spor alanları; etkinlik mekânları. "Hamburger", "Helal", "Biftek", "Mantı" gibi kısa mutfak etiketleri ayrı kategori olmak yerine restoran sayılır. Tür diye okunmuş fiyat aralıkları ("L 20–40") temizlendi.
- **Her kategoride emoji:** Hazır kategoriler dışındaki kategoriler de adlarındaki bir kelimeden emoji alır ("Tatlı Dükkanı", "Hamburger", "Napoli - Pizza").
- **Sade önizleme:** "Bu yerler için öneri yok" satırı ve altındaki iki inceleme düğmesi kaldırıldı.

### Kategori sayfaları

- **Ayrıntı sütunları:** Kategori sayfasındaki tablo, Kaynak listeler yerine **Puan**, **Yorum**, **Ziyaret**, **Kişisel etiketler** ve **Google kategorisi** sütunlarını gösterir. Kaynak listeler yerin ayrıntılarında duruyor.
- **Sütunları gizle:** Filtrelerdeki **Sütunlar** menüsünden istediğin sütunu gizleyebilirsin; gizlediğin sütun sen yeniden gösterene kadar gizli kalır. **Tümünü göster** hepsini geri getirir. Pencere darsa tablo yana kayar, yer adı ve seçim kutusu yerinde kalır. Telefonda sütunlar adın altındaki satıra katlanır.

### Ülke ve şehir

- **Koordinattan ülke:** Google kişinin kendi ülkesini adrese yazmıyor; bu yüzden ev ülkesindeki yerlerin çoğu ülke filtresinde eksik görünüyor, şehir sayısıyla ülke sayısı tutmuyordu (şehir listesinde Madrid kalabalıkken İspanya'da birkaç yer). Adresinde ülke olmayan yerlerin ülkesi artık koordinatlarından, çevrimdışı ülke sınırlarıyla bulunur. Adreste ülke yazıyorsa o kullanılır. Tek parçalı adresler, "… yakınında" biçimi ve iki dilli (örneğin Bask) yer adları da doğru okunuyor.

### Liste ve pencereler

- **Daha sade tablolar:** Yer adının solundaki iğne simgesi kaldırıldı. Kategorisiz görünümünde hep boş kalan Kişisel kategori sütunu yok. Google kategorileri filtresi kaldırıldı. **Arşiv sağlığı** düğmesindeki onay işareti yalnız bakılacak bir şey kalmadığında görünür.
- **Yeri düzenle penceresinde kaydırma:** Açtığın bölüm görünür olacak kadar kayar ve başlığı ekranda kalır. Pencereler her açılışta en üstten başlar; pencere içinde kaydırmak arkadaki sayfayı kaydırmaz.
- **Telefonda:** Kenar çubuğundaki "Yalnız bu tarayıcıda" uyarısı artık **Kategorisiz** düğmesinin üstüne binmiyor. Arama kutusu kendi satırında; Liste / Harita ve Filtreler altında.

### Haritalar’dan aktarma

- **Yıldızlı yerler:** Google, Yıldızlı yerler listesini liste kimliği olmadan tutuyor; konumları tek seferde veren yanıt ise bu kimlikle isteniyor. Bu yüzden Yıldızlı yerlerde yerler tek tek açılarak okunur. Eklenti artık bunu aktarma sırasında söylüyor ve sonuçta Google Takeout'taki **Maps (your places)** dosyasını öneriyor: o dosyada bütün yıldızlı yerler konumlarıyla birlikte tek seferde var.

### Geliştirme

- **Ülke sınırları:** `src/country-shapes.mjs`, Natural Earth 1:50m verisinden (kamu malı) `node tools/country-shapes.mjs` ile üretilir.
- **MapLibre:** `vendor/maplibre-gl/` npm paketindeki dosyaların değiştirilmemiş kopyası ve lisansı. Bir test, `src/map-view.mjs` içindeki özetlerin bu dosyalarla eşleştiğini denetler. Sayfaların güvenlik kuralı yalnız OpenFreeMap'e ve tek dosyada jsDelivr'e bağlantıya izin verir.

## 0.17.0

Bu sürümde iki davranış değişti. **Yer eklemek artık kategori yazmıyor:** PlacesVault önerir, **Kategorilere ayır** önizlemesinde sen onaylarsın. Eski sürümlerin otomatik atadığı kategoriler **Otomatik atananlar** görünümünde durmaya devam eder. **Sil yeri gerçekten siler:** silinen yer hatırlanır ve listeyi yeniden aktarınca geri gelmez; yeri arşivde tutup yalnız kategorisini kaldırmak için **Kategoriden çıkar** var. Bu sürümün JSON yedekleri silinen yerleri de taşır; eski sürümler bu bilgiyi yok sayar, yedeği yine okur.

### Kategoriler

- **Kategorilere ayır:** Yer eklemek artık kategori yazmaz. Aktarma sonucu "Bunlardan 240 yeri 9 kategoriye ayırabilirim" der; **Önizle** ile pencere açılır. Google türünden gelen kategoriler işaretli gelir; her satırda yer sayısı, ilk üç yer ve tümünü gösteren liste var. Arşivde henüz olmayan kategoriler **yeni** etiketi taşır; kategori adını üzerine yazarak değiştirebilirsin. Adından veya liste adından tahmin edilen yerler **Emin olmadıklarım** bölümünde, işaretsiz ve kategori kategori bekler; yerleri tek tek çıkarabilirsin. Düğme kaç yerin ayrılacağını yazar ("240 yeri ayır"); bildirimdeki **Geri al** hepsini geri alır ve boş kalan yeni kategorileri siler. Aynı pencere kenar çubuğundaki **Kategorilere ayır** düğmesinden ve Arşiv sağlığından her zaman açılır. Elle seçtiğin veya kaldırdığın kategorilere dokunulmaz. Eklentinin aktarma özeti de kaç yer için öneri olduğunu söyler.
- **Uzun Google türleri:** "Arkeoloji müzesi", "Butik otel", "Science museum", "Museo de arte" gibi türler baştaki ya da sondaki asıl kelimeden tanınır. "Kitapçı ve kafe" gibi iki türü birleştirenler kararsız kalır. Bilinmeyen bir türden en az 8 yer varsa (örneğin şarap imalathaneleri) o tür adıyla yeni bir kategori önerilir.
- **Daha isabetli kategori önerileri:** Google türü olmayan yerlerde ad ve liste adı daha iyi okunuyor. Türkçe ekler ("Parkı", "Kahvecisi", "Tatlıcılar"), İspanyolca, Portekizce, İtalyanca ve Yunanca yer türü kelimeleri ("Trattoria", "Pastelaria", "Miradouro", "Psarotaverna") tanınıyor. Adında iki tür geçen yerlerde öncelik sırası var: konaklama, yeme içme, müze ve kültür, sonra park, plaj ve tarihî yerler ("Beach Bar" bar, "Park Otel" otel, "Castle Museum" müze).
- **Alışkanlıklarından öğrenme:** Kategori önerileri, onayladığın kategorilere bakarak kendi kategori adlarını kullanır (restoranları "Yeme içme"ye koyuyorsan yeni restoranlar da oraya önerilir). Tutarlı biçimde kategorilediğin bir Google listesi, adından türü anlaşılmayan yeni yerleri için o kategoriyi önerir.
- **"Türk" yerine "Türk restoranı":** Google kayıtlı liste kartlarında restoranların türünü kısaltır ("Türk", "Italian", "Mexicano"). Bu kısa etiketler artık restoran sayılır ve tam adıyla görünür ("Türk restoranı", "Italian restaurant", "Restaurante mexicano"). "Vegan" gibi birden çok dilde aynı yazılan etiketlerde dil, arşivdeki öteki Google türlerinden anlaşılır. Arşivdeki eski kayıtlar da açılışta düzelir; bu yerler **Kategorilere ayır**'da restoranlara önerilir.
- **Kategoriden çıkar:** Kategori sayfasında seçili yerler için **Kategoriden çıkar** düğmesi var. Yerler arşivde kalır, kategorisiz olur ve **Kategorilere ayır** onlara yeniden kategori önermez.
- **Kategori sayfaları:** Kategorinin emojisi başlığın yanında. Her satırda tekrar eden emoji ve "Kişisel kategori" sütunu kategori sayfasında gösterilmez.

### Haritalar’dan aktarma

- **Konumlar tek seferde:** Haritalar'dan aktarırken konumlar ve Google bağlantıları, Google'ın haritadaki iğneler için indirdiği liste verisinden okunur. Yüzlerce yer saniyeler içinde tamamlanır; hiçbir yer tek tek açılmaz. Google bu veride yerin kaydedildiği andaki adını tutar; adı sonradan değişen yerler listedeki sıralarına göre eşleşir. Veride bulunmayan ya da kimliği çelişen yerler eski yöntemle, tek tek açılarak okunur. Tablodaki "Google Haritalar'da aç" bağlantısı böylece ada göre arama yerine yerin kendisini açar.
- **Google'a kaydetme tarihi:** Haritalar'dan aktarırken her yerin Google listesine kaydedildiği tarih de okunur ve yerin ayrıntılarında "Google'a kaydedildi" satırında görünür. Yeni **En eski kaydedilenler** sıralaması, yıllardır bekleyen kayıtları başa getirir. Bir yer birkaç listedeyse en eski tarih kalır. Daha önce aktarılmış yerler, liste yeniden aktarılınca tarihlerini alır. Google'da yazdığın notlar da aynı veriden okunur; sayfadan okunamayan notlar buradan tamamlanır.
- **Sakin aktarma penceresi:** Aktarma sürerken tek bir **Durdur** düğmesi var. Basınca üç seçenek açılır: okunan yerleri kaydet, duraklat, kaydetmeden çık. Yerlerimi gör ve Aktarma geçmişi aktarma bitince görünür. Yükleme sırasında kaç yerin okunduğu yazılır.
- **Dürüst sonuç:** Yer ayrıntıları okunamayınca sonuç uyarı rengine döner ve nedenini söyler: üç yer üst üste açılamadı, adım durdu, yerler yine de kaydedildi. Sıfır olan satırlar gizlenir. Eksik bilgiler "12 yerde yok" biçiminde yazılır.

### Liste, arama ve filtreler

- **Ülke ve şehir filtresi:** Tek seçimli şehir menüsünün yerine iki aranabilir, sayılı liste var: **Ülke** ve **Şehir**. Birden çok ülke ya da şehir seçilebilir; şehir listesi yalnız seçili ülkelerin şehirlerini gösterir. Şehri ya da ülkesi kayıtlı olmayan yerlerde ikisi adresten okunur ("28014 Madrid, España", "34710 Kadıköy/İstanbul", "London SW1A 1AA", "New York, NY 10001"). Ülke adları tek bir Türkçe adda birleşir: "Spain", "España" ve "ES" hepsi **İspanya**. Google kişinin kendi ülkesini adrese yazmadığı için "Kadıköy/İstanbul" biçimindeki adresler **Türkiye** sayılır. Arama da ülkenin Türkçe adını tanır: "ispanya madrid" adresi İspanyolca yazılmış yeri bulur. Seçim adres çubuğunda `ulke` ve `sehir` olarak durur; eski `sehir=` bağlantıları çalışmaya devam eder.
- **Birden çok Google kategorisi:** Google kategorisi filtresi aranabilen, sayılı, onay kutulu bir listeye dönüştü; "Kafe" ve "Pastane"yi aynı anda seçebilirsin. En kalabalık türler üstte. Seçim adres çubuğunda da durur.
- **Satırda adres yok:** Satırın ikinci satırı yalnız puan, yorum sayısı, Google türü, ziyaret durumu ve etiketleri gösterir. Adres yerin ayrıntılarında duruyor; aramada bulunmaya devam eder.
- **Silme:** Fareyle bir satırın üzerine gelince çöp kutusu simgesi çıkar. Birkaç yer seçince üstteki çubukta **Sil** düğmesi var; birden fazla yer silinmeden önce sorulur. Silinen yerler bildirimdeki **Geri al** ile geri gelir.
- **Silinenler geri gelmez:** Silinen yer hatırlanır; aynı Google listesini ya da Takeout'u yeniden aktarınca eklenmez. Aktarma sonucu "3 yer daha önce sildiğin için eklenmedi" der ve **Geri getir** düğmesi sunar; aynı düğme Aktarma geçmişinde de durur. Eklentinin aktarma özeti de bu sayıyı gösterir. Bir yeri elle yeniden eklemek silme kaydını unutturur. Silinenler JSON yedeğine de girer.
- **Klavyeyle kullanım:** Satırdaki **Sil** ile bir yer silinince odak alttan yukarı kayan satıra geçer; arama ya da filtre boş kalırsa arama kutusuna. Birkaç yer birden silinince odak bildirimdeki **Geri al**'a gider. Ülke, şehir ve Google kategorisi listeleri Tab ile dışarı çıkınca kapanır. Kenar çubuğundaki **Kategorilere ayır** düğmesi ekran okuyucuda görünen adıyla okunur; öneri sayısı ek açıklama olarak gelir.
- **Büyük arşivde hız:** Arşiv sağlığı, eksik bilgileri her görünüm değişiminde baştan sayıyordu. Artık yalnız yerler değişince sayıyor. 6.000 yerlik bir arşivde görünüm değiştirmek 0,17 saniye yerine 0,06 saniyenin altında donuyor; sayfa açılışı da hızlandı.

### Kenar çubuğu ve pencereler

- **Yer ekle ve İndir:** "İçe aktar" düğmesinin adı **Yer ekle**, "Dışa aktar"ınki **İndir** oldu. Yer ekle penceresi üç yolu ayrı kartlarda gösterir: Google Haritalar'dan (eklentide), dosyadan ve elle. Ayrı "Tek yer ekle" düğmesi bu pencerenin **Elle ekle** kartına katıldı.
- **Daha okunur Arşiv sağlığı:** Renkli noktaların yerine simgeler var. Satırlar düz cümle: "Bakman gereken 2 şey var", "7 yer kalıcı olarak kapanmış", "92 yerin puanı yok". Eksik Google bilgileri kapalı tek bir grupta; grup bilgisi eksik yerleri bir kez sayar ("111 yerde eksik bilgi var") ve tek bir tamamlama yolu sunar: eklentide **Haritalar'dan tamamla**, HTML dosyasında **Takeout ile tamamla**. Önerilecek kategori yoksa satır boş bir pencere açmaz, kategorisiz yerleri gösterir.
- **Arşiv sağlığına dönüş:** Arşiv sağlığından açılan Yedekleme, Kopya kayıtlar ve Kategorilere ayır pencerelerinin başlığında **‹ Arşiv sağlığı** düğmesi var; pencereyi kapatmadan geri dönülür.
- **Önce dosya, sonra karar:** Yedekten geri yüklerken önce **Yedek dosyası seç**ilir. Pencere yedekte kaç yer olduğunu ve tarihini yazar, sonra iki seçeneği sonuçlarıyla gösterir: "Eksik yerleri ekle: 12 yer eklenir; şu anki yerlerin kalır" ve "Yedekteki haline döndür: sonradan eklenen 5 yer silinir". Güvenli seçenek seçili gelir; düğme ne olacağını söyler ("12 yeri ekle", "Arşivi değiştir"). Üstteki düğmenin adı **Yedek indir** oldu.
- **Daha açık depolama metni:** Kenar çubuğunun altındaki "Bu tarayıcıda saklanır" yerine **Yalnız bu tarayıcıda** yazıyor. Üzerine gelince yerlerin hiçbir sunucuya gönderilmediği, başka bir bilgisayara ya da tarayıcıya yedekle taşındığı açıklanır.
- **Daraltılan Kaynak listeler:** Kenar çubuğundaki **Kaynak listeler** başlığına tıklayınca bölüm kapanır; tercih bir sonraki açılışta hatırlanır.
- **Yumuşak kaydırma geçişi:** Kenar çubuğu kaydırıldığında üst ve alt kenardaki satırlar renkli bir şeritle kesilmek yerine yumuşakça saydamlaşır; geçiş daha uzun.

### İndirme ve gezi

- **KML:** İndir menüsünde yeni **KML** kartı. Kategoriler klasör olur, kategorisiz yerler en sonda. Her yerin açıklamasında adres, kişisel not, Google notları ve iki bağlantı var: Google Haritalar ve Apple Haritalar. Dosya Google My Maps, Google Earth ve Organic Maps'te açılır. My Maps her klasörü bir katman yapıp yalnız ilk 10 katmanı aldığı için dosyada en çok 10 klasör olur: en kalabalık dokuz kategori kendi klasöründe, kalanlar "Diğer kategoriler" klasöründe ve her yerin açıklamasında kendi kategorisiyle. Belgenin adı kapsamı izler (tüm arşiv, mevcut görünümün adı ya da "Seçili yerler"), böylece bir kategori görünümünden alınan dosya o adla liste olur. Koordinatı olmayan yerler dosyaya giremez; kart kaçının dışarıda kaldığını söyler.
- **Gezi kağıdı:** **Yazdır veya PDF kaydet** birden fazla kategori içeren listeleri kategorilere göre gruplar ("Yeme içme · 12 yer"), kategorisizler en sonda. Koordinatı olan her yerin altında Google bağlantısının yanında **Apple Haritalar'da aç** bağlantısı var; PDF telefonda açılınca yerler tek dokunuşla Apple Haritalar'da açılır.
- **Kısa İndir kartları:** İndir penceresindeki her kart kaç yer içerdiğini ve ne işe yaradığını tek satırda söyler; harita biçimleri koordinatsız kaç yerin dışarıda kaldığını da yazar.

### Geliştirme

- **Sürekli entegrasyon:** GitHub Actions her PR'da ve `main` dalında testleri, %100 kapsam eşiğini ve dağıtım dosyası kontrolünü Node 22 ve 24 ile çalıştırır.
- **Kategori ölçümü:** `node tools/category-eval.mjs` uydurma yerlerden oluşan bir sette kesinliği ve kapsamı raporlar. Kurallar ayarlanırken hiç kullanılmayan ikinci bir sette kapsam %52'den %96'ya çıktı; yanlış kategori yok.
- **Tek dosyada her modül:** `PlacesVault.html`, `app.mjs`'in içe aktardığı her modülü kendiliğinden toplar; bir test, içe aktarılan her adın dosyada tanımlı olduğunu denetler. Bu sürümün silme özelliği başta tek dosyaya girmemişti; yayından önce yakalandı.

## 0.16.0

- **Sıkı liste:** Her yer iki satırda görünür: ad ve rozetler, altında puan, yorum sayısı, Google türü, ziyaret durumu, etiketler ve adres tek satırda. Satır yüksekliği yaklaşık yarıya indi; aynı ekranda iki kat yer görünür. Kesilen bilgi satırının tamamı fareyle üzerine gelince görünür.
- **Rozetler:** "Otomatik" ve Haritalar durumları ("Kalıcı olarak kapalı" gibi) adın yanında küçük rozet olarak görünür.
- **Başlık:** "Yerlerim" başlığı küçüldü; liste ekranın üst kısmına daha yakın başlar.
- **Ortak tasarım değerleri:** Arşiv ve eklenti penceresi renkleri, boşlukları, köşe yuvarlaklıklarını, yazı kalınlıklarını ve kontrol yüksekliklerini tek dosyadan (`src/tokens.css`) alır.
- **Onay pencereleri:** Tarayıcının kendi onay kutusu kaldırıldı. Kategori silme ve kaydedilmemiş değişiklikleri atma PlacesVault'un kendi penceresinde sorulur. Eklentide taslak silme onayı pencerenin içinde görünür. Yer silme geri alınabildiği için artık onay sormaz.
- **Kısayol:** **/** tuşu arama kutusuna geçer.

## 0.15.0

- **Otomatik kategori:** İçe aktarılan yerler (dosya, Takeout ve Haritalar'dan aktarma) otomatik kategorilenir. Önce Google türü kullanılır; tür eksik veya genelse yer adı ve kendi liste adların ("Napoli - Pizza" → Restoranlar). Ad ile liste farklı türleri gösteriyorsa yer kategorisiz kalır. Kişisel kategorine ve sildiğin kategorilere dokunulmaz.
- **Otomatik atananlar:** Otomatik kategoriler satırda **Otomatik** etiketiyle görünür; yeni **Otomatik atananlar** görünümünde topluca kontrol edilip **Kategorileri onayla** ile onaylanır. Bu, eski "Yeni" etiketinin yerini aldı.
- **Arşiv sağlığı:** Yedek durumu, kopyalar, onay bekleyen kategoriler, kategorisiz yerler, kapanan yerler ve eksik Google bilgileri tek pencerede; her satırdan ilgili düzeltmeye gidilir. **Kopyalar** ve **Kategorileri öner** düğmeleri bu pencereye taşındı.
- **Adres çubuğu:** Görünüm, arama, filtreler, sıralama ve sayfa adreste tutulur. Yenileme ve yer imleri görünümü korur; geri ve ileri tuşları görünümler arasında gezinir.
- **İçe aktar:** Üstteki birincil düğmenin adı "Arşive ekle" yerine **İçe aktar** oldu.

## 0.14.0

- **Yedekleme:** Sol altta son yedeğin tarihi görünür; bir haftadan uzun süre yedek alınmadıysa uyarı rengine döner. Yeni **Yedekleme** penceresinden tek tıkla yedek indirilir.
- **Otomatik yedek (eklenti):** İsteğe bağlı indirme izniyle haftada bir yedek İndirilenler/PlacesVault klasörüne kaydedilir.
- **Arşivi yedekle değiştir:** Yedek artık yalnız birleştirilmez; arşiv yedekteki haline döndürülebilir. Önce mevcut arşivin yedeği indirilir.
- **Takeout uyarısı:** ZIP'te kaydedilen listeler veya yıldızlı yerler yoksa önizleme hangi Takeout seçeneğinin işaretlenmesi gerektiğini söyler.
- **Eklenme tarihi:** Yeni eklenen yerlerin eklenme tarihi kaydedilir. "Son içe aktarılanlar" sıralaması **Son eklenenler** oldu ve bu tarihe göre çalışır.
- **Doğru durum metinleri:** Haritalar bağlantısı olmayan kayıtlar artık aktarmayı "Kısmi" göstermez; "Haritalar dışı kayıt" olarak ayrı sayılır.
- **Popup:** Okuma sırasında ve sonrasında rehber cümlesi tekrar etmez. Okuma bitince birincil düğme **Yerlerimi gör** olur; **Okunanları kaydet** ikincil düğmedir.
- **Kategori işaretleri:** Tanınmayan kişisel kategoriler aynı etiket emojisi yerine adlarının ilk harfiyle gösterilir.
- Eski sürümlerin yazdığı aktarma geçmişi okunurken düzeltilir.

## 0.13.0

- Aynı Google yerini gösteren kopya kayıtları bulup birleştiren **Kopyalar** ekranı.
- Boş liste, işaretli nokta ve okuma kenar durumlarında düzeltmeler.
