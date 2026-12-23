<script lang="ts">
  // Arama, GitLab etiketi ve yalnız gecikenler. İki görünümde de geçerlidir.
  import { a } from '../lib/app.svelte.ts';
  import Icon from '../parts/Icon.svelte';
  import { team } from './team.svelte.ts';
  let menu: HTMLElement, open = $state(false);
  /** İçindekiler kutu kapandıktan sonra kaldırılır. Önce kaldırılırsa odak düğmeye dönmez. */
  function toggled(event: ToggleEvent) {
    if (event.newState === 'open') menu.querySelector<HTMLElement>('input')?.focus({ preventScroll: true });
    else open = false;
  }
</script>

<button type="button" class={['gl-btn', { on: team.filters }]} popovertarget="gl-suzgecler" aria-haspopup="dialog" aria-expanded={open}>
  <Icon name="tune" />Filtreler{team.filters ? ` (${team.filters})` : ''}
</button>
<div
  bind:this={menu} id="gl-suzgecler" popover="auto" class="gl-pop gl-filters" role="dialog" aria-label="Filtreler" tabindex="-1"
  onbeforetoggle={(e) => { if (e.newState === 'open') open = true; }} ontoggle={toggled}>
  {#if open}
    <div class="pair">
      <h3>Filtreler</h3>
      <button type="button" class="link" disabled={!team.filters} onclick={() => team.clear()}>Temizle</button>
    </div>
    <label>
      Numara ya da başlık
      <input class="field" type="text" placeholder="#47" autocomplete="off" spellcheck="false" value={a.gitlab.text} oninput={(e) => team.set({ text: e.currentTarget.value })}>
    </label>
    {#if team.labels.length}
      <label>
        GitLab etiketi
        <select class="field" value={team.label ?? ''} onchange={(e) => team.set({ label: e.currentTarget.value || null })}>
          <option value="">Hepsi</option>
          {#each team.labels as label (label)}<option value={label}>{label}</option>{/each}
        </select>
      </label>
    {/if}
    <label class="gl-check"><input type="checkbox" checked={a.gitlab.late} onchange={(e) => team.set({ late: e.currentTarget.checked })}>Yalnız gecikenler</label>
  {/if}
</div>
