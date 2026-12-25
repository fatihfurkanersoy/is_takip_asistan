<script lang="ts">
  import type { IssueLink, WorkLink } from '../../core/model.ts';
  import { openLink } from '../lib/menus.ts';
  import Icon from './Icon.svelte';
  /** Günlük satırının bağında işin durumu yoktur. */
  let { link, plain = false }: { link: WorkLink & Partial<Pick<IssueLink, 'state'>>; /** Simgesiz, yanındaki yazının renginde. */ plain?: boolean } = $props();
</script>

<button
  type="button" class={['issue', { plain, closed: link.state === 'closed' }]} aria-label="GitLab işi #{link.iid}{link.state === 'closed' ? ', kapandı' : ''}" title="{link.project}#{link.iid} · GitLab’da aç"
  onclick={() => openLink(link.url)}>{#if !plain}<Icon name="git" />{/if}#{link.iid}</button>
