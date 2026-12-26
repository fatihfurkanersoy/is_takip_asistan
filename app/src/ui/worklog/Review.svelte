<script lang="ts">
  // Kayıtlı bir çalışmanın incelenmesi. Günlüğün özetinin yerinde açılır, liste yerinde kalır.
  // Yalnız seçili kayda bakılır: sayfadaki öbür kayıtlar için hiçbir istek gitmez.
  import { onMount, tick, untrack } from 'svelte';
  import { LIMITS } from '../../core/assist-limits.ts';
  import { fmtDay } from '../../core/dates.ts';
  import { normalText } from '../../core/match.ts';
  import type { Id, WorkEntry } from '../../core/model.ts';
  import { shortSpan } from '../../core/work.ts';
  import { a, type LogReview } from '../lib/app.svelte.ts';
  import Icon from '../parts/Icon.svelte';
  import ReviewIssue from './ReviewIssue.svelte';
  import ReviewText from './ReviewText.svelte';
  /** Görünen kayıtlar, ekrandaki sırasıyla. */
  let { list }: { list: WorkEntry[] } = $props();

  const id = $props.id();
  const review = $derived(a.log.review ?? { id: null, tab: 'issue' as const });
  const entry = $derived(a.state.workEntries[review.id ?? '']);
  const tabs = $derived<[LogReview['tab'], string][]>([['issue', 'GitLab işi'], ...(a.settings.ai.wording ? [['text', 'Metin'] as ['text', string]] : [])]);
  const tab = $derived(a.settings.ai.wording ? review.tab : 'issue');
  const at = $derived(list.findIndex((e) => e.id === review.id));
  const today = $derived(list.filter((e) => e.day === entry?.day));
  /** Sekme ilk kez açılınca kurulur, sonra gizlenip gösterilir: gelen yanıt yeniden istenmez. */
  let seen = $state.raw<Partial<Record<LogReview['tab'], Id | null>>>({});
  $effect.pre(() => {
    const now = { [tab]: review.id };
    seen = { ...untrack(() => seen), ...now };
  });
  /** Panelde uygulanan düzeltme. Metin yalnız bununla değiştiyse iş önerisi yeniden sorulmaz. */
  let fixed = $state.raw<{ id: Id; from: string; to: string } | null>(null);
  const basis = $derived(!entry ? '' : fixed?.id === entry.id && normalText(entry.title) === fixed.to ? fixed.from : normalText(entry.title));
  /** İlk kayıt hemen incelenir. Kayıtlar arasında gezerken kısa bir süre beklenir, geçip gidilene bakılmaz. */
  let settled = $state(false);

  let panel: HTMLElement, tablist: HTMLElement, foot: HTMLElement;
  /** Geniş pencerede panel listenin yanındadır, dar pencerede altına iner. */
  const beside = () => getComputedStyle(panel.parentElement!).position === 'sticky';
  const setTab = (to: LogReview['tab']) => a.setLog({ review: { ...review, tab: to } });
  async function step(n: -1 | 1) {
    const to = list[at < 0 ? 0 : at + n];
    if (!to) return;
    a.setLog({ review: { ...review, id: to.id } });
    a.foldDay(to.day, false);
    await tick();
    if (beside()) document.querySelector(`[data-work="${to.id}"]`)?.scrollIntoView({ block: 'nearest' });
    // Listenin ucuna gelince basılan düğme kapanır, odak öbürüne geçer.
    if (!foot.contains(document.activeElement)) foot.querySelector<HTMLElement>('button:enabled')?.focus({ preventScroll: true });
  }
  function key(event: KeyboardEvent) {
    const n = { ArrowRight: 1, ArrowLeft: -1 }[event.key];
    if (!n) return;
    event.preventDefault();
    const i = tabs.findIndex(([x]) => x === tab);
    setTab(tabs[(i + n + tabs.length) % tabs.length]![0]);
    void tick().then(() => tablist.querySelector<HTMLElement>('[aria-selected=true]')?.focus());
  }
  /** Bağlanınca basılan düğme gider, sıradaki kayıt bir tuş ötede kalır. */
  const forward = () => void tick().then(() => (foot.querySelector<HTMLElement>('.next:enabled') ?? tablist.querySelector<HTMLElement>('[aria-selected=true]'))?.focus({ preventScroll: true }));
  onMount(() => {
    settled = true;
    tablist.querySelector<HTMLElement>('[aria-selected=true]')!.focus({ preventScroll: true });
    if (!beside()) panel.scrollIntoView({ block: 'start' });
  });
</script>

<section class="panel review" aria-label="AI ile incele" bind:this={panel}>
  <div class="reviewhead">
    <div role="tablist" aria-label="İnceleme" tabindex="-1" bind:this={tablist} onkeydown={key}>
      {#each tabs as [what, name] (what)}
        <button type="button" role="tab" id="{id}-{what}" aria-selected={tab === what} aria-controls="{id}-alan" tabindex={tab === what ? 0 : -1} onclick={() => setTab(what)}>{name}</button>
      {/each}
    </div>
    <button type="button" class="icon" aria-label="İncelemeyi kapat" title="Kapat" onclick={() => a.setLog({ review: null })}><Icon name="x" /></button>
  </div>
  <div class="reviewbody" role="tabpanel" id="{id}-alan" aria-labelledby="{id}-{tab}">
    {#if entry}
      <p class="reviewof">{entry.title}</p>
      {#key entry.id}
        {#if seen.issue === entry.id}<ReviewIssue {entry} {basis} wait={settled ? LIMITS.quiet : 0} hidden={tab !== 'issue'} onlinked={forward} />{/if}
        {#if seen.text === entry.id}<ReviewText {entry} {basis} wait={settled ? LIMITS.quiet : 0} hidden={tab !== 'text'} onfix={(to) => (fixed = { id: entry.id, from: basis, to: normalText(to) })} />{/if}
      {/key}
    {:else}<p class="stub">{list.length ? 'Listeden bir çalışma seç.' : 'Bu dönemde incelenecek kayıt yok.'}</p>{/if}
  </div>
  <div class="reviewfoot" bind:this={foot}>
    <p>{#if entry}{fmtDay(entry.day)} · {entry.minutes === null ? 'süresiz' : shortSpan(entry.minutes)}{#if at >= 0}<span class="small">{today.indexOf(entry) + 1} / {today.length} kayıt</span>{/if}{/if}</p>
    <button type="button" class="mini" aria-label="Önceki kayıt" title="Önceki kayıt" disabled={at < 1} onclick={() => step(-1)}><Icon name="left" /></button>
    <button type="button" class="mini next" aria-label="Sonraki kayıt" disabled={at >= list.length - 1} onclick={() => step(1)}>Sonraki<Icon name="right" /></button>
  </div>
</section>
