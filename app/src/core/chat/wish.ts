// “AI ile bul” cümlesindeki istek: eski mesajlar taransın mı, sunucudaki son hâli yeniden sorulsun mu?
// Rocket.Chat geçmişine gitme izni yalnız kullanıcının açık ve olumlu isteğinden çıkar. “Eski motorun raporunu bul”, “eski mesajları tarama” ve tırnak içindeki komut izin değildir.
// Metin fold() sonrası gelir. Tırnaklar ile dönem sözü önceden örtülür: QUOTE ve HOLE yerlerini tutar.
import { BUT, E, OWNED, W, type Span } from '../turkish.ts';

/** Örtülen tırnak ve koşula dönüşen söz (dönem, kişi, kanal). Uzunluk değişmez. */
export const QUOTE = '\u0001', HOLE = '\u0002';

/** Olumlu istek: “bak”, “bakar mısın”, “bakabilir misin”, “baksana”, “bakmam lazım”, “taramanı istiyorum”, “bakmayı unutma”, “arama yap”. “Bakma”, “bakılan”, “bakım” ve “gösterge” istek değildir. */
const request = (verbs: string) =>
  `(?:${verbs})(?:t(?:[iu]r)?)?(?:[aeiu]?r|y?[ae]bil\\p{L}*|y?[ae]l[iu]m|s[ae]n[ae]|(?:[iu]?[ln])?s[iu]n|y?[iu]n(?:[iu]z)?|y?[iu]p|y?[iu]ver\\p{L}*|m[ae]k(?! istem)|m[ae][mn](?:[iu]z)?[iu]?(?= (?:lazim|sart|gerek(?!m|siz| yok)|iste[^m]|istiyor|rica ed))|m[ae](?:s[iu])?(?= yap(?!m[ae](?![kn])))|m[ae]y[iu](?= (?:da |de )?unutma))?${E}`;
/** Aktarılan söz istek değildir: “tekrar sor diyen mesaj”, “eski mesajları tara yazan kim”. */
const TOLD_BY = '(?! (?:diy|ded|demis|den[ei]|yazan|yazil|yazmis|yaziyor))';
const LOOK = 'bak(?!ir)|bul|t?ara|arastir|getir|goster|indir';
const LOOKS = new RegExp(`^${request(LOOK)}${TOLD_BY}`, 'u'), GOES = new RegExp(`^${request(`${LOOK}|gi[td]`)}${TOLD_BY}`, 'u'), FINDS = new RegExp(`^(?:${request(`${LOOK}|cikar`)}${TOLD_BY}|hangi|nerede)`, 'u');
/** “Sunucuya bak”, “sunucuya sor”, “Rocket.Chat’e bağlan”. “Sunucuya yükleme hatasını bul” ise orada aramayı istemez. */
const VISITS = new RegExp(`^(?:${request('bak(?!ir)|gi[td]|sor(?!un)')}|baglan${E})${TOLD_BY}`, 'u'), SEARCHES = new RegExp(`^${request('t?ara')}${TOLD_BY}`, 'u'), GOES_BACK = new RegExp(`^${request('gi[td]|bak(?!ir)|tara')}${TOLD_BY}`, 'u');
const CHECKS = new RegExp(`^(?:kontrol ${request('e[dt]')}|${request('sor(?!un)|sorgula|bak(?!ir)|tara|indir')})${TOLD_BY}`, 'u');
/** Arada geçince isteği bitiren fiil: “eski mesajları taramadan bul”, “eski mesajlara bakma fren raporunu bul”. */
const OTHER_VERB = /^(?:bak|bul|getir|goster|indir|sor|t?ara)(?:m[ae](?:d[ae]n|y[iu]n(?:[iu]z)?|n\p{L}*|m|z|y[ae]l[iu]m)?)?$/u;
/** “Tarama” ve “arama” ad da olabilir: “eski mesajlarda tarama raporunu bul”. */
const NOUN_VERB = /^t?arama$/;
/** “Sunucudan gelen hata”, “geçmişte yaşanan arıza”, “Rocket.Chat’te paylaştığı rapor”: yer sözü isteğe değil bu fiile bağlıdır. */
const PARTICIPLE = /^(?!gecmis)\p{L}*(?:(?:gel|gid|ol|ed|ver|sur|dus|kop|tut|dur|[aeiu]l|[aeiu]n|yaz|gonder|paylas|cik|kal|calis|y)[ae]n|[dt][iu]g[iu]\p{L}*|\p{L}{3}m[iu]s|\p{L}{2}[ae]c[ae][kg]\p{L}*)$/u;

