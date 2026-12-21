# Asistan

Kişisel, çevrimdışı proje ve görev takibi · Tasarım ve planlama · 22 Aralık 2026

**[Etkileşimli taslağı aç](Tasarim/Asistan.html)** · [Kararlar](Kararlar.md) · [Ekranlar ve tasarım ölçüleri](Tasarim/README.md)

Asistan, birden fazla projeyi aynı hafta yürüten kişinin hangi işe döneceğini hatırlamasına yardım eder. Haftanın işleri tek yerde durur. Bir güne hiç iş koymamak da beş ayrı projeye bakmak da normaldir.

[![Asistan Planım ekranında haftalık görevler, seçili günün toplantıları ve dört projenin son durumu](Tasarim/Ekranlar/plan.png)](Tasarim/Asistan.html)

## İlk bakışta dene

1. `Tasarim/Asistan.html` dosyasını tarayıcıda aç. Kurulum veya sunucu gerekmez. Örnek takvim 21–27 Aralık 2026 haftasına sabitlenmiştir.
2. **40 A koruma testini yap** işini bugüne al. **Günü boşalt** ve ardından **Geri al** işlemlerini dene. Sağdaki toplantılarla 24 Aralık teslimini karşılaştır.
3. İşin adına tıkla. Bir adım işaretle, kısa bir not bırak, **İş değiştir** ile başka projeye geç. İlk işe dönüp kaldığın yeri kontrol et.
4. **Hafta planı** ile listeye dön. **Odakta** satırı durur. **Odağı bırak** seçimi temizler.

Örnek veriler kullan. Tarayıcı, izin veriyorsa denemeleri bu dosya için yerel olarak hatırlar. İlk hâli görmek için dosyayı yeni bir gizli pencerede aç. Taslakta gerçek bildirim, GitLab erişimi, Rocket.Chat aktarımı ve yapay zekâ çalışmaz.

## Devam edecek kişi için

| Konu | Kaynak |
|---|---|
| Neye karar verdik, hangi ayrıntılar açık? | [Karar kaydı](Kararlar.md) |
| Bir kullanıcı eylemi hangi bilgiyi değiştirmeli? | [Akışlar ve kabul senaryoları](Akislar.md) |
| Aynı görünümü nasıl üretiriz? | [Tasarım rehberi, ekranlar ve kaynak](Tasarim/README.md) |
| Hangi bilgi kişisel, hangisi dışarıdan geliyor? | [Veri ve entegrasyonlar](Veri-ve-entegrasyonlar.md) |
| Claude ve Codex teknoloji seçimine nasıl hazırlanacak? | [Teknik değerlendirme](Teknoloji.md) |

**Son durum.** Haftalık taslağın genel düzeni, renkleri ve biçimleri beğenildi. Çalışma adı **Asistan**. Sırada davranış ayrıntılarını netleştirmek var. Uygulama geliştirmesi henüz başlamadı. İleride aynı proje dizininde devam edilecek. `app/` şu anda boş.

**Kaynakların önceliği.** Son kullanıcı kararları ve [karar kaydı](Kararlar.md) ürün davranışını, [son taslak](Tasarim/Asistan.html) görünümü tarif eder. `arsiv/referans/` ilk görsel fikri, `arsiv/reports/` ve `arsiv/research_notes/` önceki araştırmaları saklar. Eski adlar, tek odaklı açılış ve araştırmadaki teknoloji önerisi tarihsel bağlamdır.

Yeni bir karar geldiğinde ilgili satırı ve gerekçesini güncelle. Ekran değiştiyse ilgili akışı, taslağı ve görseli birlikte yenile. Açık bir soruyu yalnızca dayanağı olan bir cevaba ulaştığında kapat.
