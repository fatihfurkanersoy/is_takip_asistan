<script lang="ts">
  // Görünüm, ilgi ve takip, arama, takvim ve uyarılar.
  import type { ChatPrefs } from '../../core/chat/types.ts';
  import { clock, parseClock } from '../../core/dates.ts';
  import type { TunePage } from '../lib/app.svelte.ts';
  import Icon from '../parts/Icon.svelte';
  import Switch from '../parts/Switch.svelte';
  import Row from '../settings/Row.svelte';
  import { desk } from './chat.svelte.ts';
  import type { Draft } from './draft.svelte.ts';
  import Pick from './Pick.svelte';
  let { draft, page }: { draft: Draft; page: TunePage } = $props();
  const p = $derived(draft.prefs);
  type Flag = { [K in keyof ChatPrefs]: ChatPrefs[K] extends boolean ? K : never }[keyof ChatPrefs];
  const people = $derived([...desk.people.values()].filter((x) => x.id !== desk.box?.me?.id).sort((x, y) => x.name.localeCompare(y.name, 'tr')).map((x) => ({ id: x.id, name: desk.nameOf(x.id), hint: `@${x.username}` })));
  const rooms = $derived(desk.box!.rooms.map((r) => ({ id: r.id, name: desk.roomOf(r.id) })).sort((x, y) => x.name.localeCompare(y.name, 'tr')));
  const quiet = $derived(Object.entries(p.rooms).filter(([, r]) => r.quiet).map(([id]) => id));
  let word = $state('');
  function addWord(event: SubmitEvent) {
    event.preventDefault();
    const w = word.trim();
    if (w && !p.words.includes(w)) draft.set({ words: [...p.words, w] });
    word = '';
  }
  function setQuiet(ids: string[]) {
    for (const id of new Set([...ids, ...quiet])) if (ids.includes(id) !== quiet.includes(id)) draft.rule(id, { quiet: ids.includes(id) ? true : undefined });
  }
  const setHush = (n: 0 | 1, text: string) => { const at = parseClock(text), now = p.hush ?? [18 * 60 + 30, 8 * 60]; if (at !== null) draft.set({ hush: n ? [now[0], at] : [at, now[1]] }); };
</script>