/** “Sunucuda kaydetme hatası”: yer sözü bu ada bağlıdır. */
const VERBAL = /^(?!firma)\p{L}{3,}m[ae]$/u;

/** Mesaj anlatan adlar ve dönemler: “eski mesajları”, “önceki yazışmalarda”, “eski günlerin mesajlarını”. “Günlük” ve “ayar” dönem değildir. */
const MESSAGE = /^(?:mesaj|ileti(?!m|sim)|ilett|yazisma|konusma|sohbet|yorum|arsiv)/, PERIOD = /^(?:(?:donem|tarih|gun|hafta|yil)(?:l[ae]r\p{L}*|[iu]n?|l[iu]|[yn]?[ae]|[dt][ae](?:n|ki)?)?|ay(?:l[ae]r\p{L}*|[iu]n|a|da|dan|daki))$/u, RECORD = /^kay[iu]?[dt]/;
const OLD = /^(?:eski|gecmis|onceki|evvelki)$/, FILL = /^(?:bir|o|bu|tum|butun|daha|ve|hem|yeni)$/;
/** Tek başına geçmişi gösteren sözler. */
const BACK = /^(?:eski(?:ye|den|ler\p{L}*)|onceki(?:ler\p{L}*)|gecmis(?:e|te|ten|i)|geriye)$/u, HISTORY = /^gecmisi(?:n[ei]|nde|nden)?$/;
const CHAT = /^(?:rocket|chat|sohbet|mesaj|konusma|yazisma|sunucu|kanal|grub|grup|oda)/, SERVER = /^(?:sunucu|rocketchat|rocket)['’]?(?:y?[ae]|[dt][ae]n?)$/u, ON_SERVER = /^(?:sunucu|rocketchat|rocket)['’]?[dt][ae]ki$/u;

const STOP = new RegExp(`[,;:!?…()\\n]|\\.(?=\\s|$)|${W}${BUT}${E}`, 'gu'), WORD = new RegExp(`${QUOTE}+|${HOLE}+|rocket[ .]?chat[^\\s${QUOTE}${HOLE}]*|[^\\s${QUOTE}${HOLE}]+`, 'gu');
interface Clause { words: string[]; spans: Span[] }
/** Cümlenin yargıları, sözcük sözcük. “Rocket.Chat” tek sözcüktür. */
function clausesIn(t: string): Clause[] {
  const stops = [...t.matchAll(STOP)], from = [0, ...stops.map((m) => m.index + m[0].length)], to = [...stops.map((m) => m.index), t.length];
  return from.map((start, i) => {
    const found = [...t.slice(start, to[i]).matchAll(WORD)];
    return { words: found.map((m) => m[0].replace(/^rocket[ .]chat/, 'rocketchat')), spans: found.map((m) => ({ from: start + m.index, to: start + m.index + m[0].length })) };
  });
}
const from = (words: readonly string[], i: number) => words.slice(i).join(' ');

