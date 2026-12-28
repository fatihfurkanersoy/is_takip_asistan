import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Refusal } from '../../src/core/commands.ts';
import { applyChanges } from '../../src/core/model.ts';
import { fillMessage, knownServer, messageLink, roomPath, serverUrl, splitMessage, toMessage, unread } from '../../src/core/rocket.ts';
import { search } from '../../src/core/search.ts';
import { an, ornek, projeId, PZT, sirala, yap } from './yardim.ts';

const SUNUCU = 'https://sohbet.firma.test', KIMLIK = 'CeXwh5eBbdrtvnqG6', BAG = `${SUNUCU}/channel/motor-ekibi?msg=${KIMLIK}`;

test('kopyalanan mesaj bağlantısından sunucu ve mesajın kimliği ayrılır', () => {
  assert.deepEqual(messageLink(` ${BAG}\n`), { url: SUNUCU, id: KIMLIK, href: BAG, direct: false });
  assert.equal(messageLink(`${SUNUCU}/direct/abc?msg=${KIMLIK}`)!.direct, true);
  for (const yol of ['group/gizli-oda', 'direct/KPkEYwKKBKZnEEPptaobEdbYhXfu5hkeqG', 'channel/genel/thread/7aDSXtjMA3KPLxLjt']) {
    assert.equal(messageLink(`${SUNUCU}/${yol}?msg=${KIMLIK}`)?.id, KIMLIK, yol);
  }
  assert.equal(messageLink(`https://firma.test/sohbet/group/oda?msg=${KIMLIK}`)?.url, 'https://firma.test/sohbet', 'alt klasörde kurulu sunucu');
  for (const metin of ['', 'Test düzeneği hazır.', `${SUNUCU}/channel/genel`, `https://git.firma.test/ekip/isler/-/issues/3?msg=${KIMLIK}`, `javascript:alert(1)//channel/x?msg=${KIMLIK}`, `${BAG} hazır`]) {
    assert.equal(messageLink(metin), null, metin);
  }
});

test('saklanan mesajın oda yolu Türkçe adı çözer, sunucu alt klasörünü ve yanıt yolunu almaz', () => {
  assert.equal(roomPath(BAG), '/channel/motor-ekibi');
  assert.equal(roomPath(SUNUCU + '/sohbet/group/ara%C3%A7-testleri/thread/123?msg=45678'), '/group/araç-testleri');
  assert.equal(roomPath(SUNUCU + '/direct/motor-ekibi?msg=45678'), '/direct/motor-ekibi');
  for (const ref of ['', SUNUCU + '/channel/', SUNUCU + '/channel/%FF?msg=45678']) assert.equal(roomPath(ref), null);
});

test('metinle birlikte yapıştırılan bağlantı ayrılır', () => {
  assert.deepEqual(splitMessage(`Test düzeneği hazır. ${BAG}`), { text: 'Test düzeneği hazır.', ref: BAG });
  assert.deepEqual(splitMessage(BAG), { text: '', ref: BAG });
  assert.deepEqual(splitMessage('Yalnız metin https://firma.test'), { text: 'Yalnız metin https://firma.test', ref: null });
});

test('sunucu, tarayıcıdan kopyalanan herhangi bir adresten anlaşılır', () => {
  for (const adres of [SUNUCU, 'sohbet.firma.test/', `${SUNUCU}/home`, `${SUNUCU}/channel/genel`, `${SUNUCU}/account/tokens`, BAG]) assert.equal(serverUrl(adres), SUNUCU, adres);
  assert.equal(serverUrl('https://firma.test/sohbet/home'), 'https://firma.test/sohbet');
  assert.deepEqual([serverUrl(''), serverUrl('ftp://firma.test')], [null, null]);
});

const yanit = (message: object) => ({ success: true, message: { _id: KIMLIK, rid: 'oda', msg: 'Merhaba', ts: new Date(an('2026-12-18', '00:30')).toISOString(), u: { _id: 'k', username: 'ahmet.y', name: 'Ahmet Yılmaz' }, ...message } });

test('gelen mesajdan metin, gönderen ve gün alınır', () => {
  assert.deepEqual(toMessage(yanit({ msg: 'Düzenek hazır.\n\n\n\nYarın başlarız.  ' })), { text: 'Düzenek hazır.\n\nYarın başlarız.', author: 'Ahmet Yılmaz', day: '2026-12-18' }, 'gün yerel saate göredir');
  assert.equal(toMessage(yanit({ u: { username: 'ahmet.y' } }))!.author, 'ahmet.y');
  assert.equal(toMessage(yanit({ alias: 'Derleme botu' }))!.author, 'Derleme botu');
  assert.equal(toMessage(yanit({ msg: `[ ](${BAG})\n[ ](${BAG})\nTamamdır` }))!.text, 'Tamamdır', 'alıntının görünmeyen bağlantısı metne girmez');
  assert.equal(toMessage(yanit({ msg: '', attachments: [{ title: 'olcum.csv', description: 'Son ölçüm' }] }))!.text, 'Son ölçüm');
  assert.equal(toMessage(yanit({ msg: '', file: { name: 'olcum.csv' } }))!.text, 'olcum.csv');
  assert.equal(toMessage(yanit({ msg: 'a'.repeat(9000) }))!.text.length, 5000);
});

