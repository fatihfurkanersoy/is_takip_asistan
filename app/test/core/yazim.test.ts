// Yazım denetimi: gerçek yanlış düzelir, anlamı değiştiren hiçbir şey düzeltme sayılmaz.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { isSpelling } from '../../src/core/spelling.ts';
import { safeFix } from '../../src/core/wording.ts';

const ayri = (ciftler: string) => ciftler.trim().split('\n').map((x) => x.split('→').map((y) => y.trim()) as [string, string]);

const UNLU = 'aeıioöuü', son = (w: string) => [...w].reverse().find((c) => UNLU.includes(c))!;
/** Eki ünlü ve ünsüz uyumuyla ekler: I dar, A geniş ünlü, D ise “d” ya da “t”dir. */
const ekle = (w: string, ek: string) => [...ek].reduce((s, c) => s + (c === 'I' ? { a: 'ı', ı: 'ı', e: 'i', i: 'i', o: 'u', u: 'u', ö: 'ü', ü: 'ü' }[son(s)]! : c === 'A' ? ('aıou'.includes(son(s)) ? 'a' : 'e') : c === 'D' ? ('fstkçşhp'.includes(s.at(-1)!) ? 't' : 'd') : c), w);
const KISI = ['m', '', 'k', 'n', 'nIz', 'lAr'];
function cekimler(kok: string): string[] {
  const y = UNLU.includes(kok.at(-1)!) ? 'y' : '', simdi = y ? ekle(kok.slice(0, -1), 'I') : ekle(kok, 'I');
  return [
    ...KISI.flatMap((k) => ['DI', 'mAdI', `${y}AmAdI`].map((z) => ekle(kok, z + k))), ...['um', '', 'uz', 'lar', 'du', 'sa'].flatMap((k) => [`${simdi}yor${k}`, `${ekle(kok, 'mI')}yor${k}`]),
    ...['k', 'klAr', 'ktI', 'ğIm', 'ğIz'].flatMap((k) => [ekle(kok, `${y}AcA${k}`), ekle(kok, `mAyAcA${k}`)]),
    ...['mA', 'mAm', 'mAz', 'mAk', 'mAyI', 'mAdAn', 'mAsIn', 'mAyIn', 'mIş', 'mAmIş', 'sIn', 'sA', 'mAsA', 'DIğI', 'mAdIğI', `${y}Ip`, `${y}ArAk`, `${y}An`, 'mAyAn', `${y}In`, `${y}Iş`, ''].map((z) => ekle(kok, z)),
  ];
}

test('bir eylemin hiçbir çekimi, çatısı ya da olumsuzu öbürünün yazım düzeltmesi değildir', () => {
  const aileler = ['gönder', 'yaz yazdır yazıl', 'bağla bağlan', 'başla başlat', 'bekle beklet beklen', 'çalış çalıştır', 'değiş değiştir', 'düzel düzelt', 'güncelle güncellen', 'eşle eşleş', 'üret üretil', 'sök sok', 'ölç', 'bit bitir', 'iste isten', 'ol öl', 'gör görün görüş', 'at tut tak'];
  let bakilan = 0;
  for (const aile of aileler) {
    const hepsi = [...new Set(aile.split(' ').flatMap(cekimler))];
    for (const a of hepsi) for (const b of hepsi) if (a !== b) { bakilan++; assert.ok(!isSpelling(a, b), `${a} → ${b}`); }
  }
  assert.ok(bakilan > 200_000, `${bakilan} çift`);
});

test('iki ayrı sözcük birbirinin düzeltmesi sayılmaz', () => {
  for (const cift of `eski eksi, aynı ayın, ayrı ayır, metin metni, resim resmi, kısım kısmı, izin izni, kart kat, bakım bakır, takım takı, sinir sinirli, bileşen birleşen, iletim iletişim, görünüm görüntüm, yazılı yazılım, ölçü ölçüm, ölçme ölçüme,
    kayak kaynak, hata hatta, hatan hattan, kesin kessin, basın bassın, üretim ürettim, eğitim eğittim, bitim bittim, kontrolü kontrollü, modele modelle, programı programmı, plana planla, işarete işaretle, ayara ayarla, bağlantı bağlandı, alıntı alındı,
    uç üç, diş dış, dişli dışlı, tip tıp, durum dürüm, isim işim, ise işe, iste işte, yani yanı, su şu, masa maşa, çok çök, sen şen, cam çam, kar kâr, acı açı, png ping, gps gaps, motorin motorun, ölçek olacak, yapısı yapışı, ısı işi, sınır sinir`.split(/,\s*/)) {
    const [a, b] = cift.split(' ') as [string, string];
    assert.ok(!isSpelling(a, b), `${a} → ${b}`);
  }
});

