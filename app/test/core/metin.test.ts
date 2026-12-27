import { test } from 'node:test';
import assert from 'node:assert/strict';
import { capitalize, clean, fold, listLines, wordIndex } from '../../src/core/text.ts';

test('arama Türkçe harflere ve büyük küçük harfe takılmaz', () => {
  assert.equal(fold('ŞARJ Eğrisi'), 'sarj egrisi');
  assert.equal(fold('Işık İzleme ÖLÇÜM'), 'isik izleme olcum');
  assert.equal(fold('Kâğıt'), 'kagit');
});

test('fold metnin uzunluğunu korur, bulunan yer özgün metinde aynıdır', () => {
  for (const s of ['İstanbul IŞIK', 'Kâğıt ÖLÇÜM ığüşöç', 'plain text']) assert.equal(fold(s).length, s.length);
});

test('kelime bütün olarak aranır', () => {
  assert.equal(wordIndex('Batarya toplantısı', 'batarya'), 0);
  assert.equal(wordIndex('X — Motor ECU testi', 'motor ecu'), 4);
  assert.equal(wordIndex('Bataryalar', 'batarya'), -1);
});

test('metin temizlenir ve sınırlanır', () => {
  assert.equal(clean('  iki   boşluk\n satır '), 'iki boşluk satır');
  assert.equal(clean('abcdef', 3), 'abc');
  assert.equal(capitalize('ilk harf'), 'İlk harf');
});

test('yapıştırılan listenin işaretleri atılır, ölçüler olduğu gibi kalır', () => {
  assert.deepEqual(listLines('- [ ] Probu bağla\r\n* [x] Kaydı aç\n\n1. Ölç\n12) Raporla\n• Temizle\n  - Topla'), ['Probu bağla', 'Kaydı aç', 'Ölç', 'Raporla', 'Temizle', 'Topla']);
  const olcu = ['3.3V hattını ölç', '-40 derecede dene', '1.2 sürümünü çıkar', '5 V besle', '*IDN? yanıtını oku'];
  assert.deepEqual(listLines(olcu.join('\n')), olcu);
});
