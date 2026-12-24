# Bağımsız kasalar ve Git ile eşitleme

[Karar kaydı · K35–K39, K46 ve B03](Kararlar.md) · Taslak · Henüz uygulanmadı

**Karar.** Her kasa bağımsızdır. Kullanıcı kasanın klasörünü seçer. O klasörde Git geçmişi başlatabilir ve kasayı GitHub veya GitLab üzerinden otomatik ya da elle eşitleyebilir. Açık kasanın planı, takvimi, çalışma günlüğü ve arama sonuçları yalnız o kasaya aittir. Telefon uygulaması sadeleşse bile kasanın veri yapısı tüm özellikleri desteklemelidir.

## Kullanım örneği

Kasa birden çok proje içerebilir. Yeni proje açtığında aynı kasanın Git geçmişi devam eder.

| Kasa | Bu bilgisayardaki klasör | İçindekiler | Örnek uzak depo |
|---|---|---|---|
| Şirket | `D:\Kasalar\Sirket\` | Motor ECU, Batarya, iş toplantıları ve mesai | Şirket GitLab’ında özel bir depo |
| Kişisel | `D:\Kasalar\Kisisel\` | Ev tadilatı, tatil planı ve kişisel notlar | GitHub’da özel bir depo |

Şirket açıkken projesiz bir görev eklersen o da Şirket’e kaydolur. **Kasa değiştir → Kişisel** ile kendi planına geçersin. Şirket projeleri aramada çıkmaz. Hızlı ekle, geri alma ve yedekten dönme yalnız Kişisel’de çalışır. Kasa değiştirirken önceki kasada yarım kalan bir not kaybolmamalı veya yeni kasaya yazılmamalıdır.

**Yalnız açık kasa çalışır.** Kişisel’e geçtiğinde bu cihazda Şirket’in hatırlatmaları, ağ bağlantıları, zamanlayıcıları ve yedekleri durur. Şirket’in bekleyen kayıtları diskte kalır. Şirket’i tekrar açtığında kendi eşitleme ayarları geçerlidir. Pencereyi tepsiye gizlersen açık kasanın hatırlatmaları sürer. Kapalı kasaları arka planda çalıştırma seçeneği yoktur.

## Kasa açma önerisi

| Seçim | Asistan’ın yapacağı işlem |
|---|---|
| **Yeni kasa oluştur** | Bir ad ve boş klasör seçersin. Kasa varsayılan olarak şifresizdir. İstersen **Kasayı şifrele** seçeneğini açıp parola belirlersin. Çevrimdışı kullanabilirsin. **Git’i etkinleştir** o klasörde [yerel depoyu başlatır](https://git-scm.com/docs/git-init). Daha sonra da özel bir GitHub veya GitLab deposu bağlayabilirsin. |
| **Klasörden aç** | Diskteki kasa klasörünü seçersin. Asistan kasa kimliğini, biçim sürümünü ve varsa Git bağlantısını doğrular. Var olan Git geçmişini korur. |
| **Git’ten indir** | Mevcut kasanın uzak adresini ve yeni cihazdaki boş hedef klasörü seçersin. Asistan [depoyu klonlar](https://git-scm.com/docs/git-clone) ve kasayı açar. İki cihazda klasör adları farklı olabilir. |

İlk bağlantıda hedef adres ve gidecek kayıtlar görünür. Dolu bir klasör veya başka bir kasaya ait uzak depo kendiliğinden birleştirilmez. Klasör taşınmışsa uygulama yeni konumu sorar. Boş kasa açıp yanlışlıkla silme işlemi göndermez.

**1.5.0’dan geçiş önerisi.** Mevcut kayıtlar önce yerelde yedeklenir. Kullanıcı seçtiği klasörde ilk kasasını kurar. Görevler, notlar, günlük ve geçmiş doğrulanana kadar önceki veriler korunur. Git bağlantısını kullanıcı açar.

## Seçilen klasörde ne bulunur?

Önerilen örnekte Git deposunun kökü doğrudan `D:\Kasalar\Sirket` olur. Klasörü başka bir yere taşıdığında aynı kasayı tanımak için değişmeyen bir kimlik kullanılır.

```text
D:\Kasalar\Sirket\
├── .git\          Git etkinse yerel geçmiş ve uzak depo bağlantısı
├── kasa.json      Kasa kimliği ve veri biçiminin sürümü
└── veri\          Kasayı yeniden açmaya yetecek Asistan kayıtları
```

[Mevcut SQLite veritabanı](../app/src/main/store.ts) WAL kullanır. Son değişiklikler [ayrı bir dosyada bulunabilir](https://sqlite.org/wal.html#the_wal_file). Önerimiz, çalışan veritabanını ve yerel yedekleri Git klasörünün dışında her kasa ve çalışma kopyası için ayrı tutmak. Git’e yalnız taşınabilir kayıtlar yazılır. Klasörün şifrelenmesi, cihazdaki veritabanını ve yedekleri kendiliğinden şifrelemez.

Uygulama kayıtla birlikte klasöre yazılacak değişiklikleri de kalıcı olarak saklar. Klasöre yazma tamamlanınca bunu bildirir. Dışarıdan yapılan Git işlemleri, yarım kalan yazımlar veya tanınmayan dosya sürümleri varsa eldeki kayıtları korur. Karşılaştırma bitmeden üzerine yazmaz.

**Dosya eki yoktur.** Asistan yalnız kendi oluşturduğu kasa tanımını ve doğruladığı veri dosyalarını sürüm takibine alır. Elle bırakılmış bir dosyayı uzantısı veya bulunduğu klasör nedeniyle kasa kaydı saymaz. Dosyaya dokunmaz. Daha önce Git’e eklenmiş dosyaları [`.gitignore` tek başına engellemez](https://git-scm.com/docs/gitignore). Bu yüzden önerimiz, gönderilecek commit’lerde kasa dışı dosya varsa gönderimi durdurup kullanıcıya nedenini göstermek.

## Kaydetme ve eşitleme önerisi

1. İşte görevi bitirip 45 dakika yazarsın. Görev ve süresi birlikte kaydolur. İnternet yokken ve elle eşitleme açıkken de kasa klasörü güncel tutulur.
2. **Şimdi eşitle** yalnız açık kasada çalışır. Asistan uzak değişiklikleri alır, son ortak sürümle yerel ve uzak kayıtları karşılaştırır. Yeni değişiklikleri kayda geçirir ve gönderir. Değişiklik yoksa gereksiz commit oluşturmaz.
3. Gönderim sırasında diğer bilgisayardan yeni bir sürüm gelirse Asistan [uzak geçmişi korur](https://git-scm.com/docs/git-push#_note_about_fast_forwards), güncel sürümü alıp tekrar karşılaştırır. Zorla göndermez.
4. Bağlantı kesilirse **Klasöre kaydedildi · 3 değişiklik gönderilmeyi bekliyor** görünür. Uzak kayıt doğrulandığında son başarılı eşitleme saati güncellenir. Evde yalnız son gönderilen hâli görebilirsin.
5. **Ayarlar → Bu kasa → Eşitleme** içinde **Yalnız elle** veya **Otomatik + elle** seçilebilir. Otomatik mod aynı adımları uygular. Günlük uzak yedek zamanlaması elle kullanımda beklenmedik bir gönderime yol açmamalıdır.

## Son düzenleme nasıl seçilir?

Öneri, son düzenlemeyi alan bazında uygulamak. İki cihaz aynı değişikliği yaptıysa yalnız bir kez uygulanır. Aynı görevin gününü ve notunu ayrı yerlerde değiştirdiysen ikisi de korunur. Telefonun göstermediği alanlar da korunur. Telefonda saat 09.00’da süreyi 45, bilgisayarda 09.15’te 60 dakika yaptıysan ve saatler güvenilirse sonuç 60 dakikadır. Telefonun 11.00’de bağlanması bunu değiştirmez. Önceki değer geri alınabilir. Bir değişiklik diğerini görerek yapılmışsa bu sıra cihaz saatinden önce gelir.

İki cihaz çevrimdışıyken saatlerin sırasına güvenilemiyorsa, biri silerken diğeri düzenlediyse veya aynı notun iki metni farklıysa iki sürüm saklanır. Sıra belirlenemiyorsa seçim istenir. Aynı başlıkla iki kez sıfırdan eklenen görevler farklı kimlik taşır. Bunlar otomatik silinmez, olası tekrar olarak birlikte gösterilebilir.

## Neyi koruyalım?

- [Yerel yedekler](Veri-ve-entegrasyonlar.md#saklama-ve-geçmiş) açık kasa için sürer. Günlük uzak yedek otomatik modda yalnız o kasa açıkken çalışır. Kaçan deneme, kasa tekrar açık ve çevrimiçi olduğunda yapılır. Yalnız elle modunda gönderim için **Şimdi eşitle** beklenir.
- Uzak kopyadan yeni cihazda seçilen kayıtlar kurulabilir. Bir yıllık geri alma geçmişi ve cihaz ayarları yerel kalır. Yanlış silme diğer cihazlara da ulaşabileceği için eski bir sürüm önce ayrı açılır. Kullanıcının seçtiği kayıtlar yeni değişiklik olarak geri gelir.
- Uygulamanın açık kaynak deposu ve ekibin salt okunur GitLab bağlantısı ayrı kalır (K08, K12). Yazma izni yalnız kasa için seçilen özel depoya verilir. Şifreli biçimde içerik cihazda şifrelenir. Dosya adları ve commit mesajları iş bilgisi taşımaz. Kurtarma anahtarı depodan ayrı tutulur.
- Şirket kayıtları yalnız izin verilen cihaz ve sunuculara taşınır. Proje silindiğinde [günlük satırı](../app/src/core/model.ts) aynı kasada kalır. Eşitleme başka bir kasanın bağlantısını veya erişim anahtarını kullanmaz.
- Görevler, adımlar, bekleyenler, toplantılar, notlar ve günlük için izin verilen alanlar açıkça seçilir. Erişim anahtarları, önbellekler, ekip verisi, öneriler ve yerel yedek klasörü dışarıda kalır. Rocket.Chat metinleri ve iç bağlantılar varsayılan olarak kapalıdır. Görev başlıklarına kopyalanmış şirket bilgisi yine hassas olabilir.

## İsteğe bağlı kasa şifrelemesi

**Karar (K46).** Yeni kasa oluştururken **Kasayı şifrele** kapalı gelir. Bu durumda kasa parolası gerekmez ve Git deposuna erişenler gönderilen kayıtları okuyabilir. Şifreleme seçilirse kullanıcı o kasaya bir parola verir. Bir kasanın tercihi diğerini etkilemez.

**Şifreli kasa için öneri.** Yeni cihazda kasayı ilk açışta parola istenir. GitHub ve GitLab’da commit zamanı ve değişen dosyalar görünür. Görev metinlerini okumak veya iki sürümün içerik farkını incelemek için Asistan gerekir. Depo boyutunu sınırlamak için yalnız değişen kayıtlar yeniden şifrelenir.

**Açık konu.** Parola unutulursa kullanılabilecek ayrı bir kurtarma anahtarı öneriliyor. Kasayı açan tüm anahtarlar kaybolursa Git’teki şifreli kopya tek başına açılamaz. [OWASP anahtar yedekleme rehberi](https://cheatsheetseries.owasp.org/cheatsheets/Key_Management_Cheat_Sheet.html#escrow-and-backup)

## Uygulama öncesi kontrol

[Store](../app/src/main/store.ts) değişiklikleri tek yerden yazıyor. Geri alma geçmişindeki son not satırı sonradan değişebiliyor ve bir yıldan eski satırlar temizleniyor. Bu yüzden eşitleme son ortak sürümü ayrıca saklamalı. Gönderim sırasında başka cihaz depoyu güncellediyse yeni sürüm okunup karşılaştırma tekrarlanmalı.

[Kayıtlar](../app/src/main/records.ts), [bağlantılar](../app/src/main/links.ts) ve [hatırlatmalar](../app/src/main/desktop.ts) bugün tek kullanıcı klasörüne göre çalışıyor. İlk testte Şirket kasasından Kişisel’e geçerken açık bir hızlı giriş penceresi ve geç dönen bir GitLab yanıtı olmalı. Hiçbiri Kişisel’e Şirket kaydı yazmamalı. Kasa listesi [güncellemede temizlenen](../app/src/main/update.ts) dizinde tutulmamalı.

İkinci testte aynı kasa iki bilgisayara klonlanmalı. Çevrimdışı düzenlenen kayıtlar eşitlenince iki cihazda aynı sonuç görülmeli. Görev ve gün başına tek süre kaydı olmalı. Üçüncü, boş bir cihazda şifresiz kasa parola sorulmadan, şifreli kasa kendi parolasıyla açılabilmeli. Bu denemeler hem GitHub hem GitLab ile yapılmalı.

Kasa değişiminden sonra önceki kasada toplantı ve otomatik eşitleme saati gelirse bu cihaz bildirim veya ağ isteği üretmemeli. Kasa klasörüne elle bırakılan bir PDF ve bir Excel dosyası diskte kalmalı, gönderilen hiçbir commit’te görünmemeli.

## Örnek veri boyutu

| 250 iş günü boyunca günde bir gönderim | Toplam sıkıştırılmış veri |
|---|---:|
| Her gün tüm kayıtlar | 12 MB |
| Her gün yalnız değişen kayıtlar | 178 KB |
| Değişen kayıtlar ve her 20 iş gününde bir tam kopya | 774 KB |

Bellekteki denemede [örnek verilerden](../app/test/core/calisma-ornek.ts) altı proje ve her gün beş yeni görev oluşturuldu. Her görev aynı gün süreyle kapatıldı. Proje, görev ve günlük satırları JSON olarak gzip ile sıkıştırıldı. Bunlar Git deposu boyutu tahmini değildir. Uzun notlar, şifreleme, Git ve ağ ek yükü ölçülmedi. Git geçmişindeki eski içerik, dosya silinince kendiliğinden kaybolmaz. [GitHub geçmiş temizleme rehberi](https://docs.github.com/en/authentication/keeping-your-account-and-data-secure/removing-sensitive-data-from-a-repository)
