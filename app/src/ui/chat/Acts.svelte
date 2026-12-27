<script lang="ts">
  // Bir işin düğmeleri. Durumu kayıttan gelir: eklendiyse yeri, kaynak değiştiyse eski ve yeni bilgi görünür. Rocket.Chat’e hiçbiri yazmaz.
  import type { Snippet } from 'svelte';
  import { clashesOf, dropOf, invited, sourceOf, spotText, updateOf } from '../../core/chat/take.ts';
  import { linkState, type ChatItem } from '../../core/chat/view.ts';
  import { clock, fmtShort } from '../../core/dates.ts';
  import { a } from '../lib/app.svelte.ts';
  import { REPEATS } from '../lib/options.ts';
  import Icon from '../parts/Icon.svelte';
  import { desk } from './chat.svelte.ts';
  import { kindOf, VERBS } from './said.ts';
  import TakeForm from './TakeForm.svelte';
  let { item, at, full = false, children }: {
    item: ChatItem;
    /** Düğmelerin durduğu yer, form yalnız orada açılır. */
    at: string;
    /** Açık konuşmada bütün seçenekler görünür. */
    full?: boolean; children?: Snippet;
  } = $props();
  const now = $derived(linkState(a.state, item)), link = $derived(now.link), kind = $derived(kindOf(item)), verb = $derived(VERBS[kind]);
  const taking = $derived(desk.taking?.at === at && desk.taking.item.ref === item.ref ? desk.taking : null);
  const others = $derived((['task', 'note'] as const).filter((k) => k !== kind));
  const next = $derived(sourceOf(item)), clash = $derived(now.state === 'changed' && link?.kind === 'meeting' && next.day && next.start !== null ? clashesOf(a.state, { day: next.day, start: next.start, duration: (next.end ?? next.start + 30) - next.start, title: '' }, link.record).busy : []);
  /** Davetin takvimdeki şimdiki hâli. Tekrarlanan toplantıda dokunulacak gün düğmede yazar. */
  const here = $derived(link ? invited(a.state, link) : null), spot = $derived(here && fmtShort(here.day)), series = $derived(!!here?.whole);
  const local = $derived(here && `${spot} · ${clock(here.meeting.start)}–${clock(here.meeting.start + here.meeting.duration)}`), own = $derived(!!here && (series || here.day !== link?.day || here.meeting.start !== link.start));
  function show() {
    if (link?.kind === 'task') a.reveal('task', link.record);
    else if (link?.kind === 'meeting') { const m = a.state.meetings[link.record]; if (m) a.show({ type: 'meeting', id: m.id, day: m.day }); }
    else if (link) a.show({ type: 'page', id: link.record, projectId: a.state.notes[link.record]?.projectId ?? null });
  }
</script>

{#if taking}
  {#key taking}<TakeForm {taking} rsvp={item.rsvp} />{/key}
{:else}
  {#if link && (now.state === 'changed' || now.state === 'off')}
    <p class="ch-change">
      {#if now.state === 'off'}<b>Kaynakta iptal edildi.</b> Kaydın duruyor.
      {:else}<span><s>{spotText(link, fmtShort)}</s></span><Icon name="arrow" /><b>{spotText(next, fmtShort)}</b>{/if}
    </p>
    {#if own}<p class="ch-hint">Takvimde: {local}{series ? `, ${REPEATS.find(([id]) => id === here!.meeting.repeat)![1].toLocaleLowerCase('tr')}` : ''}</p>{/if}
    {#if clash.length}<p class="ch-hint warn">Yeni saatte: {clash.join(', ')}</p>{/if}
  {/if}
  <div class="ch-tools">
    {#if link && now.state === 'changed'}
      <button type="button" class="ch-act" onclick={() => a.run(updateOf(a.state, item, link, true))}><Icon name="refresh" />{series ? `Yalnız ${spot} gününü güncelle` : 'Güncelle'}</button>
      {#if series}<button type="button" class="ch-ghost" onclick={() => a.run(updateOf(a.state, item, link, false))}>Bütün seriyi güncelle</button>{/if}
      <button type="button" class="ch-ghost" onclick={() => a.run({ type: 'chat.keep', ref: item.ref, version: item.version, source: next })}>Mevcut {link.kind === 'meeting' ? 'saati' : 'tarihi'} koru</button>
    {:else if link && now.state === 'off'}
      <button type="button" class="ch-act" onclick={() => a.run(dropOf(a.state, item, link, true))}><Icon name="trash" />{series ? `Yalnız ${spot} gününü kaldır` : 'Takvimden kaldır'}</button>
      {#if series}<button type="button" class="ch-ghost" onclick={() => a.run(dropOf(a.state, item, link, false))}>Bütün seriyi kaldır</button>{/if}
      <button type="button" class="ch-ghost" onclick={() => a.run({ type: 'chat.keep', ref: item.ref, version: item.version, source: null })}>Kaydım kalsın</button>
    {:else if link && now.state === 'kept'}
      <span class="ch-ok"><Icon name="check" />{VERBS[link.kind].taken}</span>
      {#if link.kind === 'meeting' && item.rsvp}<span class="ch-dim">Katılım yanıtı bekleniyor</span>{/if}
      <button type="button" class="ch-ghost" onclick={show}>Göster</button>
    {:else}
      <button type="button" class="ch-act" onclick={() => desk.take(item, kind, at)}><Icon name={verb.icon} />{verb.take}</button>
      <button type="button" class="ch-ghost" onclick={() => desk.put(item, 'skipped')}>Geç</button>
      {#if full}
        {#if item.kind === 'task'}<button type="button" class="ch-ghost" onclick={() => desk.put(item, 'solved')}>Çözüldü</button>{/if}
        {#each others as k (k)}<button type="button" class="ch-ghost" onclick={() => desk.take(item, k, at)}>{VERBS[k].take}</button>{/each}
      {/if}
    {/if}
    {#if full}<button type="button" class="ch-ghost" aria-pressed={item.followed} title="Takip edilen konu, sessizleşse de özette kalır" onclick={() => desk.follow(item.room, item.topic, !item.followed)}>{item.followed ? 'Takibi bırak' : 'Takip et'}</button>{/if}
    {@render children?.()}
  </div>
{/if}
