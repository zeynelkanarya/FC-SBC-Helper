# FC SBC Helper

FC Web App için bağımsız Türkçe KKG yardımcısı. Kadro maliyetini hesaplar, kart koruma tercihlerini uygular ve kullanıcı tarafından başlatılan görev, paket ve transfer işlemlerini otomatikleştirir.

**Uyarı** — [EA kuralları](https://help.ea.com/en/articles/ea-sports-fc/fc-rules/) oyun içi otomasyonu yasaklar. Hesabın veya transfer pazarı erişimin kısıtlanabilir. İşlemler coin harcayabilir ve kartları tüketebilir.

## Kurulum

1. [En güncel ZIP dosyasını indir](https://github.com/zyyasamis-cmd/FC-SBC-Helper/releases/latest/download/FC-SBC-Helper.zip).
2. Dosyaları kalıcı bir klasöre çıkar.
3. Bilgisayarda Chrome ile `chrome://extensions` sayfasını aç. Geliştirici modunu aç ve **Paketlenmemiş öğe yükle** düğmesine bas.
4. İçinde manifest.json bulunan **fc-sbc-helper** klasörünü seç. EA sekmesini yenile.

## Güncelleme

0.26.9 ve sonraki sürümler, EA ekranını açınca ve sekme görünürken 30 dakikada bir GitHub üzerinden yeni sürüm kontrolü yapar. Uzantı menüsünden elle de kontrol edebilirsin. Bu sorguya oyun veya hesap verisi eklenmez. GitHub bağlantı bilgilerini görebilir.

Yukarıdaki bağlantı son yayımlanan sürüme gider. Yeni paketi aynı klasöre çıkarıp Chrome uzantılar sayfasından eklentiyi yeniden yükle. EA sekmesini yenile. GitHub sürümleri bilgisayarına kendiliğinden kurulmaz.

## Yeni sürüm yayımlama

Güncellenen uzantıyı ve manifest.json içindeki yeni sürüm numarasını birlikte main dalına gönder. GitHub Actions dosyaları kontrol eder, ZIP hazırlar ve yeni bir sürüm yayımlar. Kullanılmış sürüm numarasını tekrar kullanma.

