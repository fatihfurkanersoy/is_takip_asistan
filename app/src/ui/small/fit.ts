import type { Attachment } from 'svelte/attachments';
import { api } from '../lib/bridge.ts';

/** Pencereyi bu kutunun yüksekliğine getirir. */
export const fit: Attachment<HTMLElement> = (node) => {
  // Pencerenin kendi çerçeve çizgisi de yer kaplar.
  const watch = new ResizeObserver(() => node.offsetHeight && void api.fit(node.offsetHeight + 2));
  watch.observe(node);
  return () => watch.disconnect();
};
