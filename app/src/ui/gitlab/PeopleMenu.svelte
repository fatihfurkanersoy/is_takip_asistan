<script lang="ts">
  // Kişiler: her tıklama hemen uygulanır, menü açık kalır. Dışarı basınca ya da Esc ile kapanır.
  import { chosen, visiblePeople, type Person, type Who } from '../../core/team.ts';
  import { fold } from '../../core/text.ts';
  import Icon from '../parts/Icon.svelte';
  import Avatar from './Avatar.svelte';
  import { team } from './team.svelte.ts';
  /** Bundan kalabalık ekipte arama da çıkar. */
  const MANY = 8;
  let menu: HTMLElement, open = $state(false), query = $state('');
  const picked = $derived(chosen(team.people, team.team?.me ?? null));
  /** Açılırken seçili olanlar. İşi olmayanın kutusu boşaltılınca adı kaybolup satırları oynatmasın, geri seçilebilsin. */
  let held = $state.raw<Who[]>([]);
  const people = $derived(team.team ? visiblePeople(team.team, picked && [...picked, ...held]) : []);
  const found = $derived(people.filter((p) => fold(`${p.name} @${p.username}`).includes(fold(query.trim()))));
  const has = (who: Who) => !picked || picked.includes(who);

  /** İçindekiler kutu kapandıktan sonra kaldırılır. Önce kaldırılırsa odak düğmeye dönmez. */
  function toggled(event: ToggleEvent) {
    if (event.newState === 'open') menu.querySelector<HTMLElement>('input')?.focus({ preventScroll: true });
    else open = false;
  }
  function key(event: KeyboardEvent) {
    const step = { ArrowDown: 1, ArrowUp: -1 }[event.key];
    if (!step) return;
    const all = [...menu.querySelectorAll<HTMLElement>('button,input')];
    all[(all.indexOf(document.activeElement as HTMLElement) + step + all.length) % all.length]!.focus();
    event.preventDefault();
  }
</script>

{#snippet row(who: Who, person: Person | null)}
  <label class={['gl-pick', { on: has(who) }]}>
    <input type="checkbox" checked={has(who)} onchange={() => team.toggle(who)}><Avatar {person} size={26} />
    <span class="gl-about"><b>{person ? person.name || `@${person.username}` : 'Atanmamış'}</b>{#if person?.name}<span class="gl-user">@{person.username}</span>{/if}</span>
    {#if person && person.id === team.team?.me}<span class="gl-me">Ben</span>{/if}
  </label>
{/snippet}

<button type="button" class={['gl-btn', { on: picked }]} popovertarget="gl-kisiler" aria-haspopup="dialog" aria-expanded={open}>
  <Icon name="people" />Kişiler{picked ? ` (${picked.length})` : ''}<Icon name="fold" />
</button>
<div
  bind:this={menu} id="gl-kisiler" popover="auto" class="gl-pop gl-people" role="dialog" aria-label="Kişiler" tabindex="-1" onkeydown={key}
  onbeforetoggle={(e) => { if (e.newState === 'open') { open = true; query = ''; held = picked ?? []; } }} ontoggle={toggled}>
  {#if open}
    <div class="pair">
      <h3>Kişiler</h3>
      <button type="button" class="link" onclick={() => team.choose({ people: picked ? null : [], before: null })}>{picked ? 'Tümünü seç' : 'Seçimi kaldır'}</button>
    </div>
    {#if people.length > MANY}<input class="field" bind:value={query} aria-label="Kişi ara" placeholder="Ad ya da kullanıcı adı" autocomplete="off" spellcheck="false">{/if}
    <div class="gl-picks">
      {#each found as p (p.id)}{@render row(p.id, p)}{:else}<p class="small muted">{people.length ? 'Bu adla açık işi olan kimse yok.' : 'Açık işi olan kimse yok.'}</p>{/each}
    </div>
    <div class="gl-last">{@render row('none', null)}</div>
  {/if}
</div>
