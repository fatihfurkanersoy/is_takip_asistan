<script lang="ts">
  import { initials, type Person } from '../../core/team.ts';
  import Icon from '../parts/Icon.svelte';
  import { team } from './team.svelte.ts';
  /** Kişi yoksa “Atanmamış” simgesi çizilir. Adı hep yanında yazdığı için resmin ayrıca açıklaması yoktur. */
  let { person, size = 22 }: { person: Person | null; size?: number } = $props();
  const face = $derived(person && team.faces[person.id]);
  let broken = $state<string | null>(null);
  /** Fotoğrafı olmayanın rengi numarasından gelir, her yerde ve her açılışta aynıdır. */
  const hue = $derived(Math.round(((person?.id ?? 0) * 137.5) % 360));
</script>

<span class={['gl-face', { nobody: !person }]} style:--size="{size}px" style:--hue={hue}>
  {#if !person}<Icon name="nobody" />
  {:else if face && face !== broken}<img src={face} alt="" draggable="false" onerror={() => (broken = face)}>
  {:else}<i aria-hidden="true">{initials(person)}</i>{/if}
</span>
