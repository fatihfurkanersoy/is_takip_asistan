import type { Day } from '../../core/dates.ts';
import type { Id } from '../../core/model.ts';
import { a } from './app.svelte.ts';
import type { Cargo } from './drag.svelte.ts';

/** Sürüklenen görevi, başlığın görevlerini ya da öneriyi bırakıldığı yere taşır. Öneri böylece göreve dönüşür. */
export function land(cargo: Cargo, to: { ids?: Id[]; day?: Day | null; week?: Day | null; before?: Id | null; sectionId?: Id | null }) {
  const { ids = cargo.ids, ...rest } = to;
  if (cargo.kind === 'offer') return a.run({ type: 'suggestion.take', id: cargo.ids[0]!, ...rest });
  return a.run({ type: 'task.plan', id: ids[0]!, ...(ids.length > 1 && { along: ids }), ...rest });
}
