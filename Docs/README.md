# Asistan

Kişisel, çevrimdışı proje ve görev takibi · Sürüm 1.10.0 · 26 Aralık 2026

**[Kararlar](Kararlar.md)** · [Akışlar](Akislar.md) · [Tasarım](Tasarim/README.md) · [Kod](../app/README.md)

Asistan, birden fazla projeyi aynı hafta yürüten kişinin hangi işe döneceğini hatırlamasına yardım eder. Haftanın işleri tek yerde durur. Bir güne hiç iş koymamak da beş ayrı projeye bakmak da normaldir.

![Planım’da solda gecikenler, bugünün ve haftanın işleri ile altı projenin son durumu, sağda günün toplantıları ve GitLab işlerim](Uygulama/plan.png)

## Kur ve başla

1. [Releases sayfasından](https://github.com/fatihfurkanersoy/is_takip_asistan/releases/latest) `Asistan-Kurulum-1.10.0.exe` dosyasını indir ve çalıştır. Kurulum internet ve yönetici izni istemez. Kurmadan kullanmak için `Asistan-Tasinabilir-1.10.0.zip` dosyasını indirip bir klasöre aç. Program imzasız olduğu için Windows uyarırsa **Ek bilgi**, sonra **Yine de çalıştır** de.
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
| `1` – `5` · `←` `→` · `B` | Ekranlar · önceki ve sonraki gün · bugün |
| `Alt ↑` · `Alt ↓` | Seçili işi listede taşı |
| `Ctrl V` | Proje sayfasında, kopyaladığın Rocket.Chat mesaj bağlantısını sakla |
| `Ctrl +` · `Ctrl -` · `Ctrl 0` | Yazıyı büyüt · küçült · ekrana göre ayarla |

## Çalışma Günlüğü

![Çalışma Günlüğü’nde günlerin işleri, süreleri ve GitLab kutuları, sağda dönemin özeti ve kayıt farkları](Uygulama/gunluk.png)

- Görevi bitirirken [ne kadar sürdüğünü ve hangi gün çalıştığını yaz](Uygulama/planim-sure.png), iş o günün altında görünür. Günler sonra da yazabilirsin.
- Günün adına basınca satırları kapanır, molayı başlıktan seçersin. Sağda kaydı eksik ya da fazla olan günler durur.
- Plansız iş için adını yazmak yeter. Süresini hatırlamıyorsan boş bırak.
- GitLab bağlıysa [süreler iki taraftan eşitlenir](Akislar.md#gitlab-süreleri): oraya yazdığın kendiliğinden gelir, tiklediğin satırın süresi oraya yazılır. Farkları uyarı üçgeni gösterir.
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

## Devam edecek kişi için

| Konu | Kaynak |
|---|---|
| Neye karar verdik, hangi ayrıntılar açık? | [Karar kaydı](Kararlar.md) |
| Bir kullanıcı eylemi hangi bilgiyi değiştirmeli? | [Akışlar ve kabul senaryoları](Akislar.md) |
| Aynı görünümü nasıl üretiriz? | [Tasarım rehberi, ekranlar ve kaynak](Tasarim/README.md) |
| Hangi bilgi kişisel, hangisi dışarıdan geliyor, nerede saklanıyor? | [Veri ve entegrasyonlar](Veri-ve-entegrasyonlar.md) |
| Neden Electron ve Svelte? | [Teknoloji kaydı](Teknoloji.md) |
| Kodu nasıl çalıştırır, dener ve paketlerim? | [Kodla çalışmak](../app/README.md) |

**Son durum.** 1.10.0 çalışıyor ve Windows 11’de denendi. Yenilikleri:

- Ayarlar’dan açık ya da koyu tema ile dört yazı tipinden biri seçiliyor. Yeni kurulum açık tema, DM Sans ve %110 ile başlıyor, güncelleyenin görünümü değişmiyor ([K60](Kararlar.md)).
- Yeni kurulumda günlük normal süre hazır geliyor: hafta içi 8 sa 45 dk, cumartesi 5 sa ([K61](Kararlar.md)).
- Çalışma Günlüğü’nde günler kapatılıyor, mola başlıktan seçiliyor, sağda kaydı net mesaiyi tutmayan günler duruyor ([K62, A58–A60](Kararlar.md)).

**Yayımlanmayı bekleyen.** 1.11.0’ın kodu hazır:

- GitLab’a yazılmış süreler Çalışma Günlüğü’ne kendiliğinden gelir, ilk seferde bütün geçmiş bir kez alınır. Günlükteki tik süreyi GitLab’a yazar, Ayarlar’dan kapatılır ([K67, K68, K75](Kararlar.md)). Anahtarın `api` izni gerekir ([K74](Kararlar.md)).
- Farklar günlükteki uyarı üçgeninde durur ve iki yönde kapatılır, silmek yerine gizlemek önerilir. Üst çubuğa bildirimler için zil geldi ([K69–K73, A61–A64](Kararlar.md)).
- Güncelleyende yazı tipi bir kez DM Sans olur ([K71](Kararlar.md)).

**Önceki sürümler.** 1.9.0’da AI ile incele aynı işe benzeyen kayıtları birlikte getirir, yeni issue etiketleri ve şablonuyla açılır, GitLab’dan yalnız değişenler okunur oldu ([K63–K66, A55–A57](Kararlar.md)). 1.8.1’de Planım’daki kart Issues oldu, takvimde görevler günün altına indi, süre ve mola tek kutuya yazılır oldu ([K58, K59, A17, A19](Kararlar.md)). 1.8.0’da Planım, Takvim ve Çalışma Günlüğü yeni düzenine geçti, işler son gününe göre sıralandı, Diğer işler geldi, Asistan’ın koyduğu tarih gecikme saydırmaz oldu ([K54–K59, A54, K43](Kararlar.md)). 1.7.0’da uyan iş yapay zekâ kapalıyken de bulunur oldu, Hızlı ekle kendisi dolmaya başladı, kurulum adımları geldi, yönergelerin tamamı açıldı, ekipte kişi sırası seçilir oldu ([K47–K53](Kararlar.md)). 1.6.2’de takvim ayla açılır oldu, günlükte kutu başa geçti, mola saatle yazıldı, cumartesinin normali 5 saat oldu, ekipte yalnız açık işi olanlar kaldı ([A04, A19, A21, A27, A34, K29](Kararlar.md)). 1.6.1 not kaybı, yanlış güne bağlanan toplantı kaydı ve karışan GitLab önerileri gibi hataları giderdi ([A18, A22, A24, A26](Kararlar.md)). Çalışma Günlüğü’ne yapay zekâ desteği 1.6.0’da geldi ([K40–K45](Kararlar.md)). Ekip planı 1.5.1’de sıklaştı ve fareyle yakınlaşır oldu ([A28, A30, A31](Kararlar.md)). GitLab sekmesi 1.5.0’da geldi ([K30–K34](Kararlar.md)), günü geçen işler 1.4.1’de Gecikenler’e ayrıldı ([K28](Kararlar.md)), Çalışma Günlüğü 1.4.0’da geldi ([K24–K27](Kararlar.md)).

**Şirkette denenmeyi bekleyen.** Kullanıcı 1.1.0’ı şirketin GitLab’ına bağladı. Ondan sonra gelen GitLab özellikleri, yapay zekâ ve Rocket.Chat yalnız sahte sunucularla denendi ([B01, B02, B04, B06–B11](Kararlar.md)).

**Kaynakların önceliği.** Son kullanıcı kararları ve [karar kaydı](Kararlar.md) ürün davranışını, [onaylanan taslak](Tasarim/Asistan.html) görünümü tarif eder. `arsiv/referans/` ilk görsel fikri, `arsiv/reports/` ve `arsiv/research_notes/` önceki araştırmaları saklar. Eski adlar, tek odaklı açılış ve araştırmadaki teknoloji önerisi tarihsel bağlamdır.

**Lisans.** [GPL-3.0](../LICENSE). Kodu kullanabilir ve değiştirebilirsin. Değiştirdiğin sürümü dağıtırsan onun kodunu da aynı lisansla açman gerekir.

Yeni bir karar geldiğinde ilgili satırı ve gerekçesini güncelle. Ekran değiştiyse ilgili akışı da güncelle. Yalnız belge için görüntü alma, denerken aldığın görüntü varsa onu koy. Açık bir soruyu yalnızca dayanağı olan bir cevaba ulaştığında kapat.
