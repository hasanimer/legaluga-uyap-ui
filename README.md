# Legaluga UYAP Asistanı

UYAP Avukat Portalı'ndaki dosyalarınızı kişi adı, dosya numarası, mahkeme veya notla bulun; dosyayı ve evrakını aynı panelden açın.
Eklenti, **Av. Hasan İmer Akın** tarafından meslektaşlarının ücretsiz kullanımı için geliştirilmiştir.

**[Chrome Web Mağazası'ndan kurun](https://chromewebstore.google.com/detail/legaluga-uyap-asistan%C4%B1/aicknihmpdcbfgidifffinnbgbghkmcn?hl=tr)** · [Yerel demo](#geliştiriciler-için-demo-ve-testler) · [Hata ve öneriler](https://github.com/hasanimer/legaluga-uyap-ui/issues)

Bu depo arayüzü, genel araçları ve yerel şifreleme altyapısını **MIT lisansıyla** sunar. UYAP işlem motoru özel kaynaklıdır; tam eklenti mağazadan kurulur.

> Bu rehber, **1.19.97** paketinin davranışlarını anlatır. Mağazada yayımlanan sürüm ayrıca kontrol edilmelidir; buradaki yeni özelliklerin tamamı mağaza sürümünde henüz bulunmayabilir.
> Sürüm notları [CHANGELOG.md](CHANGELOG.md) dosyasındadır; en yeni sürüm üsttedir.

Görseller gerçek arayüz bileşenlerinden **örnek verilerle** hazırlanmıştır; gerçek kişi, dava veya UYAP oturumu içermez.

[İlk kurulum](#ilk-kurulum) · [Günlük kullanım](#günlük-kullanım) · [Evrak önizleme ve dışa aktarma](#evrak-önizleme-ve-dışa-aktarma) · [Toplu indirme](#toplu-indirme-ve-ilerleme) · [Verileriniz](#verileriniz-ve-şifreleme)

## Vatandaş Portalı

Açık bir dosyadan [ZIP indirmek](#vatandaş-portalından-indirme) için site erişimini sürekli açık tutmanız gerekmez. Dosya taramak ve evrakları ayrı ayrı indirmek için aşağıdaki adımları izleyin.

1. Avukat Portalı dışındaki bir sekmede Legaluga simgesine basın. **Vatandaş Portalı → Etkinleştir** ile site erişimine izin verin. Avukat hesabı veya Avukat Portalı kurulumu gerekmez.
2. [Vatandaş Portalı](https://vatandas.uyap.gov.tr/) üzerinden giriş yapıp **Dosya Sorgulama** ekranına gidin. Yargı türünü ve diğer ölçütleri portalda seçin. Sağ alttaki **Legaluga · Vatandaş** düğmesini açıp **Dosya sorgula** seçeneğine basın. Daha önce sorguladıysanız sonuçlar doğrudan görünür.
3. **Otomatik tara** ile geçerli sorgunun sayfalarını bir arada arayın. Bu işlem portalda seçtiğiniz ölçütlerle sınırlıdır. Bir dosyayı **Dosyayı aç → Evrak sekmesini aç** ile açın. Evrak listesinde de **Otomatik tara** tüm sayfaları gezer. İsterseniz önce **Ekleri de yükle** seçeneğini işaretleyin.
4. **Toplu indir** için evrakları tek tek işaretleyin veya aramanıza uyanların tümünü seçin. Arama veya filtre değişince seçim temizlenir. Son evrak özeti toplu seçime girmez. Ekler ayrı seçilir. Henüz yüklenmemiş ekler seçime dahil olmaz.
5. Dosyalar sırayla, ayrı ayrı indirilir. Chrome birden çok indirme için izin isteyebilir. **Durdur** veya paneli kapatma yeni işlemleri keser. Chrome’a önceden ulaşan indirme devam edebilir. Tamamlanmayan indirmeleri Chrome’dan kontrol edin.
6. İndirme durursa paneli açık tutun. Dosya ve liste değişmediği sürece doğrulanan evraklar seçimden çıkar, kalanlar seçili kalır. **Kontrol et** işaretli evrakı Chrome’un İndirilenler bölümünde kontrol edin. Doğru indiyse işaretini kaldırın. **Devam et** yalnızca seçili evrakları indirir. Tek tek indirmeye dönmek için **Seçimi kaldır** düğmesini kullanın.

Tarama en çok 200 sayfa, 10.000 kayıt ve 500 ek yükleme adımıyla sınırlıdır. Panel kapanınca sonuçlar temizlenir. Sayfa veya dosya değişirse listeyi yeniden tarayın. Desteği kapatmak için başka bir sitede Legaluga simgesinden **Vatandaş Portalı → Kapat** seçeneğini kullanın.

## İlk kurulum

1. Mağaza bağlantısından **Chrome'a ekle**'ye basın; Legaluga simgesini araç çubuğuna sabitleyin.
2. [UYAP Avukat Portalı](https://avukat.uyap.gov.tr/)'nı açıp giriş yapın. Giriş tamamlandığında ilk kurulum **Legaluga Asistan** panelinde otomatik görünür; ayrı kurulum sekmesi açılmaz.
3. Önce bağlantı ve UYAP oturumu kontrol edilir. Giriş gerekiyorsa resmî UYAP ekranında tamamlayın; giriş bilgilerinizi Legaluga paneline yazmanız gerekmez.
4. İlk bağlantıda hesabınızdaki ad **vekil adı** alanına alınır. Bu adın vekil olarak geçtiği taraflar **Müvekkil** olarak gösterilir. Gerektiğinde adı düzenleyin; birden fazla adı virgülle ayırabilirsiniz.
5. Taranacak yargı türlerini, açık/kapalı dosya kapsamını ve gerekirse savcılık illerini seçin. Görünüm, güncelleme ve bildirim tercihleri varsayılan değerleriyle başlar; **Ayarlar**'dan değiştirebilirsiniz.
6. **Kaydet ve taramayı başlat** ilk taramayı başlatır. **Kurulumu tamamla** yalnız seçimlerinizi kaydeder.

Tarama başlatırken oturum hazır değilse istek bağlantıyı bekler. Giriş tamamlanıp bağlantı doğrulandığında seçtiğiniz kapsamda kendiliğinden başlar; yeniden **Güncelle**'ye basmanız gerekmez. Bekleyen isteği iptal edebilirsiniz. Bir bağlantı veya doğrulama hatası gösterilirse paneldeki yönlendirmeyi izleyin.

E-imza ekranındaki duyuru kapanır. Panelin otomatik açılması ve bekleyen dosya işlemleri giriş tamamlanmasını bekler.

Yeni kurulumda mahkeme yargı türleri ile açık ve kapalı dosyalar seçilidir. Savcılık taraması, otomatik güncelleme ve yeni evrak takibi başlangıçta kapalıdır. Kurulumdaki kapsam, UYAP dosyalarını seçer; bilgisayarınızdaki klasörleri taramaz.

Seçimleri daha sonra **Ayarlar** içinden değiştirebilir veya **Kurulum seçimlerini yeniden aç** ile bağlantı, kapsam ve ayar adımlarına dönebilirsiniz. Yeni kapsam sonraki taramada uygulanır; kapsam dışında kalan eski yerel kayıtlar korunur.

**1. Bağlantıyı kontrol edin; gerekirse UYAP’ın kendi ekranında giriş yapın.**

![İlk kurulum: panelde UYAP bağlantısı ve giriş yönlendirmeleri — örnek veriler](docs/images/01-uyap-baglantisi.png)

**2. Taranacak yargı türleri ile açık/kapalı dosya kapsamını seçin.**

![İlk kurulum: yargı türü ve tarama kapsamı seçimleri — örnek veriler](docs/images/02-tarama-kapsami.png)

## Günlük kullanım

UYAP sekmesinde Legaluga simgesi veya **Alt+Shift+D** paneli açar. Panel yeni kurulumda sabittir; önceki sabitleme tercihiniz korunur. Sayfa yakınlaştırılırken panel ekran boyutunu korur. Paneli sabitleyebilir, genişliğini değiştirebilir ve açık/koyu temayı seçebilirsiniz. Başka bir sitedeyken simge hızlı arama penceresini açar; dosya açma işlemi UYAP sekmesinde yürür.

- **Güncelle:** Seçili kapsamın dosya listesini mevcut UYAP oturumunuzla yerel indekse alın.
- **Akıllı güncelleme** varsayılan olarak açıktır. Açık ve kapalı dosyaları birlikte tararken açık liste her seferinde alınır. Açık dosyalar değişmemişse uygun birimlerin kapalı listeleri son tam taramadan itibaren 24 saate kadar yeniden kullanılır. Yalnız kapalı listede görünen değişiklikler bu sürenin ardından yapacağınız ilk güncellemeye kalabilir. **Ayarlar → Güncelleme** bölümünden **Baştan tara** ile hemen yenileyebilir veya Akıllı güncellemeyi kapatabilirsiniz. Savcılık, duruşma ve açık dosyalardaki yeni evrak kontrolleri sürer.
- **Ara:** Ad, dosya numarası, mahkeme veya kendi notunuzu yazın. Türkçe karakter varyantları normalleştirilir; `2031/123` gibi dosya numaralarıyla da arayabilirsiniz.
- **Daralt:** Yargı türü, dosya durumu, müvekkil ve yeni evrak filtrelerini kullanın; sonuçları uygunluğa, açılış tarihine veya dosya numarasına göre sıralayın.
- **Aç:** **UYAP’tan aç** dosya ekranını, **Legaluga ile aç** doğrudan evrakları açar. Kişi adına tıklayarak aynı adın geçtiği dosyaları görebilirsiniz.
- **Takip et:** **Duruşmalarım** ve **Yeni evrak** görünümlerini kullanın. Yeni evrak takibini ayarlardan açın; ilk tarama başlangıç listesi oluşturur. **Yeni evrak** görünümündeki **Güncelle** yalnız kayıtlı açık dosyalarınızda yeni evrak arar; dosya listesi ve duruşmalar **Dosyalarım** görünümündeki **Güncelle** ile yenilenir.

Arama kutusunda **↑ ↓** ile sonuç seçin, **Enter** ile açın, **Esc** ile geri dönün. Arama ve filtreler kayıtlı yerel veriler üzerinde çalışır. Güncelleme ve yeni belge okuma için UYAP bağlantısı gerekir. UYAP sekmesinde oturum kapandığında panelde ve bildirimlerde dosya bilgileri gizlenir. **UYAP kapalıyken günlük hatırlatma** seçeneğini açtıysanız yalnız sayılar, oturum kapalıyken de bilgisayar bildiriminde görünür.

**Ayarlar → UYAP ana sayfası → Ana sayfa teması** altında **Cam · Berrak**, **Cam · Derin**, **Cam · Renkli** ve **Yılbaşı · Kış Masalı** seçeneklerini bulabilirsiniz. Temayı UYAP ana sayfasındaki Legaluga şeridinden de değiştirebilirsiniz. Temalar cihazda uygulanır.

Müvekkil etiketi, ayarlardaki vekil adıyla dosyanın taraf/vekil kaydının eşleşmesine dayanır. Etiket görünmüyorsa önce bu adı kontrol edin. Aynı adlı farklı kişiler otomatik olarak ayırt edilemeyebilir; savcılık dosyalarında UYAP taraf bilgisini vermediğinde müvekkil eşlemesi yapılamaz.

![Dosya arama: sonuç kartları, müvekkil bilgisi, notlar ve evrak açma düğmeleri — örnek veriler](docs/images/03-dosya-arama.png)

### Duruşma çakışmaları, dilekçeler ve not hatırlatmaları

- **Mazeret dilekçesi.** **Duruşmalarım → Çakışma kontrolünü aç** seçeneğini kullanın. Çakışan duruşmanın satırında **Mazeret dilekçesi hazırla** düğmesine basın. Taslak alanlarını düzenleyin ve **Metni kopyala** veya **UDF indir** seçeneğini kullanın.
- **Dosyaya ait dilekçe şablonu.** Dosya kartındaki veya dosya ekranının üst çubuğundaki **Dilekçe şablonu (UDF)**, mahkeme hitabını, esas numarasını ve kayıttaki taraflarla vekilleri yerleştirir. **Dilekçeyi UYAP editöründe aç** aynı dilekçeyi UYAP Doküman Editörü’nde (`udf.adalet.gov.tr`) yeni sekmede dolu açar; Chrome bu site için izni ilk kullanımda sorar. İzin verilmezse ya da editör açılamazsa UDF indirilir. Dilekçeyi tamamlamak, imzalamak ve göndermek size kalır.
- **Not hatırlatması.** Dosya notunu düzenlerken **Hatırlat** alanına tarih girin ve notu kaydedin. Panel, tarihi gelen veya geçen notların sayısını gösterir. **Göster** ile bu notları listeleyin. Tarihi temizleyip kaydederek hatırlatmayı kaldırabilirsiniz. Hatırlatma tarihi sizin seçiminizdir ve hukuki süre hesabı yapılmaz.
- **UYAP kapalıyken günlük hatırlatma.** **Ayarlar → Bildirimler** bölümünden açılır, varsayılan olarak kapalıdır; açarken Chrome bildirim izni sorar. Chrome açıkken her UYAP hesabı için günde en çok bir bilgisayar bildirimi gösterilir: son girilen hesabın günü gelen not sayısı, yarınki duruşma sayısı ve duruşma listesinin kaç gün önce güncellendiği. Ad, dosya numarası ve not metni yazılmaz; UYAP’a istek gönderilmez. Yalnız ertesi gün sayılır; cuma günleri pazartesinin duruşmaları da sayılır. Sayılar bu bilgisayardaki son listeye dayanır: bildirim gelmemesi duruşma olmadığı anlamına gelmez.

Dilekçeler cihazda hazırlanır. Ayarlar’a girdiğiniz isteğe bağlı baro ve baro sicil numarası imza bölümünde kullanılır. Dilekçeyi imzalama ve UYAP’a gönderme adımlarını siz tamamlarsınız.

## Dosya ekranı

| Sekme | Ne gösterir? |
|---|---|
| **Özet** | Dosya bilgileri, son hareketler ve taraflar; icra dosyalarında UYAP'ın hesap ve tahsilat başlıkları ile tutarları. |
| **Evrak** | İlk açılışta en yeni 20 evrak. Tüm evraklar içinde dosya ve tür klasörleri. PDF, UDF, TIFF ve EYP önizleme. |
| **Borçlu sorguları** | İcra dosyasında borçlu seçimi, banka sorgusu, talep kontrolü, banka cevapları ve araç, taşınmaz, icra dosyası sorgusu. |
| **Tebligat sorgusu** | Seçilebilir tebligat zarfları, içerik ve barkod, eşleşen mazbatanın olayları ve isteğe bağlı resmî hizmet sorgusu. |
| **Safahat** | Son kaydedilmiş işlem listesi ve kullanıcı düğmeyle başlattığında güncel UYAP kaydı. |
| **Notlar / Toplu indir** | Dosyaya ait notlar ve seçtiğiniz evrakların özgün biçimleriyle indirilmesi. |
| **Duruşma paketi (deneme)** | Evrak sekmesindeki liste ve önizlemeyle belge seçimi, sıra düzenleme ve PDF paketi hazırlama. |

Masaüstünde **Özet** dosya bilgilerini, son hareketleri, tahsilatı ve tarafları iki sütunda gösterir; içerik uzarsa sekme aşağı doğru kaydırılır. Taraflar Davacı, Davalı, Sanık, Müşteki gibi UYAP sıfatlarına göre ayrı gruplarda gösterilir; vekiller ilgili tarafın satırında kalır. Dar ekranda bölümler alt alta yerleşir. Tutarlar UYAP'tan geldiği gibi gösterilir; eklenti dosya borcu hesaplamaz.

![Dosya özeti: dosya bilgileri, son hareketler ve sıfata göre gruplandırılmış taraflar — örnek veriler](docs/images/05-dosya-ozeti.png)

Evrak ilk açılışta belgeyi otomatik istemez; listeden seçince önizleme açılır. Belirli evrakı açma ve Sırayla oku doğrudan ilgili belgeyi açar. **Evraklar** başlığındaki **Yenile** listeyi tekrar alır. Pencere başlığındaki **Tam ekran** kullanılabilir alanı sağ panele kadar doldurur; panel kapalıysa ekranın tamamına yayılır. Sağdaki Legaluga simgesi açık belgeyi kapatmadan paneli yeniden açar. Evrak ekranında arama üstte tam genişlikte, grup ve tarih kontrolleri ayrı satırlardadır. **Temizle** aramayı kaldırır; listede aramaya uyan evrak ve ek sayısı ayrı ayrı görünür. Seçili evrak vurgulanır; belge başlığı uzun olduğunda satıra yayılır. Dar pencerede liste ile önizleme alt alta yerleşir.

**Evrak** klasöründeki sayı UYAP'ın kuralıyla evrak sayısıdır (evrak = UYAP listesindeki kayıt, ek = evrakın ek listesindeki girdi); ek varsa "· 3 ek" diye ayrıca yazılır. Listede ayrıca gelen evrak, başka evrakın eki olsa da kendi satırında görünür (UYAP gibi); ekin kopyası ana evrakın altında da durur. UYAP listesinin teyidi normal eşleşmede görünmez; eksik veya doğrulanamayan liste uyarısı işlemleri durdurmaz. Ekler ana evrakın klasöründe kalır ve kapalı başlar (kartın yeni evrakının ekleri açık gelir). Ekli ana evrak küçük **▸** işareti taşır. Kapalı ana evrak satırına tıklayınca evrak yanda görüntülenir ve ekleri açılır; açık satıra yeniden tıklayınca yalnız ekleri kapanır, görüntülenen evrak değişmez. **Enter** veya **Boşluk** aynı işlemi yapar; paket modunda Boşluk evrakı işaretler. Arama, ana evrakıyla birlikte eşleşen ekleri açar; aramayı temizleyince önceki açık/kapalı durum geri gelir, aramada eki seçilen ana evrakın ekleri ise açık kalır. **← →** ile kapalı bir eke gelince ana evrakın ekleri açılır. **Son 20 evrak** en yeni 20 evrakı dosya ayrımı olmadan düz listeler; **Tüm evraklar** önce dosya, talimat ve diğer esas gruplarını, sonra evrak türüne göre klasörleri açar. **Liste** düğmesi düz liste görünümüne geçer. Klasörler evrak türüne göre alfabetik sıralanır; **Tarih ↓ / ↑** klasör içindeki ve düz listedeki tarih sırasını değiştirir, ekler ana evrakının altında kalır. Klavyede **↑ ↓** ile gezin, **→ / ←** ile klasörü ya da ana evrakın eklerini açıp kapatın (ekteyken **←** ana evraka döner). Yalnız sağ/sol oklarla ekleri açıp kapatmak evrak istemez. Duruşma paketinde **Listelenenleri seç** kapalı ekleri de kapsar.

UDF ve TIFF önizlemesi belgeyi cihazınızda işler. Kaynak kullanım sınırını aşan evrak önizlenmez; özgün dosya indirme seçeneği korunur. UDF'nin sayfa düzeni resmî editörden farklı olabilir; e-imza doğrulaması yapılmaz. Okunamayan veya desteklenmeyen belgede özgün dosyayı indirip uygun araçla açın. Dosya ekranındaki özet ve önizlemeyi resmî belgeyi kontrol ederek kullanın.

Dar panelde sekme metni ve sayaçlar sıkışmaz. Satıra sığmayan sekmelere yatay kaydırarak ulaşılır; klavye odağı ve seçili sekme korunur.

![Evrak: türlere göre klasörler, adetler ve ana evrakın ekleri — örnek veriler](docs/images/06-evrak-klasorleri.png)

**Safahat** sekmesini açmak yeni sorgu yapmaz. **Safahatı getir / Güncelle** son işlem listesini alır; son başarılı çekimin tarihi görünür. Kayıt bu Chrome profilinde şifreli saklanır. En çok 1.000 dosyanın safahatı, toplam 16 MiB'a kadar saklanır; yer dolunca en eski çekimler silinir. Aynı dosyada başarılı çekimden sonra **60 dakika** beklenir; hata veya iptal önceki kaydı silmez. Dosya listesini güncellemek safahatı otomatik sorgulamaz.

**Dosyada kalan tutar**, mahkeme ve icra dosyalarının **Özet** ekranındaki UYAP Tahsilat/Reddiyat yanıtından alınır. **Tutarları yenile** açık dosyanın bilgisini yeniler. Kalan tutar yalnız **Özet** ekranında gösterilir. Son alınan tutar ve tarih Chrome profilinde şifreli saklanır. En çok 10.000 dosyanın kalan tutarı, toplam 8 MiB'a kadar saklanır; yer dolunca en eski çekimler silinir. Dosya taraması tutarları topluca sorgulamaz. Eklenti bakiye hesaplamaz ve alınamayan tutarı sıfır göstermez; önceki kayıt tarihiyle korunur. Kayıtlar şifreli yedeğe dahildir ve **Tüm verileri sil** ile silinir. Savcılık dosyalarında kalan tutar alanı yoktur.

**Vergi Takibi'ne gönder** düğmesi, Özet'te alınmış tutarları (birim, dosya no, taraf adları ve sıfatları, icra vekâlet ücreti, tahsilat, reddiyat ve kalan tutar) Legaluga Vergi Takibi sayfasına verir: bilgi eklentinin bellekteki oturum deposunda bekler, sayfa onu tek kullanımlık jetonla, 5 dakika içinde ve bir kez alır. Yalnız `https://legaluga.com/*` eklentiye ileti gönderebilir (`externally_connectable`); UYAP'a ek istek, ağ aktarımı ya da yeni izin yoktur. Kimlik numarası, vekil ve teknik kimlik aktarılmaz. **JSON indir** aynı bilgiyi dosya olarak verir.

![Safahat: kaydedilen işlem listesi, alınma tarihi ve yeni sorgu için kalan süre — örnek veriler](docs/images/10-kaydedilen-safahat.png)

## Evrak önizleme ve dışa aktarma

- **Elektronik Yazışma Paketi (EYP).** `.eyp` dosyaları ve UYAP’ın `.zip` adıyla sunduğu tanınan EYP gönderileri cihazda açılır. Üst yazıyı ve ekleri görüntüleyicide seçin. **Aslını indir** paketi, **PDF indir** desteklenen seçili belgeyi kaydeder. Özgün UDF için **UDF olarak indir** seçeneğini kullanın.
- **Markdown.** **Markdown olarak indir**, açık UDF veya uygun, tek sütunlu ve metin katmanlı PDF evrakın `.md` kopyasını cihazda üretir. UDF’nin başlıkları, listeleri ve tabloları aktarılır. Görseller dosyaya gömülmez. Taranmış, çok sütunlu veya tablo yoğun PDF’lerde görüntüleyici dönüşümün neden yapılamadığını gösterir.
- **UYAP ekranından PDF.** UYAP’ın kendi evrak ekranında açık belge UDF ise **PDF Olarak İndir**, cihazda yazı tipleri gömülü bir PDF üretir. Dönüşüm başarısız olursa aynı düğmeye yeniden basarak UYAP’ın PDF’ini indirebilirsiniz. Bu özelliği **Ayarlar → Evrak görüntüleyici** bölümünden kapatabilirsiniz.

## Evraktaki karar atıfları

**1.19.47** sürümünde açtığınız evrakın okunabilir metnindeki karar künyeleri cihazınızda taranır. Önizleme çubuğundaki **Atıflar** düğmesi listeyi açıp kapatır; aynı künye tek satırda, tekrar sayısıyla gösterilir. Yargıtay, Danıştay, Anayasa Mahkemesi ve tanınabilen bölge adliye mahkemesi künyeleri aranır. Bulunan künye, kararın gerçekten var olduğunu veya alıntının doğru olduğunu doğrulamaz; kaynak kararı kontrol edin.

**1.19.49** sürümünde açık Yargıtay, Danıştay veya şehir ve dairesi belirtilen BAM atıfları yalnız esas numarasıyla verilse de listelenir. Karar numarası yazılmamışsa **Karar numarası belirtilmemiş** açıklaması gösterilir ve künye kopyalanabilir; eksik numara veya tarih tamamlanmaz. Karar arama sayfası bu eksik künyeleri henüz kabul etmediği için tam metin bağlantısı gösterilmez; tam künyelerin bağlantıları korunur. Mahkemesiz dosya numaraları ve dilekçenin gönderildiği yere ait başlıklar atıf sayılmaz.

| Evrak biçimi | Atıflar görünümü |
|---|---|
| **UDF** | Görüntüleyicinin okuyabildiği gövde metni listelenir; ekrandaki metinle birebir eşleşen künyelerin altı çizilir. Fareyi çizginin üstüne getirince vurgu görünür; tıklayınca **Tam metni aç**, **Künyeyi kopyala**, **Alıntıyı kopyala** ve **Listede göster** menüsü açılır. Listedeki satıra tıklamak evraktaki ilk işaretli geçişe kaydırır. |
| **HTML** | Güvenli önizlemede künyeler görsel olarak altı çizili gösterilir ve Atıflar listesine eklenir. Belge çerçevesindeki çizgiler tıklanmaz; işlemleri listeden yapın. |
| **TXT / XML** | Okunabilir metinden Atıflar listesi hazırlanır; evrakta alt çizgi veya atfın yerine kaydırma yoktur. |
| **Metin katmanlı PDF** | Sayfa metni paket içindeki yerel PDF işçisiyle okunur ve listelenir. PDF görünümüne alt çizgi eklenmez; satırdan kaynak sayfaya gidilmez. |
| **Taranmış PDF / TIFF / resim** | Metin katmanı bulunmayan PDF, TIFF ve resimlerde **Taranmış belgede atıfı ara** düğmesi cihazda optik karakter tanımayı (OCR) başlatır. Karma PDF’lerde okunabilen metin kullanılır ve metin katmanı bulunmayan sayfaların sayısı gösterilir. |

UDF'de **300 karakteri aşmayan** bir künye seçtiğinizde seçimin yanında **Kararı bul** çıkar; bağlantıyı tıklayınca arama sayfası açılır. Listede **↑ ↓**, **Home / End** ile görünen atıflar arasında gezin, satır odaktayken **Enter** ile tam metin bağlantısını açın, **Boşluk** ile künyeyi seçin. **Tab** satırın düğmelerine geçer. **Esc** önce açık atıf menüsünü, seçim bağlantısını veya atıf panelini kapatır; Atıflar alanında **← →** evrakı değiştirmez.

HTML, TXT ve XML taramasında dosya sınırı **10 MB**, metin sınırı **2 MB**'tır; UDF'de yalnız görüntüleyicinin okuyabildiği bölüm taranır. PDF taramasında dosya sınırı **64 MB**, tarama sınırı ilk **300 sayfa** ve en çok **2 MB metin**'dir. Sınır nedeniyle eksik tarama açıkça belirtilir. Kısmen okunabilen PDF'te metin katmanı bulunmayan sayfalar ile metni okunamayan sayfalar ayrı uyarılır; okunamayan PDF, taranmış belge olarak sunulmaz. Kullanıcı taranmış belgede düğmeye basarsa okuma en çok ilk 12 sayfa ve 2 MB metinle sınırlıdır; bulunan künyeler taranmış metin olarak işaretlenir. Evrak değişince veya ekran kapanınca tarama iptal edilir ve önceki evrakın sonuçları bırakılır. Duruşma paketi veya başka bir belge işlemi PDF okuyucusunu kullanıyorsa **Yeniden dene** gösterilir; diğer işlem bitince düğmeye basın.

**Ayarlar → Evrak görüntüleyici → Evraktaki karar atıflarını işaretle** ile taramayı ve Atıflar arayüzünü kapatabilirsiniz. Seçenek başlangıçta açıktır. UYAP’ın kendi evrak ekranındaki **Atıfları bul**, kapalı tercihi yalnız o açık belge için aşar; kayıtlı ayarı değiştirmez.

**Tam metni aç** ve **Kararı bul**, yalnız siz tıklayınca [Legaluga karar arama sayfasını](https://mcp.legaluga.com/karar-bul) normal bir yeni sekmede açar. Bağlantının `#k=` bölümünde yalnız mahkeme/daire, varsa il, esas veya başvuru numarası, karar numarası, varsa tarih ve künye uyarısı taşınır; seçilen künye önce gelir, listeden en çok 10 künye aktarılır. Belge, belge metni, seçimin ham metni, taraf/dosya bilgisi ve UYAP oturumu aktarılmaz. `#k=` sayfanın istemci kodu tarafından okunabilir; Base64URL kodlaması şifreleme değildir. Atıf paneli açıldığında, listeden en çok 20 tanınmış künye için eklentinin arka planı gerektiğinde `https://legaluga.com/havuz/v1/` adresinden dizin ve veri dosyalarını kendiliğinden indirir. İstenen dosyanın yolu kaynak, daire kodu ve yıl bilgilerini gösterebilir; esas, başvuru ve karar numaraları cihazda eşleştirilir. Belge metni, alıntı, taraf, dosya bilgisi ve UYAP oturumu bu isteğe eklenmez, panel açılmazsa istek yapılmaz. Bunun dışında belge yükleme veya otomatik dış sorgu yapılmaz. **Seçilenleri aç**, işaretlediğiniz künyeleri seçim sırasıyla aynı sayfada tek sekmede açar; karar numarası olmayan künyeler (Anayasa Mahkemesi bireysel başvurusu hariç) seçilemez, en çok 10 künye seçilir ve adres 4096 karakteri aşarsa kaçının aktarılacağı yazılır.

## Borçlu sorguları ve banka cevapları

İcra dosyasında **Borçlu sorguları** sekmesini açın; borçlu listesi bir kez kendiliğinden alınır. Liste alınamazsa **Borçluları getir** ile yeniden deneyin. Gerçek kişiyi adıyla, şirket veya kurumu unvanıyla seçin; ardından **Bankaları sorgula** düğmesine basın.

Önce UYAP'ın sorgu uygunluğu ve ücret bilgisi kontrol edilir. Ücret bildiriliyorsa tutar gösterilir ve ayrıca onayınız istenir. Uygunluk veya ücret yanıtı doğrulanamazsa sorgu başlatılmaz. Ücretli sorgu kendiliğinden tekrarlanmaz. Banka sonuçları en çok 5.000 dosya için saklanır; kayıt yeri dolarsa eski sonuç silinmez, yeni sonucun kaydedilemeyeceği ücretli sorgudan önce söylenir.

Şirket/kurum yanıtı seçili dosya ve borçluyla doğrulanır. Tek bir bilinen bankayla eşleşen unvan kısa adla gösterilir; tanınmayan veya çelişen unvan özgün hâliyle korunur. Kurum yanıtından EFT kodu üretilmez. Eksik ya da çelişen sonuç önceki kaydı değiştirmez; hesap ve IBAN alanları takip kaydına alınmaz.

**Banka cevapları**, dosyadaki cevap sayısını, özgün evrak başlıklarını ve tarihlerini gösterir. Cevap metninden haciz, bakiye veya borçlu eşleşmesi yorumu çıkarılmaz. **Cevabı aç** özgün evrakı ayrı önizleme penceresinde gösterir; kapatınca aynı banka listesinde kalırsınız. Açtığınız cevaplar **Görüntülendi** işareti ve farklı renkle ayırt edilir; açılmamış cevaplarda **-** görünür. Bu işaretler dosya ekranı açıkken korunur, dosya ekranı kapanınca temizlenir. Listeyi yenilemek veya cevabı açmak ücretli banka sorgusu başlatmaz.

![Banka cevapları: özgün başlıklar, tarihler ve görüntülenmiş cevaplar — örnek veriler](docs/images/08-banka-cevaplari.png)

![Banka cevabı: banka sekmesi üzerinde özgün belge önizlemesi — örnek veriler](docs/images/08b-banka-cevabi-onizleme.png)

**Talepleri kontrol et** kayıtlı sorguyu dosyanın ilgili evraklarıyla karşılaştırır. Talep göndermez; talebin gönderildiğini veya tebliğ edildiğini tek başına kanıtlamaz. Cevap bulunmaması da talep gönderilmediği anlamına gelmez.

**Araç, taşınmaz ve icra dosyası sorgusu** aynı sekmede, seçtiğiniz borçlunun araçlarını (EGM), taşınmazlarını (TAKBİS) ve alacaklı olduğu icra dosyalarını sorgular. Sorgu dosyanın ücretsiz sorgu hakkından düşebildiği için her seferinde kalan hak veya ücret gösterilir ve onayınız istenir. Onay başına tek sorgu yapılır. Şirket ve kurum borçlularında icra dosyası sorgusu için il veya dosya yılı seçin. Her sorgunun durumu, iletisi ve sonucu kendi bölümünde görünür; uzun listenin ilk 10 kaydı açık gelir. Son sonuç şifreli saklanır; dosyayı yeniden açtığınızda sorgu yapılmadan, "Son güncelleme" tarihiyle gösterilir. Güncel durum için yeniden sorgulayın. 90 günü geçen sonuç gösterilmez ve silinir. Kayıt yeri dolarsa en eski sonuçlar yalnız, sorgudan önce kaç dosyanınkinin silineceği gösterilip onayınız alınarak silinir. Kayıt dönmemesi malvarlığı bulunmadığını kanıtlamaz. Haciz talebi hazırlanmaz ve gönderilmez.

Eklenti ücretsizdir. UYAP banka, araç, taşınmaz ve icra dosyası sorgularının ücretleri, limitleri ve PTT/UETS hizmetlerinin koşulları ilgili resmî hizmete aittir; eklenti bu koşulları kaldırmaz.

## Tebligat ve UETS

Tebligat listesinde zarflar/tebligatlar seçilir; mazbatalar ayrı seçilecek gönderi olarak listelenmez. Her satırda muhatap, tarih ve evrak numarası, hizmet (**Posta · PTT** ya da **E-tebligat**), UYAP'ın kaydettiği durum (ör. **Tebliğ edildi**) ve sorgu durumu görünür. Tek tebligatı satırdaki **Sorgula** ile, birkaçını seçim kutuları ve **Seçilenleri sorgula** ile sırayla sorgularsınız. Liste birden fazla tür içeriyorsa **Tümü / Posta / E-tebligat** süzgeci çıkar.

Hizmet, UYAP açıklamasındaki tebligat türünden (**Normal Tebligat** posta, **Elektronik Tebligat** e-tebligat) ve zarfın kendisinden belirlenir. E-tebligat zarfı UETS adresini taşır; hizmet adı yazmayan, tek barkodlu posta zarfı PTT posta tebligatı sayılır ve satırda "zarfta hizmet yazmıyor" diye belirtilir. Barkod okunamazsa (taranmış zarf), zarfta birden fazla barkod varsa ya da hizmet çelişkiliyse sorgu kendiliğinden gönderilmez: satırda bulunan barkodlar ve bir barkod kutusu çıkar, **PTT'de sorgula** ya da **E-tebliğ mazbatasında ara** ile siz seçersiniz.

E-tebligatta önce aynı dosyadaki eşleşen e-tebliğ mazbatası aranır. Bulunursa kaynağı ve olay kayıtları gösterilir; bu okuma için UETS'ye ayrıca giriş gerekmez. Mazbata bulunamazsa **UETS sayfasını aç** düğmesi sunulur; kendiliğinden yeni sekme açılmaz.

![Tebligat: seçim kutuları, tümünü seç ve seçili zarfları sorgulama — örnek veriler](docs/images/09-tebligat-listesi.png)

**Sorgula**, seçtiğiniz evrakın içeriğini ve barkodunu da okur; ayrı **İçerikleri oku** adımı gerekmez. Tekil ve eşleşen mazbatada teslim, hesaba konulma, açılma ve okundu sayılma kayıtları belge üzerindeki tarihleriyle gösterilir. Ekran açıkken her mazbata bir kez okunur; aynı dosyadaki öteki e-tebligatlar aynı okumayı kullanır. Farklı belge/gönderilerin kayıtları birleştirilmez; hukuki süre hesabı yapılmaz. Taranmış veya çok barkodlu belgede özgün mazbatayı inceleyin.

![E-tebligat: aynı dosyadaki eşleşen mazbatadan alınan olaylar ve belge kaynağı — örnek veriler](docs/images/09b-uets-olay-kayitlari.png)

Kapalı posta tebligatında önce aynı dosyadaki **PTT Tebligat Sorgulaması** PDF'lerinde tam barkod eşleşmesi aranır. Bulunan raporun hareketleri ve rapor tarihi gösterilir; **PTT sorgu PDF’sini aç** eşleşen özgün PDF'yi açar. Ardından canlı PTT sorgusu yapılır. **Dosyadaki PTT sorgu PDF’si** ile **PTT sitesi** sonuçları ayrı gösterilir; canlı sorgu başarısız olsa da PDF sonucu korunur.

PTT sorgusu sekme açmadan arka planda çalışır; sonuç tebligat sekmesinde gösterilir. **PTT sorgulamasını kontrol et**, barkodu doldurup sorgulamayı başlatan resmî PTT sekmesini açar. Güvenlik doğrulaması kullanıcı işlemi gerektiriyorsa bu sayfada tamamlayın. CAPTCHA ve oturum doğrulaması aşılmaz. PTT hareketleri zarfı ve iade-i taahhüt mazbatasını ayrı işaretlediğinde sonuçta **Zarfın teslimi** ile **Mazbata** ayrı satırlarda gösterilir; mazbata hareketleri tabloda **Mazbata ·** ile başlar. Tebliğ tarihi veya süre hesaplanmaz.

Yalnız seçtiğiniz barkod ilgili resmî hizmete gönderilir. **Durdur** veya dosya ekranını kapatma bekleyen tebligat sorgusunu iptal eder. Barkod, belge metni ve tebligat sonuçları açık ekranın belleğinde tutulur; kalıcı kayda ve hata kaydına eklenmez.

## Toplu indirme ve ilerleme

### Evrakları seçme ve ZIP oluşturma

1. Dosya ekranında **Toplu indir → Hangi evraklar?** bölümünden dosya klasörlerini, evrak türü klasörlerini, tek tek evrakları ve ekleri işaretleyin. **Tümünü seç**, **Seçimi temizle**, **Son 20**, **İnmemişler** ve **Yeni** hazır seçimlerini kullanabilirsiniz. **Ağaçta ara** yalnız görünen satırları süzer ve seçiminizi korur.
2. **Ekleri de indir** açıkken ekler ana evrakın altında görünür ve ayrı ayrı işaretlenebilir. Bu seçenek kapalıyken yalnız ana evraklar indirilir. **Klasör düzeninde indir** seçeneği, evrakları ZIP içinde `Mahkeme ve esas no / Evrak türü` klasörlerine yerleştirir; ekler ana evrakın yanında, onun adıyla başlar. Legaluga Masaüstü eşitlemesi açıkken masaüstünün beklediği ayrıntılı klasör düzeni kullanılır; arşivi Mac’te Legaluga Masaüstü ile açacaksanız önce eşitlemeyi açın. Uzun mahkeme, avukat ve evrak adları, ZIP Windows'ta sorunsuz ayıklanabilsin diye kısaltılır; esas numarası ve tarih korunur.
3. Seçili evrak ve ek sayısını kontrol edin. **ZIP olarak indir** veya **Parçalı indir** düğmesine basın. Başlattığınız indirme bu seçimi kullanır.

**Yalnız yeni gelenleri indirme.** Bir dosyadan toplu indirme yaptıysanız ekran **İnmemişler** seçili açılır ve atlanan evrak sayısını yazar. Hepsini yeniden almak için **Tümünü seç** düğmesine basın. Bir evrak ancak Chrome ZIP’in diske kaydedildiğini bildirince inmiş sayılır. Önizlediğiniz ya da tek başına indirdiğiniz evraklar bu kayda girmez. Uzantı ZIP’i sonradan silip silmediğinizi bilemez. Ayırt edilemeyen evraklar inmemiş sayılır ve yeniden indirilir. Adsız ya da aynı adlı ekler gibi birbirinden ayırt edilemeyen belgeler ancak hepsi aynı ZIP’te inince inmiş sayılır; bir bölümü daha önce indiyse ekran neden yeniden seçildiklerini yazar. **Bu dosyanın indirme kaydını sıfırla** yalnız o dosyanın kaydını siler.

Dosyanın bir bölümünü tek ZIP olarak indirdiğinizde ZIP adına tarih ve saat eklenir. Önceki arşivin üstüne yazılmaz.

![Toplu indir ekranında klasör ağacından evrak ve ek seçimi, örnek veriler](docs/images/07-evrak-turu-secimi.png)

100’den fazla evrak seçildiğinde parçalı indirme otomatik işaretlenir. Daha küçük seçimlerde de bu seçeneği açabilirsiniz. Geriye yalnız önceki indirmede parçalara bölünmüş, birbirinden ayırt edilemeyen belgeler kaldıysa en çok 500 evraka kadar tek ZIP önerilir. Tek ZIP 256 MiB sınırında durursa seçim parçalı indirmeye döner; düğmeye yeniden basınca kalanlar da iner. Toplamı bu sınırı aşan ayırt edilemeyen belgeler tek ZIP’e sığmadığı için her açılışta yeniden seçilir; diskinizde iseler işaretlerini kaldırabilirsiniz. Her parça en çok **100 evrak veya yaklaşık 32 MiB** içerir. Daha büyük bir evrak ayrı parçaya konabilir ve tek evrak için **128 MiB** üst sınır uygulanır. ZIP’e evrakların özgün dosyaları yazılır. Klasör düzeniyle indirdiğiniz parçaları aynı klasöre çıkarabilirsiniz.

**Toplu indir → İndirme temposu** bölümünden **Otomatik** (varsayılan), **Temkinli**, **Hızlı** veya **Özel** seçeneğini kullanabilirsiniz. Otomatik, UYAP’ın yanıt hızına göre bekleme ve molaları uzatır veya kısaltır. Özel tempoda evraklar arasındaki beklemeyi, mola sıklığını ve mola süresini belirleyin. Aynı bölüm 100 evrak için bekleme tahminini gösterir. UYAP güvenlik koruması işlemi durdurursa paneldeki durumu takip edin.

### İlerlemeyi izleme ve indirmeyi sürdürme

Canlı ilerleme çubuğu dosya penceresinin üstünde görünür. Dosya penceresi ve Legaluga paneli kapalıyken çubuk UYAP ekranının sağ altına geçer. Yüzde, alınan evrakı gösterir. Parçalı indirmede diske kaydedilmiş evrak sayısı ayrıca yazılır. Çubuktan mevcut evrakı, etkin süreyi ve varsa kalan mola süresini izleyebilir, **Duraklat** veya **Durdur** düğmesini kullanabilir ve **İndirmeler** ekranına geçebilirsiniz.

![Canlı indirme çubuğunda alınan ve kaydedilen evraklar, süre ve duraklatma düğmesi, örnek veriler](docs/images/04-indirme-ilerlemesi.png)

- **Parçalı indirme.** Sayfa yenilendiğinde geçerli UYAP oturumuyla kayıtlı plana yeniden bağlanılır. Sekme veya tarayıcı kapanırsa diske yazılmış parçalar korunur. **İndirmeler** ekranında iş **Yarım kaldı** olarak görünür. Açık bir UYAP sekmesinden **Kaldığı yerden devam et** düğmesine basın. Dosyanın yeniden açılması gerekirse karttaki **Dosyayı aç** düğmesini kullanın. Bir evrak tekrar tekrar alınamıyorsa sunulan **Bu evrakı atla ve sürdür** seçeneği o evrakın yerine ZIP’e bir not ekler.
- **Tek ZIP.** Dosya penceresini kapattığınızda indirme aynı UYAP sekmesinde sürer ve tamamlandığında ZIP kaydedilir. Sekme kapanır veya sayfa yenilenirse bellekteki evraklar kaybolur. Bu durumda indirmeyi baştan başlatın.
- **İndirme geçmişi.** **İndirmeler** ekranı süren, tamamlanan ve yarım kalan işleri UYAP sekmeleri arasında eşitler. **Son parçayı klasörde göster** ile kaydedilen son ZIP’i bulabilirsiniz. Geçmiş kartındaki **Kaldır** kartı ve varsa planı siler. **İnmemişler** seçiminin kullandığı indirme kaydı ve cihazınıza inmiş ZIP’ler yerinde kalır.
- **Kaydedilemeyen ZIP.** Disk dolu ya da indirme iptal edilmişse neden ekranda yazılır. Aynı sekmede yeniden denediğinizde alınmış evraklar UYAP’tan bir daha istenmez.

**Kaldığı yerden devam et** ilk seçimi ve ZIP düzenini kullanır. Yarım kalan planda evrak seçimini değiştirmek için **Yeni indirme planı** oluşturun. Plan onayınızla silinir, inen evraklar indirme kaydında kalır. Tamamlanan plan yeni indirmeyi engellemez.

### Vatandaş Portalı’ndan indirme

1. [Vatandaş Portalı](https://vatandas.uyap.gov.tr/)’nda oturum açın, dosyada **Dosya Görüntüle**’ye basın ve **Evrak** sekmesini açın.
2. Legaluga simgesine, ardından **ZIP indir** düğmesine basın. **Evrakları indir** paneli açılır.
3. Liste birden çok sayfaysa **Tüm listeyi oku**’ya basın. Evrak türlerini ve ekleri seçip indirmeyi başlatın.

İndirme bitene kadar sekmeyi açık tutun. **Durdur** o ana kadar alınan evraklar için ZIP indirmesini başlatır. **Kalanları indir** yalnız eksikleri ister. ZIP şifresizdir. Kaydedildiğini Chrome’un İndirilenler bölümünden kontrol edin. Sayfayı yenilerseniz simgeye yeniden basın. İndirme geçmişi ve **İnmemişler** seçimi bu portalda bulunmaz.

## Verileriniz ve şifreleme

Dosya indeksi, notlar, tercihler, safahat, banka takip özetleri ve borçlu sorgularının son sonuçları bu Chrome profilinde yerel olarak saklanır. Aynı profilde farklı UYAP hesapları kullanıldığında her hesabın dosya listesi ve notları ayrı tutulur. Oturum ve dosya belgeleri geliştiricinin sunucusuna aktarılmaz. **Tam metni aç / Seçilenleri aç / Kararı bul** bağlantısını tıklarsanız yalnız karar künyesi alanları Legaluga karar arama sayfasına aktarılır; belge yüklenmez. Atıf paneli açıldığında en çok 20 tanınmış karar künyesi için Legaluga künye havuzundan (`legaluga.com/havuz`) dizin ve veri dosyaları kendiliğinden indirilir; eşleştirme cihazda yapılır, belge metni, taraf ve dosya bilgisi gönderilmez. Belge okuma UYAP'a, canlı tebligat sorgusu ilgili resmî hizmete bağlanır.

Yerel kayıtlar **AES-256-GCM** ile şifrelenir. Dışa aktarılamayan anahtar uzantının bu profildeki IndexedDB alanında tutulur. Şifreleme kodunun açık olması kullanıcı anahtarını veya belgelerini kaynak deposuna açmaz; ele geçirilmiş bir tarayıcı profilinden tam koruma garantisi de vermez.

**Şifreli yedekle** için yeni yedekte en az 10 karakterli kullanıcı parolası belirlenir; eski yedekler en az 6 karakterli parolayla açılır. Parola gönderilmez veya saklanmaz. Unutulan parola kurtarılamaz. Notlar ekranında Kaydet ve Vazgeç altında notların internete gönderilmediği, cihazda şifreli saklandığı ve başka cihazda yedek olmadan cihaz kaybında geri getirilemeyeceği açıklanır. Yanlış parola ya da bozuk yedek mevcut kayıtları değiştirmez. CSV dışa aktarımı şifresizdir; dosya bilgisi içeren çıktıları uygun yerde saklayın.

Teknik hata kayıtları cihazda kalır: izin verilen teknik bilgiler yalnız tarayıcı konsoluna yazılır, ağ üzerinden gönderilmez. Kişi/dosya bilgileri, belgeler, ham UYAP yanıtı, çerez ve oturum bilgileri bu kayda girmez. 1.19.84 ve önceki sürümlerin öteki tanı satırlarında hata metni, UYAP'ın hata iletisi ve evrak türü aynı konsolda görünebilir; sonraki sürümlerde bu satırlar da süzülür. Hiçbiri ağ üzerinden gönderilmez. Veri akışı ve silme sınırları [Gizlilik politikası](docs/PRIVACY.md), güvenlik bildirim yolu [SECURITY.md](SECURITY.md) içindedir.

## Açık kaynak kapsamı ve depo yapısı

| Kaynak | Kapsam |
|---|---|
| [src/extension/](src/extension/) | Panel, ilk kurulum, ayarlar, hızlı arama, tebligat ve indirme arayüzleri; şifreleme, kayıt ve genel belge araçları. Paket içindeki göreli dosya düzeni burada korunur. |
| [src/fragments/](src/fragments/) | Karma dosyalardan ayrılmış açık görünüm, yardımcı işlev ve yetki bölümleri. |
| [publication/](publication/) | Motor arayüz sözleşmeleri, parça sırası ve hash bilgileri, açık dosya envanteri. |
| [docs/](docs/) | Kullanım görselleri ve geliştirici rehberi. |
| [demo/](demo/), [tests/](tests/), [scripts/](scripts/) | Sentetik demo, açık kapsam testleri ve doğrulama/bakım araçları. |
| [src/extension/vendor/](src/extension/vendor/), [src/extension/fonts/](src/extension/fonts/), [src/extension/icons/](src/extension/icons/) | Lisansları korunmuş üçüncü taraf bileşenler, fontlar ve eklenti simgeleri. |

UYAP tarama ve belge adaptörleri, banka/tebligat ayrıştırıcıları ve kalıcı indirme motoru özel depodadır. Açık depo **tek başına kurulabilir tam UYAP eklentisi değildir**; [src/extension/manifest.json](src/extension/manifest.json) tam paketin izinlerini incelenebilir tutar, eksik özel motoru sağlamaz.

Tam paket özel depoda sabitlenmiş bir açık arayüz commit'iyle derlenir. Açık ve özel parçalar tanımlanan sırada byte olarak birleştirilir; parça aralarına karakter eklenmez. [publication/contracts.json](publication/contracts.json) dosya/borçlu/belge kapsamı, açık ücret onayı ve kaydedilen parça ilerlemesi gibi bağlantı kurallarını tarif eder. Çalışma anında uzaktan JavaScript indirilmez.

Kaynak deposunu özel tutmak, kullanıcıya dağıtılan Chrome paketindeki JavaScript'i görünmez yapmaz. Daha önce yayımlanmış kopyalar ve forklar da geri alınamaz. Bu yayın modeli açık kaynak arayüzün kapsamını belirler; kullanıcı anahtarlarını kod gizliliğine dayandırmaz.

## Geliştiriciler için demo ve testler

Depoyu bilgisayarınıza alın ve **Node.js 22 veya üzeri** ile kök dizinde çalışın. Bu komutlar için ek bağımlılık kurulması gerekmez:

```sh
npm test
npm run validate
npm run demo
```

`npm test` açık UI, kurulum, indirme paneli ve kripto sınırlarının sentetik testlerini çalıştırır. `npm run validate` açık dosya envanterini, hashleri ve yayın sınırlarını kontrol eder. Tam eklentinin UYAP entegrasyon testleri özel motor deposunda yürütülür. Dosya yolları ve katkı akışı için [Geliştirici rehberi](docs/DEVELOPMENT.md)'ni kullanın.

`npm run demo` sonrası **http://127.0.0.1:4173/demo/** adresini açın; sunucuyu **Ctrl+C** ile kapatın. Demo gerçek indirme panelini sentetik işler üzerinde gösterir. UYAP'a bağlanmaz, belge veya indirme çalıştırmaz, gerçek dosya verisi kullanmaz; tam uygulamanın bütün ekranlarını temsil etmez.

Açık testler `common.js`'i açık parçalardan kurar ([tests/common-taklidi.js](tests/common-taklidi.js)); özel motor işlevlerinin yerine `NOT_AVAILABLE` hatası veren stub'lar girer. Katkı geliştirirken gerçek servis yerine sentetik callback/manager kullanın; görünümü kapatmanın motoru durdurmaması ve diske kaydedilen ilerleme ile geçici parça ilerlemesinin ayrı gösterilmesi gibi sözleşmeleri koruyun.

## Katkı, destek ve lisans

Genel hata ve öneriler için [Issues](https://github.com/hasanimer/legaluga-uyap-ui/issues) açın; sürüm, yeniden üretme adımları ve beklediğiniz davranışı yazın. Güvenlik bildirimlerini [SECURITY.md](SECURITY.md) içindeki özel kanaldan iletin. HAR, giriş bilgisi veya gerçek dava belgesi paylaşmayın; örnekleri sentetik verilerle hazırlayın.

Bu depodaki Hasan İmer Akın'a ait kaynaklar [MIT lisansı](LICENSE) kapsamındadır. [vendor bileşenleri](src/extension/vendor/) ve fontlar kendi lisansları, bildirimleri ve atıflarıyla korunur; proje MIT lisansı onları değiştirmez. Özel motorun lisansı ayrıdır. Önceki açık sürümler, yayımlandıkları lisanslarla kullanılmaya devam eder.

Bu deponun MIT lisanslı kodunu kullandığınız çalışmalarda [Legaluga UYAP Asistanı](https://github.com/hasanimer/legaluga-uyap-ui) bağlantısını paylaşarak atıf yapmanızı rica ederiz.

## Gizli anahtar taraması (gitleaks)

Anahtar, token ya da parola yanlışlıkla commit'lenmesin diye depo [gitleaks](https://github.com/gitleaks/gitleaks) ile taranır. Her PR'ın ve `main` dalına giden her push'un commit'lerini CI denetler. Commit'ten önce kendi bilgisayarınızda da taramak için `pre-commit` kancasını bir kez etkinleştirin:

```bash
pip install pre-commit        # veya: brew install pre-commit
pre-commit install            # kancayı bu depoya kurar
pre-commit run gitleaks --all-files   # (isteğe bağlı) mevcut dosyaları tara
```

Kanca, commit'lenecek değişiklikte gizli değer bulursa commit'i durdurur. Bulduğunuz değeri koda ya da `.env` benzeri izlenen dosyalara yazmayın; gizli değerler ortam değişkeni ya da ilgili platformun secrets yöneticisinde tutulur.
