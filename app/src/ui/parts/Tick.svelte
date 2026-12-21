<script lang="ts">
  import Icon from './Icon.svelte';
  let { done, name, onclick }: { done: boolean; name: string; onclick: () => void } = $props();
</script>

<button
  type="button" class={['tick', { yes: done }]} aria-label="{done ? 'Yeniden aç' : 'Tamamla'}, {name}" aria-pressed={done} {onclick}>
  <span class="circle">{#if done}<Icon name="check" />{/if}</span>
</button>
