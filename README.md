# FC SBC Helper

FC Web App için bağımsız Türkçe KKG yardımcısı. Kadro maliyetini hesaplar, kart koruma tercihlerini uygular ve kullanıcı tarafından başlatılan görev, paket ve transfer işlemlerini otomatikleştirir.

**Uyarı** — [EA kuralları](https://help.ea.com/en/articles/ea-sports-fc/fc-rules/) oyun içi otomasyonu yasaklar. Hesabın veya transfer pazarı erişimin kısıtlanabilir. İşlemler coin harcayabilir ve kartları tüketebilir.

## Windows’ta otomatik güncelleme

1. [FC-Helper-Setup.exe indir](https://github.com/zeynelkanarya/FC-SBC-Helper/releases/latest/download/FC-Helper-Setup.exe). Bu yükleyici dijital imzalı değildir. Windows güvenlik uyarısı verebilir. Güvenmediğin bir dosyayı çalıştırma.
2. Kurulum programını çalıştırıp **Evet** seç. Yönetici izni gerekmez. Güncel ZIP GitHub üzerinden indirilir, SHA-256 değeri kontrol edilir ve kurulum klasörünün yolu panoya kopyalanır.
3. Chrome’da `chrome://extensions` sayfasında eski kopyayı devre dışı bırak. Geliştirici modunu açıp **Paketlenmemiş öğe yükle** seç. Klasör alanına Ctrl+V ile `%LOCALAPPDATA%\FC-SBC-Helper\extension` yolunu yapıştır ve klasörü seç. Eski kurulumdaki ayarlar taşınmayabilir. EA sekmesini yenile.
4. Chrome açıkken ilk kontrol yaklaşık bir dakika sonra, ardından 30 dakikada bir yapılır. EA Web App sekmeleri açıksa güncelleme bekler. Bu sekmeleri kapatıp Chrome’u açık bırak. Uzantı güncel sürümü yükler ve yeniden başlar.

Windows kurulumu sadece bu uzantı kimliği için Chrome Native Messaging bağlantısını kullanıcı hesabında kaydeder. Ayrı bir başlangıç görevi oluşturmaz. GitHub’a sürüm ve ZIP istekleri gider, güncelleyici oyun bilgisi göndermez. ZIP özeti GitHub’ın sürüm bilgisinden alınır. Önceki klasör yerel olarak saklanır. Yükleyicinin kendisi otomatik güncellenmez.

Kaldırmak için Chrome’dan uzantıyı kaldır. Kurulum programını yeniden çalıştırıp **Hayır** seçerek bağlantıyı kaldır ve ardından %LOCALAPPDATA%\FC-SBC-Helper klasörünü sil.

## Paketler

Otomatik paket aç bölümünde tür ve adet seçebilir veya **Tüm paketlerimi aç** düğmesiyle o an açılabilen paketleri tek onayla sıraya alabilirsin. Oyuncu seçimleri dahil edilmez. Bekleyen öğe veya dolu depo varsa işlem durabilir.

## Elle kurulum

1. [En güncel ZIP dosyasını indir](https://github.com/zeynelkanarya/FC-SBC-Helper/releases/latest/download/FC-SBC-Helper.zip).
2. Dosyaları kalıcı bir klasöre çıkar.
3. Bilgisayarda Chrome ile `chrome://extensions` sayfasını aç. Geliştirici modunu aç ve **Paketlenmemiş öğe yükle** düğmesine bas.
4. İçinde manifest.json bulunan **fc-sbc-helper** klasörünü seç. EA sekmesini yenile.

## Güncelleme

0.26.9 ve sonraki sürümler, EA ekranını açınca ve sekme görünürken 30 dakikada bir GitHub üzerinden yeni sürüm kontrolü yapar. Uzantı menüsünden elle de kontrol edebilirsin. Bu sorguya oyun veya hesap verisi eklenmez. GitHub bağlantı bilgilerini görebilir.

Yukarıdaki bağlantı son yayımlanan sürüme gider. Yeni paketi aynı klasöre çıkarıp Chrome uzantılar sayfasından eklentiyi yeniden yükle. EA sekmesini yenile. GitHub sürümleri bilgisayarına kendiliğinden kurulmaz.

## Yeni sürüm yayımlama

Güncellenen uzantıyı ve manifest.json içindeki yeni sürüm numarasını birlikte main dalına gönder. GitHub Actions dosyaları kontrol eder, ZIP hazırlar ve yeni bir sürüm yayımlar. Kullanılmış sürüm numarasını tekrar kullanma.


## Lisans ve gizlilik

[MIT lisansı](LICENSE) · [Gizlilik politikası](PRIVACY.md) · [Code signing policy](CODE_SIGNING.md)

SignPath Foundation ücretsiz imza programına başvuru hazırlığı sürüyor. Mevcut Windows yükleyicisi imzasızdır. Kurulum, geçerli kullanıcı için Chrome güncelleme bağlantısı ekler.
