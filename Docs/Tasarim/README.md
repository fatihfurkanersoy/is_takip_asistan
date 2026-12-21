# Asistan tasarım rehberi

[Başlangıç](../README.md) · [Çevrimdışı taslak](Asistan.html) · [Okunabilir kaynak](Kaynak/asistan.html)

Bu rehber, 22 Aralık 2026 tarihli haftalık taslağın görünümünü yeniden üretmek içindir. Ölçüler ve renkler kaynak dosyadan alınmıştır. Uygulamanın temel stili [aynı kaynaktan üretilir](../../app/scripts/tasarim.ts), yalnız taslakta olmayan parçalar [app.css](../../app/src/ui/app.css) içindedir.

## Ekran dizini

| Görüntü | Nasıl açılır? | Görselin anlattığı |
|---|---|---|
| [Planım](Ekranlar/plan.png) | İlk açılış | Haftanın tamamı, günün toplantıları ve kısa proje özetleri |
| [Bekleyenler](Ekranlar/bekleyenler.png) | Planım → Bekleyenler | Konu, bağlı proje ve ne zamandır beklendiği |
| [Odak](Ekranlar/odak.png) | 40 A koruma testini yap | Bir işin kaldığı yer, alt başlıkları ve diğer işlere geçiş |
| [Projeler](Ekranlar/projeler.png) | Üst menü → Projeler | Projeler arasında son durum ve sıradaki adım karşılaştırması |
| [Proje ayrıntısı](Ekranlar/motor-ecu.png) | Motor ECU kartı | Başlıklar, görevler, toplantı ve bağlı bilgiler |
| [Takvim](Ekranlar/takvim.png) | Üst menü → Takvim | Yedi günlük toplantı ızgarası ve ayrı teslim listesi |
| [Hızlı ekle](Ekranlar/hizli-ekle.png) | Üst çubuk → Hızlı ekle | Görev, toplantı veya bekleyen kaydı için kısa form |
| [Dar görünüm](Ekranlar/dar.png) | Panel genişliğini 375 piksele indir | Dikey okuma düzeni ve kısa eylemler |

## Tasarımın mantığı

![Asistan haftalık görünüm](Ekranlar/plan.png)

1. **Sabit gezinme sırası.** Asistan işareti ve adı solda, ardından Planım, Projeler, Takvim gelir. Arama ile Hızlı ekle sağda kalır. Seçili bölümün altında 2 px mint çizgi bulunur.
2. **Sol panel işi, sağ panel zamanı gösterir.** Sol tarafta seçili güne ayrılan işler ile haftanın diğer işleri gruplanır. Sağdaki toplantılar kronolojiktir. Soldaki öncelik değişikliği toplantı saatini etkilemez.
3. **Göz önce eylemi bulur.** Satırın solunda tamamlama halkası ve kısa iş adı, yanında varsa alt adım sayısı vardır. Proje, güne taşıma ve odak seçimi sağda hizalıdır. Teslim günü ikincil satırda bayrakla görünür.
4. **Odak isteğe bağlı bir ayrıntıdır.** İş seçildiğinde sol panelin yerini iş ayrıntısı alır. Sağda takvim korunur, altına İş değiştir gelir. Tek işe geçiş diğer projeleri görünmez kılmaz.
5. **Kaldığın yer sayfanın tamamına yayılır.** Her kart proje simgesi, ad, son etkinlik ve bir cümlelik özet taşır. Daha uzun açıklamalar proje ayrıntısına aittir.

## Renkler

| Rol | Değer | Kullanım |
|---|---|---|
| Sayfa / üst çubuk / panel | `#0C1015` / `#10151B` / `#141A21` | Kademeli koyu zemin |
| Panel kenarı / iç ayraç | `#252E38` / `#262E37` | İnce yüzey ayrımı |
| Ana yazı / yardımcı yazı / zaman | `#F0F3F7` / `#ABB4BF` / `#939FAE` | Metin önceliği |
| Ana vurgu / üzerindeki koyu metin | `#71EBC4` / `#0B231F` | Birincil eylem, seçili gün, aktif odak |
| Teslim / dikkat | `#D3B381` / `#FF9984` | Bayraklı tarih, uzun süredir güncellenmeyen proje örneği |

