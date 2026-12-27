<script lang="ts">
  // Paneldeki tek fark. Satırın farkında iki taraf yan yana yazar, düzeltmenin yönünü kullanıcı seçer. Kaydı silecek düzeltme ayrıca onay ister.
  // Karşılığı belli olmayan GitLab kaydında olası satırlar listelenir: “Eşleştir” birini seçer, “Ayrı çalışma” kaydı günlüğe kendi satırıyla ekler.
  // Aynısı başka günde de yazan kayıt (`twin`) zaten günlüktedir: yalnız haber verilir, “Sorun yok, kalsın” denip geçilir.
  import { fmtShort } from '../../core/dates.ts';
  import type { Id } from '../../core/model.ts';
  import { matesIn } from '../../core/time-plan.ts';
  import { linkOf, minutesOf } from '../../core/time-sync.ts';
  import { gapText, type Trouble } from '../../core/time-view.ts';
  import { shortSpan, sumOf, workProject } from '../../core/work.ts';
  import { a } from '../lib/app.svelte.ts';
  import { KEEP, times } from '../lib/times.svelte.ts';
  import Icon from '../parts/Icon.svelte';
  import IssueChip from '../parts/IssueChip.svelte';
  let { trouble: t, close }: { trouble: Trouble; close: () => void } = $props();

  const id = $props.id();
  const e = $derived('entry' in t ? t.entry : null), log = $derived('log' in t ? t.log : null);
  const link = $derived(log ? linkOf(log) : e!.link), project = $derived(e ? workProject(a.state, e) : null);
  const title = $derived(t.kind === 'pool' ? `${t.rows.length} çalışmanın ortak süresi` : e ? e.title : log!.summary || log!.title);
  const fix = $derived('entry' in t ? times.fixOf(t.entry, t.kind) : null), local = $derived('entry' in t ? times.localOf(t.entry, t.kind) : null);
  const work = $derived(e ? times.work(e.id) : undefined), span = (minutes: number | null) => (minutes === null ? 'Süre yok' : shortSpan(minutes));
  const lasting = (minutes: number) => (minutes % 60 ? `${shortSpan(minutes)}’lık` : `${minutes / 60} saatlik`);
  /** Kaydı paylaşan öbür satırlar. Düzeltme onların payını da yeniden yazar. */
  const mates = $derived(e ? matesIn(a.state, e) : []);
  const note = $derived.by(() => {
    if (t.kind === 'kept') return `İşaret kaldırıldı. ${lasting(t.entry.source!.minutes)} kayıt GitLab’da duruyor.`;
    if (t.kind === 'gone') return 'İşaretli, ama GitLab’da karşılığı bulunamadı.';
    if (t.kind === 'pool') {
      const { was, total } = t.entry.source!.pool!, ends = (n: number, [hour, minute]: [string, string]) => `${shortSpan(n)}’${n % 60 ? minute : hour}`;
      return `GitLab’daki toplam ${ends(was, ['ten', 'dan'])} ${ends(total, ['e', 'ya'])} ${total < was ? 'düştü' : 'çıktı'}. ${t.rows.length} çalışmanın süresi ve notu korundu.`;
    }
    if (t.kind === 'half') return 'Eski kayıt silindi, yenisi yazılamadı.';
    if (t.kind === 'moved') return `${gapText(t.entry, t.kind, a.state.timeLogs, a.today)} duruyor.`;
    if (t.kind === 'long') return `${shortSpan(minutesOf([t.log]))} süren tek kayıt bir güne sığmıyor, günlüğe eklenmedi.`;
    if (t.kind === 'minus') return `GitLab’da ${shortSpan(Math.round(t.log.seconds / 60))} düzeltme var. Hangi çalışmadan düşülecek?`;
    if (t.kind === 'twin') {
      const one = t.rivals.length === 1, both = one ? 'ikisi de' : 'hepsi';
      return `${one ? `${fmtShort(t.rivals[0]!.day)} gününde de` : 'Başka günlerde de'} aynı ad ve süreyle çalışma var. ${t.calm ? `Sorun yok dedin, ${both} duruyor.` : `${one ? 'İki gün de' : 'O günlerde de'} çalıştıysan sorun yok, ${both} kalır.`}`;
    }
    return t.kind === 'ask' ? 'Bu kayıt hangi çalışmanın?' : null;
  });
  /** İki tarafın süresi. Gün ya da iş farkında da yazar: taşınan sürenin ne kadar olduğu görünsün. */
  const sides = $derived('entry' in t && t.kind !== 'kept' && (t.kind !== 'gone' || t.entry.minutes !== null)
    ? t.kind === 'pool' ? [sumOf(t.rows), t.entry.source!.pool!.total] as const : [t.entry.minutes, t.entry.source!.ids.length ? t.entry.source!.minutes : 0] as const : null);
  /** Ortak süreyi alabilecek satırlar. */
  const shared = $derived(t.kind === 'pool' ? t.rows : []);

  let confirming = $state(false), busy = $state(false), picked = $state<Id | null>(null);
  const choice = $derived(t.kind === 'pool' ? picked : 'rivals' in t ? (picked ?? (t.rivals.length === 1 ? t.rivals[0]!.id : null)) : null);
  async function repair() {
    if (fix!.confirm && !confirming) return void (confirming = true);
    busy = true;
    await fix!.run();
    busy = confirming = false;
  }
  function show(entry: Id) {
    close();
    a.openWork(entry);
  }
