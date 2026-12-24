<script lang="ts">
  // Günlükteki metnin yazım önerisi. Onaylanınca yalnız bu satırın metni değişir: görevin adı, günü, durumu ve GitLab’daki başlık durur.
  import { untrack } from 'svelte';
  import { LIMITS } from '../../core/assist-limits.ts';
  import type { WorkEntry } from '../../core/model.ts';
  import { changedIn } from '../../core/wording.ts';
  import { Adviser, settle } from '../lib/advice.svelte.ts';
  import { a } from '../lib/app.svelte.ts';
  import Icon from '../parts/Icon.svelte';
  let { entry, basis, wait, hidden, onfix }: {
    entry: WorkEntry; basis: string; wait: number; hidden: boolean;
    /** Düzeltme kaydedilmeden hemen önce söylenir. */
    onfix: (to: string) => void;
  } = $props();

  const adviser = new Adviser();
  let pausing = $state(false), resting = $state(false), done = $state(false);
  const advice = $derived(adviser.advice), fix = $derived(resting ? null : (advice?.text ?? null)), waiting = $derived(pausing || adviser.busy);

  function ask() {
    resting = pausing = done = false;
    void adviser.ask({ place: 'review', text: entry.title, projectId: entry.projectId, want: 'text', asked: true });
  }
  function stop() {
    adviser.cancel();
    resting = true;
  }
  let first = true;
  $effect(() => {
    void [basis, adviser.ground];
    const timer = setTimeout(ask, untrack(() => (first ? wait : LIMITS.quiet)));
    first = false;
    pausing = true;
    return () => {
      clearTimeout(timer);
      pausing = false;
      adviser.drop(true);
    };
  });
  async function apply(to: string) {
    const { id } = advice!;
    onfix(to);
    if (!(await a.run({ type: 'work.edit', id: entry.id, title: to }))) return;
    settle(id, 'applied', entry.id);
    done = true;
  }
  function dismiss() {
    settle(advice!.id, 'skipped');
    resting = true;
  }
</script>

<div class="reviewpane" {hidden}>
  {#if fix && !done}
    <p class="reviewline">Yazım önerisi</p>
    <dl class="fixpair">
      <dt>Önceki</dt><dd class="before">{entry.title}</dd>
      <dt>Önerilen</dt><dd>{#each changedIn(entry.title, fix) as part, i (i)}{i ? ' ' : ''}{#if part.changed}<mark>{part.text}</mark>{:else}{part.text}{/if}{/each}</dd>
    </dl>
    <p class="reviewabout">Yalnızca günlükteki metin değişir.</p>
    <div class="row wrap reviewacts">
      <button type="button" class="solid" onclick={() => apply(fix)}><Icon name="check" />Uygula</button>
      <button type="button" class="link" onclick={dismiss}>Vazgeç</button>
    </div>
  {:else}
    <p class="reviewline">Yazım önerisi</p>
    <p class="reviewtext">{entry.title}</p>
    <div class="reviewwhy" role="status">
      {#if waiting}<span>Öneri aranıyor…</span><button type="button" class="link" onclick={stop}><Icon name="x" />İptal et</button>
      {:else if done}Metin düzeltildi.
      {:else if advice?.problem}{advice.problem}
      {:else if advice && !resting}Düzeltilecek bir şey bulunamadı.{/if}
    </div>
    {#if !waiting && (resting || advice?.problem)}<div class="row reviewacts"><button type="button" class="link" onclick={ask}><Icon name="refresh" />{resting ? 'Öneri iste' : 'Yeniden dene'}</button></div>{/if}
  {/if}
</div>
