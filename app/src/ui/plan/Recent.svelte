<script lang="ts">
  import { ago, briefly } from '../../core/dates.ts';
  import { activeProjects } from '../../core/model.ts';
  import { nextTask } from '../../core/plan.ts';
  import { projectStatus } from '../../core/status.ts';
  import { a } from '../lib/app.svelte.ts';
  import { openMenu, projectMenu } from '../lib/menus.ts';
  import Icon from '../parts/Icon.svelte';
  import StatusText from '../parts/StatusText.svelte';
  const SHOWN = 8;
  const cards = $derived.by(() => {
    const all = activeProjects(a.state).map((project) => {
      const status = projectStatus(a.state, project.id, a.now);
      // Hiç iz yoksa boş bir kart yerine sıradaki iş gösterilir.
      return { project, status, next: status.source === 'none' ? nextTask(a.state, project.id, a.today) : undefined };
    });
    if (all.length <= SHOWN) return all;
    // Çok proje varsa en son dokunulanlar görünür, yerleri yine kullanıcının sırasındadır.
    const recent = new Set([...all].sort((x, y) => (y.status.at ?? 0) - (x.status.at ?? 0)).slice(0, SHOWN));
    return all.filter((x) => recent.has(x));
  });
</script>

{#if cards.length}
  <div class="shelf">
    <div class="pair"><h2>Kaldığın yer</h2><button type="button" class="link" onclick={() => a.go('projects')}>Tüm projeler <Icon name="arrow" /></button></div>
    <div class="cards">
      {#each cards as { project, status, next } (project.id)}
        <!-- Kart iki satırdır, uzun cümlenin tamamı üzerine gelince ve projenin sayfasında okunur. -->
        <button
          type="button" class="recent" style:--pc={project.color} title={next ? `Sırada: ${next.title}` : status.text} onclick={() => a.go('projects', project.id)}
          oncontextmenu={(e) => openMenu(e, project.name, projectMenu(project))}>
          <Icon name={project.icon} /><b>{project.name}</b>
          <span class={['time', { warn: status.stale }]} title={status.at === null ? undefined : ago(status.at, a.now)}>{status.at === null ? 'Yeni' : briefly(status.at, a.now)}</span>
          <span class="summary">{#if next}Sırada → {next.title}{:else}<StatusText {status} />{/if}</span>
        </button>
      {/each}
    </div>
  </div>
{/if}
