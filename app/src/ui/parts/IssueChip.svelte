<script lang="ts">
  import type { IssueLink, WorkLink } from '../../core/model.ts';
  import { openLink } from '../lib/menus.ts';
  import Icon from './Icon.svelte';
  /** Günlük satırının bağında işin durumu yoktur. */
  let { link }: { link: WorkLink & Partial<Pick<IssueLink, 'state'>> } = $props();
</script>

<button
  type="button" class={['issue', { closed: link.state === 'closed' }]} aria-label="GitLab işi #{link.iid}{link.state === 'closed' ? ', kapandı' : ''}" title="{link.project}#{link.iid} · GitLab’da aç"
  onclick={() => openLink(link.url)}><Icon name="git" />#{link.iid}</button>
