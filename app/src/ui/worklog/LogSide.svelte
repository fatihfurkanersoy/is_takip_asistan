<script lang="ts">
  // Günlüğün sağındaki dar özet: GitLab’la eşleşenler ve son kontrol, dönemin net mesaisi ve kaydı net mesaiyi tutmayan günler.
  import { dayName, fmtDay, fmtNear, type Day } from '../../core/dates.ts';
  import { dayStatus, shortSpan, sumOf, unknownIn, type DayWork } from '../../core/work.ts';
  import { NEAR } from '../../core/work-period.ts';
  import { workStats } from '../../core/work-stats.ts';
  import { a } from '../lib/app.svelte.ts';
  import { api } from '../lib/bridge.ts';
  import { times } from '../lib/times.svelte.ts';
  import Icon from '../parts/Icon.svelte';
  import CheckLine from './CheckLine.svelte';
  import NewsRow from './NewsRow.svelte';
  let { days, current, onpick }: { days: DayWork[]; current: Day | null; onpick: (day: Day) => void } = $props();
  const sum = $derived(workStats(a.state, days, times.markOf)), waiting = $derived(sum.waiting);
  const entries = $derived(days.flatMap((d) => d.entries)), marked = $derived(entries.filter((e) => { const mark = times.markOf(e); return mark === 'done' || (mark === 'hand' && !times.on); }).length);
  /** Tikle GitLab’a gidecek satırlar. Bağlı projenin işi olmayan satır gönderilmez, “GitLab’a girilecekler” içinde durur. */
  const due = $derived(times.writes ? entries.filter((e) => times.isDue(e) && times.sends(e.link)) : []), dueUnknown = $derived(unknownIn(due));
  const toSend = $derived(sumOf(due) ? shortSpan(sumOf(due)) : due.length ? 'Bilinmiyor' : 'Yok');
  const left = $derived(waiting.known ? shortSpan(waiting.known) : waiting.count ? 'Bilinmiyor' : waiting.changed ? 'Düzeltilecek' : 'Yok');
  /** Kapalıyken ve açılınca görünen en çok satır. */
  const ROWS = 4, MOST = 60;
  let whole = $state(false);
  const news = $derived(times.news.filter((n) => n.at > a.times.tidied));
  /** Dönemin adı. “Önceki günleri göster” ile uzayan dönem hafta ya da ay değildir. */
  const title = $derived(a.log.more ? 'Dönem özeti' : a.log.span === 'week' ? 'Hafta özeti' : a.log.span === 'month' ? 'Ay özeti' : `${NEAR} günün özeti`);
  /** Mesaisi bilinmeyen günün işleri net mesaiyle karşılaştırılmaz. Hiçbir günün mesaisi yoksa bütün kayıtların toplamı yazar. */
  const compared = $derived(days.filter((d) => d.net !== null));
  const kept = $derived(compared.length ? compared.reduce((n, d) => n + d.known, 0) : sum.known), outside = $derived(sum.known - kept);
  /** Kaydı net mesaiden eksik ve fazla kalan günler. Birinin fazlası öbürünün eksiğini kapatmaz. */
  const gaps = $derived([
    { name: 'Eksik kayıt', list: compared.filter((d) => d.left! > 0) },
    { name: 'Net mesaiyi aşan kayıt', list: compared.filter((d) => d.left! < 0) },
  ].filter((g) => g.list.length));
  let list = $state<HTMLElement>();
  // Uzun ayda liste kendi içinde kayar, bakılan gün listede de görünür kalır. Sayfanın kendisi oynamaz.
  $effect(() => {
    const row = current && list?.querySelector<HTMLElement>('[aria-current]');
    if (!row || !list) return;
    const end = row.offsetTop + row.offsetHeight;
    if (row.offsetTop < list.scrollTop) list.scrollTop = row.offsetTop;
    else if (end > list.scrollTop + list.clientHeight) list.scrollTop = end - list.clientHeight;
  });
</script>