/** Geçmişi gösteren söz, `from` ile `at` arasındaki sözcükler. `loose` yer sözüdür, araya giren fiile bağlanabilir. */
interface Pointer { from: number; at: number; loose: boolean; goes: RegExp }
function pointersIn(words: readonly string[]): Pointer[] {
  return words.flatMap((w, i): Pointer[] => {
    const before = words[i - 1] ?? '';
    if (OLD.test(w) || ON_SERVER.test(w) || w === 'gecmisteki') {
      let k = i + 1;
      while (FILL.test(words[k] ?? '')) k++;
      const noun = words[k] ?? '';
      if (MESSAGE.test(noun)) return [{ from: i, at: k, loose: false, goes: LOOKS }];
      if (PERIOD.test(noun) && OLD.test(w)) {
        if (MESSAGE.test(words[k + 1] ?? '')) return [{ from: i, at: k + 1, loose: false, goes: LOOKS }];
        return noun !== 'hafta' && /(?:[ae]|[dt][ae]n|l[ae]r[iu])$/.test(noun) ? [{ from: i, at: k, loose: false, goes: GOES }] : [];
      }
      return RECORD.test(noun) && OLD.test(w) ? [{ from: i, at: k, loose: false, goes: SEARCHES }] : [];
    }
    if (HISTORY.test(w) && i && (CHAT.test(before) || before.startsWith(HOLE))) return [{ from: CHAT.test(before) ? i - 1 : i, at: i, loose: false, goes: GOES }];
    // “Fren için geçmişi tara” mesajların, “motorun geçmişi” motorun geçmişidir.
    if (BACK.test(w) && (w !== 'gecmisi' || !i || SEARCHES.test(from(words, i + 1)))) return [{ from: i, at: i, loose: true, goes: GOES }];
    if (w === 'geri') return [{ from: i, at: i, loose: true, goes: GOES_BACK }];
    return SERVER.test(w) ? [{ from: i, at: i, loose: true, goes: /[ae]$/.test(w) && !/[dt][ae]$/.test(w) ? VISITS : LOOKS }] : [];
  });
}
/** Yargıda geçmişe bakılması isteniyor mu? İstek, gösterilen geçmişe bağlı olmalı. */
function asksPast(words: readonly string[]): boolean {
  return pointersIn(words).some(({ at, loose, goes }) => {
    for (let i = at + 1; i < words.length; i++) {
      const w = words[i]!;
      if (goes.test(from(words, i))) return true;
      if (words[at] === 'geri') return false;
      // “Mesajları arama” olumsuz istektir, “mesajlarda arama raporu” bir addır.
      if (NOUN_VERB.test(w) ? i === words.length - 1 || (i === at + 1 && /[iu]$/.test(words[at]!)) : OTHER_VERB.test(w)) return false;
      if (loose && !words[i - 1]!.startsWith(QUOTE) && (PARTICIPLE.test(w) || (i === at + 1 && VERBAL.test(w)))) return false;
    }
    return false;
  });
}
/** “Tekrar sor”, “yeniden bak”, “sunucudaki son hâlini kontrol et”. */
const asksAgain = (words: readonly string[]) => words.some((w, i) => {
  const next = /^(?:tekrar|yeniden)$/.test(w) ? i + 1 : w === 'bir' && words[i + 1] === 'daha' ? i + 2 : 0;
  if (next) return CHECKS.test(from(words, next));
  return /^sunucu/.test(w) && /^(?:son|guncel)/.test(words[i + 1] ?? '') && words.slice(i + 2, i + 6).some((_, k) => CHECKS.test(from(words, i + 2 + k)));
});
const LATEST = new RegExp(`${W}(?:en (?:guncel|yeni|son)|son (?:hal|surum|versiyon|rapor|dosya|gonder|paylas)\\p{L}*|guncel(?:i|ini)?${E}|gecerli (?:olan|surum|dosya|rapor)\\p{L}*|son${E})(?!\\p{L}* degil)`, 'u');

// İstenmeyen yol: “geçmişi tarama”, “sunucuya gitmeden”, “yalnız bu bilgisayarda ara”

