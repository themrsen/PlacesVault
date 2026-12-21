# PlacesVault yol haritası

PlacesVault masaüstü için bir araç: Chrome eklentisi ve tek dosyalık arşiv sayfası. Mobil görünüm şimdilik kapsam dışında. Ana iş, Haritalar'da kayıtlı yerleri dışa aktarıp telefonda yapılamayan şekilde filtrelemek ve kategorilemek.

Bu dosya yön ve fikirleri toplar. Bir madde burada diye yapılacağı kesin değildir.

## Tamamlananlar

| Sürüm | İçerik |
| --- | --- |
| 0.13.0 | Kopya kayıtları bulup birleştirme |
| 0.14.0 | Otomatik ve elle yedek, yedekle değiştirerek geri yükleme, eklenme tarihi, doğru içe aktarma etiketleri |
| 0.15.0 | İçe aktarırken otomatik kategori, Otomatik atananlar görünümü, adres çubuğunda görünüm, Arşiv sağlığı |
| 0.16.0 | Sıkı liste satırları, ortak tasarım değerleri, kendi onay pencereleri, **/** kısayolu |
| 0.17.0 | Önizlemeli **Kategorilere ayır** (yer eklemek kategori yazmaz), hatırlanan silme ve **Kategoriden çıkar**, ülke ve şehir filtreleri, çok seçimli Google kategorisi, **Yer ekle** ve **İndir**, konumların liste yanıtından tek seferde okunması, Google'a kaydetme tarihi ve En eski kaydedilenler sıralaması, KML ve gezi kağıdı (Google ve Apple Haritalar bağlantılarıyla), yeni yedek geri yükleme ve Arşiv sağlığı, daha isabetli kategori önerileri ve ölçüm aracı, GitHub Actions |
| 0.18.0 | Harita görünümü (MapLibre ve OpenFreeMap, onayla açılır), kopyala-yapıştırla yapay zekaya kategori sordurma, kategori sayfalarında gizlenebilir ayrıntı sütunları, koordinattan ülke, önizlemede doğru çalışan onay kutuları ve **Kalanları kategorisiz bırak**, daha çok Google türü ve her kategoride emoji |
| 0.19.0 | Açık kaynak (MIT), masaüstü arayüz denetimi, silinmeye karşı kalıcı depo ve haftalık otomatik yedek, aktarmada değişiklik özeti, haritada **Bu alanda ara**, **Kategorisiz** sayfasında **Kategorilere ayır**, kaynak listeyi kaldırma, kendi emojin, **Sağlık Hizmetleri**, görünüm testi |

## Test aşamasında

- **0.20.0** Sana özel, yakındaki yerleri eşleştirme, arşiv özeti, QR kod ve takvim dosyası.
- **0.21.0** Çok dilli alt türler, etiket önerileri, düzeltmelerden öğrenme ve [bağımsız ölçüm](../CONTRIBUTING.md#bağımsız-marka-testi).

## Arayüz kararları (Aralık 2026)

Ekran görüntüleriyle verilen geri bildirimden çıkan kararlar. Hepsi 0.17.0 sürümünde.

1. **Kategorileme bir öneridir.** Yer eklemek kategori yazmaz. Sonuç bildirimi ve kenar çubuğundaki **Kategorilere ayır** bir önizleme açar; kullanıcı onaylamadan hiçbir yer kategorilenmez. Denemede tutmazsa yeniden konuşulacak.
2. **Sil gerçekten siler.** Silinen yer hatırlanır, yeniden aktarmada geri gelmez. Yeri arşivde tutup kategorisini kaldırmak ayrı bir iş: **Kategoriden çıkar**.
3. **Satırın ikinci satırında adres ve şehir yok.** Yalnız puan, yorum, Google türü, ziyaret durumu ve etiketler. Şehir ve ülke filtrede ve aramada var.
4. **Düğme adları:** "İçe aktar" yerine **Yer ekle**, "Dışa aktar" yerine **İndir**.
5. **Depolama metni:** Kenar çubuğunun altında **Yalnız bu tarayıcıda**; üzerine gelince yerlerin hiçbir sunucuya gitmediği, başka bir bilgisayara ya da tarayıcıya yedekle taşındığı yazar. "Bilgisayarda" yerine seçildi, çünkü aynı bilgisayardaki başka bir tarayıcı da yerleri görmez.

## Masaüstü arayüz denetimi (Aralık 2026)

1024–1920 piksel genişlikte her ekran, pencere ve eklenti durumu denetlendi; ayrıntılar `CHANGELOG.md` içindeki **Arayüz yenilemesi** bölümünde. Çıkan kararlar:

1. **Başlıkta yalnız yerler üzerine iş yapan düğmeler kalır.** Arşivin bakımı (Arşiv sağlığı, Aktarma geçmişi, Nasıl çalışır?) kenar çubuğunun altına taşındı.
2. **Filtreler kendi panelinde.** Araç çubuğu hep tek satır; açık filtre sayısı düğmede yazar.
3. **Kategori, satırdan değiştirilir.** Kategori ata ve satırdaki kategori aynı seçiciyi açar. Kategori kaldırmak boş alanla değil, açık bir seçimle olur.
4. **Kategorinin simgesi kullanıcınındır.** Otomatik simge varsayılan kalır; seçilen simge yedeğe girer.
5. **Her pencereden gelinen yere dönülür.** Başka pencereden açılan pencere başlığının üstünde geri dönüş bağlantısı taşır.
6. **Eklenti penceresi bir sonraki listeye temiz açılır.** Sonuç kartı kapatılabilir ve yarım saat sonra kendiliğinden kaybolur.

Denetimden çıkan ama yapılmayan fikirler, önem sırasıyla:

- **Komut paleti (⌘K):** Yer, kategori ve eylemlere tek kutudan ulaşmak. Kısayollar zaten var (**/**); palet bunları keşfedilir kılar.
- **Satır yoğunluğu:** Rahat / sıkı görünüm. Büyük arşivlerde bir ekranda daha çok yer görmek.
- **Haritada kategoriye göre renk:** İğneler kategorinin rengini ve simgesini taşısın. Haritadan filtre (**Bu alanda ara**) yazıldı.
- **Boş kategori için yol gösteren boş durum:** “Bu kategoride yer yok” yerine, kategorisiz yerlerden öneri getiren bir düğme.

