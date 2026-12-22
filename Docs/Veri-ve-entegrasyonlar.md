# Kişisel kayıtlar ve dış kaynaklar

[Başlangıç](README.md) · [Kararlar](Kararlar.md) · [Teknoloji kaydı](Teknoloji.md)

Bu sayfa 1.1.0 sürümünün davranışını anlatır.

## Bilgiler arasındaki ilişkiler

Aşağıdaki ayrım ekranların tutarlı davranmasını sağlar. Tabloların alanları [model.ts](../app/src/core/model.ts) içindedir.

| Kavram | Anlamı | Örnek |
|---|---|---|
| Proje | Kişisel çalışma alanı, kısa son durum, ilgili kaynaklar | Motor ECU |
| Proje başlığı | Aynı konudaki görevlerin grubu | CAN haberleşmesi |
| Görev | Tek kimliği olan bir iş. Proje ve plan ekranı aynı kayda bakar. | CAN hattını yükte test et |
| Görev alt başlığı ve adım | Bir işin kendi içindeki gruplar ve tamamlanabilir maddeler | Hazırlık → Akım probunu kalibre et |
| Plan haftası ve günü | Üzerinde çalışılmak istenen hafta ve isteğe bağlı tarih | 21–27 Aralık, gün henüz belirsiz |
| Teslim tarihi | İşin son günü. Takvimde ayrıca görünür. | 24 Aralık |
| Toplantı | Proje bağlantısı, başlangıç, süre ve hatırlatma | Pazartesi 10.00, 30 dakika |
| Bekleyen | Yanıt ya da dış bağımlılık, başlangıç ve kapanış bilgisi | Tedarikçinin anten fiyatı |
| Odak | Kullanıcının seçtiği açık göreve bağlantı. Seçimsiz durum geçerlidir. | Bugün planlanmamış bir test de açılabilir. |
| Görev notu / proje özeti | Biri işe dönerken, diğeri projeler arasında geçerken okunur. | “Grafik kaldı” / “Paket kaybı %1’e düştü” |

**Önemli ayrım.** Kullanıcı pazartesi planladığı işi çarşambaya taşırsa teslim günü perşembe kalır. Toplantı saati, dış işin durumu ve odak seçimi ayrı bilgilerdir. Günün boşaltılması bir silme işlemi değildir.

Görevin kısa notu, görev değişiminde kendi üzerinde kalır. Proje kartı kullanıcının en yeni izini gösterir ([A02](Kararlar.md)). Karttaki tarih o izin tarihidir. GitLab’da daha yeni bir hareket varsa altında ayrı satırda görünür ve proje “uzun süredir dokunulmadı” sayılmaz.

## GitLab iş akışı

Kullanıcının ekip yapısında iş planlama ve geliştirme farklı depolarda yürür. **K**, **X**, **Y** ve **Z** burada örnek adlardır.

| Kaynak | Ne öğrenilebilir? | Sınır |
|---|---|---|
| Ortak K projesindeki işler | Başlık, açıklama, etiketler, kilometre taşı, teslim tarihi, durum ve kaydedilmiş süre | İş başlığı kaynaktaki hâliyle gösterilebilir. Süre haftalık girilebildiği için günlük ilerlemeye tek başına kanıt sayılmaz. |
| X, Y ve Z kod depoları | Dal, gönderim, commit ve birleştirme hareketleri | Bir gönderim tek başına belirli bir işin bittiği anlamına gelmez. |
| Proje wiki’si | Ekip dokümanına bağlantı | İçeriği okunmaz, tarayıcıda açılır. Kişisel notlar oraya yazılmaz. |

**Ne okunur?** Ayarlar’da K projesinin adresi ve bir erişim anahtarı girilir (`read_api`, `read_user`). Uygulama 15 dakikada bir şunları okur: kullanıcıya atanmış açık işler, yerelde bir göreve bağlı işler, kullanıcının gönderimleri ve birleştirilen istekleri.

**Eşleştirme.** İş, başlığındaki ön eke ve etiketlerine göre projeye bağlanır: “X — Termokapül okuma” X projesinin işidir. Projenin adı farklıysa Projeyi düzenle ekranındaki GitLab etiketleri ve kod depoları önceliklidir. Birden çok proje uyarsa seçim yapılmaz, öneride **Proje seç** görünür.

