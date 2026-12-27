<script lang="ts">
  // Birkaç kişi ya da kanal seçtiren alan: basınca ya da yazınca uyanlar çıkar, seçilenler altında durur.
  import { fold } from '../../core/text.ts';
  import Icon from '../parts/Icon.svelte';
  interface Option { id: string; name: string; hint?: string }
  let { label, options, chosen, placeholder = 'Ad yaz', onchange }: { label: string; options: readonly Option[]; chosen: readonly string[]; placeholder?: string; onchange: (ids: string[]) => void } = $props();
  const MOST = 7, id = $props.id();
  let text = $state(''), listed = $state(false), at = $state(0), input: HTMLInputElement;
  const near = $derived.by(() => {
    const t = fold(text.trim()), rest = options.filter((o) => !chosen.includes(o.id));
    if (!t) return rest.slice(0, MOST);
    return rest.map((o) => ({ o, n: fold(`${o.name} ${o.hint ?? ''}`).indexOf(t) })).filter((x) => x.n >= 0).sort((x, y) => Number(x.n > 0) - Number(y.n > 0)).slice(0, MOST).map((x) => x.o);
  });
  const names = $derived(new Map(options.map((o) => [o.id, o.name])));
  function take(o: Option | undefined) {
    if (!o) return;
    onchange([...chosen, o.id]);
    text = '';
    at = 0;
    listed = false;
    input.focus();
  }
  function keys(event: KeyboardEvent) {
    const { key } = event;
    if (key === 'ArrowDown') { if (listed) at = Math.min(at + 1, near.length - 1); else listed = true; }
    else if (key === 'ArrowUp') at = Math.max(at - 1, 0);
    else if (key === 'Enter') take(listed ? near[at] : undefined);
    else if (key === 'Backspace' && !text && chosen.length) onchange(chosen.slice(0, -1));
    else if (key === 'Escape' && (text || listed)) { text = ''; listed = false; }
    else return;
    event.preventDefault();
    event.stopPropagation();
  }
</script>

<div class="ch-pick">
  <label for={id}>{label}</label>
  <!-- svelte-ignore a11y_no_static_element_interactions -->
  <div class="ch-pickbox" onfocusout={(e) => { if (!e.currentTarget.contains(e.relatedTarget as Node | null)) listed = false; }}>
    <input
      bind:this={input} {id} class="field" type="text" {placeholder} autocomplete="off" spellcheck="false" role="combobox" aria-expanded={listed && near.length > 0} aria-controls="{id}-liste" bind:value={text}
      onclick={() => (listed = true)} oninput={() => { at = 0; listed = true; }} onkeydown={keys}>
    {#if listed && near.length}
      <ul id="{id}-liste" role="listbox" aria-label={label}>
        {#each near as o, n (o.id)}<li role="option" aria-selected={n === at}><button type="button" tabindex="-1" data-on={n === at || undefined} onmousedown={(e) => e.preventDefault()} onclick={() => take(o)}>{o.name}{#if o.hint}<small>{o.hint}</small>{/if}</button></li>{/each}
      </ul>
    {/if}
  </div>
  {#if chosen.length}<div class="ch-chips">{#each chosen as x (x)}<button type="button" class="ch-chip" aria-label="{names.get(x) ?? x}, kaldır" onclick={() => onchange(chosen.filter((y) => y !== x))}>{names.get(x) ?? x}<Icon name="x" /></button>{/each}</div>{/if}
</div>