Bilerek yapılmayanlar:

- **Karanlık tema ve telefon görünümü:** Şimdilik gerek görülmedi.
- **Konumuma göre yakındakiler:** Chrome, eklenti sayfalarında konumu ancak manifest’te `geolocation` izniyle veriyor ve bu izin isteğe bağlı yapılamıyor; her kullanıcı kurarken konum uyarısı görürdü. Aynı ihtiyacı **Bu alanda ara** ve yer penceresindeki **Yakındaki kayıtlar** karşılıyor.
- **Yedeği seçilen bir klasöre yazmak:** Haftalık otomatik yedek zaten İndirilenler/PlacesVault’a yazıyor. Bulut klasörü (Dropbox, iCloud) seçebilmek, Chrome’un klasör iznini her oturumda yeniden sorup sormadığı gerçek bir tarayıcıda denenmeden yazılmayacak.

## Sıradaki

Önerilen sıra:

1. **Konumları tek seferde oku: gerçek listede dene.** Yazıldı (0.17.0). Eklenti, Google'ın haritadaki iğneler için indirdiği liste yanıtını yeniden okur; koordinat, yer kimliği ve bağlantı buradan gelir. Gerçek bir yanıt örneğinde ilk sayfanın tamamı doğru yerle eşleşti. Google bir yanıtta en çok 500 yer veriyor; daha uzun listelerin ikinci sayfası, sayfanın kendi isteği yakalanarak okunuyor ve bu kısım henüz gerçek listede denenmedi. Kalan iki iş: ikinci sayfayı doğrulamak ve yedek yöntemin, yani yerleri tek tek açan ayrıntı adımının Google'ın şimdiki yer panelini tanımasını sağlamak. Aynı yanıttan her yerin Google'a kaydedildiği tarih ve Google notu da okunuyor (0.17.0); **En eski kaydedilenler** sıralaması buna dayanıyor. Google'ın ücretli Places API'si seçenek değil: koşulları puan ve saat gibi verilerin kalıcı saklanmasını yasaklıyor.
2. **İngilizce arayüz.** Metinleri bir dil dosyasına taşı; Türkçe ve İngilizce. Proje GitHub'da herkese açık; onu bulanlar Türkiye'yle sınırlı değil.
3. **Paylaşılabilir gezi sayfası.** İlk adım yapıldı: yazdırılan liste kategorilere göre gruplu ve her yerde Apple bağlantısı var; PDF olarak telefona gider (0.17.0). Bağlantıyla paylaşılan, telefonda "yakınımdakiler" sıralaması olan sayfa herkese açık bir site gerektiriyor (GitHub Pages ücretsiz). Önce gezi kağıdı gerçek bir gezide denenecek.

