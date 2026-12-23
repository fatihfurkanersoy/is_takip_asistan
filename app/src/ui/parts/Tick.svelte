<script lang="ts">
  import Icon from './Icon.svelte';
  let { done, name, label = done ? 'Yeniden aç' : 'Tamamla', open, onclick }: {
    done: boolean; name: string; label?: string;
    /** Halka bir form açıyorsa formun açık olup olmadığı. */
    open?: boolean;
    onclick: (event: MouseEvent) => void;
  } = $props();
</script>

<button
  type="button" class={['tick', { yes: done }]} aria-label="{label}, {name}" aria-pressed={done} aria-expanded={open} {onclick}>
  <span class="circle">{#if done}<Icon name="check" />{/if}</span>
</button>
