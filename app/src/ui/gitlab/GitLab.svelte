<script lang="ts">
  // GitLab sekmesi: projenin açık işleri, kişilere göre takvimde ya da tek listede. Yalnız okur; kişisel kayıtlara da GitLab’a da bir şey yazmaz.
  import { onMount, tick, untrack } from 'svelte';
  import { SCALES, scaleName } from '../../core/team-plan.ts';
  import { a, clockOf } from '../lib/app.svelte.ts';
  import { api } from '../lib/bridge.ts';
  import Icon from '../parts/Icon.svelte';
  import Blank from './Blank.svelte';
  import FilterMenu from './FilterMenu.svelte';
  import IssueCard from './IssueCard.svelte';
  import IssueList from './IssueList.svelte';
  import PeopleMenu from './PeopleMenu.svelte';
  import Plan from './Plan.svelte';
  import { team } from './team.svelte.ts';

  const held = $derived(team.team), view = $derived(team.view), status = $derived(team.status), plan = $derived(team.choice.view === 'plan');
  const open = $derived(held?.issues.find((i) => i.iid === team.shown?.iid));
  /** Fareyle seçilen ara ölçek de menüde yerini alır. */
  const scales = $derived([...new Set([...SCALES.map(([days]) => days as number), team.days])].sort((x, y) => x - y));
  /** Tek kişinin işleri zaten farklıdır. */
  const count = $derived(view && `${view.issues.length} ${plan && view.groups.length > 1 ? 'farklı iş' : 'iş'}`);
  const read = $derived(!held ? '' : status.reading === 'issues' ? 'Okunuyor…'
    : status.reading === 'notes' && held.gaps.notes ? `Yorumlar okunuyor, ${held.gaps.notes} iş kaldı` : `Son okuma ${clockOf(held.at)}`);
  /** Görünen bilginin neden eksik ya da eski olabileceği. */
  const warnings = $derived(!held ? [] : [
    status.problem && `${status.problem} Görünen bilgi ${clockOf(held.at)} okumasından.`,
    held.me === null && 'GitLab bu anahtarın kimin olduğunu söylemiyor. O yüzden Bana özel boş, kimse “Ben” diye işaretlenmedi.',
    held.gaps.members && 'Projenin üye listesi okunamadı. Yalnız sen ve iş atananlar biliniyor, etiketlenenler eksik olabilir.',
    !status.reading && held.gaps.notes && `${held.gaps.notes} işin yorumları okunamadı. O işlerde etiketlenenler eksik olabilir.`,
  ].filter((x) => x));
  /** Seçili kişilerin görünen işi yoksa nedeni. */
  const none = $derived(view?.undated ? `${view.undated} işin son tarihi yok, o yüzden görünmüyor.`
    : `${team.mine ? 'Sana atanan' : 'Seçili kişilere atanan'}${!team.mentions ? '' : team.mine ? ' ya da açıklamasında, yorumunda seni etiketleyen' : ' ya da onları etiketleyen'} açık iş ${team.mine ? 'bulunmadı' : 'yok'}.`);
  const connect = () => {
    a.go('settings');
    a.light('gitlab');
  };

  let root: HTMLElement;
  onMount(() => {
    void team.enter(true);
    const scroller = root.closest<HTMLElement>('.scroll')!, { top } = a.gitlab;
    let now = top;
    const look = () => (now = scroller.scrollTop);
    scroller.scrollTop = team.ready && team.team ? top : 0;
    scroller.addEventListener('scroll', look, { passive: true });
    return () => {
      scroller.removeEventListener('scroll', look);
      team.shown = null;
      team.set({ top: now });
    };
  });
  // Pencere tepside bırakıldıysa işler ekran kurulduktan sonra gelir, kalınan yere o zaman dönülür.
  let landed = untrack(() => team.ready && !!team.team);
  $effect(() => {
    if (landed || !team.ready || !team.team) return;
    landed = true;
    const { top } = untrack(() => a.gitlab);
    void tick().then(() => root?.closest('.scroll')?.scrollTo(0, top));
  });
  $effect(() => {
    void a.now;
    team.check();
  });
</script>

