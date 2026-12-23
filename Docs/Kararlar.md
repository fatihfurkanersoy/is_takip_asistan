# Asistan karar kaydı

[Başlangıç](README.md) · 24 Aralık 2026

**Karar** kullanıcı tarafından belirtilen ya da seçilen yönü ifade eder. **Taslak** beğenilen örnekteki davranıştır. **Uygulanan cevaplar**, kullanıcının “kendin karar ver” demesi üzerine Claude’un seçtiği ve uygulamada çalışan davranıştır. Kullanıcı beğenmezse değişir. **Açık** maddeler için henüz seçim yapılmadı.

## Kararlar

| Kimlik | Karar | Neden ve tasarıma etkisi |
|---|---|---|
| K01 | Çalışma adı **Asistan**. | Ürün adı, başlık, erişilebilir etiketler ve yeni dokümanlar bu adı kullanır. |
| K02 | Uygulama tek kişilik ve çevrimdışı çalışacak. | İş ve ev projeleri aynı yöntemle izlenebilmeli. Yerel kullanım için hesap, sunucu veya şirket ağı gerekmemeli. |
| K03 | Ana ekranın kapsamı **hafta**, seçili gün ilk bakıştaki ayrıntıdır. | Öncelikler gün içinde değişir. Bugünkü işler, haftanın diğer işleri, bekleyenler, toplantılar ve proje özeti kolayca bulunur. |
| K04 | Odak isteğe bağlıdır. | Tüm gün test, birkaç dakikada bir iş değişimi ve aynı konuya iki üç gün ayırma eşit derecede geçerli. Güne başlarken zorunlu odak seçtirilmez. |
| K05 | Proje bazında son durum ve iş kırılımları tutulur. | Her proje için kısa bir “Kaldığın yer” özeti görünür. Bir işi alt başlıklara ve işaretlenebilir adımlara ayırmak mümkün olmalı. |
| K06 | Yerleşik takvim, elle toplantı girişi ve toplantıdan **10 dakika önce** bildirim gerekli. | Çevrimdışı Windows bilgisayarında da çalışmalı. Google Takvim ve Outlook bağlantısı beklenmiyor. |
| K07 | Güncel görsel yön haftalık taslaktaki koyu tema, **çelik mavisi** genel vurgu ve proje renkleridir. **Odak ve projenin kendi sayfası, projenin renginde görünür.** | Üst çubuk da odak da yeşilken odak öne çıkmıyordu. Artık menü, Hızlı ekle, seçili gün ve saat çizgisi hep aynı kalır, büyük alanda projenin rengini yalnız odak ve projenin içi alır. Motor ECU’nun eski yeşili beğenilmedi, örnekte mercan oldu. Bilgi az metinle, tek bakışta anlaşılmalı. İleride isteğe bağlı özellikler kapatılabilmeli. Takvim temel işlevdir. |
| K08 | GitLab ve Rocket.Chat bağlantıları yalnız okur. | Ekip işleri, depolar ve wiki ortak alanlardır. Kişisel planlama ve yerel tamamlama GitLab’ı değiştirmez, Rocket.Chat’e mesaj gitmez. |
| K09 | Kişisel kayıtlar yereldir. Elle giriş doğrudan kullanılabilmeli. | Ortak wiki ile kişisel proje hafızası ayrı tutulur. Kullanıcı aynı bilgiyi farklı ekranlara tekrar girmek istemiyor. |
| K10 | Yapay zekâ yardımcı olabilir. Kullanıcınınki şirketin sunucusunda çalışıyor. Öneriler kısa olmalı. Yapay zekânın iş eklemesi kullanıcı onayına bağlı. | Uygulama yapay zekâ olmadan çalışmalı. Uzun açıklamalar ve habersiz değişiklikler kullanıcıya ek takip yükü getirir. |
| K11 | Teknoloji seçimi ve geliştirme Claude’da. Seçim: Electron, Svelte 5, TypeScript, SQLite. | Önce ortak değerlendirme düşünülmüştü. Kullanıcı 22 Aralık 2026’da seçimi ve uygulamanın tamamını Claude’a bıraktı. Gerekçe ve ölçümler [teknoloji kaydında](Teknoloji.md). |
| K12 | Kod GitHub’da herkese açık, lisansı **GPL-3.0**. | Kullanıcı 22 Aralık 2026’da seçti. Herkes kullanıp değiştirebilir. Değiştirdiği sürümü dağıtan, kodunu da aynı lisansla açar. Metin [LICENSE](../LICENSE) dosyasında. |
| K13 | Program GitHub’ın [Releases](https://github.com/fatihfurkanersoy/is_takip_asistan/releases/latest) bölümünden indirilir. | Kullanıcı 22 Aralık 2026’da exe ve zip’in GitHub’dan inmesini istedi. GitHub, Git içinde 100 MB’tan büyük dosya kabul etmiyor, zip 136 MB. Sürüm etiketi gönderilince GitHub aynı kodu dener ve paketler. |
| K14 | Yazı büyütülebilmeli, içerik pencereyle birlikte sağa sola da genişlemeli. | Kullanıcı 1.1.0’ı 1920×1080 ve 2560×1440 ekranlarda küçük buldu, geniş pencerede içerik ortada kalıyordu. Yazı artık ekrana göre kendiliğinden büyür, Ayarlar’dan ya da `Ctrl` ve fare tekerleğiyle elle de seçilir. |
| K15 | Takvim 08:00–21:00 arasını iki saatlik çizgilerle gösterir. | Saat saat bölününce kısa toplantılar okunmuyordu. Altı ya da üstü boş olan kısa toplantı daha geniş görünür. |
| K16 | Proje simgelerinin başında motorlar ve işlemciler gelir. | Kullanıcı bu türden simgeler istedi. Benzer projeler yan yana dururken birbirinden ayrılabilmeli. |
| K17 | Toplantı görev listesinde de “toplantıya katılım” olarak bekler. Haftanın öbür toplantıları bugünden görünür. | Yarının toplantısını görmek için gün değiştirmek gerekiyordu. Toplantı tarihi ve konumuyla girilir. |
| K18 | Aynı başlığın görevleri her yerde bir bütündür. | Planım’da tek blokta durur ve birlikte taşınır, odakta projenin yanında başlık da yazar. Eskiden Planım’da ilgisiz işler gibi görünüyorlardı. |
| K19 | GitLab işi göreve ya da başlığa bağlanabilir, GitLab’dan alınan görev başlığa konabilir. | Bağ görev oluşturulurken de kurulur. Hangi adın hangi proje olduğu bir kez seçilir. |
| K20 | Rocket.Chat mesajını saklamak için bağlantısını yapıştırmak yeter. | Kimin ne zaman ne yazdığını elle kopyalamak ek işti. |
| K21 | Toplantıda konuşulanlar ve proje notları projede durur, görevler oradan seçilir. | Yapay zekâ yalnız istenince çalışır, hangi işin ekleneceğini kullanıcı seçer (K10). |
| K22 | Görevler çoğalınca Kaldığın yer kartları aşağı kaymaz. | Listenin boyunu kullanıcı da seçebilir (A11). |
| K23 | Yeni sürüm eskisinin üstüne kurulur. Kayıtlar ve ayarlar durur, gerisi sıfırdan başlar. | Kullanıcı sık güncellemek istiyor. Verisini kaybetmekten çekinmemeli, eski sürümden kalan bir dosya da yenisini bozmamalı (A14). |
| K24 | Görevi bitirirken harcanan süre ve çalışılan gün de yazılır, iş **Çalışma Günlüğü**’nde o günün altında görünür. | Kullanıcı aynı işi Planım’a, Obsidian’a ve GitLab’a ayrı ayrı yazıyordu. Günler sonra topluca giriş, plansız iş ve süresi hatırlanmayan iş de hızlı yazılabilmeli. Görünümü önerilen düzenlerden kullanıcı seçti. |
| K25 | Günlükteki kutu “Bu çalışmayı GitLab’a girdim” demektir ve elle işaretlenir. | Süre GitLab’a gönderilmez, oradan da okunmaz (K08). Günlük; proje, iş numarası ve bağlantı olmadan da tam çalışır. |
| K26 | Günlük, istenince düz Markdown olarak panoya ya da dosyaya aktarılır. | Kullanıcı kendi Obsidian notuna yapıştırıyor. Haftaların ve projelerin kendiliğinden yazılan kopyasından ayrıdır (A07). |
| K27 | İstatistikler yalnız günlüğün içinden açılır. Toplantıya katılmak tek başına çalışma sayılmaz. | Günlükte önce hızlı giriş ve eksikleri tamamlama durmalı. |
| K28 | Planlanan günü geçen iş haftanın diğer işlerine karışmaz, Bugün’ün üstünde **Gecikenler**’de durur. Tarihinin yanında kırmızıyla “2 gün gecikti” gibi yazar. | Geciken iş, haftanın sıradan işleri arasında fark edilmiyordu (A23). |
| K29 | Günlükte süre, işin adının solundadır. | Kullanıcı kendi notunda önce süreyi yazmaya alışkın. |
| K30 | [GitLab sekmesi](Akislar.md#gitlab-sekmesi) için onaylanan tasarım, Ekip planı ve Tüm işler görünümlerini tek yerde toplar. Bana özel, kişi filtresinin kısayoludur. | Kişisel ekranlar sade kalır. Salt okunur takvimde yalnız açık ve tamamlanmamış işler görünür. Son tarihi olmayanlar istenirse açılır. 1.5.0 ile geldi. |
| K31 | Kişiye atanmayan ve geçerli bir `@kullanıcıadı` ile o kişiyi etiketlemeyen GitLab işi, o kişinin Planım önerilerine giremez. | Ekipte bir işi incelemek, başka kişileri seçmek ve ekip verisini yenilemek kişisel öneri üretmez. Bana özel hem doğrudan atamaları hem de geçerli etiketlemeleri kapsar. |
| K32 | GitLab işi, atandığı kişilerin ve `@kullanıcıadı` ile anılanların işidir. Etiket başlıkta, açıklamada ya da kullanıcı yorumunda aranır. | Ekipte görev dağılımı açıklamaya “@ahmet proje çalışanı” gibi satırlarla da yazılıyor. Kişi hem atanmış hem anılmışsa bir kez görünür, atama önce gelir. |
| K33 | Kapalı iş ve açıklamasındaki `Tamamlanan Kısım` satırının son yüzdesi 100 olan iş GitLab sekmesine girmez. | İş GitLab’da açık kalsa da bitmiş olabiliyor. Tek başına “done”, metindeki başka bir %100 ya da biten yerel görev bir işi gizlemez. |
| K34 | Ekip planında çubuk, işin açıldığı günden son gününe uzanır. Yazan süre son tarihe kalan takvim günüdür. | Kimin hangi işi yaptığı ve kaç günü kaldığı bir bakışta görünmeli. Son tarih yalnız işin kendi alanından gelir, onun yerine milestone tarihi ya da harcanan süre konmaz. |

## Taslağın gösterdiği ayrıntılar

| Kimlik | Mevcut tercih | Açıklama |
|---|---|---|
| T01 | Üst çubukta Planım, Projeler, Takvim, arama ve Hızlı ekle | Uygulamada Takvim’den sonra Çalışma Günlüğü ve GitLab gelir (K24, K30). Başlangıç ekranı Planım. Proje kartları açılışın altında. |
| T02 | Haftalık işin günü boş kalabilir. | Bir işi güne almak, gününü kaldırmak ve günü topluca boşaltmak teslimi değiştirmez. |
| T03 | Bir anda en fazla bir açık odak gösterilir. | Hafta planına dönmek odağı korur, odak kartı proje renginde listenin üstünde durur. İş değiştirmek başka işe geçirir. Adımlar ve kaydedilen notlar her işte kalır. |
| T04 | Bekleyenler tüm haftalarda erişilebilir. | Yanıt bekleyen konu, ilgili proje ve bekleme süresi birlikte gösterilir. |
| T05 | Yapılan işlem hemen geri alınabilir. | Uygulamada geri alma çok adımlıdır, Geçmiş ekranı bir yıl geriye gider (A07). |
| T06 | Proje fotoğrafı yerine renkli simge ve kısa son durum kullanılır. | Taslaktaki altı proje ve tarihler örnektir. Uygulamada proje sayısı sınırsızdır, Planım en son dokunulan sekizini gösterir. On gün dokunulmayan projenin tarihi uyarı rengine döner. Yeni projeye henüz kullanılmayan bir renk ve simge önerilir. |

## Uygulanan cevaplar

| Kimlik | Konu | Davranış | Neden |
|---|---|---|---|
| A01 | Haftası biten açık iş | Bu haftanın listesinde kendiliğinden görünür. Günü yoksa altında “Geçen haftadan” ya da “3 haftadır” yazar, günü varsa gecikenlerdedir (K28). Kaydı değişmez. | Kullanıcı elle taşımak istemiyor. İlk planlandığı hafta kayıtta kaldığı için ne zamandır beklediği de görünür. |
| A02 | Görev notu ile proje özeti | Proje kartı kullanıcının o projedeki en yeni izini gösterir: proje notu, görev notu, işaretlenen adım ya da biten iş. GitLab ve yapay zekâ bilgisi ayrı satırda, simgesiyle durur. | Aynı bilgi iki yere yazılmaz. Kullanıcının cümlesinin yerine başka metin geçmez. |
| A03 | Odak ve tamamlama | Alt adımlar açıkken de iş bitirilir, adımlar olduğu gibi kalır. Odak, gün ve hafta değişse de durur. | Bir iş iki üç gün sürebilir (K04). |
| A04 | Takvim | Hafta içi her gün, haftalık, iki haftalık ve aylık tekrar. Değişiklik yalnız o güne ya da hepsine uygulanır. Hafta ve ay görünümü var. Konum takvimde ve hatırlatmada da yazar. Haftada mesai dışı bir toplantı varsa saatler ona kadar uzar. Büyüyen kısa toplantının gerçek süresini solundaki çizgi gösterir. Pencere kapanınca uygulama tepside bekler ve hatırlatır. Uykudan dönünce kalan süreyi ya da başladığını söyler, biten toplantı için uyarmaz. | Toplantı kaçırmamak için pencerenin açık kalması gerekmemeli (K06). |
| A05 | Hızlı kayıt | Proje boş kalabilir, iş “Projesiz” görünür. “yarın 14:00 Batarya toplantısı 45 dk @Toplantı odası” ya da “raporu cumaya kadar yaz” gibi bir satır alanları kendisi doldurur. Proje, gün, saat, konum ve GitLab işi ayrı renklerle işaretlenir. Son gün elle de girilir. | Kayıt birkaç saniye sürmeli, seçim zorlamamalı. |
| A06 | GitLab ile yerel durum ayrışırsa | Yerelde biten iş bitmiş kalır. GitLab’da kapatılan ya da birleştirilen işin satırında “bitti mi?” diye sorulur, **Bitir** denince süre de yazılabilir. | GitLab’a yazılmaz (K08), yerelde de habersiz değişiklik olmaz (K10). |
| A07 | Yerel veri ve geçmiş | Tek bir SQLite dosyası. Her işlem geçmişe yazılır, son bir yıldaki herhangi bir ana dönülür. Her gün yedek alınır, son 30’u saklanır. İstenirse haftalar ve projeler Markdown olarak bir klasöre kopyalanır. | Bir hafta önceki hâle dönmek istendi. Markdown tek yönlüdür, iki yönlü eşitleme çakışma çıkarır. |
| A08 | İsteğe bağlı bağlantılar | GitLab, Rocket.Chat ve yapay zekâ kapalı gelir. Rocket.Chat bağlanınca yapıştırılan bağlantının metni, göndereni ve tarihi sunucudan okunur, bağlı değilken mesaj elle yazılır. Okunan metin sonradan silinse de burada kalır. Yapay zekâ yalnız Asistan’daki kayıtları okur ve yalnız kullanıcının yazdığı sunucuya bağlanır: bu bilgisayar, yerel ağ ya da şirketin sunucusu. Ekibin wiki’si projeye adresiyle bağlanır, sayfaları tarayıcıda açılır. | Uygulama bunlar olmadan tam çalışmalı. |
| A09 | Önerilerin yeri | GitLab ve yapay zekâ önerileri ayrı ekranda değil, haftanın işlerinin altında çıkar. En son değişen iş önce gelir ve en çok üçü görünür, kalanı tek düğmeyle açılır. 30 gündür dokunulmayanlar “eski öneri” olarak ayrı durur. Eklenmeden göreve dönüşmez. Geçilen öneri ve silinen görevin GitLab işi silinmez, “geçilen öneriler” altında bekler. Hepsi tek düğmeyle gizlenip geri getirilir. | Ek takip yeri açılmamalı. 1.1.0 eski işleri öne çıkarıyordu, 1.2.0’da geçilen öneriye dönülemiyordu. |
| A10 | Rafa kaldırma | Biten ya da duran proje rafa kalkar. İşleri plandan çekilir, kayıtları durur. Toplantıları takvimde kalır. | Silmeden sadeleşmek gerekir. Takvimden sessizce toplantı düşmemeli. |
| A11 | Görev listesinin boyu | Liste, altındaki kartlar ekranda kalacak kadar yer kaplar, fazlası kendi içinde kayar ve “3 iş daha” gibi yazar. Sağdaki toplantılar da öyledir. Ayarlar’da görünen iş sayısı elle yazılabilir ya da sınır kaldırılabilir. | Kullanıcı kaydırma ya da sayfa önermişti. Sayfa sayfa bölününce işi başka sayfaya sürüklemek ve haftayı bir bakışta görmek zorlaşırdı. |
| A12 | Nottan görev | Adaylar notun satırlarından ya da yapay zekâdan gelir. Yapay zekânın önerdiği işin yanında dayandığı satır durur, notta karşılığı olmayan iş gösterilmez. Satırda bir gün yazıyorsa son gün olur. | Uydurulan iş, unutulan iş kadar zararlıdır (K10). |
| A13 | Başlığa bağlı GitLab işi | Altındaki görevler o işin parçası sayılır, iş ayrıca önerilmez. | Büyük bir iş ekipte tek kayıt, kullanıcıda birkaç adımdır. |
| A14 | Güncelleme | Yeni sürüm ilk açılışta önce kayıtları yedekler, sonra önbelleği, pencerenin yerini ve hata günlüğünü siler. Bağlantı anahtarları durur. Aynı sürüm yeniden kurulunca ve taşınabilir sürümde de böyledir. | Bir güncelleme sorun çıkarırsa önceki hâle dönülebilmeli. Pencerenin yeri saklandığı için bir görüntü sorunu yeniden açınca da sürüyordu. |
| A15 | Tepside beklerken bellek | Pencere beş dakika gizli kalınca arayüz bellekten bırakılır, tepsi ve hatırlatmalar sürer. Açılınca aynı ekran, gün ve kaydırma yeri gelir. Açık form, yazılmakta olan metin, proje sayfasında açılmış bir liste, Ayarlar ya da Geçmiş varsa pencere bırakılmaz, eskisi gibi gizli bekler. | Kullanıcı tepside boşuna yer tutulmasını istemiyor. Yarım kalan yazı kaybolacaksa bellek kazancı buna değmez. Kısa aralarda pencere anında gelmeli. |
| A16 | Görevin halkası | Halka görevi hemen bitirmez, altında çalışma tarihi ve süre açılır. **Bitir ve kaydet** ikisini tek işlemde yazar, birlikte geri alınır. **Sadece bitir** günlüğe dokunmaz. Saat simgesi görevi bitirmeden süre yazar. Son on gün listeden, daha eskisi takvimden seçilir, gelecek gün seçilemez. Günün toplamı kaydetmeden önce sağda görünür, bu özet Ayarlar’dan kapatılabilir. | Yanlış basınca görev bitmemeli. Kayıt çoğu zaman birkaç gün sonra topluca yazılıyor. |
| A17 | Süre | Tam dakikadır. `2`, `2,5`, `1:25`, `45 dk` ve `3 sa 15 dk` okunur. “2.30” iki türlü okunabildiği için kabul edilmez, nedeni yazar. Boş süre “bilinmiyor” demektir, hiçbir yerde sıfır sayılmaz. | Sessizce düzeltilen süre GitLab’a da yanlış girilirdi. |
| A18 | Günün kaydı | Bir görevin bir günde tek satırı olur, yazılan süre günün toplamıdır. Satır taşınınca o günde aynı görev varsa toplamak mı değiştirmek mi istendiği sorulur. Adı benzeyen serbest satırlar birleşmez. Görev, proje ya da toplantı silinse de satır ve süresi durur. | Plan değişince geçmişte harcanan süre değişmez. |
| A19 | Mesai | 06:00 ve 17:00 soluk ipucudur. 08:30 ve 18:30 basınca dolar. Kaydedilene kadar ikisi de sayılmaz. Mesaisi eksik günde fark hesaplanmaz. İzinli ve tatil günü eksik çıkarmaz, yazılmış saatler ve işler durur. Gece yarısını geçen mesainin kalanı ertesi güne yazılır. | Tahmin edilen mesai gerçek kayıt gibi görünmemeli. |
| A20 | GitLab kutusu | İşaretlenirken o anki süre de saklanır. Süre sonra değişirse satırda eskisi, yenisi ve farkı yazar, yeniden bakılması istenir. Bu satır bekleyen süreye katılmaz, ayrı sayılır. | Aynı saat GitLab’a iki kez girilmemeli. |
| A21 | Fazla mesai | Normal süre ve günler yazılmadıkça hesaplanmaz. Eksikler gün gün toplanır, bir günün fazlası öbürünün eksiğini kapatmaz. | Kullanıcının normal çalışma haftası henüz belli değil (B05). |
| A22 | Toplantının süresi | Satırdaki saat simgesi, panelindeki ya da sağ tıktaki **Günlüğe yaz** ile yazılır. Planlanan süre hazır gelir, düzeltilebilir. Tekrarlanan toplantının her günü bir kez yazılır. | Plan ile gerçekte geçen süre aynı olmayabilir (K27). |
| A23 | Gecikenler | Gecikme takvim günüyle sayılır, gece yarısında kendiliğinden artar. Günü olmayan işin son günü geçtiyse o da buradadır, sayı son günden başlar. Bugüne ya da ileri bir güne alınan iş çıkar. Günü kaldırılan da çıkar, son günü geçmişse kalır. Sırayı kullanıcı belirler, dışarıdan iş bırakılamaz. Çoksa ilk üç dört iş görünür, kalanı “3 geciken daha” ile açılır. Geçmiş bir gün seçilince o günün işi kendi gününde durur. | Son günü geçen işi aşağıda bırakmak listenin adıyla çelişirdi. Bugünün işleri de gecikenlerin altında kaybolmamalı. |
| A24 | Öneriler ile ekip bilgisi | Ayrı isteklerle okunur, ayrı yerlerde durur. Öneri yalnız kullanıcıya atanmış işten doğar; atananlar, sunucunun cevabında bir kez daha denetlenir. Yalnız `@` ile anılan iş **Bana özel**’de görünür, öneri olmaz. Ekip okuması görev, öneri ve geçmiş yazmaz, var olan öneriyi de kaldırmaz. | Başkasının tek bir işi bile önerilere karışmamalı (K31). Süzgeci yanlış uygulayan bir sunucu da bunu bozamamalı. |
| A25 | Ekibin okunma sıklığı | Okuma, sekme ilk açılınca başlar. Sekme açıkken beş dakikada bir, büyük projede en çok on beş dakikada bir yenilenir. **Yenile** beklemez. Kişiler, filtreler, ölçek ve kaydırma sunucuya istek göndermez. Yorumlar yalnız yeni ve değişen işlerde okunur, okunamayanların sayısı yazar. | Yorumlar iş başına ayrı istek ister. Şirketin sunucusu boşuna yorulmamalı, eksik liste de tam gibi görünmemeli. |
| A26 | Kesinti ve hesap değişimi | Sunucuya ulaşılamazsa son bilgi, okunduğu saatle durur. Erişim izni kalkarsa, bağlantı kesilirse ya da sunucu, proje veya hesap değişirse ekip bilgisi ve fotoğraflar silinir. Başka hesaba geçilince önceki hesabın önerileri de silinir, görevler kalır. | Yeni hesap eskisinin gördüğünü görmemeli. |
| A27 | Ekipte kimler görünür? | Önce kullanıcı, sonra proje üyeleri ve iş atananlar. İşi olmayan üye kısa bir satırla durur. Engellenmiş hesap ve proje robotu, üstünde iş yoksa görünmez. Fotoğraf yalnız bağlı GitLab’dan, anahtar gönderilmeden alınır, yoksa baş harfler görünür. Kimlik doğrulanamazsa kimse “Ben” olmaz ve **Bana özel** boş kalır. | Ekipten ayrılanlar listeyi uzatmamalı, başka birinin işleri yanlışlıkla “benim” görünmemeli. |
| A28 | Çubuğun sığmadığı yer | Önce tarih, sonra kalan süre gider, işin adı kalır. Tamamı üstüne gelince ve ayrıntıda yazar. Çubuğu görünen günlerin dışında kalan iş kenarda adıyla durur, basınca çizelge oraya kayar. | Dar pencerede ve büyük yazıda işler adsız kalıyordu. |
| A29 | GitLab sekmesinin hatırladıkları | Görünüm, kişiler, ölçek ve tarihsizler program kapanınca da durur; sunucu, proje ve hesap başına ayrıdır. Arama, etiket ve geciken filtresi program kapanınca kalkar, çizelge bugünün çevresinde açılır. Sekme değişince ve tepsiden dönünce hepsi yerindedir. | Unutulan bir filtre işleri günlerce gizleyebilirdi. |

## Açık konular

| Sıra | Konu | Kararı somutlaştıran soru |
|---|---|---|
| B01 | Gerçek GitLab | 1.1.0 gerçek sunucuya bağlandı ve işleri okudu. Öneriler gerçekten güncel mi, işlerin önündeki adlar 1.3.0’da projelerle doğru eşleşiyor mu? |
| B02 | Gerçek yapay zekâ sunucusu | 1.1.0 yerel ağ dışındaki adresi reddediyordu. 1.2.0 kabul ediyor ama yalnız sahte sunucuyla denendi. Bağlanıyor mu, modelin Türkçe tek cümlesi işe yarıyor mu, toplantı notundan doğru işleri çıkarıyor mu? |
| B03 | Diğer cihazlar | Android ve bilgisayarlar arası eşitleme isteniyor mu? İlk sürümde yok. |
| B04 | Gerçek Rocket.Chat sunucusu | 1.3.0 yalnız sahte sunucuyla denendi. Şirket kişisel anahtar oluşturmaya izin veriyor mu, yapıştırılan bağlantının metni geliyor mu? |
| B05 | Normal çalışma düzeni | Hafta hangi günler, günde kaç saat? Ayarlar’daki **Çalışma düzeni**’ne yazılınca istatistikler fazla mesaiyi de hesaplar. |
| B06 | Süreyi GitLab’a girmek | Kutuyu elle işaretlemek yetiyor mu, yoksa süreyi ileride Asistan mı girsin? İkincisi K08’i değiştirir. |
| B07 | Gerçek GitLab’da ekip | GitLab sekmesi yalnız sahte sunucuyla denendi. Şirketin sunucusunda üyeler, yorumlardaki etiketler ve fotoğraflar geliyor mu, ilk okuma ne kadar sürüyor, `Tamamlanan Kısım` satırı ekibin şablonunda doğru okunuyor mu? |

## Yön değişiklikleri

- İlk araştırmada hazır araçlar ve Markdown ağırlıklı seçenekler incelendi. Son görüşmelerde temel ihtiyaç, projeler arasında geçerken sonraki adımı hatırlamak olarak netleşti.
- İki açılış alternatifi arasından gün odaklı düzen seçildi. Büyük tek görev alanı haftalık listeye dönüştü. Tek iş görünümü, kullanıcı işi seçtiğinde açılıyor.
- İlk görseldeki GitHub bağlantısının yerini kullanıcının iş akışındaki GitLab aldı. Önceki İzlek adı Asistan olarak değişti.
- [Eski araştırma raporundaki](../arsiv/reports/Sade%20proje%20g%C3%B6rev%20takip%20uygulamalar%C4%B1.md) Tauri ve React önerisi yerine Electron ve Svelte seçildi. Gerekçe [teknoloji kaydında](Teknoloji.md).
- 1.0.0’ın yeşil vurgusu 1.1.0’da çelik mavisine döndü, odak projenin rengini aldı (K07). Vurgu rengini hiç değiştirmemiş olan yeni tonu görür, başka renk seçmiş olanın seçimi durur.
- Görevin halkası 1.3.2’ye kadar görevi tek tıkla bitiriyordu. 1.4.0’da önce süreyi soruyor (A16).
- Günü geçen iş 1.4.0’a kadar “Haftanın diğer işleri”ndeydi, önceki haftalardan kalanın günü ekranda görünmüyordu. 1.4.1’de Gecikenler’e ayrıldı (K28).
- Uygulamaya GPT başlamıştı. Kullanıcı işi Claude’a verdi, kod baştan yazıldı. GPT’nin başlangıcı Git geçmişinde `0981ba0` kaydında duruyor.
