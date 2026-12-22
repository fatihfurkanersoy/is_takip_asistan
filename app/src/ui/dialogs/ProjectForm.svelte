<script lang="ts">
  import { onMount, untrack } from 'svelte';
  import { freshColor } from '../../core/color.ts';
  import { COLORS, ICON_NAMES, ICONS, type Id } from '../../core/model.ts';
  import { a } from '../lib/app.svelte.ts';
  import Icon from '../parts/Icon.svelte';
  let { id, called = '' }: { id: Id | null; called?: string } = $props();
  const old = untrack(() => a.project(id));
  // Yeni projede henüz kullanılmayan bir renk ve simge seçili gelir.
  const used = untrack(() => Object.values(a.state.projects));
  const freshIcon = () => ICONS.find((x) => !used.some((p) => p.icon === x)) ?? ICONS[used.length % ICONS.length]!;
  let name = $state(untrack(() => old?.name ?? called));
  let color = $state<string>(old?.color ?? freshColor(used.map((p) => p.color)));
  let icon = $state(old?.icon ?? freshIcon());
  // Projenin rengi listede yoksa (önceki sürümden) o da seçenek olarak durur, kullanıcı istemeden değişmez.
  const swatches: readonly string[] = old && !COLORS.some((c) => c === old.color) ? [old.color, ...COLORS] : COLORS;
  let labels = $state(old?.labels.join(', ') ?? '');
  let repos = $state(old?.repos.join(', ') ?? '');
  let wiki = $state(old?.wiki ?? '');
  let input: HTMLInputElement;
  onMount(() => input.focus({ preventScroll: true }));
  const list = (text: string) => text.split(',').map((x) => x.trim()).filter(Boolean);

  async function save(event: SubmitEvent) {
    event.preventDefault();
    if (!name.trim()) return input.focus();
    if (old) {
      const links = { wiki, ...(a.settings.gitlab.on && { labels: list(labels), repos: list(repos) }) };
      if (await a.run({ type: 'project.edit', id: old.id, name, color, icon, ...links })) a.close();
      return;
    }
    const r = await a.run({ type: 'project.add', name, color, icon });
    if (r) {
      a.close();
      a.go('projects', r.created);
    }
  }
</script>

<form class="panel spaced" style:--pc={color} onsubmit={save}>
  <div class="pair">
    <div class="row"><span class="picon"><Icon name={icon} /></span><h2>{old ? 'Projeyi düzenle' : 'Yeni proje'}</h2></div>
    <button type="button" class="icon" aria-label="Kapat" onclick={() => a.close()}><Icon name="x" /></button>
  </div>
  <div class="formrow">
    <label class="wider">Proje adı<input bind:this={input} bind:value={name} required maxlength="60" class="field" placeholder="Örneğin: Motor ECU" autocomplete="off"></label>
    <div class="choice" role="radiogroup" aria-label="Renk">
      <span>Renk</span>
      <div class="row">
        {#each swatches as c, i (c)}
          <button type="button" class="swatch" role="radio" aria-checked={color === c} aria-label="Renk {i + 1}" style:--pc={c} onclick={() => (color = c)}></button>
        {/each}
      </div>
    </div>
    <button class="solid" type="submit">{old ? 'Kaydet' : 'Ekle'}</button>
  </div>
  <div class="choice" role="radiogroup" aria-label="Simge">
    <span>Simge</span>
    <div class="row wrap">
      {#each ICONS as n (n)}
        <button type="button" class="picon pick" role="radio" aria-checked={icon === n} aria-label={ICON_NAMES[n]} title={ICON_NAMES[n]} onclick={() => (icon = n)}><Icon name={n} /></button>
      {/each}
    </div>
  </div>
  {#if old}
    <div class="formrow">
      <label class="wider">Wiki adresi<input bind:value={wiki} class="field" placeholder="https://gitlab.sirket.com/ekip/proje/-/wikis/home" maxlength="500" autocomplete="off" spellcheck="false"></label>
      {#if a.settings.gitlab.on}
        <label title="İşlerin başlığının önündeki ad da olur">GitLab etiketleri<input bind:value={labels} class="field" placeholder="virgülle ayır" autocomplete="off"></label>
        <label>Kod depoları<input bind:value={repos} class="field" placeholder="grup/depo" autocomplete="off"></label>
      {/if}
    </div>
  {/if}
</form>
