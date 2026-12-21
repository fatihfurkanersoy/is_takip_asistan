<script lang="ts">
  import { PATHS, type IconName } from '../design/cizim.ts';
  let { name }: { name: IconName } = $props();
</script>

<svg
  class="ic" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round"
  stroke-linejoin="round">{@html PATHS[name]}</svg>
