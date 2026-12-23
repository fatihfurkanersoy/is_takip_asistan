# Kişisel kayıtlar ve dış kaynaklar

[Başlangıç](README.md) · [Kararlar](Kararlar.md) · [Teknoloji kaydı](Teknoloji.md)

Bu sayfa 1.5.0 sürümünü anlatır.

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
| Toplantı | Proje bağlantısı, başlangıç, süre, konum ve hatırlatma. Her günü için “katıldım” ayrı işaretlenir. | Pazartesi 10.00, 30 dakika, Toplantı odası |
| Not | Birkaç satırlık yazı. Bir toplantının gününe ya da doğrudan projeye aittir. | Toplantıda konuşulanlar |
| Bekleyen | Yanıt ya da dış bağımlılık, başlangıç ve kapanış bilgisi | Tedarikçinin anten fiyatı |
| Çalışma kaydı | Bir günde yapılan işin adı ve süresi. Görev, proje ve GitLab işi isteğe bağlıdır. | 23 Aralık, saha testine hazırlık, 2 saat |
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

**Ne okunur?** Ayarlar’da K projesinin adresi ve bir erişim anahtarı girilir (`read_api`, `read_user`). Uygulama 15 dakikada bir şunları okur: kullanıcıya atanmış açık işler, yerelde bir göreve ya da başlığa bağlı işler, kullanıcının gönderimleri ve birleştirilen istekleri. En son değişen işler önce istenir. Öneriler yalnız bu okumadan doğar, atananlar gelen cevapta bir kez daha denetlenir ([A24](Kararlar.md)).

**GitLab sekmesi ne okur?** Aynı bağlantıyla ama ayrı isteklerle projenin bütün açık işlerini, üyelerini, bu işlere kullanıcıların yazdığı yorumları ve üyelerin fotoğraflarını okur. Okuma, sekme ilk açılınca başlar ([A25](Kararlar.md)). Bu bilgi kayıt dosyasına, geçmişe ve yedeklere girmez; öneri, görev ya da bağlantı oluşturmaz, var olanı kaldırmaz.

| Soru | Cevabın kaynağı |
|---|---|
| Kime atanmış? | İşin atama alanı |
| Kim etiketlenmiş? | Başlık, açıklama ve kullanıcı yorumlarındaki tam `@kullanıcıadı`. Kod, adres, e-posta, sistem notu, grup etiketi ve projede olmayan adlar sayılmaz. |
| Ne zaman açılmış, son günü ne? | İşin açıldığı yerel gün ve kendi son tarihi. Tarih yoksa ya da bozuksa yerine başkası konmaz. |
| Tamamlanmış mı? | Kapalıysa ya da açıklamasındaki `Tamamlanan Kısım: done, t1, 0, 100` gibi satırın son geçerli yüzdesi 100 ise. Önce Mermaid çizimine, sonra metne bakılır. |

| Durum | GitLab sekmesi ne yapar? |
|---|---|
| Sunucuya ulaşılamıyor | Son bilgiyi okunduğu saatle gösterir, bir dakika sonra yeniden dener. |
| Sunucu beklemesini istiyor | Söylediği kadar bekler, **Yenile** de istek göndermez. |
| Üyeler ya da bazı yorumlar okunamıyor | Neyin eksik olduğunu yazar, sonraki okumada yeniden dener. |
| Erişim izni kalktı | Eldeki bilgiyi siler, nedenini yazar. |
| Bağlantı kesildi; sunucu, proje ya da hesap değişti | Ekip bilgisini ve fotoğrafları siler, yoldaki cevapları atar ([A26](Kararlar.md)). |

**Wiki nasıl bağlanır?** Proje ekranındaki Bağlantılar bölümünde **Wiki bağla** denir ve wiki’nin adresi yapıştırılır. GitLab bağlıysa ve wiki aynı sunucudaysa sayfaların adı listelenir, tıklanan sayfa tarayıcıda açılır. Ortak bir wiki’de bir klasörün adresi verilirse yalnız o klasör listelenir. Başka bir site ya da `obsidian://` adresi tek bağlantı olarak durur.

