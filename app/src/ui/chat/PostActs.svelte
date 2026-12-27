<script lang="ts">
  // Yapay zekânın seçmediği bir mesajın düğmeleri: göreve ya da nota alınır, konusu takip edilir.
  import type { Snippet } from 'svelte';
  import type { Takeable } from '../../core/chat/take.ts';
  import type { TopicChoice } from '../../core/chat/types.ts';
  import { linkState } from '../../core/chat/view.ts';
  import { a } from '../lib/app.svelte.ts';
  import Icon from '../parts/Icon.svelte';
  import { desk } from './chat.svelte.ts';
  import { VERBS } from './said.ts';
  import TakeForm from './TakeForm.svelte';
  let { own, room, topic, choice, at, quiet = false, children }: {
    own: Takeable; room: string; topic: string; choice: TopicChoice; at: string;
    /** Sonuç satırında düğmeler yazı gibi sade durur. */
    quiet?: boolean; children?: Snippet;
  } = $props();
  const taking = $derived(desk.taking?.at === at ? desk.taking : null), now = $derived(linkState(a.state, own)), link = $derived(now.state === 'none' || now.state === 'lost' ? null : now.link);
  const put = $derived(choice.state === 'skipped' || choice.state === 'solved' || choice.state === 'kept');
</script>

{#if taking}
  {#key taking}<TakeForm {taking} />{/key}
{:else}
  <div class="ch-tools">
    {@render children?.()}
    {#if link}<span class="ch-ok"><Icon name="check" />{VERBS[link.kind].taken}</span>
    {:else}
      <button type="button" class={quiet ? 'ch-ghost' : 'ch-act'} onclick={() => desk.take(own, 'task', at)}>{#if !quiet}<Icon name="plus" />{/if}Planım’a al</button>
      <button type="button" class="ch-ghost" onclick={() => desk.take(own, 'note', at)}>Notlara al</button>
    {/if}
    {#if put}<button type="button" class="ch-ghost" onclick={() => desk.follow(room, topic, false)}>Özete geri al</button>
    {:else}<button type="button" class="ch-ghost" aria-pressed={choice.state === 'followed'} onclick={() => desk.follow(room, topic, choice.state !== 'followed')}>{choice.state === 'followed' ? 'Takibi bırak' : 'Takip et'}</button>{/if}
  </div>
{/if}
