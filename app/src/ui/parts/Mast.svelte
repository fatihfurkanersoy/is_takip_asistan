<script lang="ts">
  import { LOGO } from '../design/cizim.ts';
  import { a, type Nav } from '../lib/app.svelte.ts';
  import Bell from './Bell.svelte';
  import Icon from './Icon.svelte';
  const MENU = [['today', 'sun', 'Planım'], ['projects', 'layers', 'Projeler'], ['calendar', 'calendar', 'Takvim'], ['worklog', 'book', 'Çalışma Günlüğü'], ['gitlab', 'git', 'GitLab'], ['chat', 'chat', 'Chat']] as const;
  const current = (id: Nav) => (a.nav === id ? 'page' : undefined);
</script>

<header class="mast">
  <button type="button" class="brand" aria-label="Asistan ana sayfa" onclick={() => a.go('today')}>{@html LOGO}Asistan</button>
  <nav class="navs" aria-label="Ana menü">
    {#each MENU as [id, icon, name] (id)}
      <button type="button" aria-current={current(id)} onclick={() => a.go(id)}><Icon name={icon} />{name}</button>
    {/each}
  </nav>
  <div class="actions">
    <Bell />
    <button type="button" class="search gear" aria-label="Ayarlar" title="Ayarlar" aria-current={current('settings')} onclick={() => a.go('settings')}>
      <Icon name="gear" />
    </button>
    <button type="button" class="search" aria-label="Ara" onclick={() => a.show({ type: 'search' })}>
      <Icon name="search" /><span class="key">Ctrl K</span>
    </button>
    <button type="button" class="solid addnew" onclick={() => a.add()}><Icon name="plus" /><span>Hızlı ekle</span></button>
  </div>
</header>
