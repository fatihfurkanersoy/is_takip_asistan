<script lang="ts">
  // Görevin işi ile aynı adı taşıyan öbür işler, yan yana. Seçim yalnız bu görevi etkiler: başlığı, kardeş görevler ve yazılmış süreler durur.
  import type { IssueLink, Task } from '../../core/model.ts';
  import { labelName } from '../../core/match.ts';
  import { a } from '../lib/app.svelte.ts';
  import Icon from './Icon.svelte';
  import IssueChip from './IssueChip.svelte';
  let { task }: { task: Pick<Task, 'id' | 'title'> } = $props();
  const found = $derived(a.rival === task.id ? a.rivals.get(task.id) : undefined);
  const tags = (link: IssueLink) => (link.labels ?? []).map(labelName).join(' · ');
  const pick = (offer: string | null) => void a.run({ type: 'task.match', id: task.id, offer }).then((r) => { if (r) a.rival = null; });
</script>

{#if found}
  {const { link, issues } = $derived(found)}
  <div class="rival" role="group" aria-label="Eşleşen GitLab işleri, {task.title}">
    {#if link}<p><IssueChip {link} plain /><span class="ell" title={link.title}>{link.title ?? ''}</span><b>Şimdiki iş</b></p>{/if}
    {#each issues as x (x.id)}
      <p>
        <IssueChip link={x.link} plain /><span class="ell" title={x.link.title}>{x.link.title ?? x.title}</span>
        {#if !link && tags(x.link)}<small class="ell">{tags(x.link)}</small>{/if}
        <button type="button" class="yes" aria-label="#{x.link.iid} işine bağla, {task.title}" onclick={() => pick(x.id)}>{link ? `#${x.link.iid} işine bağla` : 'Bağla'}</button>
      </p>
    {/each}
    <div class="rivalfoot">
      {#if link}<small class="ell"><Icon name="check" />Aynı etiketler: {tags(link)}</small>{/if}
      <button type="button" class="link" onclick={() => pick(null)}>{link ? `#${link.iid} kalsın` : 'Hiçbiri'}</button>
    </div>
  </div>
{/if}
