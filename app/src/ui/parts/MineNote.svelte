<script lang="ts">
  import { team } from '../gitlab/team.svelte.ts';
  import Icon from './Icon.svelte';
  /** GitLab bilgisinin neden eski ya da eksik olduğu. */
  let { text }: { text: string } = $props();
</script>

{#if text}<p class="mynote" role="status"><Icon name="bell" /><span>{text}</span>{#if team.status.problem}<button type="button" class="link" onclick={() => team.refresh()}>Yeniden dene</button>{/if}</p>{/if}
