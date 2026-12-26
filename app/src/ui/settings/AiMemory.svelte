<script lang="ts">
  // Kalıcı tercihler ile isteğin geçici bağlamı. İkisi ayrı temizlenir, kullanıcının kayıtlarına ikisi de dokunmaz.
  import { onMount, tick } from 'svelte';
  import type { Pref } from '../../core/ai-memory.ts';
  import { LIMITS } from '../../core/assist-limits.ts';
  import type { AiContext } from '../../core/protocol.ts';
  import { CAPACITY, type Settings } from '../../core/settings.ts';
  import { a, attempt, clockOf } from '../lib/app.svelte.ts';
  import { api } from '../lib/bridge.ts';
  import Icon from '../parts/Icon.svelte';
  import Switch from '../parts/Switch.svelte';
  import AiPrefs from './AiPrefs.svelte';
  import Row from './Row.svelte';

  const s = $derived(a.settings.ai);
  let prefs = $state.raw<Pref[]>([]), context = $state.raw<AiContext>({ capacity: null, from: null, last: null, answers: 0 });
  let listing = $state(false), cleared = $state(false), door = $state<HTMLElement>();
  const load = () => attempt(async () => { [prefs, context] = await Promise.all([api.aiMemory(), api.aiContext()]); });
  onMount(() => void load());
  async function set(patch: Partial<Settings['ai']>) {
    await a.set({ ai: patch });
    await load();
  }
  const n = (x: number) => x.toLocaleString('tr-TR'), numberOf = (e: Event) => Number((e.currentTarget as HTMLSelectElement).value);
  const { last, capacity } = $derived(context), total = $derived(last ? last.input + last.output : 0);
  const share = $derived(capacity && last ? (total / capacity) * 100 : null);
  const percent = (x: number) => `%${x.toLocaleString('tr-TR', { maximumFractionDigits: x < 10 ? 1 : 0 })}`;
  const DAYS = [30, 60, 90, 180, 365];
  const days = $derived([...new Set([...DAYS, ...(s.forget ? [s.forget] : [])])].sort((x, y) => x - y));
  const clear = () => attempt(async () => {
    context = await api.clearAiContext();
    cleared = true;
  });
  /** “200.000” da “200000” de okunur. Boş alan, sunucunun söylediğini kullan demektir. */
  function keepCapacity(e: Event) {
    const input = e.currentTarget as HTMLInputElement, digits = input.value.replace(/[.\s]/g, ''), value = Number(digits);
    if (!digits) return void set({ capacity: 0 });
    if (/^\d+$/.test(digits) && value >= CAPACITY.least && value <= CAPACITY.most) return void set({ capacity: value });
    a.say(`Kapasite ${n(CAPACITY.least)} ile ${n(CAPACITY.most)} token arasında bir sayı olmalı.`, { warn: true, keep: false });
    input.value = s.capacity ? n(s.capacity) : '';
  }
  async function show(on: boolean) {
    listing = on;
    if (on) return;
    await tick();
    door?.focus({ preventScroll: true });
  }
</script>

