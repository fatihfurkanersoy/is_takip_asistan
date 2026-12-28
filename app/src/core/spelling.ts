// Bir sözcükteki değişiklik yazım düzeltmesi mi, yoksa başka bir sözcük ya da çekim mi?
// Koca bir sözlük taşınmaz. Yalnız tanınan yazım yanlışları kabul edilir, kalan her değişiklik geri çevrilir: bozuk olmayan sözcük, düzeltilmiyor değiştiriliyor demektir.
import { fold } from './text.ts';

const lower = (t: string) => t.normalize('NFC').toLocaleLowerCase('tr-TR').replace(/['’‘`´]/g, '');
const isVowel = (c: string | undefined) => !!c && 'aeıioöuüâîû'.includes(c);
const isConsonant = (c: string | undefined) => !!c && /\p{L}/u.test(c) && !isVowel(c);
const same = (a: string | undefined, b: string | undefined) => !!a && !!b && fold(a) === fold(b);
const vowelsIn = (t: string) => [...t].filter(isVowel).length;

/** Kökü baştan yanlış bilinenler. */
const KNOWN: [wrong: string, right: string][] = [
  ['yanlız', 'yalnız'], ['yalınız', 'yalnız'], ['deyil', 'değil'], ['herkez', 'herkes'], ['şarz', 'şarj'], ['egsoz', 'egzoz'], ['eksoz', 'egzoz'], ['süpriz', 'sürpriz'], ['gurup', 'grup'], ['elektirik', 'elektrik'],
  ['laboratuar', 'laboratuvar'], ['proğram', 'program'], ['şöför', 'şoför'], ['ünvan', 'unvan'], ['orjinal', 'orijinal'], ['kiprik', 'kirpik'], ['traş', 'tıraş'],
  ['yalnış', 'yanlış'], ['labaratuvar', 'laboratuvar'], ['labaratuar', 'laboratuvar'], ['aliminyum', 'alüminyum'], ['döküman', 'doküman'], ['deyer', 'değer'], ['deyişt', 'değişt'], ['deyişm', 'değişm'], ['deyişik', 'değişik'], ['bişey', 'birşey'],
];
/** İş notlarında sık geçen kökler. İçlerinde düşen ya da araya giren ünsüz ancak burada tanınır: “toplatı” → “toplantı”. Tek harf eksiği başka bir sözcük olan “çalıştır” (çalışır), “birleş” (bileşen) ve “görüntü” (görünüm) yoktur. */
export const STEMS = `algoritma analiz anahtar arıza ayarla bağlantı bakım batarya belge bilgisayar çalış çizim cihaz değerlen denetle devre doküman donanım doğrula düzelt düzenle ekran elektrik elektronik entegrasyon geliş gönder
  görüş güncelle haberleş hatırla hazırla hesapla iletişim incele işaret kablo kalibrasyon karşılaş kart konfigürasyon kontrol kurulum lehimle mekanik modül montaj motor müşteri ölçüm optimizasyon parametre
  planla program proje prototip rapor sensör simülasyon sözleş sürücü tamamla tasarım tedarik test toplantı üretim yazılım yerleş yükle`.split(/\s+/);
/** Kökün içi. “Plana” ile “planla”, “işarete” ile “işaretle” ayrıdır: “-la” ekinin ünsüzü kökten sayılmaz. */
const isInside = (stem: string, i: number) => stem.length > 5 && i < stem.length - (/l[ae]$/.test(stem) && stem !== 'güncelle' ? 2 : 1);

/** İşareti eklenince başka bir sözcüğe dönenler: “on kart” ile “ön kart”, “durum” ile “dürüm”, “isim” ile “işim”. Sayı, değişen harfin yeridir. İçinde ince ünlü olan “onde” ile “turleri” ise ancak işaretsiz yazılmış olabilir. */
const CLASHES: [typed: RegExp, at: number][] = [
  [/^(?:on[^eiöü]*|ol(?!c).*|uç.*|ucu(?!ncu).*|ca[mn].*|su|suyu.*|sen)$/, 0],
  [/^(?:sok(?!um).*|don(?:du|ar|uk|ma|mu|up|uyor|acak).*|(?:dur|kur|kar|tip|çok|tut).*|tur(?!lu$)[^eiöü]*|bol|koy(?:u|a|da|dan)?|mudur|a(?:s(?:t[ıi]|[ıi]l|ar|ma|[ıi]yor|acak)|cı).*|is(?:i?m.*|e|te)|kir)$/, 1],
  [/^(?:bas|masa.*|sac(?:[ıia].*|ta.*|lar.*)?|gece(?:si|leri|nin|ye|ler|den)?|yasa(?:[lsy].*)?|ani)$/, 2],
  [/^(?:yani|adl[ıi]|mal[ıi]|sakin)$/, 3], [/^k[ıi]sm[ıi]$/, 4],
];

/** Türkçede yan yana durabilen ünsüzler: sözcük sonunda “kart”, başında “program”. */
const ENDS = /^(?:l[cçkmpt]|n[cçkst]|r[cçfkmnpsştz]|s[tk]|şt|ft|k[st]|p[st])$/, STARTS = /^(?:[bdfgkpstv][rl]|s[pktmn]|[pt]s)$/;
/** Şimdiki zamanın düşen ünlüsü: “gid·yor”, “yapıy·rum”, “yapıyor·m”. */
const isInYor = (head: string, tail: string) => tail.startsWith('yor') || (/[ıiuü]y$/.test(head) && /^r(?:$|um|uz|sun|lar|du)/.test(tail)) || (head.endsWith('yor') && /^[mz]$/.test(tail));
/** Söylenemeyen yer, düşmüş ya da yeri kaymış bir harf gösterir: “testni”, “rapr”, “kblo”, “gidyor”. “Kartlar” ve “kontrol” düzgündür. */
function isBroken(a: string, i: number): boolean {
  let from = i, to = i;
  while (isConsonant(a[from - 1])) from--;
  while (isConsonant(a[to])) to++;
  const run = a.slice(from, to);
  if (run.length > 3 || isInYor(a.slice(0, i), a.slice(i))) return true;
  if (!from) return run.length > 2 || (run.length === 2 && (!STARTS.test(run) || a.length > 7));
  if (to === a.length) return run.length > 2 || (run.length === 2 && (!ENDS.test(run) || (run === 'lk' && a.length > 5)));
  return run.length === 3 && !STARTS.test(run.slice(1)) && !(ENDS.test(run.slice(0, 2)) && /[bcçdfgklmst]/.test(run[2]!) && !/^s[ıiuü](?!z)/.test(a.slice(to - 1)));
}
/** Ünlü, önündekiyle uyumlu mu? “sensörler”, “kablosu”. İnce okunan “kontrolü” ve “saati” ayrıdır. */
function isHarmonic(w: string, i: number): boolean {
  const last = [...w.slice(0, i)].reverse().find(isVowel) ?? '', rule: Record<string, string> = { a: 'aıouâû', e: 'eiöüî', ı: 'aıâ', i: 'eiî', u: 'ouû', ü: 'öü' };
  return !!rule[w[i]!]?.includes(last) || /(?:[aou]l|[ao]t|arf|arp|ş?oför)$/.test(w.slice(0, i));
}

/** Yalnız işareti farklı harf. İşaret eklenir, kaldırılmaz. */
function isMark(a: string, b: string, i: number, loud: boolean): boolean {
  const x = a[i]!, y = b[i]!;
  if (!same(x, y)) return false;
  // Büyük harfle yazılan “ETTIM”, küçük harfle “ettım” okunur.
  if (loud && /^[ıi]{2}$/.test(x + y)) return true;
  if (CLASHES.some(([typed, at]) => at === i && typed.test(a))) return false;
  // Türkçe klavyeyle yazılmış “dişli” ile “sınır” bilerek öyledir, ancak uyumsuz ünlü düzelir: “testı”, “çalişma”.
  if (/^[ıi]{2}$/.test(x + y)) return !/[çğıöşü]/.test(a) || STEMS.some((s) => b.startsWith(s) && i < s.length) || (!isHarmonic(a, i) && isHarmonic(b, i)) || (vowelsIn(a.slice(0, i)) === 0 && y === 'ı' && /^[^aeıioöuü]*[aıou]/.test(a.slice(i + 1)));
  // “Eşlesin” ile “eşleşin”, “yapısı” ile “yapışı”: Türkçe klavyeyle yazılmış “s” ektir.
  if (x === 's' && /[çğıöşü]/.test(a) && isVowel(a[i - 1]) && /^s[ıiuü](?:n|$)/.test(a.slice(i))) return false;
  // “Sonuçu” → “sonucu”: ek alınca yumuşayan harf.
  return fold(x) === x || (x === 'ç' && isVowel(b[i + 1]) && vowelsIn(a.slice(0, i)) > 1);
}

// Tanınan yanlışlar

/** Yazılan `a` ile düzgün `b` sözcüğünün ayrıldığı ilk yer. `stem` bilinen kök, `first` daha hiçbir harfin düzeltilmediğidir. */
interface Spot { a: string; b: string; i: number; stem: string; first: boolean }
/** Harf ancak yanındakiler yerindeyse eklenir ya da düşer. Yoksa ekleyip silmek bir harfi başka harfe çevirirdi: “gönderin” → “gönderen”. */
const isMissing = ({ a, b, i }: Spot) => i < b.length && (i === a.length ? i === b.length - 1 : same(a[i], b[i + 1]));
const isExtra = ({ a, b, i }: Spot) => i < a.length && (i === b.length ? i === a.length - 1 : same(a[i + 1], b[i]));

/** Yan yana iki harf yer değiştirmiş. Olumsuzluk eki “ma” ile soru eki “mı” böyle doğmaz. */
const isSwapped = ({ a, b, i }: Spot) => same(a[i], b[i + 1]) && same(a[i + 1], b[i]);
const isTurned = (s: Spot) => isSwapped(s) && !/^(?:m[ae]|[ae]m)/.test(s.b.slice(s.i)) && !/^m[ıiuü]$/.test(s.a.slice(s.i));
/** “Kontorl”, “ölçümelri”: yazılan sözcük söylenemez. “Eski” ile “eksi”, “aynı” ile “ayın” bozuk değildir. */
const isTurnedApart = (s: Spot) => isTurned(s) && (isBroken(s.a, s.i) || isBroken(s.a, s.i + 1) || (/^(?:[ae]lr|l?r[ae])/.test(s.a.slice(s.i)) && /l[ae]r/.test(s.b.slice(s.i - 1, s.i + 3))));
/** “Tesitni” → “testini”, “tammaladım” → “tamamladım”: bilinen kökün içinde. */
const isTurnedInStem = (s: Spot) => s.first && (isInside(s.stem, s.i + 1) ? isSwapped(s) : s.i < s.stem.length && isTurned(s));

/** “Gidyor”, “testni”, “klibrasyon”, “kartlarnı”. “Yazmadım” ile “yazamadım”, “ölçme” ile “ölçüme” ayrı şeylerdir. */
function isVowelDropped(s: Spot): boolean {
  const { a, b, i, stem } = s, rest = b.slice(i + 1);
  if (!isMissing(s) || !isVowel(b[i]) || !isConsonant(b[i - 1]) || !isConsonant(a[i]) || /^m(?:[ae]|[ıiuü]$)/.test(rest)) return false;
  return isBroken(a, i) || isInside(stem, i) || (a[i] === 'n' && (i === stem.length || /l[ae]r$/.test(b.slice(0, i))));
}

/** Ekin başında çift ünsüz: “kontrolü” ile “kontrollü”, “kesin” ile “kessin”, “programı” ile “programmı”. Biri öbürünün yanlışı sayılmaz. */
const isSuffixTwin = (head: string, twin: string) => (twin.startsWith('ll') && vowelsIn(head) > 1) || /^(?:ss[ıiuü]n|mm[ıiuü](?!yor))/.test(twin);
/** “Üretim”, “öğretim” ve “anlatım” addır, “ürettim”in eksik yazılışı değildir. “Hatan” da “hattan” değildir. */
const NOUN_IN_T = /^(?:(?:üre|yöne|ile|eği|dene|tüke|dağı|tanı|yara|anla|işle|öğre|dona|kesi|bi|tu|sa|ka|ya)t[ıiuü]m|hatan)/;
/** İki “t” isteyen yalın geçmiş zaman: “eti” → “etti”. “Kartı” adın belirtme durumudur, “ileti” de addır. */
const PAST_IN_T = /^(?:e|gi|bi|unu|uza|kapa|yöne|dene|öğre|düzel|başla|azal|yüksel|kısal)t[ıiuü]$/;
const needsTwoT = (a: string, twin: string) => PAST_IN_T.test(a) || /^hat[ıi]/.test(a) || (/^tt(?:[ıiuü](?:m|k|l[ae]r|ğ\p{L}*)|[ae](?:n|ki\p{L}*))$/u.test(twin) && !NOUN_IN_T.test(a));
/** “Etim” → “ettim”, “kulandım” → “kullandım”, “dikat” → “dikkat”. */
function isTwinDropped(s: Spot): boolean {
  const { a, b, i, stem } = s, twin = b.slice(i - 1);
  if (!isMissing(s) || !isConsonant(b[i]) || b[i] !== b[i - 1]) return false;
  return isInside(stem, i) || (b[i] === 't' ? needsTwoT(a, twin) : a.length > 4 && !isSuffixTwin(a.slice(0, i), twin));
}
/** “Ettti”, “kabblo”, “testt”, “sürüüm”. “Saat” ile “tabii” düzgündür, “karttan” ile “attı” da öyle. */
function isTwinAdded(s: Spot): boolean {
  const { a, i } = s, x = a[i], twin = a.slice(i - 1);
  if (!isExtra(s) || x !== a[i - 1]) return false;
  if (x === a[i - 2] || /[ıuüö]/.test(x!) || (i === a.length - 1 && a.length > 4)) return true;
  return isConsonant(x) && a.length > 5 && !isSuffixTwin(a.slice(0, i), twin) && !/^tt(?:[ae](?:n|ki\p{L}*)?|[ıiuü]\p{L}*)$/u.test(twin);
}

/** “Toplatı” → “toplantı”. */
const isConsonantDropped = (s: Spot) => s.first && isMissing(s) && isConsonant(s.b[s.i]) && s.b[s.i] !== s.b[s.i - 1] && isInside(s.stem, s.i);
/** “Sensdör” → “sensör”. “m” kişi ve olumsuzluk ekidir, düşmez. */
const isConsonantAdded = (s: Spot) => s.first && isExtra(s) && isConsonant(s.a[s.i]) && !['m', s.a[s.i - 1]].includes(s.a[s.i]) && s.a.length > 6 && isInside(s.stem, s.i);
/** “Kalibrasyıon”: araya kaçmış ünlü. */
const isVowelAdded = (s: Spot) => isExtra(s) && isVowel(s.a[s.i]) && s.a[s.i] !== s.a[s.i - 1] && s.a.length > 6 && (isVowel(s.a[s.i - 1]) || isVowel(s.a[s.i + 1]));

/** Sert ünsüzden sonra ek de serttir: “açdım” → “açtım”. */
const isUnhardened = ({ a, b, i }: Spot) => a[i] === 'd' && b[i] === 't' && /[fstkçşhp]/.test(b[i - 1]!);
/** Yumuşak sesten sonra ek de yumuşaktır: “bilgisayarta” → “bilgisayarda”, “gitlabtaki” → “GitLab’daki”. */
const isOverHardened = ({ a, b, i }: Spot) => a[i] === 't' && b[i] === 'd' && a.length > 6 && /^d[ae](?:n|ki\p{L}*)?$/u.test(b.slice(i)) && !/[fstkçşhp]/.test(b[i - 1]!);
/** Ek alınca yumuşayan ünsüz: “sözlükü” → “sözlüğü”, “kitapı” → “kitabı”, “gitiyor” → “gidiyor”. “Başlatın” ile “başladın” ayrı şeylerdir. */
const SOFT_T = /^(?:kağıt|kanat|(?:gi|e)t(?=[ıi]yo|ec|er|en))/;
const isUnsoftened = ({ a, b, i }: Spot) => isVowel(a[i + 1]) && (a[i] === 't' ? b[i] === 'd' && SOFT_T.test(a) : vowelsIn(a.slice(0, i)) > 1 && /^(?:kğ|pb)$/.test(`${a[i]}${b[i]}`));
/** “Sensörun” → “sensörün”. */
const isUnharmonic = ({ a, b, i }: Spot) => i > 2 && a.length > 5 && /^(?:[ıiuü]{2}|[ae]{2})$/.test(`${a[i]}${b[i]}`) && isHarmonic(b, i) && !isHarmonic(a, i) && !/^(?:motorin|manuel)/.test(a);

/** Yanlış ile düzeltmesi: `taken` harf gider, düzgün sözcükten `put` harf gelir. Adda yalnız `names` olanlar aranır. `alone` olan, başka düzeltmeyle birlikte yapılmaz. */
interface Mistake { is: (s: Spot) => boolean; taken: number; put: number; names?: true; alone?: true }
const MISTAKES: Mistake[] = [
  { is: isTurnedApart, taken: 2, put: 2, names: true }, { is: isTurnedInStem, taken: 2, put: 2, alone: true },
  { is: isVowelDropped, taken: 0, put: 1, names: true }, { is: isTwinDropped, taken: 0, put: 1 }, { is: isConsonantDropped, taken: 0, put: 1, alone: true },
  { is: isTwinAdded, taken: 1, put: 0 }, { is: isVowelAdded, taken: 1, put: 0 }, { is: isConsonantAdded, taken: 1, put: 0, alone: true },
  { is: isUnhardened, taken: 1, put: 1 }, { is: isOverHardened, taken: 1, put: 1 }, { is: isUnsoftened, taken: 1, put: 1 }, { is: isUnharmonic, taken: 1, put: 1 },
];
interface Reading { name: boolean; loud: boolean }
/** `a`, tanınan en çok `left` düzeltmeyle `b` olur mu? İlk harf hiç değişmez. */
function reaches(a: string, b: string, left: number, how: Reading, first = true): boolean {
  let i = 0;
  while (i < a.length && i < b.length && (a[i] === b[i] || isMark(a, b, i, how.loud))) i++;
  if (i === a.length && i === b.length) return true;
  if (!left || !i) return false;
  const stem = how.name ? '' : (STEMS.filter((s) => b.startsWith(s)).sort((p, q) => q.length - p.length)[0] ?? ''), spot = { a, b, i, stem, first };
  return MISTAKES.some((m) => (m.names || !how.name) && m.is(spot) && reaches(a.slice(0, i) + b.slice(i, i + m.put) + a.slice(i + m.taken), b, m.alone ? 0 : left - 1, how, false));
}

/** Konuşma dilindeki çekim: “yapıcam”, “denicem”, “gidiyom”. Kişisi ve olumsuzluğu aynı kalmalıdır. */
const TALK = /^(.{2,}?)(?:y?[aeiu])?c([ae])(m|z|k|n|kl[ae]r)$/, FUTURE = /^(.{2,}?)y?[ae]c([ae])(g[iu]m|g[iu]z|k|ks[iu]n|kl[ae]r)$/, PERSONS: Record<string, string> = { m: 'gm', z: 'gz', k: 'k', n: 'ksn', klar: 'klr', kler: 'klr' };
function isTalk(a: string, b: string): boolean {
  // “Ölçek” ile “gerçek” gelecek zaman değildir.
  const said = /ç[ae]/.test(a.slice(-5)) ? null : TALK.exec(fold(a)), proper = FUTURE.exec(fold(b));
  if (said && proper) return said[2] === proper[2] && PERSONS[said[3]!] === proper[3]!.replace(/[aeiu]/g, '') && new RegExp(`^${said[1]!}[aeiu]?$`).test(proper[1]!);
  const full = fold(a).replace(/yom$/, 'yorum').replace(/yoz$/, 'yoruz').replace(/yo(?=s[iu]n|l[ae]r|d[iu]|$)/, 'yor');
  return full !== fold(a) && full === fold(b);
}

/** Aynı sözcüğün düzgün yazılışı mı? `name` cümle içinde büyük harfle yazılmış addır. */
export function isSpelling(before: string, after: string, name = false): boolean {
  const a = lower(before), b = lower(after), loud = /^\P{Ll}+$/u.test(before) && before.length > 1;
  if (a === b) return true;
  if (KNOWN.some(([wrong]) => b.startsWith(wrong))) return false;
  // Rakam ve çizgi taşıyan, ünlüsü olmayan (“png”) ya da yabancı harfli yazım bir addır: yalnız büyüklüğü değişebilir.
  if (/[^\p{L}]|[qwx]/u.test(a + b) || !vowelsIn(a)) return fold(a) === fold(b);
  const known = name ? undefined : KNOWN.find(([wrong, right]) => a.startsWith(wrong) && b.startsWith(right));
  return reaches(known ? known[1] + a.slice(known[0].length) : a, b, a.length > 5 ? 2 : 1, { name, loud }) || (!name && isTalk(a, b));
}
