import type { Id } from '../../core/model.ts';

/** Sürüklenen şey: görev, öneri, başlığın planda görünen bütün görevleri ya da proje kartı. */
export interface Cargo {
  kind: 'task' | 'offer' | 'section' | 'project';
  ids: Id[]; projectId: Id | null;
}
const isWork = (cargo: Cargo) => cargo.kind !== 'project';

/** Sürüklenen iş ve altında durduğu yer. */
class Drag {
  cargo = $state.raw<Cargo | null>(null);
  over = $state<string | null>(null);

  has = (id: Id) => !!this.cargo?.ids.includes(id);
  start(event: DragEvent, cargo: Cargo) {
    event.stopPropagation();
    this.cargo = cargo;
    event.dataTransfer!.effectAllowed = 'move';
    event.dataTransfer!.setData('text/plain', cargo.ids[0]!);
  }
  end = () => {
    this.cargo = this.over = null;
  };
  /** Bırakma alanının olayları. İçteki alan, içinde durduğu alandan önce gelir. Kabul etmediğini dıştakine bırakır. */
  zone(key: string, drop: (cargo: Cargo) => unknown, takes: (cargo: Cargo) => boolean = isWork) {
    const fits = () => (this.cargo && takes(this.cargo) ? this.cargo : null);
    return {
      ondragover: (event: DragEvent) => {
        if (!fits()) return;
        event.preventDefault();
        event.stopPropagation();
        this.over = key;
      },
      ondragleave: () => {
        if (this.over === key) this.over = null;
      },
      ondrop: (event: DragEvent) => {
        const cargo = fits();
        if (!cargo) return;
        event.preventDefault();
        event.stopPropagation();
        this.end();
        drop(cargo);
      },
    };
  }
}
export const drag = new Drag();
export type Zone = ReturnType<Drag['zone']>;
