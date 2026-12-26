# Kişisel kayıtlar ve dış kaynaklar

[Başlangıç](README.md) · [Kararlar](Kararlar.md) · [Teknoloji kaydı](Teknoloji.md)

Bu sayfa 1.12.1 sürümünü anlatır.

## Bilgiler arasındaki ilişkiler

Aşağıdaki ayrım ekranların tutarlı davranmasını sağlar. Tabloların alanları [model.ts](../app/src/core/model.ts) içindedir.

| Kavram | Anlamı | Örnek |
|---|---|---|
| Proje | Kişisel çalışma alanı, kısa son durum, ilgili kaynaklar | Motor ECU |
| Proje başlığı | Aynı konudaki görevlerin grubu. İstenirse bir GitLab işine bağlanır. | CAN haberleşmesi, #142 |
| Görev | Tek kimliği olan bir iş. Proje ve plan ekranı aynı kayda bakar. | CAN hattını yükte test et |
| Görev alt başlığı ve adım | Bir işin kendi içindeki gruplar ve tamamlanabilir maddeler | Hazırlık → Akım probunu kalibre et |
| Plan haftası ve günü | Üzerinde çalışılmak istenen hafta ve isteğe bağlı tarih | 21–27 Aralık, gün henüz belirsiz |
| Teslim tarihi | İşin son günü. Takvimde ayrıca görünür. | 24 Aralık |
| Kendiliğinden konan gün | Tarih verilmeden eklenen görevin haftadaki yerini belirler. Son gün sayılmaz, takvimde görünmez ([K56](Kararlar.md)). | Bu haftanın cumartesisi |
| Toplantı | Proje bağlantısı, başlangıç, süre, konum ve hatırlatma. Her günü için “katıldım” ayrı işaretlenir. | Pazartesi 10.00, 30 dakika, Toplantı odası |
| Not | Birkaç satırlık yazı. Bir toplantının gününe ya da doğrudan projeye aittir. | Toplantıda konuşulanlar |
| Bekleyen | Yanıt ya da dış bağımlılık, başlangıç ve kapanış bilgisi | Tedarikçinin anten fiyatı |
| Çalışma kaydı | Bir günde yapılan işin adı ve süresi. Görev, proje ve GitLab işi isteğe bağlıdır. GitLab’da karşılığı varsa kayıt numarasını ve oradaki süresini de taşır. | 23 Aralık, saha testine hazırlık, 2 saat |
| Günün mesaisi | Giriş, çıkış ve mola. Gün izinli ya da tatil de olabilir. | 08:30 – 18:30, 1 saat mola |
| Odak | Kullanıcının seçtiği açık göreve bağlantı. Seçimsiz durum geçerlidir. | Bugün planlanmamış bir test de açılabilir. |
| Görev notu / proje özeti | Biri işe dönerken, diğeri projeler arasında geçerken okunur. | “Grafik kaldı” / “Paket kaybı %1’e düştü” |

**Önemli ayrım.** Kullanıcı pazartesi planladığı işi çarşambaya taşırsa teslim günü perşembe kalır. Toplantı saati, dış işin durumu ve odak seçimi ayrı bilgilerdir. Günün boşaltılması bir silme işlemi değildir.

Görevin kısa notu, görev değişiminde kendi üzerinde kalır. Proje kartı kullanıcının en yeni izini gösterir ([A02](Kararlar.md)). Karttaki tarih o izin tarihidir. GitLab’da daha yeni bir hareket varsa altında ayrı satırda görünür ve proje “uzun süredir dokunulmadı” sayılmaz.

Çalışılan gün; planlanan günden, son günden ve kaydın yazıldığı andan bağımsızdır. Çalışma kaydı görevden gelse de kendi adını, süresini ve projesinin adını taşır: görev değişince, silinince ya da proje kalkınca geçmişteki süre olduğu gibi durur. Süresi boş kayıt “bilinmiyor” demektir, toplamlarda sıfır sayılmaz, sayısı ayrıca yazar.

Toplantı silinirse notu silinmez, toplantının adıyla projede kalır. Katılım işareti toplantıyı görev listesinden düşürür, takvimdeki yerini değiştirmez.

## GitLab iş akışı

