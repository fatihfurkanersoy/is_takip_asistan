<script lang="ts">
  // Süresi GitLab’da duran satırda iki soru: işareti kaldırırken “GitLab’dan da silinsin mi?”, satırı silerken gizlemek mi, oradan da silmek mi?
  import { fmtDay, yearOf } from '../../core/dates.ts';
  import { clearPlan, logsOf, matesIn, planText } from '../../core/time-plan.ts';
  import { shortSpan, workProject } from '../../core/work.ts';
  import { a } from '../lib/app.svelte.ts';
  import { times } from '../lib/times.svelte.ts';
  import Icon from '../parts/Icon.svelte';
  import IssueChip from '../parts/IssueChip.svelte';

  const kind = $derived(times.ask!.kind), e = $derived(a.state.workEntries[times.ask!.id]);
  const logs = $derived(e ? logsOf(a.state, e) : []), mates = $derived(e ? matesIn(a.state, e) : []);
  const pool = $derived(e?.source?.pool), wipes = $derived(!!e && !pool && times.isMine(e));
  let box = $state<HTMLDialogElement>();
  $effect(() => box?.showModal());
  // Satır bu arada gittiyse sorulacak bir şey kalmamıştır.
  $effect(() => { if (!e) times.ask = null; });

  function wipe() {
    const { kind } = times.ask!, entry = e!;
    box!.close();
    void times.wipe(kind, entry);
  }
  function local() {
    const id = e!.id, unmark = kind === 'clear';
    box!.close();
    void a.run(unmark ? { type: 'work.mark', id, done: false } : { type: 'work.hide', id });
  }
</script>

{#if e}
  <!-- svelte-ignore a11y_no_noninteractive_element_interactions, a11y_click_events_have_key_events -->
  <dialog
    bind:this={box} class="asker" aria-labelledby="soru-baslik" onclose={() => (times.ask = null)} onkeydown={(event) => event.stopPropagation()}
    onclick={(event) => { if (event.target === box) box.close(); }}>
    <div class="askbody">
      <div class="pair"><h2 id="soru-baslik">{kind === 'clear' ? 'GitLab’dan da silinsin mi?' : 'Silmek yerine gizlensin mi?'}</h2><button type="button" class="icon" aria-label="Kapat" onclick={() => box!.close()}><Icon name="x" /></button></div>
      <div class="askof">
        <p class="underof">{[`${fmtDay(e.day)} ${yearOf(e.day)}`, workProject(a.state, e)].filter(Boolean).join(' · ')} {#if e.link}<IssueChip link={e.link} plain />{/if}</p>
        <p class="asktitle"><span>{e.title}</span><b>{pool ? '' : shortSpan(e.source!.minutes)}</b></p>
        {#each mates as m (m.id)}<p class="asktitle also"><span>{m.title}</span><b>{pool ? '' : shortSpan(m.source!.minutes)}</b></p>{/each}
      </div>
      {#if pool}<p>GitLab’daki {shortSpan(pool.total)} bu çalışmaların ortak süresi, daha paylaştırılmadı. Oradan silmek için önce uyarılardan paylaştır.</p>
      {:else if mates.length}<p>GitLab’daki {logs.length > 1 ? `${logs.length} kayıt` : 'tek kayıt'} bu çalışmaların ortak süresi. {wipes ? planText(clearPlan(a.state, e)) : ''}</p>
      {:else if logs.length > 1}<p>GitLab’da bu çalışmanın {logs.length} kaydı var: {logs.map((t) => shortSpan(Math.round(t.seconds / 60))).join(' ve ')}.</p>{/if}
      {#if kind === 'clear'}
        <p>Çalışma kaydı günlükte kalır. Yalnızca işareti kaldırırsan satırda <b>“GitLab’da kayıt var”</b> uyarısını görürsün.</p>
      {:else}
        <p>Bu çalışmanın süresi GitLab’da da kayıtlı.{#if wipes}{' '}<b>Silersen</b> oradaki kayıt da silinir, geri alınamaz.{/if}</p>
        <p><b>Gizlersen</b> GitLab’daki durur, satır günlükten ve toplamlardan çıkar. İstediğinde Ayarlar’ın GitLab bölümünden geri koyarsın.</p>
      {/if}
      <div class="askfoot">
        <button type="button" class="flat" onclick={() => box!.close()}>Vazgeç</button>
        {#if kind === 'clear'}
          <!-- svelte-ignore a11y_autofocus -->
          <button type="button" class="ghost" autofocus onclick={local}>Yalnızca işareti kaldır</button>
          {#if wipes}<button type="button" class="solid wipe" onclick={wipe}><Icon name="trash" />GitLab’dan da sil</button>{/if}
        {:else}
          {#if wipes}<button type="button" class="ghost wipe" onclick={wipe}><Icon name="trash" />GitLab’dan da sil</button>{/if}
          <!-- svelte-ignore a11y_autofocus -->
          <button type="button" class="solid" autofocus onclick={local}><Icon name="eye" />Gizle</button>
        {/if}
      </div>
    </div>
  </dialog>
{/if}
