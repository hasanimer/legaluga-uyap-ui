# Sürüm notları

Legaluga UYAP Asistanı sürüm notları; en yeni sürüm üsttedir. Mağazada yayımlanan sürüm ayrıca kontrol edilmelidir; buradaki yeni özelliklerin tamamı mağaza sürümünde henüz bulunmayabilir.

## 1.19.97

- **Vatandaş Portalı’nda toplu indirme** durursa aynı listede kalan seçimi **Devam et** ile sürdürebilirsiniz. Eklenti doğruladığı evrakları seçimden çıkarır. **Kontrol et** işaretli evrak doğru indiyse yeniden indirmemek için işaretini kaldırın.
- **İndirme doğrulaması** artık daha fazla evrak türünü tanır ve işlem durduğunda nedenini gösterir. UYAP evrak yerine bir web sayfası gönderirse koruma kilidi otomatik işlemleri durdurur.

## 1.19.96

- **Vatandaş Portalı** desteğini açarak dosya ve evrak sayfalarını otomatik tarayabilir, seçtiğiniz evrak ve ekleri sırayla indirebilirsiniz. Taramayı ve indirmeyi siz başlatırsınız. Bu özellik isteğe bağlıdır. Vatandaş kayıtları Avukat dizinine eklenmez.
- **Koruma nedeniyle duran indirme:** UYAP koruması toplu indirmeyi durdurursa İndirmeler paneli ve Toplu indir sekmesi artık yalnız "Duraklatıldı" yazmaz, kayıtlı nedeni ve yeniden açılacağı yeri de gösterir. Yeri **Ayarlar → UYAP bağlantısı ve koruma** bölümüdür; siz açana kadar otomatik işlemler yine durur. UYAP'ın uyarı ya da doğrulama sayfası ile eklentinin tanımadığı bir sayfa artık ayrı yazılır.

## 1.19.95

- **Akıllı güncelleme** açık dosyaları her seferinde kontrol eder ve değişiklik yoksa bazı kapalı listeleri 24 saate kadar yeniden kullanır. Yeni ve değişen dosyaların kontrolleri öne alınır. Yalnız kapalı listede görünen değişiklikleri hemen almak için **Ayarlar → Güncelleme → Baştan tara** seçeneğini kullanın. Aynı bölümde bu özelliği kapatabilirsiniz. Savcılık taraması değişmez.
- **İndirme temposu:** toplu indirmede varsayılan tempo artık **Otomatik**; bu ayara hiç dokunmadıysanız güncellemeyle birlikte **Temkinli**'den Otomatik'e geçersiniz. Otomatik, evraklar arasındaki beklemeyi UYAP'ın yanıt hızına göre uzatır ya da kısaltır: 100 evrakta toplam bekleme yaklaşık 7–18 dakika yerine 3–6 dakikadır, UYAP yavaşladığında uzar. Tempoyu daha önce siz seçtiyseniz seçiminiz değişmez. **Toplu indir → İndirme temposu** bölümünden istediğiniz zaman değiştirebilirsiniz; eski bir yedeği geri yüklerseniz tempoyu oradan denetleyin.

## 1.19.94

- **UYAP kapalıyken günlük hatırlatma:** Ayarlar → Bildirimler'den açarsanız, yarın duruşmanız ya da günü gelen notunuz olduğunda UYAP sekmesi kapalıyken de günde en çok bir bilgisayar bildirimi görürsünüz. Varsayılan olarak kapalıdır. Chrome açık olmalıdır; bildirim izni yalnız seçeneği açarken sorulur. Sayılar son güncellemedeki kayıtlardan gelir; cuma günleri pazartesinin duruşmaları da sayılır. Bildirimde ad, dosya numarası ve not metni yazmaz, UYAP'a istek gönderilmez. Bildirim gelmemesi duruşma olmadığı anlamına gelmez; ortak bilgisayarda açmayın.
- **Toplu indirmede atlanan ekler:** adsız ya da aynı adlı ekler artık ancak hepsi aynı ZIP'te inince inmiş sayılır. Önceden **İnmemişler** hiç inmemiş bir eki atlayabiliyordu. Güncellemeden sonra bu tür ekler ile numarası, tarihi ve türü aynı olan evraklar bir iki kez yeniden inebilir; öteki evraklar atlanmaya devam eder. 500'den çok ya da toplamı 256 MB'ı aşan böyle belgeler her seferinde yeniden inebilir.
- **Parçalı indirme:** Chrome'un kaydetme penceresi uzun süre açık kalırsa indirme artık hata vermez, kayıt bitince kendiliğinden sürer. İndirme çubuğu, indirilemeyen evrakı kaydedilmiş göstermez.
- **İptal edilen ve ertelenen duruşmalar:** iptal edilen ya da başka güne ertelenen duruşma artık hatırlatmalara ve çakışma uyarılarına girmez. Duruşmalarım listesinde görünmeye devam eder, sayısı ayrıca yazılır; indirdiğiniz takvim dosyasında iptal edilmiş olarak işaretlenir. UYAP yalnız "Ertelendi" yazıyorsa duruşma başka güne ertelenmiş sayılır. Aynı güne ertelendiği yazan ya da sonucu açık olmayan duruşma yapılacak sayılır.
- **Duruşma günü ve saati:** gece açık kalan sekme dünkü duruşmayı "Bugün" diye göstermez, saati yazılmamış duruşma 00:00 diye görünmez. Çakışma uyarısında bölge adliye mahkemesi ile bölge idare mahkemesi artık ayrı yer sayılır.
- **Ortak bilgisayar:** UYAP'taki adınız okunamazsa ana sayfada önceki avukatın dosyaları ve duruşmaları gösterilmez, otomatik güncelleme de onayınızı bekler. Panelde kendi dosyalarınız görünüyorsa **Bu hesapla devam et**'e basın; ana sayfadaki dosya ve duruşma bölümleri adınız okunana dek kapalı kalır. Bilgisayarda birden çok hesabın kaydı varsa siz onaylayana dek **Güncelle** ve parçalı indirme de başlamaz. Aynı sekmede hesap değişince önceki kişinin araması, sabitlenmemiş filtreleri ve kaydedilmemiş yazıları temizlenir.
- **Yarıda kalan güncelleme:** uzun aradan sonra **Sürdür**'e bastığınızda duruşmalar yeniden alınır. İptal ettiğiniz güncelleme "az önce" diye görünmez. Bilgisayarın saati geri alınırsa güncelleme saatlerce beklemez.
- **Yeni evrak bildirimi:** **Göster**'e bastığınızda yeni evrak artık seçili filtre yüzünden gizli kalmaz. Bildirim, gizlediğiniz dosyaları saymaz.
- **Ücretli sorgular:** sonucun kaydedilemeyeceği ya da eski sonuçların silineceği artık ücretli sorgudan önce yazar. Banka sonuçları 2.000 yerine en çok 5.000 dosya için saklanır; cevap yazısı çok olan dosyalarda yer daha erken dolabilir.
- **Safahat ve kalan tutar:** eklentinin bilgisayarınızdaki kayıt yeri dolunca en eski kayıtları silinir, UYAP'tan yeni aldığınız bilgi kaydedilir. Önceden yer dolunca yeni bilgi kaydedilmiyordu.
- **Evrak önizlemesi:** UDF'nin bir bölümü gösterilemezse ya da TIFF sayfasının verisi eksikse önizleme artık bunu yazar. Banka cevabı ve tebligat önizlemesinde bu uyarı yoktur. **Markdown olarak indir** ile alınan UDF metninde fıkra ve bent numaraları evraktaki gibi yazılır.
- **Duruşma Paketi:** evraklar içindekiler ve raporla birlikte 300 sayfayı aşınca paket artık sığan evraklarla yine hazırlanır. Sığmayan evrak atlanır, nedeni raporda yazar. Adında ₺ ya da simge bulunan evrak da paketi durdurmaz.
- **Karar künyeleri:** Hukuk Genel Kurulunun "2017/(19)11-944 E., 2021/123 K." biçiminde ayraçla yazılan atıfları da bulunur. Bu yazım "2017/11-944" ile aynı karar sayılır; bu atıflara tarih yazılmaz. Kimi PDF'lerde Danıştay kararının, metinde önce geçen Yargıtay dairesine yazılması da düzeltildi.

