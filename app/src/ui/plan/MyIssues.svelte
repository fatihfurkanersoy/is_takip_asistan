<script lang="ts">
  // Bana atanan açık GitLab işleri. Kutu işaretliyken yalnız `@` ile anıldıklarım da ardından gelir.
  // Yalnız gösterir: listeye bakmak, süzmek ya da işi açmak görev, öneri veya süre kaydı üretmez.
  import { tick } from 'svelte';
  import { diffDays, fmtFar, fmtNear, type Day } from '../../core/dates.ts';
  import type { MyIssue } from '../../core/my-issues.ts';
  import { isLate, kindOf } from '../../core/team.ts';
  import { team } from '../gitlab/team.svelte.ts';
  import { a, colorOf, nameOf } from '../lib/app.svelte.ts';
  import { typeface } from '../lib/look.svelte.ts';
  import { openLink } from '../lib/menus.ts';
  import { mine } from '../lib/mine.svelte.ts';
  import Icon from '../parts/Icon.svelte';
  import MineNote from '../parts/MineNote.svelte';

  /** Dar pencerede sütunlar alt alta geldiğinde ilk bakışta görünenler. Geniş ekranda kartın boyuna sığan kadarı görünür. */
  const FIRST = 7;
  const rows = $derived(a.settings.tagged ? mine.all : mine.all.filter((x) => !x.mention));
  const late = $derived(rows.filter((x) => isLate(x.issue, a.today)).length);
  /** Etiketlenenlerin başladığı satır. */
  const named = $derived(rows.findIndex((x) => x.mention));
  let box = $state<HTMLElement>(), more = $state<HTMLElement>();
  let fits = $state(FIRST);
  const hidden = $derived(a.allMine ? 0 : Math.max(0, rows.length - fits));

  /** Kartın boyu listeye göre değişmez. Yarım kalan satır gösterilmez, sayılır. */
  function measure() {
    if (!box) return;
    if (getComputedStyle(box).getPropertyValue('--bound') !== '1') return void (fits = FIRST);
    const ends = [...box.querySelectorAll<HTMLElement>('.mine')].map((x) => x.offsetTop + x.offsetHeight), room = box.clientHeight + 1;
    // Hepsi sığıyorsa “iş daha” düğmesinin yeri de listenindir.
    fits = (ends.at(-1) ?? 0) <= room + (more?.offsetHeight ?? 0) ? rows.length : ends.filter((end) => end <= room).length;
  }
  $effect(() => {
    // Yazı tipi değişince kartın boyu aynı kalır, adların satır sayısı değişir.
    void [rows, a.allMine, hidden, typeface.turn];
    measure();
    if (!box) return;
    const watch = new ResizeObserver(measure);
    watch.observe(box);
    return () => watch.disconnect();
  });

  const projectOf = ({ projectId, issue }: MyIssue) => (projectId ? nameOf(projectId) : kindOf(issue.labels));
  const dayText = (due: Day | null) => (!due ? 'Tarihsiz' : due === a.today ? 'Bugün' : fmtNear(due, a.today));
  const toneOf = (due: Day | null) => (!due ? 'none' : due < a.today ? 'late' : due === a.today ? 'today' : 'later');
  function spoken(x: MyIssue) {
    const { iid, title, due } = x.issue, project = projectOf(x);
    const when = !due ? 'son tarihi yok' : due === a.today ? 'son gün bugün' : due < a.today ? `son günü ${fmtFar(due, a.today)}, ${diffDays(due, a.today)} gün gecikti` : `son gün ${fmtFar(due, a.today)}`;
    return [`#${iid} ${title}`, project, when, x.mention && 'etiketlendin'].filter(Boolean).join(' · ');
  }
  /** Klavyeyle gelinen satırda adın tamamı açılır, sığmıyorsa liste ona kadar kayar. */
  const seen = (event: FocusEvent) => { const row = event.currentTarget as HTMLElement; void tick().then(() => row.scrollIntoView({ block: 'nearest' })); };
  const left = () => { if (!a.allMine) box?.scrollTo({ top: 0 }); };
  const connect = () => { a.go('settings'); a.light('gitlab'); };
</script>

<div class={['panel mycard', { open: a.allMine }]} role="group" aria-label="Issues">
  <div class="myhead">
    <h2><Icon name="git" />Issues{#if mine.state === 'ok'}<span class="count">{rows.length}</span>{/if}</h2>
    {#if mine.state === 'ok'}
      <label class="tagged" title="Yalnız @ ile anıldığın işleri de göster"><input type="checkbox" checked={a.settings.tagged} onchange={(e) => a.set({ tagged: e.currentTarget.checked })}>Etiketlenenleri göster</label>
      {#if late}<span class="mylate">{late} geciken</span>{/if}
    {/if}
  </div>
  <MineNote text={mine.warning} />
  {#if rows.length}
    <div class="mylist" bind:this={box}>
      {#each rows as x, i (x.issue.iid)}
        {#if i === named}<h3 class={{ cut: !a.allMine && i >= fits }}>Etiketlendiklerim</h3>{/if}
        <button
          type="button" class={['mine', { cut: !a.allMine && i >= fits }]} inert={!a.allMine && i >= fits} style:--pc={colorOf(x.projectId)} data-issue={x.issue.iid} aria-label={spoken(x)} title={spoken(x)}
          onclick={() => openLink(x.issue.url)} onfocus={seen} onblur={left}>
          <span class="myno">#{x.issue.iid}</span><span class="myname">{x.issue.title}</span><span class={['myproject', { unknown: !x.projectId }]}>{projectOf(x)}</span><span class="myday" data-tone={toneOf(x.issue.due)}>{dayText(x.issue.due)}</span>
        </button>
      {/each}
    </div>
    {#if hidden || (a.allMine && rows.length > fits)}
      <button bind:this={more} type="button" class="link mymore" aria-expanded={a.allMine} onclick={() => (a.allMine = !a.allMine)}>{hidden ? `${hidden} iş daha` : 'Daha az'}<Icon name="down" /></button>
    {/if}
  {:else}
    <div class="quiet mystate">
      {#if mine.state === 'ok'}
        <p>{mine.all.length ? 'Sana atanan açık iş yok. Etiketlendiğin işler kutuyu işaretleyince görünür.' : 'Sana atanan açık iş yok.'}</p>
      {:else if mine.state === 'demo'}
        <p>Örnek verilerde GitLab bağlı değildir.</p>
      {:else if mine.state === 'off'}
        <p>GitLab bağlanınca sana atanan açık işler burada durur.</p>
        <button type="button" class="ghost" onclick={connect}>GitLab’ı bağla</button>
      {:else if mine.state === 'reading'}
        <p role="status">İşlerin okunuyor…</p>
      {:else if mine.state === 'failed'}
        <p>{team.status.problem}</p>
        <button type="button" class="ghost" onclick={() => team.refresh()}>Yeniden dene</button>
      {:else if mine.state === 'unknown'}
        <p>Bağlı hesabın kim olduğu anlaşılamadı, işlerin ayrılamıyor.</p>
      {/if}
    </div>
  {/if}
</div>