/** Geçmişe ya da sunucuya gitmeyi anlatan fiiller, etken ve edilgen. */
const GO = '(?:(?:t?arama|kontrol|sorgu|istek) (?:yap|et|gonder|at|yolla|gi[td])|t?ara|bak|gi[td]|don|in|gir|cik|baglan|ulas|eris|sorgula|sor|indir|getir|cek|yor|dokun|elle)(?:[iu]?[ln])?';
/** Olumsuz isteğin ekleri: “taramadan”, “taramayın”, “taramasın”, “taramanı istemiyorum”, “taramaya gerek yok”. */
const NOT = '(?<without>d[ae]n)|y[iu]n(?:[iu]z)?|y[ae]l[iu]m|s[iu]n(?:l[ae]r)?|(?:k|y[ae]|n(?:[iu]z)?[aeiu]?|s[iu]n[aeiu]?)? (?:istem(?:iyor(?:um|uz)|em|eyiz)|gerek(?:mez|miyor| yok)|luzum yok|sart degil)';
/** “Tarama” ad da olabilir, yalnız bilinen fiillerde yasak sayılır. Öbür ekler geçmişi gösteren sözün ardında her fiilde olumsuz istektir: “geçmişe dalmadan”. */
const REFUSED = new RegExp(`^${GO}m[ae](?:${NOT}|(?<plain>))${E}${TOLD_BY}`, 'u'), ANY_REFUSED = new RegExp(`^\\p{L}{2,}?m[ae](?:${NOT})${E}${TOLD_BY}`, 'u');
/** Çoğu kez konunun adı olan işler: “sunucuya bağlanma”, “istek gönderme”. */
const TOPICAL = /^(?:baglan|ulas|eris|gir|cik|cek|istek|sorgu|t?arama yap)/;
/** `k` yerinde başlayan yasağın bittiği yer, yasak yoksa -1. `far`: söz mesajları değil sunucuyu ya da ağı anlatıyor. */
function refusal(words: readonly string[], k: number, far: boolean): number {
  const rest = from(words, k), m = REFUSED.exec(rest) ?? (far ? null : ANY_REFUSED.exec(rest)), end = k + (m?.[0].split(' ').length ?? 0), next = words[end] ?? '';
  if (!m) return -1;
  // “Bağlanmadan önce” ve “bağlanmadan çalışan sürüm” aramanın nasıl yapılacağını söylemez.
  if (m.groups!['without'] !== undefined) return /^(?:once|evvel)/.test(next) || (far && seeks(TOPICAL.test(words[k]!) ? words : words.slice(0, end + 1), end) === false) ? -1 : end;
  if (m.groups!['plain'] === undefined) return end;
  // “Bağlanma hatası”, “arama özelliği”, “bağlanma ile ilgili”, “bağlanma ve kopma”: fiil burada addır.
  return OWNED.test(next) || /^(?:ile|icin|yap|ol|var|yok|zaman|hata|sorun|problem|ariza)/.test(next) || (far && /^(?:ve|veya|yahut|ya)$/.test(next)) ? -1 : end;
}
const AWAY = /^(?:gecmis(?:i|e|te|ten)|(?:sunucu|rocketchat|rocket)['’]?y?[iu]|(?:internet|ag)['’]?(?:[aei]|[dt][ae]n?))$/u, FAR = /^(?:sunucu|rocket|internet|ag)/;
/** Yeniden sormayı anlatan sözler ve ardından gelebilecek fiiller: “tekrar”, “sunucudaki son hâlini”. “Yeniden bağlanma” bir arıza adıdır. */
const AGAIN = /^(?:(?:tekrar|yeniden|bir daha)|sunucu\p{L}* (?:son|guncel)\p{L}*(?: (?:hal|surum|durum)\p{L}*)?)(?![\p{L}\p{N}])/u, ASKING = /^(?:(?:t?arama|kontrol|sorgu|istek) |t?ara|bak|sor|indir)/;
/** Yeri yazılmadan da anlaşılan yasak: “istek göndermeden”, “tarama yapma”. */
const PLACELESS = /^(?:(?:t?arama|sorgu) yap|istek (?:gonder|at|yolla|gi[td]))/;
/** “Sunucuda değil”, “eski mesajlar hariç”. */
const LEFT_OUT = new RegExp(`^(?:degil(?! m[iu])|haric|haricinde|disinda|olmadan|olmasin)${E}`, 'u');
/** Yasağın önünde ve arasında durabilen, anlamını değiştirmeyen sözler. */
const BEFORE = /^(?:sakin|lutfen|hic|asla|kesinlikle|daha|ayrica|bir)$/, BETWEEN = /^(?:da|de|hic|sakin|lutfen|artik|simdi|asla|kesinlikle|bosuna|bir|daha|tekrar|yeniden|donuk)$/;
interface Refusal { from: number; to: number; again: boolean }
/** Yargıdaki yasaklar, sözcük aralığı olarak. `again`: yalnız yeniden sorulması istenmiyor. `asked`: cümle bir şeyin bulunmasını istiyor. */
function refusalsIn(words: readonly string[], asked: boolean): Refusal[] {
  const out: Refusal[] = [], seen = pointersIn(words);
  for (let i = 0; i < words.length; i++) {
    const p = seen.find((x) => x.from === i), again = !p && AGAIN.exec(from(words, i)), head = p ? p.at + 1 - i : again ? again[0].split(' ').length : AWAY.test(words[i]!) ? 1 : 0;
    let k = i + head;
    while (BETWEEN.test(words[k] ?? '')) k++;
    const rest = from(words, k), far = !head || FAR.test(words[i]!);
    let end = head && !again && LEFT_OUT.test(rest) ? k + 1 : (again ? ASKING : head ? /^/ : PLACELESS).test(rest) ? refusal(words, k, far && !again) : -1;
    // “Sunucuya bağlanma”, “modbus sunucuya bağlanma”, “geri gitme”: bir şey istenmiyorsa ya da önünde başka bir ad varsa konunun adıdır.
    const lead = words.slice(0, i), topic = (far && TOPICAL.test(rest)) || words[i] === 'geri';
    if (topic && end === words.length && /m[ae]$/.test(words[end - 1]!) && !(asked && (lead.every((w) => BEFORE.test(w)) || lead.some((_, j) => FINDS.test(from(lead, j)))))) end = -1;
    // “Taramadan bul”
    if (end < 0 && /^(?:t?ara|indir|sorgula)m[ae]d[ae]n$/.test(words[i]!) && LOOKS.test(from(words, i + 1))) end = i + 1;
    if (end < 0) continue;
    let start = i;
    while (BEFORE.test(words[start - 1] ?? '')) start--;
    out.push({ from: start, to: end - 1, again: !!again });
    i = end - 1;
  }
  return out;
}

