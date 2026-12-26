<script lang="ts">
  import { tick, untrack } from 'svelte';
  import { ACCENTS, HOTKEYS, TEXT_SIZES, THEMES, type FontId, type Settings } from '../../core/settings.ts';
  import { a } from '../lib/app.svelte.ts';
  import { api } from '../lib/bridge.ts';
  import Icon from '../parts/Icon.svelte';
  import Switch from '../parts/Switch.svelte';
  import Norm from '../worklog/Norm.svelte';
  import AiPage from './AiPage.svelte';
  import AiPanel from './AiPanel.svelte';
  import GitLabPage from './GitLabPage.svelte';
  import GitLabPanel from './GitLabPanel.svelte';
  import RecordsPanel from './RecordsPanel.svelte';
  import RocketPanel from './RocketPanel.svelte';
  import Row from './Row.svelte';

  const s = $derived(a.settings);
  const THEME_NAMES = { light: 'Açık', dark: 'Koyu' } as const;
  /** Aileler kendi adıyla yazar. “Mevcut” bilgisayarda kurulu olandır: Inter, yoksa Windows’un yazı tipi. */
  const FONT_NAMES: [FontId, string][] = [['dm-sans', 'DM Sans'], ['inter', 'Inter'], ['manrope', 'Manrope'], ['source-sans-3', 'Source Sans 3'], ['current', 'Mevcut']];
  const LEADS = [[0, 'Başlarken'], [5, '5 dk önce'], [10, '10 dk önce'], [15, '15 dk önce'], [30, '30 dk önce']] as const;
  const keys = (hotkey: string) => hotkey.replace('Control', 'Ctrl').replace('Space', 'Boşluk').replaceAll('+', ' ');
  const valueOf = (event: Event) => (event.currentTarget as HTMLSelectElement).value;
  type Flag = { [K in keyof Settings]: Settings[K] extends boolean ? K : never }[keyof Settings];
  // İçteki sayfadan dönünce odak onu açan düğmeye geçer.
  const page = $derived(a.aiPage ? 'ai' : a.gitlabPage);
  let inside = untrack(() => page);
  $effect(() => {
    const from = inside;
    inside = page;
    if (from && !page) void tick().then(() => document.querySelector<HTMLElement>(`[data-opens=${from}]`)?.focus());
  });
</script>

