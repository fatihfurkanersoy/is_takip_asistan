<script lang="ts">
  import { fmtDay, dateOf, dayName, dayShort } from '../../core/dates.ts';
  import { a, type MenuItem } from '../lib/app.svelte.ts';
  import Icon from './Icon.svelte';
  let box = $state<HTMLElement>();
  let place = $state({ left: 0, top: 0 });

  $effect(() => {
    const menu = a.menu;
    if (!menu || !box) return;
    const { offsetWidth: w, offsetHeight: h } = box;
    place = { left: Math.max(6, Math.min(menu.x, innerWidth - w - 8)), top: menu.y + h > innerHeight - 8 ? Math.max(6, menu.y - h) : menu.y };
    box.querySelector<HTMLElement>('button')?.focus({ preventScroll: true });
  });
  function close(back = true) {
    const from = a.menu?.from;
    a.menu = null;
    if (back) from?.focus({ preventScroll: true });
  }
  function choose(run: () => void) {
    close();
    run();
  }
  function key(event: KeyboardEvent) {
    const all = [...box!.querySelectorAll<HTMLElement>('button')], i = all.indexOf(document.activeElement as HTMLElement);
    const step = { ArrowDown: 1, ArrowRight: 1, ArrowUp: -1, ArrowLeft: -1 }[event.key];
    if (step) all[(i + step + all.length) % all.length]!.focus();
    else if (event.key === 'Home') all[0]!.focus();
    else if (event.key === 'End') all.at(-1)!.focus();
    else if (event.key === 'Escape' || event.key === 'Tab') close();
    else return;
    event.preventDefault();
    event.stopPropagation();
  }
  const keyOf = (item: MenuItem, i: number) => (item && 'label' in item ? item.label : i);
</script>

<svelte:window
  onpointerdown={(e) => { if (a.menu && !box?.contains(e.target as Node)) close(false); }} onblur={() => close(false)} onresize={() => close(false)} />

{#if a.menu}
  <div
    bind:this={box} class="menu" role="menu" tabindex="-1" aria-label={a.menu.label} style:left="{place.left}px" style:top="{place.top}px"
    onkeydown={key} oncontextmenu={(e) => e.preventDefault()}>
    {#each a.menu.items as item, i (keyOf(item, i))}
      {#if !item}
        <hr>
      {:else if 'days' in item}
        <div class="menudays">
          {#each item.days as day (day)}
            <button
              type="button" role="menuitemradio" aria-checked={day === item.current} aria-label="{fmtDay(day)} {dayName(day)} gününe al" class={{ now: day === a.today }} onclick={() => choose(() => item.run(day))}>{dayShort(day)}<b>{dateOf(day)}</b></button>
          {/each}
        </div>
      {:else}
        <button type="button" role="menuitem" class={{ danger: item.danger }} onclick={() => choose(item.run)}><Icon name={item.icon} />{item.label}</button>
      {/if}
    {/each}
  </div>
{/if}
