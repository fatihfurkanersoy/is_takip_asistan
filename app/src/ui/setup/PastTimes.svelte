<script lang="ts">
  // GitLab’a yazılmış son iki ayın süreleri: önizleme ve günlüğe alma. İlk kurulumda ve Ayarlar’da aynıdır. Onaylanmadan hiçbir satır yazılmaz.
  import { untrack, type Snippet } from 'svelte';
  import { dayShort, fmtFar, fmtShort } from '../../core/dates.ts';
  import type { TimeKind, TimeRow } from '../../core/timelogs.ts';
  import { shortSpan } from '../../core/work.ts';
  import { a, colorOf, iconOf, nameOf } from '../lib/app.svelte.ts';
  import { pastTimes as t } from '../lib/past-times.svelte.ts';
  import Icon from '../parts/Icon.svelte';
  import IssueChip from '../parts/IssueChip.svelte';
  let { ontake, onmissing, children }: {
    ontake?: () => void;
    /** Sunucunun sürümü süreleri vermiyor. */
    onmissing?: () => void; children?: Snippet;
  } = $props();

  const GROUPS: { kind: TimeKind; title: string; hint: string }[] = [
    { kind: 'new', title: 'Günlükte olmayanlar', hint: '' },
    { kind: 'similar', title: 'Günlükte benzeri var', hint: 'Elle yazdığın satır durur. Seçersen bu süre ayrıca eklenir.' },
    { kind: 'changed', title: 'GitLab’da süresi değişenler', hint: 'Daha önce almıştın. Seçersen günlükteki süre yenilenir.' },
    { kind: 'long', title: 'Bir güne sığmayanlar', hint: '24 saatten uzun süre tek güne yazılmaz, günlerine elle böl.' },
  ];
  const groups = $derived(GROUPS.map((g) => ({ ...g, rows: (t.table?.rows ?? []).filter((r) => r.kind === g.kind) })).filter((g) => g.rows.length));
  const r = $derived(t.reading), total = $derived(t.chosen.reduce((n, x) => n + x.minutes, 0));
  /** Alınmayanlar ve nedeni. Eksik kalan bir şey varsa liste tamammış gibi görünmez. */
  const aside = $derived(!r || !t.table ? [] : [
    t.table.same && `${t.table.same} süre zaten günlükte`,
    r.merges && `${r.merges} kayıt birleştirme isteğine yazılmış, alınmaz`,
    r.outside && `${r.outside} kayıt başka bir projenin ya da kişinin, alınmaz`,
    r.unread && `${r.unread} kayıt okunamadı`,
    r.hidden && `${r.hidden} kayıt bu anahtarla görünmüyor`,
    r.left && `${shortSpan(r.left)} eksi düzeltmenin karşılığı bu aralıkta yok`,
    t.table.gone.length && `Günlüğe daha önce alınan ${t.table.gone.length} kayıt GitLab’da artık görünmüyor, günlükte duruyor`,
    r.hidden === null && 'Sunucu toplam kayıt sayısını söylemiyor, eksik varsa anlaşılamaz',
  ].filter((x) => typeof x === 'string'));
  const dayOf = (x: TimeRow) => (x.kind === 'changed' ? x.entries[0]!.day : x.day);
  const known = (minutes: number | null) => (minutes === null ? 'süresiz' : shortSpan(minutes));
  /** Günlerin elle yazılmış satırları. Adı benzemese de aynı çalışma olabilir. */
  const written = $derived(Map.groupBy(Object.values(a.state.workEntries).filter((e) => !e.source), (e) => e.day));
  function besideOf({ day }: TimeRow) {
    const all = written.get(day) ?? [], minutes = all.reduce((n, e) => n + (e.minutes ?? 0), 0);
    return all.length ? `O gün günlükte ${all.length} kayıt daha var${minutes ? `, ${shortSpan(minutes)}` : ''}` : '';
  }

  let saving = $state(false);
  // Ekran açılınca ve başka projeye bağlanınca okunur.
  $effect(() => {
    void [a.settings.gitlab.project, a.settings.gitlab.url];
    untrack(() => t.read());
  });
  $effect(() => {
    if (t.missing) untrack(() => onmissing?.());
  });
  async function take(event: SubmitEvent) {
    event.preventDefault();
    if (saving || !t.chosen.length) return;
    saving = true;
    if (await t.take()) ontake?.();
    saving = false;
  }
