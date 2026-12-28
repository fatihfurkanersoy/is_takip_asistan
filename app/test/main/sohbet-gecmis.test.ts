// Geçmişte arama yarıda kalınca, kısmen sürünce ve kapsam değişince: eksik tarama hiçbir zaman tam sayılmaz.
import { after, afterEach, beforeEach, test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { noQuery } from '../../src/core/chat/types.ts';
import { sahteMesaj, sahteRocket } from '../sahte-rocket.ts';
import { masa, ornekYukle } from './sohbet-masa.ts';

const r = await sahteRocket(), acik = new Set<Awaited<ReturnType<typeof masa>>>();
beforeEach(() => r.sifirla());
afterEach(async () => {
  const yasak = [...r.yasak];
  for (const m of acik) { await m.kapat(); fs.rmSync(m.klasor, { recursive: true, force: true }); }
  const hatalar = [...acik].flatMap((m) => m.hatalar);
  acik.clear();
  assert.deepEqual([yasak, hatalar, r.esanli], [[], [], 1]);
});
after(() => r.kapat());
const DK = 60_000, ECE = { _id: 'U11', username: 'ece', name: 'Ece' }, SORU = 'Geçmişte tara: fren';
const koy = (id: string, rid: string, metin: string, gun: string, ek: Record<string, unknown> = {}) => { const ts = `${gun}T09:00:00.000Z`; r.mesajlar[id] = sahteMesaj(id, metin, { rid, ts, _updatedAt: ts, u: ECE, ...ek }); };
const kur = async () => { const m = await masa(r); acik.add(m); ornekYukle(r); koy('E1', 'R01', 'Eski fren ölçümü.', '2026-10-05'); await m.basla(); return m; };
const aranan = () => r.istekler.filter((x) => x.yol.includes('chat.search')).length;
const say = async (m: Awaited<ReturnType<typeof kur>>, text = 'fren') => (await m.chat.search({ ...noQuery, text, since: '2026-09-01', until: '2026-11-30' }, {})).total;
const gecmis = async (m: Awaited<ReturnType<typeof kur>>) => (await m.chat.box()).past!;

test('429 taramayı durdurur, alınan kalır, süre dolmadan yeniden sormak istek göndermez, sonra eksik odalardan sürer', async () => {
  const m = await kur();
  let n = 0;
  r.araya = (yol, yanit) => { if (!yol.includes('chat.search') || ++n !== 6) return false; yanit.writeHead(429, { 'retry-after': '300' }); yanit.end('{}'); return true; };
  await m.tarama(SORU);
  const p = await gecmis(m), once = r.istekler.length;
  assert.equal(p.state, 'failed');
  assert.match(p.problem!, /istek sınırı doldu/);
  await m.tarama(SORU);
  assert.deepEqual([(await gecmis(m)).state, r.istekler.length], ['failed', once]);
  await m.gecsin(6 * DK);
  const once2 = aranan();
  await m.tarama(SORU);
  assert.deepEqual([(await gecmis(m)).state, await say(m)], ['done', 1]);
  assert.equal(aranan() - once2, 24 - 5, 'okunmuş beş oda yeniden sorulmaz');
});
test('bağlantı kesilince tarama tam sayılmaz, ağ gelince sürer; o sırada gelen mesaj normal eşitlemeyle alınır', async () => {
  const m = await kur();
  let n = 0;
  r.araya = (yol, yanit) => { if (!yol.includes('chat.search') || ++n < 4) return false; yanit.destroy(); return true; };
  await m.tarama(SORU);
  const p = await gecmis(m);
  assert.equal(p.state, 'failed');
  assert.match(p.problem!, /ulaşılamadı/);
  r.araya = null;
  const ts = new Date(m.saat.simdi).toISOString();
  r.mesajlar.YENI = sahteMesaj('YENI', 'Bugünkü yeni ölçüm.', { rid: 'R02', ts, _updatedAt: ts, u: ECE });
  await m.gecsin(20 * DK);
  assert.equal((await m.chat.search({ ...noQuery, text: 'bugünkü yeni' }, {})).total, 1);
  await m.tarama(SORU);
  assert.deepEqual([(await gecmis(m)).state, await say(m)], ['done', 1]);
});
test('tarama sürerken yeni mesaj gelir ve eşitlenir, taramanın sonucu ile odaların kaldığı yer karışmaz', async () => {
  const m = await kur();
  let n = 0;
  r.araya = (yol) => {
    if (yol.includes('chat.search') && ++n === 3) { const ts = new Date(m.saat.simdi).toISOString(); r.mesajlar.ARA = sahteMesaj('ARA', 'Tarama sürerken yazıldı.', { rid: 'R03', ts, _updatedAt: ts, u: ECE }); m.chat.refresh(); }
    return false;
  };
  await m.tarama(SORU);
  await m.gecsin(3 * DK);
  assert.deepEqual([(await gecmis(m)).state, await say(m), (await m.chat.search({ ...noQuery, text: 'sürerken yazıldı' }, {})).total], ['done', 1, 1]);
  const son = r.istekler.length;
  await m.gecsin(2 * DK);
  assert.ok(r.istekler.slice(son).every((x) => !/\.history/.test(x.yol) || !/oldest=2026-1[01]/.test(x.yol)), 'eşitleme geçmişe kaymaz');
});
test('erişilemeyen oda taramayı durdurmaz, atlandığı yazar ve dönemi eksik görünür', async () => {
  const m = await kur();
  r.odalar.R05!.erisim = false;
  await m.tarama(SORU);
  const p = await gecmis(m), f = await m.chat.search({ ...noQuery, text: 'fren', since: '2026-09-01', until: '2026-11-30' }, {});
  assert.deepEqual([p.state, p.skipped, f.total, f.gaps], ['done', 1, 1, true]);
});
test('özel mesajlar kapalıyken geçmiş taraması özel konuşmalara gitmez', async () => {
  const m = await kur(), ozel = Object.entries(r.odalar).filter(([, o]) => o.tur === 'd').map(([id]) => id);
  koy('OZ', ozel[0]!, 'Özelden fren notu.', '2026-10-06');
  m.chat.savePrefs({ ...(await m.chat.box()).prefs, dms: false });
  const once = r.istekler.length;
  await m.tarama(SORU);
  assert.equal((await gecmis(m)).state, 'done');
  assert.ok(!r.istekler.slice(once).some((x) => ozel.some((id) => x.yol.includes(`roomId=${id}&`) || x.yol.endsWith(`roomId=${id}`))));
  assert.equal(await say(m), 1);
});
test('başka sözcük, daha geniş tarih, durdurma ve temizleme önceki taramayı tam saymaz', async () => {
  const m = await kur();
  koy('E2', 'R02', 'Eski disk ölçümü.', '2026-09-10');
  let once = aranan();
  const yeni = () => { const x = aranan() - once; once = aranan(); return x; };
  await m.tarama('Ekim 2026’da gönderilen fren mesajını Rocket.Chat geçmişinde tara');
  assert.equal(yeni(), 24);
  await m.tarama('Ekim 2026’da gönderilen fren mesajını Rocket.Chat geçmişinde tara');
  assert.equal(yeni(), 0, 'aynı soru');
  await m.tarama('Ekim 2026’da gönderilen disk mesajını Rocket.Chat geçmişinde tara');
  assert.ok(yeni() > 0, 'başka sözcük');
  await m.tarama('Geçmişte tara: disk');
  assert.ok(yeni() > 0, 'daha geniş tarih');
  assert.equal(await say(m, 'disk'), 1);
  let n = 0;
  r.araya = (yol) => { if (yol.includes('chat.search') && ++n === 3) m.chat.stopPast(); return false; };
  await m.tarama('Geçmişte tara: motorin');
  assert.equal((await gecmis(m)).state, 'stopped');
  r.araya = null;
  yeni();
  await m.tarama('Geçmişte tara: motorin');
  assert.ok(yeni() >= 21, 'durdurulan tarama kalan odalardan sürer');
  await m.chat.clear({ since: '2026-10-01', until: '2026-10-31', dm: false });
  assert.equal(await say(m), 0);
  await m.gecsin(70 * DK);
  assert.equal(await say(m), 0, 'temizlenen kendiliğinden dönmez');
  yeni();
  await m.tarama(SORU);
  assert.ok(yeni() > 0, 'temizlenen dönem tam sayılmaz');
  assert.equal(await say(m), 1, 'açık istek geri getirir');
});
test('tırnak içindeki komut ve başka bir şeyi anlatan “eski” sunucuya istek göndermez, istenen yalnız arşivde aranır', async () => {
  const m = await kur(), ts = new Date(m.saat.simdi).toISOString();
  r.mesajlar.YAZI = sahteMesaj('YAZI', 'Ayşe “eski mesajları da tara” yazınca program ne yapıyor?', { rid: 'R02', ts, _updatedAt: ts, u: ECE });
  await m.gecsin(20 * DK);
  const once = r.istekler.length;
  for (const [soru, soz] of [
    ['“eski mesajları da tara” yazan mesajı bul', '"eski mesajları da tara"'], ['“tekrar sor” yazan mesajı bul', '"tekrar sor"'], ['“üç ay önce” ifadesini bul', '"üç ay önce"'], ['"SUNUCUDA ARA" diyen mesaj hangisi?', '"SUNUCUDA ARA"'],
    ['Eski motorun bakım raporunu bul', 'motorun bakım'], ['eski mesajları taramadan freni bul', 'freni'], ['sunucudaki hatayı bul', 'hatayı'],
  ] as const) {
    const y = await m.tarama(soru);
    assert.deepEqual([y.asked.past, y.asked.again, y.asked.query.since, y.asked.query.until, (await m.chat.box()).past], [false, false, null, null, null], soru);
    assert.ok(soz.startsWith(y.asked.query.text.split(' ')[0]!), `${soru}: ${y.asked.query.text}`);
  }
  assert.equal(r.istekler.length, once, 'hiçbiri istek göndermez');
  const { asked } = await m.tarama('“eski mesajları da tara” yazan mesajı bul');
  assert.deepEqual((await m.chat.search(asked.query, {})).hits.map((h) => h.kind === 'post' && h.post.id), ['YAZI']);
});
test('geçmişi tarama denince eksik ay için bile ağ isteği çıkmaz, sonradan açıkça istenirse taranır', async () => {
  const m = await kur(), once = r.istekler.length, sorular = m.sorulan.length;
  for (const soru of ['Geçmişi tarama, üç ay önceki fren raporunu bul', 'Sadece bu bilgisayarda eski mesajlarda fren veya batarya ara']) {
    const { asked } = await m.tarama(soru);
    assert.deepEqual([asked.past, asked.again, (await m.chat.box()).past, r.istekler.length, m.sorulan.length], [false, false, null, once, sorular]);
  }
  await m.tarama('Eski mesajlarda fren ara');
  assert.ok(aranan() > 0);
});
test('bu bilgisayarda bütünüyle duran dönem sunucuya sorulmaz, eksik dönem sorulur', async () => {
  const m = await kur(), once = r.istekler.length;
  for (const soru of ['Bugün Ece’nin gönderdiği raporu bul', 'dün yazılan fren mesajını bul', 'geçen hafta gönderilen fren mesajını göster']) {
    const { asked } = await m.tarama(soru);
    assert.deepEqual([asked.past, (await m.chat.box()).past, r.istekler.length], [true, null, once], soru);
  }
  await m.tarama('3 ay önce gönderilen fren mesajını bul');
  assert.ok(r.istekler.length > once && (await gecmis(m)).state === 'done');
  // Örnek verilerde dönem yazan soru reddedilmez, arşivdeki yanıt gelir.
  m.records.setDemo(true);
  m.chat.demo();
  const son = r.istekler.length;
  for (const soru of ['Bugün Ece’nin gönderdiği son filo raporu hangisiydi?', 'üç ay önce gönderilen fren raporunu bul']) await m.tarama(soru);
  assert.equal(r.istekler.length, son);
});
test('“fren ya da batarya” geçmişte ikisi için de aranır, hariç tutulan sözcük sunucuya gitmez', async () => {
  const m = await kur();
  koy('E2', 'R02', 'Eski batarya ölçümü.', '2026-10-06');
  koy('E3', 'R02', 'Eski fren ve balata ölçümü.', '2026-10-07');
  const once = r.istekler.length, { asked } = await m.tarama('Eski mesajlarda fren ya da batarya ara, balata hariç');
  assert.deepEqual([asked.query.text, asked.query.any, asked.query.not], ['', [['fren', 'batarya']], ['balata']]);
  const aranan = r.istekler.slice(once).filter((x) => x.yol.includes('chat.search')).map((x) => new URL(x.yol, 'http://x').searchParams.get('searchText'));
  assert.deepEqual([[...new Set(aranan)].sort(), aranan.length], [['batarya', 'fren'], 48]);
  assert.deepEqual((await m.chat.search({ ...asked.query, since: '2026-10-01', until: '2026-10-31' }, {})).hits.map((h) => h.kind === 'post' && h.post.id), ['E2', 'E1']);
  const son = r.istekler.length;
  await m.tarama('Eski mesajlarda fren ya da batarya ara, balata hariç');
  assert.equal(r.istekler.length, son, 'aynı soru yeniden sorulmaz');
  // Birlikte geçmesi gerekenlerde tek sözcük yeter, sonuç bu bilgisayarda süzülür.
  const iki = aranan.length;
  await m.tarama('Eski mesajlarda disk ve motorin ara');
  assert.equal(r.istekler.slice(son).filter((x) => x.yol.includes('chat.search')).length, iki / 2);
});
