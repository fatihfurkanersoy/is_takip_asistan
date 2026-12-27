# Asistan · Buradan başla

Asistan kişinin kendi iş asistanıdır: işlerini planlar, farklı uygulamalardan gelen önemli konuları tek yerde izler, çalıştığı süreyi kaydedip GitLab’daki işine aktarır. Bağlantılar olmadan da tam çalışır. Ayrıntısı [Docs/README.md](Docs/README.md) içinde.

Sürümü buradan değil [app/package.json](app/package.json) içinden oku. Kodda olup daha yayımlanmamış olanlar [Son durum](Docs/README.md#son-durum) altında yazar.

## Okuma sırası

1. [Docs/README.md](Docs/README.md): ürünün amacı, ekranlar, güncel durum.
2. [Docs/Kararlar.md](Docs/Kararlar.md): geçerli kararlar (K, A), taslaktan kalanlar (T) ve **karara bağlanmamış konular (B)**. B maddesini karar gibi uygulama.
3. Dokunacağın ekranın [akışı ve kabul senaryoları](Docs/Akislar.md). Bağlantılara ya da saklamaya dokunuyorsan [veri kuralları](Docs/Veri-ve-entegrasyonlar.md), görünüm değişecekse [tasarım rehberi](Docs/Tasarim/README.md).
4. Kod için [app/README.md](app/README.md): çalıştırma, testler, klasörler, uyulacak teknik kurallar.
5. `git status`. Kaydedilmemiş ve takip edilmeyen çalışmalar başkasının olabilir, onları koru.

## Hangi belge neyin kaynağı?

| Konu | Tek ana kaynak |
|---|---|
| Ürünün amacı, güncel durum | [Docs/README.md](Docs/README.md) |
| Karar ve gerekçesi, açık konular | [Docs/Kararlar.md](Docs/Kararlar.md) |
| Kullanıcının adımları, kabul senaryoları (S) | [Docs/Akislar.md](Docs/Akislar.md) |
| Bilginin kaynağı, saklandığı yer, sunucuya giden istekler | [Docs/Veri-ve-entegrasyonlar.md](Docs/Veri-ve-entegrasyonlar.md) |
| Görünüm: ilk taslak, sonra onaylanan düzenler, Chat | [Docs/Tasarim/README.md](Docs/Tasarim/README.md) ve [Chat.md](Docs/Tasarim/Chat.md) |
| Teknoloji seçimi ve ölçümler | [Docs/Teknoloji.md](Docs/Teknoloji.md) |
| Teknik kurallar, komutlar | [app/README.md](app/README.md) |
| Bağımsız kasalar. Taslaktır, uygulanmadı | [Docs/Esitleme-taslagi.md](Docs/Esitleme-taslagi.md) |

Kullanıcının son sözü hepsinden önce gelir. Sonra karar kaydı, sonra öbür belgeler. `arsiv/` tarihseldir, içindeki istek ve planlar tamamlandı, talimat sayılmaz.

## Bir değişiklik neyi etkiler?

Bir özelliği denerken ikinci adımı da dene. Geri almayı, yeniden başlatmayı ve çevrimdışını ilgili olduğu yerde ekle.

| Dokunduğun yer | Ayrıca bak |
|---|---|
| Görevin günü ve son günü | Planım’daki yeri, Gecikenler, Takvim, ertelenen iş (K56) |
| Görevin ya da başlığının GitLab bağı | Sürenin gideceği iş, öneriler, aynı adlı başka iş (K89, A80) |
| Günlük satırı, birleştirme, taşıma | GitLab eşleşmesi, istatistik, dışa aktarma, geri alma (K25, A81, A82) |
| Chat’ten kayda geçen görev ve toplantı | İkinci bağ, tekrarlanan toplantı, kaynağın sonradan değişmesi (A75) |
| Bağlantı, hesap ya da sunucu değişimi | Arama, önbellek, yoldaki yanıtlar, saklanan mesajlar, yapay zekâ izni (K92, A08, A26) |
| Yedekten dönüş ve örnek veriler | Otomatik işlemler, gerçek kayıtların dokunulmadan kalması (K93, A07) |

## Çalıştır ve dene

`app/` içinde: `npm start` açar, `npm test` ve `npm run check` her değişiklikten sonra, `npm run test:e2e` ekranı etkileyen değişiklikten sonra çalışır. Denemeler sahte sunucularladır. Gerçek GitLab’a, Rocket.Chat’e ve kullanıcının kurulu Asistan’ına dokunma.

## Bitirirken

- Karar değiştiyse Kararlar’daki satırı ve gerekçesini, adım değiştiyse Akışlar’ı ve senaryosunu, istek ya da saklama değiştiyse veri belgesini aynı değişiklikte güncelle. Kuralı ana kaynağına yaz, öbür sayfadan bağlantı ver.
- Senaryo ve karar numaraları benzersizdir. Yenisi en büyük numaradan sürer, eskisi başka bir şeye verilmez.
- Hata düzeltmesi, hatayı gösteren bir testle gelir. Yayımlanmış veritabanı adımı değiştirilmez.
- Kullanıcının kendi ortamında gördüğü sonucu testlerin sonucundan ayrı yaz. Genel bir “gerçek ortamda denenmedi” uyarısı ekleme, belirli soruyu B maddesi yap.
- Açık bir soruyu yalnız dayanağı olan bir yanıtla kapat. Yalnız belge için ekran görüntüsü alma.
- Commit, sürüm ve gönderim yalnız kullanıcı isteyince yapılır.
