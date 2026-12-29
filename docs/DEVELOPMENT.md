# Geliştirici rehberi

Bu depo tam UYAP eklentisinin açık arayüz, genel araç ve şifreleme kaynaklarını içerir. Gerçek servis adaptörleri özel depoda derlenir. Kullanım adımları için [README](../README.md), güvenlik bildirimleri için [SECURITY](../SECURITY.md) dosyasına bakın.

## Dosya düzeni

```text
legaluga-uyap-ui/
├── README.md                  Kullanım rehberi
├── LICENSE / SECURITY.md      Lisans ve güvenlik bildirimi
├── src/
│   ├── extension/             Paket içi yerleşimi korunmuş açık kaynaklar
│   │   ├── ui.js / onboarding.js
│   │   ├── options.* / popup.*
│   │   ├── vault-crypto.js / storage.js
│   │   ├── indirme-panel.js / tebligat-ui.js
│   │   ├── durusma-paketi-* / udf.js / tiff.js
│   │   ├── yazi-tipleri.css / fonts/
│   │   └── vendor/ / icons/
│   └── fragments/             Sıralı açık kaynak parçaları
├── publication/               Yayın sınırları ve envanter
├── docs/images/               Sentetik kullanım görselleri
├── demo/                      Gerçek indirme paneliyle yerel demo
├── tests/                     Sentetik UI ve güvenlik sınırı testleri
└── scripts/                   Demo sunucusu ve doğrulama araçları
```

`src/extension/` içindeki dosyalar tam pakette köke yazılır. Örneğin `src/extension/options.html` paket içinde `options.html`, vendor dosyaları `vendor/...` olur. HTML, worker ve betiklerin göreli bağlantıları bu yüzden aynı dizin düzeninde tutulur. Bu klasörü tek başına Chrome'a yüklemek özel motoru sağlamaz.

`src/fragments/` içindeki `.part` dosyaları bağımsız JavaScript modülleri değildir; yine de her parça tek başına ya da fonksiyon gövdesi olarak derlenir ve satır sonuyla biter. Bugünkü istisnalar [tests/parca-sinirlari.js](../tests/parca-sinirlari.js) içindedir ve yalnız kısalır. [FRAGMENTS.json](../publication/FRAGMENTS.json) açık parçaların sırasını, kaynağını ve SHA256 değerini listeler. Özel derlemede açık ve özel parçalar araya karakter eklenmeden birleştirilir.

[contracts.json](../publication/contracts.json) arayüz ve motor arasındaki bağlantıları tanımlar. [PUBLIC-FILES.json](../publication/PUBLIC-FILES.json) yayımlanmasına izin verilen tüm dosyaları listeler. Envanter dışındaki dosyalar, tam motor dosyaları, gerçek ağ kayıtları ve anahtar dosyaları doğrulamadan geçmez. Envanter kendi hash'ini içermez.

## Arayüz dili

Eklenti, legaluga.com ve mcp.legaluga.com ile aynı tasarım dilini konuşur; değerlerin kaynağı legaluga.com deposundaki `DESIGN.md`'dir. Burada iki simge kümesi vardır ve ikisi aynı renkleri taşır:

- `ui.js` içindeki `.uhd` ve `.uhd[data-theme=dark]`: panel, popup, Ayarlar ve ilk kurulum.
- `023-page-shell…` parçasındaki `:host` ve `:host([data-theme=dark])` (`--shell-*`): dosya ekranı, yan sekme, bildirimler ve onların içine çizilen indirme, tebligat ve atıf modülleri.

Yeni kural yazarken rengi, yazı tipini (`--yazi`, `--serif`) ve gölgeyi bu simgelerden alın; vurgu renkleri `BRAND` üzerinden değişir. Başlıklar, dosya numaraları ve tutarlar serif, geri kalan her şey grotesk yazılır. Durum renkle birlikte yazıyla da söylenir; kartlara renkli kenar şeridi konmaz. Evrak sayfasının kendisi (UDF kâğıdı, HTML ve PDF önizlemesi) arayüz stilinden etkilenmez.