Kullanıcının ekip yapısında iş planlama ve geliştirme farklı depolarda yürür. **K**, **X**, **Y** ve **Z** burada örnek adlardır.

| Kaynak | Ne öğrenilebilir? | Sınır |
|---|---|---|
| Ortak K projesindeki işler | Başlık, açıklama, etiketler, kilometre taşı, teslim tarihi, durum ve kaydedilmiş süre | İş başlığı kaynaktaki hâliyle gösterilebilir. Süre haftalık girilebildiği için günlük ilerlemeye tek başına kanıt sayılmaz. |
| X, Y ve Z kod depoları | Dal, gönderim, commit ve birleştirme hareketleri | Bir gönderim tek başına belirli bir işin bittiği anlamına gelmez. |
| Proje wiki’si | Sayfaların adı ve adresi | İçeriği okunmaz, tarayıcıda açılır. Kişisel notlar oraya yazılmaz. |

**Ne okunur?** Ayarlar’da K projesinin adresi ve bir erişim anahtarı girilir. İzni `api` olmalıdır, süre gönderilmeyecekse `read_api` ve `read_user` yeter. Uygulama 15 dakikada bir şunları okur: kullanıcıya atanmış açık işler, yerelde bir göreve ya da başlığa bağlı işler, kullanıcının gönderimleri ve birleştirilen istekleri. En son değişen işler önce istenir. Öneriler yalnız bu okumadan doğar, atananlar gelen cevapta bir kez daha denetlenir ([A24](Kararlar.md)). Anahtarın kime ait olduğu program açılınca bir kez sorulur. Atanmış iş yüzü geçerse, listede görünmeyen eski öneriler düşmeden önce numaralarıyla sorulur: bir okumada en çok 200 iş, dört istek.

**Ekip okuması.** GitLab sekmesi, Planım’daki **Issues** ve Takvim aynı bilgiyi gösterir. Aynı bağlantıyla ama ayrı isteklerle projenin bütün açık işleri, üyeleri, bu işlere kullanıcıların yazdığı yorumlar ve üyelerin fotoğrafları okunur. Okuma pencere açılınca başlar. Hepsi bir kez okunup saklanır, sonra yalnız değişen işler istenir ([K63, A25](Kararlar.md)). Bu bilgi kayıt dosyasına, geçmişe ve yedeklere girmez; öneri, görev ya da bağlantı oluşturmaz, var olanı kaldırmaz.

| Soru | Cevabın kaynağı |
|---|---|
| Kime atanmış? | İşin atama alanı |
| Kim etiketlenmiş? | Başlık, açıklama ve kullanıcı yorumlarındaki tam `@kullanıcıadı`. Kod, adres, e-posta, sistem notu, grup etiketi ve projede olmayan adlar sayılmaz. |
| Ne zaman açılmış, son günü ne? | İşin açıldığı yerel gün ve kendi son tarihi. Tarih yoksa ya da bozuksa yerine başkası konmaz. |
| Tamamlanmış mı? | Kapalıysa ya da açıklamasındaki `Tamamlanan Kısım: done, t1, 0, 100` gibi satırın son geçerli yüzdesi 100 ise. Önce Mermaid çizimine, sonra metne bakılır. |

| Durum | Üç ekran ne yapar? |
|---|---|
| Sunucuya ulaşılamıyor | Son bilgiyi okunduğu saatle gösterir. GitLab sekmesinde bir, öbür ekranlarda beş dakika sonra yeniden dener. |
| Sunucu beklemesini istiyor | Söylediği kadar bekler, **Yenile** de istek göndermez. |
| Üyeler ya da bazı yorumlar okunamıyor | Neyin eksik olduğunu yazar, sonraki okumada yeniden dener. |
| Erişim izni kalktı | Eldeki bilgiyi siler, nedenini yazar. |
| Bağlantı kesildi; sunucu, proje ya da hesap değişti | Ekip bilgisini ve fotoğrafları siler, yoldaki cevapları atar ([A26](Kararlar.md)). |