/** Mesajın gönderilmesini ve durmasını anlatan fiiller aramanın yerini değiştirmez: “bu bilgisayarda duran mesajlarda ara”. */
const KEPT = /^(?:ol(?:an|du)|dur|bulun|kal|sakla)/, SENT = new RegExp(`^(?:gonder|paylas|yaz|at[ai]|ilet|yukle|konus)|${KEPT.source}`);
/** `i` yerinden sonra önce arama isteği mi gelir? Araya başka bir iş girerse söz ona bağlıdır: “bu bilgisayarda denediğimiz sürümü bul”. */
function seeks(words: readonly string[], i: number): boolean | null {
  for (let k = i; k < words.length; k++) {
    if (FINDS.test(from(words, k))) return true;
    if (PARTICIPLE.test(words[k]!) && !SENT.test(words[k]!)) return false;
  }
  return null;
}
/** Bu bilgisayardaki yerler. “Çevrimdışı” ve “internetsiz” ancak hemen ardından “ara” ya da “bul” gelirse yer sayılır. */
const STORE = /^(?:(?:bu (?:bilgisayar|makine)d[ae]ki (?:yerel )?arsiv|bu (?:bilgisayar|makine|cihaz)|yerel(?: arsiv)?|arsiv|bura)d[ae](?:n|ki\p{L}*)?(?![\p{L}\p{N}])|(?:inmis|indirilmis|indirilen|eldeki|elimdeki) (?:mesaj|yazisma|konusma|sohbet)\p{L}*)/u;
const OFFLINE = /^(?:cevrimdisi|internetsiz|sunucusuz)$/, ONLY = /^(?:sadece|yalniz(?:ca)?|sirf)$/;
/** “Yalnız arşivde”, “bu bilgisayarda ara”, “inmiş mesajlarda ara”. “Sadece burada görülen hata” ve “çevrimdışı çalışan sürüm” aramanın yerini söylemez. */
function placesIn(words: readonly string[]): Refusal[] {
  const out: Refusal[] = [];
  for (let i = 0; i < words.length; i++) {
    const only = ONLY.test(words[i]!), k = only ? i + 1 : i, place = STORE.exec(from(words, k))?.[0], end = k + (place?.split(' ').length ?? 1), next = words[end] ?? '';
    const looks = seeks(words, end), bare = !next || next.startsWith(HOLE);
    // “Yalnız” demeden yazılan “arşivde” ve “burada” sınır koymaz. “Cihazda” sınanan cihaz da olabilir, ancak ardından aramak gelirse bu bilgisayardır.
    const here = place ? (only ? looks !== false : (looks ?? bare) && !/^(?:arsiv|bura|bu cihaz)/.test(place)) && !(/^bura.*ki/.test(place) && !bare && !MESSAGE.test(next))
      : (OFFLINE.test(words[k] ?? '') || (only && words[k] === 'cihazda')) && FINDS.test(from(words, end));
    if (!here) continue;
    const to = KEPT.test(next) && PARTICIPLE.test(next) ? end : end - 1;
    out.push({ from: i, to, again: false });
    i = to;
  }
  return out;
}

