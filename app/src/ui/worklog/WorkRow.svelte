<script lang="ts">
  import { fmtShort } from '../../core/dates.ts';
  import type { WorkEntry } from '../../core/model.ts';
  import { gapText, isCalm } from '../../core/time-view.ts';
  import { markNote, workProject } from '../../core/work.ts';
  import { aiOn } from '../lib/advice.svelte.ts';
  import { a, colorOf, iconOf } from '../lib/app.svelte.ts';
  import { flash } from '../lib/flash.ts';
  import { openMenu, workMenu } from '../lib/menus.ts';
  import { KEEP, times } from '../lib/times.svelte.ts';
  import Icon from '../parts/Icon.svelte';
  import IssueChip from '../parts/IssueChip.svelte';
  import MarkBox from './MarkBox.svelte';
  import SpanCell from './SpanCell.svelte';
  let { entry, onedit }: { entry: WorkEntry; onedit: () => void } = $props();

  // Satır düzeltilince kimliği değişmez, vurgu yeniden kaydırmaz.
  const id = $derived(entry.id);
  const mark = $derived(times.markOf(entry)), gap = $derived(times.gap(entry)), work = $derived(times.work(entry.id)), twin = $derived(times.twinOf(entry.id));
  /** Boş kutusu GitLab’a süre yazan, gönderilmeyi bekleyen satır. */
  const due = $derived(mark === 'open' && !work && times.sends(entry.link) && !times.isAsked(id));
  const WORKS = { sending: 'Gönderiliyor…', removing: 'Siliniyor…', unsure: 'Sonuç belirsiz' };
  /** Bir GitLab işine bağlı olmayan satır: kutusu kesik çizgilidir. */
  const loose = $derived(times.isLoose(entry));
  const note = $derived(loose ? null : markNote(entry));
  const project = $derived(workProject(a.state, entry));
  /** İnceleme açıkken ada basmak kaydı seçer, seçilisine basmak düzenler. */
  const review = $derived(aiOn() ? a.log.review : null), selected = $derived(review?.id === id);
  const press = () => (review && !selected ? a.setLog({ review: { ...review, id } }) : onedit());
  let row: HTMLElement;
  async function toggle() {
    // Süzgeç açıkken işaretlenen satır kalkar, klavye odağı sıradaki kutuya geçer.
    const boxes = [...document.querySelectorAll<HTMLElement>('.daybody:not([hidden]) .markbox')], next = boxes[boxes.indexOf(row.querySelector('.markbox')!) + 1];
    await times.press(entry, onedit);
    if (!row?.isConnected && document.activeElement === document.body) next?.focus({ preventScroll: true });
  }
</script>

<!-- svelte-ignore a11y_no_static_element_interactions -->
<div
  bind:this={row} class={['workrow', mark, { selected, tosend: due }]} aria-current={selected || undefined} data-work={id} data-flash={a.flash === id || undefined} {@attach flash(id)}
  oncontextmenu={(e) => openMenu(e, entry.title, workMenu(entry, onedit))}>
  <MarkBox {mark} taken={!!entry.source} sends={due} {loose} busy={!!work} label="{due ? 'GitLab’a gönder' : loose ? 'GitLab’a bağlı değil' : 'GitLab’a girdim'}, {entry.title}" onclick={toggle} />
  <SpanCell {entry} />
  <div class="workcopy">
    <button type="button" class="namebtn" title={review && !selected ? 'Bu kaydı incele' : entry.note ? `Not: ${entry.note}` : 'Ayrıntısını düzenle'} onclick={press}>
      <span>{entry.title}</span>{#if entry.note}<span class="stamp" aria-label="Notu var"><Icon name="list" /></span>{/if}
    </button>
    {#if work}<span class={['sync', { late: work === 'unsure' }]} role="status" title={work === 'unsure' ? 'GitLab’dan yanıt gelmedi. Yeniden kontrol edilene kadar gönderilmez.' : undefined}><Icon name={work === 'unsure' ? 'caution' : 'refresh'} />{WORKS[work]}</span>
    {:else if twin}
      <span class="twinrow">
        <button type="button" class="sync" title="Aynı ad ve süreyle iki günde de yazılı. İki gün de çalıştıysan sorun yok" onclick={() => times.open(id)}><Icon name="caution" />{fmtShort(twin.day)} gününde de var</button>
        {#if twin.log}<button type="button" class="soft" title="İki çalışma da kalır, yeniden sorulmaz" onclick={() => a.run({ type: 'time.leave', id: twin.log! })}><Icon name="check" />{KEEP}</button>{/if}
      </span>
    {:else if times.isAsked(id)}<button type="button" class="sync late" title="GitLab’daki kaydın hangi çalışmaya ait olduğunu seç" onclick={() => times.open(id)}><Icon name="caution" />Eşleşmeyi seç</button>
    {:else if gap}<button type="button" class={['sync', isCalm(entry, gap) ? 'calm' : 'late']} title="Farka bak" onclick={() => times.open(id)}><Icon name="caution" />{gapText(entry, gap, a.state.timeLogs, a.today)}</button>
    {:else if entry.source && !entry.source.own}<span class="sync" title="GitLab’daki süre kayıtlarından alındı, yeniden girmen gerekmez"><Icon name="git" />GitLab’dan</span>
    {:else if due}<button type="button" class="sync send" tabindex="-1" onclick={toggle}><Icon name="arrow" />GitLab’a gönder</button>{/if}
  </div>
  {#if entry.link}<IssueChip link={entry.link} plain />{/if}
  {#if project}
    <button type="button" class="tag" style:--pc={colorOf(entry.projectId)} disabled={!a.project(entry.projectId)} onclick={() => a.go('projects', entry.projectId)}>
      <Icon name={iconOf(entry.projectId)} /><span>{project}</span>
    </button>
  {/if}
  {#if note}<p class="marknote"><Icon name="repeat" /><span>{note}</span></p>{/if}
</div>
