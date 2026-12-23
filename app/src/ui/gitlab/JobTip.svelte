<script module lang="ts">
  /** Kutunun yaslandığı yer: farede imlecin, klavyede çubuğun üstü ve altı. */
  export interface Spot { x: number; top: number; bottom: number }
</script>
<script lang="ts">
  // İşin tam adı ve ayrıntısı, üzerine gelince. Alttaki satırları örtmesin diye üstte durur, yer yoksa alta geçer; pencereden taşmaz.
  import { fmtShort, yearOf, type Day } from '../../core/dates.ts';
  import { fmtSpread } from '../../core/team-plan.ts';
  import { deadline, type TeamIssue } from '../../core/team.ts';
  import { a } from '../lib/app.svelte.ts';
  import { team } from './team.svelte.ts';
  let { issue, spot }: { issue: TeamIssue; spot: Spot } = $props();
  const EDGE = 8;
  const due = $derived(deadline(issue.due, a.today)), date = (day: Day) => `${fmtShort(day)} ${yearOf(day)}`;
  const span = $derived(!issue.due ? `${issue.opened ? `Açıldı ${date(issue.opened)}, s` : 'S'}on tarih yok` : issue.opened ? fmtSpread(issue.opened, issue.due) : `Son tarih ${date(issue.due)}, açılışı bilinmiyor`);
  const names = (ids: number[]) => ids.flatMap((id) => team.team?.people.find((p) => p.id === id) ?? []).map((p) => p.name || `@${p.username}`).join(', ');

  let box: HTMLElement;
  $effect(() => box.showPopover());
  $effect(() => {
    void issue;
    const { x, top, bottom } = spot, { offsetWidth: w, offsetHeight: h } = box;
    box.style.left = `${Math.max(EDGE, Math.min(x, innerWidth - w - EDGE))}px`;
    box.style.top = `${top - h >= EDGE ? top - h : Math.max(EDGE, Math.min(bottom, innerHeight - h - EDGE))}px`;
  });
</script>

<!-- Çubuğun kendi etiketi aynı bilgiyi okur, ekran okuyucu ikinci kez okumaz. -->
<div bind:this={box} popover="manual" class={['gl-tip', due?.tone]} aria-hidden="true">
  <b>{issue.title}</b>
  <p>#{issue.iid}<span>{span}</span>{#if due}<span class="gl-rest {due.tone}">{due.text}</span>{/if}</p>
  <dl>
    <dt>Atanan</dt><dd>{names(issue.assigned) || 'Kimseye atanmamış'}</dd>
    {#if issue.mentioned.length}<dt>Etiketlenen</dt><dd>{names(issue.mentioned)}</dd>{/if}
  </dl>
  {#if issue.labels.length}<p>{#each issue.labels as label (label)}<span class="gl-chip">{label}</span>{/each}</p>{/if}
</div>
