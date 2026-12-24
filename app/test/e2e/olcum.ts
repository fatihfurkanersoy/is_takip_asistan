// Var olan işi bulmanın ölçümü. Uygulamayı sınamaz, sayıları yazar; sonuçlar bu bilgisayarın ve sahte sunucuların sayılarıdır.
//   node scripts/derle.ts && node test/e2e/olcum.ts              → doğruluk ve süreler, yarım dakika kadar
//   MODEL_MS=300-600 node test/e2e/olcum.ts                      → başka bir model hızıyla
//   TEK=1 TAKIM=3 node test/e2e/olcum.ts                         → yalnız bir takım, her ölçüm ayrı satırda
// Doğruluk `eslesme-ornek.ts` listesiyle ölçülür. Liste kurallarla birlikte yazıldığı için bağımsız bir başarı ölçüsü değildir.
import { execFile } from 'node:child_process';
import type http from 'node:http';
import { promisify } from 'node:util';
import type { Page } from 'playwright-core';
import { guess, judge } from '../../src/core/assist.ts';
import { LIMITS } from '../../src/core/assist-limits.ts';
import { clearMatch, rank, shortlist } from '../../src/core/match.ts';
import { isler, kapaliOrnekler, ornekler, projeler } from '../eslesme-ornek.ts';
import { ornekIs, ahmet, deniz } from '../ekip-ornek.ts';
import { ekipIsi } from '../sahte-gitlab.ts';
import { ad, bekle, ekle, git, kurulu, model, sorular, yanit } from './oneri-yardim.ts';
import type { Uygulama } from './yardim.ts';

// Doğruluk

const oran = (n: number, m: number) => `${n}/${m}`;
function dogruluk() {
  const hepsi = [...ornekler.map((o) => ({ ...o, closed: false })), ...kapaliOrnekler.map((o) => ({ ...o, closed: true }))], var_ = hepsi.filter((o) => o.dogru !== null), yok = hepsi.filter((o) => o.dogru === null);
  const sira = (o: (typeof hepsi)[number]) => rank(o.metin, { scope: '', issues: isler, at: 0 }, { projects: projeler, projectId: null, prefs: [], closed: o.closed });
  /** Kendiliğinden seçilen işin numarası. `soyle` modelin söylediği iş, yoksa null. */
  const secilen = (o: (typeof hepsi)[number], soyle: number | null | 'kapalı') => {
    const r = sira(o), v = clearMatch(r) || soyle === 'kapalı' ? guess(r) : judge(soyle === null ? { match: 'none', iid: null } : { match: 'strong', iid: soyle }, r);
    return { tek: v.issue?.iid ?? null, kesin: v.sure ? (v.issue?.iid ?? null) : null, yakin: v.near.map((i) => i.iid) };
  };
  const adayda = var_.filter((o) => shortlist(sira(o)).some((r) => r.issue.iid === o.dogru)).length;
  const dene = (soyle: (o: (typeof hepsi)[number]) => (number | null | 'kapalı')[]) => {
    const dogru = var_.filter((o) => soyle(o).every((x) => secilen(o, x).tek === o.dogru)).length;
    const listede = var_.filter((o) => soyle(o).every((x) => { const s = secilen(o, x); return s.tek === o.dogru || s.yakin.includes(o.dogru!); })).length;
    const yanlisBag = hepsi.reduce((n, o) => n + soyle(o).filter((x) => { const { kesin } = secilen(o, x); return kesin !== null && kesin !== o.dogru; }).length, 0);
    const yanlisOneri = hepsi.reduce((n, o) => n + soyle(o).filter((x) => { const { tek } = secilen(o, x); return tek !== null && tek !== o.dogru; }).length, 0);
    return { dogru, listede, yanlisBag, yanlisOneri, sayi: hepsi.reduce((n, o) => n + soyle(o).length, 0) };
  };
  const satirlar = [
    ['Model kapalı', dene(() => ['kapalı'])],
    ['Model hep doğruyu söylüyor', dene((o) => [o.dogru])],
    ['Model hep “uygun iş yok” diyor', dene(() => [null])],
    ['Model sırayla her işi “kesin” diyor', dene(() => isler.map((i) => i.iid))],
  ] as const;
  console.log(`\nDOĞRULUK · ${var_.length} metnin doğru işi var, ${yok.length} metnin yok, projede ${isler.length} iş`);
  console.log(`  Doğru iş modele gidebiliyor: ${oran(adayda, var_.length)}`);
  for (const [ne, s] of satirlar.slice(0, 3)) console.log(`  ${ne}: ilk öneri doğru ${oran(s.dogru, var_.length)}, doğru iş öneride ya da seçeneklerde ${oran(s.listede, var_.length)}, kendiliğinden yanlış bağ ${s.yanlisBag}, yanlış öneri ${s.yanlisOneri}`);
  const [ne, s] = satirlar[3];
  console.log(`  ${ne}: ${s.sayi} yanıtta kendiliğinden yanlış bağ ${s.yanlisBag}, “Bağla” ile sorulan yanlış öneri ${s.yanlisOneri}`);
}

