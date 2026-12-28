<script lang="ts">
  // Son otuz günün yapay zekâ işlemleri. Yazılan metin, isteğin gövdesi ve yanıt burada durmaz; geçmiş modele de gitmez.
  import { onMount } from 'svelte';
  import { END_NAMES, EVERY_ROW, FAILED, filterLog, noLog, PLACE_NAMES, SPEED, shortMs, type AiEnd, type AiPlace, type AiRow, type LogFilter } from '../../core/ai-log.ts';
  import { PROMPT_IDS, PROMPT_NAMES, type PromptId } from '../../core/ai-prompts.ts';
  import { clock, dayAt, fmtDay, instant, minutesAt, yearOf } from '../../core/dates.ts';
  import { titleOf } from '../lib/advice.svelte.ts';
  import { a, attempt } from '../lib/app.svelte.ts';
  import { api } from '../lib/bridge.ts';
  import Icon from '../parts/Icon.svelte';
  import Sure from '../parts/Sure.svelte';

  const PAGE = 40;
  let log = $state.raw(noLog()), f = $state.raw<LogFilter>(EVERY_ROW), most = $state(PAGE);
  let picked = $state<string | null>(null), view = $state<'prompt' | 'context' | null>(null);
  const load = () => attempt(async () => { log = await api.aiLog(); });
  onMount(() => void load());
  const found = $derived(filterLog(log.rows, f, instant(a.today))), days = $derived([...Map.groupBy(found.slice(0, most), (r) => dayAt(r.at))]);
  const row = $derived(found.find((r) => r.id === picked) ?? found[0]);
  // Süzgeçte yalnız geçmişte geçenler ve seçili olan görünür.
  const present = <T extends string>(all: readonly T[], of: (r: AiRow) => T, now: string | null) => all.filter((x) => x === now || log.rows.some((r) => of(r) === x));
  const keys = <T extends string>(names: Record<T, string>) => Object.keys(names) as T[];
  const set = (patch: Partial<LogFilter>) => {
    f = { ...f, ...patch };
    most = PAGE;
  };
  const valueOf = (e: Event) => (e.currentTarget as HTMLSelectElement).value;
  const time = (r: AiRow) => clock(minutesAt(r.at)), n = (x: number) => x.toLocaleString('tr-TR');
  const about = (r: AiRow) => r.job === 'match' || r.job === 'issue' || r.job === 'text';
  /** Geçmişte işin yalnız numarası durur, adı bilinen işlerden okunur. */
  let name = $state('');
  $effect(() => {
    const iid = row?.iid;
    name = '';
    if (!iid) return;
    let here = true;
    void api.findIssues(`#${iid}`, 'local').then(({ issues: [i] }) => { if (here && i?.iid === iid) name = titleOf(i); }, () => {});
    return () => { here = false; };
  });
  const facts = $derived<[string, string][]>(!row ? [] : [
    ...(about(row) ? ([['Yerelde taranan iş', n(row.scanned)], ['Modele gönderilen iş', n(row.sent)], ['Kullanılan tercih', n(row.prefs)]] as [string, string][]) : []),
    ...(row.tokens ? ([['Girdi', `${n(row.tokens.input)} token`], ['Yanıt', `${n(row.tokens.output)} token`], ['Toplam', `${n(row.tokens.input + row.tokens.output)} token${row.tokens.guessed ? ', tahmini' : ''}`]] as [string, string][]) : []),
    ['Prompt sürümü', row.version], ...(row.shortened ? ([['Kısaltma', 'Uygulandı']] as [string, string][]) : []),
  ]);
  const context = $derived<[string, number][]>(!row ? [] : [
    [about(row) ? 'Çalışma metni' : 'Kayıt', row.records], ['Aday iş', row.sent], ['Proje etiketi', row.labels], ['Tercih', row.prefs], ['Yönerge', row.parts.length],
  ]);
  const clear = () => attempt(async () => {
    await api.clearAiLog();
    picked = view = null;
    await load();
  });
</script>

