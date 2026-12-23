import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fileName, markdownFiles, MARK } from '../../src/core/markdown.ts';
import type { State } from '../../src/core/model.ts';
import { an, bul, gun, ornek, projeId, PZT, sirala } from './yardim.ts';

const BU_HAFTA = 'Haftalar/2026-12-21.md';
const yaz = (s: State) => markdownFiles(s, an(PZT, '09:50'));
const icerir = (metin: string, satirlar: string[]) => { for (const x of satirlar) assert.ok(metin.split('\n').includes(x), `${x}\n---\n${metin}`); };

test('hafta dosyasında günler, toplantılar, işler ve bekleyenler okunur', () => {
  const s0 = ornek(), d = yaz(sirala(s0, { type: 'task.done', id: bul(s0, 'Eda ile şemayı incele').id, done: true }));
  icerir(d.get(BU_HAFTA)!, [
    MARK, '# 21 – 27 Aralık 2026', '## Pazartesi, 21 Aralık', '- 10:00–10:30 Batarya toplantısı · [[Batarya]]',
    '- [ ] Dünkü testin raporunu yaz (1/3) · [[Motor ECU]]', '- [x] Eda ile şemayı incele · [[Sensör Kartı]]', '## Haftanın diğer işleri',
    '- [ ] 40 A koruma testini yap (2/5) · [[Batarya]] · son gün 24 Aralık', '## Bekleyenler', '- Anten fiyat teklifi · [[Telemetri]] · 18 Aralık’tan beri',
  ]);
  assert.deepEqual([...d.keys()].filter((x) => x.startsWith('Haftalar')), ['Haftalar/2026-12-14.md', BU_HAFTA, 'Haftalar/2026-12-28.md']);
});

test('geçen haftanın bir gününde kalan iş bu haftanın dosyasında da bulunur', () => {
  const d = markdownFiles(ornek(), an(gun(8), '09:50')).get('Haftalar/2026-12-28.md')!;
  icerir(d, ['## Haftanın diğer işleri', '- [ ] Dünkü testin raporunu yaz (1/3) · [[Motor ECU]]']);
});

test('proje dosyasında kaldığın yer, başlıklar, adımlar ve saklanan mesajlar bulunur', () => {
  const proje = yaz(ornek()).get('Projeler/Motor ECU.md')!;
  icerir(proje, [
    '# Motor ECU', '**Kaldığın yer:** Paket kaybı %3’ten %1’e düştü.', '## CAN haberleşmesi',
    '- [ ] Dünkü testin raporunu yaz · [#142](https://gitlab.ornek/ekip/isler/-/issues/142)',
    '  - [x] Ölçüm kayıtlarını topla', '  - [ ] Paket kaybı grafiğini ekle', '## Rocket.Chat', '> Test düzeneği hazır.', '> — Ahmet, 18 Aralık',
  ]);
});

test('proje dosyasında notlar satırlarıyla, en yenisi önce durur', () => {
  const s0 = ornek(), m = Object.values(s0.meetings).find((x) => x.title === 'CAN test sonuçları')!;
  const s = sirala(s0,
    { type: 'note.add', projectId: m.projectId, day: gun(-7), title: 'Saha', text: 'Eski not' },
    { type: 'note.add', meetingId: m.id, day: PZT, text: 'Hız <250 kbit>\n- Rapor yazılacak' });
  icerir(yaz(s).get('Projeler/Motor ECU.md')!, [
    '## Notlar', '### 21 Aralık · CAN test sonuçları', 'Hız \\<250 kbit>', '- Rapor yazılacak', '### 14 Aralık · Saha', 'Eski not', '## Rocket.Chat',
  ]);
});

test('bağlantısıyla saklanan mesaja dosyadan da gidilir', () => {
  const s0 = ornek(), projectId = projeId(s0, 'Batarya'), ref = 'https://sohbet.firma.test/group/pil?msg=CeXwh5eBbdrtvnqG6';
  const s = sirala(s0, { type: 'message.add', projectId, text: '', author: '', day: PZT, ref });
  icerir(yaz(s).get('Projeler/Batarya.md')!, ['> Rocket.Chat mesajı', `> — 21 Aralık · [mesaja git](${ref})`]);
});

test('hafta dosyasında toplantının konumu ve katılım yazar', () => {
  const s0 = ornek(), m = Object.values(s0.meetings).find((x) => x.title === 'Batarya toplantısı')!;
  const s = sirala(s0, { type: 'meeting.edit', id: m.id, place: '2. kat' }, { type: 'meeting.attend', id: m.id, day: PZT, done: true });
  icerir(yaz(s).get(BU_HAFTA)!, ['- 10:00–10:30 Batarya toplantısı (2. kat, katıldın) · [[Batarya]]']);
});

test('dosya adları Windows’ta geçerlidir ve birbirinin üstüne yazmaz', () => {
  assert.equal(fileName('A/B: test?'), 'A-B- test-');
  assert.equal(fileName('con'), 'con_');
  assert.equal(fileName(' nokta... '), 'nokta');
  assert.equal(fileName('...'), 'Adsız');
  const s1 = sirala(ornek(), { type: 'project.add', name: 'Ev/İş', color: '#ff9984', icon: 'home' }, { type: 'project.add', name: 'Ev?İş', color: '#ff9984', icon: 'home' });
  const d = yaz(sirala(s1, { type: 'task.add', title: 'Boya', projectId: projeId(s1, 'Ev/İş') }));
  assert.deepEqual([...d.keys()].filter((x) => x.startsWith('Projeler/Ev')).sort(), ['Projeler/Ev-İş 2.md', 'Projeler/Ev-İş.md']);
  icerir(d.get(BU_HAFTA)!, ['- [ ] Boya · [[Ev-İş|Ev/İş]]']);
});

test('yazılan metin belgenin biçimini bozmaz', () => {
  const s = sirala(ornek(), { type: 'task.add', title: 'a <!-- b --> <script>', projectId: null, day: gun(1) });
  icerir(yaz(s).get(BU_HAFTA)!, ['- [ ] a \\<!-- b --> \\<script>']);
});

test('rafa kaldırılan projenin işleri kopyada da görünmez', () => {
  const s = ornek(), raf = yaz(sirala(s, { type: 'project.archive', id: projeId(s, 'Motor ECU'), archived: true }));
  assert.ok(!raf.has('Projeler/Motor ECU.md'));
  assert.doesNotMatch(raf.get(BU_HAFTA)!, /raporunu yaz|CAN hattını/);
  assert.match(raf.get(BU_HAFTA)!, /40 A koruma testini yap/);
});
