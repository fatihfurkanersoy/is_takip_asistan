# Asistan karar kaydı

[Başlangıç](README.md) · 22 Aralık 2026

**Karar** kullanıcı tarafından belirtilen ya da seçilen yönü ifade eder. **Taslak** beğenilen örnekteki davranıştır ve ayrıntısı değişebilir. **Açık** maddeler için henüz seçim yapılmadı.

## Kararlar

| Kimlik | Karar | Neden ve tasarıma etkisi |
|---|---|---|
| K01 | Çalışma adı **Asistan**. | Ürün adı, başlık, erişilebilir etiketler ve yeni dokümanlar bu adı kullanır. |
| K02 | Uygulama tek kişilik ve çevrimdışı çalışacak. | İş ve ev projeleri aynı yöntemle izlenebilmeli. Yerel kullanım için hesap, sunucu veya şirket ağı gerekmemeli. |
| K03 | Ana ekranın kapsamı **hafta**, seçili gün ilk bakıştaki ayrıntıdır. | Öncelikler gün içinde değişir. Bugünkü işler, haftanın diğer işleri, bekleyenler, toplantılar ve proje özeti kolayca bulunur. |
| K04 | Odak isteğe bağlıdır. | Tüm gün test, birkaç dakikada bir iş değişimi ve aynı konuya iki üç gün ayırma eşit derecede geçerli. Güne başlarken zorunlu odak seçtirilmez. |
| K05 | Proje bazında son durum ve iş kırılımları tutulur. | Her proje için kısa bir “Kaldığın yer” özeti görünür. Bir işi alt başlıklara ve işaretlenebilir adımlara ayırmak mümkün olmalı. |
| K06 | Yerleşik takvim, elle toplantı girişi ve toplantıdan **10 dakika önce** bildirim gerekli. | Çevrimdışı Windows bilgisayarında da çalışmalı. Google Takvim ve Outlook bağlantısı beklenmiyor. |
| K07 | Güncel görsel yön haftalık taslaktaki koyu tema, mint vurgu ve proje renkleridir. | Bilgi az metinle, tek bakışta anlaşılmalı. İleride isteğe bağlı özellikler kapatılabilmeli. Takvim temel işlevdir. |
| K08 | GitLab bağlantısı yalnız okur. | Ekip işleri, depolar ve wiki ortak alanlardır. Kişisel planlama ve yerel tamamlama GitLab’ı değiştirmez. |
| K09 | Kişisel kayıtlar yereldir. Elle giriş doğrudan kullanılabilmeli. | Ortak wiki ile kişisel proje hafızası ayrı tutulur. Kullanıcı aynı bilgiyi farklı ekranlara tekrar girmek istemiyor. |
| K10 | Yerel yapay zekâ yardımcı olabilir. Öneriler kısa olmalı. Yapay zekânın iş eklemesi kullanıcı onayına bağlı. | Uygulama yapay zekâ olmadan çalışmalı. Uzun açıklamalar ve habersiz değişiklikler kullanıcıya ek takip yükü getirir. |
| K11 | Uygulama teknolojisini Claude ve Codex birlikte değerlendirecek. | Şimdiki iş tasarım ve kararları belgelemek. Seçim [teknik değerlendirme](Teknoloji.md) sonrasında yapılacak. |

## Taslağın gösterdiği ayrıntılar

| Kimlik | Mevcut tercih | Açıklama |
|---|---|---|
| T01 | Üst çubukta Planım, Projeler, Takvim, arama ve Hızlı ekle | Başlangıç ekranı Planım. Proje kartları açılışın altında. |
| T02 | Haftalık işin günü boş kalabilir. | Bir işi güne almak, gününü kaldırmak ve günü topluca boşaltmak teslimi değiştirmez. |
| T03 | Bir anda en fazla bir açık odak gösterilir. | Hafta planına dönmek odağı korur. İş değiştirmek başka işe geçirir. Adımlar ve kaydedilen notlar her işte kalır. |
| T04 | Bekleyenler tüm haftalarda erişilebilir. | Yanıt bekleyen konu, ilgili proje ve bekleme süresi birlikte gösterilir. |
| T05 | Arayüzde tek işlem geri alınabilir. | Ayrıntılı kayıt geçmişi ve önceki haftaya geri yükleme ayrı bir ihtiyaçtır. |
| T06 | Proje fotoğrafı yerine renkli simge ve kısa son durum kullanılır. | Dört örnek proje, 12 günlük uyarı, işlemci çizimi ve kurgu tarihleri tasarım örneğidir. Proje sayısına ya da uyarı eşiğine sınır koymaz. |

## Sonraki görüşmenin gündemi

| Sıra | Açık konu | Kararı somutlaştıran örnek |
|---|---|---|
| A01 | Haftası biten açık görevler | Cuma bitmeyen rapor pazartesi otomatik devredilsin mi, yeniden planlama için ayrı mı gösterilsin? |
| A02 | Görev notu ile proje özeti | Aynı projede iki iş varken hangisinin notu alttaki proje kartına yansısın? Taslakta son kaydedilen odak notu proje özetini de güncelliyor. |
| A03 | Odak ve tamamlama | Alt adımlar açıkken ana iş bitirilebilir mi? Bir iş hafta değişse de odakta kalmalı mı? |
| A04 | Takvimin ayrıntıları | Tekrarlanan toplantılar, ay görünümü, uyku sırasında kaçırılan uyarılar ve pencere kapalıyken bildirim davranışı nasıl olmalı? |
| A05 | Hızlı kayıt | Projesi belli olmayan iş nereye düşer? Yerel bir göreve teslim tarihi nereden girilir? |
| A06 | GitLab ile yerel durum ayrıştığında | Yerelde bitirilen ve GitLab’da açık kalan iş ertesi gün nasıl gösterilir? |
| A07 | Yerel veri ve geçmiş | Markdown, veritabanı, geri alma süresi, yedekleme ve geri yükleme nasıl birleşecek? |
| A08 | İsteğe bağlı bağlantılar | Rocket.Chat’ten hangi alanlar saklanabilir? Yapay zekâ hangi kaynakları okuyabilir? İlk sürüme hangileri girer? |

## Yön değişiklikleri

- İlk araştırmada hazır araçlar ve Markdown ağırlıklı seçenekler incelendi. Son görüşmelerde temel ihtiyaç, projeler arasında geçerken sonraki adımı hatırlamak olarak netleşti.
- İki açılış alternatifi arasından gün odaklı düzen seçildi. Büyük tek görev alanı haftalık listeye dönüştü. Tek iş görünümü, kullanıcı işi seçtiğinde açılıyor.
- İlk görseldeki GitHub bağlantısının yerini kullanıcının iş akışındaki GitLab aldı. Önceki İzlek adı Asistan olarak değişti.
- [Eski araştırma raporundaki](../arsiv/reports/Sade%20proje%20g%C3%B6rev%20takip%20uygulamalar%C4%B1.md) geliştirme önerisi, sonraki ortak teknoloji değerlendirmesinde ele alınacak.
