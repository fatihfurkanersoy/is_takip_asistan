// Günlük satırlarının GitLab süreleri: kutunun hâli, bekleyen farklar, gönderme ve silme.
// Satır, form, sağ tık menüsü, uyarı paneli ve sağdaki kart aynı işlevleri kullanır. Sunucuya giden her şey ana süreçten geçer (time-send.ts).
import { tick } from 'svelte';
import type { Command } from '../../core/commands.ts';
import { addDays, clock, dayAt, fmtNear, fmtShort, minutesAt, type Day } from '../../core/dates.ts';
import { isHome } from '../../core/gitlab.ts';
import type { Id, WorkEntry, WorkLink } from '../../core/model.ts';
import { checkedAt, lastCheck } from '../../core/time-cover.ts';
import { clearPlan, fixPlan, logsOf, matesIn, planSign, planText } from '../../core/time-plan.ts';
import { isBacked, linkOf } from '../../core/time-sync.ts';
import { askedOf, gapOf, hintsOf, markOf, placeOf, strayOf, troublesOf, writesTo, type Gap, type Mark } from '../../core/time-view.ts';
import { shortSpan } from '../../core/work.ts';
import type { Period } from '../../core/work-period.ts';
import { a, attempt } from './app.svelte.ts';
import { api } from './bridge.ts';

/** Bütün geçmiş ilk kez alınırken görünen açıklama. */
export const FIRST = 'GitLab’a yazdığın bütün süreler bir kez alınıyor. Bitene kadar eşitleme ve gönderme bekler.';
/** Uyarı panelinin sayfadaki kimliği. */
export const PANEL = 'gitlab-uyarilari';
/** Aynısı başka günde de yazan çalışmayı geçen düğme: satırda, panelde ve sağ tıkta aynı söz. */
export const KEEP = 'Sorun yok, kalsın';
/** Bağlı olmayan iş uyarısının ekranda kaldığı süre. */
const BRIEF = 4500;
/** Eşitlemenin değiştirdikleri bu kadar gün görünür. */
const NEWS_DAYS = 7;
/** Eşitlemenin günlükte değiştirdiği satır: geldi, süresi değişti ya da GitLab’da silindi. */
export interface News { kind: 'added' | 'changed' | 'gone'; e: WorkEntry; at: number }
/** GitLab’ı değiştiren düzeltme. `confirm` doluysa bir kayıt silinecektir, metni gösterilip ayrıca onaylatılır. */
export interface Fix { label: string; confirm: string | null; run: () => Promise<void> }

class Times {
  /** Panel açılınca öne gelen fark. */
  at = $state<Id | null>(null);
  /** Açık pencere: `clear` işareti kaldırır, `drop` satırı siler. */
  ask = $state.raw<{ kind: 'clear' | 'drop'; id: Id } | null>(null);

