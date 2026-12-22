import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Refusal } from '../../src/core/commands.ts';
import { applyChanges, heal, revert, type State } from '../../src/core/model.ts';
import { ornek, projeId, PZT, sirala, yap } from './yardim.ts';

const toplanti = (s: State, title = 'CAN test sonuçları') => Object.values(s.meetings).find((m) => m.title === title)!;
/** Örnekteki CAN toplantısına not yazılmış durum. */
function notlu(text = 'Karar: hız 250 kbit') {
  const s0 = ornek(), m = toplanti(s0), r = yap(s0, { type: 'note.add', meetingId: m.id, day: PZT, text });
  return { s: r.state, m, id: r.created!, r };
}

test('toplantı notu satırlarıyla saklanır ve toplantının projesine bağlanır', () => {
  const { s, m, id, r } = notlu('  Karar: hız 250 kbit  \r\n\r\n\r\n\r\n- Rapor cuma günü ');
  assert.deepEqual(s.notes[id], {
    id, projectId: m.projectId, meetingId: m.id, day: PZT, title: '', text: 'Karar: hız 250 kbit\n\n- Rapor cuma günü', createdAt: r.state.notes[id]!.createdAt,
  });
  assert.deepEqual([r.notice, r.about], ['Not kaydedildi', 'CAN test sonuçları']);
});

test('projeye toplantısız not da yazılır, sonra değişir ve silinir', () => {
  const s0 = ornek(), motor = projeId(s0, 'Motor ECU');
  const { state, created } = yap(s0, { type: 'note.add', projectId: motor, day: PZT, title: ' Saha  notu ', text: 'Kablo gevşek' });
  assert.deepEqual([state.notes[created!]!.title, state.notes[created!]!.meetingId], ['Saha notu', null]);
  const s = sirala(state, { type: 'note.edit', id: created!, text: 'Kablo değişti' });
  assert.deepEqual([s.notes[created!]!.title, s.notes[created!]!.text], ['Saha notu', 'Kablo değişti']);
  const silinen = yap(s, { type: 'note.remove', id: created! });
  assert.deepEqual(silinen.state.notes, {});
  assert.deepEqual(applyChanges(silinen.state, revert(silinen.state, silinen.changes)), s);
});

test('boş ve sığmayacak kadar uzun not kaydedilmez, sessizce kısaltılmaz', () => {
  const s = ornek(), projectId = projeId(s, 'Motor ECU');
  assert.throws(() => yap(s, { type: 'note.add', projectId, day: PZT, text: ' \n ' }), Refusal);
  assert.throws(() => yap(s, { type: 'note.add', projectId, day: PZT, text: 'a'.repeat(20_001) }), Refusal);
});

test('toplantının projesi değişince notu da o projeye geçer', () => {
  const { s, m, id } = notlu(), batarya = projeId(s, 'Batarya');
  assert.equal(sirala(s, { type: 'meeting.edit', id: m.id, projectId: batarya }).notes[id]!.projectId, batarya);
});

test('toplantı silinince notu projede kalır ve toplantının adını taşır', () => {
  const { s, m, id } = notlu(), { state, changes } = yap(s, { type: 'meeting.remove', id: m.id });
  assert.deepEqual([state.notes[id]!.projectId, state.notes[id]!.meetingId, state.notes[id]!.title], [m.projectId, null, 'CAN test sonuçları']);
  assert.deepEqual(applyChanges(state, revert(state, changes)), s);
});

test('sahipsiz kalan not kaybolmaz, yalnız bağı kopar', () => {
  const { s, id } = notlu();
  const { [toplanti(s).id]: _, ...meetings } = s.meetings;
  const eksik: State = { ...s, meetings }, sonra = applyChanges(eksik, heal(eksik));
  assert.deepEqual([sonra.notes[id]!.meetingId, sonra.notes[id]!.text], [null, 'Karar: hız 250 kbit']);
});