// Süreler

const [EN_AZ, EN_COK] = (process.env.MODEL_MS ?? '95-130').split('-').map(Number) as [number, number];
const arada = (x: number, y: number) => x + Math.random() * (y - x);
/** Son tuş, öneri düğmesinin ekrana gelişi. Sayfanın içinde ölçülür, deneme aracının gidiş gelişi karışmaz. */
const gozle = (p: Page) => p.evaluate(() => {
  const o = ((window as unknown as { olcum: { tus: number; ekran: number } }).olcum = { tus: 0, ekran: 0 }), simdi = () => performance.timeOrigin + performance.now();
  addEventListener('input', () => { o.tus = simdi(); o.ekran = 0; }, true);
  new MutationObserver(() => { if (!o.ekran && document.querySelector('.workadd .advice .accept')) o.ekran = simdi(); }).observe(document.body, { subtree: true, childList: true, attributes: true });
});
const oku = (p: Page) => p.evaluate(() => (window as unknown as { olcum: { tus: number; ekran: number } }).olcum);
interface Olcu { toplam: number; once: number | null; model: number | null; sonra: number | null }
const istekler: { geldi: number; gitti: number }[] = [];
/** Yanıtı verilen aralıkta geciktiren model. */
function gecikmeli(sure: () => number, icerik: (metin: string) => string) {
  model.araya = (govde, y, yol) => {
    if (!yol.endsWith('/chat/completions')) return false;
    const kayit = { geldi: performance.timeOrigin + performance.now(), gitti: 0 }, metin = (govde!.messages as { content: string }[]).at(-1)!.content;
    istekler.push(kayit);
    setTimeout(() => {
      kayit.gitti = performance.timeOrigin + performance.now();
      if (!y.destroyed) (y as http.ServerResponse).writeHead(200, { 'content-type': 'application/json' }).end(JSON.stringify({ choices: [{ message: { content: icerik(metin) } }] }));
    }, sure());
    return true;
  };
}
/** İki tuş arası. Gerçek yazmadaki gibi dağılır: çoğu hıza yakın, bazıları uzun; sözcük arasında daha uzundur. */
const ara = (tempo: number, once: string) => tempo * Math.exp(0.35 * Math.sqrt(-2 * Math.log(1 - Math.random())) * Math.cos(2 * Math.PI * Math.random())) * (once === ' ' ? 1.7 : 1);
async function yazVeOlc(p: Page, metin: string, tempo: number, tane = 14): Promise<Olcu> {
  await ad(p).fill('');
  await bekle(60);
  istekler.length = 0;
  await ad(p).fill(metin.slice(0, -tane));
  const harfler = [...metin.slice(-tane)];
  for (const [i, harf] of harfler.entries()) {
    // Son tuştan sonrası ölçülür, orada beklenmez.
    if (i) await bekle(Math.max(0, ara(tempo, harfler[i - 1]!) - 4));
    await p.keyboard.type(harf);
  }
  for (let i = 0; i < 300; i++) {
    const o = await oku(p);
    if (o.ekran) {
      const son = istekler.filter((x) => x.geldi > o.tus && x.gitti && x.gitti <= o.ekran).at(-1);
      return { toplam: o.ekran - o.tus, once: son ? son.geldi - o.tus : null, model: son ? son.gitti - son.geldi : null, sonra: son ? o.ekran - son.gitti : null };
    }
    await bekle(15);
  }
  throw Error(`Öneri gelmedi: ${metin}, modele giden ${sorular().length} istek`);
}
const sayi = (x: number) => `${Math.round(x)}`.padStart(4);
function yaz(ne: string, olculer: Olcu[]) {
  const ort = (xs: number[]) => xs.reduce((a, b) => a + b, 0) / xs.length, t = olculer.map((o) => o.toplam), sorulan = olculer.filter((o) => o.model !== null);
  const bol = sorulan.length ? `   son tuştan isteğe ${sayi(ort(sorulan.map((o) => o.once!)))} · model ${sayi(ort(sorulan.map((o) => o.model!)))} · yanıttan ekrana ${sayi(ort(sorulan.map((o) => o.sonra!)))}` : '   modele sorulmadı';
  if (process.env.TEK) for (const o of olculer) console.log(`    ${[o.toplam, o.once, o.model, o.sonra].map((x) => (x === null ? '   –' : sayi(x))).join(' · ')}`);
  console.log(`  ${ne.padEnd(46)} ${String(olculer.length).padStart(2)} ölçüm   ortalama ${sayi(ort(t))}   en uzun ${sayi(Math.max(...t))} ms${bol}`);
}
/** Ekipte adı yakın işler: her metin farklı, hepsi modele sorulacak kadar belirsiz. */
const KONULAR = ['Fan eğrisi', 'Conta sızdırmazlığı', 'Yağ basıncı', 'Şaft hizalama', 'Yakıt filtresi', 'Rulman sıcaklığı', 'Kapak vidası', 'Türbin dengesi', 'Egzoz kaplaması', 'Hava emişi', 'Bobin sargısı', 'Kavrama aşınması'];
async function hazirla() {
  const u = await kurulu({ ekipli: false });
  git.isler.push(...KONULAR.map((k, i) => ekipIsi(git, ornekIs(200 + i, `KTR | ${k} çalışması`, '2026-12-08', null, [i % 2 ? deniz : ahmet]))));
  await ekle(u.p);
  await gozle(u.p);
  return u;
}
/** Son sözcük kiminde biten bir eylem, kiminde hiçbir şeye benzemeyen bir addır. */
const metin = (i: number, ek = 'önce') => `${KONULAR[i % KONULAR.length]!.split(' ')[0]!.toLocaleLowerCase('tr')} ${ek} ${['tarafını toparladım', 'için parça listesi', 'tarafına baktım', 'için masa hazırlığı'][i % 4]}`;
const sec = (m: string) => { const { calisma, isler: adaylar } = JSON.parse(m) as { calisma: string; isler: { no: number; baslik: string }[] }, konu = calisma.split(' ')[0]!; return yanit({ eslesme: 'belirsiz', is: adaylar.find((x) => x.baslik.toLocaleLowerCase('tr').includes(konu))?.no ?? adaylar[0]!.no }); };