{#snippet flag(name: Flag, label: string)}<Switch on={p[name]} {label} onchange={(on) => draft.set({ [name]: on })} />{/snippet}

<div class="panel spaced">
  {#if page === 'look'}
    <h2>Görünüm</h2>
    <div>
      <Row title="Öncelikli konu" hint="Üstte yan yana duran kart sayısı. Kalanı kartların altında durur"><select class="field" aria-label="Öncelikli konu" value={String(p.cards)} onchange={(e) => draft.set({ cards: Number(e.currentTarget.value) as 1 | 2 })}><option value="1">1</option><option value="2">2</option></select></Row>
      <Row title="Proje sırası"><select class="field" aria-label="Proje sırası" value={p.order} onchange={(e) => draft.set({ order: e.currentTarget.value as ChatPrefs['order'] })}><option value="urgent">Acil konusu olan önce</option><option value="name">Ada göre</option></select></Row>
      <Row title="Haftanın teslimleri" hint="Öne çıkan üç tarih">{@render flag('week', 'Haftanın teslimleri')}</Row>
      <Row title="Bilgi amaçlı gelişmeler" hint="Kapatınca özetten çıkar, aramada kalır">{@render flag('news', 'Bilgi amaçlı gelişmeler')}</Row>
      <Row title="Sık satırlar">{@render flag('dense', 'Sık satırlar')}</Row>
    </div>
  {:else if page === 'care'}
    <h2>İlgi ve takip</h2>
    <p class="small muted">Bunlar yalnız sırayı etkiler, hiçbir mesajı gizlemez.</p>
    <Pick label="Önemli kişiler" options={people} chosen={p.people} onchange={(x) => draft.set({ people: x })} />
    <form class="ch-pick" onsubmit={addWord}>
      <label for="ch-sozcuk">Ürün kodları ve sözcükler</label>
      <div class="ch-pickbox"><input id="ch-sozcuk" class="field" placeholder="T-38, v3.8, saha" autocomplete="off" spellcheck="false" maxlength="60" bind:value={word}></div>
      {#if p.words.length}<div class="ch-chips">{#each p.words as w (w)}<button type="button" class="ch-chip" aria-label="{w}, kaldır" onclick={() => draft.set({ words: p.words.filter((x) => x !== w) })}>{w}<Icon name="x" /></button>{/each}</div>{/if}
    </form>
    <Pick label="Sessiz gruplar" options={rooms} chosen={quiet} placeholder="Kanal ya da kişi yaz" onchange={setQuiet} />
    <div><Row title="Yanıt bekleyen iş" hint="Bu kadar gün yanıtsız kalınca öne çıkar"><input class="field short" type="number" min="1" max="30" aria-label="Yanıt bekleyen iş, gün" value={p.waitDays} onchange={(e) => draft.set({ waitDays: Math.min(30, Math.max(1, Math.round(Number(e.currentTarget.value)) || 1)) })}></Row></div>
    <p class="small muted">Kanalın amacını Gruplar ve projeler’de kanalın <b>⋯</b> düğmesinden yazarsın.</p>
  {:else if page === 'find'}
    <h2>Arama</h2>
    <div><Row title="AI’a tarih vermeden geçmişi taratınca" hint="Normal arama ve filtreler hiçbir zaman Rocket.Chat’e gitmez" long><select class="field" aria-label="Taranacak dönem" value={String(p.past)} onchange={(e) => draft.set({ past: Number(e.currentTarget.value) as ChatPrefs['past'] })}><option value="1">Son 1 ay</option><option value="3">Son 3 ay</option><option value="6">Son 6 ay</option></select></Row></div>
    <h3>Kayıtlı aramalar</h3>
    {#each p.saved as s (s.id)}
      <div class="ch-savedrow"><input class="field" aria-label="Kayıtlı aramanın adı" maxlength="80" value={s.name} onchange={(e) => draft.set({ saved: p.saved.map((x) => (x.id === s.id ? { ...x, name: e.currentTarget.value.trim() || s.name } : x)) })}><span class="ch-dim">{desk.describe(s.query)}</span>
        <button type="button" class="icon" aria-label="{s.name} aramasını sil" onclick={() => draft.set({ saved: p.saved.filter((x) => x.id !== s.id) })}><Icon name="trash" /></button></div>
    {:else}<p class="small muted">Sonuçların üstündeki “Aramayı kaydet” ile eklenir, Filtreler’den açılır.</p>{/each}
  {:else}
    <h2>Takvim ve uyarılar</h2>
    <div>
      <Row title="Toplantı önerileri" hint="Saati kesinleşen davet öne çıkar. Takvime ancak sen ekleyince girer" long>{@render flag('offers', 'Toplantı önerileri')}</Row>
      <Row title="Bitişi yazmayan toplantı" hint="Önerilen süre, dakika. Eklerken değiştirebilirsin"><input class="field short" type="number" min="5" max="480" step="5" aria-label="Önerilen süre, dakika" value={p.length} onchange={(e) => draft.set({ length: Math.min(480, Math.max(5, Math.round(Number(e.currentTarget.value)) || 30)) })}></Row>
      <Row title="Değişiklik uyarıları" hint="Eklediğin iş ya da toplantı kaynakta değişince zil haber verir" long>{@render flag('changes', 'Değişiklik uyarıları')}</Row>
      <Row title="Sessiz saatler" hint="Bu saatlerde zil çalmaz, sonra tek haber verir. Toplantı hatırlatmaları sürer" long>
        <div class="row">
          {#if p.hush}<input class="field short" aria-label="Sessizliğin başı" value={clock(p.hush[0])} onchange={(e) => setHush(0, e.currentTarget.value)}><span>–</span><input class="field short" aria-label="Sessizliğin sonu" value={clock(p.hush[1])} onchange={(e) => setHush(1, e.currentTarget.value)}>{/if}
          <Switch on={!!p.hush} label="Sessiz saatler" onchange={(on) => draft.set({ hush: on ? [18 * 60 + 30, 8 * 60] : null })} />
        </div>
      </Row>
    </div>
  {/if}
</div>
