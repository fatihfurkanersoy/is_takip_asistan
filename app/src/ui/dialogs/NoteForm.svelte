<script lang="ts">
  import { onMount, untrack } from 'svelte';
  import type { Id } from '../../core/model.ts';
  import { projectStatus } from '../../core/status.ts';
  import { a, nameOf } from '../lib/app.svelte.ts';
  import Icon from '../parts/Icon.svelte';
  let { projectId }: { projectId: Id } = $props();
  let text = $state(untrack(() => projectStatus(a.state, projectId, a.now).text));
  let input: HTMLInputElement;
  onMount(() => {
    input.focus({ preventScroll: true });
    input.select();
  });
  async function save(event: SubmitEvent) {
    event.preventDefault();
    if (await a.run({ type: 'project.note', id: projectId, text })) a.close();
  }
</script>

<form class="panel spaced" onsubmit={save}>
  <div class="pair"><h2>Nerede kaldın?</h2><button type="button" class="icon" aria-label="Kapat" onclick={() => a.close()}><Icon name="x" /></button></div>
  <div class="formrow">
    <label class="wider">{nameOf(projectId)}<input bind:this={input} bind:value={text} maxlength="200" class="field" placeholder="Tek cümleyle not bırak" autocomplete="off"></label>
    <button class="solid" type="submit">Kaydet</button>
  </div>
</form>
