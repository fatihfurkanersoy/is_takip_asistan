<script lang="ts">
  import { onMount } from 'svelte';
  import { fmtDay } from '../../core/dates.ts';
  import { search, type Hit, type HitKind } from '../../core/search.ts';
  import { fold } from '../../core/text.ts';
  import type { IconName } from '../design/cizim.ts';
  import { a, colorOf, nameOf } from '../lib/app.svelte.ts';
  import Icon from '../parts/Icon.svelte';

  type Action = { icon: IconName; title: string; words?: string; run: () => void };
  const ACTIONS: Action[] = [
    { icon: 'plus', title: 'Görev ekle', words: 'yeni iş', run: () => a.add('task') },
    { icon: 'calendar', title: 'Toplantı ekle', words: 'yeni takvim', run: () => a.add('meeting') },
    { icon: 'wait', title: 'Bekleyen ekle', words: 'yeni yanıt', run: () => a.add('wait') },
    { icon: 'layers', title: 'Proje ekle', words: 'yeni', run: () => a.show({ type: 'project', id: null }) },
    { icon: 'sun', title: 'Planım', words: 'bugün hafta', run: () => { a.go('today'); a.picked = null; } },
    { icon: 'calendar', title: 'Takvim', run: () => a.go('calendar') },
    { icon: 'book', title: 'Çalışma Günlüğü', words: 'mesai süre obsidian dışa aktar istatistik', run: () => a.go('worklog') },
    { icon: 'git', title: 'GitLab', words: 'ekip planı tüm işler bana özel issue', run: () => a.go('gitlab') },
    { icon: 'chat', title: 'Chat', words: 'rocket mesaj sohbet kanal gün özeti yazışma', run: () => a.go('chat') },
    { icon: 'history', title: 'Geçmiş', words: 'önceki hâl geri dön', run: () => a.go('history') },
    { icon: 'gear', title: 'Ayarlar', words: 'yazı boyutu font tema renk bildirim gitlab yapay zeka yedek', run: () => a.go('settings') },
  ];
  let query = $state('');
  let active = $state(0);
  let input: HTMLInputElement;
  let list = $state<HTMLElement>();
  onMount(() => input.focus({ preventScroll: true }));

  const hide = $derived<HitKind[]>([...(a.settings.waits ? [] : ['wait'] as const), ...(a.settings.chat ? [] : ['message'] as const)]);
  const hits = $derived(search(a.state, query, a.today, { limit: 7, hide }));
  const actions = $derived.by((): Action[] => {
    const q = fold(query.trim());
    if (q.length < 2) return [];
    const found = ACTIONS.filter((x) => (x.icon !== 'wait' || a.settings.waits) && (fold(`${x.title} ${x.words ?? ''}`).split(' ').some((w) => w.startsWith(q)) || fold(x.title).startsWith(q))).slice(0, 3);
    return [...found, { icon: 'plus', title: `“${query.trim()}” ekle`, run: () => a.add('task', { title: query.trim() }) }];
  });
  const total = $derived(hits.length + actions.length);
  const KIND = { project: 'Proje', task: '', wait: 'Bekleyen', meeting: '', note: 'Not', message: 'Mesaj' };
  const side = (h: Hit) => ((h.kind === 'meeting' || h.kind === 'note') && h.day ? fmtDay(h.day) : h.kind === 'project' || !h.projectId ? KIND[h.kind] : nameOf(h.projectId));

  function open(h: Hit) {
    if (h.kind === 'meeting') return a.show({ type: 'meeting', id: h.id, day: h.day! });
    if (h.kind === 'note') return a.openNote(a.state.notes[h.id]!);
    a.close();
    if (h.kind === 'project') a.go('projects', h.id);
    else a.reveal(h.kind, h.id);
  }
  function choose(i: number) {
    const h = hits[i];
    if (h) return open(h);
    a.close();
    actions[i - hits.length]?.run();
  }
  function key(event: KeyboardEvent) {
    const step = { ArrowDown: 1, ArrowUp: -1 }[event.key];
    if (event.key === 'Enter') choose(active);
    else if (step && total) active = (active + step + total) % total;
    else return;
    event.preventDefault();
    list?.querySelector('#sonuc-' + active)?.scrollIntoView({ block: 'nearest' });
  }
</script>

<div class="panel spaced">
  <div class="row">
    <input
      bind:this={input} bind:value={query} class="field flex" aria-label="Ara" placeholder="Proje, görev ya da toplantı ara…" autocomplete="off" role="combobox"
      aria-expanded="true" aria-controls="sonuclar" aria-activedescendant="sonuc-{active}" oninput={() => (active = 0)} onkeydown={key}>
    <button type="button" class="icon" aria-label="Kapat" onclick={() => a.close()}><Icon name="x" /></button>
  </div>
  <div id="sonuclar" role="listbox" aria-label="Sonuçlar" bind:this={list}>
    {#each hits as h, i (h.kind + h.id)}
      <button
        type="button" class={['entry', { active: i === active }]} id="sonuc-{i}" role="option" aria-selected={i === active} tabindex="-1"
        style:--pc={colorOf(h.projectId)} onpointermove={() => (active = i)} onclick={() => open(h)}>
        {#if h.kind === 'meeting'}<Icon name="calendar" />{:else if h.kind === 'wait'}<Icon name="wait" />{:else if h.kind === 'note'}<Icon name="list" />{:else if h.kind === 'message'}<Icon name="chat" />{:else}<i class="dot"></i>{/if}
        <span class={['flex ell', { cross: h.done }]}>{h.title}</span><span class="small muted">{side(h)}</span>
      </button>
    {:else}
      <div class="stub">Sonuç bulunamadı.</div>
    {/each}
    {#each actions as x, k (x.title)}
      <button
        type="button" class={['entry', { active: hits.length + k === active }]} id="sonuc-{hits.length + k}" role="option"
        aria-selected={hits.length + k === active} tabindex="-1" onpointermove={() => (active = hits.length + k)} onclick={() => choose(hits.length + k)}>
        <Icon name={x.icon} /><span class="flex ell">{x.title}</span>
      </button>
    {/each}
  </div>
</div>