## 1.19.93

- **Eksik gelen dosya listesi:** UYAP 500'den fazla dosyalı bir listenin sayfasını eksik gönderirse güncelleme artık kalan sayfaları da ister. Önceden listeyi bitmiş sayıyordu ve gelmeyen dosyaların eski kayıtları silinebiliyordu. Liste yine eksik biterse eski kayıtlarınız korunur ve güncelleme özetinde uyarı yazar. Savcılık dosyalarında da böyledir.
- **UYAP'ın bildirdiği sayı tutmazsa:** daha kısa bir listede UYAP bildirdiğinden az kayıt gönderirse güncelleme özeti bunu yazar (örneğin 20 yerine 18). Bu yalnız bilgi notudur, güncelleme tamamlanmış sayılır.
- **Yeni evrak'ta Güncelle:** dosya listesi eksik gelirse bulunamayan dosyaya "açık dosya listesinde yok" denmez, yeni evrakına bakılamadığı yazar.
- **Toplu İcra Dosyası Özeti:** 500'den fazla dosyalı bir icra dairesinin listesi eksik gelirse UYAP'ın bildirdiği ve gönderdiği dosya sayısı ekranda yazar.

## 1.19.92

- **Legaluga Masaüstü ile iki yönlü eşitleme:** eklenti ve Legaluga Masaüstü artık dosya ve duruşma listelerini doğrudan birbirine aktarır. Ayarlar'daki Legaluga Masaüstü bölümünde **Masaüstüne bağla**'ya basın ve uygulamanın gösterdiği 6 haneli kodu yazın. Kod bir kez istenir. Legaluga Masaüstü'nün 4.0.3 ya da daha yeni sürümü gerekir.
- **Masaüstünden gelen duruşmalar:** Legaluga Masaüstü'nün bulduğu yeni ve tarihi değişen duruşmalar eklentide de görünür. Yalnız masaüstünde bulunan dosyaların sayısı Ayarlar'da yazar, bu dosyalar eklentinin listesine eklenmez.
- **Farklı hesaplar karışmaz:** iki tarafta farklı UYAP hesabı açıksa duruşmalar birleştirilmez. Taraf, müvekkil ve vekil adları aktarılmaz.
- **Yeni izin:** bağlanırken Chrome yalnız bu bilgisayardaki uygulamaya erişim izni ister. Bağlantı internete çıkmaz. Bağlanmazsanız izin sorulmaz ve eşitleme önceki gibi klasör üzerinden, tek yönlü sürer.

## 1.19.91

- **Yeni görünüm:** panel, araç çubuğu penceresi, Ayarlar ve dosya ekranı Legaluga sitelerinin renk, yazı tipi ve pencere düzenine geçti. Yazılar daha büyük ve daha belirgindir. Yazı tipleri paketin içindedir, internete istek gitmez.
- **Koyu tema:** okunmayan düğmeler, beyaz kalan onay kutuları ve soluk örnek yazılar koyu temada düzeltildi.
- **Güncelle'nin durma nedeni:** güncelleme durduğunda uyarının tamamı ve kilidin nereden açılacağı panelin altında okunur. Önceden dar panelde yazının sonu ve `KORUMA-…` kodu görünmüyordu.
- **Dosya ekranı:** dosya numarası uzun mahkeme adlarında da başlıkta görünür. Safahat listesi ekranın tamamını kullanır.
- **Ayarlar:** geniş ekranda solda bölüm listesi durur; bölüme tıklayınca oraya gidersiniz.

## 1.19.90

- **Güncelle'nin aynı uyarıda kalması:** UYAP bir sorguyu geri çevirirse **Sürdür** önce öteki dosyaları alır, geri çevrilen sorguyu sonda bir kez daha dener, yine olmazsa onu atlayıp güncellemeyi bitirir. Önceki düzeltme yalnız erişim sınırlandırma uyarısını ve dosya bilgilerini kapsıyordu. Artık istek sıklığı, otomatik etkinlik ve doğrulama uyarılarında, dosya listesi, savcılık ve duruşma adımlarında da güncelleme takılıp kalmaz. Her uyarıdan sonra kilidi yine siz açarsınız.
- **UYAP hiç yanıt vermiyorsa:** art arda birkaç sorgu geri çevrilirse kalan sorgular sonraki güncellemeye bırakılır. En az 15 dakika bekleyip **Sürdür**'e basarsanız yeniden sorulur. Uyarı metni **Sürdür**'e basınca ne olacağını yazar.
- **Atlanan dosyalar:** alınamayan dosyaların sayısı güncelleme bitince yazar, eski bilgileri silinmez. UYAP'ın ısrarla geri çevirdiği dosya 7 gün yeniden sorulmaz; Ayarlar'daki **Baştan tara** onu yine sorar.
- **Durumu değişen dosyalar:** kapanan ya da yeniden açılan bir dosyanın yeni listesi alınamazsa dosya listenizden ve evrak geçmişinizden silinmez. Sonraki güncelleme durumunu düzeltir.
- **Uyarı kodu:** güncelleme UYAP koruması yüzünden durduğunda ekranda ve destek bilgilerinde nedeni gösteren bir kod yazar (örneğin `KORUMA-429`). Sorun bildirirken bu kodu ekleyin.

