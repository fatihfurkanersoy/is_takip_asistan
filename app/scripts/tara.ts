// Herkese açık depoya gitmemesi gerekenleri arar: e-posta, erişim anahtarı, bu bilgisayarın klasörleri, kayıt dosyaları ve özel sözcükler.
//   npm run tara   gönderilmemiş commit’ler ile commit’lenmemiş değişiklikler
//   --push         .git/hooks/pre-push çağırır, yalnız gönderilenlere bakar ve bir şey bulursa gönderimi durdurur
// Özel sözcükler (kişi, şirket, proje, sunucu adı) depoya girmeyen .git/info/ozel-sozcukler.txt dosyasındadır, satır başına bir tane.
// “sözcük: dosya, dosya” yazılırsa kullanıcının izin verdiği o dosyalarda geçebilir, başka her yerde yine aranır.
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const git = (...args: string[]) => execFileSync('git', ['-c', 'core.quotepath=off', '-c', 'core.safecrlf=false', ...args], { encoding: 'utf8', maxBuffer: 2 ** 30 });
const kok = git('rev-parse', '--show-toplevel').trim();
process.chdir(kok);

/** Büyük küçük harf ve ı/i farkı sayılmaz. */
const sade = (x: string) => x.toLocaleLowerCase('tr').replaceAll('ı', 'i');
const kacis = (x: string) => x.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const liste = git('rev-parse', '--git-path', 'info/ozel-sozcukler.txt').trim();
const satirlar = (fs.existsSync(liste) ? fs.readFileSync(liste, 'utf8') : '').split(/\r?\n/).map((x) => x.trim()).filter((x) => x && !x.startsWith('#')).map((x) => x.split(':'));
const ozel = satirlar.map(([sozcuk]) => sozcuk!.trim());
const izinli = new Map(satirlar.map(([sozcuk, yerler = '']) => [sade(sozcuk!.trim()), yerler.split(',').map((x) => x.trim()).filter(Boolean)]));

/** Örneklerde ve commit’lerde geçmesi olağan adresler. */
const OLAGAN = /@(users\.noreply\.github\.com|(.+\.)?(ornek|example)\.com|.+\.(example|test|sirket))$|^(noreply@(anthropic|github)\.com|git@.+)$/i;
const KURALLAR: [ad: string, desen: RegExp, gecer?: (bulunan: string) => boolean][] = [
  ['e-posta', /[\w.%+-]+@[a-z\d-]+(?:\.[a-z\d-]+)*\.[a-z]{2,}\b/gi, (x) => OLAGAN.test(x)],
  ['erişim anahtarı', /\b(?:glpat-[\w-]{20,}|gh[pousr]_\w{30,}|github_pat_\w{30,}|sk-[\w-]{20,}|AKIA[A-Z\d]{16})|-----BEGIN [A-Z ]*PRIVATE KEY/g],
  ['yerel klasör', /\b[a-z]:[\\/]+Users[\\/]+\w+|\/[a-z]\/Users\/\w+/gi],
  ['yerel klasör', new RegExp(kok.split('/').map(kacis).join('[\\\\/]+'), 'gi')],
];
const SOZCUKLER = ozel.length ? new RegExp(`(?<![\\p{L}\\p{N}])(?:${ozel.map((x) => kacis(sade(x))).join('|')})`, 'gu') : null;
const KAYIT = /\.(db|db-wal|db-shm|anahtar|bundle|pem|pfx|env)$|(^|\/)\.env/i, GORUNTU = /\.(png|jpe?g|gif|webp|pdf)$/i;

