import { test } from 'node:test';
import assert from 'node:assert/strict';
import { aiPlace, aiRoots, isLocalAddress } from '../../src/core/ai-address.ts';

test('yapıştırılan adresin kendisi ilk denenir, ardından bilinen uçlar ve üst klasörler', () => {
  assert.deepEqual(aiRoots('https://yz.sirket.test/llll'), [
    'https://yz.sirket.test/llll', 'https://yz.sirket.test/llll/v1', 'https://yz.sirket.test/llll/api',
    'https://yz.sirket.test', 'https://yz.sirket.test/v1', 'https://yz.sirket.test/api',
  ]);
  assert.deepEqual(aiRoots(' http://localhost:11434/v1/ ').slice(0, 2), ['http://localhost:11434/v1', 'http://localhost:11434']);
  assert.ok(!aiRoots('http://localhost:11434/v1').some((x) => /v1\/(v1|api)$/.test(x)));
});

test('uç noktanın kendisi ya da soru işaretli adres yapıştırılsa da kök bulunur', () => {
  for (const uc of ['/v1/chat/completions', '/v1/models', '/v1/completions/', '/v1/models?limit=5#x']) {
    assert.equal(aiRoots(`https://yz.sirket.test/llll${uc}`)[0], 'https://yz.sirket.test/llll/v1', uc);
  }
  // Ollama’nın kendi uçları: OpenAI uyumlu kök bir üsttedir.
  assert.ok(aiRoots('https://yz.sirket.test/ollama/api/chat').includes('https://yz.sirket.test/ollama/v1'));
});

test('başında http yoksa tahmin edilir, model adresi olamayacak metin boş döner', () => {
  assert.equal(aiRoots('yz.sirket.test/llll')[0], 'https://yz.sirket.test/llll');
  assert.equal(aiRoots('localhost:11434')[0], 'http://localhost:11434');
  assert.equal(aiRoots('10.0.0.5:8080/v1')[0], 'http://10.0.0.5:8080/v1');
  for (const bozuk of ['', '   ', 'ftp://localhost', 'http://', 'https://kisi:parola@yz.sirket.test/v1', 'iki kelime']) assert.deepEqual(aiRoots(bozuk), [], bozuk);
});

test('bu bilgisayar ve yerel ağ tanınır', () => {
  for (const yerel of [
    'http://localhost:11434/v1', 'http://127.0.0.1:1234/v1', 'http://[::1]:1234/v1', 'http://10.0.0.5:8080', 'http://192.168.1.20/v1',
    'http://172.20.1.1/v1', 'http://sunucu:11434/v1', 'http://model.local/v1', 'http://[fd12::1]/v1',
  ]) assert.ok(isLocalAddress(yerel), yerel);
  for (const uzak of [
    'https://yz.sirket.test/llll', 'http://172.32.0.1/v1', 'http://8.8.8.8/v1', 'http://10.0.0.5.ornek.com/v1', 'http://localhost.ornek.com', 'ftp://localhost', 'bozuk', '',
    'http://192.169.1.1', 'http://[2001:db8::1]/v1', 'http://kullanici@ornek.com/v1',
  ]) assert.ok(!isLocalAddress(uzak), uzak);
});

test('kayıtların nereye gideceği tek sözcükle söylenir', () => {
  assert.equal(aiPlace('http://localhost:11434/v1'), 'Bu bilgisayarda');
  assert.equal(aiPlace('http://127.0.0.1:1234/v1'), 'Bu bilgisayarda');
  assert.equal(aiPlace('http://10.0.0.5:8080/v1'), '10.0.0.5');
  assert.equal(aiPlace('https://yz.sirket.test/llll/v1'), 'yz.sirket.test');
});