<div class="panel sidecard gitlabcard">
  <div class="sidehead">
    <h2>GitLab</h2>
    <span>{sum.works ? `${marked} / ${sum.works} ${times.on ? 'eşleşti' : 'girildi'}` : 'Kayıt yok'}</span>
  </div>
  <span class="meter" aria-hidden="true"><i style:width="{sum.works ? (100 * marked) / sum.works : 0}%"></i></span>
  {#if times.writes}
    <p class="stat"><span>Gönderilecek</span><b>{toSend}</b></p>
    {#if dueUnknown}<p class="small late">{dueUnknown} kayıtta süre yok</p>{/if}
  {:else}
    <p class="stat"><span>Kalan süre</span><b>{left}</b></p>
    {#if waiting.unknown}<p class="small late">{waiting.unknown} kayıtta süre yok</p>{/if}
    {#if waiting.changed && !times.on}<p class="small late">{waiting.changed} kaydın süresi değişti</p>{/if}
  {/if}
  {#if times.on}
    {#if times.waiting.length}<button type="button" class={['waitrow', { mild: times.mild }]} onclick={() => times.open()}><Icon name="caution" />{times.waitText}<Icon name="right" /></button>{/if}
    {#if a.times.send === 'scope'}<button type="button" class="waitrow" title="Anahtarın süre yazma izni yok" onclick={() => a.openGitLab('key')}><Icon name="caution" />Anahtarı güncelle<Icon name="right" /></button>{/if}
    {#if news.length}
      <div class="newsbox" role="group" aria-label="Son gelenler">
        <div class="newshead"><h3>Son gelenler <span class="count">{news.length}</span></h3><button type="button" class="link" title="Liste boşalır, çalışmalar günlükte durur" onclick={() => api.tidyTimes()}>Temizle</button></div>
        <div class="newslist">{#each news.slice(0, whole ? MOST : ROWS) as n (n.e.id)}<NewsRow news={n} />{/each}</div>
        {#if news.length > ROWS}<button type="button" class="link newsmore" aria-expanded={whole} onclick={() => (whole = !whole)}>{whole ? 'Daha az' : `${news.length - ROWS} kayıt daha`}</button>{/if}
      </div>
    {/if}
    <CheckLine />
  {/if}
</div>
<div class="panel sidecard keptcard">
  <h2>{title}</h2>
  <p class="stat main"><span>Net mesai</span><b>{compared.length ? shortSpan(sum.net) : 'Girilmedi'}</b></p>
  <p class="stat"><span>Kayıtlı süre</span><span>{sum.known ? shortSpan(kept) : 'Kayıt yok'}</span></p>
  {#if sum.noHours}<p class="small late">{sum.noHours} gün mesai girilmedi{#if outside}, {shortSpan(outside)} toplamın dışında{/if}</p>
  {:else if outside}<p class="small muted">Çalışılmayan günlerdeki {shortSpan(outside)} toplamın dışında</p>{/if}
</div>
<div class="panel sidecard gapcard">
  <h2>Kayıt farkları</h2>
  {#if gaps.length}
    <div class="gaplist" bind:this={list}>
      {#each gaps as { name, list } (name)}
        <h3>{name}</h3>
        {#each list as d (d.day)}
          {const status = $derived(dayStatus(d))}
          <button
            type="button" class="gaprow" aria-current={d.day === current ? 'date' : undefined} title="Güne git" onclick={() => onpick(d.day)}
            aria-label="{fmtDay(d.day)} {dayName(d.day)}, {status.text}{d.unknown ? `, ${d.unknown} süresiz` : ''}">
            <span>{fmtNear(d.day, a.today)}</span>
            {#if d.unknown}<span class="muted">{d.unknown} süresiz</span>{/if}
            <b class="state" data-state={status.state}>{status.text}</b><Icon name="right" />
          </button>
        {/each}
      {/each}
    </div>
  {:else}<p class="small muted">{compared.length ? 'Kayıtlar net mesaiyle aynı' : 'Mesai girilen günlerin farkı burada yazar'}</p>{/if}
</div>
