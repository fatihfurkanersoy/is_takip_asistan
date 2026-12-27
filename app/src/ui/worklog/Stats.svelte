<script lang="ts">
  // İstatistikler. Yalnız günlükten açılır, dönemi günlüğünkinden ayrıdır.
  import { FIRST_DAY } from '../../core/commands.ts';
  import { dateOf, dayName, DAYS_SHORT, diffDays, fmtDay, fmtShort, isDay, monthName, SATURDAY, yearOf, type Day } from '../../core/dates.ts';
  import { dayStatus, shortSpan, worksBetween } from '../../core/work.ts';
  import { buckets, overtime, workStats, type Bucket, type Unit } from '../../core/work-stats.ts';
  import { periodName, type Span } from '../../core/work-period.ts';
  import { a, colorOf, iconOf, PLAIN } from '../lib/app.svelte.ts';
  import { times } from '../lib/times.svelte.ts';
  import Icon from '../parts/Icon.svelte';
  import Columns, { type Column } from './Columns.svelte';
  import Norm from './Norm.svelte';
  import YearMap from './YearMap.svelte';

  const SPANS: [Span, string][] = [['days', '10 gün'], ['week', 'Hafta'], ['month', 'Ay'], ['year', 'Yıl']];
  const UNITS: [Unit, string, string][] = [['day', 'Günlük', 'Gün'], ['week', 'Haftalık', 'Hafta'], ['month', 'Aylık', 'Ay']];
  const SHOWN = 6;
  const stats = $derived(a.log.stats!);
  const period = $derived(a.statsPeriod);
  const length = $derived(diffDays(period.from, period.to) + 1);
  const days = $derived(worksBetween(a.state, period.from, period.to));
  const sum = $derived(workStats(a.state, days, times.markOf));
  const over = $derived(overtime(days, a.settings.norm));
  const range = $derived(stats.span === 'year' ? String(yearOf(period.to)) : periodName(period));

  let picking = $state(false), table = $state(false), setting = $state(false), allProjects = $state(false), allJobs = $state(false);
  /** Kullanıcının seçtiği toplama birimi. Döneme uymuyorsa uygun olan kullanılır. */
  let wanted = $state<Unit | null>(null);
  const units = $derived(UNITS.filter(([id]) => (id === 'day' ? length <= 62 : id === 'week' ? length > 7 : period.from.slice(0, 7) !== period.to.slice(0, 7))));
  const unit = $derived(units.find(([id]) => id === wanted)?.[0] ?? (length <= 31 ? 'day' : length <= 120 ? 'week' : 'month'));
  const [, title, unitName] = $derived(UNITS.find(([id]) => id === unit)!);
  const list = $derived(buckets(days, unit));
  const loose = $derived(unit !== 'day' && list.some((b) => b.loose));
  const most = $derived(Math.max(1, ...sum.projects.map((p) => p.minutes)));

  const nameOf = (b: Bucket) => (unit === 'day' ? `${fmtDay(b.key)} ${dayName(b.key)}` : unit === 'week' ? periodName(b) : `${monthName(b.key)} ${yearOf(b.key)}`);
  /** Günün durumu, haftanın ve ayın eksikleri gün gün toplanmış hâli. */
  function gaps(b: Bucket): string[] {
    const one = workStats(a.state, b.days);
    if (unit === 'day') return dayStatus(b.days[0]!).state === 'none' ? ['Kayıt yok'] : [dayStatus(b.days[0]!).text];
    return [one.missing ? `${shortSpan(one.missing)} eksik` : '', one.over ? `${shortSpan(one.over)} fazla` : '', one.noHours ? `${one.noHours} gün mesai girilmedi` : ''].filter(Boolean);
  }
  const unknownOf = (b: Bucket) => b.days.reduce((n, w) => n + w.unknown, 0);
  const columns = $derived(list.map((b): Column => {
    const w = b.days[0]!, unknown = unknownOf(b), off = unit === 'day' && ['leave', 'holiday'].includes(dayStatus(w).state);
    return {
      key: b.key, known: b.known, net: b.net, loose: unit === 'day' ? 0 : b.loose, name: nameOf(b),
      label: unit === 'day' ? [fmtShort(b.key), String(dateOf(b.key))] : unit === 'week' ? [periodName(b).replace(/ \d{4}$/, ''), fmtShort(b.from)] : [monthName(b.key), monthName(b.key).slice(0, 3)],
      state: off ? dayStatus(w).text : !b.known && unknown ? 'Süresiz' : null,
      facts: [b.known ? `Kayıtlı ${shortSpan(b.known)}` : '', b.net === null ? '' : `Net ${shortSpan(b.net)}`, ...gaps(b), unknown ? `${unknown} süresiz` : ''].filter((x, i, all) => x && all.indexOf(x) === i),
    };
  }));

  function setRange(from: string, to: string) {
    if (isDay(from) && isDay(to) && from <= to && from >= FIRST_DAY && to <= a.today) a.setLog({ stats: { span: 'range', from, to } });
  }
  let from = $state(''), to = $state('');
  function pick() {
    picking = !picking;
    [from, to] = [period.from, period.to];
  }
  const rangeProblem = $derived(!picking ? null : !isDay(from) || !isDay(to) || from < FIRST_DAY ? 'İki tarihi de seç.' : from > to ? 'Bitiş, başlangıçtan önce olamaz.' : to > a.today ? 'Bitiş bugünden sonra olamaz.' : null);
  /** Sütun ya da kare, günlükte o günü açar. Hafta ve ay kendi son gününe gider. */
  const open = (key: Day) => a.openLog(list.find((b) => b.key === key)?.to ?? key);
  /** Dönemin tamamı günlükte açılır, yalnız GitLab’a girilecekler görünür. */
  function openWaiting() {
    const log = { waiting: true, stats: null }, at = period.to < a.today ? period.to : null;
    a.setLog(stats.span === 'week' || stats.span === 'month' ? { ...log, span: stats.span, at, more: 0 } : stats.span === 'year' ? { ...log, span: 'month', at, more: 11 } : { ...log, span: 'days', at, more: Math.ceil(length / 10) - 1 });
  }
  /** “Pzt Sal Çar Per Cum, günde 9 sa · Cmt 5 sa” */
  const normal = $derived.by(() => {
    const { minutes, days, saturday } = a.settings.norm, on = (i: number) => days.includes(String(i));
    const names = DAYS_SHORT.filter((_, i) => i !== SATURDAY && on(i)).join(' ');
    return `${names || 'boş'}, günde ${shortSpan(minutes)}${on(SATURDAY) ? ` · ${DAYS_SHORT[SATURDAY]} ${shortSpan(saturday)}` : ''}`;
  });
