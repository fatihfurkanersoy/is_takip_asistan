<script lang="ts">
  let { on, label, onchange }: { on: boolean; label: string; onchange: (on: boolean) => void } = $props();
</script>

<button type="button" class="switch" role="switch" aria-checked={on} aria-label={label} onclick={() => onchange(!on)}></button>
