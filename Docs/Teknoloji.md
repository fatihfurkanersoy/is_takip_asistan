# Teknoloji kaydı

[Başlangıç](README.md) · [Karar K11](Kararlar.md) · [Veri ve entegrasyonlar](Veri-ve-entegrasyonlar.md) · [Kodla çalışmak](../app/README.md)

**Seçim yapıldı.** Kullanıcı 22 Aralık 2026’da teknolojiyi ve geliştirmeyi Claude’a bıraktı. Uygulama aynı gün yazıldı. Bu sayfa seçimin nedenini, ölçülen sonuçları ve kabul edilen ödünleri tutar.

## Seçim

| Katman | Seçilen | Neden |
|---|---|---|
| Pencere, tepsi, bildirim | Electron 45 | Kendi tarayıcı motoruyla gelir. Ağsız Windows 10/11’de ek kurulum istemez, tasarım her bilgisayarda aynı çizilir. |
| Arayüz | Svelte 5, TypeScript 7 | Onaylanan taslağın CSS’i ve SVG’leri olduğu gibi kullanılır. Derlenen arayüz küçüktür. |
| Veri | Electron’un içindeki SQLite | Ayrı veritabanı kurulumu ve derlenen eklenti yok. Yazma yarıda kesilirse dosya bozulmaz. |
| Derleme ve paket | Vite 8, electron-builder | Uygulama bir saniyenin altında derlenir. Kurulum dosyası ve taşınabilir sürüm tek komutla çıkar, yayımlananları GitHub aynı komutla üretir. |

Dağıtılan programda üçüncü taraf çalışma zamanı paketi yoktur, arayüze derlenen Svelte dışında. Araçların tamamı ücretsiz ve açık kaynaklıdır.

## Elenen seçenekler

| Seçenek | Güçlü yanı | Neden seçilmedi |
|---|---|---|
| Tauri 2 | Kurulum dosyası çok daha küçük, bellek kullanımı düşük | Windows’ta bilgisayardaki WebView2 sürümüne bağlıdır. Ağsız bir bilgisayarda bu sürüm eski ya da eksik olabilir. İkinci bir dil (Rust) bakım yükü getirir. |
| .NET (WPF, Avalonia) | Windows ile iyi uyum | Onaylanan HTML, CSS ve SVG tasarımı baştan çizilmeliydi. |
| Tarayıcı uygulaması | Kurulum yok | Pencere kapalıyken 10 dakika önce uyarı güvenilir değildir, tepsi ve kısayol yoktur. |

## Ölçümler

22 Aralık 2026’da Windows 11’de, paketlenmiş programla ya da aynı kodun geliştirme sürümüyle alındı.

| Alan | Sonuç |
|---|---|
| Kurulum | Yönetici izni istemez, yarım dakikadan kısa sürer. Kaldırınca kayıtlar durur. Dosya 98 MB, taşınabilir sürüm 136 MB. |
| Açılış | İlk sefer 3–6 saniye, sonrakiler yaklaşık 0,35 saniye |
| Bellek | 1.3.2’de aynı koşulda, ekran dışında duran deneme penceresiyle 1.3.1’e göre ölçüldü (süreçlerin kendine ait belleği). Pencere açıkken ikisi de 107 MB. Tepside 105 MB yerine 70 MB, çünkü beş dakika sonra arayüzün süreci kapanır ([A15](Kararlar.md)). 40 aç-kapa sonrasında 84 MB, artış 20. turdan sonra duruyor. Gerçek ekranda büyütülmüş pencereyle 121 MB’tan 83 MB’a indi. |
| Tepsiden açılma | Pencere bellekteyken yaklaşık 65 milisaniye, bırakılmışken yaklaşık 115 milisaniye. Pencere içeriğiyle birlikte görünür. |
| Tek arayüz dosyası | Arayüzün ana dosyası 552 kB, derleyicinin uyarı sınırı 500 kB. 28 Aralık 2026’da ekranlar ayrı dosyalara bölünerek denendi (yedişer açılış, ortanca): ilk çizim 556 milisaniye yerine 552–556, Ayarlar’ın açılması 16 yerine 22–24 milisaniye. Dosyalar ağdan inmediği için kazanç yok, tek dosya kaldı. Uyarı sınırı 700 kB yapıldı. |
| Arama | 5000 görev ve 1000 toplantıyla harf başına 2–7 milisaniye |
| Hatırlatma | Pencere kapalıyken, gerçek saatle, dakikası gelince 0,1 saniye içinde tek uyarı |
| Ani kapanma | Süreç zorla sonlandırıldı, son yazılan iş ve toplantı yerindeydi. |
| Tasarıma benzerlik | Taslakla aynı altı projeli haftada piksel karşılaştırmasında fark 1.2.0’da %0,8–1,7 idi. Neredeyse tamamı üst çubuktaki Ayarlar düğmesi ve pencere düğmelerinin yeriydi. Bugün yalnız Projeler ekranı bu ölçüde (menüye GitLab eklenince %1,7). Takvim 1.2.0’dan, Planım ile proje sayfası 1.3.0’dan beri taslaktan [bilerek farklı](Tasarim/README.md#uygulamada-farklı-olanlar). |
| Ağ | Bağlantılar kapalıyken dışarıya hiçbir istek çıkmadı. |

## Güvenlik sınırları

- Arayüz korumalı bir süreçte çalışır ve ağa kapalıdır. Dosyaya ve veritabanına yalnız ana süreç dokunur.
- Rocket.Chat istemcisinde yalnız GET vardır. GitLab istemcisinde yazan tek yol, kullanıcının kendi süre kaydını ekleyip silmesidir ([K08, K68](Kararlar.md)). Yönlendirme izlenmez, anahtar başka sunucuya gitmez. Kişi fotoğraflarını da ana süreç, yalnız bağlı GitLab’dan ve anahtarsız alır. Arayüze adres değil görselin kendisi geçer.
- Anahtarlar Windows’un kasasıyla şifrelenir. Kayıtlara ve yedeklere girmez.
- Yapay zekâ adresini kullanıcı yazar: bu bilgisayar, yerel ağ ya da şirket sunucusu. Kayıtlar yalnız o sunucuya gider, anahtar başka sunucuya gönderilmez.

## Kabul edilen ödünler

- Kurulum dosyası ve bellek kullanımı Tauri’ye göre büyüktür.
- Program imzalı değildir. İnternetten indirilen bir kopyada Windows “bilinmeyen yayımcı” uyarısı gösterebilir.
- Kendiliğinden güncelleme yoktur. Yeni kurulum dosyası eskisinin üstüne çalıştırılır ([K23](Kararlar.md)). Yayımlamadan önce GitHub bunu bir önceki sürümün üstüne gerçekten kurarak dener, kayıt kaybolursa sürüm çıkmaz.
- Hızlı ekle penceresi açılırken bütün kayıtları alır. Bir yıllık kayıtla 112 ms’de açıldı, yalnız gerekenler gönderilseydi 85 ms olurdu. Fark, ikinci bir aktarım yolunun bakımına değmedi. **Tüm işler** de bütün satırları kurar: 500 işte 16, 1500 işte 28 ms.
- macOS ve Linux paketleri tanımlıdır ama hiç denenmedi.