**İş araması ne okur?** Günlük, Hızlı ekle ve süre formu; kişisel okumanın, ekip okumasının ve görevlerdeki bağların zaten bildiği işlere bakar. Ekip okuması yapılamadıysa projenin açık işleri arka planda okunur, son kapananlar tam okumadan sonra bir kez istenir ([sıklığı](#sunucuya-giden-istekler)). Yazmak hiçbir okuma başlatmaz. Bilgi 15 dakikadan eskiyse ve kullanıcı bir işi arıyor, inceliyor ya da taslak açıyorsa projenin en son değişen 50 işi tek istekle yenilenir. **GitLab’da ara** ve **Eski işlerde de ara** kapalı işlere de bakar. Bu okumalar projenin tamamı olmayabilir: içinde görünmeyen iş kapanmış sayılmaz, GitLab sekmesinin bilgisi de yenilenmiş gösterilmez. Sonuç bellekte durur, öneri ya da görev oluşturmaz.

**Wiki nasıl bağlanır?** Proje ekranındaki Bağlantılar bölümünde **Wiki bağla** denir ve wiki’nin adresi yapıştırılır. GitLab bağlıysa ve wiki aynı sunucudaysa sayfaların adı listelenir, tıklanan sayfa tarayıcıda açılır. Ortak bir wiki’de bir klasörün adresi verilirse yalnız o klasör listelenir. Başka bir site ya da `obsidian://` adresi tek bağlantı olarak durur.

**Eşleştirme.** İş, başlığının önündeki ada göre projeye bağlanır: “X — Termokapül okuma” X projesinin işidir. Önünde ad yoksa ya da ad tanınmıyorsa işin GitLab etiketlerine bakılır. Tanınmayan adlar Ayarlar’da “X hangi proje?” diye listelenir, bir kez seçilince bekleyen ve sonradan gelen bütün işler yerini bulur. Aynı seçim öneride **Proje seç** ile ya da Projeyi düzenle ekranında da yapılır. Birden çok proje uyarsa seçim kullanıcıya kalır. Ayarlar’daki **Etiketlerden proje ekle**, S3 etiketlerindeki adları topluca projeye çevirir ve etiketi projede saklar ([A46](Kararlar.md)).

**Bir iş nasıl bağlanır?** Adresi ya da `#31` gibi numarası yeter. Aynı proje yolu ve numara, başka sunucuda başka bir iştir.

| Nereye? | Nasıl? |
|---|---|
| Yeni göreve | Hızlı ekle’de cümleye ya da **GitLab işi** alanına yazılır, açıkça uyan iş kendiliğinden seçilir. Projesi, iş önerilerdeyse adımları da gelir. Günü işin kendi teslimine göre konur, son gün sayılmaz ([A43, K56](Kararlar.md)). |
| Var olan göreve | Göreve sağ tıklanır, **GitLab işi bağla** denir. |
| Projedeki başlığa | Başlığa sağ tıklanır, **GitLab işi bağla** denir. Altındaki görevler o işin parçası sayılır. |
| Öneriden | **Ekle** denir ya da öneri bir güne veya başlığa sürüklenir. |
| Günlük satırına | **Çalışma ekle**’de, görevi bitirirken ya da incelemede **Bağla** denir. Görevin bağı değişmez. |

| GitLab’da ne oldu? | Asistan ne yapar? |
|---|---|
| Yeni iş atandı | Haftanın işlerinin altında önerir, en son değişen önce gelir. 30 gündür dokunulmayan iş “eski öneri” sayılır, son günü yaklaşan sayılmaz. Eklenince açıklamadaki maddeler alt adım, teslim tarihi son gün olur. Geçilen öneri “geçilen öneriler” altında bekler. |
| Aynı ad ve projede açık bir yerel iş var | İkinci kez önermez, var olan işe bağlar. |
| Bağlı iş kapandı ya da işi anan istek birleşti | İşin satırında “bitti mi?” diye sorar. |
| Teslim tarihi değişti | Son günü GitLab’dan gelen görev izler. Asistan’da konan ya da kaldırılan tarih değişmez ([A48](Kararlar.md)). |
| Depoya gönderim yapıldı | Proje kartında ayrı satırda gösterir. |

**Süreler nasıl eşitlenir?** Kullanıcının süre kayıtları GitLab’ın GraphQL arayüzünden okunur ve günlükle karşılaştırılır ([K67, A61](Kararlar.md)). Ne göründüğü [akışlarda](Akislar.md#gitlab-süreleri), ne zaman okunduğu [istek tablosunda](#sunucuya-giden-istekler).

| Soru | Cevap |
|---|---|
| Kimin süreleri? | Yalnız anahtarın sahibinin, yalnız bağlı projenin işlerine yazdıkları. İkisi de gelen cevapta bir kez daha denetlenir. |
| Hangi güne düşer? | Süre yazılırken gün verildiyse o güne, verilmediyse bu bilgisayarın saatine göre yazıldığı güne |
| Eksi düzeltme varsa? | Birbirini götürenler alınmaz, tek kaydı düzelten ondan düşer. Belirsizse üçgende sorulur. |
| İlk seferde? | Bütün geçmiş okunur, sonra hepsi birden karşılaştırılır ([K75, A65](Kararlar.md)). |
| Eksik kayıt varsa? | O dönem karşılaştırılmaz, günlük değişmez, nedeni yazar. |
| Yeniden okununca? | GitLab’daki kayıt numarası satırda durur, aynı kayıt ikinci kez eklenmez. |
| Hesap ya da proje değişirse? | Yoldaki yanıt atılır. Eski satırlar durur, farkları gösterilmez. |

**Süre nasıl yazılır?** Tik, satırın süresini, çalışılan günü ve günlükteki adını `timelogCreate` ile bağlı işe yazar. Silmek `timelogDelete` iledir. İkisi GitLab 15.3 ister. GitLab bir süre kaydını değiştirmeye izin vermediği için düzeltme, ekleme ya da silip yeniden yazmadır ([A62, A63](Kararlar.md)). Satırın notu, projesi ve mesaisi gönderilmez. Sonucu bilinmeyen işlemin kendisi kayıt dosyasında durur, içinde günlük metni yoktur.

**Yazma sınırı.** GitLab’da değişen tek şey kullanıcının kendi süre kayıtlarıdır, onlar da yalnız kullanıcının tikiyle ya da onayıyla yazılır ve silinir ([K08, K68, K70](Kararlar.md)). İş ekleme, başlık düzenleme, kapatma, yorum, etiket, wiki güncellemesi veya başka bir değişiklik gönderilmez. Günlükteki yeni iş taslağı projenin formunu tarayıcıda açar, formu kullanıcı gönderir. Bağlantı yokken yerel kayıtların tamamı çalışır. Son okuma zamanı Ayarlar’da yazar. Bağlantı kesilince anahtar ve öneriler silinir, görevler ve günlük kalır.

## Rocket.Chat

Kullanıcı seçtiği mesajları ilgili projeyle ilişkilendirmek istiyor. İletilen çalışma koşulunda mesajlar altı ay sonra silinebiliyor. Bu yüzden yalnız bağlantı veya ID saklamak kalıcı bağlam sağlamayabilir, metin de burada durur.

**Nasıl saklanır?** Rocket.Chat’te mesajın menüsünden bağlantısı kopyalanır, proje sayfasında `Ctrl V` denir. Aynı bağlantı **+** ile açılan alana da yapıştırılır. Asistan mesajın metnini, göndereni ve gününü sunucudan bir kez okuyup bu bilgisayarda saklar. Mesaj sonradan Rocket.Chat’ten silinse de burada kalır. **Mesaja git** özgün mesajı tarayıcıda açar.

**Nasıl bağlanır?** Ayarlar’da sunucunun adresi yazılır, **Anahtar sayfasını aç** denir. Rocket.Chat’in açılan sayfasında bir anahtar oluşturulur, orada bir kez gösterilen kullanıcı kimliği ile anahtar Asistan’a yapıştırılır. Sayfa açılmıyorsa Rocket.Chat yöneticisinden kişisel anahtar oluşturma izni (`create-personal-access-tokens`) istenir.

| Durum | Davranış |
|---|---|
| Bağlı değil | Bağlantı yine saklanır, metni bağlanınca okunur. Metin elle de yazılabilir. |
| Mesaj silinmiş ya da odaya erişim yok | Nedeni yazar. **Yeniden dene** ile tekrar sorulur, **Metnini yaz** ile metni elle yazılır. |
| Sunucuya ulaşılamıyor | 10 dakika sonra kendiliğinden yeniden denenir. |
| Bağlantı kesildi | Anahtar silinir, saklanan mesajlar kalır. |

Yalnız bağlantısı yapıştırılan mesajlar okunur, odalar taranmaz. Mesaj gönderilmez, okundu sayılmaz. Anahtar yalnız yazılan sunucuya gider. Saklanan metnin kurum kurallarına uygunluğu kullanıcının sorumluluğundadır.

## Yapay zekâ

Kapalı gelir. İlk kurulumda ya da Ayarlar’da sunucunun adresi ve varsa erişim anahtarı girilince açılır. Bu bilgisayardaki Ollama ya da LM Studio, yerel ağdaki bir bilgisayar ya da şirketin `https://yz.sirket.com/llm` gibi bir sunucusu olabilir. OpenAI uyumlu her sunucu yeter, adresin sonundaki `/v1` gibi ekleri uygulama kendisi dener. Kayıtların özet ve öneri için gereken kısmı yalnız bu sunucuya gider, başka adrese yönlendirilirse izlenmez. Modelin yazdığı yalnız özet ve öneri olarak görünür. Özetler yeni bir kayıttan birkaç dakika sonra, en sık yarım saatte bir hazırlanır.

| Bölüm | Ne yapar? | Açılınca |
|---|---|---|
| Projede son durum | Kullanıcı not yazmadan çalıştıysa yapılanı tek cümleyle hatırlatır. | Açık |
| Günün özeti | Son çalışılan günü Planım’da tek cümleyle gösterir. | Açık |
| Notlardan iş öner | Notlarda geçen ama listede olmayan bir işi önerir. | Kapalı |
| Yazarken öner | **Çalışma ekle**’de ve görevin süre formunda uyan GitLab işini önerir. Kapalıyken de **AI ile incele** çalışır. | Açık |
| Hızlı eklerken otomatik doldur | Hızlı ekle’de uyan işi ve projesini açık formda seçer. Kapalıyken **AI ile doldur** denince aranır. | Açık |
| Yeni issue önerisi | Uyan iş yoksa ya da istenince yenisinin başlığını, etiketlerini ve şablonunu hazırlar. | Açık |
| Yazım düzeltmesi | Günlükteki metnin yazım ve dil bilgisi hatalarını düzeltmeyi önerir. | Açık |

**Nottan görev.** Toplantı ya da proje notunda **AI ile görev çıkar** denince yalnız o not ve projenin açık işlerinin adları sunucuya gider. Dönen her işin yanında dayandığı satır durur, notta karşılığı olmayan iş gösterilmez. Satırda bir gün yazıyorsa son gün olur. İşi başkasının yapacağı yazıyorsa o iş seçili gelmez. Yapay zekâ yoksa **Satırlardan görev seç** aynı işi notun satırlarıyla yapar.

| Durum | Davranış |
|---|---|
| Cevapta kayıtlarda olmayan bir sayı var, cevap uzun ya da biçimsiz | Gösterilmez. |
| Veri yok veya model kapalı | Hiçbir şey görünmez, temel akışlar çalışır. |
| Kullanıcı notu mevcut | Özet ayrı satırda durur. Kullanıcının metni değişmez. |
| İş önerisi geldi ya da nottan iş çıktı | Kullanıcı eklemeden göreve dönüşmez. |

### Günlükte yapay zekâ

Ekranda ne göründüğü [akışlarda](Akislar.md#günlükte-yapay-zekâ), öneri kuralları [karar kaydında](Kararlar.md) (A32–A44). İş, model olmadan da önerilir; aşağıdakiler model bağlıyken geçerlidir.

| Modele gider | Gitmez |
|---|---|
| Yazılan çalışmanın ya da görevin metni ve seçili projenin adı | Süreler ve mesai |
| **AI ile incele** denince: GitLab’a girilmemiş ve işi olmayan en çok 20 kaydın metni, günü ve projesi | Yazarken günlüğün öbür satırları |
| En çok 15 işin numarası, başlığı, atananları, etiketleri ve açık değilse durumu | İşlerin açıklaması, yorumları ve fotoğraflar |
| Yeni iş de önerilecekse projede kullanılan S1, S2 ve S3 etiketleri ile Etiket düzeni’nde yazılan açıklamaları | GitLab’ın erişim anahtarı ve şablonların içi |
| İlgili en çok beş tercih | Öbür tercihler ve işlem geçmişi |
| Etiketlerden proje eklenirken S3 etiketleri ve proje adları | O etiketleri taşıyan işler |

Bir istekte uyan iş, gerekirse yeni işin başlığı ile etiketleri ve yazım düzeltmesi birlikte sorulur. Her istek sıfırdan başlar, uzayan bir sohbet yoktur. İş başlığında ya da çalışmada yazan talimat veri sayılır. Biçimi bozuk olan ya da gönderilmemiş bir iş numarası içeren yanıt atılır, Asistan’ın kendi bulduğu iş görünür. Modelin yazdığı adres açılmaz, projede olmayan etiket seçilmez.

### Sunucuya giden istekler

| Sunucu | Ne zaman? | Sınır |
|---|---|---|
| Model, yazarken | Son tuştan 0,2–0,5 saniye sonra, metin gerçekten değiştiyse ve eldeki bilgi yetmediyse | Aynı anda bir istek, yalnız en son metin bekler. Son yanıtı yarım saniyeden kısa süren sunucuda aralarında en az 0,25 saniye, dakikada en çok 30. Yavaşsa ya da hızı bilinmiyorsa en az 5 saniye, dakikada en çok 6. |
| Model, kullanıcı isteyince | **AI ile incele**, **AI ile doldur**, **AI ile bul**, **Yeniden öner** ya da promptu **Dene** | Aynı anda bir istek. Yazarken sorulanın önüne geçer, hatadan sonraki beklemeyi atlamaz. |
| GitLab, ekip okuması, ilk kez | Pencere görünürken | Açık işler (sayfada 100) ve üyeler, sonra yorumu olan her açık iş için bir istek. Liste yorumları beklemez. Yorumlar okunurken program kapanırsa kaldığı yerden sürer. |
| GitLab, ekip okuması, sonra | Pencere görünürken 15 dakikada bir, GitLab sekmesi açıkken 5–15 dakikada bir | Yalnız son okumadan beri değişen işler ve onların yorumları. Değişiklik yoksa tek istek. |
| GitLab, tam okuma | Günde bir: 04.00–06.00 arasında, tepside beklerken de. Gece program kapalıysa 08.00–21.00 arasında, pencere görünürken | Açık işler ve üyeler. Yorumlar yalnız değişen işlerde. |
| GitLab, yeni issue için | Taslak ya da Etiket düzeni açılınca | Etiketler ve şablon adları günde bir, içleri yalnız değişince. Şablon anlaşılmadıysa benzer 10 eski issue’ya bir kez bakılır. |
| GitLab, arka planda | Asistan öndeyken, öneriler açıksa ve ekip okuması yapılamadıysa | 15 dakikada bir, projenin açık işleri, en çok 5 sayfa, 500 iş |
| GitLab, arka planda | Asistan öndeyken, öneriler açıksa | Tam okumadan sonra bir kez, son kapananlar, tek sayfa, 100 iş. Ekip okuması yapılamadıysa 15 dakikada bir. |
| GitLab | İncelenirken ya da taslak açılırken, proje bilgisi 15 dakikadan eskiyse. **GitLab işi** alanında aranırken 1 dakikadan eskiyse | Dakikada en çok bir istek, tek sayfa, 50 iş |
| GitLab | **GitLab işi** alanına yazılan en az üç harfli ad elde bulunamadıysa, yazma durunca | Tek istek, 20 iş. Aynı ad bir dakika içinde yeniden aranmaz. |
| GitLab | **GitLab’da aç** denip 10 dakika içinde dönülünce | Yazarken açıldıysa bir kez, sessizce. İnceleme panelinden açıldıysa her dönüşte son açılan 20 iş, bulunana kadar, araları 5 saniyeden 1 dakikaya uzayarak. |
| GitLab | **GitLab’da ara** ya da **Eski işlerde de ara** denince | En çok iki istek, 20’şer iş |
| GitLab | Etiketlerden proje eklenirken | Sayfa açılınca |
| GitLab, süreler | Bir hesap ve proje için bir kez: bağlanınca ya da 1.11.0’a güncelleyince | Bütün geçmiş, 100 kayıtta bir istek. Bitene kadar aşağıdaki okumalar başlamaz. Kesilirse 5 dakika sonra kaldığı sayfadan sürer. |
| GitLab, süreler | Program açılınca, 30 dakikada bir (tepside de), Çalışma Günlüğü’ne her girişte ve **Yenile** denince | Son 14 gün. Günlüğe girince görünen günler de, bitişikse aynı istekte, en çok 31 gün. Okunamazsa 5 dakika sonra yeniden denenir. |
| GitLab, süreler | Günlüğe girince ve eski bir dönem seçilince | Son iki ay 14’er, seçilen dönem 31’er günlük parçalarla. 30 dakika içinde okunan parça yeniden istenmez. |
| GitLab, süreler | 02.00–07.30 arasında, tepside beklerken de | Bütün geçmiş geriye doğru, dakikada en çok bir parça. Boş çıkan dönemde parça 372 güne kadar uzar. Yarım kalan tur ertesi gece sürer. |
| GitLab, süre yazmak ve silmek | Yalnız tik ya da onayla | Önce o gün yeniden okunur, son 15 saniyede okunduysa okunmaz. Kayıt başına tek istek, yanıt gelmezse tekrarlanmaz. |

Ekip okumasında istekler tek tek gider, aralarında gündüz 0,25, gece 5 saniye durulur. Sahte sunucuda 1000 işlik bir projenin on saatlik iş günü, ilk okumadan sonra 50 istek tuttu. Her seferinde baştan okunsaydı 450 olacaktı.

Uyan iş aranırken en geç 2, **AI ile incele**’de 3 saniyede eldeki sonuç gösterilir, yanıt erken gelirse beklenmez. Yazarken sorulanın yanıtı arkada en çok 8 saniye beklenir, metin ve form aynıysa sonradan yerine geçer. Metin, işler, tercihler ve yönergeler aynıysa yanıt 10 dakika boyunca bellekten gelir. Geçici hatadan sonra yazarken 10 saniye, 30 saniye, sonra 1 dakika sorulmaz, sunucu daha uzununu isterse o geçerlidir. Kullanıcının istediği inceleme bu beklemeye takılmaz, hemen gider ve yazarken sorulmuş başka bir istek sürüyorsa onu keser. Bu sayılar şirketin gerçek sınırları değil, başlangıç değerleridir. Hepsi [tek dosyadadır](../app/src/core/assist-limits.ts).

### Tercihler, bağlam ve işlem geçmişi

Üçü **Ayarlar → Yapay zekâ → Gelişmiş ayarlar** altındadır ve ayrı ayrı temizlenir. Hiçbiri görevlere ve günlüğe dokunmaz. Bağlantı kesilince anahtar ve özetler silinir, tercihler ile işlem geçmişi kalır ve yine oradan temizlenir.

| Bölüm | Ne durur? | Nasıl gider? |
|---|---|---|
| Tercihler | Onaylanan seçimden kalan birkaç sözcük ile işin numarası ve adı, başlığın başı ya da kısaltmanın yazılışı. Hesap ve proje başına en çok 100 tane. | Tek tek ya da topluca unutulur. 90 gün kullanılmayan kendiliğinden gider, sabitlenen kalır. |
| Geçici bağlam | Bellekteki öneriler. İsteğin içeriği işlem bitince bırakılır, son istekten yalnız token sayıları kalır. | **Geçici bağlamı temizle** bekleyen incelemeleri de durdurur. Model sunucusunun kendi kayıtlarını silmez. |
| İşlem geçmişi | Son 30 gündeki isteklerin saati, türü, ekranı, süresi, sonucu ve sayıları ile kullanılan yönergeler. Günlük metni, istek ve yanıt yazılmaz. | **Geçmişi temizle** |

Modelin bağlam kapasitesi sunucu bildiriyorsa oradan alınır. Bildirmiyorsa “bilinmiyor” yazar, kullanıcı girebilir. İstek seçilen eşiği, başta kapasitenin %80’ini aşacaksa önce kişi ve etiket ayrıntıları, sonra en az ilgili tercihler çıkarılır. Yönergeler kısaltılmaz. Yine sığmıyorsa istek gönderilmez. Sunucu token sayısını bildirmediyse sayı “tahmini” diye yazar.

## Saklama ve geçmiş

| Ne | Nerede | Not |
|---|---|---|
| Kayıtlar ve ayarlar | `%APPDATA%\Asistan\asistan.db` | Taşınabilir sürümde programın yanındaki `veri` klasörü |
| Günlük yedekler | aynı klasörde `yedekler/` | İlk kayıttan sonra aynı gün başlar, son 30’u saklanır. Ayarlar’dan başka yere de yedek alınır ve yedeğe dönülür. Dönmeden önce o anki kayıtlar da yedeklenir ([A07](Kararlar.md)). |
| Güncelleme öncesi yedek | `yedekler/guncelleme-oncesi-…` | Yeni sürüm kayıtlara dokunmadan önce alınır, son 10’u saklanır. Yedeğe dönerken seçilebilir. |
| Geçmiş | kayıt dosyasının içinde | Son bir yıldaki her işlem. Herhangi bir ana dönülür, dönüş de geri alınabilir. |
| Örnek veriler | yalnız bellekte | Klasöre yazılmaz, kendi kayıtlarına dönünce ya da uygulama kapanınca silinir. |
| GitLab, Rocket.Chat ve yapay zekâ anahtarları | `sistem/` altında, şifreli | Güncellemede durur. Yedeğe girmez, başka bilgisayarda açılmaz. |
| Önbellek, pencerenin yeri, hata günlüğü | `sistem/` | Her güncellemede silinir. |
| Ekip yorumlarında kimlerin etiketlendiği | `sistem/ekip-yorumlari.json` | Güncellemede durur, yoksa bütün yorumlar yeniden istenirdi. Yorum metni yazılmaz. Bağlantı kesilince silinir. |
| Yeni issue için etiketler ve şablonlar | `sistem/issue-formu.json` | Yedeğe girmez, güncellemede ve bağlantı kesilince silinir. |
| Etiket düzeni ve hatırlanan şablonlar | kayıt dosyasının içinde | Sunucu ve proje başına ayrıdır. |
| Okunan süreler, gizlenen çalışmalar ve zildeki bildirimler | kayıt dosyasının içinde | Süreler sunucu, proje ve hesap başına ayrıdır. Bildirimler 30 gün durur. |
| Ekip okumasının son bilgisi ve fotoğraflar | `sistem/ekip.json` ve `sistem/ekip-fotograflari.json` | Çevrimdışı açılınca görünür. Açıklama ve yorum metni yazılmaz, yalnız kimlerin etiketlendiği durur. Fotoğraflar en çok 8 MB tutar, haftada bir yenilenir. Yedeğe girmez, güncellemede silinir. |
| GitLab sekmesindeki görünüm, kişiler, sıraları, etiketlenenler, ölçek ve tarihsizler seçimi | kayıt dosyasının içinde | Sunucu, proje ve hesap başına ayrıdır ([A29](Kararlar.md)). |
| Yapay zekânın tercihleri, yönergeleri ve işlem geçmişi | kayıt dosyasının içinde | Yedeğe girer, yedeğe dönünce onlar da döner. Geri almak ve geçmişte bir ana dönmek bunları değiştirmez. |
| Çalışma Günlüğü’nün çıktısı | pano ya da kullanıcının seçtiği `.md` dosyası | Yalnız istenince yazılır, sonradan kendiliğinden güncellenmez. İş numaraları, adresler ve iç kimlikler içinde yoktur. |
| Markdown kopyası | kullanıcının seçtiği klasörde `Asistan/` | Haftalar, projeler ve notları, Obsidian bağlantılarıyla. Tek yönlüdür, kullanıcının kendi dosyalarına dokunmaz. |

Kayıt dosyası bozulursa uygulama son sağlam yedeğe döner, bozuk dosyayı silmez ve durumu söyler. GitLab’dan, Rocket.Chat’ten ve yapay zekâdan gelen bilgi geçmişe yazılmaz, geri alma yalnız kullanıcının işlemlerini kapsar. Kesilen bağlantının ve kapatılan bölümün yazdıkları, eski bir işlem geri alınınca da dönmez.