test('gerçek yazım yanlışı tanınır: eksik işaret, düşen ünlü, yer değiştiren ve çift harf, uyum, konuşma dili', () => {
  for (const [once, sonra] of ayri(`degistirdim → değiştirdim
    calismiyor → çalışmıyor
    testni → testini
    gidyor → gidiyor
    getiriyorm → getiriyorum
    haftalk → haftalık
    kartlarnı → kartlarını
    bakımnı → bakımını
    kontorl → kontrol
    ölçümelri → ölçümleri
    progamı → programı
    toplatı → toplantı
    sensdör → sensör
    etim → ettim
    dikat → dikkat
    kulandım → kullandım
    ettti → etti
    sürüüm → sürüm
    açdım → açtım
    sözlükü → sözlüğü
    kitapı → kitabı
    sensörun → sensörün
    kağıtı → kağıdı
    yapıcam → yapacağım
    yapmıcam → yapmayacağım
    gidicez → gideceğiz
    yapıyom → yapıyorum
    yanlız → yalnız
    herkez → herkes
    hala → hâlâ
    ETTIM → ETTİM`)) assert.ok(isSpelling(once, sonra), `${once} → ${sonra}`);
  assert.ok(!isSpelling('yapıcam', 'yapmayacağım') && !isSpelling('yapıcam', 'yapacağız') && !isSpelling('yalnız', 'yanlız'), 'olumsuzluğu, kişiyi ve doğruyu bozmaz');
});

test('cümlede bitişik ve ayrı yazılış: yalnız anlamı değişmeyen düzelir', () => {
  for (const [once, sonra] of ayri(`test masasında ki vidaları değiştirdm → Test masasındaki vidaları değiştirdim
    kartıda test ettim → kartı da test ettim
    konuşulanlarıda yazdım → konuşulanları da yazdım
    Test yapıldımı → Test yapıldı mı
    Kart bozukmu → Kart bozuk mu
    kart hazır mi → kart hazır mı
    kartı de ölçtüm → kartı da ölçtüm
    hiç bir kartı ölçmedim → hiçbir kartı ölçmedim
    farkettim ki kart bozuk → fark ettim ki kart bozuk
    ktrnin kartını ölçtüm → KTR’nin kartını ölçtüm`)) assert.equal(safeFix(once, sonra), sonra, `${once} → ${sonra}`);
  for (const [once, sonra] of ayri(`Kartları tek tek test ettim → Kartları tek test ettim
    Kartı adım adım test ettim → Kartı adım test ettim
    Bende iki kart var → Ben de iki kart var
    Raporda hazırladım → Rapor da hazırladım
    Toplantıda konuştuk → Toplantı da konuştuk
    Motor adımı → Motor adı mı
    Batarya eğitimi → Batarya eğiti mi
    Kart bozuk mu → Kart bozuk
    Kartı ve kabloyu taktım → Kartı, kabloyu taktım
    Kartı Ali’ye verdim → Kartı Aliye verdim
    Kartı Aliye verdim → Kartı Ali’ye verdim
    Hem kartı hem kabloyu ölçtüm → Kartı hem kabloyu ölçtüm
    kartı test ettim → KARTI TEST ETTİM`)) assert.equal(safeFix(once, sonra), null, `${once} → ${sonra}`);
});

test('bağlaç ve soru eki düzeltmesi bütün sözcüğü ve düzeltilen metnin son ünlüsünü gözetir', () => {
  for (const [once, sonra] of ayri(`Motor tamir → Motor demir
    Kartı test ettim → Kartı dest ettim
    Kartı da ölçtüm → Kartı de ölçtüm
    Ali de ölçtü → Ali da ölçtü
    Saat de belli → Saat da belli
    Kontrol de edildi → Kontrol da edildi
    ECU da çalışıyor → ECU de çalışıyor
    Pazar günü de ölçüm yap → Pazar günü da ölçüm yap
    Rapor hazır mı → Rapor hazır mi
    Hazır mısın → Hazır musun
    Geldi mi → Geldi mı
    Bitti mi → Bitti mu
    Ölçüm doğru mu → Ölçüm doğru mü
    Çalışıyor mu → Çalışıyor mısın
    Kart bozukmu → Kart bozuk mü`)) assert.equal(safeFix(once, sonra), null, `${once} → ${sonra}`);
  for (const [once, sonra] of ayri(`Hazır misin → Hazır mısın
    Çalışıyor mi → Çalışıyor mu
    Düzeldi mı → Düzeldi mi
    Ölçüm mu → Ölçüm mü
    Saat da belli → Saat de belli
    Kontrol mu edildi → Kontrol mü edildi
    Pazar günü da dene → Pazar günü de dene
    Test te bitti → Test de bitti`)) assert.equal(safeFix(once, sonra), sonra, `${once} → ${sonra}`);
});

