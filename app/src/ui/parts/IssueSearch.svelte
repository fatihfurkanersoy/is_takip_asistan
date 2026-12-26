<script lang="ts">
  // GitLab işini elle bulmak: numarası, bağlantısı ya da adından bir parça yazılır.
  // Bilinen işlerin içinde arar, yapay zekâ ve ağ olmadan da çalışır. Yazma durunca bilgi tazelenir, hiçbir iş bulunamazsa GitLab’da kendiliğinden bir kez aranır.
  // Bulunanların yanında eski ve kapalı işler de isteniyorsa kullanıcı düğmeyle arar.
  import { tick, untrack } from 'svelte';
  import { LIMITS } from '../../core/assist-limits.ts';
  import { DONE_NAMES, issueIn, type PoolIssue } from '../../core/match.ts';
  import type { FindHow, FoundIssues } from '../../core/protocol.ts';
  import { hasProject, sideOf, titleOf } from '../lib/advice.svelte.ts';
  import { a } from '../lib/app.svelte.ts';
  import { api } from '../lib/bridge.ts';
  import Icon from './Icon.svelte';
  let { text = $bindable(), label, placeholder, floating = false, recent = true, chosen = false, openOnly = false, near = [], onpick }: {
    text: string; label: string; placeholder: string;
    /** Liste, alandayken sayfanın üstünde açılır. Değilse altında durur. */
    floating?: boolean;
    /** Alan boşken son kullanılanlar da görünsün mü? */
    recent?: boolean;
    /** Alanda seçilmiş iş yazıyor, aranan bir metin değil: liste boş alandaki gibi açılır, yazmaya başlayınca eskisi silinir. */
    chosen?: boolean;
    /** Kapalı ve tamamlanmış iş gösterilmez, numarası yazılırsa gösterilir. */
    openOnly?: boolean;
    /** Alan boşken son kullanılanların yerine gösterilecek yakın işler. */
    near?: PoolIssue[];
    onpick: (issue: PoolIssue) => void;
  } = $props();

  const id = $props.id();
  const clear = $derived(chosen ? 'GitLab bağını kaldır' : 'Aramayı temizle');
  let input: HTMLInputElement, list = $state<HTMLElement>();
  let open = $state(false), active = $state(-1);
  let found = $state.raw<FoundIssues & { of: string | null }>({ of: null, issues: [], more: 0, read: 'project', problem: null, asked: false });
  /** Yazma durdu, bilgi tazeleniyor. */
  let fresh = $state<string | null>(null);
  /** GitLab’da aranan metin. Aynı metin için bir kez aranır, sonucu alandan çıkıp dönünce de durur. */
  let server = $state.raw<{ of: string; busy: boolean } | null>(null);
  const typed = $derived(chosen ? '' : text.trim()), isNumber = $derived(/^#?\d+$/.test(typed));
  const issues = $derived(!typed && near.length ? near : found.of === null || !typed === !!found.of ? [] : openOnly && !isNumber && !issueIn(typed) ? found.issues.filter((i) => !i.done) : found.issues);
  const empty = $derived(!!typed && found.of === typed && !issues.length);
  const shown = $derived((floating ? open : !!typed || recent || near.length > 0) && (issues.length > 0 || empty));
  const asked = $derived(!!typed && server?.of === typed), canAsk = $derived(!asked && hasProject() && (isNumber || (typed.match(/\p{L}/gu)?.length ?? 0) >= 3));
  const note = $derived(
    !typed ? '' : (asked && server!.busy) || (empty && fresh === typed) ? 'GitLab’da aranıyor…' : found.of !== typed ? '' : found.problem && asked ? found.problem
    : empty ? (asked ? 'GitLab’da da bulunamadı. Numarasını ya da bağlantısını yazabilirsin.' : found.read === 'none' && hasProject() ? 'GitLab işleri henüz okunmadı.' : 'Bilinen işler arasında bulunamadı. Numarasını ya da bağlantısını yazabilirsin.')
    : found.more ? `${found.more} iş daha var, aramayı daralt.` : '');

  let turn = 0;
  async function look(how: FindHow) {
    const of = typed;
    // GitLab’da arandıysa eldeki işlerin daha kısa listesi onun yerine geçmez.
    if (how !== 'server' && server?.of === of) return;
    const now = ++turn;
    if (how === 'server') server = { of, busy: true };
    else if (how === 'fresh') fresh = of;
    const r = await api.findIssues(of, how).catch(() => null);
    if (fresh === of) fresh = null;
    if (server?.of === of ? how === 'server' : r?.asked && typed === of) server = r && { of, busy: false };
    if (!r || now !== turn) return;
    // Sonuç tazelenirken klavyeyle gelinen iş kalıyorsa seçili kalır.
    const kept = issues[active]?.link.url;
    found = { ...r, of };
    active = kept ? r.issues.findIndex((i) => i.link.url === kept) : -1;
  }
  $effect(() => {
    const now = typed;
    if (floating && !open) return;
    if (untrack(() => server?.of === now)) return;
    server = null;
    untrack(() => void look('local'));
    // Bağlantı ve bilinen numara yerelde çözülür. Yazma durunca bilgi tazelenir, bulunamayan iş GitLab’da aranır.
    if (/^#?\d+$/.test(now) ? !hasProject() : now.length < 3 || issueIn(now)) return;
    const timer = setTimeout(() => void look('fresh'), LIMITS.quiet);
    return () => clearTimeout(timer);
  });
  function askServer() {
    input.focus();
    void look('server');
  }

  function pick(issue: PoolIssue) {
    open = false;
    active = -1;
    onpick(issue);
  }
  async function key(event: KeyboardEvent) {
    const step = { ArrowDown: 1, ArrowUp: -1 }[event.key], chosen = shown ? issues[active] : undefined;
    if (step) {
      open = true;
      if (issues.length) active = active < 0 && step < 0 ? issues.length - 1 : (active + step + issues.length) % issues.length;
    } else if (event.key === 'Enter' && chosen) pick(chosen);
    // Formun içindeyken seçim yapılmadan basılan Enter formu kaydeder.
    else if (event.key === 'Enter' && !floating) {
      if (typed && found.of === typed && issues[0]) pick(issues[0]);
      else if (empty && canAsk) askServer();
    } else if (event.key === 'Escape' && (floating ? shown : !!text)) {
      if (floating) open = false;
      else text = '';
    } else return;
    event.preventDefault();
    event.stopPropagation();
    await tick();
    list?.querySelector('[aria-selected=true]')?.scrollIntoView({ block: 'nearest' });
  }
  /** Listenin altındaki düğmedeyken Esc yalnız listeyi kapatır. */
  function escape(event: KeyboardEvent) {
    if (event.key !== 'Escape') return;
    event.stopPropagation();
    input.focus();
    open = false;
  }
  function leave(event: FocusEvent & { currentTarget: HTMLElement }) {
    if (event.currentTarget.contains(event.relatedTarget as Node | null)) return;
    open = false;
    active = -1;
  }
  /** Açık olmayan işte durumu, başka projenin işinde projesi yazar. */
  const aside = (i: PoolIssue) => (i.done ? DONE_NAMES[i.done] : i.link.project !== a.settings.gitlab.project && i.title ? i.link.project : sideOf(i));
  /** `calm` listeyi açmaz: iş az önce seçilmiştir ya da alan yazılacak yer olarak gösteriliyordur. */
  export function focus(calm = false) {
    input.focus({ preventScroll: calm });
    if (calm) open = false;
  }
  /** Liste pencerenin en üst katmanındadır, içinde durduğu panelin kenarında kesilmez. Küçük ekleme penceresinde yer olmadığından alanın altında durur, pencere ona göre uzar. */
  function lift(node: HTMLElement) {
    if (node.closest('.small-window')) node.removeAttribute('popover');
    else if (floating) node.showPopover();
  }
</script>

<div class={['issuesearch', { floating }]} onfocusout={leave}>
  <span class="field iconfield">
    <Icon name={floating ? 'git' : 'search'} />
    <input
      bind:this={input} bind:value={text} role="combobox" aria-label={label} aria-autocomplete="list" aria-expanded={shown} aria-controls="{id}-liste" aria-activedescendant={shown && active >= 0 ? `${id}-${active}` : undefined}
      {placeholder} autocomplete="off" spellcheck="false" maxlength="300" oninput={() => { open = true; active = -1; }} onfocus={() => { open = true; if (chosen) input.select(); }} onclick={() => (open = true)} onkeydown={key}>
    {#if text}<button type="button" class="icon" aria-label={clear} title={clear} onclick={() => { text = ''; input.focus(); }}><Icon name="x" /></button>
    {:else if floating}<button type="button" class="icon" tabindex="-1" aria-label="İşleri göster" title="İşleri göster" onpointerdown={(e) => e.preventDefault()} onclick={() => { if (open) open = false; else { input.focus(); open = true; } }}><Icon name="fold" /></button>{/if}
  </span>
  {#if shown}
    <div class="finds" popover={floating ? 'manual' : undefined} {@attach lift}>
      {#if !typed}<p class="findhead">{near.length ? 'Yakın işler' : 'Son kullanılanlar ve senin işlerin'}</p>{/if}
      <div id="{id}-liste" role="listbox" aria-label={typed ? 'Bulunan işler' : near.length ? 'Yakın işler' : 'Son kullanılanlar ve senin işlerin'} bind:this={list}>
        {#each issues as issue, i (issue.link.url)}
          <!-- Basınca odak alandan çıkmasın, yoksa liste tıklamadan önce kapanır. -->
          <button
            type="button" id="{id}-{i}" class={['find', { active: i === active, done: issue.done }]} role="option" aria-selected={i === active} tabindex="-1" title={titleOf(issue)}
            onpointerdown={(e) => e.preventDefault()} onpointermove={() => (active = i)} onclick={() => pick(issue)}><b>#{issue.iid}</b><span class="findname">{titleOf(issue)}</span>{#if aside(issue)}<span class="findside">{aside(issue)}</span>{/if}</button>
        {/each}
      </div>
      {#if note || canAsk}
        <div class="findfoot">
          <span class="findnote" role="status">{note}</span>
          {#if canAsk}
            <button type="button" class="link" title="Kapanmış ve eski işler de aranır" onpointerdown={(e) => e.preventDefault()} onclick={askServer} onkeydown={escape}><Icon name="search" />GitLab’da ara</button>
          {/if}
        </div>
      {/if}
    </div>
  {/if}
</div>
