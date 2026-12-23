<script lang="ts">
  // Bir kişinin tek işi: takvimdeki çubuğu. Görünen günlerin dışındaysa adı o kenarda, son tarihi yoksa çubuksuz durur.
  import { barOf, STATUS_GAP, towards } from '../../core/team-plan.ts';
  import { deadline, type TeamLine } from '../../core/team.ts';
  import { a } from '../lib/app.svelte.ts';
  import Icon from '../parts/Icon.svelte';
  import { widthOf } from './measure.ts';
  import { team } from './team.svelte.ts';
  let { line }: { line: TeamLine } = $props();

  // Buradaki ölçüler gitlab.css’teki .gl-in, .gl-iid ve .gl-at ile aynıdır.
  const issue = $derived(line.issue), due = $derived(deadline(issue.due, a.today));
  const badge = $derived(Math.max(38, widthOf(`#${issue.iid}`, '600 13px') + 14));
  const name = $derived(widthOf(issue.title, '700 16.5px'));
  /** Çubuğun içinde adın dışındakilerin yeri: kenarlar, numara ve @. */
  const around = $derived(24 + badge + 10 + (line.mention ? 24 : 0));
  const status = $derived(due ? `${due.short} · ${due.text}` : 'Son tarih yok');
  const textOf = (text: string) => widthOf(text, '600 13px') + 16;
  const place = $derived(barOf(issue, a.today, team.track, { title: name + around, status: textOf(status), brief: textOf(due?.text ?? '') }));
  const bar = $derived(place && 'left' in place ? place : null), away = $derived(place && 'away' in place ? place.away : null);
  /** Ekrana sığan kadarı. Tamamı üstüne gelince ve ekran okuyucuda yazar. */
  const told = $derived(!bar || bar.told === 'full' ? status : bar.told === 'brief' ? due!.text : ''), term = $derived(told ? textOf(told) : 0);
  /** Çubuğun dışına yazılan adın sığacağı yer. */
  const beside = $derived(!bar || bar.title === 'in' ? 0 : (bar.title === 'right' ? team.width - bar.left - bar.width : bar.left) - STATUS_GAP - 4);
  const cut = $derived(name > (!bar ? team.width - around - term - 40 : bar.title === 'in' ? bar.width - around - (bar.status === 'in' ? term + (bar.after ? 18 : 0) : 0) : beside - around - term + 24));
  const said = $derived([
    `#${issue.iid} ${issue.title}`, line.mention && 'yalnız etiketlendi', status.replace(' · ', ', '), away && `çizelgenin ${away === 'left' ? 'solunda' : 'sağında'} kalıyor, oraya git`,
  ].filter(Boolean).join(', '));
</script>

{#snippet label()}
  <b class="gl-iid" style:width="{badge}px">#{issue.iid}</b><span class="gl-name">{issue.title}</span>{#if line.mention}<span class="gl-at">@</span>{/if}
{/snippet}
{#snippet ends(more = false)}{#if told}<span class="gl-due">{told}{#if more}{' →'}{/if}</span>{/if}{/snippet}

{#if place || !due}
  <!-- Çizelge kayınca aynı düğme kalır, klavyedeki odak kaybolmaz. -->
  <button
    type="button" class={['gl-job', due ? due.tone : 'undated', away && `away ${away}`, bar && { bar: true, before: bar.before, after: bar.after }]}
    style:left={bar && `${bar.left}px`} style:width={bar && `${bar.width}px`} aria-label={said} aria-haspopup={away ? undefined : 'dialog'}
    onclick={(e) => (away ? team.move(towards(issue, a.today, team.days, away)) : team.show(issue, e))}>
    {#if bar}
      <i class="gl-fill">{#if bar.late !== null}<i class={['gl-lag', { mark: bar.mark }]} style:left="{bar.late}px"></i>{/if}</i>
      {#if bar.title === 'in'}
        <span class="gl-in">{@render label()}{#if bar.status === 'in'}{@render ends(bar.after)}{/if}</span>
        {#if bar.status !== 'in'}<span class="gl-out {bar.status}">{@render ends()}</span>{/if}
      {:else}
        <span class="gl-out {bar.title}" style:max-width="{beside}px">{@render label()}{@render ends()}</span>
      {/if}
    {:else}
      {#if away === 'left'}<Icon name="left" />{/if}{@render label()}{@render ends()}{#if away === 'right'}<Icon name="right" />{/if}
    {/if}
    {#if cut || told !== status}<span class="gl-tip" style:left={bar && `${Math.min(0, team.width - bar.left - 440)}px`}>{issue.title}{#if told !== status}<br>{status}{/if}</span>{/if}
  </button>
{/if}
