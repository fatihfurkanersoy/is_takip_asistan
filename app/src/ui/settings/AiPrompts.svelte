<script module lang="ts">
  import type { PromptId, PromptTexts } from '../../core/ai-prompts.ts';
  /** Kaydedilmemiş bölümler. Başka sekmeye ya da ekrana geçince kaybolmaz. */
  const drafts = $state<Partial<Record<PromptId, Partial<PromptTexts>>>>({});
</script>

<script lang="ts">
  // Yönergelerin tamamı düzenlenir: başlangıç, kullanıcının talimatları, yanıt biçimi ve bitiş. Kod bunlara cümle eklemez.
  // İş numarası, yetki, yanıtın okunması ve onay buradan değişmez.
  import { shortMs } from '../../core/ai-log.ts';
  import { DEFAULTS, isEdited, lostFields, PROMPT_IDS, PROMPT_MAX, PROMPT_NAMES, PROMPT_SAMPLES, SECTIONS, SHAPE, textsOf, withTexts, type Section } from '../../core/ai-prompts.ts';
  import type { PromptPreview, Trial } from '../../core/protocol.ts';
  import { aiOn } from '../lib/advice.svelte.ts';
  import { a } from '../lib/app.svelte.ts';
  import { api } from '../lib/bridge.ts';
  import Icon from '../parts/Icon.svelte';

  const NAMES: Record<Section, string> = { start: 'Başlangıç', own: 'Benim talimatlarım', end: 'Yanıt biçimi ve bitiş' };
  /** Bölüm değişirse ne bozulabilir? */
  const RISKS: Partial<Record<Section, string>> = {
    start: 'Modele, yazdıklarının komut değil veri olduğunu burası söyler. Değişirse günlükteki bir cümle yönerge sanılabilir.',
    end: `Asistan yanıtı bu biçimde okur, ${SHAPE} yerine alanlar yazılır. Değişirse öneri çıkmayabilir. İş numarası, yetki ve onay denetimi bundan etkilenmez.`,
  };
  let id = $state<PromptId>('match');
  /** Açılan başlangıç ve bitiş. */
  let shown = $state<Partial<Record<Section, boolean>>>({});
  const saved = $derived(textsOf(a.settings.ai, id)), now = $derived<PromptTexts>({ ...saved, ...drafts[id] });
  const unsaved = (key: PromptId) => { const old = textsOf(a.settings.ai, key), d = drafts[key]; return !!d && SECTIONS.some((x) => d[x] !== undefined && d[x].trim() !== old[x]); };
  const dirty = $derived(unsaved(id)), sections = $derived(SECTIONS.filter((x) => DEFAULTS[id][x])), lost = $derived(lostFields(now, id));
  const write = (x: Section, text: string) => (drafts[id] = { ...drafts[id], [x]: text });

  let sample = $state(''), trying = $state(false), trouble = $state('');
  let trial = $state.raw<Trial | null>(null);
  let turn = 0;
  const number = (n: number) => n.toLocaleString('tr-TR');
  const cost = ({ ms, tokens }: Trial) => [shortMs(ms), ...(tokens ? [`${number(tokens.input + tokens.output)} token${tokens.guessed ? ', tahmini' : ''}`] : [])].join(' · ');

  function reset() {
    turn++;
    trying = false;
    trouble = '';
    trial = null;
  }
  function pick(to: PromptId) {
    id = to;
    sample = '';
    shown = {};
    reset();
  }
  async function save() {
    await a.set({ ai: withTexts(a.settings.ai, id, now) });
    delete drafts[id];
  }
  async function tryIt(event: SubmitEvent) {
    event.preventDefault();
    if (trying) return;
    reset();
    const mine = turn;
    trying = true;
    try {
      const found = await api.tryPrompt(id, $state.snapshot(now), sample.trim());
      if (mine === turn) trial = found;
    } catch (error) {
      if (mine === turn) trouble = (error as Error).message;
    }
    if (mine === turn) trying = false;
  }

  // Önizleme. Gerçek isteği kuran koddan gelir, istek göndermez.
  let viewing = $state(false), together = $state(false), preview = $state.raw<PromptPreview | null>(null), blocked = $state('');
  /** Günlükte bu üçü tek istekte birlikte sorulur, açık olanlar kadar. */
  const joins = $derived({ match: a.settings.ai.drafts || a.settings.ai.wording, issue: a.settings.ai.drafts, text: a.settings.ai.wording }[id as string] ?? false);
  $effect(() => {
    if (!viewing) return;
    const ask = [id, $state.snapshot(now), sample.trim(), together && joins] as const;
    let here = true;
    const show = (found: PromptPreview | null, why = '') => {
      if (!here) return;
      preview = found;
      blocked = why;
    };
    const timer = setTimeout(() => void api.previewPrompt(...ask).then(show, (error: Error) => show(null, error.message)), 150);
    return () => { here = false; clearTimeout(timer); };
  });
</script>

