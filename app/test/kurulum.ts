// Yeni kurulum dosyasını, önceki sürüm açıkken üstüne kurar: kayıtlar, ayarlar ve anahtarlar durmalı, gerisi sıfırdan başlamalı.
//   npm run test:kurulum -- <önceki sürümün kurulum dosyası>      yenisi dist/ içinden alınır
// Gerçekten kurar ve sonunda kaldırır. Asistan’ın kurulu olduğu ya da kayıtlarının durduğu bilgisayarda hiçbir şey yapmadan durur.
import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import { createServer, type AddressInfo } from 'node:net';
import path from 'node:path';
import { chromium, type Page } from 'playwright-core';
import { ANAHTAR, sahteGitLab, sahteIs } from './sahte-gitlab.ts';

const kok = path.resolve(import.meta.dirname, '..'), { version } = JSON.parse(fs.readFileSync(path.join(kok, 'package.json'), 'utf8')) as { version: string };
const eski = process.argv[2], yeni = path.join(kok, 'dist', `Asistan-Kurulum-${version}.exe`);
const { APPDATA, LOCALAPPDATA } = process.env as Record<string, string>;
const program = path.join(LOCALAPPDATA!, 'Programs', 'asistan'), kopya = path.join(LOCALAPPDATA!, 'asistan-updater');
const veri = path.join(APPDATA!, 'Asistan'), sistem = path.join(veri, 'sistem');
const ACILIS = 'HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\Run';
const bekle = (ms: number) => new Promise((r) => setTimeout(r, ms));
async function olana(ne: string, kosul: () => boolean, saniye = 30) {
  for (let i = 0; i < saniye * 5; i++) {
    if (kosul()) return;
    await bekle(200);
  }
  throw Error(`${saniye} saniyede olmadı: ${ne}`);
}
const oku = (dosya: string) => { try { return fs.readFileSync(dosya, 'utf8'); } catch { return ''; } };
const reg = (...x: string[]) => spawnSync('reg', x).status;

const bosKapi = () => new Promise<number>((tamam) => {
  const s = createServer().listen(0, '127.0.0.1', () => { const { port } = s.address() as AddressInfo; s.close(() => tamam(port)); });
});
/** Kurulu programı görünmeyen pencerede açar. Dağıtılan program hata ayıklamaya kapalıdır, sayfasına tarayıcı kapısından bağlanılır. */
async function ac() {
  const kapi = await bosKapi();
  const surec = spawn(path.join(program, 'Asistan.exe'), [`--remote-debugging-port=${kapi}`], { env: { ...process.env, ASISTAN_TEST: '1' }, stdio: 'ignore' });
  let acik = true;
  surec.on('exit', () => (acik = false));
  let p: Page | undefined;
  for (let i = 0; i < 200 && !p; i++) {
    await bekle(200);
    const tarayici = await chromium.connectOverCDP(`http://127.0.0.1:${kapi}`).catch(() => null);
    p = tarayici?.contexts().flatMap((c) => c.pages()).find((x) => x.url().endsWith('index.html'));
    if (!p) await tarayici?.close();
  }
  if (!p) { surec.kill(); throw Error('Pencere açılmadı.'); }
  await p.waitForSelector('.iz .mast');
  const cagir = async (ad: string, ...x: unknown[]) => {
    const r = await p.evaluate(([a, y]) => (window as any).asistan.call(a, ...y), [ad, x] as const);
    if (!r.ok) throw Error(`${ad}: ${r.message}`);
    return r.value;
  };
  return {
    p, cagir, acik: () => acik, oldur: () => surec.kill(),
    /** Tepside kalmaması için ayar önceden kapatılır. */
    async kapat() {
      await p.evaluate(() => window.close()).catch(() => {});
      await olana('programın kapanması', () => !acik);
    },
  };
}
function kur(dosya: string) {
  const { status, error } = spawnSync(dosya, ['/S', '--no-desktop-shortcut'], { timeout: 240_000 });
  assert.equal(status, 0, `${path.basename(dosya)}: ${error?.message ?? `çıkış ${status}`}`);
  console.log('kuruldu:', path.basename(dosya));
}

