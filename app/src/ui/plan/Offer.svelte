<script lang="ts">
  // GitLab’dan ya da yerel yapay zekâdan gelen iş önerisi. Kullanıcı eklemeden göreve dönüşmez.
  import { ago, fmtFar } from '../../core/dates.ts';
  import { activeProjects, type Suggestion } from '../../core/model.ts';
  import { a, colorOf, iconOf, nameOf } from '../lib/app.svelte.ts';
  import { openLink, openMenu } from '../lib/menus.ts';
  import Icon from '../parts/Icon.svelte';
  let { offer }: { offer: Suggestion } = $props();

  const icon = $derived(offer.source === 'ai' ? 'spark' : 'git');
  const take = (projectId = offer.projectId) => void a.run({ type: 'suggestion.take', id: offer.id, projectId });
  const choose = (event: MouseEvent) =>
    openMenu(event, `Projesini seç, ${offer.title}`, activeProjects(a.state).map((p) => ({ icon: p.icon, label: p.name, run: () => take(p.id) })));
</script>

<div class="line offer" data-offer={offer.id}>
  <span class="offermark"><Icon name={icon} /></span>
  <div class="taskcopy">
    {#if offer.link}
      <button type="button" class="namebtn" title="GitLab’da aç" onclick={() => openLink(offer.link!.url)}><span>{offer.title}</span></button>
    {:else}
      <span class="plain">{offer.title}</span>
    {/if}
    <span class="lineinfo">
      <span class="ell">{offer.reason}</span>
      {#if offer.link?.at}<span class="time" title="GitLab’daki son değişiklik">{ago(offer.link.at, a.now)}</span>{/if}
      {#if offer.due}<span class={['duedate', { warn: offer.due <= a.today }]}><Icon name="flag" />Son gün {fmtFar(offer.due, a.today)}</span>{/if}
    </span>
  </div>
  {#if offer.projectId}
    <button type="button" class="tag" style:--pc={colorOf(offer.projectId)} onclick={() => a.go('projects', offer.projectId)}><Icon name={iconOf(offer.projectId)} /><span>{nameOf(offer.projectId)}</span></button>
  {:else}
    <button type="button" class="tag" style:--pc={colorOf(null)} title="Projesini seçip ekle" onclick={choose}><Icon name={iconOf(null)} /><span>Proje seç</span></button>
  {/if}
  <span class="commands">
    <button type="button" class="movejob bring" aria-label="Haftaya ekle, {offer.title}" title="Haftaya ekle" onclick={() => take()}><Icon name="plus" /><span>Ekle</span></button>
    <button type="button" class="icon pin" aria-label="Öneriyi geç, {offer.title}" title="Öneriyi geç" onclick={() => a.run({ type: 'suggestion.skip', id: offer.id })}><Icon name="x" /></button>
  </span>
</div>
