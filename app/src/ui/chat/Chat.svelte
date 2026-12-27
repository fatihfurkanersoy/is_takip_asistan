<script lang="ts">
  // Chat ekranı: Rocket.Chat’teki yazışmaların gün özeti ve araması. Yalnız okur; görev, not ve toplantı ancak düğmeye basınca kayda dönüşür.
  import { onMount, tick } from 'svelte';
  import { fmtDay, dayName, dateOf, monthOf } from '../../core/dates.ts';
  import { isEmpty } from '../../core/chat/search.ts';
  import { rangeText } from '../../core/chat/ask.ts';
  import { a, attempt } from '../lib/app.svelte.ts';
  import { api } from '../lib/bridge.ts';
  import Icon from '../parts/Icon.svelte';
  import { desk, QUICKS } from './chat.svelte.ts';
  import Consent from './Consent.svelte';
  import Filters from './Filters.svelte';
  import Health from './Health.svelte';
  import Overview from './Overview.svelte';
  import Photo from './Photo.svelte';
  import Results from './Results.svelte';
  import Source from './Source.svelte';
  import Start from './Start.svelte';
  import Tune from './Tune.svelte';
  import { viewer } from './viewer.svelte.ts';

  let root: HTMLElement, search = $state<HTMLInputElement>(), question = $state<HTMLInputElement>(), said = $state('');
  onMount(() => desk.enter(() => root.closest('.scroll')));
  const box = $derived(desk.box), view = $derived(desk.layout), q = $derived(desk.query), past = $derived(desk.past);
  const span = $derived(!box ? '' : box.since === desk.today ? fmtDay(desk.today) : monthOf(box.since) === monthOf(desk.today) ? `${dateOf(box.since)}–${fmtDay(desk.today)}` : rangeText(box.since, desk.today));
  const posts = $derived(!box || !view ? 0 : q.quick ? [...new Map(view.rows.flatMap((r) => [...r.mine, ...r.dates, ...r.news]).map((i) => [i.key, i.count])).values()].reduce((n, x) => n + x, 0) : box.posts);
  /** Yazdığı metni silen, başka koşulu yoksa özete döner. */
  let typed = false;
  function type(text: string) {
    if (!desk.finding) typed = true;
    if (!text && typed && isEmpty({ ...q, text: '', quick: null })) return desk.back();
    desk.seek({ text }, 120);
  }
  function whole() {
    typed = false;
    desk.seek({});
  }
  async function openAsk(text = '') {
    desk.set({ asking: true });
    said = text;
    await tick();
    question?.focus();
    question?.setSelectionRange(text.length, text.length);
  }
  async function ask(event: SubmitEvent) {
    event.preventDefault();
    typed = false;
    if (await desk.ask(said)) said = '';
  }
  function keys(event: KeyboardEvent) {
    if (event.key !== 'Escape' || event.defaultPrevented) return;
    if (desk.taking) desk.taking = null;
    else if (a.chat.open) desk.shut();
    else if (desk.finding) desk.back();
    else return;
    event.stopPropagation();
  }
</script>