Kapananlar:

- **KML dışa aktarma:** Kategoriler klasör olur; her yerde Google ve Apple Haritalar bağlantısı var. Google My Maps yalnız ilk 10 klasörü aldığı için en çok 10 klasör yazılır; sığmayan küçük kategoriler "Diğer kategoriler"de toplanır. Organic Maps bir dosyayı tek liste yapıyor; kategori başına liste için kategori görünümünden ayrı ayrı aktarılır.
- **Apple Haritalar'a taşıma:** KML'de ve yazdırılan listede her yer için Apple Haritalar bağlantısı var. Kullanıcı PDF'i telefonda açıp yerleri tek tek bir Apple Rehberi'ne ekleyebilir. Apple dosyadan toplu içe aktarma sunmuyor.
- **Gizlilik politikası:** Türkçe ve İngilizce, `gizlilik-politikasi.md`.
- **Kategori doğruluğu:** `node tools/category-eval.mjs` iki uydurma sette kesinliği ve kapsamı ölçer. Testler kesinliği %100'de tutar.
- **Düzeltmelerden öğrenme:** Onaylı kategorilerden kategori adları ve liste alışkanlıkları öğreniliyor; ayrı bir kural kaydı tutulmuyor.
- **Sürekli entegrasyon:** `.github/workflows/test.yml`.
- **Harita görünümü (0.18.0):** Kullanıcının açıkça açtığı bir seçenek oldu. Onay kartı OpenFreeMap'in neyi gördüğünü söyler; yerler gönderilmez. Eklenti MapLibre'yi kendi içinde taşır; tek dosya onu jsDelivr'den özet doğrulamasıyla indirir. Sonra bakılabilecekler: harita etiketlerinin Türkçe olması (stil ifadelerini değiştirmek gerekir), iğneleri kategoriye göre renklendirmek, haritada çizilen bir alanla filtrelemek.
- **Koordinattan ülke (0.18.0):** Natural Earth 1:50m sınırları (kamu malı), sadeleştirilmiş olarak; sınır dosyası yaklaşık 135 KB.
- **Yapay zekaya kategori sordurma (0.18.0):** Kendi hesabıyla API bağlantısı yerine kopyala-yapıştır seçildi: anahtar yok, maliyet yok, kullanıcı hangi yapay zekayı kullanacağını seçer ve neyin gittiğini görür.
- **Eksikleri tamamla akışı (0.17.0):** Arşiv sağlığı eksik bilgileri tek grupta sayar ve tamamlama yolunu gösterir: eklentide **Haritalar’dan tamamla**, HTML dosyasında **Takeout ile tamamla**.

## Fikirler

Başka bir yapay zekayla konuşulan yaklaşık 50 fikir tek tek değerlendirildi. Buraya alınanlar: gezi modu, Apple Maps ve KML paketi, kapanan ve unutulan kayıtlar, Google notlarını içe aktarma, Data Portability API araştırması, "gezinirken ekle" prototipi.