{#if listing}<AiPrefs bind:prefs onclose={() => show(false)} />
{:else}
  <div class="board aiboard">
    <div class="panel spaced">
      <div><h2>Hafıza</h2><p class="small muted">Onayladığın seçimler bu bilgisayarda tutulur.</p></div>
      <div class="gaugebox">
        <div class="pair"><p><strong>{prefs.length}</strong> / {LIMITS.memory} tercih</p><button type="button" class="link" bind:this={door} disabled={!prefs.length} onclick={() => show(true)}>Tercihleri gör<Icon name="right" /></button></div>
        <div class="meter fine" aria-hidden="true"><i style:width="{(prefs.length / LIMITS.memory) * 100}%"></i></div>
      </div>
      <div>
        <Row title="Kabul ettiklerimi hatırla" hint="Benzer seçimleri tek kayıtta birleştirir."><Switch on={s.remember} label="Kabul ettiklerimi hatırla" onchange={(remember) => set({ remember })} /></Row>
        <Row title="Bir öneride kullanılacak örnekler" hint="Yalnızca ilgili tercihler kullanılır.">
          <select class="field" aria-label="Bir öneride kullanılacak örnekler" value={String(s.examples)} onchange={(e) => set({ examples: numberOf(e) })}>
            {#each Array.from({ length: LIMITS.examples }, (_, i) => LIMITS.examples - i) as k (k)}<option value={String(k)}>En fazla {k}</option>{/each}
            <option value="0">Kullanma</option>
          </select>
        </Row>
        <Row title="Kullanılmayan tercihleri unut" hint="Sabitlediklerin korunur.">
          <select class="field" aria-label="Kullanılmayan tercihleri unut" value={String(s.forget)} onchange={(e) => set({ forget: numberOf(e) })}>
            {#each days as k (k)}<option value={String(k)}>{k} gün sonra</option>{/each}
            <option value="0">Unutma</option>
          </select>
        </Row>
      </div>
      <p class="small muted">Sınır dolunca en uzun süredir kullanılmayan, sabitlenmemiş tercih çıkar.</p>
    </div>
    <div class="panel spaced">
      <div><h2>Geçici bağlam</h2><p class="small muted">Her sorgu kendi içeriğiyle başlar.</p></div>
      <div class="gaugebox">
        {#if last}
          <div class="pair"><p><strong>{n(total)}</strong> {capacity ? `/ ${n(capacity)} token` : 'token'}</p><span class="small muted">Son istek{share === null ? '' : ` · ${percent(share)}`}</span></div>
          {#if share !== null}<div class="meter" aria-hidden="true"><i style:width="{Math.min(100, share)}%"></i></div>{/if}
          <p class="small muted">Girdi {n(last.input)} · Yanıt {n(last.output)} · Toplam {n(total)}{last.guessed ? ' · tahmini' : ''} · {clockOf(last.at)}</p>
        {:else}<p class="small muted">Henüz istek gönderilmedi.</p>{/if}
      </div>
      <div>
        <Row title="Bağlam kapasitesi" hint={context.from === 'server' ? 'Sunucudan okundu. Farklıysa yazabilirsin.' : context.from === 'user' ? 'Senin yazdığın değer kullanılıyor.' : 'Sunucu bildirmedi, bilinmiyor. Biliyorsan yaz.'}>
          <input class="field capacity" aria-label="Bağlam kapasitesi, token" inputmode="numeric" maxlength="12" autocomplete="off" placeholder={context.from === 'server' && capacity ? n(capacity) : 'örn. 200.000'} value={s.capacity ? n(s.capacity) : ''} onchange={keepCapacity}>
        </Row>
        <Row title="Otomatik kısaltma" hint="Sınıra yaklaşınca düşük öncelikli örnekleri çıkarır."><Switch on={s.shorten} label="Otomatik kısaltma" onchange={(shorten) => set({ shorten })} /></Row>
        <Row title="Kısaltma eşiği" hint="Yanıt için boşluk bırakır.">
          <select class="field" aria-label="Kısaltma eşiği" disabled={!s.shorten} value={String(s.shortenAt)} onchange={(e) => set({ shortenAt: numberOf(e) })}>
            {#each [...new Set([50, 60, 70, 80, 90, 95, s.shortenAt])].sort((x, y) => x - y) as k (k)}<option value={String(k)}>%{k}</option>{/each}
          </select>
        </Row>
        <Row title="Geçici bağlamı temizle" hint="Bekleyen incelemeleri ve bellekteki {context.answers ? `${context.answers} öneriyi` : 'önerileri'} bırakır.">
          <button type="button" class="ghost" aria-label="Geçici bağlamı temizle" onclick={clear}>Temizle</button>
        </Row>
      </div>
      <p class="small muted" role="status">{#if cleared}Geçici bağlam temizlendi. Tercihlerin, kayıtların ve işlem geçmişi duruyor.{:else}İşlem bitince içeriği burada tutulmaz. Model sunucusunun kendi kayıtlarını bu düğme silmez.{/if}</p>
    </div>
  </div>
{/if}
