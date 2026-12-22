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

[Planım](Tasarim/Ekranlar/plan.png) · [Bekleyenler](Tasarim/Ekranlar/bekleyenler.png) · [Hızlı ekle](Tasarim/Ekranlar/hizli-ekle.png)

- Haftanın açık görevleri iki gruba ayrılır. İlk grup seçili güne atanmış işleri içerir. İkinci grup aynı haftanın diğer günlerine atanmış ve günü henüz belirlenmemiş işleri birlikte gösterir. Bir iş yalnız bir grupta yer alır.
- Tarih seçimi plan görünümünü ve sağdaki akışı birlikte değiştirir. Bir günün seçilmesi hiçbir görev kaydını kendiliğinden değiştirmez.
- **Bugüne al** ya da seçili güne taşıma oku, mevcut görevin plan gününü değiştirir. **Günü kaldır** görevi aynı hafta içinde esnek bırakır. İş sürüklenerek de sıralanır, sağdaki bir güne ya da hafta oklarına bırakılır. Klavyede `Alt` ile yukarı ve aşağı ok sıralar. Sağ tık öteki seçenekleri açar.
- **Sol halka** tamamlamayı değiştirir. **İş adı veya hedef simgesi** odağı açar. **Proje adı** proje ayrıntısına gider. Tamamlanan işler ayrı açılır listede tutulur.
- **Bekleyenler** dışarıdan yanıt beklenen konuları gösterir. Bir yanıtı kapatmak ilgili projeyi veya başka bir görevi kapatmaz.
- **Hızlı ekle** ile görev, toplantı ya da bekleyen oluşturulur. Görev için hafta esnek bırakılabilir ya da gün seçilebilir. Toplantı için gün, başlangıç ve süre girilir. Başlığa “yarın 14:00 Batarya toplantısı 45 dk”, “raporu cumaya kadar yaz” ya da “bekle: anten fiyatı” yazmak yeter, anlaşılan sözcükler vurgulanır ve alanlar dolar. Tırnak içindeki başlık olduğu gibi kalır.
- Arama simgesi veya `Ctrl K` ile proje, iş, adım, toplantı, bekleyen ve mesaj bulunur. `Esc` açık paneli kapatır.

### Odak

![Batarya’nın renginde açılan odak, kaydedilen ilerleme ve iş değiştirme](Tasarim/Ekranlar/odak.png)

| Eylem | Sonuç |
|---|---|
| Bir iş seç | Odak alanı projenin renginde açılır. Proje adı, iş başlığı, kalınan nokta ve alt adımlar görünür. Güne atanması gerekmez. |
| Alt başlık ekle | Örneğin “Ölçümler” adında bir grup açılır. Yanındaki + ile birden fazla adım eklenebilir. |
| Bir adımı işaretle | Sayaç tamamlanan adım sayısını tüm grupların toplamına göre gösterir. |
| Kaldığın yer → Kaydet | Görev notu saklanır ve proje kartında en yeni iz olarak görünür (A02). |
| İş değiştir | Önceki görevde kaydedilmiş not ve ilerleme korunur. Yeni işin kendi adımları görünür, renk yeni projeninkine döner. |
| Hafta planı | Listeye döner. [Odak kartı](Tasarim/Ekranlar/odak-hafta.png) listenin üstünde durur, tıklayınca işe yeniden girilir. |
| Odağı bırak | Seçim ve odak kartı kalkar. Görev ve kaydedilen adımlar kalır. |
| İşi bitir | Görev yerelde tamamlanır ve odak kalkar. GitLab’a işlem gönderilmez. |

### Projeler ve takvim

[Projeler](Tasarim/Ekranlar/projeler.png) · [Motor ECU](Tasarim/Ekranlar/motor-ecu.png) · [Haftalık takvim](Uygulama/takvim.png)

Proje kartı son durumu ve sıradaki işi gösterir. Ayrıntıda son durum düzenlenebilir, iş başlıkları açılabilir ve henüz planlanmamış bir görev bu haftaya alınabilir. Yaklaşan toplantı, ekibin wiki’si, GitLab ve Rocket.Chat bilgileri aynı projeye bağlanır.

Takvimde boş bir zaman hücresinden veya **Toplantı ekle** düğmesinden giriş yapılır. Hafta 08:00–21:00 arasını iki saatlik çizgilerle, gerçek saat ölçeğinde gösterir. Kısa toplantı boş yere doğru büyür, gerçek süresi solundaki çizgidedir. Toplantı sürüklenince günü ve saati, alt kenarından çekilince süresi değişir. Ay görünümü ayrı bir düğmededir. Teslimler altta ayrı görünür.

### Hatırlatma, Geçmiş ve Ayarlar

![Toplantıdan 10 dakika önce çıkan hatırlatma kartı](Uygulama/hatirlatma.png)

- **Hatırlatma.** Toplantıya 10 dakika kala ekranın sağ altında bir kart çıkar. **Tamam** kapatır, **5 dk sonra** erteler, başlığa tıklamak takvimi açar. Pencere kapalıyken uygulama saatin yanında bekler ve hatırlatmayı sürdürür. Süre, ses ve Windows bildirimi seçeneği Ayarlar’dadır.
- **Geçmiş.** Her işlem saatiyle listelenir. **Buraya dön** kayıtları o ana götürür, **Bir hafta önceye dön** aynı işi tek adımda yapar. İkisi de geri alınabilir.
- **Ayarlar.** Yazı boyutu seçilir. Bekleyenler, Rocket.Chat, işlemci çizimi ve Kaldığın yer kartları kapatılabilir. Yedek, örnek veriler, GitLab ve yapay zekâ da buradadır.

## Örnek verilerle kabul kontrolü

Uygulamada **Örnek verilerle gez** dört projeli bir haftayı bugünün tarihiyle açar. Bu senaryoların tamamı her sürümde gerçek pencerede kendiliğinden denenir: [akislar.test.ts](../app/test/e2e/akislar.test.ts). S11, taslaktaki altı projeyle denenir: [tema.test.ts](../app/test/e2e/tema.test.ts).

| No | Deneme | Beklenen sonuç |
|---|---|---|
| S01 | İlk açılış | 6 açık görev, 3 bugün, 3 diğer, 2 bekleyen, 3 toplantı ve 4 proje kartı. Odak seçili değil. |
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

## Uygulamada ayrıca doğrulananlar

| Kontrol | Sonuç |
|---|---|
| Ağsız açılış | Uygulama ağdan hiçbir şey yüklemez. Bağlantılar kapalıyken dışarıya istek çıkmadı. |
| 10 dakika önce tek bildirim | Pencere kapalıyken, gerçek saatle denendi. Uyarı dakikasında bir kez geldi. |
| Kapanıp açılınca kalıcılık | Süreç zorla sonlandırıldıktan sonra da son kayıt yerindeydi. |
| Çok günlük odak | Gün ve hafta değişince odak ve adımlar korunur. |
| GitLab’a yazılmaması | Sahte sunucuda yalnız GET istekleri görüldü. GitLab’dan alınan iş burada bitirilince, değiştirilince ve silinince hiç istek çıkmadı. |
| Onaysız iş oluşmaması | GitLab ve yapay zekâdan gelenler yalnız öneri olur. Gerçek modelle henüz denenmedi. |