test('sık yapılan yazım yanlışı elenmez, bitişik yazılınca başka anlama gelen söz ayrılmaz', () => {
  for (const [once, sonra] of ayri(`Hemde kartı ölçtüm → Hem de kartı ölçtüm
    belkide kart bozuk → belki de kart bozuk
    Yinede çalıştı → Yine de çalıştı
    gerçektende bozuk → gerçekten de bozuk
    Bugünde ölçüm yaptım → Bugün de ölçüm yaptım
    yarında ölçeceğim → yarın da ölçeceğim
    sonrada raporu yazdım → sonra da raporu yazdım
    buradada denedim → burada da denedim
    kontrol ettimde sorun yok → kontrol ettim de sorun yok
    dedimki kart bozuk → dedim ki kart bozuk
    gördümki kart yanmış → gördüm ki kart yanmış
    biliyorumki kart bozuk → biliyorum ki kart bozuk
    Yalnış kartı ölçtüm → Yanlış kartı ölçtüm
    Aliminyum gövdeyi ölçtüm → Alüminyum gövdeyi ölçtüm
    labaratuvarda ölçtüm → laboratuvarda ölçtüm
    dökümanı yazdım → dokümanı yazdım
    sensör deyerleri değişti → sensör değerleri değişti
    batarya deyişti → batarya değişti
    bişey yok → bir şey yok
    ozaman ölçtüm → o zaman ölçtüm
    nekadar sürdü → ne kadar sürdü
    pekçok kart ölçtüm → pek çok kart ölçtüm
    birdaha ölçtüm → bir daha ölçtüm
    şuan çalışıyor → şu an çalışıyor
    buyüzden bekledim → bu yüzden bekledim
    ölçümü kayıt ettim → ölçümü kaydettim
    isteği red ettim → isteği reddettim
    eksikleri tammaladım → eksikleri tamamladım
    bilgisayarta denedim → bilgisayarda denedim`)) assert.equal(safeFix(once, sonra), sonra, `${once} → ${sonra}`);
  for (const [once, sonra] of ayri(`Odada ölçtüm → Oda da ölçtüm
    Adımda hata var → Adım da hata var
    Yardımda bulundum → Yardım da bulundum
    Testimde hata var → Testim de hata var
    Kedilerde denedim → Kediler de denedim
    Saat birde başladık → Saat bir de başladık
    Onda hata var → On da hata var
    Arada bozuldu → Ara da bozuldu
    Sırada batarya var → Sıra da batarya var
    Sahada ölçtüm → Saha da ölçtüm
    Günde iki test yaptım → Gün de iki test yaptım
    Sonradan bozuldu → Sonra dan bozuldu
    Evdeki kartı ölçtüm → Evde ki kartı ölçtüm
    Seninki bozuk → Senin ki bozuk
    Yarınki toplantı iptal → Yarın ki toplantı iptal
    Belkide bozuk değil → Belki bozuk değil
    Dedimki kart bozuk → Dedi ki kart bozuk
    Yalnız kartı ölçtüm → Yanlış kartı ölçtüm
    Döküm yazıldı → Doküman yazıldı
    Deyişi yazdım → Değişimi yazdım
    Kayıt ettim → Kayıt edeceğim
    Kaydettim → Kayıt etmedim
    Ortada ölçtüm → Orda da ölçtüm
    Hayattan bir örnek → Hayatdan bir örnek
    Bir daha ölçtüm → Bir de ölçtüm
    O kadar ölçtüm → Ne kadar ölçtüm`)) assert.equal(safeFix(once, sonra), null, `${once} → ${sonra}`);
});

test('çok yinelenen uzun metin de hemen karşılaştırılır', () => {
  const basla = performance.now();
  assert.equal(safeFix('ve ve ve '.repeat(20), `${'ve ve '.repeat(20)}ama`), null);
  assert.ok(performance.now() - basla < 500);
});
