<script lang="ts">
  import { untrack } from 'svelte';
  import { a, colorOf } from './lib/app.svelte.ts';
  import Calendar from './calendar/Calendar.svelte';
  import Chat from './chat/Chat.svelte';
  import Dock from './dialogs/Dock.svelte';
  import GitLab from './gitlab/GitLab.svelte';
  import { team } from './gitlab/team.svelte.ts';
  import History from './history/History.svelte';
  import { api } from './lib/bridge.ts';
  import { closeLogging } from './lib/logging.ts';
  import { wear } from './lib/look.svelte.ts';
  import Mast from './parts/Mast.svelte';
  import Menu from './parts/Menu.svelte';
  import Notice from './parts/Notice.svelte';
  import Today from './plan/Today.svelte';
  import Board from './projects/Board.svelte';
  import ProjectView from './projects/ProjectView.svelte';
  import Settings from './settings/Settings.svelte';
  import Setup from './setup/Setup.svelte';
  import WorkLog from './worklog/WorkLog.svelte';
  const project = $derived(a.nav === 'projects' ? a.project(a.projectId) : undefined);
  let scroller = $state<HTMLElement>();
  function shortcut(event: KeyboardEvent) {
    if (event.defaultPrevented || !a.ready) return;
    const { key, shiftKey } = event, ctrl = event.ctrlKey || event.metaKey, k = key.toLocaleLowerCase('en');
    // Formun düğmelerindeyken de sayı ve harfler ekran değiştirmez.
    const typing = (event.target as HTMLElement).closest?.('input,textarea,select,form');
    const run = () => {
      if (ctrl && !event.altKey) {
        if (k === 'k') return a.show({ type: 'search' });
        if (k === 'n') return a.add();
        // Tek başına duran seçicide geri alınacak yazı yoktur: günlükte molayı seçince de Ctrl Z çalışır.
        if (typing && !(event.target as HTMLElement).matches('select:not(form *)')) return false;
        if (k === 'y' || (k === 'z' && shiftKey)) return void a.redo();
        return k === 'z' ? void a.undo() : false;
      }
      if (key === 'Escape') {
        if (a.nav === 'worklog' && !a.dialog && (a.log.exporting || a.log.stats || a.log.review)) return a.leaveLog();
        if (a.nav === 'settings' && !a.dialog && a.aiPage) return void (a.aiPage = a.aiPage === 'home' || !a.settings.ai.on ? null : 'home');
        if (a.nav === 'settings' && !a.dialog && a.gitlabPage) return void (a.gitlabPage = null);
        return a.dialog ? a.close() : a.logging ? closeLogging() : a.entry ? void (a.entry = null) : a.zoom && a.nav === 'today' ? a.leaveZoom() : false;
      }
      if (typing || ctrl || event.altKey) return false;
      if (k === 'n') return a.add();
      if (k === '/') return a.show({ type: 'search' });
      if (k === 'b') return a.nav === 'worklog' ? a.setLog(a.log.stats ? { stats: { span: a.log.stats.span === 'range' ? 'days' : a.log.stats.span, at: null } } : { at: null, more: 0 }) : a.nav === 'gitlab' ? team.home() : void (a.picked = null);
      const nav = ({ 1: 'today', 2: 'projects', 3: 'calendar', 4: 'worklog', 5: 'gitlab', 6: 'chat' } as const)[key as '1'];
      if (nav) return a.go(nav);
      const step = { ArrowLeft: -1, ArrowRight: 1 }[key];
      if (step && a.nav === 'worklog') return a.log.exporting ? false : a.shiftLog(step as -1 | 1);
      // Ekip çizelgesi kendi haftasını değiştirir, Planım’ın seçili günü yerinde kalır.
      if (step && a.nav === 'gitlab') return team.shift(step);
      return step && a.nav !== 'projects' && a.nav !== 'chat' && !(a.setup && a.nav === 'today') ? a.shiftDay(step) : false;
    };
    if (run() !== false) event.preventDefault();
  }
  $effect(() => { const { settings } = a; if (a.ready) untrack(() => wear(settings)); });
  // GitLab işleri sekmesi açılmadan da bilinir: Planım ve Takvim aynı bilgiyi gösterir.
  $effect(() => { if (a.ready) untrack(() => void team.enter()); });
  $effect(() => {
    void [a.projectId, a.zoom, a.aiPage, a.gitlabPage, a.setup];
    // GitLab sekmesi ve Chat kaldığı yerden sürer, yerlerini kendileri bulur.
    if (a.nav !== 'gitlab' && a.nav !== 'chat') scroller?.scrollTo(0, 0);
  });
</script>

<svelte:window onkeydown={shortcut} />

<!-- Açık tonlar app.css içinde vurgudan türetilir. Odak, işin projesinin rengindedir. -->
<div class="iz" style:--steel={a.settings.accent} style:--focus={a.focus && colorOf(a.focus.projectId)}>
  {#if a.ready}
    <div class="shell">
      <Mast />
      {#if a.demo}
        <div class="demobar" role="note">Örnek verilerle geziyorsun, kendi kayıtların ayrı duruyor.<button type="button" onclick={() => api.demo(false)}>Kendi kayıtlarıma dön</button></div>
      {/if}
      <main class="scroll" bind:this={scroller}>
        <Dock />
        <!-- Projenin içi projenin renginde, üst çubuk ve Planım vurgu renginde. -->
        <div class={['page', { inproject: project, widest: a.nav === 'gitlab' || a.nav === 'chat' }]} style:--steel={project?.color}>
          {#if a.nav === 'calendar'}<Calendar />
          {:else if a.nav === 'worklog'}<WorkLog />
          {:else if a.nav === 'gitlab'}<GitLab />
          {:else if a.nav === 'chat'}<Chat />
          {:else if a.nav === 'history'}<History />
          {:else if a.nav === 'settings'}<Settings />
          {:else if project}{#key project.id}<ProjectView {project} />{/key}
          {:else if a.nav === 'projects'}<Board />
          {:else if a.setup}<Setup step={a.setup} />
          {:else}<Today />{/if}
        </div>
      </main>
    </div>
    <Notice />
    <Menu />
  {/if}
</div>
