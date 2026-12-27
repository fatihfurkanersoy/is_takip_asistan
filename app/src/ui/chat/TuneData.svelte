<script lang="ts">
  // Eşitleme, gizlilik ve bu bilgisayardaki arşiv. Temizlemek yalnız buradaki kopyayı siler ve hemen uygulanır.
  import type { ChatArchiveView, ChatSpan } from '../../core/chat/box.ts';
  import { rangeText } from '../../core/chat/ask.ts';
  import { consentOf, targetOf } from '../../core/chat/prefs.ts';
  import type { Pace } from '../../core/chat/types.ts';
  import { dayAt, fmtDay, yearOf, type Day } from '../../core/dates.ts';
  import { a, attempt, clockOf } from '../lib/app.svelte.ts';
  import { api } from '../lib/bridge.ts';
  import Sure from '../parts/Sure.svelte';
  import Switch from '../parts/Switch.svelte';
  import Row from '../settings/Row.svelte';
  import { desk } from './chat.svelte.ts';
  import type { Draft } from './draft.svelte.ts';
  import { sizeOf } from './said.ts';
  let { draft }: { draft: Draft } = $props();
  const p = $derived(draft.prefs), server = $derived(URL.parse(a.settings.ai.url)?.host ?? a.settings.ai.url), ai = $derived(a.settings.ai.on && a.status.ai.ready), thinks = $derived(consentOf(p, a.settings.ai.url) === 'on');
  let archive = $state.raw<ChatArchiveView | null>(null), span = $state<ChatSpan>({ since: null, until: null, dm: false }), count = $state<number | null>(null), turn = 0;
  $effect(() => { void desk.rev; api.chatArchive().then((x) => (archive = x), () => {}); });
  $effect(() => {
    const mine = ++turn, asked = $state.snapshot(span);
    void desk.rev;
    api.countChat(asked).then((n) => { if (mine === turn) count = n; }, () => { if (mine === turn) count = null; });
  });
  const full = (day: Day) => `${fmtDay(day)} ${yearOf(day)}`, number = (n: number) => n.toLocaleString('tr-TR');
  const clear = () => attempt(async () => {
    const n = count;
    await api.clearChat($state.snapshot(span));
    a.say(`${number(n ?? 0)} mesaj bu bilgisayardan silindi. Rocket.Chat değişmedi.`);
  });
  const forget = () => attempt(async () => {
    a.hold = null;
    await api.forgetChat();
    desk.set({ tune: null, account: '' });
    await desk.load();
    a.say('Mesaj arşivi silindi, takip durdu. Aldığın görev, not ve toplantılar duruyor.');
  });
</script>

<div class="panel spaced">
  <h2>Eşitleme</h2>
  <div>
    <Row title="Sıklık" hint={p.pace === 'standard' ? 'Bu ekran açıkken iki dakikada bir bakılır, öbür zamanlarda daha seyrek' : p.pace === 'slow' ? 'Daha az istek gider, yeni mesaj daha geç gelir' : 'Kendiliğinden bakılmaz. Yenile çalışır, duraklarken gelenler sonra tamamlanır'} long>
      <select class="field" aria-label="Sıklık" value={p.pace} onchange={(e) => draft.set({ pace: e.currentTarget.value as Pace })}><option value="standard">Standart</option><option value="slow">Seyrek</option><option value="paused">Duraklat</option></select>
    </Row>
    <Row title="Özel mesajlar" hint="Kapatınca okunmaz ve hiçbir yerde görünmez. Alınmış olanları silmek için arşivi temizle" long><Switch on={p.dms} label="Özel mesajlar" onchange={(dms) => draft.set({ dms })} /></Row>
    <Row title="Fotoğrafları göster" hint="Konuşma açılınca o konuşmanın fotoğrafı okunur, diske yazılmaz" long><Switch on={p.photos} label="Fotoğrafları göster" onchange={(photos) => draft.set({ photos })} /></Row>
  </div>
