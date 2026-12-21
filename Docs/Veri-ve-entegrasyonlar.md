# Kişisel kayıtlar ve dış kaynaklar

[Başlangıç](README.md) · [Kararlar](Kararlar.md) · [Teknik değerlendirme](Teknoloji.md)

## Bilgiler arasındaki ilişkiler

Aşağıdaki ayrım ekranların tutarlı davranmasını sağlar. Depolama biçimi ve alan adları ileride seçilecek.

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

Görevin kısa notu, görev değişiminde kendi üzerinde kalmalı. Proje kartına hangi notun çıkacağı [A02](Kararlar.md) kapsamında netleşecek. Son etkinlik zamanının yerel düzenleme, GitLab hareketi veya ikisinden hangisine göre hesaplanacağı da açık.

## GitLab iş akışı

Kullanıcının ekip yapısında iş planlama ve geliştirme farklı depolarda yürür. **K**, **X**, **Y** ve **Z** burada örnek adlardır.

| Kaynak | Ne öğrenilebilir? | Sınır |
|---|---|---|
| Ortak K projesindeki işler | Başlık, açıklama, etiketler, kilometre taşı, teslim tarihi, durum ve kaydedilmiş süre | İş başlığı kaynaktaki hâliyle gösterilebilir. Süre haftalık girilebildiği için günlük ilerlemeye tek başına kanıt sayılmaz. |
| X, Y ve Z kod depoları | Dal, gönderim, commit ve birleştirme hareketleri | Bir gönderim tek başına belirli bir işin bittiği anlamına gelmez. |
| Proje wiki’si | Ekip dokümanına bağlantı ve izinli okuma | Kişisel notların otomatik yayınlanacağı bir hedef yoktur. |

**Önerilen eşleştirme.** Önce K’daki proje etiketi ile depo adını eşleştir. Takım ve iş türü etiketlerini yardımcı bilgi olarak kullan. Birden çok iş aynı projeye aitse açık iş numarasına bak. Belirsiz bağları kullanıcıya öneri olarak göster. Etiket düzeni ve otomatik eşleştirme ayrıntıları deneme verisiyle doğrulanacak.

**Yazma sınırı.** İş ekleme, başlık düzenleme, kapatma, zaman girişi, yorum, etiket, wiki güncellemesi veya başka bir GitLab değişikliği gönderilmez. Bağlantı yokken kişi yerel kayıtlarına ulaşabilmeli. Dış bilginin son okunma zamanını göstermek bir tasarım önerisidir.

## Rocket.Chat

Kullanıcı seçtiği mesajları ilgili projeyle ilişkilendirmek istiyor. İletilen çalışma koşulunda mesajlar altı ay sonra silinebiliyor. Bu yüzden yalnız bağlantı veya ID saklamak kalıcı bağlam sağlamayabilir.

- Öncelikli ihtiyaç, seçilen mesajın kaynağını ve tarihini projeyle ilişkilendirmek.
- Mesaj metni, gönderen, bağlantı ve mesaj kimliğinin hangilerinin tutulabileceği kurumun saklama düzenine göre netleştirilecek.
- Elle ekleme ile başlanması bir seçenek. Otomatik erişim, kapsam ve ilk sürüm kararı açık. Örnekteki mesaj kurgusaldır.

## Yerel yapay zekâ

Kısa bir günlük öneri veya yeni bir geliştirme hareketine dayalı tek cümlelik durum önerisi düşünülebilir. Kullanıcı elle çalışmaya devam edebilmeli. Bir işin oluşması için açık onay gerekir. Kişisel içeriğin dışarı gönderilmesi planlanmadı.

| Durum | Önerilen davranış |
|---|---|
| Tek bir işe güvenilir bağlantı var | Kaynağıyla birlikte kısa öneri göster. |
| Bağlantı belirsiz | Eşleştirmeyi kullanıcıya bırak. |
| Veri yok veya model kapalı | Elle düzenleme ve temel akışlar çalışır. Uydurma özet gösterme. |
| Kullanıcı notu mevcut | Öneriyi ayrı tut. Kullanıcının yazdığı metni kendiliğinden değiştirme. |

## Saklama ve geçmiş

Yerel erişim ve kişisel alan ayrımı temel gereksinimdir. Markdown, mevcut Obsidian ve wiki alışkanlığı nedeniyle tercih edilen seçeneklerden biridir. Kaynak dosyalar, arama indeksi, yerel veritabanı ve sürüm geçmişinin nasıl birleştirileceği kararlaştırılmadı.

Taslaktaki **Geri al** yalnız son desteklenen değişikliği hemen geri alır. Araya başka bir eylem girince seçenek kaybolabilir. Bir hafta önceki proje durumuna dönmek, yedekleme ve silinen kayıtları geri getirmek için kalıcı bir çözüm ayrıca değerlendirilecek. Uygulamanın kaynak kodunu tutan Git deposu ile kişinin ilerideki kayıt alanı ayrı konulardır.
