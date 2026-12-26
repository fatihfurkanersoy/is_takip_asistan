# Asistan

Kişisel, çevrimdışı proje ve görev takibi · Sürüm 1.8.0 · 25 Aralık 2026

**[Kararlar](Kararlar.md)** · [Akışlar](Akislar.md) · [Tasarım](Tasarim/README.md) · [Kod](../app/README.md)

Asistan, birden fazla projeyi aynı hafta yürüten kişinin hangi işe döneceğini hatırlamasına yardım eder. Haftanın işleri tek yerde durur. Bir güne hiç iş koymamak da beş ayrı projeye bakmak da normaldir.

![Planım’da solda gecikenler, bugünün ve haftanın işleri ile altı projenin son durumu, sağda günün toplantıları ve GitLab işlerim](Uygulama/plan.png)

## Kur ve başla

1. [Releases sayfasından](https://github.com/fatihfurkanersoy/is_takip_asistan/releases/latest) `Asistan-Kurulum-1.8.0.exe` dosyasını indir ve çalıştır. Kurulum internet ve yönetici izni istemez. Kurmadan kullanmak için `Asistan-Tasinabilir-1.8.0.zip` dosyasını indirip bir klasöre aç. Program imzasız olduğu için Windows uyarırsa **Ek bilgi**, sonra **Yine de çalıştır** de.
2. İlk açılışta [kurulum adımları](Akislar.md#kurulum-adımları) GitLab’ı, lokal yapay zekâyı, projelerini ve geçmiş sürelerini sorar. Her adım atlanır. Önce denemek istersen **Örnek verilerle gez** de, örnekler kendi kayıtlarınla karışmaz.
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

![Çalışma Günlüğü’nde yedi günün işleri, süreleri ve GitLab kutuları, sağda dönemin özeti](Uygulama/gunluk.png)

- Görevi bitirirken [ne kadar sürdüğünü ve hangi gün çalıştığını yaz](Uygulama/planim-sure.png), iş o günün altında görünür. Günler sonra da yazabilirsin.
- Plansız iş için adını yazmak yeter. Süresini hatırlamıyorsan boş bırak.
- Süreyi GitLab’a girince kutusunu işaretle, işin adı çizilir. Asistan oraya bir şey göndermez, süre sonradan değişirse uyarır.
- **Dışa aktar** seçtiğin dönemi Obsidian’a yapıştıracağın metne çevirir.
- GitLab bağlıysa [yazarken uyan iş önerilir](Akislar.md#günlükte-yapay-zekâ), yapay zekâ gerekmez. O da bağlıysa uyan iş yokken yeni işin başlığı hazırlanır. Günlük ikisi olmadan da eksiksiz çalışır.

Klavyede `4` ile açılır. Bütün eylemler [akışlarda](Akislar.md#çalışma-günlüğü).

## GitLab sekmesi

![Ekip planında dört kişinin işleri, son tarihleri, gecikenler ve bugün çizgisi](Uygulama/ekip-plani.png)

- Bağladığın projenin açık işlerini kişi kişi, son tarihleriyle gösterir. GitLab’a bir şey yazmaz.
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

**Son durum.** 1.8.0 çalışıyor ve Windows 11’de denendi. Yenilikleri:

- Planım iki sütun: solda haftanın işleri ve proje kartları, sağda günün toplantıları ve **GitLab işlerim** ([K57, K58](Kararlar.md)).
- İşler son gününe göre sıralanıyor. Gelecek haftalar ve günü belli olmayanlar **Diğer işler**’de ([K54, K55](Kararlar.md)).
- Asistan’ın koyduğu tarih gecikme saydırmıyor. “Gecikti” yalnız senin verdiğin tarihte çıkıyor ([K56](Kararlar.md)).
- Takvim, GitLab işlerinin son günlerini de gösteriyor. Güne basınca ay yerinde kalıyor, gün altta açılıyor ([K59](Kararlar.md)).
- Çalışma Günlüğü’nde yedi gün bir bakışta görünüyor. GitLab’a girilen işin kutusu yeşil, adı çizili ([A54, K25](Kararlar.md)).
- Yazdığına benzeyen ekip işleri ve kapanmış işler de önerilebiliyor, hangisinin uyduğuna yapay zekâ karar veriyor ([K43, A33](Kararlar.md)).

**Henüz yayımlanmadı.** Planım’daki GitLab işlerim kartının adı **Issues** oldu, etiketlenenler açık geliyor ([K58, A50](Kararlar.md)). Takvim’in altında ayın listeleri yalnız GitLab işlerini gösteriyor, geciken ve o gün biten görevler solda günün altında ([K59, A52](Kararlar.md)). Süre ve mola GitLab’daki gibi tek kutuya yazılıyor, mola 1 saat yazılı geliyor ([A17, A19](Kararlar.md)).

**Önceki sürümler.** 1.7.0’da uyan iş yapay zekâ kapalıyken de bulunur oldu, Hızlı ekle kendisi dolmaya başladı, kurulum adımları geldi, yönergelerin tamamı açıldı, ekipte kişi sırası seçilir oldu ([K47–K53](Kararlar.md)). 1.6.2’de takvim ayla açılır oldu, günlükte kutu başa geçti, mola saatle yazıldı, cumartesinin normali 5 saat oldu, ekipte yalnız açık işi olanlar kaldı ([A04, A19, A21, A27, A34, K29](Kararlar.md)). 1.6.1 not kaybı, yanlış güne bağlanan toplantı kaydı ve karışan GitLab önerileri gibi hataları giderdi ([A18, A22, A24, A26](Kararlar.md)). Çalışma Günlüğü’ne yapay zekâ desteği 1.6.0’da geldi ([K40–K45](Kararlar.md)). Ekip planı 1.5.1’de sıklaştı ve fareyle yakınlaşır oldu ([A28, A30, A31](Kararlar.md)). GitLab sekmesi 1.5.0’da geldi ([K30–K34](Kararlar.md)), günü geçen işler 1.4.1’de Gecikenler’e ayrıldı ([K28](Kararlar.md)), Çalışma Günlüğü 1.4.0’da geldi ([K24–K27](Kararlar.md)).

**Şirkette denenmeyi bekleyen.** Kullanıcı 1.1.0’ı şirketin GitLab’ına bağladı. Ondan sonra gelen GitLab özellikleri, yapay zekâ ve Rocket.Chat yalnız sahte sunucularla denendi ([B01, B02, B04, B07–B11](Kararlar.md)).

**Kaynakların önceliği.** Son kullanıcı kararları ve [karar kaydı](Kararlar.md) ürün davranışını, [onaylanan taslak](Tasarim/Asistan.html) görünümü tarif eder. `arsiv/referans/` ilk görsel fikri, `arsiv/reports/` ve `arsiv/research_notes/` önceki araştırmaları saklar. Eski adlar, tek odaklı açılış ve araştırmadaki teknoloji önerisi tarihsel bağlamdır.

**Lisans.** [GPL-3.0](../LICENSE). Kodu kullanabilir ve değiştirebilirsin. Değiştirdiğin sürümü dağıtırsan onun kodunu da aynı lisansla açman gerekir.

Yeni bir karar geldiğinde ilgili satırı ve gerekçesini güncelle. Ekran değiştiyse ilgili akışı da güncelle. Yalnız belge için görüntü alma, denerken aldığın görüntü varsa onu koy. Açık bir soruyu yalnızca dayanağı olan bir cevaba ulaştığında kapat.
