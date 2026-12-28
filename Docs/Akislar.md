# Kullanım akışları ve kabul senaryoları

[Başlangıç](README.md) · [Karar kaydı](Kararlar.md) · [Tasarım rehberi](Tasarim/README.md)

Kullanıcının adımları ve kabul senaryoları buradadır, kuralların gerekçesi [karar kaydındadır](Kararlar.md). Kodda olup daha yayımlanmamış olanlar [başlangıç sayfasında](README.md#son-durum) yazar.

## Bir iş gününde üç farklı durum

| Durum | Kullanıcı ne yapar? | Asistan neyi korur? |
|---|---|---|
| Sabah rapor, hemen ardından birleştirme, sonra ekip arkadaşıyla inceleme | Raporun son noktasını kaydeder. İş değiştir ile Telemetri’ye, sonra Sensör Kartı’na geçer. | Her işin kendi notu ve alt adımları kalır. Toplantılar sağda görünür. |
| Test bütün günü kaplar | Seçili gün için Günü boşalt’ı kullanır. | Yalnız o günün açık görevlerinden planlanan gün kalkar. Haftalık kapsam, teslimler, yanıt beklenen konular ve toplantılar korunur. |
| Bir test iki üç gün sürer | Batarya görevini açar, Hazırlık ve Yük testi altında ilerler. Ertesi gün kaldığı yerden devam eder. | Odak seçimi gün seçimine bağlı değildir. Odak bırakıldığında iş açık kalabilir. |

## Ekranlar ve eylemler

### Kurulum adımları

İlk açılışta Planım’ın yerinde kurulum durur (K52, A45). Menüdeki öbür ekranlar açıktır. Program kapanırsa kaldığı adımdan sürer, bitince bir daha açılmaz.

| Adım | Ne yapılır? | Atlanırsa |
|---|---|---|
| **GitLab bağlantısı** | İş listesinin adresi ve erişim anahtarı yazılır. Açılan sayfada `api` izni seçili gelir (K74). Bağlanamazsa nedeni yazar, **Yeniden dene** denir. | İş önerisi gelmez, geri kalan her şey çalışır. |
| **Lokal AI bağlantısı** | Model sunucusunun adresi, varsa anahtarı yazılır. | Uyan iş yine okunmuş işlerden bulunur. |
| **Projeler** | S3 etiketleri “etiket → proje adı” diye listelenir. Ad düzeltilir, satır çıkarılır ya da var olan projeye bağlanır, seçilenler tek düğmeyle eklenir. **AI ile doldur** adları toparlar, **Satır ekle** elle yazdırır. | Projeler sonra Ayarlar’dan ya da tek tek eklenir. |

**Bu adımı atla** yalnız o adımı, **Kurulumu geç** hepsini bırakır. **Örnek verilerle gez** buradan da açılır. Ayarlar → GitLab’daki **Etiketlerden proje ekle** aynı listeyi açar. GitLab’a yazılmış sürelerin tamamı ayrıca sorulmadan, bağlanınca [günlüğe gelir](#gitlab-süreleri).

### Planım

![Planım’da solda gecikenler, bugünün ve haftanın işleri, altında proje kartları; sağda ajanda ve Issues](Uygulama/plan.png)

- Haftanın açık görevleri üç gruba ayrılır. En üstte, varsa, tarihi geçen işler **Gecikenler**’de durur ve kaç gün geciktikleri yazar. Altında seçili günün, onun altında haftanın diğer işleri vardır. Bir iş yalnız bir grupta yer alır, son günü bugün olan iş Bugün’dedir. İş gruba son gününe göre girer, sonra elle kurulan sıra korunur (K54).
- Satırda işin adı, altında son günü ve GitLab numarası, sağda projesi yazar. Seçenekler, süre ve odak düğmeleri satırın üzerine gelince ya da klavyeyle seçilince projenin hemen solunda çıkar (A51). Son günün yanındaki simgeler göreve bağlı Chat konuşmasını ve aynı adı taşıyan başka bir GitLab işini açar (A75, A80).
- Aynı proje başlığının görevleri tek blokta, başlığın adı altında durur. Başlık satırı tutulunca hepsi birlikte taşınır. Blokta tek görev varsa başlığın adı görevin altında yazar.
- Seçili günün toplantıları, o gün biten işlerin altında “toplantıya katılım” olarak bekler. Halkaya basınca katılınmış sayılır ve tamamlananlara geçer. **Not al** toplantının notunu açar, saat simgesi süresini günlüğe yazar. Sağdaki akışta, günün en çok iki toplantısı varken **Toplantı ekle** düğmesi durur ve seçili güne ekler. Altında **Haftanın diğer toplantıları** vardır, toplantısı olmayan gün de yazar.
- **Issues**, bağlı projede kullanıcıya atanan ve onu etiketleyen açık işleri tek listede, son güne göre gösterir. **Etiketlenenleri göster** kapatılınca yalnız atananlar kalır. İşe basınca tarayıcı açılır, görev oluşmaz (A50).
- Liste uzayınca kendi içinde kayar, Kaldığın yer kartları ekranda kalır. Kaç işin görüneceği Ayarlar’da değiştirilir.
- Tarih seçimi planı, toplantıları ve sağdaki akışı birlikte değiştirir. Bir günün seçilmesi hiçbir görev kaydını kendiliğinden değiştirmez.
- **Bugüne al** ya da seçili güne taşıma oku, mevcut görevin plan gününü değiştirir. **Günü kaldır** görevi aynı hafta içinde esnek bırakır, planlanan günden sayılan gecikme de kalkar. Son günü o gün olan işte bu düğme yoktur. Son günü ileri alınan iş gecikenlerden çıkar, yeni tarih geçince yeniden gecikir. Gelecek haftaya bırakılmış işin son günü öne alınınca iş de öne gelir: bugün yapılırsa Bugün’de görünür, bitmezse ertesi gün gecikir (K56). İş sürüklenerek de sıralanır, sağdaki bir güne ya da hafta oklarına bırakılır. Klavyede `Alt` ile yukarı ve aşağı ok sıralar. Sağ tık öteki seçenekleri açar.
- **Sol halka** görevin altında süre formunu açar, **saat simgesi** aynı formu görevi bitirmeden açar ([Çalışma Günlüğü](#çalışma-günlüğü)). **İş adı veya hedef simgesi** odağı açar. **Proje adı** proje ayrıntısına gider. Tamamlanan işler ayrı açılır listede tutulur.
- **Bekleyenler** dışarıdan yanıt beklenen konuları gösterir. Bir yanıtı kapatmak ilgili projeyi veya başka bir görevi kapatmaz.
- **Diğer işler** gelecek haftaların, planlanmamış ve bu haftanın son günü olmayan işlerini gösterir (K55). **Bu haftaya al** işi haftanın listesine geçirir.
- **[Hızlı ekle](#hızlı-ekle)** ile görev, toplantı ya da bekleyen oluşturulur. Görev için yalnız **Son gün** sorulur, görev bir proje başlığına ve bir GitLab işine bağlanabilir. Toplantı için gün, başlangıç, süre ve konum girilir. Başlığa “yarın 14:00 Batarya toplantısı 45 dk @Toplantı odası”, “raporu cumaya kadar yaz” ya da “bekle: anten fiyatı” yazmak yeter. Anlaşılan proje, gün, saat, konum ve iş kendi rengiyle işaretlenir, alanlar dolar. Tırnak içindeki başlık olduğu gibi kalır.
- **Öneriler** GitLab’ın ve yapay zekânın önerdiği işlerdir. **Ekle** denince ya da bir güne sürüklenince göreve dönüşür. **Gizle** hepsini kapatır, **Göster** geri getirir. `×` ile geçilenler “geçilen öneriler” altında bekler.
- Arama simgesi veya `Ctrl K` ile proje, iş, adım, toplantı, not, bekleyen ve mesaj bulunur. `Esc` açık paneli kapatır.

### Hızlı ekle

![Görevin adı yazılınca kendiliğinden dolan proje, son gün ve GitLab işi; proje ile işin yanında “otomatik”, son günün yanında “esnek” yazıyor](Uygulama/hizli-ekle.png)

Yeni görevde GitLab bağlıysa form yazdıkça dolar (K50, A39). Programın içinde de başka programdayken açılan küçük pencerede de aynıdır. Kaydedilene kadar görev oluşmaz.

| Eylem | Sonuç |
|---|---|
| Görevin adını yazıp dur | Açıkça uyan tek GitLab işi varsa iş ve projesi seçilir, alanların yanında “otomatik” yazar. Yakın işler varsa altta “2 yakın iş” ve **İncele** durur. Uyan yoksa alanlar boş kalır. |
| `Enter`, `Shift Enter` | Hiçbir yanıt beklenmeden eklenir. `Shift` ile form sonraki iş için açık kalır. |
| Bir alanı elle seç ya da temizle | Kendiliğinden gelen bilgi artık o alana dokunmaz. |
| **Son gün** | Kendiliğinden gelen tarihin yanında “otomatik, esnek” yazar: iş yalnız ona göre sıralanır, geçince gecikmiş sayılmaz (K56). Elle seçilen gün işin son günüdür. **Tarihi kaldır** takvimi açmadan siler, görev son günü olmadan haftanın işlerinde durur. |
| Seçilen işin yanındaki **Kaldır** | İş ve onunla gelen proje kalkar, aynı metinde geri gelmez. |
| **AI ile doldur** | Aynı aramayı istenince yapar. Kayıtlı görevi düzenlerken adı **AI ile bul**’dur. |

Tarih yazılmadıysa günü uygulama koyar (A43). 15 Aralık 2025 Pazartesi günü eklenen görevde:

| GitLab işinin teslimi | Göreve konan gün |
|---|---|
| Bu hafta: 16 ya da 18 Aralık, işin kendisinden ya da milestone’undan (K88) | 15 Aralık, bugün |
| Geçmiş: 12 Aralık | 15 Aralık, bugün |
| Sonraki haftalar: 22 ya da 30 Aralık | 20 Aralık Cumartesi |
| Tarihi yok ya da uyan iş yok | 20 Aralık Cumartesi |

Pazar günü eklenen göreve bugün konur. GitLab’daki tarih değişmez.

Cümledeki gün ve saat, neyi anlattığına göre okunur. 28 Aralık 2026 Pazartesi günü yazılınca:

| Yazılan | Olan |
|---|---|
| `Pazar günü de ölçüm yap` | “Ölçüm yap”, 3 Ocak. Bağlaç ve ek başlıkta kalmaz. |
| `yarın 14.00’teki toplantı` | “Toplantı”, 29 Aralık 14.00 |
| `Toplantı 24/12/26 saat 14:00` | “Toplantı”, 24 Aralık 14.00. “Tarih:” ve “Saat:” diye yazılan davet de böyle okunur. |
| `cuma toplantısı 14:00` | “Cuma toplantısı”, 1 Ocak 14.00. Adın parçası olan gün başlıkta da durur. |
| `cuma raporunu yarın gönder` | “Cuma raporunu gönder”, 29 Aralık |
| `yarın 14:00 değil cuma 10:00 toplantı` | “Toplantı”, 1 Ocak 10.00 |
| `raporu en geç 14:00’te gönder` | Toplantı değil görev, son günü bugün. Başlık bütün kalır. |
| `yarınki toplantının sunumunu hazırla` | Toplantı değil görev, 29 Aralık. Başlık bütün kalır. |
| `14:00 3.8 sürümünü konuş` | “3.8 sürümünü konuş”, 14.00. Sürüm, ölçü ve IP adresi tarih ya da saat sayılmaz. |

“Yarın ya da cuma” gibi hangisi olduğu belli olmayan cümleye dokunulmaz, günü kullanıcı seçer.

### Odak

![Batarya’nın renginde açılan odak, kaydedilen ilerleme ve iş değiştirme](Tasarim/Ekranlar/odak.png)

| Eylem | Sonuç |
|---|---|
| Bir iş seç | Odak alanı projenin renginde açılır. Proje adı ve işin proje başlığı, işin adı, kalınan nokta ve alt adımlar görünür. Güne atanması gerekmez. |
| Alt başlık ekle | Örneğin “Ölçümler” adında bir grup açılır. Yanındaki + ile birden fazla adım eklenebilir. |
| Bir adımı işaretle | Sayaç tamamlanan adım sayısını tüm grupların toplamına göre gösterir. |
| Kaldığın yer → Kaydet | Görev notu saklanır ve proje kartında en yeni iz olarak görünür (A02). |
| İş değiştir | Önceki görevde kaydedilmiş not ve ilerleme korunur. Yeni işin kendi adımları görünür, renk yeni projeninkine döner. |
| Hafta planı | Listeye döner. [Odak kartı](Tasarim/Ekranlar/odak-hafta.png) listenin üstünde durur, tıklayınca işe yeniden girilir. |
| Odağı bırak | Seçim ve odak kartı kalkar. Görev ve kaydedilen adımlar kalır. |
| İşi bitir | Süre formu açılır. **Bitir ve kaydet** ya da **Sadece bitir** görevi yerelde tamamlar ve odak kalkar. GitLab’a işlem gönderilmez, süre günlükte tiklenince görevin ya da başlığının işine gider (K89). |
| Süre yaz | Süre günlüğe yazılır. Görev açık, odak yerinde kalır. |

### Projeler ve takvim

[Projeler](Tasarim/Ekranlar/projeler.png) · [Motor ECU](Tasarim/Ekranlar/motor-ecu.png)

Proje kartı son durumu ve sıradaki işi gösterir. Ayrıntı projenin renginde açılır. Son durum düzenlenebilir, iş başlıkları açılabilir ve henüz planlanmamış bir görev bu haftaya alınabilir. Görevler ve GitLab önerileri başlıkların arasında sürüklenir. Yaklaşan toplantı, notlar, ekibin wiki’si, GitLab ve Rocket.Chat bilgileri aynı projeye bağlanır.

**Notlar** toplantıda konuşulanları ve projeye yazılan notları tutar, yazdıkça kaydedilir. **Satırlardan görev seç** notun satırlarını, **AI ile görev çıkar** modelin bulduğu işleri listeler. Notta “raporu göndermeyin” yazıyorsa “Raporu gönder” önerilmez. Seçilenler tek adımda göreve dönüşür.

Rocket.Chat mesajının bağlantısı proje sayfasında `Ctrl V` ile yapıştırılınca mesaj saklanır, metni kendiliğinden gelir ([nasıl bağlanır](Veri-ve-entegrasyonlar.md#rocketchat)).

![Aralık ayının hücrelerinde toplantılar ve teslimler, altında seçili gün, bu ayın ve gelecek ayın teslimleri](Uygulama/takvim.png)

Takvim **Ay** görünümünde açılır. Hücrelerde toplantılar ve teslimler durur: görevlerin son günleri ile kullanıcıya atanan ya da onu etiketleyen GitLab işlerinin son tarihleri. Güne basınca ay yerinde kalır, gün altta açılır. Bugünün altında son günü geçmiş görevler de günleriyle durur. Yanındaki **Bu ayın teslimleri** ve **Gelecek ayın teslimleri** yalnız GitLab işlerini, son günlerine göre gösterir (K59, A52, A53).

**Hafta** 08:00–21:00 arasını iki saatlik çizgilerle, gerçek saat ölçeğinde gösterir, teslimler saatlerin üstünde durur. Kısa toplantı boş yere doğru büyür, gerçek süresi solundaki çizgidedir. Toplantı sürüklenince günü ve saati, alt kenarından çekilince süresi değişir.

Boş bir zaman hücresinden, aydaki günün artısından veya **Toplantı ekle** düğmesinden giriş yapılır. Takvime bakmak görev, öneri ve süre kaydı oluşturmaz.

### Çalışma Günlüğü

![Çalışma Günlüğü’nde tek satırlık gün başlıkları, girilen işlerin yeşil kutuları ve çizili adları, sağda GitLab ilerlemesi, dönemin özeti ve kayıt farkları](Uygulama/gunluk.png)

**Planım’dan.** Görevin [halkasına](Uygulama/planim-sure.png) basınca çalışma tarihi ve süre sorulur, kaydedince iş o günün altında görünür. Süre GitLab’daki gibi tek kutuya yazılır: `2`, `2h15`, `2h15m` ya da `2sa15dk`. Kutudan çıkınca `2h`, `2h 15m` olur. O gün için kayıt varsa süresi hazır gelir ve kaydedince yenisi geçerli olur. Formda günün şimdiki ve kaydedince olacak toplamı yazar. Tarih listesinde pazarlar soluk durur ama seçilir. Çalışma tarihi görevin planını, son gününü ve odağı değiştirmez. Bildirimdeki **Günlükte gör** satırı gösterir. Aynı form odakta ve proje sayfasında da vardır. Görevin ve başlığının GitLab işi yoksa uyan iş formda önerilir. **Bağla** denirse yalnız günlük satırına yazılır (A44).

**Günlükte.** En yeni gün üsttedir. **Bugün** son 10 günü, **Hafta** ve **Ay** o dönemi gösterir, **Önceki günleri göster** aşağıya devam eder. Oklar ve klavyede `←` `→` dönemi kaydırır, tarihe basınca istenen güne gidilir. Sağda GitLab’a girilen çalışmalar, dönemin net mesaisi ile kayıtlı süresi ve **Kayıt farkları** durur. Oradaki güne basınca o güne gidilir (A60).

| Eylem | Sonuç |
|---|---|
| Günün başlığındaki **+** (**Çalışma ekle**), süreyi yaz, `Tab`, adı yaz, `Enter` | Satır eklenir, sıradaki iş için form açık kalır. Yalnız ad zorunludur, süreyi hatırlamıyorsan doğrudan adı yaz. Proje, görev, GitLab işi ve not da eklenebilir. Görev ya da GitLab işi oluşmaz. |
| Süreye bas, klavyede seçiliyken rakam yaz | Yerinde değişir. `Enter` kaydeder, `Esc` vazgeçer. Okunamayan süre kaydedilmez, nedeni yazar. |
| İşin adına bas | Ad, süre, gün, proje, görev, GitLab işi ve not düzeltilir. Görevin kendi adı değişmez. Görevin o gün başka kaydı varsa süreler toplanır ya da yenisi yazılır, iki not da kalır. Birlikte sığmayan notlar **Notları birlikte düzenle** ile kısaltılır. |
| Günün adına bas | Satırları kapanır ya da açılır. Toplamlar değişmez, yarım kalan form durur (A58). |
| Başlıktaki **Mola**’ya bas | 0 dk, 30 dk, 1 sa, 1 sa 30 dk ya da 2 sa seçilir ve hemen kaydedilir. Başka bir süre saatlere basınca yazılır (A59). |
| Saatlere bas | Giriş, çıkış ve mola yazılır, gün izinli ya da tatil yapılır. Mola yeni mesaide `1h` yazılı gelir, süre gibi değiştirilir: `45m`, `1h15` ya da `0`. Pazar, bir şey yazılmadıkça tatil görünür. Net mesai ile yazılan işlerin farkı “3 sa eksik” gibi görünür. |
| Satırın başındaki kutuyu işaretle | Satır bağlı projenin bir işine bağlıysa süresi GitLab’a yazılır, sonra kutu yeşile döner ve işin adı çizilir ([GitLab süreleri](#gitlab-süreleri)). Bağlı olmayan satırda istek gitmez, kesik çizgili kutu gri tik alır (K76). GitLab bağlı değilken tik “GitLab’a girdim” demektir ve gridir. Süre sonradan değişirse tik ve çizgi kalkar, fark satırda yazar. |
| **GitLab’a girilecekler** | Yalnız GitLab’a yazılmamış satırlar kalır. Kontrol bekleyenler üçgendedir. Günlerin toplamı değişmez. |
| **Dışa aktar** | Hafta, ay, seçilen aralık ya da bütün kayıtlar düz Markdown olur ([örnek](../app/test/core/calisma-ornek.md)). Günün saatleri, net süresi ve molası tarihiyle aynı satırdadır. GitLab’da doğrulanmamış tikin yanında “elle işaretlendi”, farkı olan satırda farkı yazar. Pano ve dosya, önizleme kısaltılmış olsa da dönemin tamamını alır. Obsidian’daki nota kendiliğinden dokunulmaz. |
| **İstatistikler** | Kayıtlı süre ile net mesai, projeler, en çok zaman alan işler, GitLab’da doğrulanan, elle işaretlenen ve girilecek süreler, yılın yoğunluğu. Kayıtlara dönünce aynı gün ve kaydırma yeri gelir. |

### GitLab süreleri

![Uyarı üçgeninin altında açılan panelde GitLab’da eksik kalan bir süre, işareti kaldırılmış bir kayıt ve GitLab’dan eklenen iki çalışma](Uygulama/gunluk-sureler.png)

GitLab bağlıysa kullanıcının orada yazdığı süreler günlükle kendiliğinden karşılaştırılır (K67, A61). Günlükte olmayan, işaretli ve “GitLab’dan” yazılı bir satır olarak gelir. Eklenen satır hep GitLab’daki gündedir, başka günün satırıyla eşleştirilmez (K77). Eşitleme bir şeyi değiştirdiyse zile tek bildirim düşer.

Sağdaki **GitLab** kartında **Son gelenler** durur: gelen, süresi değişen ve GitLab’da silinen çalışmalar (K78, A68). Ada basınca günlükteki yeri gösterilir, `×` satırı günlükten kaldırır, **Temizle** yalnız listeyi boşaltır. Altında son kontrolün saati ve **Yenile** vardır (A69).

**İlk seferde** bütün geçmiş bir kez alınır, kartta kaçının okunduğu yazar. Bitene kadar günlük değişmez, eşitleme ve gönderme bekler (K75, A65).

| Satırda | Anlamı | Kutuya basınca |
|---|---|---|
| Boş kutu, **GitLab’a gönder** | Süre henüz GitLab’da değil. | Çalışılan güne, günlükteki adıyla yazılır. Zaten oradaysa yalnız işaretlenir. |
| Yeşil tik, çizili ad | İş, gün ve süre GitLab’da doğrulandı. | “GitLab’dan da silinsin mi?” sorulur (K70). |
| Bekleme simgesi | Yazıldı ya da silindi, sonucu daha okunmadı. | Bir şey olmaz, aynı süre ikinci kez gitmez. |
| Kehribar kutu, “GitLab’da 30 dk eksik” | Süreler, günler ya da işler farklı. | Uyarı panelinde o fark açılır. |
| Boş kutu, “GitLab’da kayıt var” | İşareti kaldırıldı, kaydı GitLab’da duruyor. | Yeniden işaretlenir, süre ikinci kez yazılmaz. |
| Boş kutu, “Eşleşmeyi seç” | GitLab’daki bir kayıt o gün birden çok satıra uyuyor. | Panelde o kayıt açılır. |
| Boş kutu, “21 Ara gününde de var” | Aynı ad ve süreyle başka bir güne GitLab’dan kayıt geldi. Hata olmayabilir: yanındaki **Sorun yok, kalsın** ikisini de bırakır (A67). | Bağlı satırda önce panelde sorulur, süre gitmez. Bağlı olmayan satır hemen tiklenir. |
| Kesik çizgili kutu | Satır bir GitLab işine ya da bağlı projeye bağlı değil. | Gri tik alır. Ekranın altında süresinin gönderilmediği yazar (K76, A66). |

**Uyarı üçgeni** günlüğün araçlarının en solundadır, sayısı kontrol bekleyen farklardır. Bekleyen yoksa soluk durur, yeni eklenen varsa nokta görünür. Bekleyen yalnız aynısı başka günde yazan çalışmalarsa turuncuya dönmez.

| Panelde | Sonuç |
|---|---|
| **30 dk ekle** ya da **GitLab’ı 1 sa yap** | GitLab’daki süre günlüğe uyar. Bir kayıt silinecekse önce hangisi olduğu yazar ve onay istenir (A63). |
| **Günlüğü 1 sa yap** | Günlükteki süre GitLab’dakine uyar, sunucuya istek gitmez. |
| **GitLab’daki günlerine ayır** | Birkaç günün kaydını taşıyan satır o günlere bölünür, adı ve notu kalır (A82). |
| **Seçilene yaz** | Birkaç satırın ortak süresi değiştiyse kalan süre seçilen satıra yazılır, öbürleri yeniden gönderilebilir (A81). |
| **Eşleştir** ya da **Ayrı çalışma** | Kayıt seçilen satıra bağlanır ya da kendi satırıyla günlüğe eklenir. |
| **Sorun yok, kalsın** | Aynı ad ve süreyle iki güne yazılmış çalışmaların ikisi de kalır, yeniden sorulmaz. Satırda ve sağ tıkta da vardır. |
| **25 Ara satırını sil** | Aynısı başka günde de yazılmışsa fazla olan günlükten silinir, GitLab’a dokunulmaz. |
| **Böyle kalsın** | Fark sayıdan düşer, satırdaki yazı kalır. Altta **Böyle bırakılanlar** içinde durur, süre değişince yeniden sorulur. |

**Silmek.** Süresi GitLab’da duran satırda **Sil…** denince önce **Gizle** önerilir (K72). **GitLab’dan da sil** iki taraftan da siler, GitLab’daki geri alınamaz. Gizlenenler **Ayarlar → GitLab → Gizlenen çalışmalar**’dan geri konur.

**Yanıt gelmezse.** Satırda sonucun bilinmediği yazar. İstek kendiliğinden tekrarlanmaz, sonraki okuma sürenin yazılıp yazılmadığını gösterir (A62).

**İzin yetmiyorsa.** Panelde, Ayarlar’da ve kutuya basınca **Anahtarı güncelle** çıkar. Eşitleme eski anahtarla da sürer. **Ayarlar → GitLab → Tikle süre gönder** kapatılırsa kutu yalnız işaret olur.

### Günlükte yapay zekâ

![Çalışma ekle satırının altında okunan süre, yanında uyan GitLab işi ve Bağla düğmesi](Uygulama/gunluk-oneri.png)

Uyan GitLab işi, GitLab bağlıysa yapay zekâ olmadan da önerilir (K48). Yapay zekâ bağlıysa model yakın işleri anlamına göre değerlendirir; yeni iş taslağı, yazım düzeltmesi ve inceleme de gelir ([K40–K45, K63–K66](Kararlar.md)). İkisi de bağlı değilse önerinin yeri görünmez, günlüğün geri kalanı çalışır.

**Yazarken.** **Çalışma ekle**’de yazmaya kısa bir ara verince satırın altında en çok bir öneri çıkar (A42). Yanıt beklenirken hiçbir şey görünmez. Satır kaymaz, imleç yerinde kalır, `Enter` öneriyi kabul etmeden kaydeder.

| Satırın altında | Ne zaman? | Basınca |
|---|---|---|
| İşin numarası, adı ve kimin olduğu, **Bağla** | Yazılana açıkça tek bir iş uyuyor. Açık değilse durumu yazar. | İş satıra seçilir, **Ekle** ile kaydedilir. |
| “2 yakın iş”, **İncele** | Birden çok iş yakın. | En çok üç iş listelenir, hangisi olduğunu kullanıcı seçer. |
| “Yeni issue önerisi”, **İncele** | Değerlendirme bitti, güçlü bir iş çıkmadı. | Başlığı, etiketleri ve şablonu olan [taslak](Uygulama/gunluk-taslak.png) açılır. |
| Düzeltilmiş metin, **Uygula** | Daha öncelikli bir öneri yok ve düzeltme yalnız yazımı değiştiriyor (A36). | Yazılan metin düzelir. |

| Eylem | Sonuç |
|---|---|
| `×` | Öneri kapanır, aynı metinde yeniden gelmez. |
| **GitLab işi** | İş; numarası, adresi ya da adından bir parçayla elle bulunur. Yapay zekâ kapalıyken de çalışır. Az önce açılan iş de adıyla çıkar: elde yoksa GitLab’da kendiliğinden bir kez aranır (A41). **GitLab’da ara** bilinen işlerin dışındaki eski ve kapalı işlere de bakar. Elle seçilen işi öneri değiştirmez. |
| Taslakta başlığı düzelt | Başlığın tamamı görünür, uzunsa alt satıra geçer. Panelde “Başlık önerilemedi” yazıyorsa alanda en çok ürünün adı durur, yapılan işi kullanıcı yazar. |
| Taslakta **Yeniden öner** | Başka bir başlık gelir. Başlık elle yazıldıysa yerinde kalır, yeni öneri altında **Bunu kullan** ile bekler. |
| Taslakta **S3 Ürün**, **S2 Platform**, **S1 İşin türü** | Üçü ve takım etiketi değiştirilebilir. Platform kesin değilse “Hangisi?” diye en çok üç seçenek çıkar, **Diğer** hepsini listeler. |
| Taslakta **Şablon** | Etiketlere göre seçili gelir, değiştirilebilir. İçi doldurulmaz. Altında, açıklamanın sonuna eklenecek etiketler yazar. |
| Taslakta **GitLab’da aç** | Projenin yeni iş formu tarayıcıda; başlığı, şablonu ve etiket satırıyla açılır. Formu kullanıcı gönderir, hiçbir kayıt kendiliğinden değişmez. |
| Panelden açılan formu gönderip dön | Açılan issue “Yeni açıldı” diye gelir, **2 kaydı bağla** gibi bir düğme seçili kayıtların hepsini bağlar. Tek seferde geri alınır. |
| **Yeni issue aç** | Yazılan iş için taslak hazırlar, uyan iş bulunsa da istenebilir. Yapay zekâ kapalıyken projenin boş formunu açar. |
| **AI ile incele** | [İnceleme paneli](Uygulama/gunluk-inceleme.png) özetin yerinde açılır ve seçili kayda bakar. Aynı işe benzeyen, GitLab’a girilmemiş öbür kayıtları da işaretli listeler. **Sonraki** öbür kayda geçer. Listede bir satıra basınca o kayıt seçilir, seçili satıra basınca düzenleme açılır. |
| Panelde **Bağla** | Kayıt işe bağlanır. **Aynı işe benzeyenler**’den yalnız işaretli olanlar da bağlanır. Süreler, tarihler ve GitLab kutuları değişmez. |
| Panelde **Eski işlerde de ara** | Kaydın adı GitLab’da bir kez aranır, kapalı işler durumlarıyla gelir. |
| Panelde **Değiştir** ve **Bağı kaldır** | Kayıtlı bağ yalnız böyle değişir. |
| **Metin** sekmesinde **Uygula** | Önceki ve önerilen metin alt alta görünür. Yalnız günlükteki metin düzelir, görevin adı kalır. |
| **Ayarlar → Yapay zekâ → Ayarları aç** | **Yazarken öner**, **Hızlı eklerken otomatik doldur**, **Yeni issue önerisi** ve **Yazım düzeltmesi** ayrı ayrı kapatılır. Yapay zekâ bağlı değilken ilk ikisi Ayarlar → GitLab’dadır. **Gelişmiş ayarlar**’da promptlar, hatırlanan tercihler, bağlam ve işlem geçmişi durur. |
| **Ayarlar → GitLab → Etiket düzeni** | Takım etiketi, her ürünün platformları, iş türlerinin açıklamaları, ürün ve platformların öbür adları, hatırlanan şablonlar (K64, A55, A56). Hemen kaydolur, GitLab’da bir şey değişmez. **Sıfırla** eski issue’lardan çıkana döner. |

### Promptlar

Modele verilen on üç yönerge **Gelişmiş ayarlar → Promptlar**’dadır (K49, A49). Bağlantı denemesi dışında her birinin üç bölümü vardır: **Başlangıç**, **Benim talimatlarım**, **Yanıt biçimi ve bitiş**.

| Eylem | Sonuç |
|---|---|
| **Benim talimatlarım**’ı düzenle, **Kaydet** | Sonraki istek yeni metinle gider, eski öneriler kullanılmaz. |
| Başlangıcı ya da bitişi aç | İkisi de düzenlenir. Değişirse neyin bozulabileceği yazar, yanıtta beklenen bir alan silinirse uyarır. |
| **Varsayılana dön** | Yalnız o bölüm ilk hâline döner. |
| **Dene** | Örnek metinle tek istek gider. Kayıt, tercih ve öneri oluşmaz. |
| **Modele gidecek metin** | Sistem ve kullanıcı metni, dolan yerler, yanıt şeması ve tahmini token görünür. İstek gitmez. Sığmıyorsa ne olacağı yazar. |

### GitLab sekmesi

![Ekip planında kişilerin altında işlerin son gününe uzanan çubukları, kırmızı gecikenler ve sarı bugün çizgisi](Uygulama/ekip-plani.png)

Bağlı projenin açık ve tamamlanmamış işlerini gösterir, yalnız okur. Klavyede `5` ile açılır. İlk girişte **Ekip planı** ve **Bana özel** seçilidir. Buradaki hiçbir eylem Planım’ı, önerileri ve görevleri değiştirmez (K31).

**Ekip planı** açık işi olan kişileri alt alta dizer, en çok işi olan önce gelir. Çubuk, işin açıldığı günden son gününe uzanır; yanında son tarih ve kalan gün yazar. Adı çubuğa sığmayan işin yanında S3 etiketi de görünür. Geciken iş kırmızıdır, son gününden bugüne kadarki kısmı taralıdır. Adın yanındaki `@`, kişinin atanmadığını, yalnız etiketlendiğini söyler. **Tüm işler** her işi tek satırda, ilgili herkesle birlikte listeler.

| Eylem | Sonuç |
|---|---|
| **Bana özel** | Yalnız kullanıcıya atanan ve onu etiketleyen işler kalır. Yeniden basınca önceki kişiler geri gelir. |
| **Kişiler** | Açık bir işe atanan ya da onda etiketlenen kişiler listelenir. Birden çok kişi seçilir, menü açık kalır. Seçilenlerden en az biriyle ilgili işler iki görünümde de kalır. |
| **Tarihsizleri göster** | Son tarihi olmayan işler kişinin altında “Son tarih yok” diye, listede en sonda görünür. Çubukları olmaz. Sayıları düğmede yazar. |
| **Filtreler** | Başlıkta ya da `#47` gibi numarada arama, GitLab etiketi ve yalnız gecikenler. Altında hatırlanan iki seçim vardır: **Kişi sırası** ve **@etiketlenenleri dahil et** (A40). |
| Fare tekerleği, **−** ve **+** | Günlerin üstünde çizelge bir haftadan yarım yıla kadar yakınlaşır ve uzaklaşır, imlecin altındaki gün yerinde kalır. Kişilerin üstünde tekerlek sayfayı kaydırır. |
| Oklar, `←` `→`, **Bugün** ya da `B` | Çizelge bir hafta kayar, bugünün çevresine döner. `Shift` ile fare tekerleği, tutup yana çekmek ve alttaki çubuk da kaydırır. |
| Bir işin üzerine gel | Tam adı, tarihleri, kalan süresi, atananlar, etiketlenenler ve GitLab etiketleri küçük bir kutuda görünür. |
| Bir işe bas | Aynı bilgi açık kalan bir kutuya geçer. **GitLab’da aç** tarayıcıya gider, `Esc` kapatır. |
| Kişinin yanındaki ok | Kişinin işleri daralır, sayıları görünür kalır. |
| **Yenile** | GitLab’dan hemen okur. Son okumanın saati yanında yazar. |

![Üzerine gelinen işin tam adı, tarihleri, kişileri ve etiketleri; adı sığmayan işlerin yanında S3 etiketi](Uygulama/ekip-kutu.png)

Üstteki toplam her işi bir kez sayar. İki kişinin ortak işi ikisinin de satırında görünür, toplamda tek iştir. Kişinin yanındaki sayı kendi işleridir.

### Chat sekmesi

![Chat’te günün özeti: üstte iki öncelikli konu, altında fotoğrafı ve yorumlarıyla açılmış konuşma](Uygulama/chat.png)

Rocket.Chat’te üye olunan kanalların, grupların ve özel mesajların konularını tek yerde toplar, Rocket.Chat’e hiçbir şey yazmaz. Klavyede `6` ile açılır. Rocket.Chat Ayarlar’dan bağlanır, okuma ancak **Chat takibini başlat** denince başlar (A71). İlk seferde son 14 gün alınır, sonrası birikir.

| Eylem | Sonuç |
|---|---|
| Üstteki kart | En çok iki öncelikli konu: kesinleşen ya da değişen toplantı ve yanıt bekleyen iş. |
| **Dikkat isteyen 14 konu daha** | Kartlara sığmayan değişiklikler, bugünün toplantıları, günü geçenler ve önceki günlerden açık kalanlar. Altısı görünür, kalanı düğmeyle açılır. Satırın üzerine gelince **Çözüldü** ve **Geç** çıkar (A79). Bugün gelen istekler **Diğer bekleyenler**’dedir. |
| Karta, teslime ya da tablodaki bir işe bas | Konuşmanın ana mesajı, yanıtları ve ekleri açılır. **Büyüt** fotoğrafı Asistan içinde gösterir. **Rocket.Chat’te aç** tarayıcıya gider, orada mesaj okundu sayılabilir. |
| **Takvime ekle**, **Planım’a al**, **Notlara al** | Düzeltilebilir bir form açılır, kaydedilene kadar kayıt oluşmaz (A75). |
| **Planım’a al**’da **Yeni görev** | Görev ve konuşmanın bağı birlikte oluşur. Benzer bir görev varsa adı yazar, basınca ona bağlamaya geçilir. |
| **Planım’a al**’da **Var olan göreve bağla** | Konuşma seçilen görevin kaynağı olur, görevin kendisi değişmez (K91). Planım’daki satırından konuşmaya dönülür. |
| **Planım’a al**’da **İş açmadan sakla** | Hiçbir kayıt oluşmaz. Konu özetten çekilir, **Filtreler → Yalnız sakladıklarım** ile bulunur. |
| **Geç**, **Çözüldü**, **Takip et** | İlk ikisi konuyu özetten kaldırır, aramada bırakır (A74). Takip edilen konu özette durur, toplantısı bitince üst karttan iner. |
| **Güncelle** ya da **Mevcut saati koru** | Eklenmiş toplantının saati Rocket.Chat’te değişince çıkar. İptalde yerinde **Takvimden kaldır** ve **Kaydım kalsın** vardır. Toplantı takvimde tekrarlanıyorsa yalnız o gün ya da bütün seri seçilir. |
| **İzin ver** ya da **Kurallarla devam et** | Yapay zekâ takipten sonra bağlandıysa ya da sunucusu değiştiyse üstte sorulur. Yanıtlanana kadar konuşma metni modele gitmez (K92). |
| **@ben**, **@all**, **Özel** | Özeti ve aramayı tek dokunuşla daraltır. |
| **Yenile** | Hemen bakar. Son bir dakikada bakıldıysa ya da Rocket.Chat’in istek sınırı dolduysa nedenini yazar (A78). |
| **Son kontrol 12:00** | Kaç konuşmanın güncel olduğunu ve erişilemeyenleri gösterir. Bakılamıyorsa yerinde nedeni ile sonraki denemenin saati yazar: “Rocket.Chat’e ulaşılamadı · sonraki deneme 12:05”. |

#### Chat’te aramak

![Yapay zekâya sorulan sorunun görünür filtrelere dönüşü ve bulunan son sürüm](Uygulama/chat-ara.png)

**Mesajlarda ara** arşivin tamamına bakar, bir harf yazmak yeter ve çevrimdışıyken de çalışır. `v3.8`, `#428`, `.blf` ve tırnak içindeki ifade olduğu gibi aranır. **Filtreler** gönderen, konuşulan kişi, etiketlenen, kanal, proje, tarih ve dosya türüdür, hepsi birlikte geçerlidir. Sonuç çıkmazsa hangi koşul kaldırılınca çıkacağı yazar.

**AI ile bul** “Ece’nin gönderdiği son filo raporu hangisi?” gibi bir soruyu görünür filtrelere çevirir ve son sürümü nedeniyle gösterir. Bağlaçlar anlamına göre okunur (A85):

| Sorulan | Aranan |
|---|---|
| “fren ve batarya”, “hem fren hem de batarya” | İkisi de geçen mesaj |
| “fren veya batarya”, “fren ya da batarya” | En az biri geçen mesaj |
| “fren ama batarya değil”, “batarya hariç fren raporları” | Batarya geçmeyen mesaj. Sonuçların üstünde **Hariç: “batarya”** yazar, basınca kalkar. |

“Eski mesajları da tara” denince Rocket.Chat’te geçmiş aranır. “Üç ay önceki raporu bul” denince yalnız eksik dönemler taranır. “Geçmişi tarama, üç ay önceki raporu bul” denince tarih filtresi korunur ve yalnız bu bilgisayarda aranır. “Eskiye bakma”, “sunucuya gitmeden” ve “yalnız bu bilgisayarda ara” da aynı anlama gelir. “Sunucuya bağlanma hatasını bul” ise bir yasak değildir, sözcükler aranır. Tırnak içindeki “eski mesajları da tara” ifadesi, “eski motorun bakım raporu”, “3.8 sürümü” ve “ölçüm raporu” geçmiş taraması başlatmaz. Tarama sırasında ilerleme ve **Durdur** görünür. Bulunanlar arşive eklenir. Aynı soru ikinci kez istek göndermez.

#### Chat’i özelleştirmek

![Özelleştir’de kanalların başlıkları ve araç testleri kanalının Test Standı’na taşınması](Uygulama/chat-ozellestir.png)

Kanalın Chat’te hangi başlıkta duracağı ve Asistan’a aktarırken hangi projenin önerileceği ayrı seçilir. Kaydetmeden önce kaç konunun taşınacağı yazar. Tek bir konu kendi menüsünden taşınır, **Otomatiğe dön** geri alır. Öncelikli kart sayısı, önemli kişiler ve sözcükler, sessiz gruplar, sessiz saatler, kayıtlı aramalar, okuma sıklığı, özel mesajlar, yapay zekâ izinleri ve [arşivi temizlemek](Veri-ve-entegrasyonlar.md#chat-arşivi) de buradadır. **Vazgeç** hiçbirini kaydetmez.

### Hatırlatma, Geçmiş ve Ayarlar

![Toplantıdan 10 dakika önce çıkan hatırlatma kartı](Uygulama/hatirlatma.png)

- **Hatırlatma.** Toplantıya 10 dakika kala ekranın sağ altında bir kart çıkar. **Tamam** kapatır, **5 dk sonra** erteler, başlığa tıklamak takvimi açar. Pencere kapalıyken uygulama saatin yanında bekler ve hatırlatmayı sürdürür. Süre, ses ve Windows bildirimi seçeneği Ayarlar’dadır. Windows bildirimi gösteremezse yine bu kart çıkar.
- **Bildirimler.** Üst çubuktaki zil yeni bildirimleri gösterir, yeniden basınca kapanır. Eşitlenen süreler, Chat’teki yenilikler, bağlı bir görevle eşleşen başka iş (A80) ve tarihsiz bir işe gelen ilk son gün (K94) oraya düşer. **Geçmiş bildirimler** son 30 günü günlere göre listeler (A70).
- **Geçmiş.** Her işlem saatiyle listelenir. **Buraya dön** kayıtları o ana götürür, **Bir hafta önceye dön** aynı işi tek adımda yapar. İkisi de geri alınabilir. **Geri al**’ın üzerine gelince ne olacağı yazar (A83).
- **Ayarlar.** En üstte tema (Açık ya da Koyu), yazı tipi ve yazı boyutu durur, seçince hemen değişir. Görev listesinin boyu da seçilir. Bekleyenler, görev listesindeki toplantılar, öneriler, Rocket.Chat, işlemci çizimi ve Kaldığın yer kartları kapatılabilir. Yedek, örnek veriler, GitLab, Rocket.Chat ve yapay zekâ bağlantıları da buradadır. Örnek verilerle gezerken yedek satırları görünmez (K93). GitLab ve Rocket.Chat’in nasıl bağlanacağı orada adım adım yazar. Etiket düzeni, etiketlerden proje ekleme, tikle süre gönderme ve gizlenen çalışmalar da GitLab’ın altındadır.

## Örnek verilerle kabul kontrolü

Uygulamada **Örnek verilerle gez** dört projeli bir haftayı bugünün tarihiyle açar. Bu senaryoların tamamı her sürümde gerçek pencerede kendiliğinden denenir: [akislar.test.ts](../app/test/e2e/akislar.test.ts). S11, taslaktaki altı projeyle denenir: [tema.test.ts](../app/test/e2e/tema.test.ts). S24’ün günleri geçmiş işleri ayrıca kurulur: [gecikenler.test.ts](../app/test/e2e/gecikenler.test.ts).

| No | Deneme | Beklenen sonuç |
|---|---|---|
| S01 | İlk açılış | 6 açık görev, 3 bugün, 3 diğer, 2 bekleyen, 3 toplantı ve 4 proje kartı. Toplantılar görev listesinde de bekler, sekmede 9 yazar. Odak seçili değil. |
| S02 | 40 A koruma testini bugüne al | Dağılım 4 ve 2 olur. Toplam yine 6. 24 Aralık teslimi korunur. |
| S03 | S02’den sonra günü boşalt | Bugün 0, haftanın diğer işleri 6. Üç toplantı ile iki teslim değişmez. Çarşambaya atanmış anten işi çarşambada kalır. |
| S04 | Hemen Geri al | S02’deki 4 ve 2 dağılımı geri gelir. |
| S05 | 40 A koruma testinde yeni başlık ve tek adım ekle, işaretle | Başlangıçtaki 2/5 önce 2/6, ardından 3/6 olur. |
| S06 | Not kaydet, rapora geç, başka bir güne tıkla ve teste dön | Kaydedilen not ve 3/6 durumu görünür. |
| S07 | Hafta planına dön, odak kartını aç ve odağı bırak | Listeye ilk dönüşte odak durur. Bırakıldıktan sonra görev açık, odak boş kalır. |
| S08 | Çarşamba için bir görev ekle, haftayı değiştir | Yeni görev çarşambaya aittir. Sonraki haftada görünmez. |
| S09 | Toplantı ekle, ilgili proje ve gün akışını kontrol et | Aynı toplantı takvimde ve seçili günün akışında doğru saatte görünür. Günün üç toplantısı olunca Planım’daki **Toplantı ekle** kalkar. |
| S10 | 1024, 736 ve 375 px genişliklerde planı kontrol et | Görev, gün, takvim ve proje özetleri erişilebilir kalır. Dar görünümde simgelerin erişilebilir adları korunur. |
| S11 | Motor ECU, Sensör Kartı ve Batarya işlerine sırayla geç, sonra odağı bırak | Odak mercan, camgöbeği ve altın sarısı olur. Menü, Hızlı ekle, seçili gün ve öbür kartlar değişmez. Bırakınca odak kartı kalkar. |
| S24 | Günü ya da son günü geçmiş işlerle Planım’ı aç, birini bugüne al, birinin gününü kaldır | Hepsi Bugün’ün üstünde, kaç gün geciktiğiyle durur. İkisi de gecikenlerden çıkar. Geri alınca iş eski yerine döner. |

## Çalışma Günlüğü’nün kabul kontrolü

[On günlük örnek günlükle](../app/test/core/calisma-ornek.ts), 23 Aralık 2026 akşamında denenir. Pencerede: [gunluk](../app/test/e2e/gunluk.test.ts), [gunluk-ekran](../app/test/e2e/gunluk-ekran.test.ts), [gunluk-aktar](../app/test/e2e/gunluk-aktar.test.ts), [gunluk-gezinme](../app/test/e2e/gunluk-gezinme.test.ts) ve [gunluk-baslik](../app/test/e2e/gunluk-baslik.test.ts). Kurallar ve veritabanı: [core](../app/test/core/calisma.test.ts) ve [main](../app/test/main/calisma.test.ts).

| No | Deneme | Beklenen sonuç |
|---|---|---|
| S12 | Formu aç, bir şey yazıp vazgeç | Form kapanır, kayıtlar aynı kalır. Görevin adı yine odağı açar. |
| S13 | Görevi süresiyle bitir, geri al, yinele. Sonra süreyi GitLab’a gönderip yeniden geri al | Günlüğe tek satır düşer, kutusu boştur. Göndermeden önce görev ve satır hep birlikte değişir. Gönderdikten sonra yalnız görev açılır, satır ve GitLab’daki süre durur. İki durumda da ne olacağı düğmenin üzerinde yazar. |
| S14 | Bir görevi **Sadece bitir** ile, başka birini süresiz bitir | İlki günlüğe yazılmaz, ikincisi süresini bekleyen bir satır olur. |
| S15 | Açık göreve aynı gün iki kez, ertesi gün bir kez süre yaz | İki satır olur, aynı günün süresi güncellenir. Görev açık kalır. |
| S16 | Geçmiş günleri topluca doldur, programı kapatıp aç | İşin adı yeter, görev ya da GitLab işi oluşmaz. Yazılanlar durur. |
| S17 | Mesaisiz, izinli, tatil ve uzun mesaili günler | İpucu saatler boş günün başlığında da görünür, izinli ve tatil gününde görünmez, toplama girmez. İzinli ve tatil günü eksik çıkarmaz. Mola netten düşer. Cumartesinin ipucu 08.30 – 13.30’dur. Kaydı olmayan pazar tatil görünür, günlüğe bir şey yazılmaz. |
| S18 | GitLab bağlı değilken işaretlenen satırın süresini artır, **GitLab’a girilecekler**’i süz | Tik gridir. Süre değişince o da adın üstündeki çizgi de kalkar. Satır farkı yazar ve yeniden bakılmasını ister, bekleyen süreye katılmaz. |
| S19 | Aynı GitLab işine iki gün süre yaz | Her günün süresi ve işareti kendisinindir. |
| S20 | On günü panoya ve dosyaya aktar | İkisi de [beklenen metinle](../app/test/core/calisma-ornek.md) aynıdır. |
| S21 | On günün istatistiklerine bak | Toplamlar günlüktekilerle aynıdır. Mesaisi bilinmeyen gün net mesaiyle karşılaştırılmaz. Normal süre yazılıysa 5 saatlik cumartesi fazla mesai vermez, 6 saatlik 1 saat verir. |
| S22 | Yılbaşını içeren haftayı, ayı ve tek günü aktar, sonra kaydetmekten vazgeç | Gün eksilmez, satır yinelenmez, Türkçe harfler durur. Vazgeçince dosya oluşmaz. |
| S23 | Görevi yeniden aç ve sil, geçmişte bir ana dön, yedeği yükle, 1.2.0 ve 1.3.0’ın veritabanını yükselt | Yazılmış süreler durur. Eski görevlerden kayıt üretilmez. |
| S74 | Molayı başlıktan beş süreyle değiştir, geri al, mesaiden uzun mola seç, 45 dakikalık molanın listesini aç ve vazgeç | Net süre her seferinde değişir. Uzun mola kaydedilmez, 45 dakika aynı kalır. |
| S75 | Bir günü yarım formla kapat, dönemi ve ekranı değiştir, sonra Kayıt farkları’ndan o güne git | Gün kapalı kalır, toplamlar değişmez. Güne gidince açılır, yazılanlar yerindedir. |

## GitLab sürelerinin kabul kontrolü

Yalnız sahte GitLab’a bağlı gerçek pencerede denenir: [sureler](../app/test/e2e/sureler.test.ts). Eşleşme ve düzeltme kuralları: [sure-esleme](../app/test/core/sure-esleme.test.ts) ve [sure-plan](../app/test/core/sure-plan.test.ts). Görevin bağı: [gitlab](../app/test/core/gitlab.test.ts). Okuma, yazma ve kesintiler: [sure-esitleme](../app/test/main/sure-esitleme.test.ts) ve [sure-gonderme](../app/test/main/sure-gonderme.test.ts). Görüntüler: `node test/e2e/bak-sure.ts 1440 900 dark`.

| No | Deneme | Beklenen sonuç |
|---|---|---|
| S79 | Günlükte iki satır, GitLab’da ikisinin toplamı kadar tek kayıt; sonra yalnız biri; sonra belirsiz bir süre | Toplam tutunca ikisi de işaretlenir. Yalnız karşılığı olan işaretlenir. Belirsiz olan sorulur, satır eklenmez. |
| S80 | Aynı süreleri iki kez eşitle | Satır, süre ve bildirim yinelenmez. |
| S81 | Dünkü 2 saati bugün çift tıkla | Dünün gününe, günlükteki adla tek kayıt yazılır. |
| S82 | Yazma isteğinin yanıtını kopar, programı kapatıp aç, yeniden dene | Önce okunur. Sunucuda tek kayıt vardır. |
| S83 | Süreyi artır, azalt, günü değiştir; onaydan önce GitLab’da değiştir | Artışta yalnız fark eklenir. Öbürlerinde eski kayıt onayla silinip yenisi yazılır. Eski onay kullanılmaz. |
| S84 | İşareti yalnız günlükte kaldır, eşitle, yeniden tikle | Kayıt GitLab’da durur, tik geri konmaz, süre ikilenmez. |
| S85 | Satırı gizle, eşitle, geri koy; başka satırı GitLab’dan da sil | Gizlenen yeniden eklenmez ve toplamlara girmez. Silinen iki tarafta da yoktur. |
| S86 | `read_api` anahtarıyla bağlan, tikle, anahtarı yenile | İstek gitmez, nedeni ve **Anahtarı güncelle** görünür. Yeni anahtarla gönderilir. |
| S87 | Programı gece tepside bırak, o sırada günlükten eski bir ay seç | Bütün geçmiş 02.00–07.30 arasında yavaşça yeniden okunur, seçilen ay öne geçer. |
| S88 | 250 süresi olan hesaba bağlan, alınırken satır tikle, sunucuyu durdur, **Yenile** de | Kart 100 / 250 yazar, günlük değişmez, tik bekletilir. Okuma kaldığı sayfadan sürer, hepsi birlikte gelir. Sonraki açılışta yalnız son 14 gün okunur. |
| S89 | Bağlı olmayan iki satırı ve başka projenin bir satırını tikle, sonra birini #142’ye bağla | Kesik çizgili kutular gri tik alır, her tikte altta tek uyarı çıkar, istek gitmez. Bağlanan satırın tiki kalkar ve “GitLab’a gönder” yazar. |
| S90 | 25 Aralık’ta bir satır varken aynı işe 21 Aralık için farklı adla süre yaz, eşitle | Süre 21 Aralık’ın altına işaretli gelir. Soru ve uyarı çıkmaz, öbür satıra dokunulmaz. |
| S91 | Aynısını aynı ad ve süreyle dene, satırdaki **Sorun yok, kalsın** düğmesine bas, yeniden eşitle | Süre 21 Aralık’a gelir, 25 Aralık’taki satırda “21 Ara gününde de var” yazar, hiçbir yer turuncuya dönmez. Seçimden sonra ikisi de durur, yeniden sorulmaz. |
| S92 | GitLab’da bir süreyi değiştir, birini sil, **Yenile** de, ikisini de karttan kaldır | Kartta “5 sa → 4 sa” ve “GitLab’da silindi” yazar. Silinen hemen kalkar, öbüründe önce gizlemek önerilir. GitLab’a istek gitmez. |
| S93 | Ay görünümünde 12 dakika sonra günlüğe yeniden gir | Son kontrol girişin saatini yazar. İstek sayısı artmaz. |
| S94 | Zile iki kez bas, bir işi bağlamadan tikle, bildirimleri temizle, **Geçmiş bildirimler**’i aç | Zil kapanır. Uyarı 4–5 saniyede gider. İkisi de geçmişte, bugünün altındadır. |
| S95 | GitLab’da yeni bir iş aç, günlükteki eski bir satırı düzenleyip adını yaz | İş listede çıkar ve bağlanır. Listeden seçmeden adı birebir yazmak da yeter. |
| S110 | GitLab’da salı 30, çarşamba 60 dakika varken çarşambanın satırını salıya taşı, **Topla** de, istatistiğe bak, yenile | Toplam 90 dakika tutsa da fark görünür: salıda 60 fazla, çarşambada 60 eksik. İstatistik satırı doğrulanmış saymaz. Günlere ayırınca iki gün de eşleşir, 60 dakika ikinci kez gönderilmez. |
| S111 | Üç ayrı 30 dakikalık nota karşılık GitLab’da 75 ve 15 dakika varken 75’i sil, eşitle, yeniden eşitle | GitLab’da 15 dakika sayılır, fark 75’tir. Üç not da süresiyle durur, kalan kimseye yazılmaz. **Böyle kalsın** ikinci okumada da geçerlidir. **1 sa 15 dk ekle** yalnız eksiği yazar. |
| S112 | #31’e bağlı başlığın altındaki “Kalibrasyon” için aynı adlı ve üç etiketi aynı #52 atansın, süre yaz | Görev #31’de kalır, süre ona gider. Zilde tek haber, satırda simge çıkar. **#52 işine bağla** yalnız bu görevi taşır, **#31 kalsın** simgeyi kaldırır ve bir daha sormaz. Etiketlerden biri farklıysa haber çıkmaz. |
| S113 | Bağsız göreve aynı adda önce bir, sonra iki iş çıksın; bağı elle kaldırıp yeniden eşitle | Tek iş kendiliğinden bağlanır, iki işte seçim beklenir. Kaldırılan bağ geri gelmez. |

## GitLab sekmesinin kabul kontrolü

[Dört kişilik örnek projeyle](../app/test/ekip-ornek.ts), 23 Aralık 2026 sabahında, sahte sunucuya bağlı gerçek pencerede denenir: [ekip](../app/test/e2e/ekip.test.ts), [ekip-ayrilik](../app/test/e2e/ekip-ayrilik.test.ts) ve [ekip-durumlar](../app/test/e2e/ekip-durumlar.test.ts). Kurallar: [ekip](../app/test/core/ekip.test.ts) ve [ekip-cizim](../app/test/core/ekip-cizim.test.ts). Okuma: [main](../app/test/main/ekip.test.ts).

| No | Deneme | Beklenen sonuç |
|---|---|---|
| S25 | Sekmeyi ilk kez aç, sonra **Bana özel**’i kapat | Önce 6 iş ve 1 geciken. Sonra dört kişi ile Atanmamış, 10 farklı iş, 16 çubuk ve 2 geciken. En çok işi olan öndedir, açık işi olmayan üye menüde de çizelgede de yoktur. |
| S26 | İki kişi seç, **Bana özel**’i açıp kapat, **Tüm işler**’e geç | 7 farklı iş, 9 çubuk. Aynı iki kişi geri gelir ve listede de seçili kalır. |
| S27 | Kapalı, tamamlanmış ve tarihsiz işlere bak | İlk ikisi hiçbir filtreyle görünmez. Tarihsizler istenince, listede en sonda görünür. |
| S28 | Başkalarının işlerinde gezin, birini aç, yenile, programı yeniden aç ve Planım’a dön | Öneriler, geçilenler, sayılar, görevler ve iş seçiciler öncekiyle aynıdır. Aynı adlı yerel görev başkasının işine bağlanmaz. |
| S29 | Bir işi GitLab’da başkasına devret | Ekip yenilenince Bana özel’den, kişisel okumadan sonra önerilerden düşer. İş yeni sahibinde, önceden eklenen görev Planım’da kalır. |
| S30 | Hiç işi olmayan bir hesapla, başkalarının 120 işi olan projeye bağlan | Ekipte 120, Bana özel’de ve önerilerde 0 iş. Yeniden açınca da böyledir. |
| S31 | Sunucuyu kapat, izni kaldır, bağlantıyı kes, başka hesapla bağlan | Kesintide son bilgi saatiyle durur. Öbürlerinde ekip bilgisi ve fotoğraflar silinir, yeni hesaba geçmez. |
| S32 | Gece yarısını geçir, tepsiden dön, yazıyı büyüt, pencereyi daralt | Kalan günler kendiliğinden değişir. Seçimler ve kaydırma yeri durur, kişi ve iş adları okunur. |
| S33 | Bugünün üstünde tekerleği çevir, çizelgeyi bir işin üstünden tutup çek | Bugün imlecin altında kalır, geri çevrilince aynı aralığa dönülür. Çizelge kayar, iş değişmez, ayrıntısı açılmaz. |
| S34 | Uzun adlı bir işe bütün ölçeklerde bak, üzerine gel | Ad hiçbir ölçekte çubuktan taşmaz, yanında S3 etiketi yazar. Kutuda tam adı ve ayrıntısı görünür, pencerenin kenarlarında da içeride kalır. |
| S48 | Kişi sırasını değiştir, **@etiketlenenleri dahil et**’i kapat, sekmeyi yeniden aç | İki görünüm, Kişiler menüsü ve sayılar aynı kurala uyar. Yalnız etiketlenen kişi düşer, seçiliyse menüde durur ve çıkarılabilir. Seçimler hatırlanır, öneriler değişmez. |

## Günlükte yapay zekânın kabul kontrolü

[Örnek işlerle](../app/test/oneri-ornek.ts), sahte modele ve sahte GitLab’a bağlı gerçek pencerede denenir: [gunluk-ai](../app/test/e2e/gunluk-ai.test.ts) ve [ai-ayar](../app/test/e2e/ai-ayar.test.ts). İstekler ve beklemeler, denemenin ilerlettiği bir saatle sayılır: [oneri](../app/test/main/oneri.test.ts), [is-havuzu](../app/test/main/is-havuzu.test.ts) ve [ekip](../app/test/main/ekip.test.ts). Kurallar: [eslestirme](../app/test/core/eslestirme.test.ts), [oneri](../app/test/core/oneri.test.ts), [havuz](../app/test/core/havuz.test.ts), [issue-duzeni](../app/test/core/issue-duzeni.test.ts), [ortak-kayit](../app/test/core/ortak-kayit.test.ts), [yazim](../app/test/core/yazim.test.ts), [istenmeyen](../app/test/core/istenmeyen.test.ts), [ai-hafiza](../app/test/core/ai-hafiza.test.ts) ve [ai-gecmis](../app/test/core/ai-gecmis.test.ts).

| No | Deneme | Beklenen sonuç |
|---|---|---|
| S35 | Aralıksız 20 tuşa bas, sonra dur | Yazarken istek çıkmaz, durunca modele en çok bir istek gider. GitLab’a istek gitmez. |
| S36 | Süreyi değiştir, metne dön, aynı metni iki pencerede yaz | Yeni istek çıkmaz, iki pencere aynı yanıtı kullanır. |
| S37 | İki dakika boyunca yaz, sil ve yeniden yaz | Aynı anda tek istek olur. Yavaş sunucuda istekler arasında en az 5 saniye geçer, dakikada en çok 6 istek çıkar. Hızlı sunucuda sınır 30’dur. Son yazılan metin yine sorulur. |
| S38 | Model yanıt vermeden **Ekle**’ye bas, vazgeç ya da işi elle seç | Kayıt anında yapılır. Geç gelen yanıt hiçbir şeyi değiştirmez, yeni iş önerilmez. |
| S39 | Modeli beklet, kapat, bozuk yanıt ya da listede olmayan bir numara döndür | En geç 2, incelemede 3 saniyede Asistan’ın kendi bulduğu iş görünür. İstek yinelenmez, yanlış iş bağlanmaz. Yazarken 10 saniye, 30 saniye, sonra 1 dakika sorulmaz. **AI ile incele** ve **Yeniden dene** beklemeden gider, olmazsa nedeni yazar. |
| S40 | Başkasının işine tam uyan, sonra yalnız etiketi ortak olan bir çalışma yaz | Yalnız ilki önerilir. İkisi de Planım’a düşmez. |
| S41 | Taslaktan forma geç ve dön, sonra 10 kez pencere değiştir | Adreste başlık, şablonun adı ve etiket satırı vardır, günlük metni yoktur. İlk dönüşte GitLab’dan tek sayfa okunur, sonrakilerde istek çıkmaz. Bildirim, bağ ve yeni öneri oluşmaz. |
| S42 | İki güne yazılmış aynı işi incele | Öbür gün işaretli gelir, işareti kaldırılırsa bağlanmaz. Süreler, tarihler ve kutular ayrı kalır. |
| S43 | Süresiyle bitirilen görevin metnini günlükte düzelt | Günlükteki metin değişir, görevin adı durur. |
| S44 | Yapay zekâyı kapat, GitLab’ı erişilemez yap | Yapay zekâ düğmeleri kalkar, uyan iş okunmuş işlerden yine önerilir. Kayıt, görev bitirme, dışa aktarma, elle bağlama ve form çalışır. |
| S45 | Yönergeyi değiştir, 100 tercihi sabitle, hesabı değiştir, geçici bağlamı temizle | Eski yanıt kullanılmaz, tercihler başka hesaba geçmez. Sabitlenenler, görevler ve günlük durur. |
| S46 | Öneriyi ve paneli dar pencerede, açık renklerle ve yalnız klavyeyle kullan | Satır kaymaz, imleç yazılan yerde kalır. Düğmelerin adı, seçimi ve kapatması klavyeyle erişilir. |
| S47 | Modelden uzun bir başlık, sonra yalnız “KTR \|” al, başlığı elle yaz ve yeniden öneri iste | Uzun başlık eksiksiz okunur ve forma harfi harfine gider. Yarım başlığın eksik olduğu yazar. Elle yazılan durur. |
| S49 | “XYZ proje toplantısı” yaz, sonra yalnız “toplantı”, yalnız “XYZ” | İlki modelle de modelsiz de atanmamış “XYZ \| Toplantı&Destek” işini bulur. Öbürlerinde iş seçilmez. “XYK \| Toplantı&Destek” hiç bağlanmaz. |
| S50 | Kapanmış bir işe uyan çalışma yaz, **Eski işlerde de ara** de | İş durumuyla görünür, denk açık iş varsa o önce gelir. **Bağla** denmeden bağlanmaz. |
| S51 | Yönergenin üç bölümünü değiştir, **Modele gidecek metin**’i aç, **Dene**, bir bölümü geri döndür | Gösterilen metin gönderilenle aynıdır. Deneme kayıt oluşturmaz, öbür bölümler yerinde kalır. 1.6.2’de yazılmış özel metin durur. |
| S72 | Aynı işin üç kaydını, bir toplantıyı ve GitLab’a girilmiş bir kaydı yazıp **AI ile incele** de, formu aç, gönder, dön | Yalnız benzeyen girilmemiş kayıtlar listelenir. Form açmak bağlamaz. Dönünce yeni issue tek düğmeyle işaretlilerin hepsine bağlanır, hepsi birlikte geri alınır. |
| S73 | Taslakta işin türünü ve platformu değiştir, **GitLab’da aç** de | Şablon türe göre değişir, öbür etiketler yerinde kalır. Şablonda bulunan etiket yeniden eklenmez, eksikler en alta yazılır. |
| S96 | **Etiket düzeni**’nde bir ürüne platform ekle, birini çıkar, türe açıklama yaz | Taslak yeni düzene göre seçer, tek kalan platform sorulmaz. Elle seçilen şablon hatırlanır ve unutulabilir. |
| S97 | Projeyi bağla, on saat açık bırak, kapatıp aç, gece tepside bırak | İlk okumadan sonra yalnız değişen işler istenir, yorumlar baştan okunmaz. Tam okuma 04.00–06.00 arasında bir kez yapılır. |
| S127 | Model “gönderme” yerine “gönder”, “ölçüm yok” yerine “ölçüm var”, “ve” yerine “veya”, “Ayşe” yerine “Ayça”, “tamir” yerine “demir” ya da “kartı da” yerine “kartı de” önersin. Sonra “ölcüm yapdım”, “hazır misin” ve “hemde ölçtüm” yaz | İlk altı öneri gösterilmez. Son üçü için “ölçüm yaptım”, “hazır mısın” ve “hem de ölçtüm” önerilebilir. |
| S128 | “Raporu göndermeyin, taslağı iletin” yazan nottan, mesajdan ve proje özetinden modele iş çıkart | “Raporu gönder” hiçbirinde önerilmez, taslak önerilir. |

## Hızlı ekle’nin ve kurulumun kabul kontrolü

Sahte modele ve sahte GitLab’a bağlı gerçek pencerede denenir: [hizli-ekle](../app/test/e2e/hizli-ekle.test.ts) ve [ilk-kurulum](../app/test/e2e/ilk-kurulum.test.ts). Kurallar: [hizli](../app/test/core/hizli.test.ts), [turkce](../app/test/core/turkce.test.ts), [plan](../app/test/core/plan.test.ts) ve [etiket-proje](../app/test/core/etiket-proje.test.ts).

| No | Deneme | Beklenen sonuç |
|---|---|---|
| S52 | 15 Aralık 2025 Pazartesi günü teslimi 16, 18, 22 ve 30 Aralık olan, tarihsiz ve bulunamayan işlerle görev ekle | Konan günler sırayla 15, 15, 20, 20, 20 ve 20 Aralık’tır, hiçbiri son gün sayılmaz. GitLab’daki tarih değişmez. |
| S53 | Pazar günü, yıl dönerken ve teslimi geçmiş bir işle ekle | Geçmiş bir gün konmaz. 31 Aralık 2025’te cumartesi 3 Ocak’tır. |
| S54 | **Tarihi kaldır** de, başlığı değiştir, işi yeniden arat, kaydedip aç | Son gün boştur, görev haftalık listede durur. |
| S55 | “Projesiz” seç, metni değiştir, bulunan işi **Kaldır**, yanıt gelmeden `Enter`’a bas | Elle seçilen değişmez, eski metnin işi yeni metne geçmez, kaldırılan dönmez. Geç gelen yanıt göreve dokunmaz. |
| S56 | Bağsız görevi bitirirken önerilen işi **Bağla**, sonra geri al | İş yalnız günlük satırına yazılır, görev bağsız kalır. Bitirme, süre ve bağ birlikte geri alınır. |
| S57 | Bağlantıyı düşür, yeniden dene, bir adımı atla, programı kapatıp aç, sonra bitir | Hatanın nedeni yazar, kurulum kaldığı adımdan sürer. Atlanan adım kayıt oluşturmaz ve sunucuya gitmez, Ayarlar’dan tamamlanır. Biten kurulum bir daha açılmaz. |
| S58 | Boş bir eski hesabı güncelle, bütün projeleri sil, tepsiden dön | Kurulum açılmaz. |
| S59 | S3 etiketlerini ekle, aynı adla ve etiketle yeniden ekle, geri al | Proje bir kez açılır, etiketi durur, işler yerini bulur. Hepsi tek adımda geri alınır. |
| S60 | GitLab’a bağlanıp kurulumu bitir, günlüğü aç | Eski sürelerin hepsi sorulmadan kendi günlerinde, işaretli ve etiketinden bulunan projesinde durur. Kurulumda süre adımı yoktur. |
| S61 | Süreleri vermeyen sürüme, izni eksik anahtara ve başka hesaba bağlan | Nedeni yazar, günlük değişmez. Önceki hesabın farkları görünmez. |
| S125 | “Pazar günü de ölçüm yap”, “yarın 14.00’teki toplantı”, “14:00 3.8 sürümünü konuş”, “14:00 3.3 V testi” ve “Toplantı 24/12/26 saat 14:00” yaz; aynılarını büyük harfle ve Türkçe karakter kullanmadan dene | Başlıkta bağlaç, ek, yıl ya da “saat” sözü kalmaz. Gün ve saat doğrudur, sürüm ile ölçü tarih olmaz. |

## Planım, Çalışma Günlüğü ve Takvim’in kabul kontrolü

[Dolu bir haftayla](../app/test/e2e/uc-ekran-yardim.ts), 24 Aralık 2026 sabahında, sahte GitLab’a bağlı gerçek pencerede denenir: [planim](../app/test/e2e/planim.test.ts), [gunluk-gorunum](../app/test/e2e/gunluk-gorunum.test.ts), [takvim](../app/test/e2e/takvim.test.ts) ve [gecikenler](../app/test/e2e/gecikenler.test.ts). Kurallar: [plan](../app/test/core/plan.test.ts), [islerim](../app/test/core/islerim.test.ts) ve [takvim-hucresi](../app/test/core/takvim-hucresi.test.ts). Arka plandaki okuma: [main](../app/test/main/ekip.test.ts).

| No | Deneme | Beklenen sonuç |
|---|---|---|
| S62 | Tarih vermeden bir iş, aynı günü elle seçerek başka bir iş ekle, yeni haftaya geç | İlki “Geçen haftadan” yazar, gecikmez ve takvime girmez. İkincisi Gecikenler’dedir. |
| S63 | Son günü bugün, cuma ve belirsiz işler ekle, birini elle yukarı al, GitLab’ı yenile, başka güne geçip dön | İşler son gün sırasıyla girer, elle kurulan sıra durur. Bugün biten iş Bugün’dedir ve günü kaldırılamaz. |
| S64 | **Diğer işler**’i aç, Bekleyenler’i Ayarlar’dan kapat | Gelecek haftalar, planlanmamışlar ve son günü olmayanlar birer kez durur. Sekme yerinde kalır. |
| S65 | GitLab sekmesini açmadan Planım’a bak, **Etiketlenenleri göster**’i kapat, programı yeniden aç | Atananlar ve etiketlenenler tek listede, son güne göre kendiliğinden gelir. Kutu kapanınca yalnız atananlar kalır, seçim hatırlanır. GitLab sekmesi, Takvim, öneriler ve kayıtlar değişmez. |
| S66 | Bağlantı yokken, hiç iş yokken ve sunucuya ulaşılamazken Planım’a bak. Kesintide Takvim’i de aç, sonra bağlantıyı kes | Her birinin nedeni ayrı yazar. Kesintide son bilgi saatiyle durur, bağlantı kesilince yalnız kendi görevleri kalır. |
| S67 | Bir günde 0, 2, 3, 4 ve 10 toplantı dene | **Toplantı ekle** üçüncü toplantıda kalkar, kalabalık gün kendi içinde kayar, kalan yer GitLab işlerinindir. |
| S68 | Günlükte yedi güne bak, bir satırı işaretle, sonra süresini değiştir | Yedi gün kaydırmadan görünür. Yalnız işin adı çizilir. Elle işaretin tiki gri, GitLab’da doğrulananınki yeşildir. Süre değişince tik de çizgi de kalkar. |
| S69 | Aynı gün üç toplantı, bir GitLab teslimi ve ona bağlı görev koy, güne bas | Hücrede toplantı da teslim de görünür, gerisi gerçek sayısıyla yazar. Ortak teslim bir kez sayılır, ay yerinde kalır. Son günü geçen görev bugünün altındadır, ayın listesine yalnız GitLab işi girer. |
| S70 | Aralıktan ocağa ve altı satırlı bir aya geç, haftada bir güne 16 teslim koy | Üç panel birlikte değişir. Haftanın teslimleri kısalır ve açılır, saatlerin ölçeği değişmez. |
| S71 | Üç ekranı 1920 × 1080’de, dar pencerede ve büyütülmüş yazıyla aç | Sütunlar daralınca alt alta gelir. Hiçbir düğme taşmaz ve üst üste binmez. |
| S114 | GitLab’da işi milestone’a bağla, sonra kendi tarihini gir, milestone’un gününü değiştir, işin tarihini ve milestone’u kaldır | Geçerli son gün sırayla milestone’unki, işin kendisininki, yine işinki, yeni milestone günü ve boş olur. GitLab sekmesi, Issues, öneri, Hızlı ekle ve Takvim aynı günü gösterir, iş takvimde bir kez durur. |
| S120 | Tarihsiz iki işe GitLab’da son gün ver, birinin tarihini milestone’dan getir, birkaç kez yenile, sonra tarihi kaldırıp yeniden koy | Zilde tek haber çıkar, iki işi de günüyle yazar. Yenilemek, tarihi değiştirmek ve yeniden koymak yeni haber getirmez. |
| S115 | Pazartesi eklenen işin son gününü salı günü cumaya al, cumartesi Planım’ı aç, geri al | Salı günü Gecikenler’den çıkar. Cumartesi bir gün gecikmiştir. Elle seçilmiş plan günü durur. |
| S126 | “Haftaya raporu yaz” ekle, son gününü bugün yap, ertesi gün Planım’ı aç; bir de son günü ileri al, kaldır ve geri al | Bugün’e gelir, ertesi gün Gecikenler’dedir. İleri alınca ve kaldırınca bulunduğu haftada kalır, geri alınca gelecek haftaya döner. Elle seçilmiş plan günü durur. |

## Tema ve yazı tipinin kabul kontrolü

Gerçek pencerede denenir: [gorunum](../app/test/e2e/gorunum.test.ts) ve [okunurluk](../app/test/e2e/okunurluk.test.ts). Kurallar: [ayar](../app/test/core/ayar.test.ts).

| No | Deneme | Beklenen sonuç |
|---|---|---|
| S76 | Programı ilk kez aç, sonra eski sürümden kalan kayıtlarla aç | İlki açık tema, DM Sans, %110 ve kararlaştırılan çalışma süreleriyle gelir (K60, K61). İkincisinde yazı tipi bir kez DM Sans olur (K71), tema, yazı boyutu ve süreler değişmez. |
| S77 | Temayı ve yazı tipini değiştir, programı kapatıp aç, ağı kapat | Bütün pencereler hemen değişir, açılışta öbür tema görünmez. Dört yazı tipi de ağsız gelir. |
| S78 | Bütün ekranları iki temada, beş yazı tipinde ve büyütülmüş yazıyla aç | Yazılar zeminden yeterince ayrılır, hiçbir düğme taşmaz. |

## Chat’in kabul kontrolü

[Belgedeki 55 mesajlık örnekle](Tasarim/Chat-ornek.json) gerçek pencerede denenir: örnek modda [chat](../app/test/e2e/chat.test.ts), sahte Rocket.Chat’e ve sahte modele bağlı [chat-sunucu](../app/test/e2e/chat-sunucu.test.ts). Okuma, arşiv ve onay, denemenin ilerlettiği saatle: [sohbet-esitleme](../app/test/main/sohbet-esitleme.test.ts), [sohbet-masa](../app/test/main/sohbet-masa.test.ts), [sohbet-gecmis](../app/test/main/sohbet-gecmis.test.ts), [sohbet-yil](../app/test/main/sohbet-yil.test.ts) ve [arka-sira](../app/test/main/arka-sira.test.ts). Kurallar: [core/chat](../app/test/core/chat).

| No | Deneme | Beklenen sonuç |
|---|---|---|
| S98 | Rocket.Chat’i bağla, bekle, sonra takibi başlat | Başlatmadan hiçbir oda okunmaz. Sonra 24 konuşmadan 55 mesaj, 30 konu ve 8 başlık çıkar. Yalnız okuyan istekler gider, okunmamış sayıları değişmez. |
| S99 | 14 gün sınırındaki mesaja, aynı anda yazılmış 51 mesaja, geç gelen düzenlemeye ve silmeye bak | Hepsi bir kez görünür, sınırdan eskisi hiç gelmez, silinen geri dönmez. |
| S100 | Programı 21 gün kapat, 15., 90. ve 365. gün aç | Aradaki günlerin tamamı gelir. İlk günün mesajı durur, bir yıl sonraki yorum ona bağlanır. |
| S101 | Sunucu 429 döndürsün, **Yenile** de, programı kapatıp aç, yedeğe dön | Süre dolmadan hiçbir istek gitmez, nedeni ile sonraki denemenin saati yazar, arşiv aranır. |
| S102 | **Mert + @ben**, **Mert + .blf**, **Ece + filo_v2.pdf** ve birlikte olamayan iki koşul | Her birinde tek ve doğru mesaj. Sonuncusunda kaldırılacak koşul önerilir. |
| S103 | Üç ay önceki raporu normal aramayla, eski tarih filtresiyle, sonra açık bir soruyla ara | İlk ikisi istek göndermez. Soru düzeltilmiş v2’yi bulur, sonradan paylaşılan eski kopyayı seçmez. İkinci kez sorunca istek gitmez. |
| S104 | Kesinleşen, iptal edilen ve saati belirsiz davetlere, bir de `@all` duyurusuna bak | Tek toplantı önerisi, iptal, “Saat belirsiz”. Duyuru kimseye iş yazmaz. |
| S105 | Toplantıyı ekle, çift tıkla, geri al, saatini Rocket.Chat’te değiştir, iptal et | Tek kayıt oluşur. Takvim, kullanıcı **Güncelle** ya da kaldır demeden değişmez. |
| S106 | `#araç-testleri` kanalını Test Standı’na taşı, tek konuyu geri taşı, kaydetmeden çık | İki mesaj birlikte gider, toplam 30 konu kalır. Asistan projesi ve eski kayıtlar değişmez. |
| S107 | Özel mesajları kapat, bağlantıyı kes, başka sunucuya bağlan, dönemi temizle | Eski içerik hiçbir ekranda ve modelde görünmez, hesaplar karışmaz, temizlenen dönem geri inmez, onaylanmış kayıtlar durur. |
| S108 | Kayıt dosyasında, yedekte, hata günlüğünde ve arşiv dosyasında mesaj metni ara | Hiçbirinde açık metin yoktur. |
| S109 | Önceki günlerden önce 4, sonra 15 açık iş bırak, birini satırından çöz ve geri al | Dörtken hepsi görünür. On beşken en eski gecikme karttadır, altında “2 geciken · 4 dünden açık · 8 günlerdir açık” ile ilk altısı durur. Açılan konuşma basılan satırın altına girer. |
| S116 | Planım’daki #428’e bağlı görev için gelen talebi **Var olan göreve bağla**, bir daha dene, geri al; başka bir talebi iş açmadan sakla | Görev tek kalır, hem #428’e hem konuşmaya gider. İkinci bağ oluşmaz. Saklanan talep kayıt açmaz, **Yalnız sakladıklarım** ile bulunur. |
| S117 | Chat’ten alınan salı toplantısını haftalık yap, sonra bu salı iptal edilsin; aynısını saat değişikliğiyle dene | Yalnız o gün ya da bütün seri açıkça seçilir. Tek günde öbür salılar, notlar, katılım ve süreler durur. Geri alınca üçü de görünür. Onaydan önce toplantı değiştiyse işlem yapılmaz. |
| S118 | Takibi yapay zekâ bağlı değilken başlat, sonra bağla; kanallara izin ver, özel mesajlara verme; sunucuyu değiştir | İzin verilene kadar hiçbir konuşma metni gitmez. Özel mesaj model isteğine girmez. Yeni sunucuda yeniden sorulur, sıradaki sorular da durur. |
| S119 | A hesabında bir mesajı projeye sakla, B hesabına geçip ara, A’ya dön, özel mesajları kapat | B’nin sonuçlarında çıkmaz, projesinde durur. A’da bir kez listelenir. Kapatılan özel mesaj proje kopyasından geri gelmez. |
| S121 | Rocket.Chat’in sunucusunu kapat, **Yenile** de, sunucuyu açıp yeniden **Yenile** de | “Rocket.Chat’e ulaşılamadı” ile sonraki denemenin saati yazar, istek sınırından söz etmez. İkinci **Yenile** saati beklemeden okur. |
| S122 | “Yarın 14.00’teki toplantıda 2.10 sürümünü konuşacağız” diye bir davet al, sonra “3.8 sürümünün ölçüm raporu hangisi?” diye sor | Davet yarın 14.00’tür, “Saat belirsiz” yazmaz. Soru “3.8” ile “ölçüm”ü arşivde arar, tarih filtresi koymaz ve Rocket.Chat’e gitmez. |
| S123 | Özel bir gruptan çıkarıl, ertesi gün geri alın; önceden bir dönemi temizlemiş ol | Çıkınca grubun mesajları arşivden gider. Dönünce eskileri de gelir, yalnız temizlenen dönem gelmez. |
| S124 | Bugünkü toplantının konusunu takip et, toplantı bitince ve üç gün sonra özete bak | Bitince üst karttan ve haftanın tarihlerinden iner, konu tablodaki satırında durur. |
| S129 | Yarınki toplantının altına “iptal edilmedi”, “iptal mi?”, “ne toplantı ne de eğitim iptal edildi”, “iptal edilmiş olabilir”, “cuma toplantısı iptal” ve “sevkiyat 15.00’e alındı” yaz. Ardından “iptal edildi ama tekrar yapılacak”, en son “müşterinin isteğiyle cuma 10.00’a alındı” yaz | İlk altı yanıtta toplantı yerinde durur. Yedincide “Saat belirsiz” yazar, sonuncuda toplantı cuma 10.00’a taşınır. |
| S130 | “Yarın 14.00 toplantı var ama saat kesin değil”, “yarın öğleden önce toplantı var” ve “yarın öğleden sonra saat 3’te toplantı var” diye üç davet al | İlk ikisinde “Saat belirsiz” yazar, üçüncüsü 15.00’tir. |
| S131 | **AI ile bul**’a “eski mesajları da tara” sözünü tırnak içinde, sonra “eski motorun bakım raporunu bul”, “fren veya batarya” ve “fren ama batarya değil” yaz | Hiçbirinde Rocket.Chat’e istek gitmez. Tırnak içi olduğu gibi aranır. “Veya”da bir söz yeter, “değil”de batarya geçen mesaj çıkmaz. |
| S132 | “Geçmişi tarama, üç ay önceki fren raporunu bul” yaz, aynısını “sunucuya gitmeden” ve “yalnız bu bilgisayarda” diye de sor. Ardından “sunucuya bağlanma hatasını bul”, en son “Eski mesajlarda fren ara” de | İlk üçünde tarih ve fren koşulları kalır, dönemin bir bölümü eksik olsa bile sunucuya ve modele istek gitmez. Dördüncüsünde “bağlanma” ve “hata” aranır, geçmiş taranmaz. Sonuncusunda eksik dönem taranır. |
| S133 | Örnek verilerde “sadece sıcaklık veya sadece sayaç ama ECU hariç” yaz, önce hariç tutma koşulunu sonra seçenekleri kaldır | İlkinde iki mesaj çıkar. Ardından Motor ECU mesajı eklenir. Son koşul da kalkınca 55 mesaj görünür. |
| S134 | Arşivde olmayan iki “zambak” mesajını bağlantılarıyla projeye kaydet. Biri motor-test kanalında, diğeri özel konuşmada olsun. Özel mesajlar açıkken önce motor-test kanalını hariç tut, sonra yalnız o kanalı seç | İlkinde yalnız özel mesaj, ikincisinde yalnız kanaldaki mesaj çıkar. Kanal filtresi kaldırılınca ikisi de görünür. |
| S135 | Yarınki toplantının altına “toplantıyı iptal ettik belki haftaya yaparız”, başka birinin altına “iptal oldu ama belki yeniden yapılacak” yaz. Üçüncü bir davet “muhtemelen yarın 14.00’te toplantı var” desin | İlk ikisi iptal görünür. Üçüncüsünde “Saat belirsiz” yazar, saat kesinleşene kadar takvime eklenemez. |

## Uygulamada ayrıca doğrulananlar

| Kontrol | Sonuç |
|---|---|
| Ağsız açılış | Uygulama ağdan hiçbir şey yüklemez. Bağlantılar kapalıyken dışarıya istek çıkmadı. |
| 10 dakika önce tek bildirim | Pencere kapalıyken, gerçek saatle denendi. Uyarı dakikasında bir kez geldi. |
| Kapanıp açılınca kalıcılık | Süreç zorla sonlandırıldıktan sonra da son kayıt yerindeydi. |
| Çok günlük odak | Gün ve hafta değişince odak ve adımlar korunur. |
| GitLab’a ve Rocket.Chat’e yazılmaması | Sahte sunucularda, süre yazmak ve silmek dışında yalnız GET istekleri görüldü. GitLab’dan alınan iş burada bitirilince, değiştirilince ve silinince istek çıkmadı. GitLab sekmesinden, iş aramasından ve süre eşitlemesinden çıkan isteklerin hepsi GET’ti. |
| Aynı sürenin iki kez yazılmaması | Yanıtı kopan bir yazma isteğini Electron’un kendisi yineledi ve sahte sunucuda iki kayıt oluştu. Yazan istekler artık kullanılmamış bir bağlantıdan gidiyor, aynı denemede tek istek ve tek kayıt var. |
| Günlüğe geçişte donma | 1500 süre ve bağsız 240 satırla ölçüldü. GitLab sekmesinden günlüğe geçerken ana süreç 330 milisaniye duruyordu, şimdi 30. |
| Ekibin önerilere karışmaması | S28–S30 dışında denemelerin kendisi de sınandı. Kodun bir kopyasında ekip bilgisi bilerek önerilere bağlandı, atama denetimi kaldırıldı, eski hesabın cevabı kabul edildi. Her birinde en az bir deneme düştü. |
| Onaysız iş oluşmaması | GitLab’dan, yapay zekâdan ve nottan gelenler yalnız öneri olur. Günlükte önerilen iş **Bağla** denmeden, Hızlı ekle’nin seçtiği iş kaydedilmeden kayda geçmedi. |
| Önerinin hızı | 0,1 saniyede yanıtlayan sahte modelle, son tuştan ekrana ortalama 0,34, en uzun 0,47 saniye. Art arda sekiz kayıtta ortalama 0,41, en uzun 0,50. Eldeki bilgiyle açıkça uyan iş ortalama 0,2 saniye. Çok yavaş yazan biri bilinmeyen bir sözcükle bitirirse 0,6 saniyeyi bulur. [Ölçen betik](../app/test/e2e/olcum.ts) başka hızları da dener, şirketin sunucusu B08’dedir. |
| Doğru işin bulunması | [Elle yazılmış 49 örnekte](../app/test/eslesme-ornek.ts) işi olan 35 metnin hepsinde doğru iş modele ulaştı. Model kapalıyken 24’ünde tek öneri doğru işti, 30’unda doğru iş gösterilenlerin arasındaydı. Başlığı uzun 19 ekip işi ve kapanmış işin hepsi de, yazılan birkaç sözcükle modele ulaştı. Yanlış iş hiçbirinde kendiliğinden bağlanmadı. Örnekler kurallarla birlikte yazıldı, bağımsız bir ölçü değildir (B08). |
| Bir yıllık Chat arşivi | 36.500 mesajla ölçüldü: arşiv 21 milisaniyede açılıyor, ilk arama 0,3 saniye, sonrakiler 3–16 milisaniye. Diskte 8,6 MB, ilk aramadan sonra bellekte yaklaşık 100 MB. Pencere beş dakika gizli kalınca aramanın kopyası bırakılıyor. |
| Chat’in istekleri | 20 konuşmada 1.400 mesajın ilk okuması 130’dan, iki gün sonraki 150 mesajlık dönüş 90’dan az istekle bitti, aynı anda birden çok istek gitmedi (B12–B15). |
| Rocket.Chat mesajının gelmesi | Sahte sunucuda denendi: okunan, silinmiş ve erişilemeyen mesaj, yanlış anahtar, ulaşılamayan sunucu (B04). |
| Örnek modda yedek | Kişisel kayıtlardayken seçilen yedek, örnek moda geçilince uygulanamadı. Ana süreç de bu moddayken yedek almayı ve yedeğe dönmeyi geri çevirdi. |
| Üstüne kurarak güncelleme | 1.3.1, 1.3.0 açıkken üstüne kuruldu, sonra bir kez daha kuruldu. Kayıtlar, ayarlar ve GitLab anahtarı aynen durdu, eski sürümden dosya kalmadı. Kaldırınca da kayıtlar yerindeydi. |
