<script module lang="ts">
  import type { Prompts } from '../../core/ai-prompts.ts';
  /** Kaydedilmemiş yönergeler. Başka sekmeye ya da ekrana geçince kaybolmaz. */
  const drafts = $state<Partial<Prompts>>({});
</script>

<script lang="ts">
  // Düzenlenebilen yönergeler. Yanıtın biçimi, onay ve veri kuralları burada değildir, hiçbir yönerge onları değiştiremez.
  import { shortMs } from '../../core/ai-log.ts';
  import { DEFAULT_PROMPTS, isEdited, PROMPT_IDS, PROMPT_MAX, PROMPT_NAMES, promptOf, type PromptId } from '../../core/ai-prompts.ts';
  import type { Trial } from '../../core/protocol.ts';
  import { aiOn } from '../lib/advice.svelte.ts';
  import { a } from '../lib/app.svelte.ts';
  import { api } from '../lib/bridge.ts';
  import Icon from '../parts/Icon.svelte';

  /** Alan boş bırakılırsa denenen örnek. */
  const SAMPLES: Prompts = {
    match: 'Sensör kartının kalibrasyonunu yaptım', issue: 'Ölçüm altyapısını geliştirdim', text: 'Test masasında ki vidaları değiştirdm',
    status: 'Kart revizyonu bitti, ölçüm kaldı', day: 'Raporu yazdım, kabloları değiştirdim', notes: 'Eda raporu cumaya kadar gönderecek', ideas: 'Yedek konnektör sipariş edilecek',
  };
  let id = $state<PromptId>('match');
  const saved = $derived(promptOf(a.settings.ai.prompts, id)), text = $derived(drafts[id] ?? saved), dirty = $derived(text.trim() !== saved);
  let sample = $state(''), trying = $state(false), trouble = $state('');
  let trial = $state.raw<Trial | null>(null);
  let turn = 0;
  const cost = ({ ms, tokens }: Trial) => [shortMs(ms), ...(tokens ? [`${(tokens.input + tokens.output).toLocaleString('tr-TR')} token${tokens.guessed ? ', tahmini' : ''}`] : [])].join(' · ');

  function reset() {
    turn++;
    trying = false;
    trouble = '';
    trial = null;
  }
  function pick(to: PromptId) {
    id = to;
    sample = '';
    reset();
  }
  async function save() {
    const now = text.trim();
    await a.set({ ai: { prompts: { ...a.settings.ai.prompts, [id]: now === DEFAULT_PROMPTS[id] ? '' : now } } });
    delete drafts[id];
  }
  async function tryIt(event: SubmitEvent) {
    event.preventDefault();
    if (trying) return;
    reset();
    const now = turn;
    trying = true;
    try {
      const found = await api.tryPrompt(id, text.trim(), sample.trim() || SAMPLES[id]);
      if (now === turn) trial = found;
    } catch (error) {
      if (now === turn) trouble = (error as Error).message;
    }
    if (now === turn) trying = false;
  }
</script>

<div class="promptgrid">
  <nav class="panel promptnav" aria-label="Promptlar">
    {#each PROMPT_IDS as key (key)}
      <button type="button" aria-current={key === id ? 'true' : undefined} onclick={() => pick(key)}>
        <span class="flex">{PROMPT_NAMES[key]}</span>
        {#if drafts[key] !== undefined && drafts[key]!.trim() !== promptOf(a.settings.ai.prompts, key)}<span class="small late">Kaydedilmedi</span>{:else if isEdited(a.settings.ai.prompts, key)}<span class="small muted">Değişti</span>{/if}
      </button>
    {/each}
  </nav>
  <div class="panel spaced">
    <div class="pair wrap">
      <h2>{PROMPT_NAMES[id]}</h2>
      <button type="button" class="link" disabled={text.trim() === DEFAULT_PROMPTS[id]} onclick={() => (drafts[id] = DEFAULT_PROMPTS[id])}><Icon name="undo" />Varsayılana dön</button>
    </div>
    <textarea
      class="field prompttext" aria-label="{PROMPT_NAMES[id]} yönergesi" rows="8" maxlength={PROMPT_MAX} value={text} oninput={(e) => (drafts[id] = e.currentTarget.value)}
      onkeydown={(e) => { if (e.key === 'Escape' && dirty) e.preventDefault(); }}></textarea>
    <p class="small muted">Yanıtın biçimi, onayın ve sunucu sınırları sabittir. Yönerge bunları değiştiremez, GitLab’a yazdıramaz.</p>
    <form class="promptry" onsubmit={tryIt}>
      <div class="pair"><b>Örnekle dene</b><span class="small muted">Günlüğe kaydedilmez</span></div>
      <div class="row">
        <input class="field" aria-label="Örnek metin" placeholder={SAMPLES[id]} maxlength="200" autocomplete="off" bind:value={sample}>
        <button type="submit" class="ghost" disabled={trying || !aiOn()} title={aiOn() ? undefined : 'Önce yapay zekâyı bağla'}><Icon name="spark" />{trying ? 'Deneniyor…' : 'Dene'}</button>
      </div>
      <div class="promptout" role="status">
        {#if trial}
          <ul>{#each trial.lines as line, i (i)}<li>{line}</li>{/each}</ul>
          <span class="small muted">{cost(trial)}</span>
        {:else if trouble}<span class="small warn">{trouble}</span>{/if}
      </div>
    </form>
    <div class="row promptfoot">
      <button type="button" class="link" disabled={!dirty} onclick={() => { delete drafts[id]; }}>Vazgeç</button>
      <button type="button" class="solid" disabled={!dirty} onclick={save}><Icon name="check" />Kaydet</button>
    </div>
  </div>
</div>