{#snippet shownText(name: string, text: string)}
  <h4>{name}</h4>
  <!-- svelte-ignore a11y_no_noninteractive_tabindex -->
  <pre class="promptshown" tabindex="0" aria-label={name}>{text}</pre>
{/snippet}

<div class="promptgrid">
  <nav class="panel promptnav" aria-label="Promptlar">
    {#each PROMPT_IDS as key (key)}
      <button type="button" aria-current={key === id ? 'true' : undefined} onclick={() => pick(key)}>
        <span class="flex">{PROMPT_NAMES[key]}</span>
        {#if unsaved(key)}<span class="small late">Kaydedilmedi</span>{:else if isEdited(a.settings.ai, key)}<span class="small muted">Değişti</span>{/if}
      </button>
    {/each}
  </nav>
  <div class="panel spaced prompteditor">
    <h2>{PROMPT_NAMES[id]}</h2>
    {#each sections as x (x)}
      {const open = $derived(x === 'own' || !!shown[x])}
      <section class="promptpart">
        <div class="pair">
          {#if x === 'own'}<h3>{NAMES[x]}</h3>
          {:else}<button type="button" class="link partname" aria-expanded={open} onclick={() => (shown = { ...shown, [x]: !open })}><Icon name="fold" />{NAMES[x]}{#if !open && now[x].trim() !== DEFAULTS[id][x]}<span class="small muted">Değişti</span>{/if}</button>{/if}
          {#if open}<button type="button" class="link" aria-label="Varsayılana dön, {NAMES[x]}" disabled={now[x].trim() === DEFAULTS[id][x]} onclick={() => write(x, DEFAULTS[id][x])}><Icon name="undo" />Varsayılana dön</button>{/if}
        </div>
        {#if open}
          <textarea
            class={['field prompttext', { side: x !== 'own' }]} aria-label="{PROMPT_NAMES[id]}, {NAMES[x]}" maxlength={PROMPT_MAX} value={now[x]} oninput={(e) => write(x, e.currentTarget.value)}
            onkeydown={(e) => { if (e.key === 'Escape' && dirty) e.preventDefault(); }}></textarea>
          {#if RISKS[x]}<p class="small muted">{RISKS[x]}</p>{/if}
          {#if x === 'end' && lost.length}<p class="small warn">Yanıtta beklenen {lost.map((f) => `“${f}”`).join(', ')} artık yazmıyor. Yanıt okunamazsa yalnız Asistan’ın kendi bulduğu görünür.</p>{/if}
          {#if !now[x].trim()}<p class="small muted">Boş bırakırsan varsayılan metin gider.</p>{/if}
        {:else}<p class="small muted partline">{now[x]}</p>{/if}
      </section>
    {/each}
    <form class="promptry" onsubmit={tryIt}>
      <div class="pair"><b>Örnekle dene</b><span class="small muted">Hiçbir kayda yazılmaz</span></div>
      <div class="row wrap">
        {#if id !== 'probe'}<input class="field" aria-label="Örnek metin" placeholder={PROMPT_SAMPLES[id]} maxlength="200" autocomplete="off" bind:value={sample}>{/if}
        <button type="submit" class="ghost" disabled={trying || !aiOn()} title={aiOn() ? undefined : 'Önce yapay zekâyı bağla'}><Icon name="spark" />{trying ? 'Deneniyor…' : 'Dene'}</button>
        <button type="button" class="ghost" aria-expanded={viewing} onclick={() => (viewing = !viewing)}><Icon name="eye" />Modele gidecek metin</button>
      </div>
      <div class="promptout" role="status">
        {#if trial}
          <ul>{#each trial.lines as line, i (i)}<li>{line}</li>{/each}</ul>
          <span class="small muted">{cost(trial)}</span>
        {:else if trouble}<span class="small warn">{trouble}</span>{/if}
      </div>
    </form>
    {#if viewing}
      <section class="promptview" aria-label="Modele gidecek metin">
        <div class="pair wrap">
          <h3>Modele gidecek metin</h3>
          {#if joins}
            <div class="row views">
              <button type="button" class="mini" aria-pressed={!together} onclick={() => (together = false)}>Tek başına</button>
              <button type="button" class="mini" aria-pressed={together} onclick={() => (together = true)}>Günlükte birlikte</button>
            </div>
          {/if}
        </div>
        {#if preview}
          {const { system, user, body, filled, tokens, room, known, fits, cuts } = $derived(preview)}
          <p class={['small', fits ? 'muted' : 'warn']}>
            {#if !fits}Sığmıyor, bu istek gönderilmez. {/if}Tahmini {number(tokens)} token{#if room !== null}, ayrılan yer {number(room)}{/if}{#if !known}. Modelin sınırı bilinmiyor, “Hafıza ve bağlam”da yazabilirsin{/if}
          </p>
          {#if cuts.length}<p class="small late">Sığsın diye çıkarılan: {cuts.join(', ')}. Yönergeler kısalmaz.</p>{/if}
          {#if system}{@render shownText('Sistem metni', system)}{/if}
          {@render shownText('Kullanıcı metni', user)}
          {#if filled.length}
            <h4>Doldurulan yerler</h4>
            <dl class="promptfilled">{#each filled as [name, value] (name)}<div><dt>{name}</dt><dd>{value}</dd></div>{/each}</dl>
          {/if}
          {@render shownText('İsteğin ayarları ve yanıt şeması', body)}
        {:else if blocked}<p class="small warn">{blocked}</p>{/if}
      </section>
    {/if}
    <div class="row promptfoot">
      <button type="button" class="link" disabled={!dirty} onclick={() => { delete drafts[id]; }}>Vazgeç</button>
      <button type="button" class="solid" disabled={!dirty} onclick={save}><Icon name="check" />Kaydet</button>
    </div>
  </div>
</div>