<div class="gl" bind:this={root}>
  <h1 class="gl-sr">GitLab</h1>
  {#if a.demo}
    <Blank icon="git" title="Örnek verilerde GitLab yok" text="Ekip planı, kendi GitLab bağlantınla çalışır.">
      <button type="button" class="solid" onclick={() => api.demo(false)}>Kendi kayıtlarıma dön</button>
    </Blank>
  {:else if !team.ready}
    <!-- İlk yanıt birkaç milisaniyede gelir, o arada yanlış bir şey yazılmaz. -->
  {:else if !status.ready}
    <Blank icon="git" title={status.problem ? 'GitLab okunamıyor' : 'GitLab bağlı değil'} text={status.problem ?? 'Projeni bir kez bağla: ekibin açık işleri, son tarihleri ve gecikenleri burada görünür. Yalnız okur, GitLab’a bir şey yazmaz.'}>
      <button type="button" class="solid" onclick={connect}>GitLab ayarlarını aç</button>
    </Blank>
  {:else if !held && status.problem}
    <Blank icon="git" title={status.denied ? 'Bu projeye erişim yok' : 'İşler okunamadı'} text={status.problem}>
      <button type="button" class="solid" disabled={!!status.reading} onclick={team.refresh}>{status.reading ? 'Okunuyor…' : 'Yeniden dene'}</button>
      <button type="button" class="ghost" onclick={connect}>GitLab ayarlarını aç</button>
    </Blank>
  {:else if !held || !view}
    <Blank icon="git" title="Ekibin işleri okunuyor…" text="İlk okuma projenin büyüklüğüne göre birkaç saniye sürebilir." busy />
  {:else}
    <div class="gl-top">
      <div class="gl-views" role="group" aria-label="Görünüm">
        <button type="button" aria-pressed={plan} onclick={() => team.choose({ view: 'plan' })}><Icon name="people" />Ekip planı</button>
        <button type="button" aria-pressed={!plan} onclick={() => team.choose({ view: 'list' })}><Icon name="list" />Tüm işler</button>
      </div>
      <span class="gl-project" title={held.project}><Icon name="git" />{held.project.split('/').at(-1)}</span>
      <span class="gl-read">
        <span title="Bu ekran GitLab’a hiçbir şey yazmaz"><Icon name="eye" />Salt okunur</span><span role="status">{read}</span>
        <button type="button" class={['icon', { busy: status.reading }]} aria-label="Yenile" title="GitLab’dan yeniden oku" disabled={!!status.reading} onclick={team.refresh}><Icon name="refresh" /></button>
      </span>
      <span class="gl-sums" role="status"><span>{count}</span>{#if view.late}<span class="gl-chip late">{view.late} geciken</span>{/if}</span>
    </div>
    <div class="gl-tools">
      {#if plan}
        <div class="gl-when">
          <b>{team.spread}</b>
          <button type="button" class="gl-btn sq" aria-label="Önceki hafta" title="Önceki hafta" onclick={() => team.shift(-1)}><Icon name="left" /></button>
          <button type="button" class="gl-btn sq" aria-label="Sonraki hafta" title="Sonraki hafta" onclick={() => team.shift(1)}><Icon name="right" /></button>
          <button type="button" class="gl-btn" onclick={() => team.home()}>Bugün</button>
          <span class="gl-scale">
            <button type="button" class="gl-btn sq" aria-label="Uzaklaştır" title="Daha çok gün göster. Günlerin üstünde tekerlekle de olur" disabled={team.next(1) === null} onclick={() => team.scale(team.next(1)!)}><Icon name="minus" /></button>
            <select class="gl-btn" aria-label="Ölçek" value={String(team.days)} onchange={(e) => team.scale(Number(e.currentTarget.value))}>
              {#each scales as days (days)}<option value={String(days)}>{scaleName(days)}</option>{/each}
            </select>
            <button type="button" class="gl-btn sq" aria-label="Yakınlaştır" title="Daha az gün göster. Günlerin üstünde tekerlekle de olur" disabled={team.next(-1) === null} onclick={() => team.scale(team.next(-1)!)}><Icon name="plus" /></button>
          </span>
        </div>
      {:else}<h2>Açık işler</h2>{/if}
      <div class="gl-pickers">
        <button type="button" class="gl-btn mine" aria-pressed={team.mine} title={team.mentions ? 'Bana atanan ve beni etiketleyen işler' : 'Bana atanan işler'} onclick={() => team.toggleMine()}><Icon name="person" />Bana özel</button>
        <PeopleMenu />
        <label class="gl-check"><input type="checkbox" checked={team.choice.undated} onchange={(e) => team.choose({ undated: e.currentTarget.checked })}>Tarihsizleri göster ({view.undated})</label>
        <FilterMenu />
      </div>
    </div>
    {#if warnings.length}
      <div class="gl-warnings" role="status">
        {#each warnings as text (text)}<p>{text}</p>{/each}
      </div>
    {/if}
    {#if !held.issues.length}
      <Blank icon="check" title="Bu projede açık iş yok" text="Yeni bir iş açılınca burada görünür." />
    {:else if !view.issues.length && team.filters}
      <Blank icon="search" title="Filtrelere uyan iş yok" text={!team.people ? 'Projenin bütün açık işlerinde arandı.' : `Seçili kişilerin işlerinde arandı.${team.mentions ? '' : ' Yalnız etiketlendikleri işler bunlara dahil değil.'}`}>
        <button type="button" class="solid" onclick={() => team.clear()}>Filtreleri temizle</button>
        {#if team.people}<button type="button" class="ghost" onclick={() => team.choose({ people: null, before: null })}>Bütün ekipte ara</button>{/if}
      </Blank>
    {:else if plan && view.groups.length}
      <Plan {view} />
    {:else if view.issues.length}
      <IssueList {view} />
    {:else if Array.isArray(team.people) && !team.people.length}
      <Blank icon="people" title="Kimse seçili değil" text="Kişiler menüsünden seç ya da bütün ekibi göster.">
        <button type="button" class="solid" onclick={() => team.choose({ people: null, before: null })}>Tümünü seç</button>
      </Blank>
    {:else}
      <Blank icon="check" title={team.mine ? 'Sana ait açık iş yok' : 'Görünen iş yok'} text={none}>
        {#if view.undated}<button type="button" class="solid" onclick={() => team.choose({ undated: true })}>Tarihsizleri göster</button>
        {:else if !team.mentions}<button type="button" class="solid" onclick={() => team.choose({ mentions: true })}>Etiketlenenleri dahil et</button>{/if}
        <button type="button" class="ghost" onclick={() => team.choose({ people: null, before: null })}>Bütün ekibi göster</button>
      </Blank>
    {/if}
    {#if team.shown && open}{#key team.shown}<IssueCard issue={open} shown={team.shown} />{/key}{/if}
  {/if}
</div>
