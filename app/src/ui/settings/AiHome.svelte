<script lang="ts">
  import { untrack } from 'svelte';
  import { aiRoots, isLocalAddress } from '../../core/ai-address.ts';
  import type { Settings } from '../../core/settings.ts';
  import { hasProject } from '../lib/advice.svelte.ts';
  import { a, attempt, clockOf, type AiPage } from '../lib/app.svelte.ts';
  import { api } from '../lib/bridge.ts';
  import type { IconName } from '../design/cizim.ts';
  import Icon from '../parts/Icon.svelte';
  import Switch from '../parts/Switch.svelte';
  import Row from './Row.svelte';
  let { onopen }: { onopen: (to: AiPage) => void } = $props();

  const s = $derived(a.settings.ai), status = $derived(a.status.ai);
  let address = $state(untrack(() => a.settings.ai.url)), token = $state(''), name = $state('');
  /** Sunucu model listesi vermedi, adı kullanıcı yazar. */
  let unlisted = $state(false);
  let models = $state.raw<string[]>([]);
  let busy = $state(false), trouble = $state(''), fine = $state(false);
  /** Başka bir sunucunun adresi yazıldı. Denenip çalışana kadar bağlı olan değişmez. */
  const moved = $derived(!aiRoots(address).includes(s.url)), typed = $derived(aiRoots(address)[0]);
  const problem = $derived(trouble || status.problem);
  // Sunucu kapalıysa seçili model yine listede görünür.
  const shown = $derived(models.includes(s.model) ? models : [s.model, ...models]);
  $effect(() => {
    if (untrack(() => a.settings.ai.on)) void api.aiModels().then((all) => (models = all), () => {});
  });
  async function check(event: SubmitEvent) {
    event.preventDefault();
    busy = true;
    fine = false;
    trouble = '';
    try {
      const found = await api.connectAi(address, token, moved ? (unlisted ? name : '') : s.model);
      unlisted = !found;
      if (found) {
        models = found;
        token = name = '';
        fine = true;
      } else trouble = 'Bu sunucuda model listesi bulunamadı. Adres doğruysa modelin adını yaz.';
    } catch (error) {
      trouble = (error as Error).message;
    }
    busy = false;
  }
  const leave = () => attempt(async () => {
    await api.leaveAi();
    a.aiPage = null;
    a.say('Yapay zekâ kapatıldı, yazdığı özetler silindi.');
  });
  const set = (patch: Partial<Settings['ai']>) => a.set({ ai: patch });
  type Flag = { [K in keyof Settings['ai']]: Settings['ai'][K] extends boolean ? K : never }[keyof Settings['ai']];
  const FILL_HELP = 'Yazmayı bıraktığında uygun bir GitLab işi arar. Eminse işi ve projeyi seçer. İşin teslimi bu haftaysa görevin son günü bugün olur. Diğer durumlarda bu haftanın cumartesisi gelir. Tarihi tek tuşla kaldırabilirsin. Kapatırsan Hızlı ekle’de AI yalnız düğmeye bastığında çalışır.';
  const DOORS: [AiPage, IconName, string][] = [['prompts', 'edit', 'Promptlar'], ['memory', 'layers', 'Hafıza ve bağlam'], ['log', 'history', 'İşlem geçmişi']];
</script>

{#snippet flag(key: Flag, label: string)}<Switch on={s[key]} {label} onchange={(on) => set({ [key]: on })} />{/snippet}

<div class="board aiboard">
  <form class="panel spaced" onsubmit={check} aria-label="Yapay zekâ bağlantısı">
    <div><h2>Bağlantı</h2><p class="small muted">Yazdıkların yalnız bu sunucuya gider.</p></div>
    <label class="stacked">Sunucu adresi<input class="field" bind:value={address} oninput={() => { fine = false; trouble = ''; }} autocomplete="off" spellcheck="false" required></label>
    {#if moved || problem}
      <label class="stacked">Erişim anahtarı (varsa)<input class="field" type="password" bind:value={token} autocomplete="off"></label>
    {/if}
    {#if moved}
      {#if unlisted}<label class="stacked">Model adı<input class="field" bind:value={name} autocomplete="off" spellcheck="false" required></label>{/if}
    {:else}
      <label class="stacked">
        Model
        <select class="field" aria-label="Model" value={s.model} onchange={(e) => set({ model: e.currentTarget.value })}>
          {#each shown as m (m)}<option value={m}>{m}</option>{/each}
        </select>
      </label>
    {/if}
    {#if typed?.startsWith('http:') && !isLocalAddress(typed)}<p class="small warn">Bu adres şifresiz, yazdıkların ağda açık gider.</p>{/if}
    {#if problem}<p class="small warn" role="alert">{problem}</p>{:else if fine}<p class="small muted" role="status">Bağlantı çalışıyor.</p>{/if}
    <div class="pair wrap">
      <button type="submit" class="ghost" disabled={busy}><Icon name="refresh" />{busy ? 'Deneniyor…' : 'Bağlantıyı dene'}</button>
      <button type="button" class="link" onclick={leave}>Bağlantıyı kes</button>
    </div>
  </form>
  <div class="panel spaced">
    <div><h2>Günlük ve görevler</h2><p class="small muted">Kayıtlı işlerde öneriler sen isteyince açılır.{#if !hasProject()} İş eşleştirmek için GitLab projesi de bağlı olmalı.{/if}</p></div>
    <div>
      <Row title="Yazarken öner" hint="Çalışma eklerken ve görevin süresini yazarken.">{@render flag('typing', 'Yazarken öner')}</Row>
      <Row title="Hızlı eklerken otomatik doldur" hint={FILL_HELP} long>{@render flag('fill', 'Hızlı eklerken otomatik doldur')}</Row>
      <Row title="Yeni issue önerisi" hint="Yalnız günlükte, güçlü bir eşleşme yoksa.">{@render flag('drafts', 'Yeni issue önerisi')}</Row>
      <Row title="Yazım düzeltmesi" hint="Sadece günlükte, onayınla uygulanır.">{@render flag('wording', 'Yazım düzeltmesi')}</Row>
    </div>
  </div>
  <div class="panel spaced">
    <h2>Özetler</h2>
    <div>
      <Row title="Projede son durum" hint="Not yazmadığında tek cümleyle hatırlatır">{@render flag('status', 'Projede son durum')}</Row>
      <Row title="Günün özeti" hint="Dün neler yaptığını Planım’da gösterir">{@render flag('day', 'Günün özeti')}</Row>
      <Row title="Notlardan iş öner" hint="Notlarında geçen işleri önerir, eklemek sana kalır">{@render flag('tasks', 'Notlardan iş öner')}</Row>
      <div class="pair wrap foot">
        <span class="small muted" role="status">{status.busy ? 'Çalışıyor…' : (status.note ?? (status.at ? `Son çalışma ${clockOf(status.at)}` : 'Yeni bir şey oldukça çalışır'))}</span>
        <button type="button" class="ghost" disabled={status.busy} onclick={() => attempt(() => api.runAi())}>Şimdi çalıştır</button>
      </div>
    </div>
  </div>
  <div class="panel spaced">
    <h2>Gelişmiş ayarlar</h2>
    <div>
      {#each DOORS as [to, icon, label] (to)}
        <button type="button" class="setting door" data-opens={to} onclick={() => onopen(to)}><Icon name={icon} /><b>{label}</b><Icon name="right" /></button>
      {/each}
    </div>
  </div>
</div>
