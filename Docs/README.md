# Asistan

Kişisel, çevrimdışı proje ve görev takibi · Sürüm 1.13.3 · 28 Aralık 2026

**[Kararlar](Kararlar.md)** · [Akışlar](Akislar.md) · [Tasarım](Tasarim/README.md) · [Kod](../app/README.md)

Asistan, işlerini planlamana, farklı uygulamalardan gelen önemli konuları tek yerde izlemene ve çalıştığın süreyi bir kez yazıp GitLab’daki işine aktarmana yardım eder. Bir mesaj ya da kâğıda alınan bir not arada kaybolmaz, iş değiştirince kaldığın yeri hatırlarsın.

Kendi işini izleyen biri, ekip üyesi ya da ekip lideri kullanabilir. Sana atanan işleri ve ekibinkileri görürsün, hangisini ne zaman yapacağına sen karar verirsin. Kişisel planın kimseyle paylaşılmaz. Hiçbir şey bağlamadan da planlama ve günlük çalışır.

| Ekran | Yanıtladığı soru |
|---|---|
| Planım | Bu hafta ne yapacağım, bugün hangi işe döneceğim? |
| Projeler | Nerede kaldım, hangi notlar ve kararlar önemli? |
| Takvim | Hangi toplantıya katılacağım, hangi teslim yaklaşıyor? |
| [Çalışma Günlüğü](#çalışma-günlüğü) | Hangi gün neye ne kadar zaman ayırdım, GitLab’a ne kadarı işlendi? |
| [GitLab](#gitlab-sekmesi) | Bana ve ekip arkadaşlarıma hangi işler verilmiş? |
| [Chat](#chat-sekmesi) | Hangi istek, tarih değişikliği ya da karar gözümden kaçabilir? |

![Planım’da solda gecikenler, bugünün ve haftanın işleri ile altı projenin son durumu, sağda günün toplantıları ve Issues](Uygulama/plan.png)

## Kur ve başla

1. [Releases sayfasından](https://github.com/fatihfurkanersoy/is_takip_asistan/releases/latest) `Asistan-Kurulum-1.13.3.exe` dosyasını indir ve çalıştır. Kurulum internet ve yönetici izni istemez. Kurmadan kullanmak için `Asistan-Tasinabilir-1.13.3.zip` dosyasını indirip bir klasöre aç. Program imzasız olduğu için Windows uyarırsa **Ek bilgi**, sonra **Yine de çalıştır** de.
2. İlk açılışta [kurulum adımları](Akislar.md#kurulum-adımları) GitLab’ı, lokal yapay zekâyı ve projelerini sorar. Her adım atlanır. Önce denemek istersen **Örnek verilerle gez** de, örnekler kendi kayıtlarınla karışmaz.
3. `Ctrl N` ile aklındakini yaz. Aşağıdaki satırlar alanları kendisi doldurur. GitLab bağlıysa [uyan iş ve projesi de](Akislar.md#hızlı-ekle) kendiliğinden gelir.
4. Pencereyi kapatınca Asistan saatin yanında bekler ve toplantıdan 10 dakika önce haber verir. Tamamen kapatmak için simgeye sağ tıkla, **Çıkış** de.

**Güncellemek.** Eskisini kaldırmadan yeni kurulum dosyasını çalıştır. Kayıtların, ayarların ve bağlantıların durur, programın geri kalanı sıfırdan kurulur. Taşınabilir sürümde yeni zip’i aynı klasörün üstüne aç.

| Yazılan | Olan |
|---|---|
| `yarın 14:00 Batarya toplantısı 45 dk @Toplantı odası` | Yarına 45 dakikalık toplantı, Batarya projesinde, konumu Toplantı odası |
| `raporu cumaya kadar yaz` | Bu haftaya görev, son gün cuma |
| `haftaya salı #motor sayaçları sıfırla` | Gelecek salıya görev, Motor ECU projesinde |
| `#31 ölçümü tekrarla` ya da işin adresi | Bu haftaya görev, GitLab’daki 31 numaralı işe bağlı |
| `bekle: tedarikçiden anten fiyatı` | Bekleyenlere kayıt |

| Kısayol | İş |
|---|---|
| `Ctrl N` · `Ctrl K` | Hızlı ekle · ara |
| `Ctrl Alt H` | Başka programdayken hızlı ekle |
| `Ctrl Z` · `Ctrl Y` | Geri al · yinele |
| `1` – `6` · `←` `→` · `B` | Ekranlar · önceki ve sonraki gün · bugün |
| `Alt ↑` · `Alt ↓` | Seçili işi listede taşı |
| `Ctrl V` | Proje sayfasında, kopyaladığın Rocket.Chat mesaj bağlantısını sakla |
| `Ctrl +` · `Ctrl -` · `Ctrl 0` | Yazıyı büyüt · küçült · ekrana göre ayarla |

## Çalışma Günlüğü

![Çalışma Günlüğü’nde günlerin işleri, süreleri ve GitLab kutuları, sağda dönemin özeti ve kayıt farkları](Uygulama/gunluk.png)

- Görevi bitirirken [ne kadar sürdüğünü ve hangi gün çalıştığını yaz](Uygulama/planim-sure.png), iş o günün altında görünür. Günler sonra da yazabilirsin.
- Günün adına basınca satırları kapanır, molayı başlıktan seçersin. Sağda kaydı eksik ya da fazla olan günler durur.
- Plansız iş için adını yazmak yeter. Süresini hatırlamıyorsan boş bırak.
- GitLab bağlıysa [süreler iki taraftan eşitlenir](Akislar.md#gitlab-süreleri): oraya yazdığın kendiliğinden gelir, tiklediğin satırın süresi oraya yazılır. Yeşil tik GitLab’da doğrulanan süredir, gri tik senin işaretindir. Farkları uyarı üçgeni gösterir.
- **Dışa aktar** seçtiğin dönemi Obsidian’a yapıştıracağın metne çevirir.
- GitLab bağlıysa [yazarken uyan iş önerilir](Akislar.md#günlükte-yapay-zekâ), yapay zekâ gerekmez. O da bağlıysa uyan iş yokken yeni işin başlığı hazırlanır. Günlük ikisi olmadan da eksiksiz çalışır.

Klavyede `4` ile açılır. Bütün eylemler [akışlarda](Akislar.md#çalışma-günlüğü).

## GitLab sekmesi

![Ekip planında dört kişinin işleri, son tarihleri, gecikenler ve bugün çizgisi](Uygulama/ekip-plani.png)

- Bağladığın projenin açık işlerini kişi kişi, son tarihleriyle gösterir. Bu ekrandan GitLab’a bir şey yazılmaz.
- **Bana özel** sana atanan ve seni etiketleyen işleri bırakır. **Kişiler**’den ekip arkadaşlarını, **Filtreler**’den sıralarını seçersin.
- Günlerin üstünde fare tekerleği yakınlaştırır. İşin üzerine gelince tam adı ve ayrıntısı çıkar.
- Başkasının işine bakmak onu Planım’a getirmez. Öneriler yalnız sana atanan işlerden gelir.
- Kendi açık işlerin Planım’da **Issues** kartında, son günleri [Takvim’de](Akislar.md#projeler-ve-takvim) de durur.

Klavyede `5` ile açılır. Bütün eylemler [akışlarda](Akislar.md#gitlab-sekmesi).

## Chat sekmesi

![Chat’te günün özeti, açılmış bir konuşma ve fotoğrafı](Uygulama/chat.png)

- Rocket.Chat’te üye olduğun konuşmaların işlerini, tarihlerini ve son kararlarını konu konu gösterir. Rocket.Chat’e bir şey yazılmaz.
- Toplantı takvime, iş Planım’a ancak sen onaylayınca geçer. Gelen istek var olan bir görevinle ilgiliyse ona bağlanır. Saat sonradan değişirse Asistan sorar.
- Son 14 günle başlar, sonrası bu bilgisayarda şifreli birikir. Özette görünmeyen mesaj da aranır.
- Eski bir raporu bulmak için **AI ile bul**’a “üç ay önce Ece’nin gönderdiği raporu bul” gibi yaz.

Klavyede `6` ile açılır. Bütün eylemler [akışlarda](Akislar.md#chat-sekmesi). Bağlamadan önce örnek verilerle gezilebilir.

## Devam edecek kişi için

Okuma sırası ve çalışma kuralları [AGENTS.md](../AGENTS.md) içindedir. Her konunun tek ana kaynağı vardır, öbür sayfalar ona bağlantı verir.

| Konu | Kaynak |
|---|---|
| Neye karar verdik, hangi ayrıntılar açık? | [Karar kaydı](Kararlar.md) |
| Bir kullanıcı eylemi hangi bilgiyi değiştirmeli? | [Akışlar ve kabul senaryoları](Akislar.md) |
| Aynı görünümü nasıl üretiriz? | [Tasarım rehberi](Tasarim/README.md) · [Chat ekranı](Tasarim/Chat.md) |
| Hangi bilgi kişisel, hangisi dışarıdan geliyor, nerede saklanıyor? | [Veri ve entegrasyonlar](Veri-ve-entegrasyonlar.md) |
| Neden Electron ve Svelte? | [Teknoloji kaydı](Teknoloji.md) |
| İleride gelecek bağımsız kasalar nasıl düşünülüyor? | [Kasa ve eşitleme taslağı](Esitleme-taslagi.md), henüz uygulanmadı |
| Kodu nasıl çalıştırır, dener ve paketlerim? | [Kodla çalışmak](../app/README.md) |

## Son durum

1.13.3 yayımda. Yenilikleri [sürüm sayfasında](https://github.com/fatihfurkanersoy/is_takip_asistan/releases/tag/v1.13.3), önceki sürümlerden farklı davrananlar [yön değişikliklerinde](Kararlar.md#yön-değişiklikleri) yazar.

**1.13.3 ile Türkçe arama, toplantı ve planlamada düzelenler**

- [Hızlı ekle](Akislar.md#hızlı-ekle) Türkçe tarih ve saat eklerini ayırır, sürüm ve ölçüleri başlıkta tutar. “Haftaya” diye eklenen bir işin son günü bugüne çekilince iş Bugün’e gelir.
- Chat’te iptal, soru ve belirsiz saatler ayrı değerlendirilir. [AI ile bul](Akislar.md#chatte-aramak) seçenekleri ve hariç tutulanları gösterir. Tırnak içindeki komut geçmişi taratmaz, “geçmişi tarama” denince yalnız bu bilgisayara bakılır.
- Günlükte yazım önerileri bağlaç, soru eki ve olumsuzluk açısından denetlenir. Notlardan görev çıkarılırken yapılmaması istenen işler elenir.

**1.13.2 ile Chat’te düzelenler:**

- Sürüm numarası ve ölçü, tarih ya da saat sanılmaz. “3.8 sürümü” olduğu gibi aranır, “2.10 sürümünü konuşacağız” yazan davetin saati belirsiz görünmez.
- **AI ile bul** “ölçüm”, “bakım” ve “yazılım” gibi sözcükleri de arar, eski mesajları yalnız istenince tarar.
- Çıkarılıp geri alındığın grubun eski mesajları da gelir.
- Ana mesaj çok uzunsa yapay zekâ yanıtları da görür.
- Takip edilen konunun biten toplantısı üst kartta kalmaz.
- Konuşma **İş açmadan sakla** ile saklanır (A74). Chat bakamayınca başlıkta asıl neden ile sonraki denemenin saati yazar (A78).

**1.13.1 ile gelenler:**

- [Chat sekmesi](#chat-sekmesi) (K79–K87, A71–A79). Talep yeni görev olur, var olan göreve bağlanır ya da yalnız saklanır (K91). Konuşma metni modele gitmeden önce izin istenir (K92).
- GitLab işinin kendi tarihi yoksa milestone’unki geçerlidir (K88). Ertelenen iş eski gününden gecikmiş kalmaz (K56).
- Görevin GitLab bağı kendiliğinden değişmez, aynı adlı başka iş yalnız haber verilir (K89, A80).
- Elle işaret gri, GitLab’da doğrulanan süre yeşildir (K25). Başka güne taşınan ve ortak kalan süreler doğru sayılır (A81, A82).
- Geri al, basmadan ne olacağını yazar (A83). Örnek verilerle gezerken yedek alınmaz (K93).
- Tarihsiz bir işe ilk son günü gelince zilde haber çıkar (K94).

**Yalnız gerçek sunucuda anlaşılacak sorular** [açık konularda](Kararlar.md#açık-konular) durur.

**Arşiv.** `arsiv/` yalnız tarihsel bağlamdır, yeni işe dayanak olmaz: ilk görsel fikir ve araştırmalar.

**Lisans.** [GPL-3.0](../LICENSE). Kodu kullanabilir ve değiştirebilirsin. Değiştirdiğin sürümü dağıtırsan onun kodunu da aynı lisansla açman gerekir.
