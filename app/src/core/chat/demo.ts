// Chat’in örnek konuşmaları: 24 oda, 55 mesaj, 30 konu. Tarihler gezilen güne göre kurulur, hiçbir sunucuya ya da modele istek gitmez.
// Hazır yanıtlar gerçek modelin biçimindedir ve onunkilerle aynı denetimden geçer.
import { addDays, dayName, fmtDay, instant, monthOf, type Day } from '../dates.ts';
import { foundHead } from './heads.ts';
import type { Head, Person, Post, Room } from './types.ts';

/** Ay adına gelen ekler. */
const ENDINGS = { i: ['ı', 'ı', 'ı', 'ı', 'ı', 'ı', 'u', 'u', 'ü', 'i', 'ı', 'ı'], de: ['ta', 'ta', 'ta', 'da', 'ta', 'da', 'da', 'ta', 'de', 'de', 'da', 'ta'], e: ['a', 'a', 'a', 'a', 'a', 'a', 'a', 'a', 'e', 'e', 'a', 'a'] };
const PEOPLE = ['Sen', 'Mert', 'Emre', 'Eda', 'Bora', 'Okan', 'Derya', 'Selin', 'Deniz', 'Cem', 'Ece', 'Sarp', 'Oya', 'Ali', 'İpek', 'Burak', 'Nehir', 'Pelin', 'Gökçe', 'Kaan'];
/** Başında @ olan özel konuşmadır. */
const ROOMS = ['motor-test', 'motor-ecu', 'saha-sürümleri', 'batarya', '@U07', 'bms-sürüm', 'batarya-test', 'telemetri', '@U12', 'telemetri-saha', 'araç-testleri', 'sensör-kartı', '@U14', 'donanım', '@U16', 'şarj-test', 'şarj-sürüm', 'hil', 'stand-planı', 'hil-sonuç', 'gösterge', '@U19', 'hmi-tasarım', 'ağ-geçidi'];
const TYPES: Record<string, string> = { jpg: 'image/jpeg', png: 'image/png', pdf: 'application/pdf', csv: 'text/csv', html: 'text/html', xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', log: 'text/plain' };

export const DEMO_ME = 'U01', DEMO_PHOTO = '/file-upload/ornek/arac17_gosterge.jpg', DEMO_OPEN = 'R01/M01';
const no = (n: number, x: string) => `${x}${String(n).padStart(2, '0')}`;

export interface DemoChat {
  /** Örnekte saat hep on ikidir. */
  now: number; me: Person; people: Person[]; rooms: Room[]; posts: Post[];
  /** Projesi olmayan başlıklar, taslaktaki sırasıyla. */
  heads: Head[];
  /** Konu → modelin birinci ve ikinci yanıtı. */
  answers: Record<string, { first: object; second: object }>;
}
export function demoChat(today: Day): DemoChat {
  const D = [-1, 0, 1, 2, 3].map((n) => addDays(today, n)) as [Day, Day, Day, Day, Day], [dun, , yarin, uc, dort] = D;
  const ek = (day: Day, x: keyof typeof ENDINGS) => `${fmtDay(day)}’${ENDINGS[x][monthOf(day) - 1]}`, ad = (day: Day) => dayName(day), kucuk = (day: Day) => ad(day).toLocaleLowerCase('tr-TR');
  type Line = [room: number, from: number, day: Day, time: string, text: string, more?: { root?: number; file?: string }];
  const lines: Line[] = [
    [1, 2, dun, '16:20', '@furkan araç 17’de devir bir an sıfıra indi. Durunca bu fotoğrafı çektim. Kayda bakabilir misin?', { file: 'arac17_gosterge.jpg' }],
    [1, 3, dun, '16:32', 'Aynı aracı sabah ben de denedim. İlk çalıştırmada bir kez daha oldu.', { root: 1 }],
    [1, 2, today, '09:08', 'CAN kaydını ekledim. Özellikle 42. saniyeye bak.', { root: 1, file: `arac17_${today.slice(8)}${today.slice(5, 7)}.blf` }],
    [1, 4, today, '09:21', 'Saha paketine alıp almayacağımıza incelemeden sonra karar verelim.', { root: 1 }],
    [2, 5, today, '09:15', '@furkan #428’deki sıcaklık tablosunu güncelledim. Eksi değerlerdeki geçişlere sen de bakabilir misin?'],
    [3, 4, dun, '14:40', `@all v3.8 ${kucuk(dort)} sahaya çıkıyor. Dahil olacak işleri ${fmtDay(yarin)} 16.00’ya kadar altına yazın.`],
    [3, 1, dun, '14:55', 'Motor ECU sayaç düzeltmesi bende. Testten sonra iş numarasını yazacağım.', { root: 6 }],
    [3, 4, today, '10:02', '@furkan iş numarasının yanına araç tipini de ekler misin?', { root: 6 }],
    [1, 6, today, '08:35', 'Dünkü soğuk çalıştırma kayıtları ekte.', { file: 'soguk_v1.pdf' }],
    [1, 6, today, '09:21', 'İlk grafikte birimi yanlış yazmışım. Şunu kullanalım.', { root: 9, file: 'soguk_v2.pdf' }],
    [2, 7, dun, '15:40', 'P0606 tekrar düşüyor mu, doğrulayabilen oldu mu?'],
    [2, 5, today, '11:05', '20 çevrimde tekrarlamadı. Kalite de onayladı, kaydı kapattım.', { root: 11 }],
    [4, 8, today, '09:05', '@furkan bugün 14.00’te test sonuçlarına bakalım mı? Katılımını bildirir misin?'],
    [4, 3, today, '09:18', '14.00’te araç dışarıda olacak. 15.30’a alsak?', { root: 13 }],
    [4, 8, today, '10:42', `Tamam, ${fmtDay(today)} 15.30–16.00 kesinleşti. Oda 2’deyiz.`, { root: 13 }],
    [5, 7, today, '10:12', '12. hücre dün 18 mV sapmıştı. Bugünkünü de yanına koyup karşılaştırabilir misin?'],
    [5, 7, today, '10:15', 'İki koşum aynı sayfada.', { root: 16, file: 'hucre12.xlsx' }],
    [4, 9, today, '09:15', `@furkan arıza senaryoları bölümünü sen toparlar mısın? Doküman için son gün ${fmtDay(uc)}.`],
    [4, 9, today, '09:16', `Kalite ekibi ${ek(dort, 'de')} okuyacak.`, { root: 18 }],
    [6, 8, dun, '13:10', `@all BMS 2.6 için ${ek(dort, 'i')} hedefliyoruz.`],
    [6, 8, today, '11:27', `Tedarikçi dönüşü gecikti, ${kucuk(dort)} çıkmıyoruz. Yeni tarihi ayrıca yazacağım.`, { root: 20 }],
    [7, 10, today, '10:34', 'Dengeleme öncesi ve sonrası grafikler burada.', { file: `dengeleme_${today.slice(8)}.pdf` }],
    [8, 11, today, '10:11', '@furkan ring yolunda konum 12 saniye boyunca aynı. Cihazdan mı, sunucudan mı bakabilir misin?'],
    [8, 11, today, '10:13', 'Cihaz T-38, ham veri de burada.', { root: 23, file: 'T38_gps.csv' }],
    [9, 12, today, '11:03', 'Araç hızı artık VehSpdAvg. Panelde hâlâ eski isim mi okunuyor, kontrol eder misin?'],
    [10, 13, today, '09:45', `@all değişecek SIM kartların cihaz listesini ${fmtDay(dort)} öğlene kadar bekliyorum.`],
    [10, 13, today, '09:51', '@furkan T-38 ve T-41 seri numaralarını senden alabilir miyim?', { root: 26 }],
    [8, 11, dun, '16:08', `${ad(yarin)} 11.00’de rota değerlendirmesi yapalım.`],
    [8, 11, today, '10:53', `${ad(yarin)} toplantısı iptal. Raporu buradan ileteceğim.`, { root: 28 }],
    [11, 11, today, '08:25', 'Filo ölçümlerini ekledim.', { file: 'filo_v1.pdf' }],
    [11, 11, today, '11:05', 'İki araç numarası ters kalmış. Bu dosyayı baz alalım.', { root: 30, file: 'filo_v2.pdf' }],
    [12, 14, today, '08:40', '@furkan kanal 3’teki oynama eski kayıtta da var mı, karşılaştırabilir misin?'],
    [12, 14, today, '08:42', 'Ölçüm seti aynı, iki kaydı tek dosyaya koydum.', { root: 32, file: 'adc_kanal3.csv' }],
    [13, 14, today, '11:42', `Rev C’nin katsayı tablosunu ${fmtDay(uc)} 14.00’e kadar bana yollar mısın?`],
    [14, 15, today, '09:11', 'Sensör kartı Rev C için X2 konnektör dizilimi değişti. Yeni çizim ekte.', { file: 'X2_revC.pdf' }],
    [15, 16, today, '09:54', 'İkinci istasyonda bağlantı zaman aşımına düştü. CCS kaydına bakabilir misin?'],
    [15, 16, today, '09:56', 'Birinci istasyonda aynı araçla geçti.', { root: 36, file: 'istasyon2.log' }],
    [16, 16, today, '09:00', '@furkan yarın saha ekibiyle test planını görüşeceğiz. Sabah uygun musun?'],
    [16, 16, today, '11:32', `${fmtDay(yarin)} 10.00–10.30 kesin. Çevrimiçi yapıyoruz.`, { root: 38 }],
    [17, 17, today, '10:50', '@all v1.9 laboratuvar için hazır. Saha paketini ayrıca duyuracağım.'],
    [18, 10, today, '10:28', '@furkan 42 numaralı senaryoda eski sinyal adı kalmış. Betiği düzeltir misin?'],
    [18, 10, today, '10:31', 'Yeni ad IgnitionState. İlgili iş #517.', { root: 41 }],
    [19, 10, today, '08:53', `@all Stand 2 ${kucuk(uc)} 09.00–12.00 arası motor ekibine ayrıldı.`],
    [19, 18, today, '09:14', 'Rezervasyonu sisteme işledim.', { root: 43 }],
    [20, 18, today, '08:07', 'Gece koşumunda üç senaryo yarım kaldı, tekrar başlattım.'],
    [20, 18, today, '10:03', 'Üçü de geçti. Son rapor burada.', { root: 45, file: `hil_${today.slice(8)}${today.slice(5, 7)}.html` }],
    [21, 19, today, '11:24', '@furkan sıcaklık yükselince buzlanma simgesi sönmüyor. Son pakette kontrol eder misin?'],
    [22, 19, today, '09:21', `İki uyarı hâlâ taşıyor. Kısa metinleri ${ek(uc, 'e')} yetiştirebilir misin?`],
    [22, 19, today, '11:30', `Tasarım ekibi ek süre verdi. ${fmtDay(dort)} 15.00’e kadar göndermen yeter.`, { root: 48 }],
    [23, 20, today, '10:07', 'Gece temasının güncel önizlemesi burada. İkaz alanının kontrastını değiştirdik.', { file: 'gece_rev4.png' }],
    [24, 12, today, '09:46', '@furkan 0x321 CAN1’de var ama CAN2’de göremedim. Yönlendirmeyi doğrular mısın?'],
    [24, 12, today, '09:49', 'İki hattı aynı anda kaydettim.', { root: 51, file: 'gateway_321.blf' }],
    [24, 15, today, '11:07', `@furkan ${fmtDay(uc)} 10.00’da mesaj matrisini konuşalım mı?`],
    [24, 12, today, '11:12', 'O saat çakışıyor. 13.00 olur mu?', { root: 53 }],
    [24, 15, today, '11:35', '@all bu akşam paket kontrolünü sadece gece vardiyası yapacak. Diğer ekiplerden işlem beklemiyoruz.'],
  ];
  const minutes = (time: string) => Number(time.slice(0, 2)) * 60 + Number(time.slice(3));
  const posts = lines.map(([room, from, day, time, text, { root, file } = {}], i): Post => {
    const at = instant(day, minutes(time)), ext = file?.split('.').at(-1) ?? '';
    return {
      id: no(i + 1, 'M'), room: no(room, 'R'), at, edited: at, root: root ? no(root, 'M') : null, from: no(from, 'U'), text, quotes: [],
      mentions: text.startsWith('@furkan') ? [DEMO_ME] : text.startsWith('@all') ? ['all'] : [],
      files: file ? [{ id: `D${i + 1}`, name: file, type: TYPES[ext] ?? 'application/octet-stream', size: null, path: `/file-upload/ornek/${file}` }] : [],
    };
  });
  const people = PEOPLE.map((name, i): Person => ({ id: no(i + 1, 'U'), name, username: i ? name.toLocaleLowerCase('en-US') : 'furkan' }));
  const rooms = ROOMS.map((name, i): Room => (name[0] === '@' ? { id: no(i + 1, 'R'), kind: 'dm', name: people.find((p) => p.id === name.slice(1))!.name, people: [name.slice(1)] } : { id: no(i + 1, 'R'), kind: 'channel', name, people: [] }));
  const head = (name: string, color: string, icon: string): Head => ({ id: foundHead(name), name, color, icon, projectId: null, origin: 'found' });
  const heads = [head('Şarj Ünitesi', '#94dc58', 'plug'), head('Test Standı', '#fc75d5', 'gauge'), head('Gösterge Paneli', '#4f8dff', 'screen'), head('Ağ Geçidi', '#d9b896', 'layers')];

  const g = fmtDay;
  type Row = [root: number, head: string, kind: 'gorev' | 'toplanti' | 'bilgi', title: string, summary: string, from: number[], more?: { state?: string; day?: Day; at?: string; end?: string; place?: string; mine?: boolean }];
  const M = 'Motor ECU', B = 'Batarya', T = 'Telemetri', S = 'Sensör Kartı', C = 'Şarj Ünitesi', H = 'Test Standı', P = 'Gösterge Paneli', N = 'Ağ Geçidi';
  const said: Row[] = [
    [1, M, 'gorev', 'CAN kesintisini incele', 'Mert, araç 17’de devir bilgisinin neden sıfırlandığını soruyor. Fotoğraf ve CAN kaydı var.', [1, 3]],
    [5, M, 'gorev', 'Sınır değerleri kontrol et', 'Bora GitLab’daki düzeltmeyi gözden geçirmeni istedi. Özellikle eksi sıcaklıkları kontrol et.', [1]],
    [6, M, 'gorev', 'v3.8 işini bildir', `Sayaç düzeltmesini sen üstlendin. ${ad(yarin)} 16.00 bildirim için son saat. Sürüm ${kucuk(dort)} sahaya çıkacak.`, [1, 2, 3], { day: yarin, at: '16:00' }],
    [9, M, 'bilgi', 'Soğuk test raporu', 'Okan sıcaklık birimini düzeltti. Güncel ek ikinci dosya.', [1, 2], { mine: false }],
    [11, M, 'bilgi', 'P0606 kaydı kapandı', 'Tekrar testi tamamlandı. Bora kaydı kapattığını bildirdi.', [1, 2], { mine: false, state: 'bitti' }],
    [13, B, 'toplanti', 'Batarya testi', 'Selin, yorumlarda 14.00 yerine 15.30’u doğruladı. Katılımını bildirmeni de istiyor.', [1, 2, 3], { state: 'kesin', day: today, at: '15:30', end: '16:00', place: 'Oda 2' }],
    [16, B, 'gorev', '12. hücreyi karşılaştır', 'Derya dün ve bugün alınan iki ölçümdeki gerilim farkını karşılaştırmanı bekliyor.', [1, 2]],
    [18, B, 'gorev', 'Test dokümanını tamamla', `Deniz arıza senaryoları bölümünü senden istedi. ${ad(uc)} teslim, ${kucuk(dort)} ekip incelemesi var.`, [1, 2], { day: uc }],
    [20, B, 'bilgi', 'BMS v2.6 ertelendi', `Sürümün ${g(dort)} planı iptal edildi. Yeni tarih açıklanmadı.`, [1, 2], { mine: false }],
    [22, B, 'bilgi', 'Dengeleme grafikleri', 'Cem test grafiklerini paylaştı.', [1], { mine: false }],
    [23, T, 'gorev', 'GPS boşluğunu araştır', 'Ece rota üzerindeki 12 saniyelik konum boşluğunun kaynağını soruyor.', [1, 2]],
    [25, T, 'gorev', 'DBC eşlemesini doğrula', 'Sarp yeni sinyalin eski alanda görünüp görünmediğini kontrol etmeni istedi.', [1]],
    [26, T, 'gorev', 'SIM listesini gönder', `T-38 ve T-41 cihazlarının seri numaraları ${kucuk(dort)} öğlene kadar isteniyor.`, [1, 2], { day: dort, at: '12:00' }],
    [28, T, 'toplanti', 'Rota toplantısı iptal', 'Ece daveti iptal etti. Sonuçlar yazılı paylaşılacak.', [1, 2], { state: 'iptal', mine: false }],
    [30, T, 'bilgi', 'Ölçüm raporu', 'Ece araç numaralarını düzeltti. Geçerli sürüm ikinci PDF.', [1, 2], { mine: false }],
    [32, S, 'gorev', 'ADC gürültüsünü incele', 'Kalibrasyon ekibi, üçüncü kanaldaki dalgalanmayı aynı kartın önceki ölçümüyle karşılaştırmanı istedi.', [1, 2]],
    [34, S, 'gorev', 'Kalibrasyon tablosu', `Rev C katsayılarını ${kucuk(uc)} 14.00’e kadar Ali’ye göndermen gerekiyor.`, [1], { day: uc, at: '14:00' }],
    [35, S, 'bilgi', 'Rev C pin dizilimi', 'Donanım ekibi yeni konnektör şemasını paylaştı.', [1], { mine: false }],
    [36, C, 'gorev', 'CCS zaman aşımını incele', 'Burak ikinci istasyondaki bağlantı kaydını incelemeni bekliyor. İlk istasyonda sorun görülmemiş.', [1, 2]],
    [38, C, 'toplanti', 'İstasyon test toplantısı', `Burak, saha ekibiyle ${kucuk(yarin)} 10.00–10.30 arasındaki çevrimiçi toplantıyı kesinleştirdi.`, [1, 2], { state: 'kesin', day: yarin, at: '10:00', end: '10:30' }],
    [40, C, 'bilgi', 'Şarj yazılımı v1.9', 'Yalnızca laboratuvar paketi hazır. Saha sürüm tarihi belirtilmedi.', [1], { mine: false }],
    [41, H, 'gorev', 'HIL senaryosunu düzelt', 'Senaryo 42’de beklenen sinyal adı değişti. Test betiğinin güncellenmesi isteniyor.', [1, 2]],
    [43, H, 'bilgi', 'Stand 2 ayrıldı', '09.00–12.00 arası ekipman rezervasyonu var. Toplantı daveti yok.', [1, 2], { mine: false }],
    [45, H, 'bilgi', 'Gece testi geçti', 'Pelin başarısız koşumu tekrarladı. Son durum başarılı.', [1, 2], { mine: false }],
    [47, P, 'gorev', 'Buzlanma simgesini kontrol et', 'Gökçe, sıcaklık yükseldiğinde uyarının ekranda kaldığını bildirdi.', [1]],
    [48, P, 'gorev', 'TR metinlerini teslim et', `Ekrana sığmayan iki uyarı için kısa Türkçe metinler ${kucuk(dort)} 15.00’e kadar bekleniyor.`, [1, 2], { day: dort, at: '15:00' }],
    [50, P, 'bilgi', 'Gece teması güncellendi', 'Tasarım ekibi gece temasındaki kontrast değişikliklerini paylaştı.', [1], { mine: false }],
    [51, N, 'gorev', 'Yönlendirmeyi doğrula', 'Sarp, 0x321 mesajını iki hat arasında karşılaştırmanı istiyor.', [1, 2]],
    [53, N, 'toplanti', 'Ağ toplantısı', '10.00 ve 13.00 önerildi. Düzenleyen henüz bir saati onaylamadı.', [1, 2], { state: 'belirsiz' }],
    [55, N, 'bilgi', 'Gece vardiyası duyurusu', 'Paket kontrolü gece vardiyasına verildi. Senin adına bir iş çıkarılmadı.', [1], { mine: false }],
  ];
  const answers = Object.fromEntries(said.map(([root, baslik, tur, title, ozet, kaynak, { state = 'acik', day, at, end, place, mine = true } = {}]) => {
    const row = lines[root - 1]!;
    return [`${no(row[0], 'R')}/${no(root, 'M')}`, {
      first: { baslik, isler: [{ tur, ad: title, ozet, durum: state, bana: mine, yanit: mine && tur === 'gorev', gun: day ?? null, saat: at ?? null, bitis: end ?? null, yer: place ?? null, kaynak }] },
      second: { sonuc: [1, 2, 3].map((n) => ({ no: n, dogru: true, kaynak })) },
    }];
  }));
  return { now: instant(today, 12 * 60), me: people[0]!, people, rooms, posts, heads, answers };
}