**Eşleştirme.** İş, başlığının önündeki ada göre projeye bağlanır: “X — Termokapül okuma” X projesinin işidir. Önünde ad yoksa ya da ad tanınmıyorsa işin GitLab etiketlerine bakılır. Tanınmayan adlar Ayarlar’da “X hangi proje?” diye listelenir, bir kez seçilince bekleyen ve sonradan gelen bütün işler yerini bulur. Aynı seçim öneride **Proje seç** ile ya da Projeyi düzenle ekranında da yapılır. Birden çok proje uyarsa seçim kullanıcıya kalır.

**Bir iş nasıl bağlanır?** Adresi ya da `#31` gibi numarası yeter.

| Nereye? | Nasıl? |
|---|---|
| Yeni göreve | Hızlı ekle’de cümleye ya da **GitLab işi** alanına yazılır. İş önerilerdeyse projesi, adımları ve son günü de gelir. |
| Var olan göreve | Göreve sağ tıklanır, **GitLab işi bağla** denir. |
| Projedeki başlığa | Başlığa sağ tıklanır, **GitLab işi bağla** denir. Altındaki görevler o işin parçası sayılır. |
| Öneriden | **Ekle** denir ya da öneri bir güne veya başlığa sürüklenir. |

| GitLab’da ne oldu? | Asistan ne yapar? |
|---|---|
| Yeni iş atandı | Haftanın işlerinin altında önerir, en son değişen önce gelir. 30 gündür dokunulmayan iş “eski öneri” sayılır, son günü yaklaşan sayılmaz. Eklenince açıklamadaki maddeler alt adım, teslim tarihi son gün olur. Geçilen öneri “geçilen öneriler” altında bekler. |
| Aynı ad ve projede açık bir yerel iş var | İkinci kez önermez, var olan işe bağlar. |
| Bağlı iş kapandı ya da işi anan istek birleşti | İşin satırında “bitti mi?” diye sorar. |
| Teslim tarihi değişti | Kullanıcı son günü elle değiştirmediyse izler. |
| Depoya gönderim yapıldı | Proje kartında ayrı satırda gösterir. |

**Çalışma Günlüğü’ndeki kutu.** “Bu çalışmayı GitLab’a girdim” diyen kullanıcının kendi işaretidir, yalnız bu bilgisayarda durur. Asistan GitLab’a süre girilip girilmediğini bilmez. GitLab’dan okunan süre işin bütün zamanıdır, bir kişinin bir günde harcadığı süre ondan çıkarılmaz. Bu yüzden orada sonradan yapılan değişiklik günlükte görünmez.

**Yazma sınırı.** İş ekleme, başlık düzenleme, kapatma, zaman girişi, yorum, etiket, wiki güncellemesi veya başka bir GitLab değişikliği gönderilmez. Bağlantı yokken yerel kayıtların tamamı çalışır. Son okuma zamanı Ayarlar’da yazar. Bağlantı kesilince anahtar ve öneriler silinir, görevler kalır.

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

Kapalı gelir. Ayarlar’da sunucunun adresi ve varsa erişim anahtarı girilince açılır. Bu bilgisayardaki Ollama ya da LM Studio, yerel ağdaki bir bilgisayar ya da şirketin `https://yz.sirket.com/llm` gibi bir sunucusu olabilir. OpenAI uyumlu her sunucu yeter, adresin sonundaki `/v1` gibi ekleri uygulama kendisi dener. İşlerin ve notların özet için gereken kısmı yalnız bu sunucuya gider, başka adrese yönlendirilirse izlenmez. Modelin yazdığı yalnız özet ve öneri olarak görünür. Yeni bir kayıt oluştuktan birkaç dakika sonra, en sık yarım saatte bir çalışır.

| Bölüm | Ne yapar? | Açılınca |
|---|---|---|
| Projede son durum | Kullanıcı not yazmadan çalıştıysa yapılanı tek cümleyle hatırlatır. | Açık |
| Günün özeti | Son çalışılan günü Planım’da tek cümleyle gösterir. | Açık |
| İş öner | Notlarda geçen ama listede olmayan bir işi önerir. | Kapalı |

