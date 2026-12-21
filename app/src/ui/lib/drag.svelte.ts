import type { Id } from '../../core/model.ts';

/** Sürüklenen iş ve altında durduğu yer. */
class Drag {
  id = $state<Id | null>(null);
  over = $state<string | null>(null);

  start(event: DragEvent, id: Id) {
    this.id = id;
    event.dataTransfer!.effectAllowed = 'move';
    event.dataTransfer!.setData('text/plain', id);
  }
  end = () => {
    this.id = this.over = null;
  };
  /** Bırakma alanının olayları. İçteki alan, içinde durduğu alandan önce gelir. */
  zone(key: string, drop: (id: Id) => unknown) {
    return {
      ondragover: (event: DragEvent) => {
        if (!this.id) return;
        event.preventDefault();
        event.stopPropagation();
        this.over = key;
      },
      ondragleave: () => {
        if (this.over === key) this.over = null;
      },
      ondrop: (event: DragEvent) => {
        const id = this.id;
        if (!id) return;
        event.preventDefault();
        event.stopPropagation();
        this.end();
        drop(id);
      },
    };
  }
}
export const drag = new Drag();
