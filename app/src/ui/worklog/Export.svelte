<script lang="ts">
  // Günlüğü Obsidian’a aktarma. Önizleme, pano ve dosya aynı üreticiden çıkar. Pano ile dosya hep dönemin tamamını alır.
  import { onMount } from 'svelte';
  import { FIRST_DAY } from '../../core/commands.ts';
  import { fmtDay, isDay, yearOf, type Day } from '../../core/dates.ts';
  import { recordedDays } from '../../core/work.ts';
  import { workFileName, workMarkdown } from '../../core/work-markdown.ts';
  import { periodName, periodOf, type Period } from '../../core/work-period.ts';
  import { a, attempt } from '../lib/app.svelte.ts';
  import { api } from '../lib/bridge.ts';
  import { times } from '../lib/times.svelte.ts';
  import Icon from '../parts/Icon.svelte';

  type Range = 'week' | 'month' | 'custom' | 'all';
  const RANGES: [Range, string][] = [['week', 'Seçili hafta'], ['month', 'Seçili ay'], ['custom', 'Özel tarih aralığı'], ['all', 'Tüm kayıtlar']];
  /** Önizleme bu kadar günle açılır. */
  const FIRST = 3;

  // Günlükte bakılan dönemle açılır.
  const { span, more } = a.log;
  let range = $state<Range>(!more && (span === 'week' || span === 'month') ? span : 'custom');
  let custom = $state.raw<Period>(a.period);
  let whole = $state(false);
  let busy = false;
  let panel: HTMLElement;

  const recorded = $derived(recordedDays(a.state));
  const period = $derived.by((): Period => {
    if (range === 'custom') return custom;
    if (range === 'all') return { from: recorded.at(-1) ?? a.today, to: recorded[0] ?? a.today };
    return periodOf(range, a.log.at ?? a.today, a.today);
  });
  const problem = $derived(
    !isDay(period.from) || !isDay(period.to) || period.from < FIRST_DAY ? 'Başlangıç ve bitiş tarihini seç.'
    : period.from > period.to ? 'Bitiş, başlangıçtan önce olamaz.' : null);
  const out = $derived(problem ? null : workMarkdown(a.state, period.from, period.to, whole ? Infinity : FIRST, times.markOf));
  const count = $derived(out ? `${out.days} gün · ${out.works} çalışma` : '');
  const nothing = $derived(!recorded.length ? 'Günlükte henüz kayıt yok. Çalışma ya da mesai yazınca buradan aktarabilirsin.'
    : `Bu tarihlerde çalışma ya da mesai yazılmamış. Son kaydın ${fmtDay(recorded[0]!)} ${yearOf(recorded[0]!)} gününde.`);
  /** Başlıklar vurgu renginde, kutular durumuna göre renklenir. */
  const lines = $derived((out?.text ?? '').trimEnd().split('\n').map((text) => {
    const box = /^- \[[ x]\]/.exec(text)?.[0] ?? '';
    return { kind: box ? (box.includes('x') ? 'ticked' : 'open') : text.startsWith('#') ? 'head' : '', box, rest: text.slice(box.length) };
  }));

  function choose(next: Range) {
    if (next === 'custom') custom = period;
    range = next;
  }
  /** Tarihe dokunmak kendi aralığını seçmektir. */
  function date(change: Partial<Record<keyof Period, Day>>) {
    custom = { ...period, ...change };
    range = 'custom';
  }
  async function send(work: () => Promise<string | null>) {
    // Çift tıklama ikinci bir kaydetme penceresi açmasın.
    if (busy || !out?.days) return;
    busy = true;
    await attempt(async () => {
      const said = await work();
      if (said) a.say(said);
    });
    busy = false;
  }
  const { copyWork, saveWork } = api;
  const copy = () => send(async () => {
    const said = `Panoya kopyalandı: ${count}`;
    await copyWork(period.from, period.to);
    return said;
  });
  const save = () => send(async () => {
    const name = await saveWork(period.from, period.to);
    return name && `Dosyaya kaydedildi: ${name}`;
  });
  onMount(() => panel.querySelector<HTMLElement>('input:checked')?.focus({ preventScroll: true }));
</script>

<section class="panel export" bind:this={panel} aria-label="Obsidian’a aktar">
  <div class="pair exporthead">
    <h2 class="row"><Icon name="book" />Obsidian’a aktar</h2>
    <button type="button" class="icon" aria-label="Kapat" title="Kapat, günlüğe dön" onclick={() => a.leaveLog()}><Icon name="x" /></button>
  </div>
  <div class="exportside">
    <fieldset>
      <legend>Tarih aralığı</legend>
      {#each RANGES as [id, name] (id)}
        <label class={['range', { on: range === id }]}><input type="radio" name="aralık" checked={range === id} onchange={() => choose(id)}>{name}</label>
      {/each}
    </fieldset>
    <div class="formrow">
      <label>Başlangıç<input class="field" type="date" min={FIRST_DAY} value={period.from} oninput={(e) => date({ from: e.currentTarget.value })}></label>
      <label>Bitiş<input class="field" type="date" min={FIRST_DAY} value={period.to} oninput={(e) => date({ to: e.currentTarget.value })}></label>
    </div>
    <div class="exportpart">
      <h3>Dosya</h3>
      <p class="filename">{problem ? '…' : workFileName(period.from, period.to)}</p>
      <p class="small muted">Markdown · UTF-8</p>
    </div>
    <div class="exportpart">
      <h3 class="row"><Icon name="git" />GitLab işaretleri</h3>
      <p class="small">İşaretli satırlar, günlükte tiklediğin çalışmalardır.</p>
    </div>
  </div>
  <div class="exportview">
    <div class="pair"><h2>Markdown önizlemesi</h2><span class="small muted" role="status">{count}</span></div>
    {#if problem}<div class="empty" role="alert"><Icon name="calendar" />{problem}</div>
    {:else if !out?.days}<div class="empty" role="status"><Icon name="book" />{nothing}</div>
    {:else}
      <!-- Uzun metin kendi içinde kayar, klavyeyle de kaydırılabilsin diye odak alır. -->
      <!-- svelte-ignore a11y_no_noninteractive_tabindex -->
      <pre class="mdview" tabindex="0" aria-label="Markdown metni">{#each lines as { kind, box, rest }, i (i)}{#if box}<span class={kind}>{box}</span>{rest}{:else if kind}<b>{rest}</b>{:else}{rest}{/if}{'\n'}{/each}</pre>
      {#if out.days > FIRST}
        <div class="pair">
          <span class="small muted">{whole ? 'Bütün günler gösteriliyor' : `İlk ${FIRST} gün gösteriliyor`}</span>
          <button type="button" class="link" aria-expanded={whole} onclick={() => (whole = !whole)}>{whole ? 'Kısalt' : 'Tümünü göster'}<Icon name={whole ? 'up' : 'down'} /></button>
        </div>
      {/if}
    {/if}
  </div>
  <div class="pair wrap exportfoot">
    <span class="muted">{problem ? '' : periodName(period)}</span>
    <div class="row wrap">
      <button type="button" class="ghost" disabled={!out?.days} onclick={copy}><Icon name="copy" />Panoya kopyala</button>
      <button type="button" class="solid" disabled={!out?.days} onclick={save}><Icon name="down" />Dosyaya kaydet</button>
    </div>
  </div>
</section>
