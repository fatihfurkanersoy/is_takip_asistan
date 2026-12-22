<script lang="ts">
  import Icon from './Icon.svelte';
  let { done, name, label = done ? 'Yeniden aç' : 'Tamamla', onclick }: { done: boolean; name: string; label?: string; onclick: () => void } = $props();
</script>

<button
  type="button" class={['tick', { yes: done }]} aria-label="{label}, {name}" aria-pressed={done} {onclick}>
  <span class="circle">{#if done}<Icon name="check" />{/if}</span>
</button>