  on = $derived(a.settings.gitlab.on && !a.demo);
  troubles = $derived(this.on ? troublesOf(a.state, a.times.scope) : []);
  /** Üçgendeki sayı. “Böyle kalsın” denenler içinde değildir. */
  waiting = $derived(this.troubles.filter((t) => !t.calm));
  #asked = $derived(askedOf(this.troubles));
  /** Farkı olan satır → paneldeki farkı. Ortak süresi değişen satırların hepsi aynı farktadır. */
  #keys = $derived(new Map(this.troubles.flatMap((t) => (!('entry' in t) ? [] : t.kind === 'pool' ? t.rows : [t.entry]).map((e) => [e.id, t.key] as const))));
  /** Bekleyen tek şey aynısı başka günde de yazan çalışmalar: bunlar hata olmayabilir, üçgen ve kart turuncuya dönmez. */
  mild = $derived(this.waiting.length > 0 && this.waiting.every((t) => t.kind === 'twin'));
  /** Üçgenin adı ve karttaki satır. */
  waitText = $derived(`${this.waiting.length} ${this.mild ? 'çalışma başka günde de var' : 'kayıt kontrol bekliyor'}`);
  #rivals = $derived(new Set(this.waiting.flatMap((t) => (t.kind === 'ask' ? t.rivals.map((e) => e.id) : []))));
  #twins = $derived(Map.groupBy(this.waiting.flatMap((t) => (t.kind === 'twin' ? t.rivals.map((e) => ({ id: e.id, day: t.day, log: t.key, alone: t.rivals.length === 1 })) : [])), (x) => x.id));
  /** Son günlerde gelenler, değişenler ve GitLab’da silinenler, en yenisi önce. */
  news = $derived.by((): News[] => {
    if (!this.on) return [];
    const since = (at: number) => dayAt(at) > addDays(a.today, -NEWS_DAYS), out: News[] = [];
    for (const e of Object.values(a.state.workEntries)) {
      const s = e.source;
      if (s?.was && since(s.was.at)) out.push({ kind: s.gone ? 'gone' : 'changed', e, at: s.was.at });
      else if (s && !s.own && since(e.createdAt)) out.push({ kind: 'added', e, at: e.createdAt });
    }
    return out.sort((x, y) => y.at - x.at || y.e.day.localeCompare(x.e.day) || x.e.pos - y.e.pos);
  });
  #home = $derived(isHome(a.state, a.settings.gitlab.url, a.settings.gitlab.project));
  /** Süre yazılabiliyor. İzin eksikse düğmeler durur, basınca anahtarın yenilenmesi istenir. */
  writes = $derived(this.on && writesTo(a.times.send));
  #hints = $derived(hintsOf(a.state, a.settings.gitlab, this.on ? a.times.send : 'off', this.on ? a.times.working : {}));

