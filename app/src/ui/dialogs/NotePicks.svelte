<script lang="ts">
  // Nottan çıkan adaylar. İşaretlenenler tek adımda göreve dönüşür, geri alması da tektir.
  import { addDays, fmtDay, weekOf } from '../../core/dates.ts';
  import type { Id } from '../../core/model.ts';
  import { fold } from '../../core/text.ts';
  import { a } from '../lib/app.svelte.ts';
  import { headingsOf } from '../lib/menus.ts';
  import { picks as all, type Picks } from '../lib/picks.svelte.ts';
  import Icon from '../parts/Icon.svelte';
  let { id, picks }: { id: Id; picks: Picks } = $props();
  const projectId = $derived(a.state.notes[id]?.projectId ?? null);
  const headings = $derived(headingsOf(projectId));
  const chosen = $derived(picks.on.filter(Boolean).length);
  let sectionId = $state(''), plan = $state<'this' | 'next' | 'none'>('this');
  const week = $derived(plan === 'none' ? null : addDays(weekOf(a.today), plan === 'next' ? 7 : 0));
  const setAll = (on: boolean) => { picks.on = picks.on.map(() => on); };
</script>

<div class="pair subhead">
  Hangileri görev olsun?
  {#if picks.tasks.length > 3}<button type="button" class="link" onclick={() => setAll(chosen < picks.tasks.length)}>{chosen < picks.tasks.length ? 'Hepsini seç' : 'Seçimi kaldır'}</button>{/if}
</div>
<div class="picks" role="group" aria-label="Nottan görevler">
  {#each picks.tasks as t, i (i)}
    <label class="pickrow">
      <input type="checkbox" bind:checked={picks.on[i]}>
      <span class="pickname">{t.title}{#if !fold(t.quote).startsWith(fold(t.title))}<span class="small muted ell">{t.quote}</span>{/if}</span>
      {#if t.who}<span class="small muted" title="Notta bu işi yapacağı yazan kişi">{t.who}</span>{/if}
      {#if t.due}<span class="row small muted" title="Son gün"><Icon name="flag" />{fmtDay(t.due)}</span>{/if}
    </label>
  {/each}
</div>
<div class="formrow">
  {#if headings.length}
    <label>
      Proje başlığı
      <select class="field" bind:value={sectionId}><option value="">Başlıksız</option>{#each headings as s (s.id)}<option value={s.id}>{s.title}</option>{/each}</select>
    </label>
  {/if}
  <label>
    Plan
    <select class="field" bind:value={plan}>
      <option value="this">Bu hafta</option><option value="next">Gelecek hafta</option>{#if projectId}<option value="none">Yalnız projeye</option>{/if}
    </select>
  </label>
  <button type="button" class="solid" disabled={!chosen} onclick={() => all.add(id, { sectionId: sectionId || null, week })}>{chosen ? `${chosen} görevi ekle` : 'Görev seç'}</button>
  <button type="button" class="ghost" onclick={() => all.drop(id)}>Vazgeç</button>
</div>