## 1.19.89

- **Durdur ve Sürdür:** güncelleme sürerken **Durdur**'a bastığınızda UYAP o anda uyarı ya da hata verse de iş baştan başlamaz; **Sürdür** kaldığı yerden devam eder. UYAP oturumu yenilendiyse dosya listesi yeniden alınır.
- **Durdur'dan sonra kapanan sayfa:** **Durdur**'a bastıktan sonra UYAP sayfasını yeniler ya da kapatırsanız güncelleme kendiliğinden başlamaz, **Sürdür**'e basmanızı bekler. UYAP'ı yeniden açtığınızda düğmenin görünmesi 20 saniyeyi bulabilir.

## 1.19.88

- **Güncelle'nin aynı uyarıda kalması:** UYAP bir dosyanın sorgusunu iki kez geri çevirirse **Sürdür** artık o dosyayı atlar ve ötekilerle devam eder. Önceden her **Sürdür** aynı dosyaya dönüyor ve güncelleme yeniden duruyordu. Her uyarıdan sonra kilidi yine siz açarsınız. Atlanan dosya sayısı özette yazar; sonraki güncelleme o dosyaları yeniden sorar. İstek sıklığı uyarısında dosya atlanmaz; bir süre bekleyip yeniden deneyin.
- **Duraklama nedeni:** güncelleme UYAP koruması yüzünden durduğunda ekranda UYAP'ın verdiği asıl neden ve kilidin nereden açılacağı yazar.
- **Ücretli sorgular:** ücretli banka, araç, taşınmaz ve icra dosyası sorgusunun sonucu, istek UYAP'a gittikten sonra ekran kapansa da kaydedilir. Bu aşamada **Durdur** gizlenir. Dosyayı yeniden açtığınızda önceki sorgunun sonucu beklenir. Sonuç gelmezse ücretin alınmış olabileceği yazar; yeniden sorgulamadan önce UYAP ekranından kontrol edin.
- **Yan ya da ters taranmış TIFF:** taranmış belgede atıf araması sayfayı artık görüntüleyicideki yönüyle okur. Uzun belgede süre dolarsa okunan sayfalardaki atıflar, okumanın yarım kaldığını söyleyen notla listelenir.
- **Karar künyeleri:** yerel mahkemenin esas ve karar numarası artık metinde anılan Yargıtay, Danıştay ya da bölge adliye mahkemesine yazılmaz.

## 1.19.87

- **İnmemişler:** bu sürümden itibaren toplu indirdiğiniz evraklar hatırlanır; aynı dosyada **Toplu indir** ekranı yalnız henüz inmemiş evraklar seçili açılır ve atlanan evrak sayısını yazar. **Tümünü seç** bütün evrakları geri getirir. Evrak, ancak ZIP diske kaydedilince inmiş sayılır; ayırt edilemeyen evrak yeniden indirilir. Önceki sürümlerden yalnız kayıtlı parçalı indirmeler tanınır.
- **İndirme kaydı:** bu kayıt bilgisayarınızda şifreli ve hesabınıza bağlı saklanır, yedeğe girmez. **Bu dosyanın indirme kaydını sıfırla** yalnız o dosyanın kaydını siler. Tamamlanan indirme planı artık yeni indirmeyi engellemez.
- **Daha az iç içe klasör:** **Klasör düzeninde indir** artık ZIP içinde yalnız mahkeme ve esas no klasörünü, onun altında evrak türü klasörlerini açar. Ekler ayrı klasöre değil ana evrakın yanına konur ve onun adıyla başlar. Yarım kalmış parçalı indirmeler eski klasörleriyle tamamlanır. Legaluga Masaüstü eşitlemesi açıkken ayrıntılı düzen sürer; arşivi Mac'te Legaluga Masaüstü ile açacaksanız önce eşitlemeyi açın.
- **ZIP'te "yol çok uzun" hatası:** uzun mahkeme, avukat ve evrak adları ZIP'te kısaltılır; esas numarası ve tarih korunur. ZIP'i yine de kısa yollu bir klasörde ayıklayın; çok derin bir klasörde Windows sınırı aşılabilir.
- **Kaydedilemeyen ZIP:** disk dolu, indirme iptal edilmiş ya da izin yoksa neden ekranda yazılır. Aynı sekmede yeniden denediğinizde alınmış evraklar UYAP'tan bir daha istenmez.
- **Seçili evrakların ZIP'i:** dosyanın bir bölümünü tek ZIP olarak indirdiğinizde ZIP adına tarih ve saat eklenir. Masaüstü eşitlemesi açıkken de önceki arşivin üstüne yazılmaz.
- **Masaüstü eşitlemesi:** adı kısalan dosyanın bu sürümdeki ilk tam arşivi eskisinin yerini almaz, yanına iner. Eski ZIP'i kendiniz silebilirsiniz.
- **Toplu indir ekranı:** ekran pencerenin tamamını kullanır. Geniş pencerede evrak ağacı solda, seçenekler ve tempo sağda durur. Koyu temada beyaz görünen kaydırma çubukları düzeltildi.
- **Güncelleme bildirimi:** eklenti güncellendiğinde sağ üstteki zilde yeni sürümde nelerin eklendiği yazar. Arada görmediğiniz sürümler varsa onların yenilikleri de listelenir.

## 1.19.86