</script>

<form class="spacedform" onsubmit={take}>
  <p class="small">
    {#if t.busy}Süreler okunuyor…
    {:else if t.missing}Bu GitLab sürümü süre kayıtlarını vermiyor, 15.0 ya da yenisi gerekiyor. Geçmiş günleri Çalışma Günlüğü’ne elle yazabilirsin.
    {:else if r && groups.length}{r.project} projesindeki işlere {fmtFar(r.from, a.today)} – {fmtFar(r.to, a.today)} arasında yazdığın süreler. Seçtiklerin günlüğe alınır, GitLab’da bir şey değişmez.
    {:else if r}{t.table?.same ? 'Son iki ayda yazdığın sürelerin hepsi günlükte.' : `Son iki ayda ${r.project} projesine süre yazmamışsın.`}{/if}
  </p>
  {#if groups.length}
    <div class="timerows">
      {#each groups as g (g.kind)}
        {const open = $derived(g.kind !== 'long'), all = $derived(g.rows.every((x) => t.isOn(x)))}
        <div>
          <div class="pair wrap timehead">
            <h3>{g.title}<span class="count">{g.rows.length}</span></h3>
            {#if open}<button type="button" class="link" onclick={() => t.pick(g.rows, !all)}>{all ? 'Seçimi kaldır' : 'Hepsini seç'}</button>{/if}
            {#if g.hint}<p class="small muted">{g.hint}</p>{/if}
          </div>
          <ul aria-label={g.title}>
            {#each g.rows as x (x.key)}
              {const beside = $derived(x.kind === 'new' ? besideOf(x) : '')}
              <li class="timerow" data-off={!t.isOn(x) || undefined}>
                <input type="checkbox" checked={t.isOn(x)} disabled={!open} aria-label="{fmtFar(dayOf(x), a.today)}, {shortSpan(x.minutes)}, {x.title}" onchange={(e) => t.pick([x], e.currentTarget.checked)}>
                <span class="timeday">{fmtShort(dayOf(x))} <i>{dayShort(dayOf(x))}</i></span>
                <b class="timespan">{shortSpan(x.minutes)}</b>
                <div class="timename">
                  <span class="row"><span class="ell" title={x.note ? `${x.title}\n${x.note}` : x.title}>{x.title}</span><IssueChip link={x.link} /></span>
                  {#if x.note}<span class="small ell">{x.note}</span>{/if}
                  {#if beside}<span class="small">{beside}</span>{/if}
                  {#if x.kind === 'changed'}<span class="small">Günlükte {known(x.entries[0]!.minutes)}{x.on ? '' : ', süresini sen değiştirmişsin'}</span>
                  {:else}{#each x.entries as e (e.id)}<span class="small ell">Günlükte: {e.day === x.day ? '' : `${fmtShort(e.day)} · `}{known(e.minutes)} · {e.title}</span>{/each}{/if}
                </div>
                {#if x.projectId}<span class="tag" style:--pc={colorOf(x.projectId)}><Icon name={iconOf(x.projectId)} /><span>{nameOf(x.projectId)}</span></span>{/if}
              </li>
            {/each}
          </ul>
        </div>
      {/each}
    </div>
  {/if}
  {#if !t.busy}
    <div class="row wrap labeltools">
      {#if !t.missing}<button type="button" class="link" onclick={() => t.read(true)}><Icon name="refresh" />{t.problem ? 'Yeniden dene' : 'Süreleri yeniden oku'}</button>{/if}
      {#if aside.length}<span class="small muted">{aside.join(' · ')}</span>{/if}
    </div>
  {/if}
  {#if t.problem}<p class="small warn" role="alert">{t.problem}</p>{/if}
  <div class="row wrap setupfoot">
    {#if groups.some((g) => g.kind !== 'long')}<button type="submit" class="solid" disabled={saving || !t.chosen.length}>{t.chosen.length ? `${t.chosen.length} kaydı günlüğe al · ${shortSpan(total)}` : 'Seçilenleri günlüğe al'}</button>{/if}
    {@render children?.()}
  </div>
</form>