| GitLab’da ne oldu? | Asistan ne yapar? |
|---|---|
| Yeni iş atandı | Haftanın işlerinin altında önerir. Eklenince açıklamadaki maddeler alt adım, teslim tarihi son gün olur. |
| Aynı ad ve projede açık bir yerel iş var | İkinci kez önermez, var olan işe bağlar. |
| Bağlı iş kapandı ya da işi anan istek birleşti | İşin satırında “bitti mi?” diye sorar. |
| Teslim tarihi değişti | Kullanıcı son günü elle değiştirmediyse izler. |
| Depoya gönderim yapıldı | Proje kartında ayrı satırda gösterir. |

**Yazma sınırı.** İş ekleme, başlık düzenleme, kapatma, zaman girişi, yorum, etiket, wiki güncellemesi veya başka bir GitLab değişikliği gönderilmez. Bağlantı yokken yerel kayıtların tamamı çalışır. Son okuma zamanı Ayarlar’da yazar. Bağlantı kesilince anahtar ve öneriler silinir, görevler kalır.

## Rocket.Chat

Kullanıcı seçtiği mesajları ilgili projeyle ilişkilendirmek istiyor. İletilen çalışma koşulunda mesajlar altı ay sonra silinebiliyor. Bu yüzden yalnız bağlantı veya ID saklamak kalıcı bağlam sağlamayabilir.

Proje ekranındaki **+** ile mesajın metni, göndereni, tarihi ve istenirse bağlantısı ya da kimliği elle saklanır. Kayıt yalnız bu bilgisayarda durur. Rocket.Chat’e otomatik erişim yoktur. Saklanan metnin kurum kurallarına uygunluğu kullanıcının sorumluluğundadır.

## Yerel yapay zekâ

Kapalı gelir. Ayarlar’da Ollama ya da LM Studio adresi girilince açılır. Bu bilgisayar ve yerel ağ dışındaki adresler reddedilir. Yeni bir kayıt oluştuktan birkaç dakika sonra, en sık yarım saatte bir çalışır.

| Bölüm | Ne yapar? | Açılınca |
|---|---|---|
| Projede son durum | Kullanıcı not yazmadan çalıştıysa yapılanı tek cümleyle hatırlatır. | Açık |
| Günün özeti | Son çalışılan günü Planım’da tek cümleyle gösterir. | Açık |
| İş öner | Notlarda geçen ama listede olmayan bir işi önerir. | Kapalı |

| Durum | Davranış |
|---|---|
| Cevapta kayıtlarda olmayan bir sayı var, cevap uzun ya da biçimsiz | Gösterilmez. |
| Veri yok veya model kapalı | Hiçbir şey görünmez, temel akışlar çalışır. |
| Kullanıcı notu mevcut | Özet ayrı satırda durur. Kullanıcının metni değişmez. |
| İş önerisi geldi | Kullanıcı eklemeden göreve dönüşmez. |

## Saklama ve geçmiş

| Ne | Nerede | Not |
|---|---|---|
| Kayıtlar | `%APPDATA%\Asistan\asistan.db` | Taşınabilir sürümde programın yanındaki `veri` klasörü |
| Günlük yedekler | aynı klasörde `yedekler/` | İlk kayıttan sonra aynı gün başlar, son 30’u saklanır. Ayarlar’dan başka yere de yedek alınır ve yedeğe dönülür. Dönmeden önce o anki kayıtlar da yedeklenir. |
| Geçmiş | kayıt dosyasının içinde | Son bir yıldaki her işlem. Herhangi bir ana dönülür, dönüş de geri alınabilir. |
| Örnek veriler | yalnız bellekte | Klasöre yazılmaz, kendi kayıtlarına dönünce ya da uygulama kapanınca silinir. |
| GitLab anahtarı | `sistem/` altında, şifreli | Yedeğe girmez, başka bilgisayarda açılmaz. |
| Markdown kopyası | kullanıcının seçtiği klasörde `Asistan/` | Haftalar ve projeler, Obsidian bağlantılarıyla. Tek yönlüdür, kullanıcının kendi dosyalarına dokunmaz. |

Kayıt dosyası bozulursa uygulama son sağlam yedeğe döner, bozuk dosyayı silmez ve durumu söyler. GitLab’dan ve yapay zekâdan gelen bilgi geçmişe yazılmaz, geri alma yalnız kullanıcının işlemlerini kapsar.
