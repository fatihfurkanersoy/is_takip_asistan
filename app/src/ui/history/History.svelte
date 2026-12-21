<script lang="ts">
  import { untrack } from 'svelte';
  import { addDays, clock, dayAt, dayName, fmtDay, instant, minutesAt } from '../../core/dates.ts';
  import type { HistoryEntry } from '../../core/protocol.ts';
  import { a } from '../lib/app.svelte.ts';
  import { api } from '../lib/bridge.ts';
  import Icon from '../parts/Icon.svelte';

  const PAGE = 60;
  let list = $state.raw<HistoryEntry[]>([]);
  let more = $state(false);
  let jumps = $state.raw<{ label: string; entry: HistoryEntry }[]>([]);
  const days = $derived([...Map.groupBy(list, (e) => dayAt(e.at))]);

  async function load(before?: number) {
    const page = await api.history({ ...(before && { before }), limit: PAGE });
    more = page.length === PAGE;
    list = before ? [...list, ...page] : page;
  }
  async function findJumps() {
    const wanted = [['Bugünün başına dön', instant(a.today) - 1], ['Bir hafta önceye dön', instant(addDays(a.today, -7), a.minutes)]] as const;
    const found = await Promise.all(wanted.map(async ([label, until]) => ({ label, entry: (await api.history({ until, limit: 1 }))[0]! })));
    // Aynı ana giden iki düğme gösterilmez.
    jumps = found.filter((j, i) => j.entry && j.entry.id !== list[0]?.id && found.findIndex((x) => x.entry?.id === j.entry.id) === i);
  }
  $effect(() => {
    void [a.state, a.today];
    untrack(() => void load().then(findJumps));
  });
  const PREFIX = { do: '', restore: '', undo: 'Geri alındı: ', redo: 'Yinelendi: ' };
  const { undo, redo } = $derived(a.undoInfo);
</script>

<div class="pair wrap">
  <h1>Geçmiş</h1>
  <div class="row wrap">
    {#each jumps as j (j.label)}<button type="button" class="ghost" onclick={() => a.rewind(j.entry.id)}><Icon name="history" />{j.label}</button>{/each}
    <button type="button" class="ghost" disabled={!undo} title={undo ? `${undo.text}: ${undo.about}` : undefined} onclick={() => a.undo()}><Icon name="undo" />Geri al</button>
    <button type="button" class="ghost" disabled={!redo} title={redo ? `${redo.text}: ${redo.about}` : undefined} onclick={() => a.redo()}>Yinele</button>
  </div>
</div>
{#each days as [day, entries] (day)}
  <div class="panel spaced">
    <h2>{day === a.today ? 'Bugün' : `${fmtDay(day)} ${dayName(day)}`}</h2>
    <div>
      {#each entries as e (e.id)}
        <div class="past">
          <span class="time">{clock(minutesAt(e.at))}</span>
          <span class="flex ell">{PREFIX[e.kind]}{e.text.replace(/\.$/, '')}{#if e.about}<span class="muted">&nbsp;· {e.about}</span>{/if}</span>
          {#if e.id === list[0]?.id}
            <span class="count">Şimdiki hâl</span>
          {:else}
            <button type="button" class="mini" aria-label="Buraya dön, {clock(minutesAt(e.at))} {e.text}" onclick={() => a.rewind(e.id)}>Buraya dön</button>
          {/if}
        </div>
      {/each}
    </div>
  </div>
{:else}
  <div class="panel empty"><Icon name="history" />Henüz değişiklik yok. Yaptığın her işlem burada görünür ve geri alınabilir.</div>
{/each}
{#if more}<div class="row"><button type="button" class="link" onclick={() => load(list.at(-1)!.id)}>Daha eski kayıtlar <Icon name="down" /></button></div>{/if}