| Örnek proje | Vurgu | Simge |
|---|---|---|
| Motor ECU | `#6DE9C0` | Mikroişlemci |
| Batarya | `#F6C477` | Pil |
| Telemetri | `#B99AFE` | Radyo anteni |
| Sensör Kartı | `#84BAFF` | Dalga |

Proje rengi aynı projenin satırında, toplantısında ve kartında aynı kalır. Rengin yanında yazı veya simge bulunur. Toplantı zemini panel rengine %8 proje rengi karıştırır. Soldaki renk şeridi 3 px genişliğindedir. Proje simgesi altında %11 renk kullanılır. Tamamlanan satırda dolu halka, onay işareti ve üstü çizilmiş metin birlikte görünür.

## Boyutlar ve tipografi

| Öğe | Kaynaktaki ölçü |
|---|---|
| Üst çubuk | 67 px yükseklik, 34 × 30 px marka işareti, 24 px marka adı |
| İçerik | Dış boşluk 16–32 px, sütun arası 14–22 px, panel içi 15–23 px. 1024 px genişlikte yaklaşık 27 / 19 / 20 px |
| Haftalık görünüm | Sol ve sağ sütun oranı 1,8’e 1. Sağ panel en az 286 px. Proje ayrıntısında oran 1,62’ye 1 |
| Yuvarlatma | Dış çerçeve 17 px, ana panel 15 px, proje kartı 13 px, düğme 8 px |
| Görev satırı | En az 45 px. Sütunlar 19 px, kalan alan, 94 px, 122 px. Aralık 9 px |
| İşaretler | Görev halkası 17 px, proje noktası 7 px, kart simgesi 35 px kutuda 20 px |
| Yazı ailesi | Inter → Segoe UI Variable Text → Segoe UI → sistem yazı tipi. Ağdan font indirilmez |
| Metin | Temel 14 px, satır yüksekliği 1,42. İş adı 13,5 px, ikincil bilgi 11–13 px. Saatlerde eş genişlikli rakamlar |
| Başlıklar | Hafta 22–28 px, odak 21–26 px, panel 17 px, günlük grup 14,5 px. Başlık ağırlıkları 600–650 |

### Pencere daralınca

Ölçüler kullanılabilir panel genişliğine bağlıdır. Dış tarayıcı penceresi aynı genişlikte olsa da çevre boşluğu bu değeri etkileyebilir.

- **940 px ve altı** haftalık oran 1,65’e 1 olur. 860 px altında Ctrl K etiketi gizlenir, arama simgesi görünür.
- **711–830 px** taşıma düğmeleri ok simgeleriyle gösterilir. Küçük ilerleme sayaçları görünür kalır.
- **710 px ve altı** görevlerin altında gün akışı yer alır. Proje kartları iki sütuna iner. Haftalık takvim seçili günün listesine dönüşür.
- **590 px ve altı** gezinme ikinci satıra geçer. **550 px ve altı** proje etiketi görev adının altında yer alır. **410 px ve altı** taşıma eylemleri kısalır.
- Sürüklenen her iş düğmeyle ve klavyeyle de taşınır. Dokunmatik ekran henüz denenmedi.

## Uygulamada farklı olanlar

![Uygulamada gerçek saat ölçekli haftalık takvim](../Uygulama/takvim.png)

