<script lang="ts">
  // Bulunan GitLab işleri alt alta, adları kesilmeden: birbirine benzeyen iki iş ayırt edilebilsin.
  import { DONE_NAMES, TIE_NAMES, type PoolIssue } from '../../core/match.ts';
  import { peopleOf, titleOf } from '../lib/advice.svelte.ts';
  import Icon from './Icon.svelte';
  let { issues, onpick }: { issues: PoolIssue[]; onpick: (issue: PoolIssue) => void } = $props();
  const about = (i: PoolIssue) => [i.done && DONE_NAMES[i.done], peopleOf(i), TIE_NAMES[i.tie]].filter(Boolean).join(' · ');
</script>

{#each issues as i (i.link.url)}
  <div class="seekrow">
    <Icon name="git" />
    <p><b>#{i.iid}</b> {titleOf(i)}<span class="small muted">{about(i)}</span></p>
    <button type="button" class="accept" aria-label="Bağla, #{i.iid} {titleOf(i)}" onclick={() => onpick(i)}><Icon name="link" />Bağla</button>
  </div>
{/each}