Yazı tipleri `src/extension/fonts/` altındadır: Hanken Grotesk ve Source Serif 4'ün legaluga.com'daki alt kümeleri (SIL OFL 1.1, lisans metinleri aynı klasörde; değiştirilmiş serif “Legaluga Serif” adıyla durur). Popup ve Ayarlar onları `yazi-tipleri.css` ile yükler. UYAP sayfasında arka plan betiği (`uhd-yazi-tipleri` iletisi) dosyaları paketten okuyup verir, içerik betiği `FontFace` ile belleğe kurar: gölge kökündeki `@font-face` kuralları uygulanmaz, adresten yükleme de sayfanın `font-src` kuralına takılabilir. Yazı tipi gelmezse arayüz sistem yazı tipiyle çizilir.

## Demo ve doğrulama

Node.js 22 veya üzeriyle depo kökünde çalıştırın; bu üç komut ek paket kurulumu istemez:

```sh
npm test
npm run validate
npm run demo
```

Demo adresi: **http://127.0.0.1:4173/demo/**. Sunucuyu **Ctrl+C** ile kapatın. Sunucu yalnız demo için gereken dosyaları sunar; deponun tamamını HTTP üzerinden açmaz. Sentetik manager üzerinde duraklatma ve devam ettirme denenebilir; UYAP'a istek ve gerçek indirme yapılmaz.

Testler arayüz etkileşimlerini, saklama/kripto sınırlarını, demo dosyalarını ve açık yayın sınırını doğrular. `validate` ayrıca Git commit'indeki dosyaları checkout baytlarıyla karşılaştırır; henüz commit edilmemiş değişiklikleri yayımlanmış kaynak kabul etmez.

## Atıflar ve karar arama bağlantısı

`src/extension/atif-paneli.js`, görüntüleyicinin `UHDKunye` arayüzünü çağıran görünüm katmanıdır. `src/extension/kunye-ayikla.js`, metindeki künyeleri ayıklayan ve izinli künye alanlarından bağlantı üreten açık kaynak araçtır; DOM, ağ ve depolama işlemi yapmaz. Atıflar; UDF gövde modeli, temizlenmiş HTML veya genel metin modeli üzerinden bulunur. UDF alt çizgisi yalnız model metni ile gösterilen paragraf birebir eşleştiğinde eklenir. HTML çerçevesi betiksiz ve kökensiz kalır: işaretler görseldir, menü/listeden kaydırma çerçevenin içine eklenmez. TXT/XML ve PDF yalnız liste sağlar. UDF'de 300 karaktere kadar metin seçiminden bağlantı üretilebilir; seçimin ham metni bağlantıya aktarılmaz.

PDF taraması, normal PDF önizlemesi yerleştikten sonra görünmez paket motoru çerçevesi üzerinden başlar. `durusma-paketi-bridge.js` ile `EXTRACT_PDF_TEXT` / `PDF_TEXT_RESULT` mesajları ve paketlenmiş PDF.js işçisi kullanılır. Sonuç hem oturum hem iş kimliğiyle eşleştirilir. PDF işçisi, pdf.js yüklenmeden önce eksik `Promise.try` API’sini kendi çalışma ortamında sağlar; yerleşik API varsa değiştirmez. Geri dönüş çağrıyı eşzamanlı yapar ve fırlatılan hatayı reddedilen Promise olarak döndürür. Gerçek PDF testi Node 22’de bu üretim yolunu çalıştırır; test polyfill’i kullanmaz. Köprü başka belge işi tarafından kullanılıyorsa açılmaz; devam eden taramanın oturumu başka iş için kapanırsa **Yeniden dene** sunulur. Evrak değişimi ve ekran kapanışı `CANCEL_TEXT`, köprü kapatma ve çerçeve kaldırmayla işi bırakır; eski sonuç yeni evraka yazılmaz.