export interface Wish {
  /** Eski mesajların taranması açıkça istendi. */
  past: boolean;
  /** Daha önce bakılmış olsa da yeniden sorulsun. */
  again: boolean;
  /** “En güncel”, “son hâli”. */
  latest: boolean;
  /** Bir şeyin bulunması istendi. Yanında dönem de yazıyorsa o dönemin eksik bölümü taranabilir. */
  finds: boolean;
  /** Sunucuya gidilmesini istemeyen sözler. Dönemden ve “bul”dan önce gelir, aranacak söze karışmaz. */
  stay: Span[];
}
export function wishOf(t: string): Wish {
  const all = clausesIn(t), finds = all.map(({ words }) => words.some((_, i) => FINDS.test(from(words, i)))), asked = finds.some(Boolean) || t.includes(HOLE);
  const stays = all.flatMap(({ words, spans }, n) => {
    const own = [...refusalsIn(words, asked), ...placesIn(words)], first = words.findIndex((w) => !BEFORE.test(w));
    // “…raporunu bul, indirme”: son yargı tek başına bir yasaktır.
    if (!own.length && first >= 0 && finds.slice(0, n).some(Boolean) && refusal(words, first, false) === words.length) own.push({ from: 0, to: words.length - 1, again: false });
    return own.map((x) => ({ from: spans[x.from]!.from, to: spans[x.to]!.to, again: x.again }));
  });
  const none = stays.some((x) => !x.again);
  return { past: !none && all.some((x) => asksPast(x.words)), again: !stays.length && all.some((x) => asksAgain(x.words)), latest: LATEST.test(t), finds: !stays.length && finds.some(Boolean), stay: stays.map((x) => ({ from: x.from, to: x.to })) };
}
