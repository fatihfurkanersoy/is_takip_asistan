<script lang="ts">
  // Uyan bir iş çıkmayınca açılabilecek yeni iş. Başlık, tarayıcıdaki forma yazılı gelir; etiketleri eklemek ve göndermek kullanıcıya kalır.
  // Buradan GitLab’a bir şey yazılmaz, forma geçmek kaydı da değiştirmez.
  import { onMount, untrack } from 'svelte';
  import { TITLE_MAX } from '../../core/issue-form.ts';
  import { GROUPS, noLabels, type Group, type PoolIssue } from '../../core/match.ts';
  import type { Id } from '../../core/model.ts';
  import { titleOf, whoOf, type Adviser } from '../lib/advice.svelte.ts';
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

  const wide = $derived(place === 'add');
  const advice = $derived(adviser.advice), draft = $derived(advice?.draft);
  let title = $state(untrack(() => draft?.title ?? '')), labels = $state(untrack(() => ({ ...noLabels(), ...draft?.labels })));
  /** Elle değiştirilen gruplar. Yeni öneri onlara dokunmaz. */
  const own = new Set<Group>();
  /** Taslak hazırlanırken gelen, güçlü biçimde uyan işler. Önce bunlar gösterilir. */
  let found = $state.raw<PoolIssue[]>([]);
  /** GitLab’ın son durumuna bakılabildi mi? */
  let fresh = $state(true);
  let note = $state(''), opening = $state(false);
  let box: HTMLElement, titleInput: HTMLInputElement;

  $effect(() => {
    if (!advice?.draft) return;
    const { id, draft: { title: name, labels: said } } = advice;
    untrack(() => {
      title = name;
      for (const g of GROUPS) if (!own.has(g)) labels[g] = said[g];
    });
    let here = true;
    void api.checkDraft(id).then((r) => { if (here) ({ issues: found, fresh } = r); }, () => {});
    return () => { here = false; };
  });
  const choices = (g: Group) => { const all = draft?.choices[g] ?? [], now = labels[g]; return now && !all.includes(now) ? [now, ...all] : all; };
  function setLabel(g: Group, value: string) {
    own.add(g);
    labels[g] = value || null;
    note = '';
  }

  async function again() {
    note = '';
    note = (await adviser.again({ place, text, projectId, want: 'draft', asked: true, avoid: title })) ?? '';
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
    if (event.key === 'Enter' && (event.target as HTMLElement).tagName === 'INPUT') event.preventDefault();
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
<div bind:this={box} class={['draftbox', { wide }]} role="group" aria-label="Yeni issue önerisi" onkeydown={key}>
  <div class="pair">
    <h3>{#if wide}<Icon name="spark" />{/if}Yeni issue önerisi</h3>
    {#if onclose}<button type="button" class="icon" aria-label="Taslağı kapat" onclick={onclose}><Icon name="x" /></button>{/if}
  </div>
  {#if found.length}
    <div class="draftfound" role="status">
      <p>Bu arada uyan bir iş bulundu.</p>
      {#each found as issue (issue.link.url)}
        <div class="foundrow">
          <span><b>#{issue.iid}</b> {titleOf(issue)}{#if whoOf(issue)}<span class="muted"> · {whoOf(issue)}</span>{/if}</span>
          <button type="button" class="accept" aria-label="Bağla, #{issue.iid} {titleOf(issue)}" onclick={() => onlink(issue)}>Bağla</button>
        </div>
      {/each}
    </div>
  {:else}<p class="draftwhy">{wide ? 'Mevcut işler arasında güçlü' : 'Güçlü'} bir eşleşme bulunamadı.</p>{/if}
  <label>Başlık<input bind:this={titleInput} class="field" maxlength={TITLE_MAX} autocomplete="off" placeholder="Ürün | Yapılan iş" bind:value={title}></label>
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
    {wide ? 'Başlık tarayıcıda hazır gelir. Etiketleri ve son onayı GitLab’da sen verirsin.' : 'Başlık hazır gelir. Etiketleri GitLab’da ekleyip issue’yu sen oluşturursun.'}
  </p>
</div>
