<script lang="ts">
  // İlk kurulum: GitLab, lokal AI, projeler ve GitLab bağlandıysa geçmiş süreler. Planım’ın yerinde durur, menüdeki öbür ekranlar açıktır.
  // Hangi adımda kalındığı saklanır. Bitince ya da geçilince bir daha açılmaz.
  import { tick, untrack } from 'svelte';
  import type { SetupStep } from '../../core/protocol.ts';
  import { a } from '../lib/app.svelte.ts';
  import { api } from '../lib/bridge.ts';
  import Icon from '../parts/Icon.svelte';
  import AiForm from '../settings/AiForm.svelte';
  import GitLabForm from '../settings/GitLabForm.svelte';
  import Row from '../settings/Row.svelte';
  import LabelProjects from './LabelProjects.svelte';
  import PastTimes from './PastTimes.svelte';
  let { step: kept }: { step: SetupStep } = $props();

  const id = $props.id();
  const git = $derived(a.settings.gitlab.on && a.status.gitlab.ready), ai = $derived(a.settings.ai.on && a.status.ai.ready);
  const steps: { step: SetupStep; name: string; done: boolean }[] = $derived([
    { step: 'gitlab', name: 'GitLab bağlantısı', done: git },
    { step: 'ai', name: 'Lokal AI bağlantısı', done: ai },
    { step: 'projects', name: 'Projeler', done: Object.keys(a.state.projects).length > 0 },
    ...(a.settings.gitlab.on ? [{ step: 'times' as const, name: 'Geçmiş süreler', done: Object.values(a.state.workEntries).some((e) => e.source) }] : []),
  ]);
  /** Bağlantı bu arada kesildiyse kaldığı adım artık listede olmayabilir. */
  const step = $derived(steps.some((x) => x.step === kept) ? kept : 'projects');
  const at = $derived(steps.findIndex((x) => x.step === step)), last = $derived(at === steps.length - 1);

  /** Verilen adımın ardındakine geçer, sonuncudan sonra kurulum biter. Bağlantı uzun sürerken kullanıcı başka adıma geçtiyse orada kalır. */
  const next = (from: SetupStep) => { if (step === from && a.setup) a.toSetup(steps[steps.findIndex((x) => x.step === from) + 1]?.step ?? null); };

  function skipTimes() {
    next('times');
    a.say('Bu GitLab sürümü geçmiş süreleri vermiyor, o adım atlandı.');
  }

  // Basılan düğme adımla birlikte gider, odak yeni adımın başlığına geçer.
  let heading = $state<HTMLElement>(), before: SetupStep = untrack(() => step);
  $effect(() => {
    if (step === before) return;
    before = step;
    void tick().then(() => heading?.focus({ preventScroll: true }));
  });
</script>

{#snippet onward(done: boolean, plain = false)}
  <button type="button" class={done && !plain ? 'solid' : 'ghost'} onclick={() => next(step)}>{done ? (last ? 'Bitir' : 'Devam') : last ? 'Atla ve bitir' : 'Bu adımı atla'}</button>
{/snippet}

<div class="pair wrap setuphead">
  <div>
    <h1>Asistan’ı hazırlayalım</h1>
    <p class="small">İstemediğin adımı atla, hepsini sonra Ayarlar’dan da yapabilirsin.</p>
  </div>
  <div class="row wrap">
    <button type="button" class="ghost" onclick={() => api.demo(true)}>Örnek verilerle gez</button>
    <button type="button" class="ghost" onclick={() => a.toSetup(null)}>Kurulumu geç</button>
  </div>
</div>
<div class="promptgrid">
  <nav class="panel promptnav setupnav" aria-label="Kurulum adımları">
    {#each steps as x, i (x.step)}
      <button type="button" aria-current={x.step === step ? 'step' : undefined} onclick={() => a.toSetup(x.step)}>
        <span class="stepno" data-done={x.done || undefined} aria-hidden="true">{#if x.done}<Icon name="check" />{:else}{i + 1}{/if}</span>{x.name}{#if x.done}<span class="sr">, tamam</span>{/if}
      </button>
    {/each}
  </nav>
  <section class="panel spaced setupbody" aria-labelledby="{id}-ad">
    <div class="pair"><h2 id="{id}-ad" tabindex="-1" bind:this={heading}>{steps[at]?.name}</h2>{#if step === 'gitlab'}<span class="count">Yalnız okur</span>{/if}</div>
    {#if step === 'gitlab'}
      {#if git}
        <Row title={a.settings.gitlab.project} warn={!!a.status.gitlab.problem} hint={a.status.gitlab.problem ?? 'Bağlı. Sana atanan işler Planım’da öneri olarak çıkar.'} />
      {:else}<GitLabForm onconnect={() => next('gitlab')} />{/if}
      <div class="row wrap setupfoot">{@render onward(git)}</div>
    {:else if step === 'ai'}
      {#if ai}
        <Row title={a.settings.ai.model} warn={!!a.status.ai.problem} hint={a.status.ai.problem ?? 'Bağlı. Neyin açık olacağı Ayarlar’daki Yapay zekâ sayfasında.'} />
      {:else}<AiForm onconnect={() => next('ai')} />{/if}
      <div class="row wrap setupfoot">{@render onward(ai)}</div>
    {:else if step === 'projects'}
      <LabelProjects onadd={() => next('projects')}>{@render onward(steps[at]?.done ?? false, true)}</LabelProjects>
    {:else}
      <PastTimes ontake={() => next('times')} onmissing={skipTimes}>{@render onward(steps[at]?.done ?? false, true)}</PastTimes>
    {/if}
  </section>
</div>