- **Araç, taşınmaz ve icra dosyası sorgusu:** icra dosyasının **Borçlu sorguları** sekmesinde, seçtiğiniz borçlunun araçlarını (EGM), taşınmazlarını (TAKBİS) ve alacaklı olduğu icra dosyalarını sorgulayabilirsiniz. Her sorgudan önce kalan ücretsiz hak veya ücret gösterilir ve onayınız istenir. Haciz talebi hazırlanmaz ve gönderilmez.
- **Son güncelleme:** bu sorguların son sonucu bilgisayarınızda şifreli saklanır. Dosyayı yeniden açtığınızda yeni sorgu yapılmadan tarihiyle gösterilir; 90 günü geçen sonuç silinir. Banka sonuçlarında da aynı tarih yazar.
- **Borçlu listesi:** **Borçlu sorguları** sekmesi açılınca liste kendiliğinden gelir. Her sorgunun durumu ve sonucu kendi bölümünde görünür; uzun listenin ilk 10 kaydı açık gelir.
- **Dilekçeyi UYAP editöründe aç:** mahkeme, esas numarası, taraflar ve imza bölümü yazılı dilekçe, UYAP Doküman Editörü'nde (`udf.adalet.gov.tr`) yeni sekmede açılır. Chrome bu site için izni yalnız ilk kullanımda sorar. İzin vermezseniz ya da editör açılamazsa dilekçe UDF olarak iner. İmzalamak ve göndermek size kalır.

## 1.19.85

- **Yeni evrak'ta Güncelle:** düğme artık bütün dosyaları baştan taramaz, yalnız listenizdeki açık dosyalarda yeni evrak arar. Yeni açılmış dosyaları ve duruşmaları Dosyalarım görünümündeki **Güncelle** alır.
- Yarıda kalan genel güncelleme evrak taramasında kaybolmaz. Tarama bitince ya da iptal edilince yerine döner, **Sürdür** ile kaldığı yerden devam eder. Günüm'deki **Son güncelleme** değişiklikleri de korunur.
- **Yan panel:** panel açılınca bildirim zili, Günüm ve gizlilik düğmeleri sayfanın ortasına kaymaz, sağ kenarda panelin yanında kalır.
- Tarayıcı konsoluna yazılan hata kayıtlarında UYAP'ın hata metni ve evrak türü yer almaz.

## 1.19.84

- **Dosya açma:** dosya penceresi yerine UYAP uyarısı gelirse uyarının metnini görürsünüz. UYAP yavaş yüklüyorsa eklenti hemen hata vermez, pencereyi 30 saniyeye kadar bekler. UYAP seçenek listesini göndermediyse "listeniz eski olabilir" demek yerine **Tekrar dene** sunar.
- **Duruşmalarım'da not:** aynı dosyanın birden çok duruşması varsa not alanı yalnız tıkladığınız duruşma kartında açılır. Dosya ekranındaki **Dosya notu** alanında `Ctrl+Enter` ile kaydettiğinizde imleç yerinde kalır.
- **Toplu indirme:** tek ZIP indirirken hata veren her evrakta bütün evrak listesi yeniden istenmez. Tek ZIP'ten parçalı indirmeye geçerken eski planı mı sürdüreceğinizi, yeni plan mı yapacağınızı siz seçersiniz. İndirme düğmesi evrakı ve ekleri ayrı sayar.
- UYAP'ın adını bildirmediği UDF ve EYP evrak tanınır, ZIP'e `.bin` olarak girmez. Evrak açılırken liste kendiliğinden yenilenirse eski evraklar da bulunur ve açılır.
- **Karar künyeleri:** onanan veya bozulan alt derece kararının numarası artık Yargıtay künyesi sayılmaz. "Dairesine ait" ve "Dairesine göre" biçimindeki atıflar da bulunur.
- **PTT sorgusu:** PTT sayfası sorgu sırasında yeniden yüklenirse sorgu uzun süre beklemez, hata verip sıradakine geçer.
- **Genel güncelleme:** yarıda kalan güncelleme sürdürülemezse "sürdürülüyor" yazısında kalmaz, duraklar ve **Sürdür** düğmesini gösterir. Geri/ileri ile döndüğünüz UYAP sekmesinde istekler yeniden çalışır.
- Aynı Chrome profilinde iki UYAP hesabı kullanıldığında, toplu indirme bitince eklentinin eski girişin hesabına dönmesi önlendi.
- Kurulumu yeniden açıp tamamlamak, açık olan savcılık taramasını ve evrak takibini kapatmaz. Kutuların sonundaki açıklama başlıklarına `Tab` ile ulaşılır.
- **Daha az izin:** kullanılmayan `ptt.etebligat.gov.tr` site izni kaldırıldı. E-tebligat bilgisi dosyadaki mazbatadan okunmaya devam eder.

## 1.19.83

- **Günüm:** günün ilk girişinde bugünkü duruşmalarınızı, ilk duruşma saatini, görülmemiş evrakı ve planlı bakımı gösteren bir kart açılır. Otomatik açılmasını karttan kapatabilirsiniz.
- **Neler değişti:** genel güncellemeden sonra yeni dosya ve evrakları, tarihi veya saati değişen ve iptal edilen duruşmaları Günüm'de görebilirsiniz. İlk güncelleme karşılaştırmaya başlangıç olur; sonuçlar sonraki güncellemeden itibaren görünür.
- **Bildirimler:** UYAP duyuruları sağ üstteki zilde toplanır. Duyuruları arayabilir, arşivleyebilir, 1 saat sonraya veya yarın 09.00'a erteleyebilir, bakım aralığını takviminize aktarabilirsiniz. **Tekrar Gösterme** yalnız o duyuruyu gizler. Sessiz mod varsayılan olarak kapalıdır; önemli uyarıları kapatmaz. Yaklaşan bakım için geri sayım görünür.
- **Gizlilik modu:** ekran paylaşırken `Alt+Shift+G` ya da göz düğmesiyle UYAP sayfasındaki ve eklentideki ad, dosya ve evrak bilgilerini örtebilirsiniz. Yalnız o sekmede, sayfa yenilenene kadar geçerlidir ve kayıtları değiştirmez.
- **Otomatik indirme temposu:** UYAP yavaşladığında evraklar arasındaki bekleme uzar, hızlandığında kısalır. **Toplu indir → İndirme temposu** bölümünden seçebilirsiniz; varsayılan yine **Temkinli**.
- Tek ZIP indirmesi sürerken İndirmeler panelinin boş kalması düzeltildi. Panel, verilen molanın kalan süresini de gösterir.
- Güncelleme sürerken sekmeyi çoğaltmak veya yanıtın uzaması işi başka sekmeye geçirmez. Aynı dosyanın erişim izni bir güncellemede gereksiz yere yeniden sorulmaz. UYAP erişimi sınırladıysa başlatma denemesi nedenini söyler.
- UYAP'tan duruşma yanıtı alınamazsa son duruşma listeniz korunur. Okunamayan duruşma kaydı varsa sayısı güncelleme özetinde yazar.
- **Sorun bildir** yalnız sürüm, işlem adımı, hata kodu ve süreyi panoya kopyalar; hiçbir yere kendiliğinden göndermez.

