# Asistan tasarım rehberi

[Başlangıç](../README.md) · [Çevrimdışı taslak](Asistan.html) · [Okunabilir kaynak](Kaynak/asistan.html)

**Hangi ekranın görünümü nereden gelir?** Sonra onaylanan düzen ilk taslağın yerine geçer. Taslağa bakıp güncel bir ekranı eski hâline çevirme.

| Ekran | Geçerli görünüm |
|---|---|
| Planım, Çalışma Günlüğü, Takvim | [1.8.0’da ve sonrasında onaylanan düzen](#planım-günlük-ve-takvim), günlüğün [kartları](#çalışma-günlüğü) (K57, K62) |
| Projeler, proje sayfası, Odak, Hızlı ekle | İlk taslak ve [uygulamadaki farkları](#uygulamada-farklı-olanlar) |
| GitLab | [Ayrı onaylanan tasarım](#gitlab-sekmesi) (K30) |
| Chat | [Chat ekranı](Chat.md) (K81) |
| Renkler, yazı tipleri, simgeler, dar pencere | Bu sayfa. Tema ve yazı tipi K60 |

Rehberin geri kalanı 22 Aralık 2026 tarihli haftalık taslağın görünümünü yeniden üretmek içindir. Ölçüler ve renkler kaynak dosyadan alınmıştır. Uygulamanın temel stili [aynı kaynaktan üretilir](../../app/scripts/tasarim.ts), yalnız taslakta olmayan parçalar [app.css](../../app/src/ui/app.css) içindedir. Taslaktaki altı proje örnektir, uygulamanın kendi örneğinde dördü vardır.

## Ekran dizini

**Chat sekmesi** · [Sekiz projeli görünüm, kaynak mesajlar, arama ve Özelleştir](Chat.md) · [Örnek veri](Chat-ornek.json) · [Onaylanan taslağın kaynağı](Kaynak/chat-gun-ozeti.html)

| Görüntü | Nasıl açılır? | Görselin anlattığı |
|---|---|---|
| [Planım](Ekranlar/plan.png) | İlk açılış | Haftanın tamamı, günün toplantıları ve kısa proje özetleri |
| [Bekleyenler](Ekranlar/bekleyenler.png) | Planım → Bekleyenler | Konu, bağlı proje ve ne zamandır beklendiği |
| [Odak](Ekranlar/odak.png) | 40 A koruma testini yap | Batarya’nın renginde bir iş: kaldığı yer, alt başlıkları ve diğer işlere geçiş |
| [Odak kartı](Ekranlar/odak-hafta.png) | Eda ile şemayı incele → Hafta planı | Hafta planına dönünce listenin üstünde duran odak, Sensör Kartı’nın renginde |
| [Projeler](Ekranlar/projeler.png) | Üst menü → Projeler | Projeler arasında son durum ve sıradaki adım karşılaştırması |
| [Proje ayrıntısı](Ekranlar/motor-ecu.png) | Motor ECU kartı | Başlıklar, görevler, toplantı ve bağlı bilgiler |
| [Takvim](Ekranlar/takvim.png) | Üst menü → Takvim | Yedi günlük toplantı ızgarası ve ayrı teslim listesi |
| [Hızlı ekle](Ekranlar/hizli-ekle.png) | Üst çubuk → Hızlı ekle | Görev, toplantı veya bekleyen kaydı için kısa form |
| [Dar görünüm](Ekranlar/dar.png) | Panel genişliğini 375 piksele indir | Dikey okuma düzeni ve kısa eylemler |

## Tasarımın mantığı

![Asistan haftalık görünüm](Ekranlar/plan.png)

1. **Sabit gezinme sırası.** Asistan işareti ve adı solda, ardından Planım, Projeler, Takvim gelir. Arama ile Hızlı ekle sağda kalır. Seçili bölümün altında 2 px çelik mavisi çizgi bulunur.
2. **Sol panel işi, sağ panel zamanı gösterir.** Sol tarafta seçili güne ayrılan işler ile haftanın diğer işleri gruplanır. Sağdaki toplantılar kronolojiktir. Soldaki öncelik değişikliği toplantı saatini etkilemez.
3. **Göz önce eylemi bulur.** Satırın solunda tamamlama halkası ve kısa iş adı, yanında varsa alt adım sayısı vardır. Proje etiketi, güne taşıma ve odak seçimi sağda hizalıdır. Etikette projenin simgesi ve adı kendi rengiyle yazılır. Teslim günü ikincil satırda bayrakla görünür.
4. **Odak isteğe bağlı bir ayrıntıdır.** İş seçildiğinde sol panelin yerini iş ayrıntısı alır. Sağda takvim korunur, altına İş değiştir gelir. Tek işe geçiş diğer projeleri görünmez kılmaz.
5. **Odak projenin rengindedir.** Başlık alanı, işlemci, İşi bitir, adım sayacı ve hafta planındaki odak kartı işin projesinin rengini alır. Menü, Hızlı ekle, hafta başlığı, seçili gün ve saat çizgisi çelik mavisi kalır. Göz odağı bu farktan bulur. Odak yokken Planım’da proje renginde büyük bir alan olmaz. Uygulamada projenin kendi sayfası da projenin rengindedir.
6. **Kaldığın yer sayfanın tamamına yayılır.** Her kart proje simgesi, ad, son etkinlik ve bir cümlelik özet taşır. Daha uzun açıklamalar proje ayrıntısına aittir.

## Renkler

| Rol | Değer | Kullanım |
|---|---|---|
| Sayfa / üst çubuk / panel | `#0E1117` / `#12161E` / `#171C25` | Kademeli koyu zemin |
| Panel kenarı / iç ayraç | `#2A3240` / `#2C3440` | İnce yüzey ayrımı |
| Ana yazı / yardımcı yazı / zaman | `#EEF2FA` / `#B1BDCD` / `#9AA7B9` | Metin önceliği |
| Genel vurgu, çelik mavisi | `#7E9FD0` | Hafta başlığının ve proje ayrıntısının tonu, işlemci |
| Vurgunun açık tonları | `#9EB8DF` / `#BBCDE8` | Menü çizgisi, seçili gün, saat çizgisi ve bağlantılar / marka işareti ve Hızlı ekle. Düğme yazısı `#142238` |
| Odak | işin proje rengi | Odak başlığı, işlemci, İşi bitir, adım sayacı, odak kartı, seçili hedef. Düğme yazısı `#1F1A22` |
| Teslim / dikkat | `#DEB77F` / `#EFAA8B` | Bayraklı tarih / uzun süredir güncellenmeyen proje, silme |

| Örnek proje | Vurgu | Simge |
|---|---|---|
| Motor ECU | Mercan `#FF7B61` | Mikroişlemci |
| Batarya | Altın sarısı `#FFD052` | Pil |
| Telemetri | Mor `#AA8AFF` | Radyo anteni |
| Sensör Kartı | Camgöbeği `#41D9EE` | Dalga |
| Test Standı | Fuşya `#FC75D5` | Gösterge |
| Şarj Ünitesi | Fıstık yeşili `#94DC58` | Fiş |

Uygulamada proje rengi kullanıcının seçimidir. Seçicide bu altı tonun yanında `#4F8DFF` ve `#D9B896` da vardır. Yeni projeye henüz kullanılmayan renk ve simge önerilir. Hiçbir renk proje adına bağlı değildir. Projesiz işin rengi `#8A97A6` olur.

Proje rengi aynı projenin satırında, toplantısında, kartında ve odağında aynı kalır. Rengin yanında yazı veya simge bulunur. Etiket zemini panel rengine %9 proje rengi karıştırır. Toplantının solundaki renk şeridi 3 px genişliğindedir. Tamamlanan satırda dolu halka, onay işareti ve üstü çizilmiş metin birlikte görünür.

Tablodaki değerler koyu temanındır. Kaynaktaki `light-dark()` çiftlerinin ilk değeri açık temada, ikincisi koyuda geçerlidir. Tema Ayarlar’dan seçilir, ilk kurulum açık temayla başlar (K60). Açık temada proje renkleri yazıda koyulaşır, zeminde açılır.

## Boyutlar ve tipografi

| Öğe | Kaynaktaki ölçü |
|---|---|
| Üst çubuk | 67 px yükseklik, 34 × 30 px marka işareti, 22 px marka adı |
| İçerik | Dış boşluk 16–32 px, sütun arası 14–22 px, panel içi 15–23 px. 1024 px genişlikte yaklaşık 27 / 19 / 20 px |
| Haftalık görünüm | Sol ve sağ sütun oranı 1,8’e 1. Sağ panel en az 286 px. Proje ayrıntısında oran 1,62’ye 1. Proje kartları üçlü sıra |
| Yuvarlatma | Dış çerçeve 17 px, ana panel 15 px, proje kartı 13 px, düğme 8 px |
| Görev satırı | En az 45 px. Sütunlar 19 px, kalan alan, 108 px, 124 px. Aralık 8 px |
| İşaretler | Görev halkası 17 px, etiketteki proje simgesi 15 px, kart simgesi 34 px kutuda 20 px |
| Yazı ailesi | Inter → Segoe UI Variable Text → Segoe UI → sistem yazı tipi. Ağdan font indirilmez |
| Metin | Temel 14 px, satır yüksekliği 1,42. İş adı 13,5 px, ikincil bilgi 11–13 px. Saatlerde eş genişlikli rakamlar |
| Başlıklar | Hafta 22–28 px, odak 21–26 px, panel 17 px, günlük grup 14,5 px. Başlık ağırlıkları 600–650 |

### Pencere daralınca

Ölçüler kullanılabilir panel genişliğine bağlıdır. Dış tarayıcı penceresi aynı genişlikte olsa da çevre boşluğu bu değeri etkileyebilir.

- **940 px ve altı** haftalık oran 1,65’e 1 olur. 860 px altında Ctrl K etiketi gizlenir, arama simgesi görünür.
- **711–960 px** ve **480 px altı** İş değiştir’de proje adı işin üstüne geçer.
- **711–830 px** taşıma düğmeleri ok simgeleriyle gösterilir. Küçük ilerleme sayaçları görünür kalır.
- **710 px ve altı** görevlerin altında gün akışı yer alır. Haftalık takvim seçili günün listesine dönüşür.
- **630 px ve altı** gezinme ikinci satıra geçer. **600 px ve altı** proje kartları ikili sıra olur. **550 px ve altı** proje etiketi görev adının altında yer alır. **410 px ve altı** taşıma eylemleri kısalır.
- Sürüklenen her iş düğmeyle ve klavyeyle de taşınır. Dokunmatik ekran henüz denenmedi.

## Uygulamada farklı olanlar

![Uygulamada takvim: ayın hücrelerinde toplantılar ve teslimler, altında seçili gün ile iki ayın teslimleri](../Uygulama/takvim.png)

| Yer | Fark | Neden |
|---|---|---|
| Üst çubuk | 55 px yükseklik. Sağda pencere düğmelerine yer, aramanın solunda Ayarlar. Menüde altı bölüm olduğu için daralınca önce boşluklar azalır, 1220 px’te `Ctrl K` yazısı, 1160 px’te menü simgeleri gider, 1000 px ve altında menü ikinci satıra iner. | Taslak üç bölümlü bir sayfaydı, uygulama bir penceredir. |
| Vurgu rengi | Ayarlar’dan değişir. Odak rengi ondan etkilenmez. | Odağın rengi projeden gelir. |
| Kalabalık gün | Toplantılar sığmazsa günün akışı kendi içinde kayar, altındaki Issues ekranda kalır. | Taslak paneli 650 px’te kesiyordu, kutular alttaki kartların üstüne biniyordu. |
| Kaldığın yer | Kartlar sol sütunda ikişerli durur, her biri iki satırdır. | Sağ sütun Issues’a kaldı (K58). |
| Uzun proje adı | Etikette en çok iki satır | Komşu sütuna taşmamalı. |
| Klavye | Seçili düğmenin çevresinde çelik mavisi çizgi | Taslak bunu tarayıcıya bırakıyordu. |
| Takvim | Ayla açılır, Hafta / Ay seçimi vardır (A04). Haftada 08:00–21:00 arası iki saatlik çizgilerle tek ekranda, teslimler saatlerin üstünde. Kutunun soldaki çizgisi gerçek süre, kısa toplantı boş yere doğru büyür, şimdiki saatin çizgisi vardır. | Taslaktaki ızgara yalnız örnek saatleri gösteriyordu, kısa toplantılar okunmuyordu. |
| Tema ve yazı tipi | Açık ya da Koyu, DM Sans, Inter, Manrope, Source Sans 3 ya da **Mevcut**. Yazı tipleri programla gelir. | Kullanıcı seçti (K60). |
| Yazı ve genişlik | **Otomatik** seçilince yazı ekrana göre büyür: 1920×1080’de %125, 2560×1440’ta %165. İçerik pencerenin enine yayılır, yanlarda 13–20 px boşluk kalır, en çok 2100 px. | Taslağın sabit ölçüleri büyük ekranda küçük kalıyor, içerik ortada toplanıyordu. |
| Proje simgeleri | Seçicinin başında motorlar ve işlemciler var, her simgenin adı üstüne gelince görünür. | Taslakta yalnız altı örnek projenin simgesi vardı. |
| Hızlı ekle | **Plan** yerine tek tarih, **Son gün**. **Proje başlığı**, **GitLab işi** ve toplantıda **Konum** alanları. Anlaşılan proje, gün, saat, konum ve iş ayrı renkte. [Kendiliğinden dolan alanın](../Uygulama/hizli-ekle.png) yanında “otomatik”, konan tarihin yanında “esnek” yazar. | Teslim tarihi girilemiyordu, neyin anlaşıldığı görünmüyordu. |
| Planım | Aynı başlığın görevleri tek blokta, günün toplantıları o gün biten işlerin altında. Tarihi geçen işler Bugün’ün üstünde, altlarında “2 gün gecikti” yazar. Sağda haftanın diğer toplantıları ve Issues. Uzun liste kendi içinde kayar. | Kullanıcı istedi (K17, K18, K22, K28, K58). |
| Proje ayrıntısı | Kaldığın yer alanı ve vurgular projenin renginde, **Notlar** bölümü var. | Kullanıcı istedi (K07, K21). |
| Projeler | **Proje ekle**, proje ayrıntısında **Başlık ekle** | Taslağın proje listesi sabitti. |
| Yeni ekranlar | İlk kurulum, karşılama, Geçmiş, Ayarlar, hatırlatma kartı | Aynı renk ve ölçülerle eklendi. |
| Çalışma Günlüğü | Üst çubukta dördüncü bölüm. Görev satırında saat simgesi, halkanın altında günün toplamını da yazan süre formu | Kullanıcı istedi (K24). |
| GitLab | Üst çubukta beşinci bölüm. Lacivert zeminde mavi ve kırmızı çubuklar, içerik pencerenin enini kullanır. | Kullanıcı ayrı bir tasarımla onayladı (K30). |

### Planım, Günlük ve Takvim

![Planım’da solda haftanın işleri ve proje kartları, sağda ajanda ve Issues](../Uygulama/plan.png)

1.8.0’da kullanıcının onayladığı düzene geçti (K57). Taslaktaki renkler kaldı, boşluklar azaldı.

| Yer | Görünüm |
|---|---|
| Sütunlar | Planım’da işler ile ajanda 62 / 38, Günlük’te günler ile özet 75 / 25 (özet en az 250 px), Takvim’de ayın altındaki paneller 29 / 42 / 29. Planım’ın iki sütunu altta aynı hizada biter. |
| Görev satırı | İki satır, 41 px. İşin adı 13,5 px, altındaki son gün ve numara 11,5 px. Düğmeler üzerine gelince ya da klavyeyle seçilince çıkar. |
| Teslimin rengi | Geciken `#FF998B`, bugün biten `#FFCB76`, sonrası `#BBCDE8`. Yanında her zaman tarihi ya da sözü yazar. |
| Issues | Başlığın yanında küçük **Etiketlenenleri göster** kutusu, sağ uçta geciken sayısı. Satırda numara, en çok iki satır ad, proje ve gün. Yarım satır görünmez, kalanların sayısı yazar. |
| Günlük | Gün başlığı 25 px, kayıt satırı 24 px, 860 px ve daha yüksek pencerede 33 ve 27 px. 1270 × 720’de yedi gün kaydırmadan görünür. Haftanın tarihinin yanında 1 px çizgi vardır. |
| GitLab’a girilen satır | GitLab’da doğrulanan satırın kutusu mat yeşille doludur. Elle işaretlenenin kutusu boş, tiki gridir. İkisinde de yalnız işin adı çizilir, çizgi yaklaşık 1,5 px ve %85 opaktır (K25). |
| Ay | Pencerenin yarısını kaplar, hücre en az 63 px’tir. Toplantı ve teslim 18 px’lik şerittir, yazısı 12 px. |
| Hafta | Teslimler günün üstünde, en çok dört saatlik yerde. Saatler onlardan etkilenmez. |
| Dar pencere | 710 px ve altında bütün sütunlar alt alta gelir. 711–1040 px arasında Takvim’in panelleri iki sütundur. |

### Çalışma Günlüğü

![Çalışma Günlüğü’nün gün kartları ve sağdaki üç kartı](../Uygulama/gunluk.png)

Taslakta yoktur. Düzenini önerilenler arasından kullanıcı seçti (K24, K62), renkleri ve ölçüleri taslaktan gelir.

| Yer | Görünüm |
|---|---|
| Süre formu | [Satırın altında](../Uygulama/planim-sure.png) açılır. Günün şimdiki ve kaydedince olacak toplamı içindedir. Uzun listede liste formu gösterecek kadar kayar, Kaldığın yer kartları yerinde kalır. |
| Gün kartları | Tarih çubuğunda **Bugün** (son 10 gün), Hafta ve Ay seçimi durur. Kayıt, uygulamanın ortak bildirimiyle söylenir. **Günlükte gör** denince satır kısa süre parlar. |
| Gün başlığı | Solda gün adı ve kapatma oku, yanında saatler ve mola, sağda net, kayıt, fark ve **+**. Hepsi aynı yazı çizgisindedir. Saatler normal, net kalın, mola ve kayıt soluktur. |
| Satırlar | Başta GitLab kutusu, yanında süre ve işin adı, sağda GitLab’ın durumu, iş numarası ve proje (K29). Süre sütunu en az 60 px’tir, çerçevesi yoktur. |
| Sağdaki kartlar | GitLab’la eşleşenler, gönderilecek süre ve son kontrol, dönemin özeti, kayıt farkları. Köşeleri 9 px. |
| GitLab’ın durumu | Fark kehribar üçgenle, gönderilecek satır mavi okla ve açık mavi zeminle, GitLab’dan gelen soluk yazar. Kehribar kutunun içinde çizgi, sonucu beklenenin yerinde bekleme simgesi vardır, renk tek başına anlam taşımaz. |
| Uyarı üçgeni ve zil | Üçgen araçların en solunda, altında açılan [panel](../Uygulama/gunluk-sureler.png) 456 px. Zil üst çubukta, aynı kutuyla açılır, sayı yerine nokta gösterir. |
| Silme soruları | Ortada küçük pencere. İşareti kaldırırken kırmızı düğme GitLab’dan siler. Satırı silerken öne çıkan düğme **Gizle**’dir. |
| Yeni iş | Tek satırda, aynı sütunların altında yazılır. İmleç süreden başlar. Görev, GitLab işi ve not istenince açılır. |
| Öneri | GitLab bağlıysa yeni işin altında, okunan sürenin yanında [tek satır](../Uygulama/gunluk-oneri.png). Yeri baştan ayrılır, öneri gelince form büyümez. Dar yerde önce işin önündeki ürün adı, sonra adın sonu kısalır, **Bağla** hep görünür. |
| İnceleme | [Sağdaki kartların yerinde](../Uygulama/gunluk-inceleme.png), aynı genişlikte. Seçili satırın zemini açılır ve solunda çizgi belirir. Altta kaydın günü, süresi ve sırası durur. |
| Mesai | İpucu saatler soluktur, boş günün tek satırlık başlığında da yazar. Hızlı seçimler alanı doldurur, kaydetmez. |
| Dışa aktarma ve istatistikler | Günlüğün yerinde açılır, kapanınca aynı yere dönülür. Grafiğin yanında aynı sayıların tablosu vardır. |
| Dar pencere | 860 px ve altında özet günlerin altına iner. 640 px ve altında projenin yalnız simgesi kalır. |

Grafikte kayıtlı süre ile net mesai vurgu renginin iki tonudur. Günler hafta ya da ay olarak toplanınca mesaisi girilmemiş günlerin süresi içi boş çizilir. Durumlar renkle birlikte yazıyla da söylenir.

### GitLab sekmesi

![Ekip planının kişi sütunu, gün başlığı ve iş çubukları](../Uygulama/ekip-plani.png)

Taslakta yoktur. Renkleri [gitlab.css](../../app/src/ui/gitlab/gitlab.css) dosyasının başında adlandırılmıştır ve yalnız bu sekmede geçerlidir. Üst çubuk ve öbür ekranlar kendi renklerinde kalır.

| Yer | Görünüm |
|---|---|
| Ölçüler | 1440 px genişlikte yanlarda 16 px boşluk, 204 px kişi sütunu, 44 px gün başlığı, 30 px yuvarlak fotoğraf, 20 px çubuk, çubuklar arasında 4 px. İşin adı 12 px. Tek işi olan ve daraltılan kişinin satırı daha kısadır. |
| Renkler | Süren iş `#4783E3 → #2C65CC`, geciken `#DC5046 → #C5362C`, bugün `#FBBF24`. Her durum yazıyla da söylenir, gecikme süresi ayrıca taralıdır. |
| Yerinde kalanlar | Yana kaydırınca kişi sütunu, aşağı kaydırınca gün başlığı ve alttaki kaydırma çubuğu |
| Çubuk | İlk ve son günü bütün kaplar. Koyu kutuda numara, yanında işin adı. Ad yalnız çubuğun içindedir, sığmazsa yanında çerçeveli S3 etiketi yazar. Son tarih ve kalan gün sağında, yer yoksa içinde ya da solundadır. Görünen günlerden taşan ucu noktalı çizgiyle kesilir. |
| Ayrıntı kutusu | [Üzerine gelince](../Uygulama/ekip-kutu.png) imlecin üstünde açılır, yer yoksa altına geçer. Sol kenarı işin durumunun rengindedir. |
| Kişi | Kullanıcının kendi satırında solda mavi çizgi vardır. Fotoğraf yoksa baş harfler, kişiye göre hep aynı renkte görünür. |
| Uzun ölçek | 42 px’ten dar günde “Bugün” yerine günün numarası sarıdır, ayın birinde gün adının yerini ay alır. Gün 25 px’in altına inince haftanın ilk günü, hafta 52 px’in altına inince ay yazar. |
| Dar pencere | Kişi sütunu 1180 px ve altında 186 px, 940 px ve altında 164 px olur, fotoğraf küçülür. 720 px ve altında kişi kendi satırına çıkar, çizelge bütün eni kullanır. |

## Çizimler ve düzenlenebilir kaynak

[Marka işareti](Varliklar/asistan-isaret.svg) ve [işlemci](Varliklar/islemci.svg) taslaktan çıkarılmış bağımsız vektörlerdir. Marka işaretinin biçimi korundu. Yanındaki **Asistan** yazısı arayüz metnidir.

İşlemci, izometrik düzlemlere yerleştirilen devre yolları, katmanlar, bacaklar ve ışık geçişlerinden oluşur. Tonları bulunduğu başlığın renginden türetilir: haftada çelik mavisi, odakta proje rengi. Proje ayrıntısında taslakta çelik mavisi, uygulamada proje rengidir. Üzerine 12 px aralıklı bir nokta örgüsü gelir. Çizim sağda durur, hafta başlığında alanın %41’i ve en çok 211 px, odakta %42’si ve en çok 242 px genişliktedir. Sol kenarı metne doğru saydamlaşır.

| [Kaynak dosyada](Kaynak/asistan.html) ara | İçerik |
|---|---|
| `#asistan-weekly`, `.weekview`, `.ribbon`, `@container` | Renkler, yüzeyler, sütunlar ve dar görünüm |
| `paths`, `logo`, `art(id)`, `chipTone` | Satır simgeleri, marka işareti, işlemci çizimi ve çizimin renge uyması |
| `paint` | Vurgu tonları ve odak renginin seçildiği yer |
| `projects`, `initial`, `events` | Örnek projeler, işler ve takvim verisi |
| `todayView`, `work`, `line`, `agenda` | Planım ekranı ve satır eylemleri |
| `closeUp`, `switcher`, `board`, `detail`, `calendar` | Odak, projeler, proje ayrıntısı ve takvim |
| `extra`, `handle`, `separate` | Hızlı giriş, arama, eylemler ve sıralama |

## Taslağı güncellerken

**Düzenleme kaynağı** `Kaynak/asistan.html` dosyasıdır. HTML yapısı, CSS, gömülü SVG ve örnek etkileşimler aynı yerdedir. **Dağıtım kopyası** `Asistan.html` ondan üretilir ve çift tıklayınca tarayıcıda, ağa çıkmadan açılır. Kopyayı elle değiştirme, sonraki üretimde kaybolur.

1. Kaynakta çalış. Odak seçili gelmesin, örnek kişi ve veriler aynı kalsın.
2. `app` klasöründe `npm run tasarim` çalıştır. Uygulamanın stili ve `Asistan.html` yeniden yazılır. Unutulursa testler uyarır.
3. Simge ya da işlemci çizimi değiştiyse [cizim.ts](../../app/src/ui/design/cizim.ts) içindeki karşılığını da değiştir ve `npm run simge` çalıştır.
4. `Asistan.html` dosyasını aç, [deneme akışlarını](../Akislar.md) kontrol et.
5. `node scripts/derle.ts && node test/e2e/karsilastir.ts --yaz` uygulamayı taslakla piksel piksel karşılaştırır ve `Ekranlar/` içindeki taslak görsellerini yeniler. `../Uygulama/` içindekiler, denerken alınan görüntülerdir.
6. Ekran ve dokümanı aynı değişiklikte güncelle. Örnek saati, tarayıcı depolamasını ve sabit proje listesini ürün gereksinimi olarak taşıma.
