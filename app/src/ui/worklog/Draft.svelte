<script lang="ts">
  // Uyan bir iş çıkmayınca açılabilecek yeni iş. Başlık, şablon ve etiketler tarayıcıdaki forma yazılı gelir, göndermek kullanıcıya kalır.
  // Buradan GitLab’a bir şey yazılmaz, forma geçmek kaydı da değiştirmez.
  import { onMount, untrack, type Snippet } from 'svelte';
  import { labelLine, TITLE_MAX, type TemplateBy } from '../../core/issue-form.ts';
  import { GROUP_NAMES, ORDER, platformsFor } from '../../core/label-plan.ts';
  import { labelName, noLabels, type Group, type PoolIssue } from '../../core/match.ts';
  import type { Id } from '../../core/model.ts';
  import type { FormView } from '../../core/protocol.ts';
  import { sideOf, titleOf, type Adviser } from '../lib/advice.svelte.ts';
  import { api } from '../lib/bridge.ts';
  import Icon from '../parts/Icon.svelte';
  let { adviser, place, text, projectId, mates = [], children, onlink, onopened, onclose }: {
    adviser: Adviser; place: 'add' | 'review';
    /** Taslağın yazıldığı çalışma. */
    text: string; projectId: Id | null;
    /** Aynı işe girecek, seçili öbür kayıtlar. */
    mates?: Id[];
    /** Etiketlerin altında, düğmenin üstünde görünür. */
    children?: Snippet;
    onlink: (issue: PoolIssue) => void;
    /** Form tarayıcıda açıldı. */
    onopened?: () => void;
    /** Yalnız formda kapatılır, panelde yerini kayda bırakır. */
    onclose?: () => void;
  } = $props();

  const id = $props.id(), wide = $derived(place === 'add');
  const advice = $derived(adviser.advice), draft = $derived(advice?.draft), title = $derived(adviser.typed ?? draft?.title ?? '');
  /** Başlık önerilemedi, kullanıcı da henüz tamamlamadı. */
  const missing = $derived(!!draft?.partial && ['', draft.title].includes(title.trim()));
  const name = $derived(draft?.partial ? 'Yeni issue' : 'Yeni issue önerisi');
  let labels = $state(untrack(() => ({ ...noLabels(), ...draft?.labels, team: draft?.team ?? null })));
  /** Elle değiştirilenler. Yeni öneri onlara dokunmaz. */
  const own = new Set<Group | 'team'>();
  /** Ürünün platformlarından en olası üçü. Hangisi olduğu yazılandan anlaşılmıyorsa kullanıcı seçer. */
  const platforms = $derived.by(() => {
    const now = labels.S2, found = draft ? platformsFor(draft.pairs, labels.S3, draft.choices.S2, text, draft.notes, draft.hint).choices : [];
    return now && !found.includes(now) ? [now, ...found] : found;
  });
  /** Elle seçilen şablon: null şablonsuz, undefined kendiliğinden. */
  let chosen = $state<string | null | undefined>();
  let form = $state.raw<FormView | null>(null);
  const WHY: Record<TemplateBy, string> = { own: '', label: 'etiketlere uyuyor', like: 'benzer issue’lar bunu kullanmış', only: '' };
  /** Taslak hazırlanırken gelen, güçlü biçimde uyan işler. Önce bunlar gösterilir. */
  let found = $state.raw<PoolIssue[]>([]);
  /** GitLab’ın son durumuna bakılabildi mi? */
  let fresh = $state(true);
  let note = $state(''), opening = $state(false);
  let box: HTMLElement, titleInput: HTMLTextAreaElement;

  $effect(() => {
    if (!advice?.draft) return;
    const { id, draft: { labels: said, team } } = advice;
    untrack(() => {
      for (const g of ORDER) if (!own.has(g)) labels[g] = said[g];
      if (!own.has('team')) labels.team = team;
    });
    let here = true;
    void api.checkDraft(id).then((r) => { if (here) ({ issues: found, fresh } = r); }, () => {});
    return () => { here = false; };
  });
  // Şablon S1 ile S2’ye bağlıdır, etiket değişince yeniden seçilir.
  $effect(() => {
    let here = true;
    void api.issueForm({ ...labels }, chosen).then((r) => { if (here) form = r; }, () => {});
    return () => { here = false; };
  });
  /** Eski işler de arandı: uyan varsa taslağın üstünde gösterilir, yazılan başlık durur. */
  export async function recheck() {
    if (advice) ({ issues: found, fresh } = await api.checkDraft(advice.id).catch(() => ({ issues: found, fresh })));
  }
  const choices = (all: string[], now: string | null) => (now && !all.includes(now) ? [now, ...all] : all);
  function setLabel(what: Group | 'team', value: string | null) {
    own.add(what);
    labels[what] = value;
    // Ürün değişince önceki ürünün platformu kalmaz.
    if (what === 'S3' && draft && !own.has('S2')) labels.S2 = platformsFor(draft.pairs, value, draft.choices.S2, text, draft.notes).sure;
    if (what === 'S1' || what === 'S2') chosen = undefined;
    note = '';
  }

  /** Uzun başlık alt satıra geçerek görünür ama hep tek satırdır. */
  function write(field: HTMLTextAreaElement) {
    const line = field.value.replace(/\s*[\r\n]+\s*/g, ' ');
    if (line !== field.value) field.value = line;
    adviser.typed = line;
    note = '';
  }
  const useOther = () => { adviser.typed = adviser.other = null; titleInput.focus({ preventScroll: true }); };

  async function again() {
    note = '';
    // Beğenilmeyen, modelin yazdığı başlıktır. Yarım başlangıç ve kullanıcının kendi yazdığı öyle sayılmaz.
    note = (await adviser.again({ place, text, projectId, want: 'draft', asked: true, with: mates, ...(draft && !draft.partial && { avoid: draft.title }) })) ?? '';
  }
  /** Açmadan önce bir kez daha bakılır. Bu arada uyan iş geldiyse önce o gösterilir, sonra kullanıcı yine de açabilir. */
  async function open() {
    if (opening) return;
    opening = true;
    note = '';
    const sure = found.length > 0;
    try {
      const r = await api.openIssueForm(title, advice?.id ?? null, sure, { labels: { ...labels }, ...(chosen !== undefined && { template: chosen }), watch: place === 'review' });
      if (!sure) ({ issues: found, fresh } = r);
      if (r.opened) {
        note = r.paste ? 'Form açıldı. Etiketler adrese sığmadı, panoda: açıklamanın en altına yapıştır.' : 'Form tarayıcıda açıldı.';
        onopened?.();
      }
    } catch (error) {
      note = (error as Error).message;
    }
    opening = false;
  }
  function key(event: KeyboardEvent) {
    // Başlıkta Enter, çalışmayı kaydetmez.
    if (event.key === 'Enter' && event.target === titleInput) event.preventDefault();
    if (event.key !== 'Escape' || !onclose) return;
    event.stopPropagation();
    onclose();
  }
  onMount(() => {
    if (!wide) return;
    titleInput.focus({ preventScroll: true });
    box.scrollIntoView({ block: 'nearest' });
  });