</script>

<div class={['underitem', { calm: t.calm }]} data-now={times.at === t.key || undefined} data-trouble={t.kind}>
  <span class={['badge', { hint: t.kind === 'twin' }]}><Icon name="caution" /></span>
  <div class="underinfo">
    <p class="underof">{[times.dayName(t.day), project].filter(Boolean).join(' · ')} {#if link}<IssueChip {link} plain />{/if}</p>
    {#if e}<button type="button" class="undername" title="Günlükte göster" onclick={() => show(e.id)}>{title}</button>{:else}<p class="undername">{title}</p>{/if}
    {#if sides}<p class="sides"><span>Günlük <b>{span(sides[0])}</b></span><span>GitLab <b>{sides[1] ? span(sides[1]) : 'Yok'}</b></span></p>{/if}
    {#if note}<p class="undernote">{note}</p>{/if}
    {#if 'rivals' in t}
      {#if t.kind !== 'long'}
        <div class="matchbox" role="radiogroup" aria-label={t.kind === 'twin' ? 'Aynı ad ve süreyle yazılanlar' : 'Günlükteki olası karşılıkları'}>
          <p><span>GitLab</span><span class="ell">{times.dayName(t.log.day)}</span><b>{shortSpan(Math.round(t.log.seconds / 60))}</b></p>
          {#each t.rivals as r (r.id)}
            <label><input type="radio" name="eş-{id}" checked={choice === r.id} onchange={() => (picked = r.id)}><span class="ell" title={r.title}>{r.day === t.log.day ? '' : `${times.dayName(r.day)} · `}{r.title}</span><b>{span(r.minutes)}</b></label>
          {/each}
        </div>
      {/if}
      <div class="underacts">
        {#if t.kind === 'twin'}
          {#if !t.calm}<button type="button" class="soft" title="Hiçbiri silinmez, yeniden sorulmaz" onclick={() => a.run({ type: 'time.leave', id: t.log.id })}><Icon name="check" />{KEEP}</button>{/if}
          <button type="button" class="link plain" disabled={!choice} title="Günlükten silinir, GitLab’a dokunulmaz" onclick={() => a.run({ type: 'work.remove', id: choice! })}>{choice ? `${fmtShort(a.state.workEntries[choice]!.day)} satırını sil` : 'Seçileni sil'}</button>
        {:else if t.kind !== 'long'}<button type="button" class="soft" disabled={!choice} onclick={() => a.run({ type: 'time.match', log: t.log.id, entry: choice! })}><Icon name="link" />{t.kind === 'minus' ? 'Bundan düş' : 'Eşleştir'}</button>{/if}
        {#if t.kind === 'ask'}<button type="button" class="link" onclick={() => a.run({ type: 'time.apart', log: t.log.id })}>Ayrı çalışma</button>{/if}
        {#if !t.calm && t.kind !== 'twin'}<button type="button" class="link plain" title="Uyarı sayılmaz" onclick={() => a.run({ type: 'time.leave', id: t.log.id })}>Böyle kalsın</button>{/if}
      </div>
    {:else if work}
      <p class="undernote" role="status">{work === 'unsure' ? 'Yanıt gelmedi. Yeniden kontrol edilince sonucu yazar.' : 'GitLab güncelleniyor…'}</p>
    {:else if confirming && fix?.confirm}
      <p class="undernote sure" role="alert">{fix.confirm}{#if mates.length && !shared.length}{' '}Bu kayıt {mates.map((m) => `“${m.title}”`).join(', ')} ile ortak, onun süresi korunur.{/if}</p>
      <div class="underacts"><button type="button" class="soft" disabled={busy} onclick={repair}>Onayla</button><button type="button" class="link plain" onclick={() => (confirming = false)}>Vazgeç</button></div>
    {:else}
      {#if shared.length}
        <div class="matchbox" role="radiogroup" aria-label="GitLab’da kalan süre hangi çalışmanın?">
          <p><span class="ell">Kalan süre hangisinin?</span></p>
          {#each shared as r (r.id)}
            <label><input type="radio" name="ortak-{id}" checked={choice === r.id} onchange={() => (picked = r.id)}><span class="ell" title={r.title}>{r.title}</span><b>{span(r.minutes)}</b></label>
          {/each}
        </div>
      {/if}
      <div class="underacts">
        {#if shared.length}<button type="button" class="link" disabled={!choice} title="Öbürleri yeniden gönderilebilir olur" onclick={() => a.run({ type: 'time.claim', entry: choice! })}><Icon name="link" />Seçilene yaz</button>{/if}
        {#if fix}<button type="button" class="soft" disabled={busy} onclick={repair}><Icon name={fix.confirm ? 'edit' : 'plus'} />{fix.label}</button>{/if}
        {#if local}<button type="button" class={fix ? 'link' : 'soft'} onclick={() => a.run(local.command)}>{local.label}</button>{/if}
        {#if t.kind === 'kept'}<button type="button" class="link" onclick={() => show(t.key)}>Günlükte gör<Icon name="right" /></button>{/if}
        {#if !t.calm}<button type="button" class="link plain" title="Fark durur, uyarı sayılmaz" onclick={() => a.run({ type: 'time.leave', id: t.key })}>Böyle kalsın</button>{/if}
      </div>
    {/if}
  </div>
</div>
