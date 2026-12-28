# Kodla çalışmak

[Buradan başla](../AGENTS.md) · [Proje](../Docs/README.md) · [Kararlar](../Docs/Kararlar.md) · [Teknoloji kaydı](../Docs/Teknoloji.md)

Node.js 24 ya da yenisi gerekir, 26.15 ile denendi. Komutlar bu klasörde çalışır. İlk seferde `npm install` internet ister, uygulamanın kendisi istemez.

| Komut | İş |
|---|---|
| `npm start` | Derler ve açar. Kayıtlar `%APPDATA%\Asistan-gelistirme` içindedir, kurulu sürümün kayıtlarına dokunmaz. |
| `npm run ornek` | Örnek verilerle açar |
| `npm run dev` | Arayüz değişince anında yeniler, ana süreç değişince yeniden başlatır |
| `npm test` | Kurallar, veritabanı, GitLab, Rocket.Chat ve yapay zekâ istemcileri (saniyeler sürer) |
| `npm run check` | Tür ve erişilebilirlik denetimi |
| `npm run test:e2e` | Gerçek pencerede kabul senaryoları, ekrana hiçbir şey açılmaz |
| `npm run test:paket` | Aynı senaryolar paketlenmiş programda |
| `npm run paket` | Kurulum dosyası ve taşınabilir sürüm, `dist/` içine |
| `npm run test:kurulum -- <önceki kurulum dosyası>` | Yeni kurulumu önceki sürüm açıkken üstüne kurar, kayıtların durduğuna bakar, sonra kaldırır. Asistan’ın kurulu olduğu bilgisayarda çalışmaz. |
| `npm run tasarim` | Stili ve bağımsız taslağı [onaylanan kaynaktan](../Docs/Tasarim/Kaynak/asistan.html) yeniden üretir |
| `npm run simge` | Program ve tepsi simgelerini, tasarım klasöründeki çizimleri yeniden üretir |
| `npm run tara` | Gönderilmemiş değişikliklerde e-posta, erişim anahtarı, yerel klasör ve özel sözcük arar. `.git/hooks/pre-push` içine `exec node app/scripts/tara.ts --push "$1"` yazılınca her `git push`’tan önce kendiliğinden çalışır. |

`npm run paket` “Can’t open output file” diye durursa virüs tarayıcı yeni yazılan dosyayı o an tutuyordur. Komutu yeniden çalıştır.