## 1.19.82

- Duruşmalar alındıktan sonra güncelleme ekranının ikinci adımda kalmasına yol açan sorun giderildi. Artık hangi işlemin sürdüğünü görebilirsiniz.
- Uzun süren kontroller sırasında başka bir UYAP sekmesinin devam eden güncellemeyi devralması önlendi.
- Son duruşma sorgusunun yanıtını beklerken **Durdur** düğmesine bastığınızda işlem yeni listeyi kaydetmeden durur.

## 1.19.81

- **Duruşma Ajandası 2.0:** farklı sayfalardaki aynı saatli duruşmalar da çakışma olarak gösterilir; iptal veya ertelenen duruşmalar çakışma sayılmaz. Yaklaşan duruşmalarda kalan süre yazar.
- Dosya numarasına tıklayınca dosya doğrudan açılır. **Takvim** düğmesi Google Takvim taslağı hazırlar; taraf adları yalnız siz işaretlerseniz eklenir.
- **3 Ay / 6 Ay / 1 Yıl** düğmeleriyle uzun dönemin duruşmaları tek listede görülür. Sonuç sayfa açık kaldıkça bellekte tutulur, yeniden açınca beklemeden gösterilir ve arkadan yenilenir.
- **İşlemler** düğmesi UYAP tabloyu yenilediğinde de ilgili satırı bulur; bulamazsa uyarı verir. Boş sorguda, dar panelde ve tablo uzadığında ajanda yerleşimi düzeltildi.
- XML evrakları önizlenebilir; kart menüsüne **Evrakları toplu indir** eklendi. Legaluga Masaüstü eşitlemesine girişte otomatik eşitleme seçeneği geldi (varsayılan kapalı). Lite görünümde arama yazıları daha okunur.

## 1.19.80

- **Duruşma Sorgula ve Takip** sayfasında duruşmaları gün ve saat sırasıyla görebilirsiniz. Açık sonuç sayfasında mahkeme, dosya numarası veya taraf adıyla arama yapabilir, aynı saatteki duruşmaları görebilirsiniz.
- **İşlemler** sizi UYAP tablosundaki ilgili satıra götürür. Ajandaya döndüğünüzde aramanız ve listedeki yeriniz korunur.
- Ajanda gizli metinleri göstermez. Gün başlıkları gece yarısında yenilenir. Dar ekranlarda tablo ve işlem düğmelerinin yerleşimi iyileştirildi.

## 1.19.79

- Ayarlar'a **Legaluga Masaüstü ile eşitle** seçeneği geldi; varsayılan olarak kapalıdır. Açınca dosya künyeleri, duruşma tarihleri ve eşitleme açıkken indirdiğiniz arşivler `İndirilenler/Legaluga-Senkron` klasörüne yazılır ve Legaluga Masaüstü bunları okur.
- Bu klasöre taraf, müvekkil ve vekil adları, kimlik numaraları ve oturum bilgisi yazılmaz. Dosyalar şifresiz kopyalanır ve bilgisayarınızdan çıkmaz; seçeneği açarken bu konuda onayınız istenir.
- Eşitleme açıkken arşivler dosya başına klasör düzeninde iner. **Şimdi eşitle** düğmesi klasörü hemen günceller.

## 1.19.78

- Duruşmalar görünümü yenilendi. Bugün, 7 gün, 30 gün ve Tümü aralıkları duruşma sayılarıyla gelir; liste günlere bölünür ve saat ayrı sütunda durur.
- Çakışan duruşmalar kartın içinde uyarıyla gösterilir. Özet satırı duruşma bilgisinin ne zaman alındığını söyler.
- Duruşma araması müvekkil, taraf ve vekil adlarını, notlarınızı, duruşma sonucunu ve dosya türünü de bulur. Şirket ve kurum müvekkillerin adı da aranır; listenizde olmayan dosyalar için bir kez **Güncelle**'ye basın.

## 1.19.77

- **Hata raporlama:** Sentry entegrasyonu kaldırıldı. Eklenti, teknik hata ayrıntılarını yalnız tarayıcı konsoluna yazar.
- Dosya kartlarından favorilerinizi ve renkli etiketlerinizi yönetin. Ana ekrandan müvekkillerinize ve günü gelen hatırlatmalara ulaşın.
- Liste gizliliğiyle arama metnini, taraf adlarını ve notları gizleyin. Dosya numarası, mahkeme adı, etiketler ve hatırlatma tarihi görünür kalır.
- Hızlı bakış, arama sonuçları ve ilk kurulum ekranları yenilendi. Yılbaşı teması UYAP giriş ekranında gösterilmiyor.

## 1.19.75

**İlk taramada son günlerin evrakı:** Evrak takibi ilk kez açıldığında ya da bir dosyanın evrakına ilk kez bakıldığında "Yeni" listesi artık boş kalmaz: onay tarihi son 7 gün içindeki evrak "yeni" gösterilir; daha eskileri ve tarihi okunamayanlar başlangıç sayılır. Süre **Ayarlar → Güncelleme → İlk taramada geriye dönük göster** seçeneğinden 15 ya da 30 güne çıkarılabilir veya kapatılabilir. Evrakına daha önce bakılmış dosyalar etkilenmez.

**Uykudan uyanınca zamanlı işler:** Bilgisayar uykudan uyanırken uzantının şifreli deposu birkaç saniye yanıt vermezse otomatik güncelleme ve duruşma hatırlatması gibi zamanlı işler artık hata vermeden 15 saniye sonra bir kez daha denenir.

**Hata raporlama:** İsteğe bağlı teknik hata raporları artık ayrı bir Sentry kitaplığı olmadan, eklentinin kendi küçük göndericisiyle gönderilir. Rapora giren bilgiler değişmedi; seçenek yine varsayılan olarak kapalıdır. Eklenti paketi küçüldü.

**UYAP giriş ekranı:** Giriş ekranından Yılbaşı · Kış Masalı seçeneği kaldırıldı. Kayıtlı Yılbaşı tercihi oturum açıldıktan sonra portalda uygulanır.

## 1.19.74