<!-- svelte-ignore a11y_no_static_element_interactions -->
<div class="chat" bind:this={root} onkeydown={keys}>
  {#if !box}<p class="ch-hint ch-clear" role="status">{desk.trouble ?? 'Açılıyor…'}</p>
  {:else if box.phase !== 'on'}<Start />
  {:else if a.chat.tune}<Tune />
  {:else}
    <header class="ch-lead">
      <div>
        <h1>{fmtDay(desk.today)} {dayName(desk.today)}</h1>
        <div class="ch-line"><span>{span} · {view!.rows.length} proje · {posts.toLocaleString('tr-TR')} mesaj · {view!.topics} konu</span><Health /></div>
      </div>
      <div class="ch-leadtools">
        <div class="ch-pills" role="group" aria-label="Hızlı seçim">{#each QUICKS as [id, name, hint] (name)}<button type="button" title={hint} aria-pressed={q.quick === id} onclick={() => desk.quick(id)}>{name}</button>{/each}</div>
        <button type="button" class="ch-btn" onclick={() => desk.tune('rooms')}><Icon name="tune" />Özelleştir</button>
      </div>
    </header>
    {#if desk.mind?.state === 'ask'}<Consent />{/if}
    <div class="ch-find" role="search">
      <div class="ch-input"><Icon name="search" /><input bind:this={search} type="text" class="field" placeholder="Mesajlarda ara" aria-label="Mesajlarda ara" autocomplete="off" spellcheck="false" value={q.text} oninput={(e) => type(e.currentTarget.value)}>{#if q.text}<button type="button" class="icon" aria-label="Yazılanı sil" onclick={() => { type(''); search?.focus(); }}><Icon name="x" /></button>{/if}</div>
      <Filters />
      <button type="button" class={['ch-btn', { on: a.chat.asking }]} aria-expanded={a.chat.asking} onclick={() => (a.chat.asking ? desk.set({ asking: false }) : openAsk())}><Icon name="spark" />AI ile bul</button>
      <button type="button" class="ch-btn" disabled={desk.sync?.busy || box.demo} onclick={() => desk.refresh()} title="Rocket.Chat’te yeni mesaj var mı?"><Icon name="refresh" />Yenile</button>
      {#if desk.finding}<button type="button" class="ch-btn" onclick={() => desk.back()}><Icon name="left" />Özete dön</button>
      {:else}<button type="button" class="ch-btn" onclick={whole}>Tüm mesajlar</button>{/if}
    </div>
    {#if a.chat.asking}
      <form class="ch-askrow" onsubmit={ask}>
        <Icon name="spark" />
        <input bind:this={question} class="field" aria-label="AI ile bul" placeholder={desk.asked ? 'Devam et: “Eski mesajları da tara”' : 'Ece’nin gönderdiği son filo raporu hangisi?'} autocomplete="off" bind:value={said}>
        <button type="submit" class="ch-act" disabled={desk.asking || !said.trim()}>{desk.asking ? 'Bakılıyor…' : 'Bul'}</button>
        {#if desk.asked}<span class="ch-hint">Son soru: {desk.asked.said}</span>{/if}
      </form>
    {/if}
    {#if past && (past.state === 'running' || desk.finding)}
      <div class={['ch-past', past.state]} role="status">
        <Icon name="clock" />
        {#if past.state === 'running'}
          <span><b>Rocket.Chat geçmişinde aranıyor</b> · {desk.asked?.asked.period ?? rangeText(past.since, past.until)} · {past.rooms}/{past.total} konuşma{past.saved ? ` · ${past.saved} mesaj eklendi` : ''}</span>
          <button type="button" class="ch-btn" onclick={() => attempt(() => api.stopChatPast())}>Durdur</button>
        {:else}<span>{past.state === 'done' ? 'Geçmiş tarandı' : past.state === 'stopped' ? 'Tarama durduruldu' : 'Tarama tamamlanamadı'} · {rangeText(past.since, past.until)} · {past.rooms}/{past.total} konuşma · {past.saved} mesaj arşive eklendi{past.skipped ? ` · ${past.skipped} konuşmaya erişilemedi` : ''}{past.problem ? `. ${past.problem}` : ''}</span>{/if}
      </div>
    {/if}
    {#if a.chat.open?.at === 'link'}
      {const [account, room, topic] = $derived(a.chat.open.id.split('/'))}
      <div class="ch-panel">
        {#if account === box.account}{#key a.chat.open.id}<Source room={room!} topic={topic!} at="link" />{/key}
        {:else}<p class="ch-hint warn">Bu konuşma başka bir Rocket.Chat hesabından. O hesaba bağlanınca açılır.</p>{/if}
      </div>
    {/if}
    {#if desk.finding}<Results onretry={() => openAsk('Eski mesajları da tara')} />{:else}<Overview />{/if}
  {/if}
  {#if viewer.shown}<Photo photo={viewer.shown} />{/if}
</div>
