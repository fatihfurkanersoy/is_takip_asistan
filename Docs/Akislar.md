# Kullanım akışları ve kabul senaryoları

[Başlangıç](README.md) · [Tasarım örneği](Tasarim/Asistan.html) · [Karar kaydı](Kararlar.md)

## Bir iş gününde üç farklı durum

| Durum | Kullanıcı ne yapar? | Asistan neyi korur? |
|---|---|---|
| Sabah rapor, hemen ardından birleştirme, sonra ekip arkadaşıyla inceleme | Raporun son noktasını kaydeder. İş değiştir ile Telemetri’ye, sonra Sensör Kartı’na geçer. | Her işin kendi notu ve alt adımları kalır. Toplantılar sağda görünür. |
| Test bütün günü kaplar | Seçili gün için Günü boşalt’ı kullanır. | Yalnız o günün açık görevlerinden planlanan gün kalkar. Haftalık kapsam, teslimler, yanıt beklenen konular ve toplantılar korunur. |
| Bir test iki üç gün sürer | Batarya görevini açar, Hazırlık ve Yük testi altında ilerler. Ertesi gün kaldığı yerden devam eder. | Odak seçimi gün seçimine bağlı değildir. Odak bırakıldığında iş açık kalabilir. |

## Ekranlar ve eylemler

### Planım

[Planım](Tasarim/Ekranlar/plan.png) · [Gecikenler](Uygulama/gecikenler.png) · [Bekleyenler](Tasarim/Ekranlar/bekleyenler.png) · [Hızlı ekle](Tasarim/Ekranlar/hizli-ekle.png)