**Nottan görev.** Toplantı ya da proje notunda **AI ile görev çıkar** denince yalnız o not ve projenin açık işlerinin adları sunucuya gider. Dönen her işin yanında dayandığı satır durur, notta karşılığı olmayan iş gösterilmez. Satırda bir gün yazıyorsa son gün olur. İşi başkasının yapacağı yazıyorsa o iş seçili gelmez. Yapay zekâ yoksa **Satırlardan görev seç** aynı işi notun satırlarıyla yapar.

| Durum | Davranış |
|---|---|
| Cevapta kayıtlarda olmayan bir sayı var, cevap uzun ya da biçimsiz | Gösterilmez. |
| Veri yok veya model kapalı | Hiçbir şey görünmez, temel akışlar çalışır. |
| Kullanıcı notu mevcut | Özet ayrı satırda durur. Kullanıcının metni değişmez. |
| İş önerisi geldi ya da nottan iş çıktı | Kullanıcı eklemeden göreve dönüşmez. |

## Saklama ve geçmiş

| Ne | Nerede | Not |
|---|---|---|
| Kayıtlar ve ayarlar | `%APPDATA%\Asistan\asistan.db` | Taşınabilir sürümde programın yanındaki `veri` klasörü |
| Günlük yedekler | aynı klasörde `yedekler/` | İlk kayıttan sonra aynı gün başlar, son 30’u saklanır. Ayarlar’dan başka yere de yedek alınır ve yedeğe dönülür. Dönmeden önce o anki kayıtlar da yedeklenir. |
| Güncelleme öncesi yedek | `yedekler/guncelleme-oncesi-…` | Yeni sürüm kayıtlara dokunmadan önce alınır, son 10’u saklanır. Yedeğe dönerken seçilebilir. |
| Geçmiş | kayıt dosyasının içinde | Son bir yıldaki her işlem. Herhangi bir ana dönülür, dönüş de geri alınabilir. |
| Örnek veriler | yalnız bellekte | Klasöre yazılmaz, kendi kayıtlarına dönünce ya da uygulama kapanınca silinir. |
| GitLab, Rocket.Chat ve yapay zekâ anahtarları | `sistem/` altında, şifreli | Güncellemede durur. Yedeğe girmez, başka bilgisayarda açılmaz. |
| Önbellek, pencerenin yeri, hata günlüğü | `sistem/` | Her güncellemede silinir. |
| GitLab sekmesinin son bilgisi ve fotoğraflar | `sistem/ekip.json` ve `sistem/ekip-fotograflari.json` | Çevrimdışı açılınca görünür. Açıklama ve yorum metni yazılmaz, yalnız kimlerin etiketlendiği durur. Fotoğraflar en çok 8 MB tutar, haftada bir yenilenir. Yedeğe girmez, güncellemede silinir. |
| GitLab sekmesindeki görünüm, kişi, ölçek ve tarihsizler seçimi | kayıt dosyasının içinde | Sunucu, proje ve hesap başına ayrıdır ([A29](Kararlar.md)). |
| Çalışma Günlüğü’nün çıktısı | pano ya da kullanıcının seçtiği `.md` dosyası | Yalnız istenince yazılır, sonradan kendiliğinden güncellenmez. İş numaraları, adresler ve iç kimlikler içinde yoktur. |
| Markdown kopyası | kullanıcının seçtiği klasörde `Asistan/` | Haftalar, projeler ve notları, Obsidian bağlantılarıyla. Tek yönlüdür, kullanıcının kendi dosyalarına dokunmaz. |

Kayıt dosyası bozulursa uygulama son sağlam yedeğe döner, bozuk dosyayı silmez ve durumu söyler. GitLab’dan, Rocket.Chat’ten ve yapay zekâdan gelen bilgi geçmişe yazılmaz, geri alma yalnız kullanıcının işlemlerini kapsar.
