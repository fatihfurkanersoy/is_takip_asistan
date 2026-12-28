// Modelin önerdiği iş, dayandığı metinde istenmeyen bir iş mi? “Raporu göndermeyin” yazan yerden “Raporu gönder” çıkmaz.
// Emin olunamayan öneri gösterilmez: kaçan bir öneri, metnin tersini söyleyenden iyidir. Metin yargı yargı okunur, desenler fold() sonrasına göredir.
import { fold } from './text.ts';
import { clausesOf, E, isDenied, W } from './turkish.ts';

/** Kökten sonra gelip işin istenmediğini söyleyen. “Yapılmadı” yalnız yapılmadığını, “göndermeyi unutma” ise istendiğini söyler. */
const REFUSED = `(?:${[
  // “göndermeyin”, “yapılmasın”, “göndermeyelim”, “yapılmayacak”, “göndermemeli”
  'm[ae](?:y[iu]n(?:[iu]z)?|y[iu]z|s[iu]n(?:l[ae]r)?|y[ae]l[iu]m|y[ae]c[ae][kg]\\p{L}*|m[ae]l[iu]\\p{L}*)',
  // “göndermeye gerek yok”, “göndermeniz gerekmiyor”
  'm[ae](?:n|n[iu]z|m|m[iu]z|s[iu]n|y)?[ae]? (?:gerek (?:yok|kalmadi)|gerekm\\p{L}*|luzum yok)',
  // “göndermekten vazgeçtik”, “göndermeyi bırakın”, “göndermek istemiyoruz”
  'm[ae](?:kt[ae]n vazgec(?!m)|y[iu] birak(?!m)|(?:k|y[iu]) (?:istemiyo|dusunmuyo))\\p{L}*',
].join('|')})${E}`;
/** İşi isteyen: “gönder”, “gönderin”, “gönderilecek”, “gönderebilirsin”, “göndermemiz gerek”. */
const ASKED = `(?:${E}|[iu]n(?:[iu]z)?${E}|s[iu]n(?:l[ae]r)?${E}|y?[ae]l[iu]m|y?[ae]c[ae][kg]|y?[ae]bil|[iu]yor|m[ae]l[iu]|m[ae](?:m|n|n[iu]z|m[iu]z|s[iu])? (?:gerek(?!m| yok| kalm)|lazim|sart))`;
/** “Raporu gönderme” ile “sakın gönderme” buyruktur, “rapor gönderme” bir işin adıdır. */
const ORDER = `(?:[iu]|${W}(?:sakin|simdilik|artik|henuz|lutfen)) (?:\\p{L}+ )?`;
/** Edilgen ve ettirgen ekler: “gönder·il”, “al·ın”, “değiş·tir·il”. */
const VOICE = '(?:[iu]?[nl]|[dt][iu]r|t)?(?:[iu]l)?', ENDING = new RegExp(`(?:${VOICE}(?:m[ae]k|m[ae]s[iu]|y?[ae]c[ae]k|s[iu]n)|(?<=\\p{L}{2})(?:[iu]n(?:[iu]z)?|y?[ae]l[iu]m))$`, 'u');
/** “Değiştir” ile “değişmeyecek”, “kapat” ile “kapanmasın”, “kaydet” ile “kaydedilmesin” aynı işi söyler. “Kaldır” ile “kalmasın” ayrı eylemlerdir. */
const rootOf = (stem: string) => stem.replace(/(?<=e|^gi)t$/, '[td]').replace(/(?<=^\p{L}{3,}[aiou])t$/u, 't?').replace(/(?<=^\p{L}{4,})[dt][iu]r$/u, '(?:[dt][iu]r)?');

const wordsOf = (t: string) => t.match(/\p{L}+/gu) ?? [];
/** Ekleri saymadan aynı sözcük: “kartı” ile “kart”. */
const isSame = (a: string, b: string) => { const n = Math.min(a.length, b.length, 5); return n > 2 && a.slice(0, n) === b.slice(0, n); };
/** Belirtme ekli nesne: “numuneyi gönderin” başka bir işi, “yarın gönderin” aynı işi ister. */
const OBJECT = new RegExp(`${W}(?!(?:pazartesi|cumartesi|simdi|belki|yeni|eski|hangi|kendi|yedi|gibi|\\p{L}+nc[iu]|\\p{L}+k[iu])${E})\\p{L}{2,}[^aeiou\\s][iu]${E}`, 'u');
/** “Kontrol etmeden göndermeyin” işi bir koşulla ister, koşulu da söyleyen öneri metne uyar. */
const UNLESS = /(?:(\p{L}{3,}) )?(\p{L}{2,}?)m[ae]d[ae]n(?!\p{L})/u, HELPER = /^(?:et|edil|ol|yap|yapil|al|alin|ver|veril)$/;
function keepsCondition(clause: string, said: readonly string[]): boolean {
  const [, thing = '', verb = ''] = UNLESS.exec(clause) ?? [], first = HELPER.test(verb) ? thing : verb;
  return said.some((w) => isSame(w, first));
}

/** `action` ile söylenen iş `text` içinde istenmiyor mu? Aynı iş başka bir yargıda isteniyorsa önerilebilir. */
export function isUnwanted(action: string, text: string): boolean {
  const said = wordsOf(fold(action)), clauses = clausesOf(fold(text));
  if (isDenied(said.join(' '))) return false;
  return said.some((word, i) => {
    const stem = word.replace(ENDING, ''), things = said.filter((w, k) => k !== i && w.length > 2), isAbout = (c: string) => wordsOf(c).some((w) => things.some((x) => isSame(w, x)));
    if (stem.length < 2) return false;
    // “İptal et” ile “kontrol et” ayrı işlerdir, yardımcı eylem önündeki adla birlikte aranır.
    const helped = /^(?:et|ol)$/.test(stem) && i > 0, verb = `${W}${helped ? `${said[i - 1]!.slice(0, 5)}\\p{L}* ` : ''}${rootOf(stem)}${VOICE}`;
    const refused = new RegExp(`${verb}${REFUSED}|${ORDER}${verb}m[ae]\\s*[.!]*$`, 'u'), asked = new RegExp(`${verb}${ASKED}`, 'u');
    const no = clauses.filter((c) => refused.test(c) && !keepsCondition(c, said));
    // “Yap”, “al” gibi kısa eylemler her işte geçer, işin adı da aynı yargıda aranır.
    if (!no.length || (!helped && stem.length < 4 && things.length && !no.some(isAbout))) return false;
    return !clauses.some((c) => asked.test(c) && (isAbout(c) || !OBJECT.test(c)));
  });
}
