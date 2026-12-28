# Chat ekranı

[Onaylanan taslak kaynağı](Kaynak/chat-gun-ozeti.html) · [Örnek konuşmalar](Chat-ornek.json) · [Kararlar](../Kararlar.md) · [Akışlar](../Akislar.md#chat-sekmesi) · [Tasarım rehberi](README.md)

**1.13.1 ile yayımlandı.** Kullanıcı sekiz projeli Gün özeti görünümünü, açılan konuşma ayrıntısını ve fotoğraf önizlemesini beğendi. Arama ve Özelleştir bu görünümün üzerine kuruldu. Bugünkü hâli [akışlarda](../Akislar.md#chat-sekmesi), ekranın kodu [ui/chat](../../app/src/ui/chat) içinde.

[HTML kaynağı](Kaynak/chat-gun-ozeti.html) onaylanan prototipin değiştirilmemiş parçasıdır. Bazı simge ve stil ayarları özgün görüntüleyiciye bağlıdır. Görsel hiyerarşi ve etkileşimler için kullan. Sonradan eklenen arama, arşiv ve ayarların görünümü bu belgede, kuralları [karar kaydındadır](../Kararlar.md) (K79–K87, K91, K92, A71–A79).

## Gün özeti

Planım, Projeler, Takvim, Çalışma Günlüğü ve GitLab aynı yerde kalır. GitLab’ın hemen sağına **Chat** eklenir. Menü seçimi çelik mavisi, proje adı ve simgesi kendi rengindedir. Genel arama, zil, Ayarlar ve Hızlı ekle yerini korur.

| Sıra | Görünüm | Etkileşim |
|---|---|---|
| 1 | Solda gün, altında kapsanan tarihler, son başarılı kontrol ve eksik kaynak varsa sayısı. Sağda **Tümü**, **@ben**, **@all**, **Özel**, **Özelleştir** | Kısayol tek hamlede görünümü daraltır. **Tümü** hızlı seçimi kaldırır. Durum ayrıntısı hangi kaynağın eksik olduğunu gösterir. |
| 2 | **Mesajlarda ara** alanı, **Filtreler** ve **Yenile** | Yazmaya başlayınca sonuçlar aynı yerde açılır. Yalnız kişiye veya tarihe göre de aranabilir. **Tüm mesajlar** boş sorguyla açılabilir. |
| 3 | Yan yana en fazla iki öncelikli konu | Birinde kesinleşmiş toplantı veya değişiklik, diğerinde geri dönüş bekleyen önemli iş gösterilebilir. Bir tane varsa genişler. Sığmayan değişiklik, geciken ve önceki günlerden açık kalan iş hemen altta iki sütunlu sık satırlarla durur (A79). Bugün gelenler **Diğer bekleyenler (n)** ile açılır. Hepsi aşağıda projesinde de bulunur. |
| 4 | Seçili konunun kaynağı, yalnız açıldığında | Üst karttan açılırsa kartların altında, listeden açılırsa basılan satırın altında, tablodan açılırsa ilgili projenin hemen altında yer alır. Yeni bir konu seçince önceki ayrıntı kapanır. |
| 5 | **Haftanın teslimleri** çizgisinde öne çıkan üç tarih | Tarih, iş ve proje birlikte. Daha fazlası için **Tüm tarihler**. Tarihe basınca dayanak mesajı açılır. Tarihsiz incelemelere sahte tarih konmaz. |
| 6 | **Projelerde son durum** tablosu | Proje adına basınca o başlıktaki konular, hücredeki işe basınca yalnız o konu açılır. Bir konuya farklı yerlerden ulaşılsa da seçimi aynıdır. |

**Sayılar.** Mesaj sayısı benzersiz kaynak iletilerini, konu sayısı birleştirilmiş konuşma konularını ifade eder. Üst kart ve teslim çizgisi alttaki konuların kısa yollarıdır. Onaylananlar yeniden önerilmez. Açık bir iş hafta değişti diye kapanmaz. Yalnız bilgi amaçlı gelişmeler son bakıştan sonra özetlenir, ayrı ayrı temizlenmeleri gerekmez.

**Dar pencere.** Kartlar alt alta, her proje kendi başlığı altında aynı üç sütunun etiketli satırlarına dönüşür. Yorumlar ana mesajın altına iner. Arama, görünümü temizleme ve Özelleştir klavyeyle de erişilebilir. İki tema, uygulamadaki yazı tipleri ve yakınlaştırma kullanılır. Yenileme açık kaynağı, kaydırma konumunu veya yazılan metni bozmaz.

## Sekiz projeli referans

Örnek anı 5 Ocak 2027 Salı 12.00. Son taslaktaki iki günün **19 kanalı ve 5 özel konuşması** 55 mesaj, 30 konu içerir. İlk beş proje Asistan’da kayıtlıdır. Test Standı, Gösterge Paneli ve Ağ Geçidi sadece Chat’te vardır. İlk eşitlemede 14 gün alınır. Sonraki mesajlar eklenir ve öncekiler arşivde kalır. [Geçmişte arama](../Akislar.md#chatte-aramak) yalnız AI’a açıkça sorulduğunda ilk kapsamdan daha eski döneme uzanır. Daha önce getirilmiş metinler yerelde aranabilir.

| Proje | Benden beklenen | Toplantı ve tarihler | Gelişmeler |
|---|---|---|---|
| Motor ECU | CAN kesintisi, #428 sınır değerleri | v3.8 işini bildir · 6 Ocak 16.00 | Soğuk test raporu v2, P0606 kapandı |
| Batarya | 12. hücreyi karşılaştır | Bugün 15.30 test toplantısı, 7 Ocak doküman teslimi | BMS v2.6 ertelendi, dengeleme grafikleri |
| Telemetri | GPS boşluğu, DBC eşlemesi | 8 Ocak 12.00 SIM listesi | Rota toplantısı iptal, ölçüm raporu v2 |
| Sensör Kartı | ADC gürültüsü | 7 Ocak 14.00 kalibrasyon tablosu | Rev C pin dizilimi |
| Şarj Ünitesi | CCS zaman aşımı | 6 Ocak 10.00 istasyon toplantısı | v1.9 laboratuvar paketi |
| Test Standı | HIL senaryosu #517 | 7 Ocak 09.00 stand rezervasyonu | Gece testi geçti |
| Gösterge Paneli | Buzlanma simgesi | 8 Ocak 15.00 Türkçe metinler | Gece teması değişti |
| Ağ Geçidi | 0x321 yönlendirmesi | Ağ toplantısının saati belirsiz | Gece vardiyasına duyuru |

[Chat-ornek.json](Chat-ornek.json) içindeki kimlikler, konuşmalar ve dosya adları kurgusaldır. Dosya gerçek bir API yanıtı değildir. `users`, `rooms` ve `messages` deneme girdileridir. `expected` yalnız karşılaştırma içindir, modele verilmez. Metinlerin kelimesi kelimesine tutması gerekmez. Beklenen başlık, eylem, tarih, kaynak ve yanlış atama yapılmaması denetlenir. Eklerin yalnız adları var. Görsel testte yerel bir örnek JPEG kullanılır.

## Konuşma ve fotoğraf

- İlk örnek açılışında **Batarya testi** ile **CAN kesintisini incele** öndedir. Fotoğrafı ve üç yorumu göstermek için örnek modda ikinci kart açıktır. Gerçek kullanımda ayrıntı kapalı başlar.
- Kaynak başlığında Chat projesi, gerçek kanal veya özel konuşma, varsa Asistan bağlantısı yer alır. Solda gönderen, zaman, özgün mesaj, dosyalar ve fotoğraf vardır. Sağda yanıtlar tarih sırasındadır. Uzun konuşmada karara dayanak yanıt görünür, diğerleri **Tüm yorumları göster** ile açılır. Aramadan gelindiyse eşleşen yanıt açılır.
- Özgün yorumlar ana mesaja bağlı kalır. AI’ın aynı konuyla ilişkilendirdiği diğer iletiler **İlgili mesajlar** altında, geldikleri oda ve zamanla gösterilir. Kaynaktan ayrılmış yapay bir alıntı üretilmez.
- **Büyüt** fotoğrafı Asistan içinde açar. Tekerlek, çift tık ve artı/eksiyle yakınlaştırma, sürüklemeyle gezinme, **Sığdır**, **Esc** ve kapat düğmesi vardır. Kapanınca odak aynı fotoğrafa döner. Hata durumunda dosya adı ve gerekçe kalır. Tarayıcı kendiliğinden açılmaz.
- **Rocket.Chat’te aç** ayrı bir eylemdir. Gerçek istemcinin mesajı okundu sayabileceği belirtilir. Asistan içindeki **Geç**, **Takip et**, **Planım’a al** ve **Takvime ekle** işlemleri sohbet uygulamasına yanıt göndermez.
- **Planım’a al** formunun üstünde üç hap durur: **Yeni görev**, **Var olan göreve bağla**, **İş açmadan sakla**. Formun geri kalanı seçime göre değişir (K91).
- Yapay zekâ izni istenirken gün özetinin üstünde tek bir kart çıkar: sunucunun adı, iki anahtar ve iki düğme (K92). Yanıtlanınca kalkar.

## Her mesajı bulmak

Gün özetinde AI’ın seçtiği konular görünür. **Tüm mesajlar** içinde eşitlenmiş özgün mesajlar, yorumlar, kullanıcının kendi yazdıkları, özel mesajlar ve bilgi paylaşımları bulunur. Geçilen veya işi alınan bir mesaj da aranabilir. Model çalışmasa bile sonuçlar hazırdır. Son kontrolde tamamlanan dönem ve eksik kaynaklar görünür. Sonuç yoksa **Bu bilgisayardaki arşivde bulunamadı** yazılır. Normal arama ve filtreler eski iletileri sunucudan getirmez.

1. Serbest metin, tırnak içindeki ifade, gönderen, konuşulan kişi, etiketlenen kişi, kanal, Chat projesi, bağlı Asistan projesi, tarih ve ek türü birleştirilebilir. Gönderen yalnız yazarı, **Konuştuğum kişi** o kişiyle özel konuşmanın iki yönünü, **Etiketlenen** gerçek etiketleri kapsar.
2. Farklı alanlar birlikte sağlanır. Aynı alanda birkaç kişi veya kanal seçildiyse herhangi biri yeterlidir. Örneğin **Mert + @ben** aynı mesajdaki gönderen ve etiket koşuludur. Yanıt metni üzerinden bulunan bir sonuç bağlamıyla açılır. Diğer mesajlar sonuç sayısına karışmaz.
3. **@ben** kullanıcı kimliğinden, **@all** genel etiketten gelir. **@here** ayrı seçilebilir. **Özel** oda türüdür. **Tümü** hızlı seçimi, **Temizle** tüm koşulları kaldırır. Ayrı **Özete dön** komutu önceki konuma döner.
4. Sonuçlar en yeniden eskiye sıralanır. Gönderen, tarih, kanal veya özel konuşma, vurgulanmış bölüm ve ek adı görünür. **Konuyu aç** ana mesajı ve yorumları getirir. **Planım’a al**, **Notlara al**, **Takip et** AI’ın seçmediği bir sonuçta da çalışır.
5. Doğal dilde **AI ile bul** isteğe bağlıdır. Örneğin “Bugün Ece’nin gönderdiği son filo raporu hangisiydi?” sorusunu görünür tarih, gönderen ve dosya filtrelerine çevirir. “Fren veya batarya” seçenek, “batarya hariç” ise hariç tutma koşulu olur, ikisi de sonuçların üstünde görünür ve ayrı ayrı kaldırılır (A85). Örnekte 11.05’teki `filo_v2.pdf` ve Ece’nin düzeltme yorumu öne çıkar. İlk dosya aynı konuşmada kalır. Aynı isimli iki kişi varsa ikisini sunar. Model sorguyu çözemediğinde kullanıcı normal aramaya devam edebilir.

**Mert’in gönderdiği kaydı bulmak.** Gün özetinde **@ben** seçildiğinde Mert’in doğrudan etiketlediği CAN kesintisi konusu görünür. **Tüm mesajlar** açılınca seçili filtre korunur. Gönderen olarak Mert seçildiğinde fotoğraflı ilk mesaj eşleşir. Konuyu açınca ertesi sabah yazdığı yorum ve `arac17_0501.blf` de görünür. Yalnızca dosyayı aramak isteyen kişi **@ben** seçimini kaldırıp `.blf` yazar. Sonuç bu kez yorumdur. İki filtreyi birlikte açık tutarsa “Aynı mesajda eşleşme yok” uyarısı ve **@ben filtresini kaldır** seçeneği sunulur. Arama kendiliğinden genişlemez.

### Üç ay önceki rapor

**“Ece’nin araç testlerinde paylaştığı T-38 fren raporunun en güncel hali hangisi?”** Önce yerel arşivin tamamı aranır. Rapor kurulumdan sonra eşitlenmişse üç ay geçse bile yeniden indirilmeye gerek kalmaz. Sonuç yoksa o ana kadar bakılan kapsam görünür. Arka planda geçmiş taraması başlamaz.

Kullanıcı **AI ile bul** içinde “Eski mesajları da tara” diye devam eder. Önceki sorudaki rapor ve kişi korunur. **Rocket.Chat geçmişinde aranıyor · Son 6 ay · Durdur** görünür. Tek seferde “Üç ay önce Ece’nin paylaştığı T-38 fren raporunu bul” da denebilir. Bu durumda AI belirtilen tarihe doğrudan bakar.

Örnekte Chat takibi 5 Ocak 2027’de başlatılır. İlk okumanın erişemediği ekim dönemini sınamak için örnek sunucuya aşağıdaki üç ileti eklenir. Bunlar 5 Ocak’taki günlük özete girmez.

| Tarih | #araç-testleri | Arama sonucu |
|---|---|---|
| 5 Ekim 2026 | Ece, “T-38 fren raporu ektedir.” · `T38_fren_v1.pdf` | İlk paylaşım |
| 6 Ekim 2026 | Ece, ilk mesaja yanıt olarak “Ölçüm birimini düzelttim, bu sürümü kullanın.” · `T38_fren_v2.pdf` | Önerilen dosya ve gerekçesi |
| 8 Ekim 2026 | Mert, “Bendeki eski kopya bu.” · `T38_fren_v1.pdf` | Daha sonra paylaşılan eski kopya |

Sonuçta **T38_fren_v2.pdf · Ece · 6 Ekim 2026** görünür. **Neden bu sürüm?** düzeltme yorumunu, **Konuyu aç** ilk mesajla birlikte yanıtları gösterir. Dosya silinmişse adı ve erişim durumu yazılır. İçeriği okunmuş gibi anlatılmaz.

Bulunan mesaj ve yorumlar bilgisayarda saklanır. Ertesi gün kullanıcı normal aramaya `T38_fren` yazınca kayıtlar çevrimdışıyken bile görünür. PDF’nin adı görünür, dosyayı açmak erişim ve bağlantı gerektirebilir. **AI ile bul** içinde “Sunucudaki son hâlini tekrar kontrol et” denirse sonuç yenilenir.

Kullanıcı açıkça **geçen hafta** derse o hafta korunur. Eşleşme yoksa **Geçen hafta bulunamadı** gösterilir. Daha geriye gitmek için kullanıcı AI’a yeni bir talep verir.

## Özelleştir

Chat başlığından açılır. Varsayılanlar kullanılabilir, kurulumda kanal seçilmez. İlk açılan bölüm **Gruplar ve projeler**. Diğer bölümler aynı ekrandadır. **Kaydet ve dön** değişen tercihleri uygular. **Vazgeç** önceki durumu korur. Kaydedilmemiş taslak varken sessizce ayrılmaz.

| Bölüm | Kullanıcının değiştirebildiği | Önerilen ilk davranış |
|---|---|---|
| Gruplar ve projeler | Kaynak kanalı bul, Chat başlığını değiştir, yeni bir Chat başlığı oluştur, Asistan projesi bağla veya kaldır, AI önerilerini ayrı ayrı ya da topluca seç | Konuya göre grupla. Kesin olmayanlar **Diğer** altında kalır. Elle seçim üzerine yazılmaz. |
| Görünüm | Öncelikli konu sayısı, satır sıklığı, proje sırası, haftanın teslimleri, bilgi amaçlı gelişmeler | İki öncelik, üç teslim, acil konulu projeler önce. Bilgi gizlenirse aramada kalır. |
| İlgi ve takip | Önemli kişiler, ürün kodları ve anahtar kelimeler, sessiz gruplar, kanalın amacı, bekleyen yanıt süresi | Özel istekler ve doğrudan etiketler öncelikli. Genel duyuru tek başına atama sayılmaz. Sessize alma yalnız öne çıkarmayı etkiler. |
| Arama | Geçerli sorguyu kaydet, düzenle, sil. Geçmişi taratırken tarih yazılmazsa bakılacak aralığı 1, 3 veya 6 ay seç | Gün özeti. Tarihsiz geçmiş talebi için 6 ay önerilir. Kayıtlı arama ve filtreler yalnız bilgisayarda çalışır. |
| Takvim ve uyarılar | Toplantı önerileri, eksik süre için düzenlenebilir öneri, değişiklik uyarıları, sessiz saatler | Onayla ekle. Zil yalnız önemli değişikliği toplar. Gerçek toplantının mevcut 10 dakika önce hatırlatması korunur. |
| Eşitleme ve gizlilik | Sıklık, duraklatma, özel mesajlar, AI izinleri, görsel yükleme, arşiv bilgisi ve temizleme | İlk okumada 14 gün, standart hız, özel mesajlar dahil. Arşiv büyümeye devam eder. Ekler otomatik arşivlenmez. |

### Arşiv bilgisi

**Özelleştir → Eşitleme ve gizlilik → Bu bilgisayardaki arşiv** altında takibin başladığı gün, ilk okumanın alt sınırı, en eski kayıt, eksik dönemler, son başarılı kontrol, ileti sayısı ve disk kullanımı bulunur. Eski bir AI sorgusu tek bir ekim mesajı bulduğunda ekimden beri tüm aylar alınmış gibi gösterilmez.

Uygulama uzun süre kapalı kaldıysa **Eksik günler tamamlanıyor** yazılır. Hazır sonuçlar hemen aranabilir. **Arşivi temizle** seçili dönem, özel konuşmalar veya bu hesabın tamamı için etkilenecek ileti sayısını gösterir. Açık onay sonrası yerel kayıtlar kaldırılır. Rocket.Chat ve daha önce onaylanan kişisel kayıtlar değişmez.

### Araç testlerini taşıma

`#araç-testleri` Rocket.Chat’teki kanaldır. **Telemetri** o kanaldaki rapor için örnekte önerilen Chat başlığıdır. Bu başlık Rocket.Chat’te kanalın üst grubu olduğu anlamına gelmez.

1. **Özelleştir → Gruplar ve projeler** içinde `araç-testleri` diye ara. Satırda gerçek kanal adı, örnek eşleşme gerekçesi, **Chat’te göster** ve **Asistan’a aktarırken** ayrı görünür.
2. **Chat’te göster → Test Standı** seçilirse `M30` ve `M31` birlikte taşınır. Örnekte Telemetri 5 konudan 4’e, Test Standı 3’ten 4’e geçer. Toplam 30 kalır. Kaynak kanalın adı ve önceki kişisel kayıtlar değişmez.
3. **Asistan’a aktarırken** için bağımsız olarak örneğin **Motor ECU** seçilebilir. Bu yalnız sonraki görev, toplantı ve not formunun önerilen projesini değiştirir. **Projesiz** ve **Konuya göre** ayrı seçimlerdir.
4. Çok projeli bir odada kanal kuralı yerine konunun menüsünden **Yalnız bu konuyu taşı** kullanılabilir. **Otomatiğe dön** ilgili istisnayı kaldırır. Başlığı değiştirmek, kişisel bir proje oluşturmayı gerektirmez.
5. Uygun başlık yoksa aynı listede **Yeni Chat başlığı** ile örneğin **Saha denemeleri** oluşturulabilir. Başlığı yeniden adlandırmak veya kanala yerel bir görünen ad vermek mümkün olur. Arama hem bu adı hem özgün kanal adını bulur. Kaydetmeden önce etkilenecek konu sayısı görünür.
