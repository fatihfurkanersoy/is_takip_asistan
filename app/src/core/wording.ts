// Yazım önerisinin denetimi. Kodu, sayıyı, adı ya da anlamı değiştiren düzeltme gösterilmez.
import { joinedKey, normalText, piecesOf, wordsOf } from './match.ts';
import { clean, fold } from './text.ts';

const LONGEST = 200;
const numbers = (text: string) => (text.match(/\d+(?:[.,:]\d+)*/g) ?? []).join(' ');
/** “@ahmet”, “a_b”, “src/ui”, “readSpan”: biçimi anlam taşıyan parçalar aynen kalır. */
const technical = (text: string) => text.split(/\s+/).map((w) => w.replace(/^["'“‘(]+|["'”’).,;:!?…]+$/g, '')).filter((w) => /[@#_/\\]|\p{Ll}\p{Lu}/u.test(w));
const lower = (text: string) => text.toLocaleLowerCase('tr-TR');
/** Cümle içinde büyük harfle başlayan sözcükler: kişi, kurum ve ürün adları. */
const names = (text: string) => (text.match(/(?<=[^\s.!?:]\s+["'“‘(]?)\p{Lu}[\p{L}\p{N}]*/gu) ?? []).map(lower);
const denials = (text: string) => (fold(text).match(/m[iu]yo|m[ae](?:d[iu]|m[iu]s|z|y[ae])|degil/g) ?? []).length;
/** Yalnız ilk harfin büyümesi ya da sona nokta gelmesi düzeltme sayılmaz. */
const bare = (text: string) => { const t = normalText(text); return lower(t.slice(0, 1)) + t.slice(1); };

/** Modelin düzelttiği metin. Güvenle gösterilemiyorsa ya da değişen bir şey yoksa null. */
export function safeFix(before: string, answer: unknown): string | null {
  if (typeof answer !== 'string') return null;
  const quoted = /^["“«].*["”»]$/.test(answer.trim()) && !/^["“«]/.test(before.trim());
  const after = clean((quoted ? answer.trim().slice(1, -1) : answer).normalize('NFC').replace(/[*`]/g, ''));
  if (after.length < 3 || after.length > LONGEST || bare(after) === bare(before)) return null;
  if (numbers(before) !== numbers(after) || denials(before) !== denials(after)) return null;
  const old = wordsOf(before), now = wordsOf(after), typed = [...old.map((w) => w.key), ...piecesOf(before).map(joinedKey)];
  // Kısaltmanın harfleri büyüyebilir (“rs-485” → “RS-485”), yazılmış kod küçülemez; metinde olmayan kod da eklenemez.
  if (old.some((w) => w.code && !now.some((x) => x.raw === w.raw || x.raw === w.raw.toUpperCase())) || now.some((w) => w.code && !typed.includes(w.key))) return null;
  const kept = technical(after), there = names(after);
  if (technical(before).some((w) => !kept.includes(w)) || names(before).some((n) => !there.some((x) => x.startsWith(n) || n.startsWith(x)) && !lower(after).startsWith(n))) return null;
  const [a, b] = [before, after].map((t) => fold(t).replace(/[^\p{L}\p{N}]+/gu, '')) as [string, string];
  return distance(a, b) <= Math.max(3, a.length * 0.2) ? after : null;
}
/** Birini öbürüne çevirmek için değişmesi gereken harf sayısı. */
function distance(a: string, b: string) {
  let row = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const next = [i];
    for (let j = 1; j <= b.length; j++) next[j] = Math.min(row[j]! + 1, next[j - 1]! + 1, row[j - 1]! + Number(a[i - 1] !== b[j - 1]));
    row = next;
  }
  return row[b.length]!;
}

export interface Piece { text: string; changed: boolean }
/** `after` metni, `before` içinde olmayan sözcükleri işaretli parçalar hâlinde. */
export function changedIn(before: string, after: string): Piece[] {
  const a = clean(before).split(' '), b = clean(after).split(' ');
  const same = Array.from({ length: a.length + 1 }, () => new Array<number>(b.length + 1).fill(0));
  for (let i = a.length - 1; i >= 0; i--) for (let j = b.length - 1; j >= 0; j--) same[i]![j] = a[i] === b[j] ? same[i + 1]![j + 1]! + 1 : Math.max(same[i + 1]![j]!, same[i]![j + 1]!);
  const out: Piece[] = [];
  const add = (word: string, changed: boolean) => {
    const last = out.at(-1);
    if (last?.changed === changed) last.text += ` ${word}`;
    else out.push({ text: word, changed });
  };
  for (let i = 0, j = 0; j < b.length;) {
    if (i < a.length && a[i] === b[j]) { add(b[j]!, false); i++; j++; }
    else if (i < a.length && same[i + 1]![j]! >= same[i]![j + 1]!) i++;
    else add(b[j++]!, true);
  }
  return out;
}
