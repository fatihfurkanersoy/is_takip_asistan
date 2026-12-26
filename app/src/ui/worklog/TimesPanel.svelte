<script lang="ts">
  // Araç çubuğundaki uyarı üçgeni ve altında açılan “GitLab uyarıları”: kontrol bekleyen farklar, GitLab’dan eklenen çalışmalar ve son kontrol.
  // Sayı yalnız bekleyen farklarındır. Yeni eklenen varsa küçük bir nokta durur, ikisi de yoksa üçgen soluktur.
  import { tick } from 'svelte';
  import { addDays, dayAt, fmtShort } from '../../core/dates.ts';
  import type { WorkEntry } from '../../core/model.ts';
  import { shortSpan, workProject } from '../../core/work.ts';
  import { a } from '../lib/app.svelte.ts';
  import { api } from '../lib/bridge.ts';
  import { FIRST, PANEL, times } from '../lib/times.svelte.ts';
  import Icon from '../parts/Icon.svelte';
  import IssueChip from '../parts/IssueChip.svelte';
  import CheckLine from './CheckLine.svelte';
  import TroubleItem from './TroubleItem.svelte';

  /** Eklenenler bu kadar gün görünür. Eski günlere eklenenlerin yalnız sayısı yazar. */
  const DAYS = 7, NEAR = 14;
  let panel: HTMLElement, open = $state(false);
  const count = $derived(times.waiting.length), calm = $derived(times.troubles.filter((t) => t.calm));
  const added = $derived(Object.values(a.state.workEntries).filter((e) => e.source && !e.source.own && dayAt(e.createdAt) > addDays(a.today, -DAYS)));
  const fresh = $derived(added.some((e) => e.createdAt > a.times.seen));
  /** Aynı günün aynı işi tek başlık altındadır. */
  const groups = $derived.by(() => {
    const near = added.filter((e) => e.day > addDays(a.today, -NEAR)).sort((x, y) => y.day.localeCompare(x.day) || x.pos - y.pos);
    return [...Map.groupBy(near, (e) => `${e.day} ${e.link?.url ?? ''}`).values()] as [WorkEntry, ...WorkEntry[]][];
  });
  const older = $derived(added.length - groups.reduce((n, g) => n + g.length, 0));
  const label = $derived(count ? `GitLab uyarıları, ${count} kayıt kontrol bekliyor` : fresh ? 'GitLab uyarıları, yeni eklenen çalışmalar var' : 'GitLab uyarıları');

  async function toggled(event: ToggleEvent) {
    if (event.newState !== 'open') {
      open = false;
      times.at = null;
      return;
    }
    api.seeTimes();
    await tick();
    panel.focus({ preventScroll: true });
    panel.querySelector('[data-now]')?.scrollIntoView({ block: 'nearest' });
  }
  const close = () => panel.hidePopover();
  function show(e: WorkEntry) {
    close();
    a.openWork(e.id);
  }
</script>

<button
  type="button" class={['link warner', { on: count, idle: !count && !fresh }]} popovertarget={PANEL} aria-haspopup="dialog" aria-expanded={open} aria-label={label}
  title={count ? `${count} kayıt kontrol bekliyor` : 'GitLab uyarıları'}><Icon name="caution" />{#if count}<b>{count}</b>{:else if fresh}<i class="freshdot"></i>{/if}</button>
<!-- svelte-ignore a11y_no_noninteractive_element_interactions -->
<div
  bind:this={panel} id={PANEL} popover="auto" class="popbox timespanel" role="dialog" aria-label="GitLab uyarıları" tabindex="-1"
  onbeforetoggle={(e) => { if (e.newState === 'open') open = true; }} ontoggle={toggled} onkeydown={(e) => { if (e.key === 'Escape') e.stopPropagation(); }}>
  {#if open}
    <i class="underarrow" aria-hidden="true"></i>
    <div class="underhead"><h2>GitLab uyarıları</h2><button type="button" class="icon" aria-label="Kapat" onclick={close}><Icon name="x" /></button></div>
    <div class="underbody">
      {#if a.times.first && a.times.busy}<p class="underword" role="status">{FIRST}</p>{/if}
      {#if a.times.problem}<p class="underword warn" role="status">{a.times.problem}</p>{/if}
      {#if a.times.send === 'scope'}
        <p class="underword warn">Anahtarın süre yazma izni yok, tiklediğin süre GitLab’a gitmez. <button type="button" class="link" onclick={() => { close(); a.openGitLab('key'); }}>Anahtarı güncelle</button></p>
      {/if}
      {#if count}
        <h3 class="underband">Kontrol bekleyenler <span class="count">{count}</span></h3>
        {#each times.waiting as trouble (trouble.key)}<TroubleItem {trouble} {close} />{/each}
      {/if}
      {#if added.length}
        <h3 class="underband">GitLab’dan eklenenler <span class="count">{added.length}</span></h3>
        {#each groups as [first, ...rest] (first.id)}
          <div class="underitem">
            <span class="badge fine"><Icon name="check" /></span>
            <div class="underinfo">
              <p class="underof">{[times.dayName(first.day), workProject(a.state, first)].filter(Boolean).join(' · ')} {#if first.link}<IssueChip link={first.link} plain />{/if}</p>
              {#each [first, ...rest] as e (e.id)}
                <button type="button" class="addedrow" title="Günlükte göster" onclick={() => show(e)}><span>{e.title}</span><b>{e.minutes === null ? '' : shortSpan(e.minutes)}</b></button>
              {/each}
            </div>
          </div>
        {/each}
        {#if older}<p class="underword">{fmtShort(addDays(a.today, 1 - NEAR))} öncesine {older} çalışma {groups.length ? 'daha ' : ''}eklendi.</p>{/if}
      {/if}
      {#if !count && !added.length && !a.times.first}<p class="underempty"><Icon name="check" />Kontrol bekleyen kayıt yok.</p>{/if}
      {#if calm.length}
        <details class="calmed" open={calm.some((t) => t.key === times.at) || undefined}>
          <summary>Böyle bırakılanlar <span class="count">{calm.length}</span></summary>
          {#each calm as trouble (trouble.key)}<TroubleItem {trouble} {close} />{/each}
        </details>
      {/if}
    </div>
    <div class="underfoot"><CheckLine /></div>
  {/if}
</div>