| Yer | Fark | Neden |
|---|---|---|
| Üst çubuk | Sağda pencere düğmelerine yer, aramanın solunda Ayarlar | Taslak bir sayfaydı, uygulama bir penceredir. |
| Takvim | Satırlar saat, kutunun boyu süre. Şimdiki saat çizgisi ve Hafta / Ay seçimi var. | Taslaktaki ızgara yalnız örnek saatleri gösteriyordu. |
| Hızlı ekle | **Son gün** alanı, anlaşılan sözcüklerde vurgu | Teslim tarihi girilemiyordu. |
| Projeler | **Proje ekle**, proje ayrıntısında **Başlık ekle** | Taslağın proje listesi sabitti. |
| Yeni ekranlar | Geçmiş, Ayarlar, karşılama, hatırlatma kartı | Aynı renk ve ölçülerle eklendi. |

## Çizimler ve düzenlenebilir kaynak

[Marka işareti](Varliklar/asistan-isaret.svg) ve [işlemci](Varliklar/islemci.svg) taslaktan çıkarılmış bağımsız vektörlerdir. Marka işaretinin biçimi korundu. Yanındaki **Asistan** yazısı arayüz metnidir.

İşlemci, izometrik düzlemlere yerleştirilen devre yolları, katmanlar, bacaklar ve ışık geçişlerinden oluşur. Başlıktaki koyu yeşil geçişin üzerine 12 px aralıklı bir nokta örgüsü gelir. Çizim sağda, alanın %42’si genişliğinde ve en çok 242 px olacak şekilde kırpılır. Sol kenarı metne doğru saydamlaşır.

| [Kaynak dosyada](Kaynak/asistan.html) ara | İçerik |
|---|---|
| `#asistan-weekly`, `.weekview`, `.ribbon`, `@container` | Renkler, yüzeyler, sütunlar ve dar görünüm |
| `paths`, `logo`, `art(id)` | Satır simgeleri, marka işareti ve işlemci çizimini oluşturan SVG parçaları |
| `projects`, `initial`, `events` | Örnek projeler, işler ve takvim verisi |
| `todayView`, `work`, `line`, `agenda` | Planım ekranı ve satır eylemleri |
| `closeUp`, `switcher`, `board`, `detail`, `calendar` | Odak, projeler, proje ayrıntısı ve takvim |
| `extra`, `handle`, `separate` | Hızlı giriş, arama, eylemler ve sıralama |

## Taslağı güncellerken

**Düzenleme kaynağı** `Kaynak/asistan.html` dosyasıdır. HTML yapısı, CSS, gömülü SVG ve örnek etkileşimler aynı yerdedir. **Dağıtım kopyası** `Asistan.html` dosyasıdır. Çift tıklayarak açılır. Dağıtım kopyasının içindeki kodu tek başına değiştirirsen sonraki dışa aktarımda değişiklik kaybolur.

1. Kaynakta çalış ve aynı örnek verilerle karşılaştır. Görselleştirme aracının `scripts/render.py` dosyası mevcutsa önce kaynak yolu ve `--check` ile denetle. Ardından kaynak yolunu ve yeni çıktı yolunu vererek bağımsız bir kopya üret.
2. Buradaki dışa aktarımda çevrimdışı kullanım için dış simge ve ipucu betikleri çıkarıldı. Simge çizimleri gömülü, ipuçları tarayıcının yerel başlıklarıdır. Dış kabuk koyu, Türkçe ve en çok 1200 px genişliktedir. Tarayıcının yerel durum desteği korundu.
3. Yeni çıktıyı ağ bağlantısız aç. [Deneme akışlarını](../Akislar.md) kontrol et. Değişen ekranları varsayılan örneklerle, masaüstünde 1024 px ve dar görünümde 375 px içerik genişliğinde kaydet.
4. `app` klasöründe `npm run tasarim` çalıştır. Uygulamanın stili kaynaktan yeniden yazılır. Unutulursa testler uyarır.
5. Ekran ve dokümanı aynı değişiklikte güncelle. Örnek saati, tarayıcı depolamasını ve sabit proje listesini ürün gereksinimi olarak taşıma.