**Yeni evrak daha güvenilir bulunur:** Güncelleme sırasında bağlantı kısa süre koparsa (ör. Mac uykudan uyanırken, Wi-Fi ya da VPN değişince) güncelleme artık "Sürdür"e basılmasını beklemez; birkaç dakika sonra, bağlantı gelince kaldığı yerden kendiliğinden sürer. Önceden kalan dosyalara (çoğu kez sırada sonda olan icra dosyaları) bakılmıyor, günlük otomatik güncelleme de başlamıyordu. UYAP hâlâ erişilemiyorsa güncelleme hiçbir evraka bakmadan "tamamlandı" demez, beklemeye devam eder. Uzun süre duraklamış bir güncelleme sürdürülünce daha önce bakılmış dosyaların evrakına da yeniden bakılır.

**Aynı bilgili evraklar:** Çok borçlu icra dosyalarında evrak numarası olmayan tebliğ mazbataları gibi aynı bilgileri taşıyan evraklardan sonradan gelen de artık "yeni evrak" sayılır; dosya ekranının "Yeni" grubunda her biri kendi satırında görünür. Güncellemeden sonra daha önce görülmüş evraklar yeniden "yeni" görünmez.

**Dosya listesi alınamayınca:** UYAP'ın dosya listesinin bir sayfası hata verirse sayfa bir kez daha istenir, sonraki sayfalar yine taranır; evrakına bakılamayan açık dosya sayısı güncelleme özetinde ayrıca söylenir.

## 1.19.73

**Güvenlik düzeltmesi:** Özel hazırlanmış bir UDF evrakı, evrak görüntüleyicide açıldığında Markdown kopyasını üretirken UYAP sekmesini uzun süre dondurabiliyordu. Tablo dönüşümü artık görüntüleyicinin sütun sınırını izler ve Markdown kopyası 4 MiB ile sınırlıdır; sınır aşılırsa kopyanın kesildiği belirtilir. Olağan evrakların Markdown çıktısı değişmez.

**Markdown kopyası:** İç içe tablolardaki | işareti artık tek kez kaçırılır; satır taşan birleşik hücreler kaybolmaz.

1.19.72'deki temaların giriş sayfasında da uygulanması, yenilenen temalar ve Ayarlar'daki tema ön izlemesi bu sürümde de geçerlidir.

## 1.19.72

**Temalar giriş sayfasında da:** Cam · Berrak, Cam · Derin, Cam · Renkli ve Yılbaşı · Kış Masalı temaları artık oturum açmadan önceki UYAP giriş sayfasında da uygulanır. Giriş sayfasının sol altındaki küçük tema simgesinin üzerine gelince ya da klavyeyle odaklanınca açılan seçiciden tema tek tıkla değiştirilir; seçim ana sayfa ve Ayarlar'la aynı ayardır. Giriş düğmelerine ve UYAP'ın açık/koyu geçişine dokunulmaz.

**Daha güzel temalar:** Dört tema giriş ve ana sayfada yenilendi. Cam · Renkli gerçekten renkli bir zemin ve canlı bir hale kazandı; Cam · Derin'de ışıklı başlık alanı koyu zeminden ayrıldı; Cam · Berrak daha uyumlu bir safir-menekşe paletine geçti; Yılbaşı · Kış Masalı giriş sayfasında ışık zinciri, ay, kulübe, çamlar, karlı tepeler ve çelenkli portal simgeleriyle zenginleşti. Okunabilirlik iki kipte de gözden geçirildi; klavye odağı ve "şeffaflığı azalt" tercihi korunur.

**Ayarlar'da tema ön izlemesi:** **Ayarlar → UYAP ana sayfası** bölümünde her tema için küçük bir ön izleme kartı gösterilir; karta basmak temayı seçer.

## 1.19.71

**Toplu indirmede atlanan evraklar:** Evrak numarası olmayan tebliğ mazbataları ve aynı anda onaylanan ilamlar gibi aynı bilgileri taşıyan evraklar artık tek evrağa indirgenmez; her biri ayrı ve liste sırasıyla iner, sıra doğrulanamazsa yanlış belge indirmek yerine notla atlanır. Aynı ana evrağın aynı adlı ekleri, liste yenilendikten sonra da ek sayısı ve ad sırası tutuyorsa sırasıyla iner; tek evrak görünümünde ve Tebligat'ta eski katı eşleştirme sürer.

**Doğru bitiş sayıları:** Bitiş iletisi, karttaki durum ve İndirmeler paneli inen, indirilemediği için notla atlanan (kaçının ek olduğu) ve ayrı alınamayan evrak sayılarını ayrı yazar; notlu evraklar artık "diske kaydedildi" sayılmaz.

**Parça adları:** Parçalı indirmedeki ZIP parçası başka bir indirme eklentisi yüzünden farklı adla (ör. rastgele kimlikle) kaydedilirse uyarı ve gerçek dosya adı gösterilir; böyle bir parça yarıda kalmış sayılıp yeniden indirilmez.

## 1.19.70

**Canlı indirme barı (UYAP ekranı ve dosya penceresi):** Toplu indirme (parçalı ve tek ZIP) sürerken dosya penceresinin üstünde tüm sekmelerde sabit duran canlı ilerleme barı ve panel ile dosya penceresi kapalıyken UYAP ekranının sağ altında beliren yüzen canlı indirme barı eklendi. Yüzde, alınan/kaydedilen evrak sayısı, o an inen evrak başlığı, saniye saniye akan etkin süre ile mola geri sayımı ve tek tıkla **Duraklat / Durdur** ile **İndirmeler** geçişi sunar; İndirmeler kartlarındaki etkin süre de artık saniye saniye güncellenir.

## 1.19.69

**UYAP ana sayfa temaları (Cam ve Yılbaşı):** Ayarlar’daki **UYAP ana sayfası** bölümüne isteğe bağlı **Cam · Berrak**, **Cam · Derin**, **Cam · Renkli** ve **Yılbaşı · Kış Masalı** tema seçimi eklendi; temalar yalnız cihazda çalışır ve dışarıya veri göndermez.

## 1.19.68

**PDF için Markdown olarak indir:** Legaluga görüntüleyicisinde metin katmanlı, tek sütunlu PDF evraklar artık bu cihazda Markdown (`.md`) olarak indirilir; metin hiçbir sunucuya gönderilmez. Taranmış, çok sütunlu, tablo yoğun, sağdan sola veya metin kayıplı belgelerde eksik kopya üretilmez ve nedeni açıkça söylenir; yinelenen üst/alt bilgi çıkarıldığında ya da filigran atlandığında uyarı gösterilir.

