<script lang="ts">
  // Uyan bir iş çıkmayınca açılabilecek yeni iş. Başlık, tarayıcıdaki forma yazılı gelir; etiketleri eklemek ve göndermek kullanıcıya kalır.
  // Buradan GitLab’a bir şey yazılmaz, forma geçmek kaydı da değiştirmez.
  import { onMount, untrack } from 'svelte';
  import { TITLE_MAX } from '../../core/issue-form.ts';
  import { GROUPS, noLabels, type Group, type PoolIssue } from '../../core/match.ts';
  import type { Id } from '../../core/model.ts';
  import { sideOf, titleOf, type Adviser } from '../lib/advice.svelte.ts';
  import { api } from '../lib/bridge.ts';
  import Icon from '../parts/Icon.svelte';
  let { adviser, place, text, projectId, onlink, onclose }: {
    adviser: Adviser; place: 'add' | 'review';
    /** Taslağın yazıldığı çalışma. */
    text: string; projectId: Id | null;
    onlink: (issue: PoolIssue) => void;
    /** Yalnız formda kapatılır, panelde yerini kayda bırakır. */
    onclose?: () => void;
  } = $props();

  const id = $props.id(), wide = $derived(place === 'add');
  const advice = $derived(adviser.advice), draft = $derived(advice?.draft), title = $derived(adviser.typed ?? draft?.title ?? '');
  /** Başlık önerilemedi, kullanıcı da henüz tamamlamadı. */
  const missing = $derived(!!draft?.partial && ['', draft.title].includes(title.trim()));
  const name = $derived(draft?.partial ? 'Yeni issue' : 'Yeni issue önerisi');
  let labels = $state(untrack(() => ({ ...noLabels(), ...draft?.labels })));
  /** Elle değiştirilen gruplar. Yeni öneri onlara dokunmaz. */
  const own = new Set<Group>();
  /** Taslak hazırlanırken gelen, güçlü biçimde uyan işler. Önce bunlar gösterilir. */
  let found = $state.raw<PoolIssue[]>([]);
  /** GitLab’ın son durumuna bakılabildi mi? */
  let fresh = $state(true);
  let note = $state(''), opening = $state(false);
  let box: HTMLElement, titleInput: HTMLTextAreaElement;

  $effect(() => {
    if (!advice?.draft) return;
    const { id, draft: { labels: said } } = advice;
    untrack(() => { for (const g of GROUPS) if (!own.has(g)) labels[g] = said[g]; });
    let here = true;
    void api.checkDraft(id).then((r) => { if (here) ({ issues: found, fresh } = r); }, () => {});
    return () => { here = false; };
  });
  /** Eski işler de arandı: uyan varsa taslağın üstünde gösterilir, yazılan başlık durur. */
  export async function recheck() {
    if (advice) ({ issues: found, fresh } = await api.checkDraft(advice.id).catch(() => ({ issues: found, fresh })));
  }
  const choices = (g: Group) => { const all = draft?.choices[g] ?? [], now = labels[g]; return now && !all.includes(now) ? [now, ...all] : all; };
  function setLabel(g: Group, value: string) {
    own.add(g);
    labels[g] = value || null;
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
    note = (await adviser.again({ place, text, projectId, want: 'draft', asked: true, ...(draft && !draft.partial && { avoid: draft.title }) })) ?? '';
  }
  async function copy() {
    note = await api.copyLabels(GROUPS.flatMap((g) => labels[g] ?? [])).then(() => 'Etiketler kopyalandı.', (error: Error) => error.message);
  }
  /** Açmadan önce bir kez daha bakılır. Bu arada uyan iş geldiyse önce o gösterilir, sonra kullanıcı yine de açabilir. */
  async function open() {
    if (opening) return;
    opening = true;
    note = '';
    const sure = found.length > 0;
    try {
      const r = await api.openIssueForm(title, advice?.id ?? null, sure);
      if (!sure) ({ issues: found, fresh } = r);
      if (r.opened) note = 'Form tarayıcıda açıldı.';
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
    {#each GROUPS as g (g)}
      <label>
        {g}
        <select class="field" aria-label="{g} etiketi" value={labels[g] ?? ''} onchange={(e) => setLabel(g, e.currentTarget.value)}>
          <option value="">{choices(g).length ? 'Boş' : 'Bilinen etiket yok'}</option>
          {#each choices(g) as name (name)}<option value={name}>{name}</option>{/each}
        </select>
      </label>
    {/each}
  </div>
  <div class="draftfoot">
    {#if wide}{@render retry()}{/if}
    {#if !wide}{@render go()}{/if}
    <button type="button" class={wide ? 'ghost' : 'link'} onclick={copy}><Icon name="copy" />Etiketleri kopyala</button>
    {#if wide}{@render go()}{:else}{@render retry()}{/if}
  </div>
  <p class="draftnote small">
    <span role="status">{note}</span>
    {#if !fresh}GitLab’daki son duruma bakılamadı, eldeki bilgiyle hazırlandı.{/if}
    {wide ? 'Başlık tarayıcıda hazır gelir. Etiketleri ve son onayı GitLab’da sen verirsin.' : `${missing ? '' : 'Başlık hazır gelir. '}Etiketleri GitLab’da ekleyip issue’yu sen oluşturursun.`}
  </p>
</div>