test('okunamayan mesaj uydurulmaz', () => {
  for (const x of [null, 'merhaba', {}, { success: true }, yanit({ msg: '' }), yanit({ t: 'rm', msg: '' }), yanit({ t: 'e2e', msg: 'x8Fk2…' }), yanit({ msg: 5 })]) assert.equal(toMessage(x), null, JSON.stringify(x));
  assert.equal(toMessage(yanit({ ts: 'dün' }))!.day, null, 'günü anlaşılmayan mesajın metni yine saklanır');
});

test('yalnız bağlantısı verilen mesaj saklanır, metni sonra dolar', () => {
  const s0 = ornek(), projectId = projeId(s0, 'Motor ECU'), ekle = { type: 'message.add', projectId, text: '', author: '', day: PZT, ref: BAG } as const;
  const { state, created, notice } = yap(s0, ekle);
  assert.deepEqual([state.messages[created!]!.text, state.messages[created!]!.ref, notice], ['', BAG, 'Mesaj projeye bağlandı']);
  assert.deepEqual(unread(state, SUNUCU), [{ id: created, msgId: KIMLIK }]);
  assert.deepEqual(unread(state, 'https://baska.test'), [], 'anahtar yalnız kendi sunucusuna gider');
  assert.equal(search(state, 'rocket mesaj', PZT)[0]!.title, 'Rocket.Chat mesajı');
  const dolu = applyChanges(state, fillMessage(state, created!, { text: 'Düzenek hazır.', author: 'Ahmet', day: '2026-12-18' }, 'u1'));
  assert.deepEqual(dolu.messages[created!], { ...state.messages[created!]!, text: 'Düzenek hazır.', author: 'Ahmet', day: '2026-12-18', reader: 'u1' });
  assert.deepEqual([unread(dolu, SUNUCU), fillMessage(dolu, created!, { text: 'Başka', author: '', day: null }, 'u2'), fillMessage(s0, 'yok', { text: 'x', author: '', day: null }, 'u1')], [[], [], []]);
  assert.throws(() => yap(state, ekle), (e) => e instanceof Refusal && /zaten saklı/.test(e.message));
  assert.ok(yap(state, { ...ekle, projectId: projeId(s0, 'Batarya') }).created, 'başka projeye de saklanabilir');
});

test('okunamayan mesajın metni aynı bağlantıyla elle yazılabilir', () => {
  const s0 = ornek(), projectId = projeId(s0, 'Motor ECU'), ekle = { type: 'message.add', projectId, day: PZT, ref: BAG } as const;
  const bos = yap(s0, { ...ekle, text: '', author: '' }), r = yap(bos.state, { ...ekle, text: 'Düzenek hazır.', author: 'Ahmet' });
  assert.deepEqual([r.created, r.notice], [bos.created, 'Mesajın metni yazıldı']);
  assert.deepEqual(r.state.messages[bos.created!], { ...bos.state.messages[bos.created!]!, text: 'Düzenek hazır.', author: 'Ahmet' });
  assert.throws(() => yap(r.state, { ...ekle, text: 'Başka metin', author: '' }), /zaten saklı/);
});

test('bağlanırken adres, saklanan son mesajdan bilinir', () => {
  const s = ornek(), ekle = { type: 'message.add', projectId: projeId(s, 'Motor ECU'), text: 'x', author: '', day: PZT } as const;
  assert.equal(knownServer(s), '');
  assert.equal(knownServer(sirala(s, { ...ekle, ref: BAG }, { ...ekle, ref: '1234' })), SUNUCU);
});

test('bağlantısız mesajın metni boş olamaz', () => {
  const s = ornek(), projectId = projeId(s, 'Motor ECU');
  for (const ref of [null, 'https://firma.test']) assert.throws(() => yap(s, { type: 'message.add', projectId, text: ' ', author: '', day: PZT, ref }), Refusal);
  const elle = sirala(s, { type: 'message.add', projectId, text: 'Elle yazıldı', author: 'Eda', day: PZT, ref: BAG });
  assert.deepEqual(unread(elle, SUNUCU), [], 'elle yazılan metnin yerine geçilmez');
});
