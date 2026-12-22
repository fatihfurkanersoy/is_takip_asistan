import { test } from 'node:test';
import assert from 'node:assert/strict';
import { wikiAddress, wikiPages, wikiPlace } from '../../src/core/wiki.ts';

const GIT = 'https://git.test';
const sayfa = (slug: string, title = slug.split('/').at(-1)!.replaceAll('-', ' ')) => ({ slug, title });
const liste = (adres: string, ...sayfalar: { slug: string; title: string }[]) => wikiPages(sayfalar, wikiPlace(adres, GIT)!, GIT);

test('wiki adresi olarak tarayıcıdaki, kopyalama ve Obsidian adresi yapıştırılabilir', () => {
  assert.equal(wikiAddress(' https://git.test/ekip/ecu/-/wikis/home '), 'https://git.test/ekip/ecu/-/wikis/home');
  assert.equal(wikiAddress('git.test/ekip/ecu/-/wikis/home'), 'https://git.test/ekip/ecu/-/wikis/home');
  // GitLab’ın “Clone repository” ekranındaki adresler.
  for (const adres of ['https://git.test/ekip/ecu.wiki.git', 'git@git.test:ekip/ecu.wiki.git', 'ssh://git@git.test:2222/ekip/ecu.wiki.git']) {
    assert.equal(wikiAddress(adres), 'https://git.test/ekip/ecu/-/wikis/home', adres);
  }
  assert.equal(wikiAddress('http://git.test:8080/ekip/ecu.wiki.git'), 'http://git.test:8080/ekip/ecu/-/wikis/home');
  assert.equal(wikiAddress('obsidian://open?vault=Wiki&file=Motor%20ECU'), 'obsidian://open?vault=Wiki&file=Motor%20ECU');
  for (const kotu of ['', '  ', 'javascript:alert(1)', 'file:///C:/wiki', 'https://ad:parola@git.test/a/b', 'düz yazı']) assert.equal(wikiAddress(kotu), null, kotu);
});

test('adres bağlı sunucudaki proje ya da grup wiki’sine çevrilir', () => {
  assert.deepEqual(wikiPlace('https://git.test/ekip/alt/ecu/-/wikis/home', GIT), { scope: 'projects', path: 'ekip/alt/ecu', page: 'home' });
  assert.deepEqual(wikiPlace('https://git.test/ekip/ecu/wikis/Kart/G%C3%BC%C3%A7?version_id=1#baslik', GIT), { scope: 'projects', path: 'ekip/ecu', page: 'Kart/Güç' });
  assert.deepEqual(wikiPlace('https://git.test/groups/ekip/-/wikis/Projeler/ECU', GIT), { scope: 'groups', path: 'ekip', page: 'Projeler/ECU' });
  assert.deepEqual(wikiPlace('https://git.test/ekip/wikis/-/wikis/', GIT), { scope: 'projects', path: 'ekip/wikis', page: '' });
  assert.deepEqual(wikiPlace('https://git.test/ekip/ecu', GIT), { scope: 'projects', path: 'ekip/ecu', page: '' }, 'projenin kendi adresi de yeter');
  assert.deepEqual(wikiPlace('https://sunucu.test/gitlab/ekip/ecu/-/wikis/home', 'https://sunucu.test/gitlab'), { scope: 'projects', path: 'ekip/ecu', page: 'home' });
  for (const baska of ['https://baska.test/ekip/ecu/-/wikis/home', 'https://git.test.kotu.test/ekip/ecu/-/wikis/home', 'obsidian://open?vault=Wiki', 'https://git.test/ekip']) assert.equal(wikiPlace(baska, GIT), null, baska);
});

test('sayfalar okunur adıyla dizilir, bağlanan sayfa listede yinelenmez', () => {
  assert.deepEqual(liste('https://git.test/ekip/ecu/-/wikis/home', sayfa('home'), sayfa('Test-adımları'), sayfa('Donanım/Güç-katı'), sayfa('Çalışma-düzeni')), [
    { title: 'Çalışma düzeni', url: 'https://git.test/ekip/ecu/-/wikis/%C3%87al%C4%B1%C5%9Fma-d%C3%BCzeni' },
    { title: 'Donanım / Güç katı', url: 'https://git.test/ekip/ecu/-/wikis/Donan%C4%B1m/G%C3%BC%C3%A7-kat%C4%B1' },
    { title: 'Test adımları', url: 'https://git.test/ekip/ecu/-/wikis/Test-ad%C4%B1mlar%C4%B1' },
  ]);
  assert.deepEqual(liste('https://git.test/groups/ekip/-/wikis/home', sayfa('A?b')).map((x) => x.url), ['https://git.test/groups/ekip/-/wikis/A%3Fb']);
});

test('ortak wiki’de yalnız projenin klasörü listelenir', () => {
  const hepsi = [sayfa('home'), sayfa('ECU'), sayfa('ECU/Test'), sayfa('ECU/Kart/Güç'), sayfa('Batarya/Test'), sayfa('ECU-eski/Not')];
  const adlar = (sayfaAdresi: string) => liste(`https://git.test/ekip/wiki/-/wikis/${sayfaAdresi}`, ...hepsi).map((x) => x.title);
  assert.deepEqual(adlar('ECU'), ['Kart / Güç', 'Test'], 'klasörün kendisi');
  assert.deepEqual(adlar('ECU/Test'), ['Kart / Güç'], 'klasördeki bir sayfa');
  assert.deepEqual(adlar('Yok'), ['Ana sayfa', 'Batarya / Test', 'ECU', 'ECU / Kart / Güç', 'ECU / Test', 'ECU eski / Not'], 'klasör yoksa tamamı');
});