Tarama sınırları `UHDAtifPaneli.SINIR` içinde tanımlıdır: HTML/TXT/XML dosyası 10 × 1024² bayt; PDF 64 × 1024² bayt ve ilk 300 sayfa; yerel OCR ilk 12 sayfa; metin 2 × 1024² JavaScript dize birimi. Kullanıcıya bunlar **10 MB**, **64 MB** ve **2 MB metin** olarak gösterilir. UDF yalnız okunabilen görüntüleyici modelini tarar. Sınır ve eksik model sonuçla birlikte açıklanır. PDF sonuçlarında `bosSayfa`, metin katmanı bulunmayan sayfaları; `hataSayfa`, metni okunamayan sayfaları ayrı sayar. Kısmi sonuçta iki uyarı ayrı verilir; hiçbir metin okunamıyor ve hatalı sayfa varsa sonuç `code: "pdf-text"` ile okuma hatasıdır, taranmış PDF sonucu değildir. Birbirini izlemeyen okunabilir sayfaların arasına çift satır sonu konur; eksik sayfanın öncesi ve sonrası tek künye oluşturamaz. Ardışık sayfalara taşan künye tanınabilir. Kullanıcı **Taranmış belgede atıfı ara** düğmesine basarsa metin katmanı olmayan PDF, TIFF ve resim `OCR_ATIF` ile uzantı çerçevesindeki `atif-ocr-worker.js` içinde okunur. Model paketin içindedir; `workerBlobURL` ve ağ indirmesi kapalıdır, sonuç depolanmaz. OCR metni `UHDAtifOcr.duzelt` sonrası mevcut künye ayıklayıcısından geçer ve satırda taranmış metin olarak işaretlenir. PDF üzerine işaretleme veya atıf satırından PDF sayfasına atlama yoktur. Ayar kapalıysa tarama, işaretleme ve arayüz oluşmaz. Açık dosya ekranında ayar değişince `applyPagePrefs`, görüntüleyicinin `atifAyariniUygula` metodunu çağırır; `ayarDegisti` PDF işini hemen iptal eder, listeyi ve UDF işaretlerini temizler. HTML aynı Blob’dan yeniden temizlenerek sandbox çerçevesine yazılır; yeni UYAP isteği yapılmaz. Yeniden açılan ayar eldeki evrakı tekrar tarar.

Tam metin ve seçim bağlantıları `UHDKunye.adres()` ile `https://mcp.legaluga.com/karar-bul#k=…` biçiminde üretilir. `#k=` değeri, dolgusuz Base64URL kodlanmış UTF-8 JSON `{v:1,k:[…]}`'dir; şifreleme değildir. Seçilen künye önce gelir, en çok 10 künye aktarılır ve kodlanmış değer 4096 karakteri aşamaz. İzinli alanlar `mahkeme`, `daire`, `il?`, `esasNo`, `kararNo` (bireysel başvuruda `null`), `tarih?`, `hatali?` ile sınırlıdır. `ham`, metindeki `bas`/`son`, `anahtar`, tekrar sayısı, belge, seçimin ham metni, taraf/dosya bilgisi ve oturum verisini eklemeyin. Bağlantı yalnız kullanıcı işlemiyle normal bir yeni sekmede açılır; `target="_blank"`, `rel="noopener noreferrer"` ve `referrerpolicy="no-referrer"` korunur. Künye tanıma, kararın varlığını veya alıntının doğruluğunu doğrulamaz. Atıf panelinde **Seçilenleri aç**, kullanıcının işaretlediği künyeleri aynı `adres()` sözleşmesiyle yalnız seçim sırasıyla tek sekmede açar; 4096 karakter sınırı gerçek kodlanmış yükten hesaplanır.

