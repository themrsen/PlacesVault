# Güvenlik

## Bir açık bildirmek

Güvenlik açıklarını herkese açık bir konuda (issue) yazma. Reponun **Security** sekmesindeki **Report a vulnerability** düğmesini kullan; bildirim yalnız proje sahibine görünür. Açığın ne olduğunu, nasıl tekrar edildiğini ve hangi sürümde görüldüğünü yaz. Sürüm, `chrome://extensions` sayfasında PlacesVault’un altında yazar.

PlacesVault gönüllü olarak geliştirilen, ücretsiz bir proje. Bildirimler olabildiğince çabuk incelenir ama bir yanıt süresi sözü verilmez. Doğrulanan açıkların düzeltmesi `main` dalına gelir ve [CHANGELOG.md](CHANGELOG.md)’de yazılır.

## Kapsam

PlacesVault’un sunucusu yok; arşiv kullanıcının tarayıcısında durur. Kapsamda olanlar: Chrome eklentisi (`manifest.json`, `extension/`), arşiv sayfası (`PlacesVault.html`, `src/`) ve araçlar (`tools/`). Özellikle şunlar önemli:

- Bir web sayfasının, içe aktarılan bir dosyanın ya da bir yer adının arşivde kod çalıştırabilmesi.
- Arşivdeki bilgilerin, kullanıcı istemeden tarayıcının dışına çıkması.
- Eklentinin izinlerinin amacı dışında kullanılabilmesi.

Google Haritalar, OpenFreeMap, jsDelivr ve MapLibre gibi PlacesVault’un kullandığı hizmet ve kütüphanelerdeki açıkları kendi sahiplerine bildir. Bilgisayarına ya da Chrome profiline zaten erişebilen birinin yapabildikleri kapsam dışında.

Yalnız `main` dalındaki son sürüm desteklenir; eski sürümlere ayrı düzeltme çıkmaz.

## Kullananlar için

- PlacesVault’u yalnız bu repodan indir: https://github.com/themrsen/PlacesVault. Başka yerlerde yayımlanan kopyalar değiştirilmiş olabilir.
- PlacesVault hiçbir şifre, anahtar ya da hesap bilgisi istemez. İsteyen bir kopya görürsen kullanma.
- Google Data Portability aracını (`tools/google-saved-export.mjs`) kullanıyorsan OAuth istemci dosyanı ve yedeklerini PlacesVault klasörünün içine koyma ve repoya ekleme.

---

# Security

Please do not report security vulnerabilities in public issues. Use **Report a vulnerability** on the repository’s **Security** tab; the report is visible only to the maintainer. Describe the issue, how to reproduce it and the version you saw it in (shown under PlacesVault on `chrome://extensions`). PlacesVault is a free volunteer project: reports are reviewed as soon as possible, but no response time is promised. Confirmed issues are fixed on `main` and listed in the changelog.

PlacesVault has no server; the archive lives in the user’s browser. In scope: the Chrome extension (`manifest.json`, `extension/`), the archive page (`PlacesVault.html`, `src/`) and the tools (`tools/`). Report issues in services and libraries PlacesVault uses, such as Google Maps, OpenFreeMap, jsDelivr and MapLibre, to their owners. Attacks that need prior access to the user’s computer or Chrome profile are out of scope. Only the latest version on `main` is supported. Download PlacesVault only from https://github.com/themrsen/PlacesVault; it never asks for passwords, keys or account details.