/** Kurulumdan sonra kalmaması gerekenler: programın klasöründe, kendi verisinde ve 1.3.0’ın pencere yeri. */
const artik = [path.join(program, 'eski.dll'), path.join(sistem, 'Eski önbellek', 'dosya'), path.join(sistem, 'pencere.json'), path.join(veri, 'pencere.json')];
const birak = () => artik.forEach((dosya) => { fs.mkdirSync(path.dirname(dosya), { recursive: true }); fs.writeFileSync(dosya, '{}'); });
type Acilis = { version: string; state: Record<string, Record<string, Record<string, unknown>>>; settings: Record<string, unknown>; status: { gitlab: { ready: boolean; problem: string | null } } };
/**
 * Bilerek değişen ayarlar. 1.6.1’e kadar cumartesinin kendi süresi yoktu: yalnız hafta içi seçili duran düzene cumartesi de eklenir (A21).
 * 1.7.0’a kadar Planım’daki günlük özeti kapatılabiliyordu, 1.8.0’da süre formunun içine geçti ve ayarı kalktı (K58).
 * 1.8.0’da etiketlenen işler kapalı gelirdi, sonrasında açık gelir (A50). Bu deneme kutuya dokunmaz, “kapalı” ancak eski varsayılandır. Başka hiçbir ayar değişmez.
 */
function beklenen({ daylog: _, ...once }: Acilis['settings']) {
  const ayar = once.tagged === false ? { ...once, tagged: true } : once;
  const norm = ayar.norm as { days: string; saturday?: number } | undefined;
  return norm?.days === '01234' && norm.saturday === undefined ? { ...ayar, norm: { ...norm, days: '012345' } } : ayar;
}
/** Yeni sürüm alan ve ayar ekleyebilir, var olan bir ayarın içine de. Eskisinin yazdığı değerler durur. */
function ayni(once: Acilis, simdi: Acilis) {
  const dursun = (eski: unknown, yeni: unknown, yer: string): void => {
    if (!eski || typeof eski !== 'object' || Array.isArray(eski)) return assert.deepEqual(yeni, eski, yer);
    assert.ok(yeni && typeof yeni === 'object', yer);
    for (const [ad, deger] of Object.entries(eski)) dursun(deger, (yeni as Record<string, unknown>)[ad], `${yer}.${ad}`);
  };
  dursun(beklenen(once.settings), simdi.settings, 'ayar');
  // 1.10.0 ile açık tema geldi. Teması olmayan eski kurulum koyu kalır, yazı tipi 1.11.0’da bir kez DM Sans olur (K71).
  if (!('theme' in once.settings)) assert.deepEqual([simdi.settings.theme, simdi.settings.fontId], ['dark', 'dm-sans'], 'görünüm');
  for (const [tablo, satirlar] of Object.entries(once.state)) assert.deepEqual(Object.keys(simdi.state[tablo]!).sort(), Object.keys(satirlar).sort(), tablo);
  dursun(once.state, simdi.state, 'kayıt');
}
async function sifirdan(once: Acilis) {
  assert.deepEqual(artik.filter((dosya) => dosya.startsWith(program) && fs.existsSync(dosya)), [], 'eski program dosyası kaldı');
  assert.ok(!fs.existsSync(kopya), 'kurulum dosyasının kopyası kaldı');
  const u = (acikOlan = await ac());
  await u.p.getByText(`Asistan ${version} kuruldu.`).waitFor();
  const simdi = (await u.cagir('boot')) as Acilis;
  assert.equal(simdi.version, version);
  ayni(once, simdi);
  assert.deepEqual(artik.filter((dosya) => fs.existsSync(dosya)), [], 'eski sürümden kalan dosya var');
  await u.cagir('readGitLab');
  const { ready, problem } = ((await u.cagir('boot')) as Acilis).status.gitlab;
  assert.deepEqual({ ready, problem }, { ready: true, problem: null }, 'GitLab anahtarı açılamadı');
  return u;
}