Yeni fikirler herkese açık olarak [Tartışmalar’daki Fikirler](https://github.com/themrsen/PlacesVault/discussions/categories/fikirler) bölümünde toplanıyor; orada oy alıp konuşulur. Yapılmasına karar verilen fikir bir konuya (issue) dönüşür ve bu dosyanın “Sıradaki” bölümüne girer. Aşağıdakiler daha önceki notlar ve araştırmalar.

### Sosyal medyada kaydedilen mekanlar (araştırma, 16 Aralık 2026)

Instagram, TikTok ya da X’te görülen bir mekanın gönderisi kaydediliyor ama Kaydedilenler’e bir daha bakılmıyor; mekan arşive hiç girmiyor. Karar verilmedi; Tartışmalar’da konuşuluyor.

- **Resmi dışa aktarma:** Instagram’ın “Bilgilerini dışa aktar” dosyası (`saved_posts.json`) kaydedilen gönderilerin bağlantısını, hesabını ve kaydetme zamanını veriyor; açıklama metninin de gelip gelmediği kaynaklarda çelişkili. TikTok’un “Verilerini indir” dosyası favori videoları tarih ve bağlantı olarak veriyor. İkisinde de konum etiketi ya da koordinat yok. X arşivinde yer işaretleri hiç yok.
- **Okuyucu yapılmaz:** Instagram, TikTok ve X’in koşulları sayfalarının otomatik okunmasını yasaklıyor; [Instagram’ınki](https://help.instagram.com/termsofuse) oturum açıkken de. Haritalar’daki gibi bir okuyucu kullanıcının hesabını riske atar.
- **API’ler kapalı ya da ücretli:** Instagram Basic Display API 4 Aralık 2024’te kapandı. X API’de yer işaretlerini okumak ücretli ve ücretsiz katman yok. TikTok Data Portability API yalnız AEA ve İngiltere kullanıcıları için ve sunucu istiyor. KVKK’da GDPR Madde 20 gibi bir veri taşınabilirliği hakkı yok.
- **Anahtarsız oEmbed:** Meta, Instagram oEmbed’i 15 Haziran 2026’dan beri anahtar ve uygulama incelemesi olmadan kullanıma açtı (anahtarsız erişimde saatte 1.000 istek). TikTok oEmbed de anahtarsız. Kullanıcının tek tek yapıştırdığı bir gönderinin açıklamasını almak için kullanılabilir; Meta bunu geri alabileceği için isteğe bağlı kalmalı.
- **Google Haritalar köprüsü:** Gönderiyi görünce mekanı bir Haritalar listesine kaydetmek bugün kodsuz çalışıyor; PlacesVault o listeyi zaten aktarıyor. Google Haritalar’ın [“Ekran görüntüleri” listesi](https://support.google.com/maps/answer/16278054) ekran görüntülerindeki yerleri buluyor, ama yalnız bazı ülkelerde iPhone ve iPad’de; Türkiye’de olup olmadığı belli değil.
- **Benzer ürünler:** Mapstr, Plotline ve benzerleri gönderiyi paylaş menüsüyle alıp yapay zekayla mekanı çıkarıyor; hepsi hesap ve sunucu istiyor ve hiçbiri eski kayıtları toplu almıyor. Bir gönderide birden çok mekan olabiliyor, mekanın adı yalnız videoda geçebiliyor; bu yüzden otomatik eşleme yerine öneri ve onay akışı gerekiyor.
- **Olası sıra:** (1) Haritalar listesi köprüsünü kılavuzda anlatmak. (2) Resmi dışa aktarma dosyasını bir gelen kutusuna almak; mekanları kullanıcının kendi yapay zekasıyla önermek, her birini anahtarsız bir [Google Haritalar arama bağlantısıyla](https://developers.google.com/maps/documentation/urls/get-started) onaylatmak. (3) Tek gönderi bağlantısı yapıştırma ve oEmbed ile açıklamayı alma.
- **Kod yazmadan önce:** Kendi Instagram dışa aktarmanda `saved_posts.json` dosyasına bak, açıklama var mı. Son 30 kaydı kendi yapay zekana ver ve kaçında mekanın doğru çıktığını say. Yarıdan azsa yalnız (1) ve (3) yapılır.

### Sonra konuşulacak: gezi listesini paylaşma

14 Aralık 2026'da konuşuldu, karar verilmedi.

- **İhtiyaç:** Gezi için bir liste hazırlayıp gezi arkadaşlarıyla paylaşmak. Dışarıdayken de telefondan bakabilmek: yalnız ilgili yerler ve kendi konumun.
- **Bilinen:** Ayrıntı, fotoğraf, yorum ve yol tarifi için insanlar zaten Google veya Apple Maps açıyor. PlacesVault düzenleme masası olmalı; kendi haritamızla Google'ı geçmeye çalışmamalıyız.
- **İtiraz:** Google Maps'in kendi listesi linkle paylaşılabiliyor, ortak düzenleyici alabiliyor ve yerleri haritada konumla birlikte gösteriyor. Aynısını yaparsak fark yaratmayız.
- **Fark yaratabilecek olanlar:** yemek, gezilecek yer, kahve gibi gruplar ve sıra; kişisel notlar ("pazartesi kapalı"); her yer için hem Google hem Apple Maps düğmesi; telefonun konumuna göre yakından uzağa sıralama.
- **Ucuz yapım yolu:** harita ve sunucu yok. Bir kez yayımlanan statik bir görüntüleme sayfası; liste verisi linkin `#` kısmında taşınır ve sunucuya hiç gitmez. GitHub Pages'te ücretsiz durabilir.
- **Harita maliyeti:** kendi haritamız gerekirse Google'ın ücretli harita servisi yerine OpenStreetMap tabanlı bir servis. Küçük kullanımda ücretsiz paketler yetiyor.
- **Önce yapılacak test (kod yok):** sıradaki gezide Google Maps'te bir liste açıp arkadaşlarla paylaş, eksik kalanı not et. Eksik çıkmazsa bu özellik yapılmaz.
- **Açık soru:** gezi arkadaşlarında Apple Maps kullanan var mı?

### Başka harita uygulamalarına geri gönderme

- **Google Haritalar:** Kayıtlı listelere yazmak için herkese açık bir arayüz yok; Takeout yalnızca dışa aktarır. Doğrudan geri gönderme şimdilik mümkün görünmüyor.
- **Apple Haritalar:** Rehberler dosyadan içe aktarma kabul etmiyor. Yapılabilecek olan, her yer için **Apple Haritalar'da aç** bağlantısı (Apple'ın birleşik Maps URL'leri) ve bir kategoriyi bağlantı listesi olarak dışa aktarmak. Kullanıcı yerleri bu listeden tek tek bir Rehber'e ekler.
- **Organic Maps ve OsmAnd:** KML ve GPX yer imlerini içe alabiliyorlar. **KML dışa aktarma** yazıldı; Organic Maps her dosyayı tek bir liste yaptığı için kategori başına liste, kategori görünümünden ayrı aktarmayla oluyor.

### Arşiv

- Kişisel puan (1–5) ve "en sevdiklerim".
- Adlandırılmış görünümler. Adres çubuğu sayesinde yer imi olarak zaten çalışıyor; arayüzde kaydedilebilir.
- Paylaşım sayfası: yukarıdaki "gezi listesini paylaşma" başlığına taşındı.
- Puan filtresi için hızlı çipler (★4+, ★4,5+).
- Daha fazla klavye kısayolu (satırlar arasında gezinme, düzenleme).

### Eklenti

- Haritalar'da gezinirken yan panelden aktarma.
- Birden fazla listeyi sırayla aktarma.

### Veri

- Kullanıcının kendi bulut klasörüne (Drive, Dropbox, iCloud Drive) şifreli eşitleme; birden fazla bilgisayar için.