<div class="historygrid">
  <div class="panel spaced">
    <div class="row wrap logfilters">
      <select class="field" aria-label="Tarih" value={String(f.days)} onchange={(e) => set({ days: Number(valueOf(e)) as LogFilter['days'] })}>
        <option value="0">Son 30 gün</option><option value="7">Son 7 gün</option><option value="1">Bugün</option>
      </select>
      <select class="field" aria-label="İşlem türü" value={f.job ?? ''} onchange={(e) => set({ job: (valueOf(e) || null) as PromptId | null })}>
        <option value="">Tüm işlemler</option>{#each present(PROMPT_IDS, (r) => r.job, f.job) as x (x)}<option value={x}>{PROMPT_NAMES[x]}</option>{/each}
      </select>
      <select class="field" aria-label="Kaynak ekran" value={f.place ?? ''} onchange={(e) => set({ place: (valueOf(e) || null) as AiPlace | null })}>
        <option value="">Tüm ekranlar</option>{#each present(keys(PLACE_NAMES), (r) => r.place, f.place) as x (x)}<option value={x}>{PLACE_NAMES[x]}</option>{/each}
      </select>
      <select class="field" aria-label="Süre" value={f.speed ?? ''} onchange={(e) => set({ speed: (valueOf(e) || null) as LogFilter['speed'] })}>
        <option value="">Tüm süreler</option><option value="fast">{SPEED.fast / 1000} sn’den kısa</option><option value="slow">{SPEED.slow / 1000} sn’den uzun</option>
      </select>
      <select class="field" aria-label="Sonuç" value={f.end ?? ''} onchange={(e) => set({ end: (valueOf(e) || null) as LogFilter['end'] })}>
        <option value="">Tüm sonuçlar</option>{#if f.end === 'failed' || log.rows.some((r) => FAILED.includes(r.end))}<option value="failed">Yanıt alınamayanlar</option>{/if}
        {#each present(keys<AiEnd>(END_NAMES), (r) => r.end, f.end) as x (x)}<option value={x}>{END_NAMES[x]}</option>{/each}
      </select>
    </div>
    {#each days as [day, rows] (day)}
      <div>
        <h3 class="logday">{fmtDay(day)} {yearOf(day)}</h3>
        <div class="airow airowhead" aria-hidden="true"><span>Saat</span><span>İşlem</span><span>Süre</span><span>Sonuç</span></div>
        {#each rows as r (r.id)}
          <button
            type="button" class="airow" aria-pressed={r === row} aria-label="{time(r)}, {PROMPT_NAMES[r.job]}, {PLACE_NAMES[r.place]}, {shortMs(r.ms)}, {END_NAMES[r.end]}" onclick={() => (picked = r.id)}>
            <span>{time(r)}</span><span class="ainame">{PROMPT_NAMES[r.job]}<span class="small">{PLACE_NAMES[r.place]}</span></span><span>{r.ms ? shortMs(r.ms) : '–'}</span><span class={{ late: FAILED.includes(r.end) }}>{END_NAMES[r.end]}</span>
          </button>
        {/each}
      </div>
    {:else}<p class="stub">{log.rows.length ? 'Filtrelere uyan işlem yok.' : 'Henüz işlem yok. Öneri ve özet istekleri burada görünür.'}</p>{/each}
    {#if found.length > most}<button type="button" class="link" onclick={() => (most += PAGE)}>Daha eski işlemler<Icon name="fold" /></button>{/if}
  </div>
  {#if row}
    <section class="panel spaced aidetail" aria-label="İşlem ayrıntısı">
      <div><h2>İşlem ayrıntısı</h2><p class="small muted">{time(row)} · {PLACE_NAMES[row.place]} · {END_NAMES[row.end]}</p></div>
      {#if row.iid}<p class="row aiissue"><Icon name="git" /><b>#{row.iid}</b><span class="ell">{name}</span></p>{/if}
      <dl>{#each facts as [k, v] (k)}<div><dt>{k}</dt><dd>{v}</dd></div>{/each}</dl>
      <div class="pair">
        <button type="button" class="link" aria-expanded={view === 'prompt'} onclick={() => (view = view === 'prompt' ? null : 'prompt')}><Icon name="code" />Promptu gör</button>
        <button type="button" class="link" aria-expanded={view === 'context'} onclick={() => (view = view === 'context' ? null : 'context')}><Icon name="chart" />Bağlamı gör</button>
      </div>
      {#if view === 'prompt'}
        <!-- svelte-ignore a11y_no_noninteractive_tabindex -->
        <pre class="promptshown" tabindex="0" aria-label="Kullanılan yönerge">{log.texts[row.version] ?? 'Bu sürümün metni artık durmuyor.'}</pre>
      {:else if view === 'context'}
        <dl>{#each context as [k, v] (k)}<div><dt>{k}</dt><dd>{n(v)}</dd></div>{/each}</dl>
        <p class="small muted">Yalnız türleri ve sayıları tutulur, metinler saklanmaz.</p>
      {/if}
    </section>
  {/if}
</div>
<div class="pair wrap">
  <p class="small muted">Son 30 gün · İşlem geçmişi önerilere dahil edilmez.</p>
  <Sure label="Geçmişi temizle" question="İşlem geçmişi silinsin mi? Tercihlerin ve kayıtların durur." action="Sil" disabled={!log.rows.length} onsure={clear} />
</div>
