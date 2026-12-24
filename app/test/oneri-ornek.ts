// Günlükteki önerinin deneme projesi. Kurallar, sahte sunucular ve gerçek pencere aynı işlerle denenir.
// Adlar uydurmadır, kurallarda bunlara özel bir şey yoktur. Beklenen sonuçlar testlerde elle yazılıdır.
import { ahmet, BUGUN, deniz, eda, ornekIs, osman, type OrnekIs } from './ekip-ornek.ts';

const saat = (n: number) => `${BUGUN}T0${n}:00:00Z`;
/** KTR kullanıcının ürünü, Pompa sürücüsü ekibin ürünüdür. #51 kapalı, #53 GitLab’da açık ama tamamlanmıştır. */
export const oneriIsleri = (): OrnekIs[] => [
  ornekIs(12, 'KTR | Akım ölçüm devresi doğrulaması', '2026-12-01', '2026-12-28', [deniz], null, { labels: ['S1::Donanım', 'S2::Doğrulama', 'S3::Analog'], updated_at: saat(5) }),
  ornekIs(18, 'KTR | Kablo demeti çizimi', '2026-12-02', null, [deniz], null, { labels: ['S1::Donanım', 'S3::Mekanik'], updated_at: saat(4) }),
  ornekIs(25, 'KTR | Haberleşme protokolü dokümanı', '2026-12-04', '2026-12-30', [osman], '@deniz proje çalışanı', { labels: ['S1::Yazılım', 'S2::Belge'], updated_at: saat(3) }),
  ornekIs(31, 'Pompa sürücüsü | Basınç sensörü kalibrasyonu', '2026-12-05', '2026-12-29', [ahmet], null, { labels: ['S1::Yazılım', 'S2::Geliştirme', 'S3::Sürücü'], updated_at: saat(2) }),
  ornekIs(33, 'Pompa sürücüsü | Hız sınırı ayarı', '2026-12-06', null, [eda], null, { labels: ['S1::Yazılım', 'S3::Sürücü'], updated_at: saat(2) }),
  ornekIs(40, 'Haftalık koordinasyon toplantısı', '2026-12-07', '2026-12-31', [ahmet], null, { labels: ['S3::Sürücü'], updated_at: saat(1) }),
  ornekIs(51, 'KTR | Seri port sürücüsü', '2026-11-20', '2026-12-10', [deniz], null, { state: 'closed', labels: ['S1::Yazılım', 'S3::Sürücü'], updated_at: saat(6) }),
  ornekIs(53, 'KTR | Besleme filtresi seçimi', '2026-11-25', '2026-12-12', [deniz], 'Tamamlanan Kısım: done, t1, 0, 100', { labels: ['S1::Donanım', 'S3::Analog'], updated_at: saat(6) }),
];
/** Kullanıcının kendi işine açıkça uyar. */
export const KENDI = 'Akım ölçüm devresini doğruladım';
/** Ekipten bir işe açıkça uyar: aynı bileşen, aynı özel çalışma. */
export const EKIP = 'Pompa sürücüsünün basınç sensörü kalibrasyonunu yaptım';
/** Kullanıcının işine yakındır, kesin değildir; modele sorulur. */
export const YAKIN = 'Kablo demetini çizdim';
/** Hiçbir işe uymaz, yeni iş önerilebilir. */
export const YENI = 'KTR için yedek pil ölçer kartını tasarladım';
