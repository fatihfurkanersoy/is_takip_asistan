// Büyütülen fotoğraf. Kapanınca odak onu açan küçük resme döner.
export interface Shown { src: string; name: string; about: string }
class Viewer {
  shown = $state.raw<Shown | null>(null);
  #from: HTMLElement | null = null;
  show(photo: Shown, from: HTMLElement) {
    this.#from = from;
    this.shown = photo;
  }
  close() {
    this.shown = null;
    if (this.#from?.isConnected) this.#from.focus({ preventScroll: true });
    this.#from = null;
  }
}
export const viewer = new Viewer();
