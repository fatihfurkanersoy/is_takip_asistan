# Claude ve Codex için teknoloji değerlendirmesi

[Başlangıç](README.md) · [Karar K11](Kararlar.md) · [Veri ve entegrasyonlar](Veri-ve-entegrasyonlar.md)

**Durum açık.** Uygulama geliştirmesi başlamadı. Ortak teknoloji seçimi henüz yapılmadı. Şimdiki HTML, CSS, JavaScript ve SVG dosyaları tasarım örneğini taşır. Bunların kullanılmış olması uygulamanın dilini, arayüz çatısını veya veri katmanını belirlemez.

## Önceki araştırmadan kalan adaylar

[Hazır uygulama araştırması](../arsiv/reports/Sade%20proje%20g%C3%B6rev%20takip%20uygulamalar%C4%B1.md) ve [sıfırdan geliştirme notu](../arsiv/research_notes/Sade%20proje%20g%C3%B6rev%20takip%20uygulamalar%C4%B1/tauri_from_scratch.md) Tauri 2, React ve TypeScript seçeneğini ele alıyor. Araştırma ilk görsel ve daha eski gereksinimlerle başladı. Sonradan haftalık plan, isteğe bağlı odak ve GitLab iş akışı netleşti. Adayları güncel senaryolarla karşılaştır.

Başlangıç hedefleri ücretsiz ve açık kaynak araçlar, Windows 10/11’de doğrudan çalıştırılabilir dağıtım, Linux ve macOS desteğiydi. Güncel somut kullanım ortamı çevrimdışı Windows 11 bilgisayarı. İlk sürümün platform kapsamı, dağıtım şekli ve projenin kendi lisansı henüz kesinleşmedi.

## Ortak değerlendirme soruları

| Alan | İki değerlendirmede de aranacak kanıt |
|---|---|
| Masaüstü dağıtımı | Temiz ve internetsiz Windows’ta ilk çalıştırma. Kurulum, ek çalışma zamanı, yönetici yetkisi ve taşınabilir sürüm ihtiyacı |
| Görsel uyum | Haftalık tasarımın tipografisi, SVG çizimleri, esnek sütunları, Türkçe karakterleri ve ölçeklenmesi |
| Kullanım hızı | Açılış, klavyeyle hızlı kayıt, sık proje geçişi ve çok sayıda yerel görevde arama |
| Takvim | Saat dilimi, uyku ve yeniden başlatma, pencere kapalıyken 10 dakika önce tek bildirim |
| Veri | Dosya / veritabanı / karma yaklaşım, çevrimdışı tutarlılık, arama, çökme sonrası toparlanma, yedek ve geçmiş |
| Bağlantılar | GitLab salt okuma, kimlik bilgisini yerel proje içeriğinden ayırma, çevrimdışı çalışma ve isteğe bağlı yerel model |
| Bakım | Paketleme, yükseltme, otomatik test, açık kaynak lisansları ve başka ajanların sürdürebilmesi |

## Sonraki teknik görüşme için önerilen yöntem

1. Claude ve Codex aynı [kullanım senaryolarını](Akislar.md) okuyup kendi önerisini, en güçlü alternatifini ve her ikisinin sınırlarını yazar.
2. Birlikte özellikle çevrimdışı ilk çalıştırma, bildirim ve veri kurtarma konularındaki ayrışmaları belirler. O aşamada sürüm ve platform iddialarını güncel resmî belgeler veya izin verilen bir denemeyle doğrular.
3. Ortak sonucu aşağıdaki kayda işler. Karar verilmemiş bir maddeyi açık bırakır. Kullanıcı geliştirmeye geçtiğinde uygulama aynı proje dizininde ilerler.

| Kayıt | Mevcut durum |
|---|---|
| Claude’un güncel tasarıma göre değerlendirmesi | Bekliyor |
| Codex’in karşılaştırmalı değerlendirmesi | Bekliyor |
| Ortak seçim ve gerekçesi | Açık |
| Kalıcı veri biçimi ve geçmiş | Açık |
| İlk sürüm platformları, bildirim yöntemi ve paketleme | Açık |
| Değerlendirme tarihi, kanıtlar ve kabul edilen ödünler | Henüz yok |

**İlk ürün görüşmesi için öneri.** Önce [A01–A03](Kararlar.md) üzerinden haftası biten görev, görev notunun proje özetine etkisi ve açık alt adımların davranışını netleştir. Bu üç karar, kalıcı veri düzenini ve odak ekranını doğrudan etkiler.
