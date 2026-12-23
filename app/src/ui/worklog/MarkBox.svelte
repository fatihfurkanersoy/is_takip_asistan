<script lang="ts">
  // “Bu çalışmayı GitLab’a girdim” kutusu. Yalnız kullanıcının beyanıdır, sunucuya bir şey yazmaz.
  import type { Mark } from '../../core/work.ts';
  let { mark, label, onclick }: { mark: Mark; label: string; onclick: () => void } = $props();
  const STATE = { open: 'false', done: 'true', changed: 'mixed' } as const;
  const HINT = { open: 'GitLab’a girdiysen işaretle', done: 'GitLab’a girdiğini işaretledin', changed: 'Süre değişti. GitLab’ı düzelttiysen yeniden işaretle' };
</script>

<!-- Süzgeçte işaretlenen satır kalkar. Çift tıklamanın ikincisi alttaki satırı işaretlemesin. -->
<button
  type="button" class={['markbox', mark]} role="checkbox" aria-checked={STATE[mark]} aria-label={label} title={HINT[mark]}
  onclick={(e) => e.detail < 2 && onclick()}><i></i></button>