assert.equal(process.platform, 'win32', 'Bu deneme Windows içindir.');
assert.ok(eski && fs.existsSync(eski), 'Önceki sürümün kurulum dosyasının yolunu ver.');
assert.ok(fs.existsSync(yeni), `Önce npm run paket: ${yeni}`);
assert.ok(!fs.existsSync(program) && !fs.existsSync(veri), 'Asistan bu bilgisayarda kurulu ya da kayıtları duruyor. Hiçbir şeye dokunulmadı.');
const s = await sahteGitLab();
s.isler = [1, 2].map((iid) => sahteIs(s, iid, `Batarya: İş ${iid}`));
let acikOlan: Awaited<ReturnType<typeof ac>> | null = null;
try {
  kur(eski);
  const a = (acikOlan = await ac()), ekle = async (c: object) => (await a.cagir('run', c)).created as string;
  const { version: onceki } = (await a.cagir('boot')) as Acilis;
  assert.notEqual(onceki, version, 'İki kurulum dosyası aynı sürüm.');
  await a.cagir('settings', { tray: false, lead: 15, textSize: 110, rows: 8 });
  const projectId = await ekle({ type: 'project.add', name: 'Batarya', color: '#FFD052', icon: 'battery' });
  const sectionId = await ekle({ type: 'section.add', projectId, title: 'Hücre testi' });
  const id = await ekle({ type: 'task.add', title: 'Raporu yaz', projectId, sectionId });
  await a.cagir('run', { type: 'step.add', id, group: null, titles: ['Ölç', 'Yaz'] });
  await a.cagir('run', { type: 'focus.set', id });
  await ekle({ type: 'wait.add', title: 'Tedarikçinin fiyatı', projectId });
  const meetingId = await ekle({ type: 'meeting.add', title: 'Haftalık durum', projectId, day: '2026-12-21', start: 600, duration: 30, repeat: 'weekly', place: 'Toplantı odası' });
  await ekle({ type: 'note.add', projectId, meetingId, day: '2026-12-21', title: 'Kararlar', text: 'Ölçümü yinele\nRaporu cumaya kadar yaz' });
  await a.cagir('connectGitLab', `${s.url}/ekip/isler`, ANAHTAR);
  // Anahtarın şifresini Chromium birkaç saniye sonra diske yazar.
  await olana('anahtarın diske yazılması', () => oku(path.join(sistem, 'Local State')).includes('encrypted_key'));
  // Kurulumdan bir an önce yazılan da kaybolmaz.
  await ekle({ type: 'task.add', title: 'Son anda eklenen', projectId });
  const once = (await a.cagir('boot')) as Acilis;
  birak();

  assert.ok(a.acik());
  kur(yeni);
  await olana(`açık duran ${onceki} sürümünün kapanması`, () => !a.acik(), 5);
  const b = await sifirdan(once);
  const yedekler = fs.readdirSync(path.join(veri, 'yedekler')).filter((ad) => ad.startsWith('guncelleme-oncesi-'));
  assert.equal(yedekler.length, 1);
  await b.kapat();
  console.log(`${onceki} → ${version}: kayıtlar, ayarlar ve anahtar aynı, eskisinden başka bir şey kalmadı`);

  birak();
  kur(yeni);
  await (await sifirdan(once)).kapat();
  console.log('aynı sürüm yeniden kurulunca da öyle');

  // “Windows açılınca başlat” açıkken yazılan kayıt.
  assert.equal(reg('add', ACILIS, '/v', 'app.asistan', '/d', `"${path.join(program, 'Asistan.exe')}" --tepsi`, '/f'), 0);
  await kaldir();
  assert.notEqual(reg('query', ACILIS, '/v', 'app.asistan'), 0, 'açılış kaydı kaldı');
  assert.ok(fs.existsSync(path.join(veri, 'asistan.db')), 'kaldırınca kayıtlar silindi');
  console.log('kaldırılınca kayıtlar duruyor, programdan bir şey kalmıyor');
} finally {
  if (acikOlan?.acik()) acikOlan.oldur();
  await s.kapat();
  // Buradan sonrası denemenin kendi bıraktıklarıdır, başta ikisi de yoktu.
  await kaldir();
  reg('delete', ACILIS, '/v', 'app.asistan', '/f');
  fs.rmSync(veri, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 });
}
async function kaldir() {
  const dosya = path.join(program, 'Uninstall Asistan.exe');
  if (!fs.existsSync(dosya)) return;
  spawnSync(dosya, ['/S'], { timeout: 120_000 });
  await olana('kaldırma', () => !fs.existsSync(program), 60);
}
