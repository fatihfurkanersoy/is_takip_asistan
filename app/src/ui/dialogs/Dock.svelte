<script lang="ts">
  // Paneller tasarımdaki gibi sayfanın başında açılır. Sayfa aşağı kaymışsa yukarıda sabit kalır.
  import { a } from '../lib/app.svelte.ts';
  import MeetingPanel from './MeetingPanel.svelte';
  import MessageForm from './MessageForm.svelte';
  import NoteForm from './NoteForm.svelte';
  import NotePanel from './NotePanel.svelte';
  import ProjectForm from './ProjectForm.svelte';
  import RecordForm from './RecordForm.svelte';
  import Search from './Search.svelte';
  const d = $derived(a.dialog);
</script>

{#if d}
  <div class="dock">
    {#key d}
      {#if d.type === 'search'}<Search />
      {:else if d.type === 'add' || d.type === 'edit'}<RecordForm dialog={d} onclose={() => a.close()} />
      {:else if d.type === 'meeting'}<MeetingPanel id={d.id} day={d.day} ask={d.ask} />
      {:else if d.type === 'note'}<NoteForm projectId={d.projectId} />
      {:else if d.type === 'page'}<NotePanel id={d.id} projectId={d.projectId} />
      {:else if d.type === 'project'}<ProjectForm id={d.id} called={d.name} />
      {:else}<MessageForm projectId={d.projectId} link={d.ref} />{/if}
    {/key}
  </div>
{/if}