/** Yazma hızı → farklı metinler. */
const yazarken = (tempo: number, ne: string, kac = 8) => async (p: Page) => {
  const olculer: Olcu[] = [];
  for (let i = 0; i < kac; i++) olculer.push(await yazVeOlc(p, metin(i, `${tempo}`), tempo));
  yaz(`Modele sorulan, ${ne}`, olculer);
};
async function yerelVeBellek(p: Page) {
  const yerel: Olcu[] = [], bellek: Olcu[] = [];
  for (let i = 0; i < 5; i++) yerel.push(await yazVeOlc(p, ['Akım ölçüm devresini doğruladım', 'Kablo demeti çizimi', 'Pompa sürücüsü basınç sensörü kalibrasyonu'][i % 3]! + (i > 2 ? ' yine' : ''), 120));
  yaz('Yerelde açık olan iş', yerel);
  for (let i = 0; i < 4; i++) { await yazVeOlc(p, metin(i), 80, 5); bellek.push(await yazVeOlc(p, metin(i), 80, 5)); }
  yaz('Aynı metin yeniden, bellekten', bellek);
}
async function kuyrukVeSinir(p: Page) {
  // Önceki istek sürerken yeni metin yazılır. Süre, ikinci metnin son tuşundan sayılır.
  const kuyruk: Olcu[] = [], gec: Olcu[] = [];
  for (let i = 0; i < 6; i++) {
    await ad(p).fill(metin(i, 'ilk'));
    await bekle(250);
    kuyruk.push(await yazVeOlc(p, metin(i + 5, 'sonra'), 80, 3));
  }
  yaz('Önceki istek sürerken yazılan', kuyruk);
  gecikmeli(() => 6000, sec);
  // Yakın iş yerelde de bilinir, süre dolunca o görünür.
  for (const m of ['Kablo demetini çizdim', 'Haberleşme dokümanını okudum']) gec.push(await yazVeOlc(p, m, 80, 5));
  yaz(`Model 6 sn susarken, sınır ${LIMITS.matchWait} ms`, gec);
}

// Takımlar ayrı süreçlerde, her biri yeni bir pencerede koşar: dakikalık istek sınırı insandan hızlı yazan ölçümü durdurmasın. TAKIM=1,3 yalnız o takımları ölçer.
// Yazma hızı iki tuşun arasıdır. Çoğu kişi 200 – 250 ms arayla yazar. Arka arkaya yazılınca dakikalık istek hakkı azalır ve bekleyiş uzar, o ayrı ölçülür.
const takimlar = [yazarken(90, 'çok hızlı yazan, 90 ms'), yazarken(140, 'hızlı yazan, 140 ms'), yazarken(220, 'olağan yazan, 220 ms', 4), yerelVeBellek, kuyrukVeSinir, yazarken(300, 'yavaş yazan, 300 ms', 3), yazarken(220, 'arka arkaya sekiz kayıt, 220 ms')], secili = process.env.TAKIM?.split(',').map(Number);
if (!secili) {
  dogruluk();
  console.log(`\nSÜRE · son tuştan önerinin ekrana gelişine · sahte model ${EN_AZ}–${EN_COK} ms`);
  const ciktilar = await Promise.all(['1', '2', '3', '6', '7', '4,5'].map((t) => promisify(execFile)(process.execPath, [import.meta.filename], { env: { ...process.env, TAKIM: t } })));
  for (const { stdout } of ciktilar) process.stdout.write(stdout);
  process.exit(0);
}
for (const is of takimlar.filter((_, i) => secili.includes(i + 1))) {
  const u: Uygulama = await hazirla();
  try {
    gecikmeli(() => arada(EN_AZ, EN_COK), sec);
    await is(u.p);
    console.log(`${' '.repeat(49)}modele giden istek ${sorular().length}`);
  } finally {
    await u.kapat();
  }
}
await Promise.all([git.kapat(), model.kapat()]);
process.exit(0);