  /** Tiki GitLab’a süre yazan satır: bağlı projenin bir işine bağlıdır. */
  sends = (link: WorkLink | null) => this.writes && !!link && this.#home(link);
  /** GitLab’daki kaydı şimdiki hesabın ve projenindir, oradan silinebilir. */
  isMine = (e: WorkEntry) => this.writes && isBacked(e) && (!e.source!.scope || e.source!.scope === a.times.scope);
  /** Süresinin gideceği bir GitLab işi olmayan satır: iş seçilmemiş ya da bağlı projenin değil. Tiki yeşile dönmez, kutusu kesik çizgilidir (K76). */
  isLoose = (e: WorkEntry) => this.#hints.loose(e);
  /** Kutunun hâli. Karttaki sayı, istatistik ve dışa aktarma da bunu okur. */
  markOf = (e: WorkEntry): Mark => markOf(e, a.state.timeLogs, this.#hints);
  /** Panelde farkı duran satır mı? */
  isTrouble = (id: Id) => this.#keys.has(id);
  work = (id: Id) => a.times.working[id];
  gap = (e: WorkEntry) => gapOf(e, a.state.timeLogs);
  /** Satırın karşılığı belirsiz: panelde seçilmeden gönderilmez. */
  isAsked = (id: Id) => this.#asked.has(id);
  /** Aynısı GitLab’dan başka bir güne geldi: o gün. `log` yalnız iki çalışma varken doludur, satırdaki düğme onu kapatır. Çoksa panelde seçilir. */
  twinOf = (id: Id): { day: Day; log: Id | null } | null => {
    const all = this.#rivals.has(id) ? undefined : this.#twins.get(id);
    return all ? { day: all[0]!.day, log: all.length === 1 && all[0]!.alone ? all[0]!.log : null } : null;
  };
  /** Kutusu seçim yapılmadan işlemeyen satır. Süresi GitLab’a gitmeyen satır, aynısı var diye bekletilmez: iki kez yazılacak bir süre yoktur. */
  isHeld = (e: WorkEntry) => this.#rivals.has(e.id) || (this.#twins.has(e.id) && !this.isLoose(e));
  /** “GitLab’a girilecekler” içinde mi? Kontrol bekleyenler üçgendedir, burada ikinci kez sayılmaz. */
  isDue = (e: WorkEntry) => {
    const mark = this.markOf(e);
    return this.on ? (mark === 'open' && !this.isAsked(e.id)) || (mark === 'changed' && !e.source) : mark === 'open' || mark === 'changed';
  };

  /** Kutuya basmanın tek yolu. `edit` süresi olmayan satırın formunu açar. */
  async press(e: WorkEntry, edit: () => void) {
    const gap = this.gap(e), mark = this.markOf(e), local = (done: boolean) => a.run({ type: 'work.mark', id: e.id, done });
    if (this.work(e.id)) return;
    if (this.isTrouble(e.id) && gap !== 'kept') return this.open(e.id);
    if (this.isHeld(e)) return this.open(e.id);
    if (isBacked(e) && mark !== 'kept') return void (this.isMine(e) ? (this.ask = { kind: 'clear', id: e.id }) : await local(false));
    if (mark === 'hand') return void (await local(false));
    if (!this.sends(e.link) || mark === 'changed') return void ((await local(true)) && this.isLoose(e) && this.warnLoose(e.link, e.title));
    if (e.minutes === null) {
      a.say('Önce süresini yaz, sonra GitLab’a gönder.', { warn: true, keep: false });
      return edit();
    }
    await this.send(e.id);
  }
  /** Bağlı olmayan iş her tiklendiğinde, ekranın altında kısa bir an. Hangi iş olduğu zilin geçmişinde yazar. */
  warnLoose(link: WorkLink | null, about: string) {
    a.say(link ? 'Bu iş bağlı projede değil, süresi GitLab’a gönderilmedi.' : 'Bu iş GitLab’a bağlanmadan tiklendi, süresi gönderilmedi.', { warn: true, about, ms: BRIEF });
  }
  /** Bağlanmadan tiklenmiş satırlar. Süresi gönderilebilecek bir işe bağlanınca tikleri kalkar, yoksa gönderilmiş görünürlerdi. */
  unsent = (all: WorkEntry[], link: WorkLink | null): Id[] => (this.sends(link) ? all.filter((e) => e.markedAt !== null && this.isLoose(e)).map((e) => e.id) : []);
  async send(id: Id) {
    if (this.#lacks()) return;
    await attempt(async () => {
      const sent = await api.sendTime(id);
      if (sent === 'there') a.say('Süre GitLab’da zaten vardı, yeniden yazılmadı.');
      if (sent === 'look') await this.open(id);
    });
  }
  /** Satırı siler. Süresi GitLab’da duruyorsa önce sorar. */
  async remove(e: WorkEntry): Promise<boolean> {
    if (!isBacked(e)) return !!(await a.run({ type: 'work.remove', id: e.id }));
    this.ask = { kind: 'drop', id: e.id };
    return false;
  }
  /** Penceredeki “GitLab’dan da sil”. */
  async wipe(kind: 'clear' | 'drop', e: WorkEntry) {
    if (this.#lacks()) return;
    const sign = planSign(clearPlan(a.state, e));
    await attempt(() => (kind === 'clear' ? api.clearTime(e.id, sign) : api.dropTime(e.id, sign)));
  }
  #lacks() {
    if (a.times.send !== 'scope') return false;
    a.say('GitLab anahtarının süre yazma izni yok.', { warn: true, act: { label: 'Anahtarı güncelle', run: () => a.openGitLab('key') } });
    return true;
  }

  /** Farkı GitLab’da kapatan düzeltme. */
  fixOf(e: WorkEntry, gap: Gap): Fix | null {
    const plan = this.sends(e.link) ? fixPlan(a.state, e) : { remove: [], add: [] }, sign = planSign(plan);
    if (!plan.add.length && !plan.remove.length) return null;
    const run = async () => { if (!this.#lacks()) await attempt(() => api.fixTime(e.id, sign)); };
    if (!plan.remove.length) return { label: `${shortSpan(plan.add.reduce((n, x) => n + x.minutes, 0))} ekle`, confirm: null, run };
    const whole = gap === 'pool' ? plan.add.reduce((n, x) => n + x.minutes, 0) : e.minutes!;
    return { label: gap === 'moved' ? 'GitLab’da taşı' : `GitLab’ı ${shortSpan(whole)} yap`, confirm: planText(plan), run };
  }
  /** Farkı günlükte kapatan düzeltme. GitLab’a dokunmaz. */
  localOf(e: WorkEntry, gap: Gap): { label: string; command: Command } | null {
    const at = e.source!.minutes, type = 'work.edit', id = e.id;
    if (gap === 'pool') return null;
    if (gap === 'moved') {
      const stray = strayOf(e, a.state.timeLogs), logs = logsOf(a.state, e).filter((t) => t.seconds > 0);
      // Kayıtları birkaç güne dağılmış satır tek güne alınamaz.
      if (new Set(logs.map((t) => `${t.day}/${t.iid}`)).size > 1) return matesIn(a.state, e).length ? null : { label: stray.every((t) => t.iid === e.link?.iid) ? 'GitLab’daki günlerine ayır' : 'GitLab’daki gibi ayır', command: { type: 'time.spread', entry: id } };
      const { day, iid } = placeOf(e, a.state.timeLogs), log = logsOf(a.state, e)[0], other = iid !== null && iid !== e.link?.iid;
      if (!log) return null;
      return { label: other ? `Günlükte #${iid} yap` : `Günlüğü ${this.dayName(day)} gününe al`, command: { type, id, day, link: linkOf(log) } };
    }
    if (gap === 'kept') return null;
    if (!at || gap === 'gone' || !isBacked(e)) return { label: 'İşareti kaldır', command: { type: 'work.mark', id, done: false } };
    return { label: `${gap === 'blank' ? 'Günlüğe' : 'Günlüğü'} ${shortSpan(at)} ${gap === 'blank' ? 'yaz' : 'yap'}`, command: { type, id, minutes: at, marked: true } };
  }
  dayName = (day: Day) => fmtNear(day, a.today);

  /** Uyarı panelini açar. Verilen satırın farkı ya da onun için sorulan kayıt öne gelir. */
  async open(id: Id | null = null) {
    this.at = id && (this.#asked.get(id) ?? this.#keys.get(id) ?? id);
    await tick();
    const panel = document.getElementById(PANEL);
    if (panel && !panel.matches(':popover-open')) panel.showPopover();
  }

  /** Görünen dönemin bugüne kadarki günleri. */
  #days = ({ from, to }: Period) => [from, to > a.today ? a.today : to] as const;
  enter(period: Period) {
    if (this.on) api.enterTimes(...this.#days(period));
  }
  look(period: Period) {
    const [from, to] = this.#days(period);
    if (this.on && from <= to) void api.lookTimes(from, to);
  }
  refresh(period: Period) {
    const [from, to] = this.#days(period);
    void attempt(() => api.readTimes(from, to));
  }
  /** “Son kontrol 13.42”. Görünen günlere en son bakıldığı andır, eski kalan bir bölümü varsa üzerine gelince yazar. */
  checked(period: Period): string {
    const { busy, problem, covers, first } = a.times, [from, to] = this.#days(period), at = lastCheck(covers, from, to), count = (n: number) => n.toLocaleString('tr-TR');
    if (first && busy) return first.total ? `Süreler alınıyor, ${count(Math.min(first.read, first.total))} / ${count(first.total)}` : 'Süreler alınıyor…';
    if (first && problem) return 'Süreler alınamadı';
    if (busy) return 'Kontrol ediliyor…';
    if (problem) return 'Kontrol edilemedi';
    if (at === null) return 'Henüz kontrol edilmedi';
    return `Son kontrol ${this.#stamp(at)}`;
  }
  #stamp = (at: number) => `${dayAt(at) === a.today ? '' : `${fmtShort(dayAt(at))} `}${clock(minutesAt(at)).replace(':', '.')}`;
  /** Dönemin daha önce bakılmış günleri: uzun dönemde hepsi her girişte okunmaz. */
  older(period: Period): string | null {
    const { covers } = a.times, [from, to] = this.#days(period), last = lastCheck(covers, from, to), first = checkedAt(covers, from, to);
    if (last === null || (first !== null && this.#stamp(first) === this.#stamp(last))) return null;
    return first === null ? 'Görünen günlerin bir bölümü kontrol edilemedi' : `Görünen günlerin eskilerine ${this.#stamp(first)} saatinde bakıldı`;
  }
}
export const times = new Times();