const bulgular = new Set<string>(), goruntuler = new Set<string>();
function bak(yer: string, metin: string) {
  for (const [ad, desen, gecer] of KURALLAR) for (const [x] of metin.matchAll(desen)) {
    // Anahtarın tamamı ekrana da yazılmaz.
    if (!gecer?.(x)) bulgular.add(`${yer}  ${ad}: ${ad === 'erişim anahtarı' ? `${x.slice(0, 10)}…` : x}`);
  }
  if (SOZCUKLER) for (const [x] of sade(metin).matchAll(SOZCUKLER)) if (!izinli.get(x)?.includes(yer.replace(/:\d+$/, ''))) bulgular.add(`${yer}  özel sözcük: ${x}`);
}
function dosya(ad: string) {
  bak(ad, ad);
  if (KAYIT.test(ad)) bulgular.add(`${ad}  kayıt ya da anahtar dosyası`);
  if (GORUNTU.test(ad)) goruntuler.add(ad);
}
/** Eklenen satırlar. Parçanın kaç satır eklediği başlığında yazar, “+++” ile başlayan bir satır dosya adı sanılmaz. */
function fark(metin: string) {
  let ad = '', no = 0, kalan = 0;
  for (const satir of metin.split('\n')) {
    if (kalan && satir.startsWith('+')) {
      // Paket listesinde yalnız herkese açık paketlerin bilgisi vardır.
      if (!ad.endsWith('package-lock.json')) bak(`${ad}:${no}`, satir.slice(1));
      no++;
      kalan--;
    } else if (!kalan && satir.startsWith('+++ b/')) ad = satir.slice(6).trimEnd();
    else {
      const parca = /^@@ -\S+ \+(\d+)(?:,(\d+))? @@/.exec(satir);
      if (parca) [no, kalan] = [Number(parca[1]), Number(parca[2] ?? 1)];
    }
  }
}
const YAMA = ['-U0', '--no-color', '--no-ext-diff', '--no-textconv', '--src-prefix=a/', '--dst-prefix=b/'];
const adlar = (metin: string) => metin.split('\0').map((x) => x.trim()).filter(Boolean);
function commitler(...aralik: string[]) {
  // Yazarın adı her commit’te zaten görünür, yalnız adresine bakılır.
  for (const kayit of adlar(git('log', '-z', '--format=%h%n%ae%n%ce%n%B', ...aralik))) {
    const [no, ...metin] = kayit.split('\n');
    bak(`commit ${no}`, metin.join('\n'));
  }
  adlar(git('log', '-z', '--format=', '--name-only', '--diff-filter=d', '--diff-merges=first-parent', ...aralik)).forEach(dosya);
  fark(git('log', '-p', '--format=', '--diff-merges=first-parent', ...YAMA, ...aralik));
}

const [kip, uzak = 'origin'] = process.argv.slice(2);
if (kip === '--push') {
  // Her satır: yerel dal, yerel commit, uzak dal, uzak commit. Silinen dalın yerel commit’i sıfırdır.
  for (const satir of fs.readFileSync(0, 'utf8').split('\n')) {
    const [dal = '', no = ''] = satir.split(' ');
    if (!/[1-9a-f]/.test(no)) continue;
    if (git('cat-file', '-t', no).trim() === 'tag') bak(dal, git('cat-file', 'tag', no).replace(/^tagger .*</m, '<'));
    commitler(no, '--not', `--remotes=${uzak}`);
  }
} else {
  commitler('HEAD', '--not', '--remotes');
  adlar(git('diff', '-z', '--name-only', '--diff-filter=d', 'HEAD')).forEach(dosya);
  fark(git('diff', ...YAMA, 'HEAD'));
  for (const ad of adlar(git('ls-files', '-z', '--others', '--exclude-standard'))) {
    dosya(ad);
    const icerik = fs.readFileSync(path.join(kok, ad));
    if (!icerik.includes(0)) icerik.toString('utf8').split('\n').forEach((satir, i) => bak(`${ad}:${i + 1}`, satir));
  }
}

if (goruntuler.size) console.log(`Görüntülerin içine bakılmadı, gözle kontrol et:\n${[...goruntuler].map((x) => `  ${x}`).join('\n')}`);
if (!bulgular.size) console.log('Tarama temiz.');
else {
  console.error(`Herkese açık depoya gitmemeli:\n${[...bulgular].map((x) => `  ${x}`).join('\n')}`);
  if (kip === '--push') console.error('Gönderim durduruldu. Commit’in kendisini düzelt, sonraki commit’te silmek geçmişten kaldırmaz. Yanlış alarmsa: git push --no-verify');
  process.exitCode = 1;
}