**Yeni sürüm yayımlamak.** `npm version --no-git-tag-version 1.10.1` ile numarayı değiştir, `npm run test:paket` geçince commit’le. Önceki sürümün üstüne kurmayı GitHub da dener, kayıt kaybolursa yayımlamaz. Sonra `git tag -a v1.10.1` ve `git push origin main v1.10.1`. GitHub [aynı kodu dener, paketler](../.github/workflows/surum.yml) ve [Releases](https://github.com/fatihfurkanersoy/is_takip_asistan/releases) bölümüne koyar. Etiketin açıklamasındaki satırlar “Yenilikler” olur. Pencere denemeleri orada çalışmaz.

## Nerede ne var?

| Klasör | Sorumluluk |
|---|---|
| `src/core` | Ürünün kuralları. Ekran, dosya ve ağ bilmez. Bütün değişiklikler `commands.ts` üzerinden geçer. Ekibin işleri `team.ts` ve `team-plan.ts` içindedir: ilki kimin hangi işi gördüğüne, ikincisi çubukların yerine karar verir. `my-issues.ts` kullanıcının kendi GitLab işlerini ve takvimdeki teslimleri çıkarır, `calendar.ts` ayın hücresinde yeri paylaştırır. İş aramasında `pool.ts` bilinen işleri birleştirir, `match.ts` uyanı yerelde bulur, `assist.ts` modelin sorusunu kurar ve yanıtını tartar. Modele giden bütün yönergeler `ai-prompts.ts` içindedir. `time-sync.ts` GitLab süreleriyle günlüğü eşleştirir, `time-view.ts` farkları, `time-plan.ts` gönderilecek ve silinecek kayıtları çıkarır. `mates.ts` aynı işe benzeyen günlük kayıtlarını bulur, `label-plan.ts` yeni issue’nun etiketlerini, `issue-form.ts` şablonunu ve form adresini hazırlar. `label-projects.ts` S3 etiketlerini projeye, `timelogs.ts` GitLab’daki süreleri günlük satırına çevirir. Chat’in kuralları `chat/` klasöründedir: mesaj, konu, tarih, başlık, arama, özet ve onay ayrı dosyalardır, bütün sayıları `limits.ts` içindedir. |
| `src/main` | Dosya, tepsi, hatırlatma ve ağ. Kayıtları yalnız `store.ts` yazar. `gitlab-link.ts` kişisel işleri, `team-link.ts` ekibi okur. Önerinin ne zaman sorulacağı `assist-link.ts`, isteklerin sırası ve sınırları `assist-queue.ts`, iş araması için GitLab okuması `issue-pool.ts`, yeni issue’nun etiketleri ile şablonları `issue-desk.ts`, GitLab sürelerinin okunması `times.ts`, yazılması ve silinmesi `time-send.ts`, zilin bildirimleri `bell.ts` içindedir. Rocket.Chat’in istekleri `rocket-queue.ts` ile `rocket-client.ts` içinden geçer. Chat’i `chat-desk.ts` yürütür: `chat-sync.ts` odaları okur, `chat-archive.ts` şifreli arşivi yazar, `chat-topics.ts` konuları kurar, `chat-brain.ts` modele sorar, `chat-search.ts` arar ve istenince geçmişi tarar. |
| `src/preload` | Arayüzle ana süreç arasındaki tek kapı |
| `src/ui` | Svelte ekranları. `design/tasarim.css` üretilir, elle düzenlenmez. Uygulamaya özgü ekler `app.css` içindedir. GitLab sekmesi `gitlab/` klasöründedir, stili de oradadır. Planım ve Takvim’deki GitLab işleri `lib/mine.svelte.ts` içinden gelir, oradan istek gitmez. Chat `chat/` klasöründedir, stili de oradadır. İlk kurulum `setup/` içindedir, Ayarlar aynı parçaları kullanır. |
| `test` | `core` ve `main` doğrudan, `e2e` gerçek pencerede. `sahte-gitlab.ts`, `sahte-rocket.ts` ve `sahte-model.ts` sunucuların yerini tutar. `ekip-ornek.ts` ekip planının dört kişilik örnek projesi, `oneri-ornek.ts` günlükteki önerilerin örnek işleri, `eslesme-ornek.ts` eşleştirmenin ölçüldüğü metinler, `e2e/uc-ekran-yardim.ts` Planım, Günlük ve Takvim’in dolu haftasıdır. `main/saat.ts` beklemeleri gerçek saniyeleri harcamadan denetir, `ag.ts` yoldaki istekler yanıtlanmadan saati ilerletmez. `bekle.ts` bir olayı bekler, gelmezse adını yazıp denemeyi düşürür. |

## Bir değişiklik nasıl ilerler?

1. Arayüz bir komut gönderir: `{ type: 'task.plan', id, day }`.
2. `execute` komutu satır değişikliklerine çevirir ya da `Refusal` ile kullanıcıya açıklar.
3. `Store` değişikliği ve geçmiş satırını aynı işlemde diske yazar. Geri alma ve geçmişe dönme bu satırları kullanır.
4. Yeni hâl bütün pencerelere aynı anda gider. Bu adımdaki bir hata yazılmış kaydı başarısız göstermez, haberi kaçıran pencere sonrakinde kayıtları baştan okur.

GitLab, Rocket.Chat ve yapay zekâdan gelen bilgi `Store.external` ile yazılır ve geçmişe girmez. Bu yol görev eklemez, görev bitirmez. İkisi de her zaman kullanıcının komutudur. GitLab sekmesinin okuduğu ekip bilgisi `Store`’a hiç uğramaz, ana süreçten doğrudan ekrana gider. Günlükteki ve Hızlı ekle’deki öneri de öyledir, kayda ancak kullanıcının komutuyla geçer.

## Değiştirirken

- Ortak Türkçe kuralları `turkish.ts`, gün ve saatlerin yazılışları `spoken.ts` içindedir. Hızlı ekle `quick-time.ts`, Chat `chat/when.ts` ve `chat/verdict.ts` ile cümlenin bağlamını değerlendirir. Yazım önerisini `wording.ts` ve `spelling.ts` denetler. Yapılmaması istenen işi `unwanted.ts` ayıklar.
- **AI ile bul** için `chat/ask.ts` önce alıntıları ayırır. Sunucuya gitme isteği ve yasağı `chat/wish.ts`, sözcüklerin nasıl birlikte aranacağı `chat/terms.ts` içindedir. `chat/search.ts` bu koşulları arşive ve saklanan mesajlara uygular. Normal arama cümleyi yorumlamaz. [S131–S133](../Docs/Akislar.md#chatin-kabul-kontrolü) için istek sayısı da [sahte sunucuyla](test/main/sohbet-gecmis.test.ts) sınanır.
- Yeni bir alan `model.ts` içindeki `TABLES` tablosuna, veritabanı adımı `database.ts` içindeki `MIGRATIONS` listesinin sonuna eklenir. Yayımlanan adım değiştirilmez.
- Çalışma Günlüğü `workDays` ve `workEntries` tablolarındadır. SQLite’taki `journal` geri alma ve geçmiş içindir, ikisi ayrıdır.
- Boş süre `null` olarak kalır, sıfıra çevrilmez ([A17](../Docs/Kararlar.md)). Toplamlar `core/work.ts` içinden alınır. Günlük, istatistik ve Obsidian metni aynı işlevleri kullanır.
- `task.done` görevi yalnız bitirir. Süreyle birlikte bitiren `work.finish` ayrı komuttur.
- Kaybolmaması gereken her bilgi kayıt dosyasına yazılır (`setMeta`). `sistem/` klasörü her güncellemede boşalır, orada yalnız anahtarlar ve `ekip-yorumlari.json` kalır ([A14](../Docs/Kararlar.md)).
- Rocket.Chat’e yalnız `rocket-client.ts` gider, okuyabildiği uçlar orada listelidir. Okundu sayan ya da mesaj yazan bir uç eklenmez ([K08](../Docs/Kararlar.md)). [Sahte sunucu](test/sahte-rocket.ts) izinli listede olmayan isteği görürse denemeyi düşürür. Sınırların hepsi `core/chat/limits.ts` içindedir.
- Rocket.Chat mesajının iki ayrı yeri vardır. Chat’in kendiliğinden topladığı yalnız şifreli arşive (`chat/`) yazılır: kayıt dosyasına, yedeğe, Markdown’a, hata günlüğüne, zile ve işlem geçmişine girmez, ekrana da `chatSource` ve `findChat` ile, istenince gider. Kullanıcının bağlantısını yapıştırıp projeye sakladığı mesaj ise kişisel kayıttır (`messages`): kayıt dosyasında, yedekte ve açıksa Markdown kopyasında durur. Onu okuyan hesap `reader` alanındadır, bilinmiyorsa boş kalır ve tahmin edilmez ([A08](../Docs/Kararlar.md)).
- Chat’ten kayda geçen beş komut (`chat.accept`, `chat.bind`, `chat.update`, `chat.keep`, `chat.drop`) yalnız kullanıcının düğmesinden çıkar. Tekrarlanan toplantıda `only` zorunludur ([A75](../Docs/Kararlar.md)).
- Konuşma metni, `consentOf` o sunucu için izin olduğunu söylemeden modele gitmez. Sıradaki sorular da gönderilmeden önce buna yeniden bakar ([K92](../Docs/Kararlar.md)).
- Chat’in okuma kuralı değişince `chat-topics.ts` içindeki `RULES` artırılır, güncelleyende özetteki konular bir kez yeniden okunur. Kural ya da yönerge değişince [ornek.test.ts](test/core/chat/ornek.test.ts) sonucu [Chat-ornek.json](../Docs/Tasarim/Chat-ornek.json) ile karşılaştırır. Oradaki `expected` yalnız denemededir, uygulamanın kodunda kullanılmaz.
- `src/main/gitlab.ts` içinde yazan tek yol `#change`’dir: kullanıcının kendi süre kaydını ekler ya da siler, onu yalnız `time-send.ts` çağırır. Başka bir yazan istek eklenmez ([K08](../Docs/Kararlar.md)).
- Yazan istek `links.ts` içindeki `fetchGitLab` ile, kullanılmamış bir bağlantıdan gider. Electron, eski bir bağlantı yanıtsız kopunca isteği kendisi yineler ve GitLab ikinci bir kayıt açar. [sureler.test.ts](test/e2e/sureler.test.ts) bunu dener.
- Yazmadan önce o gün yeniden okunur, işlem `timeOps` içine yazılır. Yanıtı gelmeyen istek yinelenmez, sonucuna sonraki okuma karar verir ([A62](../Docs/Kararlar.md)). Eksik okuma `reconcile`’a verilmez.
- Öneriler yalnız `GitLab.read` okumasından doğar, sorgusu `assigned_to_me` olarak kalır. Kime ait olduğu anlaşılamayan iş `unsure` ile gelir: yeni öneri olmaz, eskisini de düşürmez. Ekip `GitLab.team` ile okunur, sonucu `absorb`’a verilmez, `team-link.ts` kayıtlara erişmez ([K31, A24](../Docs/Kararlar.md)). Bunu [ekip.test.ts](test/main/ekip.test.ts) ve [ekip-ayrilik.test.ts](test/e2e/ekip-ayrilik.test.ts) dener.
- Ekip okuması yalnız değişenleri ister (`GitLab.changed`), tam okuma günde birdir. Yeni bir toplu okuma da `rest` ile isteklerin arasını açar ve saklanabileni saklar ([K63](../Docs/Kararlar.md)). Bir iş gününün istek sayısını [ekip.test.ts](test/main/ekip.test.ts) sayar.
- Dışarıdan gelen satırlar kaynağı bırakıldığı için siliniyorsa `Store.cut` da çağrılır, yoksa eski bir işlemi geri almak onları geri getirir ([A26](../Docs/Kararlar.md)).
- Yedek almak ve yedeğe dönmek ana süreçte `ownOnly` ile korunur, örnek modda çalışmaz ([K93](../Docs/Kararlar.md)). Kişisel kayıt gereken yeni bir uç da onu çağırır.
- Kayıtlardan bir şeyi bellekte tutan ya da yanıt bekleyen her sınıf yedekten dönüldüğünü `records.onRestore` ile öğrenir ve elindekini bırakır. Orada kayda yazılmaz.
- İş araması ekip bilgisini de görür ama geri vermez: `pool.ts` ve `issue-pool.ts` içinden `absorb`’a, kayıtlara ya da ekibin önbelleğine bir şey yazılmaz ([K43](../Docs/Kararlar.md)). `look` hiç istek göndermez. `tick` açık işleri ve son kapananları arka planda, `fresh` son değişenleri kullanıcı bir işi arayınca, `search` eski işleri özellikle istenince okur. Yazmak hiçbirini başlatmaz.
- Öneri isteği yinelenmez. `callAi`’nin `simpler` seçeneği yalnız özetler içindir. Bütün süreler ve sınırlar `assist-limits.ts` içindedir ([K44](../Docs/Kararlar.md)).
- Modele giden her cümle `ai-prompts.ts` içindedir ve Ayarlar’da görünür. Başka yerde cümle eklenmez, yeni bir model çağrısı kendi yönergesini `PROMPT_IDS` listesine ekler ([K49](../Docs/Kararlar.md)). İş numarasını, yanıtın biçimini ve onayı kod denetler. Metnin kuruluş düzeni değişirse `RULES` artırılır, eski öneriler geçersiz olur.
- Kendiliğinden bağlanabilecek işe `match.ts` içindeki `clearMatch` ile `assist.ts` içindeki `judge` karar verir. İkisinden biri değişince `node scripts/derle.ts && node test/e2e/olcum.ts` çalıştırılır: doğru ve yanlış eşleşmeleri, son tuştan ekrana süreyi yarım dakikada yazar. `MODEL_MS=300-600` başka bir model hızını dener.
- Yeni görevin gününü yalnız `plan.ts` içindeki `slotOf` hesaplar. Asistan’ın koyduğu gün `due`’ya değil `autoDue`’ya yazılır: yalnız sıralar, gecikme ve teslim hesabına girmez ([K56](../Docs/Kararlar.md)). Son gün Asistan’da konunca ya da kaldırılınca `dueSetAt` yazılır, GitLab okuması o görevin tarihine dokunmaz ([A43, A48](../Docs/Kararlar.md)). Son gün her zaman `withDue` ile değişir, yoksa eski gün gecikme saydırmaya devam eder.
- GitLab işinin son gününü yalnız `team.ts` içindeki `issueDue` hesaplar ([K88](../Docs/Kararlar.md)). Görevin geçerli işi `gitlab.ts` içindeki `issueOf`’tan gelir: önce kendisininki, sonra başlığınınki. Bağı okuma değiştirmez, `task.match` değiştirir, kullanıcının istemediği işler `declined` içinde durur ([K89, A80](../Docs/Kararlar.md)).
- Günlük kutusunun durumunu yalnız `time-view.ts` içindeki `markOf` verir. Satır, kart, istatistik ve Markdown kendi hesabını yapmaz ([K25](../Docs/Kararlar.md)). Birkaç satırın paylaştığı kaydı `time-sync.ts` içindeki `allot` dağıtır, bilinmeyen pay `pool` olarak durur ([A81](../Docs/Kararlar.md)).
- Satırın GitLab’daki karşılığı `source` içindedir: kayıt numaraları ve satırın payına düşen süre. Aynı kaydın ikinci kez eklenmesini bu numaralar önler, gizlenen satırda (`hiddenWorks`) da dururlar ([A61, K72](../Docs/Kararlar.md)).
- İşlem geçmişine (`ai-log.ts`) günlük metni, istek ya da yanıt yazılmaz ([K45](../Docs/Kararlar.md)).
- Ana pencere tepside beklerken yok olabilir ([A15](../Docs/Kararlar.md)). Ekranın hatırlaması gereken yeni bir alan `app.svelte.ts` içindeki `KEPT` listesine eklenir. Yeniden kurulamayan yarım iş varsa `#rest` pencereyi bıraktırmaz.
- Deneme bayrakları: `--ornek` örnek veri, `--tepsi` pencere açmadan başlangıç, `--hizli` yalnız hızlı ekleme.
- Elle bakmak için: `node test/e2e/bak.ts takvim 1024 784 "tık:Takvim"`. Görüntü `test/e2e/cikti/` içine düşer. `GUNLUK=1` ortam değişkeni on günlük örnek günlüğü yükler ([calisma-ornek.ts](test/core/calisma-ornek.ts)), `TEMA=light` ve `YAZI=dm-sans` görünümü seçer. GitLab süreleri için: `node test/e2e/bak-sure.ts 1440 900 dark`.
- Taslakla karşılaştırmak için: `node scripts/derle.ts && node test/e2e/karsilastir.ts`. Sonuna `--yaz` eklenirse tasarım rehberindeki taslak görselleri de yenilenir.
- Yazı tipleri `src/ui/fonts/` içindedir, lisansları pakete girer. Pencere açılmadan tema ve yazı tipi `pages.ts` ile sayfaya yazılır, böylece öbür tema görünüp kaybolmaz. `settings.ts` içinde `firstSettings` yalnız ilk kurulumda geçer, güncelleyen kullanıcı için varsayılan değiştirilmez ([K60](../Docs/Kararlar.md)). Yazı tipi bir kez, kullanıcının isteğiyle değişti (`FONT_FORMAT`, [K71](../Docs/Kararlar.md)).
- Renkler: genel vurgu `--steel` (projenin sayfasında o projenin rengi), projeninki `--pc`, odaktaki `--focus`. Yeni bir ekran sabit renk yazmaz, bunları kullanır ([K07](../Docs/Kararlar.md)). Gerekirse iki temanın rengi `light-dark(açık, koyu)` ile yan yana yazılır. Onaylanmış ayrı renkleri olan tek yer GitLab sekmesidir, `--gl-` ile başlarlar ve dışarıda geçmezler.
