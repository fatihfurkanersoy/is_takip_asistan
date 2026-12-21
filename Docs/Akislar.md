# Kullanım akışları ve kabul senaryoları

[Başlangıç](README.md) · [Örneği aç](Tasarim/Asistan.html) · [Karar kaydı](Kararlar.md)

## Bir iş gününde üç farklı durum

| Durum | Kullanıcı ne yapar? | Asistan neyi korur? |
|---|---|---|
| Sabah rapor, hemen ardından birleştirme, sonra ekip arkadaşıyla inceleme | Raporun son noktasını kaydeder. İş değiştir ile Telemetri’ye, sonra Sensör Kartı’na geçer. | Her işin kendi notu ve alt adımları kalır. Toplantılar sağda görünür. |
| Test bütün günü kaplar | Seçili gün için Günü boşalt’ı kullanır. | Yalnız o günün açık görevlerinden planlanan gün kalkar. Haftalık kapsam, teslimler, yanıt beklenen konular ve toplantılar korunur. |
| Bir test iki üç gün sürer | Batarya görevini açar, Hazırlık ve Yük testi altında ilerler. Ertesi gün kaldığı yerden devam eder. | Odak seçimi gün seçimine bağlı değildir. Odak bırakıldığında iş açık kalabilir. |

## Ekranlar ve eylemler

### Planım

[Planım](Tasarim/Ekranlar/plan.png) · [Bekleyenler](Tasarim/Ekranlar/bekleyenler.png) · [Hızlı ekle](Tasarim/Ekranlar/hizli-ekle.png)

- Haftanın açık görevleri iki gruba ayrılır. İlk grup seçili güne atanmış işleri içerir. İkinci grup aynı haftanın diğer günlerine atanmış ve günü henüz belirlenmemiş işleri birlikte gösterir. Bir iş yalnız bir grupta yer alır.
- Tarih seçimi plan görünümünü ve sağdaki akışı birlikte değiştirir. Bir günün seçilmesi hiçbir görev kaydını kendiliğinden değiştirmez.
- **Bugüne al** ya da seçili güne taşıma oku, mevcut görevin plan gününü değiştirir. **Günü kaldır** görevi aynı hafta içinde esnek bırakır. Sürükleme de sıralama ve gruplar arası geçiş için kullanılabilir.
- **Sol halka** tamamlamayı değiştirir. **İş adı veya hedef simgesi** odağı açar. **Proje adı** proje ayrıntısına gider. Tamamlanan işler ayrı açılır listede tutulur.
- **Bekleyenler** dışarıdan yanıt beklenen konuları gösterir. Bir yanıtı kapatmak ilgili projeyi veya başka bir görevi kapatmaz.
- **Hızlı ekle** ile görev, toplantı ya da bekleyen oluşturulur. Görev için hafta esnek bırakılabilir ya da seçili gün atanabilir. Toplantı için gün, başlangıç ve süre girilir. Arama simgesi veya `Ctrl K` ile proje, iş ve toplantı bulunur. `Esc` açık formu kapatır.

### Odak

![Batarya çalışmasında odak, kaydedilen ilerleme ve iş değiştirme](Tasarim/Ekranlar/odak.png)

| Eylem | Sonuç |
|---|---|
| Bir iş seç | İlgili projenin adı, iş başlığı, kalınan nokta ve alt adımlar görünür. Güne atanması gerekmez. |
| Alt başlık ekle | Örneğin “Ölçümler” adında bir grup açılır. Yanındaki + ile birden fazla adım eklenebilir. |
| Bir adımı işaretle | Sayaç tamamlanan adım sayısını tüm grupların toplamına göre gösterir. |
| Kaldığın yer → Kaydet | Görev notu saklanır. Bu taslak proje kartını da günceller. Kalıcı davranış için A02 açık. |
| İş değiştir | Önceki görevde kaydedilmiş not ve ilerleme korunur. Yeni işin kendi adımları görünür. |
| Hafta planı | Listeye döner. Odakta satırından işe yeniden girilebilir. |
| Odağı bırak | Seçim kalkar. Görev ve kaydedilen adımlar kalır. |
| İşi bitir | Görev yerelde tamamlanır ve odak kalkar. GitLab’a işlem gönderilmez. |

### Projeler ve takvim

[Projeler](Tasarim/Ekranlar/projeler.png) · [Motor ECU](Tasarim/Ekranlar/motor-ecu.png) · [Haftalık takvim](Tasarim/Ekranlar/takvim.png)

Proje kartı son durumu ve sıradaki işi gösterir. Ayrıntıda son durum düzenlenebilir, iş başlıkları açılabilir ve henüz planlanmamış bir görev bu haftaya alınabilir. Yaklaşan toplantı ile GitLab ve Rocket.Chat bilgileri aynı projeye bağlanır.

Takvimde boş bir zaman hücresinden veya **Toplantı ekle** düğmesinden giriş yapılır. Taslaktaki ızgara örnek toplantıların başlangıç saatlerini kullanır. İstenen farklı saat formda yazılabilir. Teslimler altta ayrı görünür. Zil ve “10 dk” göstergesi uygulamadaki gerçek uyarının tasarım karşılığıdır.

## Örnek verilerle kabul kontrolü

Yeni veya ilk hâline getirilmiş bir örnekte başla. Bu senaryolar ileride uygulama ile de tekrarlanabilir.

| No | Deneme | Beklenen sonuç |
|---|---|---|
| S01 | İlk açılış | 6 açık görev, 3 bugün, 3 diğer, 2 bekleyen, 3 toplantı ve 4 proje kartı. Odak seçili değil. |
| S02 | 40 A koruma testini bugüne al | Dağılım 4 ve 2 olur. Toplam yine 6. 24 Aralık teslimi korunur. |
| S03 | S02’den sonra günü boşalt | Bugün 0, haftanın diğer işleri 6. Üç toplantı ile iki teslim değişmez. Çarşambaya atanmış anten işi çarşambada kalır. |
| S04 | Hemen Geri al | S02’deki 4 ve 2 dağılımı geri gelir. |
| S05 | 40 A koruma testinde yeni başlık ve tek adım ekle, işaretle | Başlangıçtaki 2/5 önce 2/6, ardından 3/6 olur. |
| S06 | Not kaydet, rapora geç, başka bir güne tıkla ve teste dön | Kaydedilen not ve 3/6 durumu görünür. |
| S07 | Hafta planına dön, Odakta satırını aç ve odağı bırak | Listeye ilk dönüşte odak durur. Bırakıldıktan sonra görev açık, odak boş kalır. |
| S08 | Çarşamba için bir görev ekle, haftayı değiştir | Yeni görev çarşambaya aittir. Sonraki haftada görünmez. |
| S09 | Toplantı ekle, ilgili proje ve gün akışını kontrol et | Aynı toplantı takvimde ve seçili günün akışında doğru saatte görünür. |
| S10 | 1024, 736 ve 375 px genişliklerde planı kontrol et | Görev, gün, takvim ve proje özetleri erişilebilir kalır. Dar görünümde simgelerin erişilebilir adları korunur. |

**Uygulama aşamasında doğrulanacaklar.** Ağsız ilk açılış, gerçek saatle 10 dakika öncesinde tek bildirim, kapanıp açılınca kalıcılık, çok günlük odak, GitLab’a yazma yapılmadığı ve kullanıcı onayından önce yapay zekânın iş oluşturmadığı ayrıca sınanmalı. Taslak bu kontrollerin yerine geçmez.