**Tek ZIP arka planda sürer:** Parçalı indirme kapalıyken (tek ZIP) başlatılan indirme, dosya ekranı kapatılsa da bu sekmede arka planda sürer ve bitince ZIP’i kaydeder. Aynı dosya yeniden açılınca ilerleme ve **Durdur** görünür; **İndirmeler** kartı süren tek ZIP’te **Dosyayı aç** sunar, sekme kapanırken kaydedilmemiş evrak varsa tarayıcı uyarır.

## 1.19.67

**UYAP’ın “PDF Olarak İndir” düğmesi:** UYAP’ın kendi evrak ekranında açık evrak UDF ise bu düğme Legaluga’nın bu cihazda ürettiği, yazı tipi gömülü PDF’i indirir; Türkçe harfler eksik çıkmaz. Dönüşüm yapılamazsa düğme UYAP’ın kendi PDF’ini verir. Ayarlar’dan kapatılabilir.

**Markdown olarak indir:** Legaluga görüntüleyicisinde UDF evrak, başlıkları, listeleri ve tablolarıyla Markdown dosyası olarak indirilir; dosya bu cihazda üretilir, görseller gömülmez.

**Düzeltmeler:** UYAP’ın web editörüyle hazırlanmış UDF’ler (ör. tensip tutanağı) artık PDF’e dönüşür. Çok ekli dosyalarda toplu indirme “plan geçersiz veya sınırları aşıyor” iletisiyle reddedilmez; plan reddedilirse ileti nedeni söyler. Ek adındaki görünmeyen karakterler indirmeyi durdurmaz.

## 1.19.66

**Toplu indirmede klasör ağacından seçim:** Evrak türü alanı ve kapsam düğmeleri yerine Evraklar sekmesindeki klasör yapısıyla aynı seçim ağacı geldi; dosya klasörü, UYAP tür klasörü, evrak ve ekleri ayrı ayrı işaretlenir. **Tümünü seç**, **Seçimi temizle**, **Son 20** ve **Yeni** hazır seçimleri ile ağaçta arama bulunur; seçim indirme başlarken dondurulur.

**İndirme geçmişi:** İndirmeler ekranı biten, yarım kalan ve hata veren indirmeleri kullanıcı **Kaldır** ile silene kadar gösterir ve bütün UYAP sekmelerinde canlı eşitlenir. Sekmesi kapanan iş **Yarım kaldı** görünür; **Kaldığı yerden devam et** dosya açılmadan sürdürür, başka sekmede süren iş oradan duraklatılabilir. UYAP'ın yoğun saatlerdeki geçici hataları ve oturum düşmesi indirmeyi hataya düşürmez; iş duraklar ve kendiliğinden sürer. Sürekli gelmeyen evrak **Bu evrakı atla ve sürdür** ile geçilebilir.

## 1.19.65

**İndirme temposu** ayarı: Hızlı evrak indirme onay kutusunun yerine Temkinli (varsayılan), Hızlı ve Özel seçenekleri; Özel'de evrak arası bekleme, mola sıklığı ve mola süresi girilir, Ayarlar 100 evraklık bekleme tahminini gösterir. Eksik ya da geçersiz Özel değerinde temkinli tempo uygulanır; UYAP koruması devreye girdiğinde otomatik işlemler yine kalıcı durur. **UYAP oturumunu koru** açıkken birden çok UYAP sekmesi birlikte yaklaşık iki dakikada tek yoklama gönderir. PDF okuyucu ve hata raporu kitaplığı güncellendi.

**Mazeret dilekçesi taslağı:** Çakışan duruşma için taslak hazırlanır ve UDF olarak indirilir; baro ve sicil bilgisi Ayarlar’dan yazılır. **Dilekçe şablonu (UDF):** Dosyanın boş UDF dilekçe şablonu kartta ve dosya ekranında indirilir. **EYP ZIP:** UYAP’ın .zip adlı EYP gönderisi paket olarak açılır. Sabit panel UYAP sol menüsünün ölçeğini korur; uzantı sayfalarının stil politikasından satır içi stiller kaldırıldı. Not hatırlatma tarihi boşaltılınca hatırlatma kaldırılır.

**UYAP hesabı ayrımı:** Başka bir e-imzayla UYAP'a girildiğinde o hesabın taradığı dosyalar önceki hesabın kayıtlarının üzerine yazılmaz; hangi hesapla girildiyse onun dosyaları, notları, duruşmaları ve vekil adı gösterilir. Önceki hesaba dönülünce kayıtları ve yarıda kalan güncellemesi geri gelir. Yeni hesapta kurulum tamamsa ilk tarama kendiliğinden başlar. İki pencerede iki hesap açıkken yalnız daha yeni giriş geçerlidir; öteki pencerede güncelleme başlamaz ve “Bu hesaba geç” sunulur.

## 1.19.64

Toplu indirmede **Klasör düzeninde indir** seçeneği; UYAP ana sayfasında tanıtım kutularını gizleme ayarı ve Legaluga şeridi; UYAP penceresinde **Legaluga'da aç** ile Ödeme/Evrak Gönder geçişleri, Özet'te duruşma bilgisi. Takılan toplu indirme, Atıflar panelindeki geçici yeniden deneme hatası ve Vergi Takibi devrinin eşzamanlı alımlarda tek kullanımlık kalması düzeltildi; UYAP'ın dosya iznine uymayan veri artık gösterilmez.

## 1.19.63

