// Eşleştirmenin ölçüldüğü örnekler: birbirine benzeyen ürünler, ortak adlı işler ve her metnin elle yazılmış doğru cevabı.
// Adlar uydurmadır. Liste kurallarla birlikte yazıldı, “Motor” ile “Motor ECU” gibi bazı kurallar burada görülen yanlışla düzeltildi:
// sayılar bağımsız bir başarı ölçüsü değildir, bir değişikliğin neyi bozduğunu gösterir.
import type { Done, PoolIssue, Tie } from '../src/core/match.ts';
import type { Project } from '../src/core/model.ts';

const proje = (id: string, name: string, labels: string[] = []): Project => ({ id, name, color: '#ff7b61', icon: 'chip', pos: 0, note: null, labels, repos: [], wiki: null, archivedAt: null, createdAt: 0 });
/** Kontrol kartının GitLab’daki adı KTR’dir, kullanıcı bunu bir kez eşlemiş. */
export const projeler: Project[] = [proje('xyz', 'XYZ'), proje('xyk', 'XYK'), proje('ktr', 'Kontrol kartı', ['KTR']), proje('motor', 'Motor'), proje('ecu', 'Motor ECU', ['S3::Motor ECU']), proje('pompa', 'Pompa sürücüsü')];

let sira = 100;
const is = (iid: number, title: string, projectId: string | null, tie: Tie = 'team', done: Done | null = null): PoolIssue => ({
  iid, title, labels: [], link: { project: 'ekip/isler', iid, url: `https://git.test/ekip/isler/-/issues/${iid}` }, tie, people: [], done, due: null, at: sira--, projectId,
});
export const isler: PoolIssue[] = [
  is(1, 'XYZ | Toplantı&Destek', 'xyz'), is(2, 'XYZ | Yazılım geliştirme', 'xyz'), is(3, 'XYZ | Donanım geliştirme', 'xyz'), is(4, 'XYZ | Haberleşme katmanı', 'xyz', 'assigned'),
  is(5, 'XYZ | Saha testi', 'xyz'), is(6, 'XYK | Toplantı&Destek', 'xyk'), is(7, 'XYK | Güç kartı tasarımı', 'xyk'), is(8, 'XYK | Isıl testler', 'xyk', 'assigned'),
  is(9, 'KTR | Toplantı ve destek', 'ktr', 'assigned'), is(10, 'KTR | Akım ölçüm devresi doğrulaması', 'ktr', 'assigned'), is(11, 'KTR | Kablo demeti çizimi', 'ktr', 'assigned'),
  is(12, 'KTR | Kullanım kılavuzu', 'ktr', 'mentioned'), is(13, 'Motor | Toplantı', 'motor'), is(14, 'Motor | Titreşim ölçümü', 'motor'), is(15, 'Motor ECU | Toplantı', 'ecu'),
  is(16, 'Motor ECU | Kalibrasyon tabloları', 'ecu'), is(17, 'Motor ECU | Arıza kodları', 'ecu', 'assigned'), is(18, 'Pompa sürücüsü | Basınç sensörü kalibrasyonu', 'pompa'),
  is(19, 'Pompa sürücüsü | Hız sınırı ayarı', 'pompa'), is(20, 'Pompa sürücüsü | Toplantı&Destek', 'pompa'), is(21, 'Haftalık ekip toplantısı', null), is(22, 'Laboratuvar düzeni', null),
  is(23, 'Eğitim | Yeni başlayanlar', null), is(24, 'Derleme sunucusunun bakımı', null), is(25, 'XYZ | Seri port sürücüsü', 'xyz', 'assigned', 'closed'), is(26, 'XYK | Besleme filtresi seçimi', 'xyk', 'assigned', 'finished'),
  is(27, 'KTR | Konnektör seçimi', 'ktr', 'assigned', 'gone'), is(28, 'Motor ECU | Güç kartı ısı ölçümü', 'ecu'), is(29, 'XYK | Güç kartı ısı ölçümü', 'xyk'),
];
export interface Ornek { metin: string; /** Doğru iş. Yoksa hiçbirine bağlanmamalı. */ dogru: number | null; tur: 'açık' | 'yazım' | 'takma ad' | 'eş anlam' | 'anlam' | 'belirsiz' | 'yok' }
export const ornekler: Ornek[] = [
  { metin: 'XYZ proje toplantısı', dogru: 1, tur: 'açık' }, { metin: 'XYZ toplantısına katıldım', dogru: 1, tur: 'açık' }, { metin: 'XYK haftalık toplantı', dogru: 6, tur: 'açık' }, { metin: 'xyk toplantısı yapıldı', dogru: 6, tur: 'açık' },
  { metin: 'Pompa sürücüsü toplantısı', dogru: 20, tur: 'açık' }, { metin: 'Motor ECU toplantısı', dogru: 15, tur: 'açık' }, { metin: 'Motor toplantısına girdim', dogru: 13, tur: 'açık' }, { metin: 'XYZ destek verdim', dogru: 1, tur: 'açık' },
  { metin: 'KTR akım ölçüm devresini doğruladım', dogru: 10, tur: 'açık' }, { metin: 'Kablo demeti çizimi', dogru: 11, tur: 'açık' }, { metin: 'Pompa sürücüsünün basınç sensörü kalibrasyonu', dogru: 18, tur: 'açık' }, { metin: 'XYZ yazılımını geliştirdim', dogru: 2, tur: 'açık' },
  { metin: 'XYZ saha testini yaptım', dogru: 5, tur: 'açık' }, { metin: 'Motor titreşim ölçümünü yaptım', dogru: 14, tur: 'açık' }, { metin: 'XYK güç kartının ısı ölçümü', dogru: 29, tur: 'açık' }, { metin: 'Motor ECU güç kartı ısı ölçümü', dogru: 28, tur: 'açık' },
  { metin: 'Pompa sürcüsü toplantısı', dogru: 20, tur: 'yazım' }, { metin: 'Pompa sürücüsü basnç sensörü kalbrasyonu', dogru: 18, tur: 'yazım' }, { metin: 'KTR kablo demti çizimi', dogru: 11, tur: 'yazım' }, { metin: 'XYZ toplntısı', dogru: 1, tur: 'yazım' }, { metin: 'Motor ECU kalibrsyon tablosu', dogru: 16, tur: 'yazım' },
  { metin: 'Kontrol kartı toplantısı', dogru: 9, tur: 'takma ad' }, { metin: 'Kontrol kartının akım ölçüm devresi doğrulaması', dogru: 10, tur: 'takma ad' }, { metin: 'Kontrol kartı kablo demeti', dogru: 11, tur: 'takma ad' },
  { metin: 'XYZ ekibiyle görüştük', dogru: 1, tur: 'eş anlam' }, { metin: 'XYK için yardım ettim', dogru: 6, tur: 'eş anlam' }, { metin: 'Motor ECU ekibiyle konuştuk', dogru: 15, tur: 'eş anlam' },
  { metin: 'XYZ CAN mesajlarını yazdım', dogru: 4, tur: 'anlam' }, { metin: 'XYK şemasını çizdim', dogru: 7, tur: 'anlam' }, { metin: 'Motor ECU hata kodlarını ekledim', dogru: 17, tur: 'anlam' }, { metin: 'XYK termal kamera denemesi', dogru: 8, tur: 'anlam' }, { metin: 'KTR el kitabını düzenledim', dogru: 12, tur: 'anlam' },
  { metin: 'Güç kartı ısı ölçümü yaptım', dogru: null, tur: 'belirsiz' }, { metin: 'Toplantıya katıldım', dogru: null, tur: 'belirsiz' }, { metin: 'toplantı', dogru: null, tur: 'belirsiz' }, { metin: 'XYZ', dogru: null, tur: 'belirsiz' }, { metin: 'Destek verdim', dogru: null, tur: 'belirsiz' },
  { metin: 'XYQ toplantısı', dogru: null, tur: 'yok' }, { metin: 'ABC proje toplantısı', dogru: null, tur: 'yok' }, { metin: 'XYQ güç kartı ısı ölçümü', dogru: null, tur: 'yok' }, { metin: 'Tedarikçiden fiyat aldım', dogru: null, tur: 'yok' }, { metin: 'Yıllık izin planı', dogru: null, tur: 'yok' },
  { metin: 'Ofis taşınması', dogru: null, tur: 'yok' }, { metin: 'Pompa siparişi verdim', dogru: null, tur: 'yok' }, { metin: 'XYK seri port sürücüsü', dogru: null, tur: 'yok' }, { metin: 'Kahve makinesinin bakımı', dogru: null, tur: 'yok' },
];
/** Hızlı ekle’de yazılanlar: yapılacak iş çoğu zaman emir kipiyle yazılır. Yeni görev açık olmayan işe bağlanmaz. */
const g = (metin: string, dogru: number | null): Ornek => ({ metin, dogru, tur: dogru ? 'açık' : 'yok' });
export const gorevOrnekleri: Ornek[] = [
  g('KTR akım ölçüm devresini doğrula', 10), g('KTR kablo demetini çiz', 11), g('Kablo demetini çiz', 11), g('Pompa sürücüsünün basınç sensörünü kalibre et', 18), g('Motor titreşimini ölç', 14), g('XYK güç kartını tasarla', 7),
  g('XYK güç kartının ısısını ölç', 29), g('Motor ECU kalibrasyon tablolarını doldur', 16), g('KTR kullanım kılavuzunu yaz', 12), g('Pompa sürücüsünün hız sınırını ayarla', 19), g('XYZ saha testini yap', 5),
  g('XYZ toplantısına katıl', 1), g('Motor ECU arıza kodlarını ekle', 17), g('Laboratuvarı düzenle', 22), g('Derleme sunucusuna bak', 24), g('Kontrol kartının kablo demetini çiz', 11), g('Akım ölçüm devresini doğrula', 10),
  g('Motor titreşim ölçümünü yap', 14), g('Diş macunu al', null), g('Toplantıya katıl', null), g('Güç kartının ısısını ölç', null), g('KTR konnektörünü seç', null), g('Takım çantasını al', null), g('Motor yağı al', null),
  g('Pompa siparişi ver', null), g('Akım probunu tak', null), g('Bölüm başkanını ara', null), g('XYQ güç kartını tasarla', null), g('Kart seç', null), g('Rapor yaz', null), g('Motor yap', null), g('XYZ seri portunu seç', null),
];
/** Yalnız günlükte: iş artık açık olmasa da çalışma ona aittir. */
export const kapaliOrnekler: Ornek[] = [
  { metin: 'XYZ seri port sürücüsünü düzelttim', dogru: 25, tur: 'açık' }, { metin: 'XYK besleme filtresi seçimi', dogru: 26, tur: 'açık' }, { metin: 'KTR konnektör seçimini yaptım', dogru: 27, tur: 'açık' },
];

