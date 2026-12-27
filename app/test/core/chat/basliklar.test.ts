import { test } from 'node:test';
import assert from 'node:assert/strict';
import { foundHead, freshHeads, headBook, newHead, OTHER, projectHead, type Placed } from '../../../src/core/chat/heads.ts';
import { isHush, noPrefs, readPrefs, readQuery } from '../../../src/core/chat/prefs.ts';
import type { ChatPrefs, Room } from '../../../src/core/chat/types.ts';
import type { Project } from '../../../src/core/model.ts';

const proje = (id: string, name: string, ek: Partial<Project> = {}) => ({ id, name, color: '#2f6fd0', icon: 'chip', labels: [], archivedAt: null, ...ek }) as unknown as Project;
const oda = (id: string, name: string, kind: Room['kind'] = 'channel'): Room => ({ id, name, kind, people: [] }) as unknown as Room;
const odalar = new Map([oda('r1', 'motor-test'), oda('r2', 'arac-testleri'), oda('d1', 'Motor ECU', 'dm')].map((r) => [r.id, r]));
const kitap = (prefs: Partial<ChatPrefs> = {}, projeler = [proje('a', 'Motor ECU', { labels: ['S3::BMS'] }), proje('b', 'Telemetri')], found = [newHead(foundHead('Arayüz'), 'Arayüz', 'found', [])]) => headBook({ projects: projeler, prefs: { ...noPrefs(), ...prefs }, found, room: (id) => odalar.get(id) });
const konu = (room: string, ek: Partial<Placed> = {}): Placed => ({ room, subject: null, choice: {}, ...ek });

test('başlığın sırası: konu seçimi, kanal kuralı, metindeki proje, öneri, kanal adı, Diğer', () => {
  const b = kitap({ rooms: { r1: { head: projectHead('b') } } });
  assert.deepEqual(b.place(konu('r1', { subject: projectHead('a'), choice: { head: foundHead('Arayüz') } })), { head: foundHead('Arayüz'), why: 'topic' });
  assert.deepEqual(b.place(konu('r1', { subject: projectHead('a') })), { head: projectHead('b'), why: 'room' });
  assert.deepEqual(b.auto(konu('r1', { subject: projectHead('a') })), { head: projectHead('a'), why: 'text' });
  assert.deepEqual(b.place(konu('r2', { subject: 'n:Arayüz' })), { head: foundHead('Arayüz'), why: 'ai' });
  assert.deepEqual(kitap().place(konu('r1')), { head: projectHead('a'), why: 'name' });
  assert.deepEqual([b.place(konu('r2')), b.place(konu('d1'))], [{ head: OTHER, why: 'none' }, { head: OTHER, why: 'none' }], 'özel konuşmanın adı proje sayılmaz');
});
test('metinde iki proje geçiyorsa tahmin edilmez, etiketin adı da tanınır', () => {
  const b = kitap();
  assert.equal(b.subject('Motor ECU ile Telemetri birlikte denenecek'), null);
  assert.equal(b.subject('BMS yazılımı hazır'), projectHead('a'));
  assert.equal(b.subject('hiçbiri yok'), null);
});
test('Asistan projesi başlıktan ayrıdır; “none” öneriyi kaldırır, rafa kalkan proje seçilemez', () => {
  const t = konu('r1', { subject: projectHead('a') });
  assert.deepEqual(kitap().project(t), { id: 'a', why: 'offer' });
  assert.deepEqual(kitap({ rooms: { r1: { project: 'none' } } }).project(t), { id: null, why: 'room' });
  assert.deepEqual(kitap({ rooms: { r1: { project: 'none' } } }).project({ ...t, choice: { project: 'b' } }), { id: 'b', why: 'topic' });
  const raf = kitap({ rooms: { r1: { head: projectHead('a'), project: 'a' } } }, [proje('a', 'Motor ECU', { archivedAt: '2027-01-01' as never }), proje('b', 'Telemetri')]);
  assert.deepEqual([raf.place(t).head, raf.project(t)], [OTHER, { id: null, why: 'none' }]);
});
test('yeni başlık ancak iki ayrı konuda önerilince açılır, var olanın adı ikinci kez açılmaz', () => {
  const b = kitap();
  assert.deepEqual(freshHeads(['n:Sensör Kartı'], b), []);
  assert.deepEqual(freshHeads(['n:Sensör Kartı', 'n:sensör-kartı', 'n:Telemetri', 'n:telemetri', null], b).map((h) => h.name), ['Sensör Kartı']);
});
test('bozuk tercih varsayılana döner, geçerli olan kalır', () => {
  const p = readPrefs({ pace: 'hizli', cards: 7, waitDays: 400, length: 45, hush: [1320, 420], rooms: { r1: { head: 'x', alias: '  ', purpose: 5 }, r2: null }, people: ['a', 'a', 3], saved: [{ id: 's', name: '', query: { quick: 'me', since: 'dün' } }, 5] });
  assert.deepEqual([p.pace, p.cards, p.waitDays, p.length, p.hush, p.rooms, p.people], ['standard', 2, 30, 45, [1320, 420], { r1: { head: 'x' } }, ['a']]);
  assert.deepEqual([p.saved.map((s) => s.name), p.saved[0]!.query.quick, p.saved[0]!.query.since], [['Arama'], 'me', null]);
  assert.deepEqual(readPrefs(null), noPrefs());
  assert.equal(readQuery({ text: 'x'.repeat(999) }).text.length, 300);
  assert.deepEqual([isHush([1320, 420], 1380), isHush([1320, 420], 60), isHush([1320, 420], 720), isHush([540, 600], 550), isHush(null, 0)], [true, true, false, true, false]);
});
