<script lang="ts">
  // Bir kişinin tek işi: takvimdeki çubuğu. Ad yalnız çubuğun içindedir, sığmazsa yanında S3 etiketi yazar.
  // Çubuğu görünen günlerin dışında kalan iş kenarda numarasıyla, son tarihi olmayan çubuksuz durur.
  import { barOf, towards } from '../../core/team-plan.ts';
  import { deadline, kindOf, type TeamLine } from '../../core/team.ts';
  import { a } from '../lib/app.svelte.ts';
  import Icon from '../parts/Icon.svelte';
  import { widthOf } from './measure.ts';
  import { team } from './team.svelte.ts';
  let { line }: { line: TeamLine } = $props();

  // Buradaki ölçüler gitlab.css’teki .gl-in, .gl-iid, .gl-name, .gl-at, .gl-kind ve .gl-due ile aynıdır.
  /** S3 etiketinin en geniş hâli ve `@` işaretinin sığdığı en dar çubuk. */
  const KIND_MAX = 120, AT_MIN = 26;
  const issue = $derived(line.issue), due = $derived(deadline(issue.due, a.today)), kind = $derived(kindOf(issue.labels));
  const status = $derived(due ? `${due.short} · ${due.text}` : 'Son tarih yok');
  const textOf = (text: string) => widthOf(text, '600 11.5px') + 8;
  const place = $derived(barOf(issue, a.today, team.track, {
    edge: line.mention ? 32 : 15, badge: widthOf(`#${issue.iid}`, '600 10.5px') + 16, name: widthOf(issue.title, '600 12px'),
    tag: kind ? Math.min(widthOf(kind, '550 11px') + 14, KIND_MAX) + 6 : 0, status: textOf(status), brief: textOf(due?.text ?? ''),
  }));
  const bar = $derived(place && 'left' in place ? place : null), away = $derived(place && 'away' in place ? place.away : null);
  /** Ekrana sığan kadarı. Tamamı üzerine gelince ve ekran okuyucuda yazar. */
  const told = $derived(!bar || bar.told === 'full' ? status : bar.told === 'brief' ? due!.text : '');
  const said = $derived([
    `#${issue.iid} ${issue.title}`, line.mention && 'yalnız etiketlendi', status.replace(' · ', ', '), away && `çizelgenin ${away === 'left' ? 'solunda' : 'sağında'} kalıyor, oraya git`,
  ].filter(Boolean).join(', '));
</script>

{#snippet badge()}<b class="gl-iid">#{issue.iid}</b>{/snippet}
{#snippet at()}{#if line.mention}<span class="gl-at">@</span>{/if}{/snippet}
{#snippet tag()}<span class="gl-kind" style:max-width="{KIND_MAX}px">{kind}</span>{/snippet}

{#if place || !due}
  <!-- Çizelge kayınca aynı düğme kalır, klavyedeki odak kaybolmaz. -->
  <button
    type="button" class={['gl-job', due ? due.tone : 'undated', away && `away ${away}`, bar && { bar: true, before: bar.before, after: bar.after }]} data-iid={issue.iid}
    style:left={bar && `${bar.left}px`} style:width={bar && `${bar.width}px`} aria-label={said} aria-haspopup={away ? undefined : 'dialog'}
    onclick={(e) => (away ? team.move(towards(issue, a.today, team.days, away)) : team.show(issue, e))}>
    {#if bar}
      {const wide = $derived(bar.width >= AT_MIN)}
      <i class="gl-fill">{#if bar.late !== null}<i class={['gl-lag', { mark: bar.mark }]} style:left="{bar.late}px"></i>{/if}</i>
      <span class="gl-in">
        {#if bar.badge}{@render badge()}{/if}{#if bar.name !== 'none'}<span class="gl-name">{issue.title}</span>{/if}{#if wide}{@render at()}{/if}
        {#if bar.status === 'in' && told}<span class="gl-due">{told}{bar.after ? ' →' : ''}</span>{/if}
      </span>
      {#if bar.status !== 'in' && (told || bar.tag)}
        <span class="gl-out {bar.status}">{#if !wide}{@render at()}{/if}{#if bar.tag}{@render tag()}{/if}<span class="gl-due">{told}</span></span>
      {/if}
    {:else}
      {#if away === 'left'}<Icon name="left" />{/if}{@render badge()}{#if !away}<span class="gl-name">{issue.title}</span>{/if}{@render at()}
      {#if away && kind}{@render tag()}{/if}<span class="gl-due">{told}</span>{#if away === 'right'}<Icon name="right" />{/if}
    {/if}
  </button>
{/if}