Sentetik doğrulamada atıf tekilleştirme, UDF metin eşleme, HTML sandbox sınırı, seçim ve klavye işlemleri, PDF motoru iptal/meşgul durumları ve yalnız izinli künye alanlarının aktarılması korunmalıdır. Açık UI ve tam motor testlerini kendi depolarında çalıştırın; gerçek evrak, oturum veya ham seçim metnini test/log/rapora eklemeyin. Kullanıcı açıklaması [README'deki Atıflar bölümü](../README.md#evraktaki-karar-atıfları), dış hizmet veri akışı [gizlilik politikası](PRIVACY.md) içindedir.

## Uzantı sayfası CSP'si

[manifest.json](../src/extension/manifest.json) içindeki `content_security_policy.extension_pages`, eklentinin kendi sayfalarına (popup, Ayarlar, Duruşma Paketi, görünmeyen PTT belgesi), service worker'a ve bunların işçilerine uygulanır. Yönergeler [tests/atif-ocr-worker.test.js](../tests/atif-ocr-worker.test.js) içinde yönerge bazlı izin listesiyle sabitlenir; yeni ağ ucu ya da çerçeve, liste ve testle birlikte değişir:

- `default-src 'self'`: yazılmayan yükleme türleri (resim, yazı tipi, medya) yalnız paketten. Sayfalarda dış resim, yazı tipi ya da medya yoktur; simgeler satır içi SVG'dir. İşçiler yazı tipini `fetch` ile paketten okur, pdf.js `disableFontFace` ile çalışır; `data:`/`blob:` resim ya da yazı tipi yüklenmez.
- `script-src 'self' 'wasm-unsafe-eval'` ve `object-src 'self'`: betik ve WebAssembly yalnız paketten; işçiler `script-src`'ye düşer.
- `style-src 'self'`: stil yalnız paketten; satır içi `<style>` öğesi ve `style` özniteliği engellenir. Stil dosyası `<link>` ile gelir; popup ve Ayarlar arayüzü panel ve onay penceresi CSS'ini `UHD.belgeStili` ile `new CSSStyleSheet()` + `replaceSync` olarak `document.adoptedStyleSheets`'e bağlar (`ui.js` panel kurulumu, `common.js` onay penceresi), tek öğeye özgü görünümü sınıfla yazar. JS'ten `el.style.x`, `style.setProperty` ya da `cssText` ataması CSSOM'dur, CSP'ye takılmaz. UYAP sayfasındaki gölge köklerde (içerik betikleri) `<style>` öğesi kalır; bu politika oraya uygulanmaz. Uzantı sayfalarına yüklenen betiklerde satır içi stil olmadığı özel depoda sözdizimi ağacıyla, gerçek Chromium'da ihlal çıkmadığı duman testinde denetlenir.
- `connect-src`: paket (`'self'`), Tesseract çekirdeğinin gömülü wasm'ı (`data:`; çekirdek onu önce `fetch` ile okur), künye havuzu (`https://legaluga.com`), PTT (`https://www.ptt.gov.tr`) ve aynı bilgisayardaki Legaluga Masaüstü köprüsü (`http://127.0.0.1:47822`; yalnız kullanıcı masaüstüne bağlanınca). Kaynaklar yalnız kökendir, yol yazılmaz. (Sentry alım adresi, Sentry 10.12.2026'da kaldırıldığı için listeden çıktı; hata raporu yalnız yerel konsola yazılır.)
- `frame-src`: yalnız görünmeyen PTT belgesindeki resmî form; Duruşma Paketi görünmez motordur, önizleme çerçevesi yoktur. Chrome, uzantı kökenli `chrome-extension:` ve `blob:` çerçevelerini bu yönergeden muaf tutar; yönerge fiilen uzantı dışı adresleri sınırlar.
- `base-uri 'none'` ve `form-action 'none'`: sayfalarda `<base>` yoktur; formlar betikle işlenir ve varsayılan gönderimi durdurur.

Politika **içerik betiklerini kapsamaz**. UYAP, PTT ve Danıştay sayfalarına yalıtılmış dünyada eklenen içerik betikleri (evrak görüntüleme dahil) ne bu politikaya ne de o sayfanın CSP'sine tabidir: yaptıkları `fetch` ve sayfaya ekledikleri çerçeve sayfanın `connect-src`/`frame-src`'sinden geçmez; oradaki sınır eklenti kodunun kendisidir. Sayfanın CSP'sine yalnız ana dünyada çalışan kod tabidir: manifestte `"world": "MAIN"` olan `uyap-document-main.js` (ilk kurulumda açık UYAP sekmesine yeniden eklendiğinde de) ve `ptt-main.js` ile tebligat sorgusunda ana dünyaya eklenen pasif ağ yakalayıcısı; yakalayıcı istek başlatmaz, sayfanın kendi `fetch`/XHR çağrılarını sarar. HTML evrakın gösterildiği çerçevenin kendi CSP'si (`default-src 'none'`) ayrıca geçerlidir.