</div>
<div class="panel spaced">
  <h2>Yapay zekâ</h2>
  <div>
    {#if ai || desk.box?.demo}<Row title="Chat özeti" hint="Konuşma metni {server || 'bağladığın'} sunucusuna gider. Dosyalar, öbür odalar ve anahtarlar gitmez" long><Switch on={thinks} label="Chat özeti" onchange={(on) => draft.set({ ai: on, aiFor: targetOf(a.settings.ai.url), ...(!thinks && { aiDms: false }) })} /></Row>
    {:else}<p class="small muted">Yapay zekâ bağlı değil. Bağlayınca konuşma metni gitmeden önce iznin sorulur.</p>{/if}
    {#if thinks && p.dms}<Row title="Özel mesajları AI ile incele" hint="Kapalıyken özel mesajlar yalnız bu bilgisayarda, kurallarla okunur" long><Switch on={p.aiDms} label="Özel mesajları AI ile incele" onchange={(aiDms) => draft.set({ aiDms })} /></Row>{/if}
  </div>
</div>
<div class="panel spaced">
  <h2>Bu bilgisayardaki arşiv</h2>
  {#if archive}
    <dl class="ch-facts">
      <div><dt>Takibin başladığı gün</dt><dd>{full(dayAt(archive.at))}</dd></div>
      <div><dt>İlk okumanın sınırı</dt><dd>{full(dayAt(archive.floor))}</dd></div>
      <div><dt>En eski mesaj</dt><dd>{archive.oldest ? full(dayAt(archive.oldest)) : 'Yok'}</dd></div>
      <div><dt>Son kontrol</dt><dd>{archive.checked ? clockOf(archive.checked) : 'Daha yok'}</dd></div>
      <div><dt>Mesaj</dt><dd>{number(archive.posts)}{archive.dms ? `, ${number(archive.dms)} özel` : ''}</dd></div>
      <div><dt>Diskte</dt><dd>{archive.bytes ? sizeOf(archive.bytes) : 'Örnek, yazılmaz'}</dd></div>
    </dl>
    {#if desk.sync?.behind}<p class="ch-hint">Eksik günler tamamlanıyor.</p>{/if}
    {#if archive.behind.length}<details><summary>Eksik kalan {archive.behind.length} konuşma</summary><ul>{#each archive.behind as r (r.room)}<li><b>{r.name}</b> {r.problem ?? 'Okunmayı bekliyor'}</li>{/each}</ul></details>{/if}
    {#if archive.older.length}<details><summary>Soruyla taranmış eski dönemler</summary><ul>{#each archive.older as o, i (i)}<li><b>{o.name}</b> {rangeText(o.since, o.until)}</li>{/each}</ul></details>{/if}
    {#if archive.cleared.length}<details><summary>Temizlenmiş dönemler</summary><ul>{#each archive.cleared as c, i (i)}<li>{c.since <= '1970-01-02' ? `${full(c.until)} ve öncesi` : rangeText(c.since, c.until)}{c.dm ? ', yalnız özel mesajlar' : ''}</li>{/each}</ul></details>{/if}
  {/if}
  <p class="small muted">Mesajlar şifreli durur, yaşlandıkça silinmez. Yedeklere ve dışa aktarmaya girmez.</p>
  {#if !desk.box?.demo}
    <h3>Arşivi temizle</h3>
    <div class="ch-clearrow">
      <label>Başlangıç<input class="field" type="date" value={span.since ?? ''} onchange={(e) => (span.since = (e.currentTarget.value as Day) || null)}></label>
      <label>Bitiş<input class="field" type="date" value={span.until ?? ''} onchange={(e) => (span.until = (e.currentTarget.value as Day) || null)}></label>
      <label class="ch-check"><input type="checkbox" bind:checked={span.dm}>Yalnız özel mesajlar</label>
    </div>
    <div class="ch-clearrow">
      <Sure label="Seçileni temizle{count === null ? '' : ` (${number(count)} mesaj)`}" question="{number(count ?? 0)} mesaj bu bilgisayardan silinsin mi? Yeniden indirilmez." action="Sil" disabled={!count} onsure={clear} />
      <Sure label="Bu hesabın arşivini sil" question="Bütün mesajlar silinsin ve takip dursun mu?" action="Hepsini sil" onsure={forget} />
    </div>
    <p class="small muted">Rocket.Chat’teki mesajlar ve daha önce aldığın görev, not ve toplantılar değişmez.</p>
  {/if}
</div>
