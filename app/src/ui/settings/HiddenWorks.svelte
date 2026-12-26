<script lang="ts">
  // Günlükten gizlenen çalışmalar. GitLab’daki süreleri durur, günlüğün hiçbir toplamına girmezler. Yalnız buradan görünür ve geri konurlar.
  import { fmtDay, yearOf } from '../../core/dates.ts';
  import { shortSpan, sumOf, workProject } from '../../core/work.ts';
  import { a } from '../lib/app.svelte.ts';
  import Icon from '../parts/Icon.svelte';
  import IssueChip from '../parts/IssueChip.svelte';
  const list = $derived(Object.values(a.state.hiddenWorks).sort((x, y) => y.day.localeCompare(x.day) || x.pos - y.pos));
  const days = $derived([...Map.groupBy(list, (e) => e.day)]);
</script>

{#if list.length}
  <p class="small muted">{list.length} kayıt, toplam {shortSpan(sumOf(list))}. GitLab’daki süreleri duruyor. Günlükte, istatistiklerde ve dışa aktarmada görünmezler.</p>
  {#each days as [day, entries] (day)}
    <section class="hiddenday">
      <h3>{fmtDay(day)} {yearOf(day)}</h3>
      {#each entries as e (e.id)}
        <div class="hiddenrow">
          <b class="hiddenspan">{e.minutes === null ? '' : shortSpan(e.minutes)}</b><span class="flex">{e.title}</span>
          {#if e.link}<IssueChip link={e.link} plain />{/if}<span class="small muted">{workProject(a.state, e) ?? ''}</span>
          <button type="button" class="ghost" aria-label="Günlüğe geri koy, {e.title}" onclick={() => a.run({ type: 'work.unhide', id: e.id })}><Icon name="undo" />Geri koy</button>
        </div>
      {/each}
    </section>
  {/each}
{:else}<p class="small muted">Gizlenmiş çalışma yok. GitLab’da kaydı olan bir satırı günlükten silmek istediğinde gizleyebilirsin, burada durur.</p>{/if}