- Haftanın açık görevleri üç gruba ayrılır. En üstte, varsa, günü geçen işler **Gecikenler**’de durur ve kaç gün geciktikleri yazar. Altında seçili güne atanmış işler, onun altında haftanın diğer günlerine atanmış ve günü henüz belirlenmemiş işler vardır. Bir iş yalnız bir grupta yer alır.
- Aynı proje başlığının görevleri tek blokta, başlığın adı altında durur. Başlık satırı tutulunca hepsi birlikte taşınır. Blokta tek görev varsa başlığın adı görevin altında yazar.
- Seçili günün toplantıları görevlerin üstünde “toplantıya katılım” olarak bekler. Halkaya basınca katılınmış sayılır ve tamamlananlara geçer. **Not al** toplantının notunu açar, saat simgesi süresini günlüğe yazar. Sağdaki akışın altında **Haftanın diğer toplantıları** durur, yarın her zaman görünür.
- Liste uzayınca kendi içinde kayar, Kaldığın yer kartları ekranda kalır. Kaç işin görüneceği Ayarlar’da değiştirilir.
- Tarih seçimi planı, toplantıları ve sağdaki akışı birlikte değiştirir. Bir günün seçilmesi hiçbir görev kaydını kendiliğinden değiştirmez.
- **Bugüne al** ya da seçili güne taşıma oku, mevcut görevin plan gününü değiştirir. **Günü kaldır** görevi aynı hafta içinde esnek bırakır, planlanan günden sayılan gecikme de kalkar. İş sürüklenerek de sıralanır, sağdaki bir güne ya da hafta oklarına bırakılır. Klavyede `Alt` ile yukarı ve aşağı ok sıralar. Sağ tık öteki seçenekleri açar.
- **Sol halka** görevin altında süre formunu açar, **saat simgesi** aynı formu görevi bitirmeden açar ([Çalışma Günlüğü](#çalışma-günlüğü)). **İş adı veya hedef simgesi** odağı açar. **Proje adı** proje ayrıntısına gider. Tamamlanan işler ayrı açılır listede tutulur.
- **Bekleyenler** dışarıdan yanıt beklenen konuları gösterir. Bir yanıtı kapatmak ilgili projeyi veya başka bir görevi kapatmaz.
- **Hızlı ekle** ile görev, toplantı ya da bekleyen oluşturulur. Görev için hafta esnek bırakılabilir ya da gün seçilebilir. Görev bir proje başlığına, bir GitLab işine bağlanabilir. Toplantı için gün, başlangıç, süre ve konum girilir. Başlığa “yarın 14:00 Batarya toplantısı 45 dk @Toplantı odası”, “raporu cumaya kadar yaz” ya da “bekle: anten fiyatı” yazmak yeter. Anlaşılan proje, gün, saat, konum ve iş kendi rengiyle işaretlenir, alanlar dolar. Tırnak içindeki başlık olduğu gibi kalır.
- **Öneriler** GitLab’ın ve yapay zekânın önerdiği işlerdir. **Ekle** denince ya da bir güne sürüklenince göreve dönüşür. **Gizle** hepsini kapatır, **Göster** geri getirir. `×` ile geçilenler “geçilen öneriler” altında bekler.
- Arama simgesi veya `Ctrl K` ile proje, iş, adım, toplantı, not, bekleyen ve mesaj bulunur. `Esc` açık paneli kapatır.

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
| İşi bitir | Süre formu açılır. **Bitir ve kaydet** ya da **Sadece bitir** görevi yerelde tamamlar ve odak kalkar. GitLab’a işlem gönderilmez. |
| Süre yaz | Süre günlüğe yazılır. Görev açık, odak yerinde kalır. |

### Projeler ve takvim

[Projeler](Tasarim/Ekranlar/projeler.png) · [Motor ECU](Tasarim/Ekranlar/motor-ecu.png) · [Haftalık takvim](Uygulama/takvim.png)

Proje kartı son durumu ve sıradaki işi gösterir. Ayrıntı projenin renginde açılır. Son durum düzenlenebilir, iş başlıkları açılabilir ve henüz planlanmamış bir görev bu haftaya alınabilir. Görevler ve GitLab önerileri başlıkların arasında sürüklenir. Yaklaşan toplantı, notlar, ekibin wiki’si, GitLab ve Rocket.Chat bilgileri aynı projeye bağlanır.

**Notlar** toplantıda konuşulanları ve projeye yazılan notları tutar, yazdıkça kaydedilir. **Satırlardan görev seç** notun satırlarını, **AI ile görev çıkar** modelin bulduğu işleri listeler. Seçilenler tek adımda göreve dönüşür.

Rocket.Chat mesajının bağlantısı proje sayfasında `Ctrl V` ile yapıştırılınca mesaj saklanır, metni kendiliğinden gelir ([nasıl bağlanır](Veri-ve-entegrasyonlar.md#rocketchat)).

Takvimde boş bir zaman hücresinden veya **Toplantı ekle** düğmesinden giriş yapılır. Hafta 08:00–21:00 arasını iki saatlik çizgilerle, gerçek saat ölçeğinde gösterir. Kısa toplantı boş yere doğru büyür, gerçek süresi solundaki çizgidedir. Toplantı sürüklenince günü ve saati, alt kenarından çekilince süresi değişir. Ay görünümü ayrı bir düğmededir. Teslimler altta ayrı görünür.

### Çalışma Günlüğü

![Çalışma Günlüğü’nde gün kartları, işlerin süreleri, GitLab kutuları ve sağda günlerin durumu](Uygulama/gunluk.png)

**Planım’dan.** Görevin [halkasına](Uygulama/planim-sure.png) basınca çalışma tarihi ve süre sorulur, kaydedince iş o günün altında görünür. O gün için kayıt varsa süresi hazır gelir ve kaydedince yenisi geçerli olur. Çalışma tarihi görevin planını, son gününü ve odağı değiştirmez. Bildirimdeki **Günlükte gör** satırı gösterir. Aynı form odakta ve proje sayfasında da vardır.

**Günlükte.** En yeni gün üsttedir. 10 gün, hafta ya da ay görünür, **Önceki günleri göster** aşağıya devam eder. Oklar ve klavyede `←` `→` dönemi kaydırır, tarihe basınca istenen güne gidilir.

| Eylem | Sonuç |
|---|---|
| **Çalışma ekle**, süreyi yaz, `Tab`, adı yaz, `Enter` | Satır eklenir, sıradaki iş için form açık kalır. Yalnız ad zorunludur, süreyi hatırlamıyorsan doğrudan adı yaz. Proje, görev, GitLab işi ve not da eklenebilir. Görev ya da GitLab işi oluşmaz. |
| Süreye bas, klavyede seçiliyken rakam yaz | Yerinde değişir. `Enter` kaydeder, `Esc` vazgeçer. Okunamayan süre kaydedilmez, nedeni yazar. |
| İşin adına bas | Ad, süre, gün, proje, görev, GitLab işi ve not düzeltilir. Görevin kendi adı değişmez. |
| Saatlere bas | Giriş, çıkış ve mola yazılır, gün izinli ya da tatil yapılır. Net mesai ile yazılan işlerin farkı “3 sa eksik” gibi görünür. |
| Kutuyu işaretle | “GitLab’a girdim” demektir. Görevi, GitLab’daki işi ve sunucuyu değiştirmez. Süre sonradan değişirse satır eskisini, yenisini ve farkı yazar, GitLab’ı kontrol etmeni ister. |
| **GitLab’a girilecekler** | Yalnız işaretlenmemiş ve süresi değişmiş satırlar kalır. Günlerin toplamı değişmez. |
| **Dışa aktar** | Hafta, ay, seçilen aralık ya da bütün kayıtlar düz Markdown olur ([örnek](../app/test/core/calisma-ornek.md)). Pano ve dosya, önizleme kısaltılmış olsa da dönemin tamamını alır. Obsidian’daki nota kendiliğinden dokunulmaz. |
| **İstatistikler** | Kayıtlı süre ile net mesai, projeler, en çok zaman alan işler, GitLab’a girilecekler ve yılın yoğunluğu. Kayıtlara dönünce aynı gün ve kaydırma yeri gelir. |

### GitLab sekmesi

![Ekip planında kişilerin altında işlerin son gününe uzanan çubukları, kırmızı gecikenler ve sarı bugün çizgisi](Uygulama/ekip-plani.png)

Bağlı projenin açık ve tamamlanmamış işlerini gösterir, yalnız okur. Klavyede `5` ile açılır. İlk girişte **Ekip planı** ve **Bana özel** seçilidir. Buradaki hiçbir eylem Planım’ı, önerileri ve görevleri değiştirmez (K31).

**Ekip planı** kişileri alt alta dizer. Çubuk, işin açıldığı günden son gününe uzanır; yanında son tarih ve kalan gün yazar. Adı çubuğa sığmayan işin yanında S3 etiketi de görünür. Geciken iş kırmızıdır, son gününden bugüne kadarki kısmı taralıdır. Adın yanındaki `@`, kişinin atanmadığını, yalnız etiketlendiğini söyler. **Tüm işler** her işi tek satırda, ilgili herkesle birlikte listeler.

| Eylem | Sonuç |
|---|---|
| **Bana özel** | Yalnız kullanıcıya atanan ve onu etiketleyen işler kalır. Yeniden basınca önceki kişiler geri gelir. |
| **Kişiler** | Birden çok kişi seçilir, menü açık kalır. Seçilenlerden en az biriyle ilgili işler iki görünümde de kalır. |
| **Tarihsizleri göster** | Son tarihi olmayan işler kişinin altında “Son tarih yok” diye, listede en sonda görünür. Çubukları olmaz. Sayıları düğmede yazar. |
| **Filtreler** | Başlıkta ya da `#47` gibi numarada arama, GitLab etiketi ve yalnız gecikenler |
| Fare tekerleği, **−** ve **+** | Günlerin üstünde çizelge bir haftadan yarım yıla kadar yakınlaşır ve uzaklaşır, imlecin altındaki gün yerinde kalır. Kişilerin üstünde tekerlek sayfayı kaydırır. |
| Oklar, `←` `→`, **Bugün** ya da `B` | Çizelge bir hafta kayar, bugünün çevresine döner. `Shift` ile fare tekerleği, tutup yana çekmek ve alttaki çubuk da kaydırır. |
| Bir işin üzerine gel | Tam adı, tarihleri, kalan süresi, atananlar, etiketlenenler ve GitLab etiketleri küçük bir kutuda görünür. |
| Bir işe bas | Aynı bilgi açık kalan bir kutuya geçer. **GitLab’da aç** tarayıcıya gider, `Esc` kapatır. |
| Kişinin yanındaki ok | Kişinin işleri daralır, sayıları görünür kalır. |
| **Yenile** | GitLab’dan hemen okur. Son okumanın saati yanında yazar. |

![Üzerine gelinen işin tam adı, tarihleri, kişileri ve etiketleri; adı sığmayan işlerin yanında S3 etiketi](Uygulama/ekip-kutu.png)

Üstteki toplam her işi bir kez sayar. İki kişinin ortak işi ikisinin de satırında görünür, toplamda tek iştir. Kişinin yanındaki sayı kendi işleridir.

### Hatırlatma, Geçmiş ve Ayarlar

![Toplantıdan 10 dakika önce çıkan hatırlatma kartı](Uygulama/hatirlatma.png)

- **Hatırlatma.** Toplantıya 10 dakika kala ekranın sağ altında bir kart çıkar. **Tamam** kapatır, **5 dk sonra** erteler, başlığa tıklamak takvimi açar. Pencere kapalıyken uygulama saatin yanında bekler ve hatırlatmayı sürdürür. Süre, ses ve Windows bildirimi seçeneği Ayarlar’dadır.
- **Geçmiş.** Her işlem saatiyle listelenir. **Buraya dön** kayıtları o ana götürür, **Bir hafta önceye dön** aynı işi tek adımda yapar. İkisi de geri alınabilir.
- **Ayarlar.** Yazı boyutu ve görev listesinin boyu seçilir. Bekleyenler, görev listesindeki toplantılar, öneriler, Rocket.Chat, günlük özeti, işlemci çizimi ve Kaldığın yer kartları kapatılabilir. Yedek, örnek veriler, GitLab, Rocket.Chat ve yapay zekâ bağlantıları da buradadır. GitLab ve Rocket.Chat’in nasıl bağlanacağı orada adım adım yazar.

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
| S09 | Toplantı ekle, ilgili proje ve gün akışını kontrol et | Aynı toplantı takvimde ve seçili günün akışında doğru saatte görünür. |
| S10 | 1024, 736 ve 375 px genişliklerde planı kontrol et | Görev, gün, takvim ve proje özetleri erişilebilir kalır. Dar görünümde simgelerin erişilebilir adları korunur. |
| S11 | Motor ECU, Sensör Kartı ve Batarya işlerine sırayla geç, sonra odağı bırak | Odak mercan, camgöbeği ve altın sarısı olur. Menü, Hızlı ekle, seçili gün ve öbür kartlar değişmez. Bırakınca odak kartı kalkar. |
| S24 | Günü ya da son günü geçmiş işlerle Planım’ı aç, birini bugüne al, birinin gününü kaldır | Hepsi Bugün’ün üstünde, kaç gün geciktiğiyle durur. İkisi de gecikenlerden çıkar. Geri alınca iş eski yerine döner. |

## Çalışma Günlüğü’nün kabul kontrolü

[On günlük örnek günlükle](../app/test/core/calisma-ornek.ts), 23 Aralık 2026 akşamında denenir. Pencerede: [gunluk](../app/test/e2e/gunluk.test.ts), [gunluk-ekran](../app/test/e2e/gunluk-ekran.test.ts), [gunluk-aktar](../app/test/e2e/gunluk-aktar.test.ts) ve [gunluk-gezinme](../app/test/e2e/gunluk-gezinme.test.ts). Kurallar ve veritabanı: [core](../app/test/core/calisma.test.ts) ve [main](../app/test/main/calisma.test.ts).

| No | Deneme | Beklenen sonuç |
|---|---|---|
| S12 | Formu aç, bir şey yazıp vazgeç | Form kapanır, kayıtlar aynı kalır. Görevin adı yine odağı açar. |
| S13 | Görevi süresiyle bitir, geri al, yinele | Günlüğe tek satır düşer, kutusu boştur. Görev ve satır hep birlikte değişir. |
| S14 | Bir görevi **Sadece bitir** ile, başka birini süresiz bitir | İlki günlüğe yazılmaz, ikincisi süresini bekleyen bir satır olur. |
| S15 | Açık göreve aynı gün iki kez, ertesi gün bir kez süre yaz | İki satır olur, aynı günün süresi güncellenir. Görev açık kalır. |
| S16 | Geçmiş günleri topluca doldur, programı kapatıp aç | İşin adı yeter, görev ya da GitLab işi oluşmaz. Yazılanlar durur. |
| S17 | Mesaisiz, izinli, tatil ve uzun mesaili günler | İpucu saatler toplama girmez. İzinli ve tatil günü eksik çıkarmaz. Mola netten düşer. |
| S18 | İşaretlenen satırın süresini artır, **GitLab’a girilecekler**’i süz | Satır farkı yazar ve yeniden bakılmasını ister, bekleyen süreye katılmaz. |
| S19 | Aynı GitLab işine iki gün süre yaz | Her günün süresi ve işareti kendisinindir. |
| S20 | On günü panoya ve dosyaya aktar | İkisi de [beklenen metinle](../app/test/core/calisma-ornek.md) aynıdır. |
| S21 | On günün istatistiklerine bak | Toplamlar günlüktekilerle aynıdır. Mesaisi bilinmeyen gün net mesaiyle karşılaştırılmaz. |
| S22 | Yılbaşını içeren haftayı, ayı ve tek günü aktar, sonra kaydetmekten vazgeç | Gün eksilmez, satır yinelenmez, Türkçe harfler durur. Vazgeçince dosya oluşmaz. |
| S23 | Görevi yeniden aç ve sil, geçmişte bir ana dön, yedeği yükle, 1.2.0 ve 1.3.0’ın veritabanını yükselt | Yazılmış süreler durur. Eski görevlerden kayıt üretilmez. |

## GitLab sekmesinin kabul kontrolü

[Dört kişilik örnek projeyle](../app/test/ekip-ornek.ts), 23 Aralık 2026 sabahında, sahte sunucuya bağlı gerçek pencerede denenir: [ekip](../app/test/e2e/ekip.test.ts), [ekip-ayrilik](../app/test/e2e/ekip-ayrilik.test.ts) ve [ekip-durumlar](../app/test/e2e/ekip-durumlar.test.ts). Kurallar: [ekip](../app/test/core/ekip.test.ts) ve [ekip-cizim](../app/test/core/ekip-cizim.test.ts). Okuma: [main](../app/test/main/ekip.test.ts).

| No | Deneme | Beklenen sonuç |
|---|---|---|
| S25 | Sekmeyi ilk kez aç, sonra **Bana özel**’i kapat | Önce 6 iş ve 1 geciken. Sonra dört kişi ile Atanmamış, 10 farklı iş, 16 çubuk ve 2 geciken. |
| S26 | İki kişi seç, **Bana özel**’i açıp kapat, **Tüm işler**’e geç | 7 farklı iş, 9 çubuk. Aynı iki kişi geri gelir ve listede de seçili kalır. |
| S27 | Kapalı, tamamlanmış ve tarihsiz işlere bak | İlk ikisi hiçbir filtreyle görünmez. Tarihsizler istenince, listede en sonda görünür. |
| S28 | Başkalarının işlerinde gezin, birini aç, yenile, programı yeniden aç ve Planım’a dön | Öneriler, geçilenler, sayılar, görevler ve iş seçiciler öncekiyle aynıdır. Aynı adlı yerel görev başkasının işine bağlanmaz. |
| S29 | Bir işi GitLab’da başkasına devret | Ekip yenilenince Bana özel’den, kişisel okumadan sonra önerilerden düşer. İş yeni sahibinde, önceden eklenen görev Planım’da kalır. |
| S30 | Hiç işi olmayan bir hesapla, başkalarının 120 işi olan projeye bağlan | Ekipte 120, Bana özel’de ve önerilerde 0 iş. Yeniden açınca da böyledir. |
| S31 | Sunucuyu kapat, izni kaldır, bağlantıyı kes, başka hesapla bağlan | Kesintide son bilgi saatiyle durur. Öbürlerinde ekip bilgisi ve fotoğraflar silinir, yeni hesaba geçmez. |
| S32 | Gece yarısını geçir, tepsiden dön, yazıyı büyüt, pencereyi daralt | Kalan günler kendiliğinden değişir. Seçimler ve kaydırma yeri durur, kişi ve iş adları okunur. |
| S33 | Bugünün üstünde tekerleği çevir, çizelgeyi bir işin üstünden tutup çek | Bugün imlecin altında kalır, geri çevrilince aynı aralığa dönülür. Çizelge kayar, iş değişmez, ayrıntısı açılmaz. |
| S34 | Uzun adlı bir işe bütün ölçeklerde bak, üzerine gel | Ad hiçbir ölçekte çubuktan taşmaz, yanında S3 etiketi yazar. Kutuda tam adı ve ayrıntısı görünür, pencerenin kenarlarında da içeride kalır. |

## Uygulamada ayrıca doğrulananlar

| Kontrol | Sonuç |
|---|---|
| Ağsız açılış | Uygulama ağdan hiçbir şey yüklemez. Bağlantılar kapalıyken dışarıya istek çıkmadı. |
| 10 dakika önce tek bildirim | Pencere kapalıyken, gerçek saatle denendi. Uyarı dakikasında bir kez geldi. |
| Kapanıp açılınca kalıcılık | Süreç zorla sonlandırıldıktan sonra da son kayıt yerindeydi. |
| Çok günlük odak | Gün ve hafta değişince odak ve adımlar korunur. |
| GitLab’a ve Rocket.Chat’e yazılmaması | Sahte sunucularda yalnız GET istekleri görüldü. GitLab’dan alınan iş burada bitirilince, değiştirilince ve silinince hiç istek çıkmadı. Günlükte süre yazılınca, kutu işaretlenince ve satır bir işe bağlanınca da çıkmadı. GitLab sekmesinden çıkan isteklerin hepsi GET’ti. |
| Ekibin önerilere karışmaması | S28–S30 dışında denemelerin kendisi de sınandı. Kodun bir kopyasında ekip bilgisi bilerek önerilere bağlandı, atama denetimi kaldırıldı, eski hesabın cevabı kabul edildi. Her birinde en az bir deneme düştü. Gerçek sunucuyla henüz denenmedi. |
| Onaysız iş oluşmaması | GitLab’dan, yapay zekâdan ve nottan gelenler yalnız öneri olur. Gerçek modelle henüz denenmedi. |
| Rocket.Chat mesajının gelmesi | Sahte sunucuda denendi: okunan, silinmiş ve erişilemeyen mesaj, yanlış anahtar, ulaşılamayan sunucu. Gerçek sunucuyla henüz denenmedi. |
| Üstüne kurarak güncelleme | 1.3.1, 1.3.0 açıkken üstüne kuruldu, sonra bir kez daha kuruldu. Kayıtlar, ayarlar ve GitLab anahtarı aynen durdu, eski sürümden dosya kalmadı. Kaldırınca da kayıtlar yerindeydi. |