{#snippet flag(name: Flag, label: string)}<Switch on={s[name]} {label} onchange={(on) => a.set({ [name]: on })} />{/snippet}

{#if a.aiPage && !a.demo}<AiPage />{:else if a.gitlabPage && !a.demo}<GitLabPage page={a.gitlabPage} />{:else}
<h1>Ayarlar</h1>
<div class="board">
  <div class="stack">
    <div class="panel spaced">
      <h2>Görünüm</h2>
      <div>
        <Row title="Tema">
          <div class="either" role="radiogroup" aria-label="Tema">
            {#each THEMES as theme (theme)}<label><input type="radio" name="theme" value={theme} checked={s.theme === theme} onchange={() => a.set({ theme })}><Icon name={theme === 'light' ? 'sun' : 'moon'} />{THEME_NAMES[theme]}</label>{/each}
          </div>
        </Row>
        <Row title="Yazı tipi">
          <select class="field" aria-label="Yazı tipi" value={s.fontId} onchange={(e) => a.set({ fontId: valueOf(e) as FontId })}>
            {#each FONT_NAMES as [id, name] (id)}<option value={id}>{name}</option>{/each}
          </select>
        </Row>
        <p class="specimen">Çalışma günlüğü · Işık ölçümü · 09:35 · #142</p>
        <Row title="Yazı boyutu" hint="Ctrl tuşuna basıp fare tekerleğini çevirmek de büyütür">
          <select class="field" aria-label="Yazı boyutu" value={String(s.textSize)} onchange={(e) => a.set({ textSize: Number(valueOf(e)) })}>
            <option value="0">{s.textSize ? 'Otomatik' : `Otomatik, %${a.status.textSize}`}</option>
            {#each TEXT_SIZES as n (n)}<option value={String(n)}>%{n}</option>{/each}
          </select>
        </Row>
        <Row title="Vurgu rengi">
          <div class="row" role="radiogroup" aria-label="Vurgu rengi">
            {#each ACCENTS as c, i (c)}
              <button type="button" class="swatch" role="radio" aria-checked={s.accent === c} aria-label="Renk {i + 1}" style:--pc={c} onclick={() => a.set({ accent: c })}></button>
            {/each}
          </div>
        </Row>
        <Row title="İşlemci çizimi">{@render flag('drawing', 'İşlemci çizimi')}</Row>
        <Row title="Görev listesinin boyu" hint="Fazlası listenin içinde kayar, proje kartları yerinde kalır">
          <div class="row">
            {#if s.rows > 0}
              <input class="field short" type="number" min="3" max="50" aria-label="Görünen iş sayısı" value={s.rows} onchange={(e) => a.set({ rows: Math.min(50, Math.max(3, Math.round(Number(valueOf(e))) || 8)) })}>
            {/if}
            <select class="field" aria-label="Görev listesinin boyu" value={String(Math.min(s.rows, 1))} onchange={(e) => a.set({ rows: Number(valueOf(e)) && (valueOf(e) === '1' ? 8 : -1) })}>
              <option value="0">Otomatik, ekrana sığdır</option>
              <option value="1">Sayıyı ben yazayım</option>
              <option value="-1">Hepsini göster</option>
            </select>
          </div>
        </Row>
        <Row title="Kaldığın yer kartları" hint="Planım’ın altındaki proje özetleri">{@render flag('recent', 'Kaldığın yer kartları')}</Row>
      </div>
    </div>
    <div class="panel spaced">
      <h2>Bölümler</h2>
      <div>
        <Row title="Bekleyenler" hint="Kapatınca kayıtlar silinmez, yalnız gizlenir">{@render flag('waits', 'Bekleyenler')}</Row>
        <Row title="Toplantılar görev listesinde" hint="Günün toplantıları “toplantıya katılım” diye görev gibi bekler">{@render flag('meetings', 'Toplantılar görev listesinde')}</Row>
        <Row title="Öneriler" hint="GitLab ve yapay zekâdan gelenler. Kapatınca silinmez, yalnız gizlenir">{@render flag('offers', 'Öneriler')}</Row>
        <Row title="Rocket.Chat mesajları" hint="Projelerde sakladığın mesajlar">{@render flag('chat', 'Rocket.Chat mesajları')}</Row>
      </div>
    </div>
    <div class="panel spaced">
      <h2>Çalışma düzeni</h2>
      <p class="small muted">Yalnız istatistiklerdeki fazla mesai için. Yazmazsan hesaplanmaz.</p>
      <Norm />
    </div>
    <div class="panel spaced">
      <div class="pair"><h2>Hatırlatma</h2><button type="button" class="ghost" onclick={() => api.tryReminder()}>Dene</button></div>
      <div>
        <Row title="Toplantıdan ne kadar önce">
          <select class="field" aria-label="Toplantıdan ne kadar önce" value={String(s.lead)} onchange={(e) => a.set({ lead: Number(valueOf(e)) })}>
            {#each LEADS as [n, name] (n)}<option value={String(n)}>{name}</option>{/each}
          </select>
        </Row>
        <Row title="Nasıl gösterilsin">
          <select class="field" aria-label="Nasıl gösterilsin" value={s.remind} onchange={(e) => a.set({ remind: valueOf(e) as Settings['remind'] })}>
            <option value="card">Asistan kartı</option>
            <option value="system">{a.status.platform === 'win32' ? 'Windows bildirimi' : 'Sistem bildirimi'}</option>
          </select>
        </Row>
        <Row title="Ses">{@render flag('sound', 'Ses')}</Row>
      </div>
    </div>
    <div class="panel spaced">
      <h2>Pencere</h2>
      <div>
        <Row title="Kapatınca arkada çalışsın" hint="Saatin yanında bekler, toplantıları hatırlatır">{@render flag('tray', 'Kapatınca arkada çalışsın')}</Row>
        {#if a.status.platform !== 'linux'}
          <Row title="Bilgisayar açılınca başlasın">{@render flag('autostart', 'Bilgisayar açılınca başlasın')}</Row>
        {/if}
        <Row
          title="Her yerden hızlı ekle" warn={a.status.hotkey === 'taken'}
          hint={a.status.hotkey === 'taken' ? 'Bu kısayolu başka bir program kullanıyor' : 'Başka bir programdayken de çalışır'}>
          <select class="field" aria-label="Her yerden hızlı ekle" value={s.hotkey} onchange={(e) => a.set({ hotkey: valueOf(e) })}>
            {#each HOTKEYS as k (k)}<option value={k}>{keys(k)}</option>{/each}
            <option value="">Kapalı</option>
          </select>
        </Row>
      </div>
    </div>
  </div>
  <div class="stack">
    <RecordsPanel />
    <!-- Bağlantılar yalnız kullanıcının kendi kayıtlarıyla çalışır. -->
    {#if !a.demo}<GitLabPanel />{#if s.chat}<RocketPanel />{/if}<AiPanel />{/if}
  </div>
</div>
<p class="small muted">Asistan {a.info.version} · Kayıtların bu bilgisayarda durur.</p>
{/if}