</script>

<div class="stats">
  <div class="pair wrap statsbar">
    <h2>İstatistikler</h2>
    <div class="row wrap">
      <div class="row views" role="group" aria-label="Dönem">
        {#each SPANS as [id, name] (id)}<button type="button" class="mini" aria-pressed={stats.span === id} onclick={() => { picking = false; a.setLog({ stats: { span: id, at: stats.span === 'range' ? null : stats.at } }); }}>{name}</button>{/each}
      </div>
      <div class="row period">
        <button type="button" class="icon" aria-label="Önceki dönem" title="Önceki dönem" onclick={() => a.shiftLog(-1)}><Icon name="left" /></button>
        <button type="button" class="ghost" aria-expanded={picking} aria-label="Tarih aralığı seç, {range}" onclick={pick}>{range}<Icon name="calendar" /></button>
        <button type="button" class="icon" aria-label="Sonraki dönem" title="Sonraki dönem" disabled={period.to >= a.today} onclick={() => a.shiftLog(1)}><Icon name="right" /></button>
      </div>
    </div>
  </div>
  {#if picking}
    <div class="formrow rangepick">
      <label>Başlangıç<input class="field" type="date" min={FIRST_DAY} max={a.today} bind:value={from} onchange={() => setRange(from, to)}></label>
      <label>Bitiş<input class="field" type="date" min={FIRST_DAY} max={a.today} bind:value={to} onchange={() => setRange(from, to)}></label>
      <p class="small warn" role="status">{rangeProblem ?? ''}</p>
    </div>
  {/if}

  {#if stats.span === 'year'}
    <section class="panel spaced" aria-label="{range} yoğunluğu">
      <div class="pair wrap"><h2>{range} yoğunluğu</h2><span class="small muted">{days.filter((w) => w.entries.length).length} günde {sum.works} çalışma</span></div>
      <YearMap year={yearOf(period.to)} today={a.today} days={new Map(days.map((w) => [w.day, w]))} onpick={(day) => a.openLog(day)} />
    </section>
  {/if}
  <section class="panel spaced" aria-label="{title} süreler">
    <div class="pair wrap">
      <div class="row wrap charthead">
        <h2>{title} süreler</h2>
        <div class="row views" role="group" aria-label="Süreleri topla">
          {#if units.length > 1}{#each units as [id, name] (id)}<button type="button" class="mini" aria-pressed={unit === id} onclick={() => (wanted = id)}>{name}</button>{/each}{/if}
          <button type="button" class="mini" aria-pressed={table} onclick={() => (table = !table)}>Tablo</button>
        </div>
      </div>
      <div class="row wrap legend small">
        <span><i class="known"></i>Kayıtlı çalışma</span>{#if loose}<span title="Net mesaiyle karşılaştırılmaz"><i class="loose"></i>Mesaisi girilmemiş günler</span>{/if}<span><i class="net"></i>Net mesai</span>
      </div>
    </div>
    {#if !sum.works && !sum.netDays}
      <div class="empty"><Icon name="book" />Bu dönemde yazılmış çalışma ya da mesai yok.</div>
    {:else if table}
      <div class="tablebox">
        <table>
          <thead><tr><th scope="col">{unitName}</th><th scope="col">Kayıtlı</th><th scope="col">Net mesai</th><th scope="col">Durum</th></tr></thead>
          <tbody>
            {#each [...list].reverse() as b (b.key)}
              <tr><th scope="row">{nameOf(b)}</th><td>{b.known ? shortSpan(b.known) : '–'}</td><td>{b.net === null ? '–' : shortSpan(b.net)}</td><td>{[...gaps(b), unknownOf(b) ? `${unknownOf(b)} süresiz` : ''].filter((x, i, all) => x && all.indexOf(x) === i).join(' · ')}</td></tr>
            {/each}
          </tbody>
        </table>
      </div>
    {:else}<Columns {columns} onpick={open} />{/if}
    <div class="pair wrap totals">
      <span>Kayıtlı çalışma <b>{shortSpan(sum.known)}</b>{#if sum.unknown}<span class="muted">&nbsp;· {sum.unknown} çalışmada süre yok</span>{/if}</span>
      <span>Net mesai <b>{sum.netDays ? shortSpan(sum.net) : 'yok'}</b>{#if sum.netDays}<span class="muted">&nbsp;· {sum.netDays} gün</span>{/if}</span>
      <span class="late">{[sum.missing ? `${shortSpan(sum.missing)} eksik` : '', sum.over ? `${shortSpan(sum.over)} fazla` : '', sum.noHours ? `${sum.noHours} gün mesai girilmedi` : ''].filter(Boolean).join(' · ')}</span>
    </div>
  </section>

  <div class="statsgrid">
    <section class="panel spaced" aria-label="Projeler ve GitLab">
      <h2>Projeye göre süre</h2>
      <div class="shares">
        {#each allProjects ? sum.projects : sum.projects.slice(0, SHOWN + 2) as p (p.id ?? p.name)}
          <div class="share" style:--pc={p.name ? colorOf(p.id) : PLAIN} title={sum.known && p.minutes ? `%${Math.round((100 * p.minutes) / sum.known)}, ${p.works} çalışma` : `${p.works} çalışma`}>
            <span class="sharename"><Icon name={iconOf(p.id)} /><span class="ell">{p.name ?? 'Projesiz'}</span></span>
            <span class="sharebar" aria-hidden="true"><i style:width="{(100 * p.minutes) / most}%"></i></span>
            <b>{p.minutes ? shortSpan(p.minutes) : 'Süresiz'}</b>
          </div>
        {:else}<p class="quiet">Bu dönemde çalışma yok.</p>{/each}
      </div>
      {#if sum.projects.length > SHOWN + 2}<button type="button" class="link" onclick={() => (allProjects = !allProjects)}>{allProjects ? 'Daha az göster' : `${sum.projects.length} projenin tümünü göster`}</button>{/if}
      <div class="statspart">
        <h3>GitLab</h3>
        {#if sum.proven + sum.hand + sum.waiting.known}
          <div class="split" aria-hidden="true"><i class="known" style:flex-grow={sum.proven}></i><i class="loose" style:flex-grow={sum.hand}></i><i class="net" style:flex-grow={sum.waiting.known}></i></div>
        {/if}
        <div class="row wrap legend small">
          {#if times.on || sum.proven}<span><i class="known"></i>GitLab’da doğrulandı <b>{shortSpan(sum.proven)}</b></span>{/if}
          {#if !times.on || sum.hand}<span><i class="loose"></i>Elle işaretledin <b>{shortSpan(sum.hand)}</b></span>{/if}
          <span><i class="net"></i>Bekleyen <b>{sum.waiting.count ? `${sum.waiting.count} kayıt${sum.waiting.known ? `, ${shortSpan(sum.waiting.known)}` : ''}` : 'yok'}</b></span>
        </div>
        {#if sum.waiting.unknown || sum.waiting.changed}
          <p class="small late">{[sum.waiting.unknown ? `${sum.waiting.unknown} kayıtta süre yok` : '', sum.waiting.changed ? `${sum.waiting.changed} kayıtta fark var` : ''].filter(Boolean).join(' · ')}</p>
        {/if}
        {#if sum.waiting.count || sum.waiting.changed}<button type="button" class="link" onclick={openWaiting}>GitLab’a girilecekleri aç <Icon name="arrow" /></button>{/if}
      </div>
    </section>
    <section class="panel spaced" aria-label="İşler ve fazla mesai">
      <h2>En çok zaman alan işler</h2>
      <div class="jobs">
        {#each allJobs ? sum.jobs : sum.jobs.slice(0, SHOWN - 1) as j, i (i)}
          <div class="job"><span class="ell">{j.title}{#if j.days > 1}<span class="muted">&nbsp;· {j.days} gün</span>{/if}</span><b>{shortSpan(j.minutes)}</b></div>
        {:else}<p class="quiet">Süresi yazılmış iş yok.</p>{/each}
      </div>
      {#if sum.jobs.length > SHOWN - 1}<button type="button" class="link" onclick={() => (allJobs = !allJobs)}>{allJobs ? 'Daha az göster' : `${sum.jobs.length} işin tümünü göster`}</button>{/if}
      <div class="statspart">
        <h3>Fazla mesai{#if over !== null}<b>{over ? shortSpan(over) : 'Yok'}</b>{/if}</h3>
        <p class="small muted">
          {#if over === null}Hesaplamak için normal çalışma süreni belirle.{:else}Normal düzenin {normal}.{#if sum.noHours}&nbsp;Mesaisi girilmemiş {sum.noHours} gün hesaba girmedi.{/if}{/if}
        </p>
        {#if setting}<Norm />{/if}
        <button type="button" class="link" aria-expanded={setting} onclick={() => (setting = !setting)}>{setting ? 'Tamam' : over === null ? 'Çalışma düzenini ayarla' : 'Düzeni değiştir'}{#if !setting}<Icon name="arrow" />{/if}</button>
      </div>
    </section>
  </div>
</div>