</script>

{#snippet go()}
  <button type="button" class="solid" disabled={opening} onclick={open}>{found.length ? 'Yine de GitLab’da aç' : 'GitLab’da aç'}<Icon name="out" /></button>
{/snippet}
{#snippet retry()}
  <div class="draftmore">
    {#if adviser.busy}
      <span class="row small waiting" role="status">Öneri aranıyor…<button type="button" class="link" onclick={() => adviser.cancel()}><Icon name="x" />İptal et</button></span>
    {:else}<button type="button" class="link" onclick={again}><Icon name="refresh" />Yeniden öner</button>{/if}
  </div>
{/snippet}
{#snippet pick(what: Group | 'team', label: string, all: string[])}
  <select class="field" aria-label={label} value={labels[what] ?? ''} onchange={(e) => setLabel(what, e.currentTarget.value || null)}>
    <option value="">{all.length ? 'Boş' : 'Bilinen etiket yok'}</option>
    {#each all as name (name)}<option value={name}>{what === 'team' ? name : labelName(name)}</option>{/each}
  </select>
{/snippet}

<!-- svelte-ignore a11y_no_noninteractive_element_interactions -->
<div bind:this={box} class={['draftbox', { wide }]} role="group" aria-label={name} onkeydown={key}>
  <div class="pair">
    <h3>{#if wide}<Icon name="spark" />{/if}{name}</h3>
    {#if onclose}<button type="button" class="icon" aria-label="Taslağı kapat" onclick={onclose}><Icon name="x" /></button>{/if}
  </div>
  {#if found.length}
    <div class="draftfound" role="status">
      <p>{found.length > 1 ? 'Uyan işler bulundu.' : 'Bu arada uyan bir iş bulundu.'}</p>
      {#each found as issue (issue.link.url)}
        <div class="foundrow">
          <span><b>#{issue.iid}</b> {titleOf(issue)}{#if sideOf(issue)}<span class="muted"> · {sideOf(issue)}</span>{/if}</span>
          <button type="button" class="accept" aria-label="Bağla, #{issue.iid} {titleOf(issue)}" onclick={() => onlink(issue)}>Bağla</button>
        </div>
      {/each}
    </div>
  {:else}<p class="draftwhy">{wide ? 'Mevcut işler arasında güçlü' : 'Güçlü'} bir eşleşme bulunamadı.</p>{/if}
  <label>Başlık<textarea
    bind:this={titleInput} class="field" rows="1" maxlength={TITLE_MAX} autocomplete="off" placeholder="Ürün | Yapılan iş" aria-describedby={missing ? `${id}-eksik` : undefined}
    value={title} oninput={(e) => write(e.currentTarget)}></textarea></label>
  {#if missing}<p id="{id}-eksik" class="draftside small warn">Başlık önerilemedi. Yapılan işi sen yaz.</p>{/if}
  {#if adviser.other && adviser.other !== title.trim()}<p class="draftside small" role="status">Yeni öneri: {adviser.other} <button type="button" class="link" onclick={useOther}>Bunu kullan</button></p>{/if}
  <div class="draftlabels">
    {#each ORDER as g (g)}
      {const all = $derived(choices(draft?.choices[g] ?? [], labels[g]))}
      <div class="draftlabel">
        <span>{g} <span class="muted">{GROUP_NAMES[g]}</span></span>
        {#if g === 'S2' && platforms.length}
          <div class="platforms" role="group" aria-label="S2 seçenekleri">
            {#each platforms as p (p)}<button type="button" class="pill" aria-pressed={labels.S2 === p} title={p} onclick={() => setLabel('S2', labels.S2 === p ? null : p)}>{labelName(p)}</button>{/each}
            {#if all.length > platforms.length}
              <select class="field morepick" aria-label="S2 etiketi" title="Bütün platformlar" onchange={(e) => { setLabel('S2', e.currentTarget.value || null); e.currentTarget.value = ''; }}>
                <option value="">Diğer</option>
                {#each all as name (name)}<option value={name}>{labelName(name)}</option>{/each}
              </select>
            {/if}
            {#if !labels.S2}<span class="small which">Hangisi?</span>{/if}
          </div>
        {:else}{@render pick(g, `${g} etiketi`, all)}{/if}
      </div>
    {/each}
    {#if draft?.plain.length || labels.team}
      <div class="draftlabel"><span>Takım</span>{@render pick('team', 'Takım etiketi', choices(draft?.plain ?? [], labels.team))}</div>
    {/if}
    {#if form?.names.length}
      <div class="draftlabel">
        <span>Şablon</span>
        <select class="field" aria-label="Şablon" title={(form.by && WHY[form.by]) || undefined} value={form.template ?? ''} onchange={(e) => { chosen = e.currentTarget.value || null; note = ''; }}>
          <option value="">Şablonsuz</option>
          {#each form.names as name (name)}<option value={name}>{name}</option>{/each}
        </select>
      </div>
    {/if}
  </div>
  {#if form?.problem}<p class="draftside small warn">Şablonlar okunamadı. {form.problem}</p>{/if}
  {#if form?.adds.length}<p class="draftside small muted">Açıklamanın en altına: <code>{labelLine(form.adds)}</code></p>{/if}
  {@render children?.()}
  <div class="draftfoot">
    {#if wide}{@render retry()}{@render go()}{:else}{@render go()}{@render retry()}{/if}
  </div>
  <p class="draftnote small">
    <span role="status">{note}</span>
    {#if !fresh}GitLab’daki son duruma bakılamadı, eldeki bilgiyle hazırlandı.{/if}
    {missing ? '' : `Başlık${form?.template ? ', şablon' : ''} ve etiketler hazır gelir. `}Son onayı GitLab’da sen verirsin.
  </p>
</div>
