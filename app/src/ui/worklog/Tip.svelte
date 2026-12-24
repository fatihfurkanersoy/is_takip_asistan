<script lang="ts">
  // Çalışma ekle satırının altında, okunan sürenin yanındaki tek satırlık yer: kaydedilemediyse nedeni, seçilen iş ya da en çok bir öneri.
  // Yeri hep ayrılıdır: öneri gelince hiçbir şey kaymaz, imleç yazılan alanda kalır.
  import { leadOf, type PoolIssue } from '../../core/match.ts';
  import type { WorkLink } from '../../core/model.ts';
  import type { Advice } from '../../core/protocol.ts';
  import { aiOn, sideOf, titleOf } from '../lib/advice.svelte.ts';
  import Icon from '../parts/Icon.svelte';
  let { problem, link, advice, opened, onlink, onunlink, onfix, onreview, onhush }: {
    problem: string | null; link: WorkLink | null; advice: Advice | null;
    /** “İncele” ile açılan alan görünüyor. */
    opened: boolean;
    onlink: (issue: PoolIssue) => void; onunlink: () => void; onfix: (text: string) => void; onreview: () => void; onhush: () => void;
  } = $props();

  const issue = $derived(advice?.issue ?? null), side = $derived(issue ? sideOf(issue) : '');
  const name = $derived(!advice ? '' : issue ? titleOf(issue) : advice.near.length ? `${advice.near.length} yakın iş` : advice.draft ? 'Yeni issue önerisi' : (advice.text ?? ''));
  /** Başlığın önündeki ürün adı, yer darsa görünmez: yapılan iş okunsun. */
  const lead = $derived(issue ? (leadOf(name) ?? '') : '');
  /** Ekran okuyucu, yazmayı kesmeden söyler. */
  const said = $derived(problem ? problem : link ? `#${link.iid} bağlandı` : issue ? `Öneri: #${issue.iid} ${name}${side && `, ${side}`}` : !advice ? '' : advice.near.length || advice.draft ? `Öneri: ${name}` : `Yazım önerisi: ${name}`);
</script>

<div class="advice">
  {#if problem}
    <span class="advicename warn" title={problem}>{problem}</span>
  {:else if link}
    <span class="advicename"><b>#{link.iid}</b> bağlandı</span>
    <button type="button" class="icon" aria-label="GitLab bağını kaldır, #{link.iid}" title="Bağı kaldır" onclick={onunlink}><Icon name="x" /></button>
  {:else if advice}
    <Icon name={aiOn() ? 'spark' : 'git'} />
    {#if issue}
      <b>#{issue.iid}</b><span class="advicename" title="{name}{side && ` · ${side}`}">{#if lead}<span class="lead">{lead}</span>{/if}{name.slice(lead.length)}</span>{#if side}<span class="advicewho">· {side}</span>{/if}
      <button type="button" class="accept" aria-label="Bağla, #{issue.iid} {name}" onclick={() => onlink(issue)}>Bağla</button>
    {:else}
      <span class="advicename" title={name}>{name}</span>
      {#if advice.near.length || advice.draft}<button type="button" class="accept" aria-label="İncele, {name}" aria-expanded={opened} onclick={onreview}>İncele</button>
      {:else}<button type="button" class="accept" aria-label="Uygula, {name}" onclick={() => onfix(name)}>Uygula</button>{/if}
    {/if}
    <button type="button" class="icon" aria-label="Öneriyi kapat" title="Öneriyi kapat" onclick={onhush}><Icon name="x" /></button>
  {/if}
  <span class="sr" role="status">{said}</span>
</div>