`default-src 'self'` ile "evrak ağa çıkmaz" DOM'lu sayfalarda (popup, Ayarlar, Duruşma Paketi, görünmeyen PTT belgesi) da tarayıcı kuralıdır: ağ isteği `connect-src`'deki kökenlere, resim, yazı tipi, medya ve stil dosyası pakete sınırlıdır. Gezinme (bağlantı, `window.open`, `location`, indirme) CSP ile sınırlanamaz; açık kalır. Yeni bir resim, yazı tipi ya da `data:`/`blob:` kaynağı gerekirse ilgili yönerge en dar biçimde (ör. `img-src 'self' data:`) izin listesi ve testle birlikte açılır.

## Katkı akışı

1. İlgili `src/extension/` kaynağını veya açık parçayı değiştirin. Çıktı ZIP'leri ve tam motor kaynaklarını bu depoya eklemeyin.
2. Davranış değiştiyse ilgili sentetik testleri çalıştırın. Demo panel CSS'i, gerçek `indirme-panel.js` içindeki `CSS` metniyle aynı olmalıdır.
3. `node scripts/update-inventory.mjs` envanteri yeniler: git'in izlediği ve izlenmeyen yeni dosyaları (`.gitignore` dışındakiler) `PUBLIC-FILES.json`'a en yakın kardeşinin ardına ekler, silinenleri çıkarır, SHA256 değerlerini ve `FRAGMENTS.json`'daki parçaların SHA256 ve bayt alanlarını yeniden hesaplar; mevcut sırayı bozmaz. Yeni parçanın `FRAGMENTS.json` kaydı (kaynak, sıra, amaç) elle açılır; kayıtsız parçada betik yazmadan durur. `validate-public.mjs`'in reddedeceği yol (`.har`, `.zip`, `.env` gibi özel veri yolu ya da tam motor dosyası adı) yeni de olsa envantere elle yazılmış da olsa betik yazmadan durur. Git listesi alınamayan git dışı kopyada (ör. ZIP olarak indirilmiş depo) ağaç dolaşılır ve bu bildirilir; `.gitignore` o zaman uygulanmaz. Kökte `.git` varken git listesi alınamazsa (git kurulu değil, depo bozuk) betik yazmadan durur. `--check` yazmadan farkı listeler ve 1 ile çıkar; `npm test` de depodaki envanterin güncel olduğunu denetler. Kaynak ve envanteri aynı commit'e alın.
4. `npm test` ve `npm run validate` kontrollerini tamamlayın; değişikliği pull request olarak önerin. UYAP entegrasyonu gerekiyorsa tam paket özel depoda ayrıca doğrulanır ve yeni açık kaynak commit'ine sabitlenir.

Satır sonları LF'dir; `.editorconfig` düzenleyiciyi buna ayarlar, `tests/satir-sonu.test.js` CR içeren dosyayı reddeder. Yalnız `src/extension/vendor/` altında özgün baytları doğrulanamayan dört üçüncü taraf dosyası (`UTIF.js`, `UTIF.LICENSE`, iki `FONTKIT-*.LICENSE`) CRLF kalır.

`scripts/build-hearing-vendor.mjs` vendor üretiminin tek bakım betiğidir; varsayılan demo/test akışında çalışmaz. Gerekli üretim bağımlılıkları özel derleme ortamında sürüm sabitlemesiyle yönetilir. Betik paketleri ve yolları kendi konumundan çözüp `src/extension/vendor/` altına yazar; `--check` ile yazmadan geçici klasöre üretip depodaki baytlarla karşılaştırır. Vendor yenilemesi lisansları, paket içi yolları, hash envanterini ve MV3 kısıtlarını birlikte gözden geçirmeyi gerektirir.

Gerçek isim, dosya numarası, HAR, oturum verisi veya dava belgesi içeren örnekleri eklemeyin. README görselleri sentetik verilerle hazırlanır; çalışma kaynaklarının ve özel servislerin sınırlarını değiştirmez.
