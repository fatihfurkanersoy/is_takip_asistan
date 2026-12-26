<script lang="ts">
  // Günlük satırının GitLab kutusu. Basınca ne olacağına times.svelte.ts karar verir: bağlı projenin işinde süreyi GitLab’a yazar, öbürlerinde kullanıcının beyanıdır.
  import type { Mark } from '../../core/work.ts';
  let { mark, label, sends = false, loose = false, busy = false, taken = false, onclick }: {
    mark: Mark; label: string;
    /** Boş kutu basınca süreyi GitLab’a gönderir. */
    sends?: boolean;
    /** Satır bir GitLab işine bağlı değil, tiki süre göndermez. */
    loose?: boolean;
    /** Gönderiliyor, siliniyor ya da sonucu bekleniyor. */
    busy?: boolean;
    /** Süre GitLab’da kayıtlı, kutu kullanıcının beyanı değildir. */
    taken?: boolean; onclick: () => void;
  } = $props();
  const STATE = { open: 'false', done: 'true', changed: 'mixed', kept: 'false' } as const;
  const HINT = { open: 'GitLab’a girdiysen işaretle', done: 'GitLab’a girdiğini işaretledin', changed: 'Süre değişti. GitLab’ı düzelttiysen yeniden işaretle', kept: 'İşareti geri koy' };
  const hint = $derived(busy ? 'GitLab’dan yanıt bekleniyor' : loose ? (mark === 'done' ? 'GitLab’a bağlanmadan tiklendi, süresi gönderilmedi' : 'GitLab’a bağlı değil, tiklersen süresi gönderilmez') : taken && mark === 'done' ? 'GitLab’da kayıtlı' : taken && mark === 'changed' ? 'GitLab’daki süre farklı' : sends && mark === 'open' ? 'Süreyi GitLab’a gönder' : HINT[mark]);
</script>

<!-- Süzgeçte işaretlenen satır kalkar. Çift tıklamanın ikincisi alttaki satırı işaretlemesin. -->
<button
  type="button" class={['markbox', mark, { sends: sends && mark === 'open', loose, busy }]} role="checkbox" aria-checked={STATE[mark]} aria-busy={busy || undefined} aria-label={label} title={hint}
  onclick={(e) => e.detail < 2 && !busy && onclick()}><i></i></button>