Duruşma paketinde UDF evraktan PDF üretimi yaklaşık 2,6 kat hızlandı; üretilen PDF dosyaları ~%53 küçüldü (#122).

## 1.19.62

UYAP’ın kendi evrak ekranında açık evrak UDF ise Legaluga araçlarında **UDF olarak indir** görünür; UYAP’ın yüklediği özgün `.udf` dosyası yeniden istenmeden bu cihazdan kaydedilir. Türü belirsiz evrakta önce içeriğe bakılır, UDF değilse indirilmez. Legaluga görüntüleyicisinde de UYAP türünü veya adını bildirmese bile UDF olarak açılan evrakta **UDF olarak indir** çıkar.

## 1.19.61

**Legaluga ile aç** yeniden evrak listesini ve evrakları getirir. 1.19.59 ve 1.19.60'ta Evrak sekmesi, evrak açma, arama, Güncelle ve indirme UYAP'a istek göndermeden **UYAP kapısı kapandı** hatasıyla duruyordu; **Otomatik işlemleri yeniden aç** bunu düzeltmiyordu. Güncellemeden sonra UYAP sekmesini yenileyin.

## 1.19.60

Metin katmanı olmayan PDF, TIFF ve resimde Atıflar paneli **Taranmış belgede atıfı ara** düğmesini gösterir. Okuma yalnız bu düğmeyle, bu cihazda, paketlenmiş Türkçe modelle ve en çok 12 sayfayla yapılır. Görüntü ve metin makineden çıkmaz; sonuç yalnız o sayfa görünümünün belleğinde tutulur.

## 1.19.59

UYAP indirme ve işlem koruması (403/429/503, Retry-After, PRTL_GNL_1-1 veya doğrulama sayfası) bütün sekmelerdeki otomatik UYAP isteklerini durdurur; süre dolunca kendiliğinden devam etmez. Ayarlardaki **Otomatik işlemleri yeniden aç** yalnız kilidi kaldırır. İndirme ve sorgular tek kuyrukta, önceki sürümden yavaş aralıkla gider. **UYAP oturumunu koru** varsayılan olarak kapalıdır.

## 1.19.58

Atıf panelinde işaretlediğiniz künyeler **Seçilenleri aç** ile seçim sırasıyla tek sekmede açılır. Karar numarası olmayan künyeler (Anayasa Mahkemesi bireysel başvurusu hariç) seçilemez; en çok 10 künye gider, adres sığmazsa aktarılacak sayı yazılır.

## 1.19.57

Dar ve kısa pencerelerde popup, sekmeler, filtreler, ayarlar, indirme durumu ve bildirimlerin taşması giderildi. Uzun dosya numaraları ve tebligat bilgileri kutuya sığar; atıf menüsü pencere sınırında kalır. İndirme düğmeleri sözcükleri bölmeden satıra geçer. Koyu temada not biçimi ve paket sıra numaralarının okunabilirliği artırıldı.

## 1.19.56

UYAP’tan açılan tek belge görünümünde PDF/UDF/EYP önizlemesinin geniş pencerede 390 piksellik bir sütuna sıkışması düzeltildi. Belge mevcut pencere genişliğini kullanır.

## 1.19.55

UYAP’ın kendi evrak ekranındaki **Legaluga ile aç** ve **Atıfları bul** düğmeleri, UYAP’ın zaten yüklediği PDF/UDF/EYP belgeyi cihazda kullanır; belgeyi yeniden istemez. Görünüm yalnız belge ve karar atıflarını açar. EYP üst yazısı ve ekleri mevcut okuyucuda seçilebilir. **Cihazdan aç** ile yerel PDF/UDF/EYP seçilebilir. Güncellemeden sonra UYAP sekmesini yenileyip evrakı açın. Atıf taraması okunabilir metinle sınırlıdır; OCR yapılmaz.

## 1.19.54

UYAP, HTTP `200` yanıtında `PRTL_GNL_1-1` güvenlik engeli bildirdiğinde tarama ve otomatik oturum yoklaması durur. Kontrol noktası bu Chrome profilinde şifreli saklanır; kısıtlama kalktığında **Sürdür** ile devam edebilirsiniz. Aynı sekme ve oturumda başarıyla alınmış mahkeme liste kapsamları ve sayfaları atlanır. Yeni sekme, sayfa yenilemesi veya yeni oturumda dosya kimliklerini tazelemek için listeler yeniden alınır; güvenlik nedeniyle duraklamış iş kendiliğinden başlamaz.

## 1.19.53

`.eyp` paketindeki üst yazı otomatik açılır; üst yazı veya ek seçicisinden diğer belgeler görüntülenir. Birden fazla üst yazı varsa seçim istenir. **Aslını indir** özgün EYP paketini, **PDF indir** seçili belgeyi verir. UDF evraklarında **UDF olarak indir** özgün `.udf` dosyasını indirir; EYP içinden açılan UDF için de kullanılabilir. Paketteki PDF, UDF, TIFF, resim, HTML ve düz metin mevcut güvenli okuyucularda açılır; diğer biçimler indirilebilir. E-imza doğrulanmaz. Açılmış paket en fazla 64 MiB ve 200 girdi olabilir; bozuk, şifreli veya sınırı aşan pakette özgün indirme bağlantısı korunur. Paket cihazda açılır; belge içeriği sunucuya gönderilmez.

## 1.19.52

Yalnız **idare mahkemesi ve bölge idare mahkemesi dosyalarında**, tanınan Danıştay atıflarında **Danıştay’da ara** görünür. Mevcut **Tam metni aç** bağlantısının yanındadır. Resmî Danıştay sayfasını yeni sekmede açar; daire ile esas ve varsa karar numarası alanlarını hazırlar. **Ara** düğmesine siz basarsınız; istenirse sitenin doğrulamasını tamamlarsınız. Yalnız esas numaralı atıflarda karar numarası uydurulmaz. Belge, alıntı veya UYAP oturumu aktarılmaz. Form değişmişse ya da yazılmış ölçütlerle çelişiyorsa açıklama gösterilir; mevcut arama alanlarının üstüne yazılmaz. Bu özellik için yalnız `karararama.danistay.gov.tr` adresine erişim eklenmiştir.

## 1.19.51

**Atıflar** başlangıçta kapalıdır; düğmeye basınca belge alanının yüksekliğini değiştirmeyen bir panel açılır. Mahkeme veya numara ile listede arayın. Liste kendi içinde kayar; **×**, dışarı tıklama veya **Esc** ile kapanır. Her atıfta **Alıntıyı kopyala**, evraktaki ilk geçişin bulunduğu bölümü karar künyesiyle birlikte panoya kopyalar. Kısa önizleme bu bölümü gösterir; uzun bölümlerin kesilen uçları **…** ile belirtilir. Alıntı görüntüleyicinin okuduğu metinden alınır ve cihazınızda kalır; kararın özgün metniyle karşılaştırılmalıdır.

## 1.19.50

Evrak araç çubuğunda **Aslını indir** özgün dosyayı, **PDF indir** PDF kopyasını kaydeder. PDF olan evrakta tek **PDF indir** düğmesi bulunur ve kaynak baytlar değişmez. UDF, TIFF, JPEG, PNG, HTML, TXT ve XML dönüşümü cihazınızda yapılır; kapak veya içindekiler eklenmez. Desteklenmeyen ya da eksiksiz dönüştürülemeyen belgede asıl dosya indirilebilir. Belge değişince veya dosya penceresi kapanınca dönüşüm iptal edilir.