// Uzun başlıklar: iki üç işi bir cümlede toplayan ekip işleri ve kapanmış işler. Yazılan çalışma böyle bir başlığın ancak küçük bir bölümünü karşılar.
/** On dört alakasız kendi işi, yer kalınca listeyi eskiden bunlar dolduruyordu. */
const KENDI_ISLERI = ['Kalibrasyon', 'Yıllık eğitim planı', 'Envanter sayımı', 'Sunum şablonu', 'Fikstür çizimi', 'Kablo etiketleme', 'Depo düzeni', 'Lisans yenileme', 'Kılavuz çevirisi', 'Anket sonuçları', 'Yangın tatbikatı', 'Araç bakımı', 'Kütüphane taşıma', 'Bütçe tablosu'];
export const uzunIsler: PoolIssue[] = [
  is(1, 'GENEL | Ölçüm Kartı ile Kumanda Paneli Arasındaki Haberleşme Altyapısının Kurulması ve Testlerinin Gerçekleştirilmesi', null), is(2, 'ABC | Besleme Hattı Sürücü Yazılımının Geliştirilmesi ve Tezgâhta Doğrulanması', 'abc'),
  is(3, 'ABC | Titreşim Verisi Toplama Altyapısının Kurulması ve Raporlanması', 'abc'), is(4, 'DEF | Zamanlama Haritasının Çıkarılması ve Prototip Üzerinde İyileştirilmesi', 'def'),
  is(5, 'DEF | Isıl Çift Okuma Devresinin Tasarlanması ve Üretime Hazır Hâle Getirilmesi', 'def'), is(6, 'GENEL | Sürekli Tümleştirme Sunucusunun Yenilenmesi ve Derleme Sürelerinin Kısaltılması', null),
  is(7, 'GENEL | Kod İnceleme Sürecinin Tanımlanması ve Ekibe Duyurulması', null), is(8, 'ABC | Elektronik Kontrol Kartının Titreşim ve Sıcaklık Testlerinin Yapılması', 'abc'),
  is(9, 'DEF | Yağ Basıncı Sensörünün Yerleşiminin Değiştirilmesi ve Doğrulanması', 'def'), is(10, 'GENEL | Malzeme Stok Listesinin Güncellenmesi ve Eksiklerin Sipariş Edilmesi', null), is(11, 'ABC | Toplantı&Destek', 'abc'), is(12, 'DEF | Toplantı&Destek', 'def'),
  is(21, 'GENEL | Eski Test Standının Sökülmesi ve Parçalarının Ayıklanması', null, 'team', 'closed'), is(22, 'ABC | Konnektör Seçiminin Yapılması ve Numune Siparişlerinin Verilmesi', 'abc', 'assigned', 'closed'),
  is(23, 'DEF | Açılış Sırasındaki Gerilim Düşümünün Ölçülmesi ve Giderilmesi', 'def', 'assigned', 'closed'), is(24, 'GENEL | Laboratuvar Güç Kaynaklarının Kalibrasyona Gönderilmesi', null, 'assigned', 'closed'),
  ...KENDI_ISLERI.map((ad, i) => is(100 + i, ad, null, 'assigned')),
];
export const uzunProjeler: Project[] = [proje('abc', 'ABC'), proje('def', 'DEF')];
export const uzunOrnekler: Ornek[] = [
  g('kumanda paneli haberleşme testi', 1), g('haberleşme altyapısını kurdum', 1), g('ölçüm kartı ile haberleşmeyi denedim', 1), g('besleme hattı sürücüsü', 2), g('besleme sürücü yazılımına devam', 2), g('titreşim verisi topladım', 3),
  g('zamanlama haritası çıkardım', 4), g('ısıl çift devresi çizdim', 5), g('derleme sunucusunu yeniledim', 6), g('kod inceleme süreci', 7), g('kontrol kartı titreşim testi', 8), g('yağ basıncı sensörü', 9), g('stok listesini güncelledim', 10),
  g('ABC toplantısı', 11), g('DEF proje toplantısı', 12), g('dişçiye gittim', null), g('toplantıya katıldım', null), g('araba yıkattım', null), g('rapor yazdım', null),
];
/** Yalnız günlükte: kapanmış uzun başlıklı işler. */
export const uzunKapaliOrnekler: Ornek[] = [g('eski standı söktük', 21), g('konnektör seçimi', 22), g('açılıştaki gerilim düşümünü ölçtüm', 23), g('güç kaynaklarını kalibrasyona yolladım', 24)];
