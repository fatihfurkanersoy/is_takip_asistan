<script lang="ts">
  import { activeProjects, byPos } from '../../core/model.ts';
  import { a } from '../lib/app.svelte.ts';
  import Icon from '../parts/Icon.svelte';
  import Tile from './Tile.svelte';
  const projects = $derived(activeProjects(a.state));
  const shelved = $derived(Object.values(a.state.projects).filter((p) => p.archivedAt).sort(byPos));
  let showShelved = $state(false);
</script>

<div class="pair wrap">
  <h1>Projeler</h1>
  <div class="row extras"><span class="muted">{projects.length} proje</span><button type="button" class="ghost" onclick={() => a.show({ type: 'project', id: null })}><Icon name="plus" />Proje ekle</button></div>
</div>
<div class="board">
  {#each projects as p (p.id)}
    <Tile project={p} />
  {:else}
    <div class="panel empty"><Icon name="layers" />Henüz proje yok. İlk projeni ekleyince son durumu burada görünür.</div>
  {/each}
</div>
{#if shelved.length}
  <div class="panel spaced">
    <button type="button" class="link shelfbtn" aria-expanded={showShelved} onclick={() => (showShelved = !showShelved)}>
      <Icon name="box" />Raftakiler ({shelved.length}) <Icon name={showShelved ? 'down' : 'right'} />
    </button>
    {#if showShelved}
      <div>
        {#each shelved as p (p.id)}
          <div class="entry" style:--pc={p.color}>
            <i class="dot"></i><button type="button" class="namebtn flex" onclick={() => a.go('projects', p.id)}>{p.name}</button>
            <button type="button" class="mini" onclick={() => a.run({ type: 'project.archive', id: p.id, archived: false })}><Icon name="undo" />Raftan indir</button>
          </div>
        {/each}
      </div>
    {/if}
  </div>
{/if}
