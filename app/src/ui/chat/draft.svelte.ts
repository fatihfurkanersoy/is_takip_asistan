// Özelleştir’in taslağı. Kaydedilene kadar özet değişmez.
import type { Placed } from '../../core/chat/heads.ts';
import { headBook, newHead, OTHER } from '../../core/chat/heads.ts';
import type { ChatPrefs, Head, RoomRule } from '../../core/chat/types.ts';
import { byPos } from '../../core/model.ts';
import { a, attempt } from '../lib/app.svelte.ts';
import { api } from '../lib/bridge.ts';
import { desk } from './chat.svelte.ts';

export class Draft {
  prefs = $state.raw<ChatPrefs>(desk.prefs!);
  /** Taslak açıldığındaki tercihler. */
  #from = JSON.stringify(desk.prefs);
  dirty = $derived(JSON.stringify(this.prefs) !== this.#from);
  #known = $derived(new Set([...desk.book.list.map((h) => h.id), ...Object.values(a.state.projects).map((p) => `p:${p.id}`)]));
  /** Yeni açılan başlıklar da listede ve sayılarda görünür. */
  book = $derived.by(() => {
    const made: Head[] = [];
    for (const h of this.prefs.heads) if (!this.#known.has(h.id)) made.push(newHead(h.id, h.name, 'user', [...desk.book.list, ...made]));
    return headBook({ projects: Object.values(a.state.projects).sort(byPos), prefs: this.prefs, found: [...desk.box!.found, ...made], room: (id) => desk.rooms.get(id) });
  });
  /** Kaydedince başka başlığa geçecek konular ve başlıkların eski, yeni sayıları. */
  moves = $derived.by(() => {
    const places: readonly (Placed & { key: string })[] = desk.box!.places, before = new Map<string, number>(), after = new Map<string, number>();
    let moved = 0;
    const seen = new Set(desk.box!.items.map((i) => i.key));
    for (const p of places) {
      if (!seen.has(p.key)) continue;
      const x = desk.book.place(p).head, y = this.book.place(p).head;
      before.set(x, (before.get(x) ?? 0) + 1);
      after.set(y, (after.get(y) ?? 0) + 1);
      if (x !== y) moved++;
    }
    const changed = [...new Set([...before.keys(), ...after.keys()])].filter((id) => (before.get(id) ?? 0) !== (after.get(id) ?? 0)).map((id) => ({ id, name: this.book.get(id).name, from: before.get(id) ?? 0, to: after.get(id) ?? 0 }));
    return { moved, changed };
  });

  set(change: Partial<ChatPrefs>) {
    this.prefs = { ...this.prefs, ...change };
  }
  ruleOf = (room: string): RoomRule => this.prefs.rooms[room] ?? {};
  rule(room: string, change: { [K in keyof RoomRule]?: RoomRule[K] | undefined }) {
    const next = Object.fromEntries(Object.entries({ ...this.ruleOf(room), ...change }).filter(([, v]) => v !== undefined && v !== '')) as RoomRule, { [room]: _, ...rest } = this.prefs.rooms;
    this.set({ rooms: Object.keys(next).length ? { ...rest, [room]: next } : rest });
  }
  /** Adı boş bırakılan başlık kendi adına döner. */
  rename(id: string, name: string) {
    const rest = this.prefs.heads.filter((h) => h.id !== id), own = desk.box!.found.find((h) => h.id === id)?.name ?? a.project(id.slice(2))?.name;
    const next = name.trim() || (this.#known.has(id) ? own : '') || '';
    this.set({ heads: next && next !== own ? [...rest, { id, name: next }] : rest });
  }
  add(name: string): string {
    const same = this.book.list.find((h) => h.name.toLocaleLowerCase('tr-TR') === name.trim().toLocaleLowerCase('tr-TR'));
    if (same) return same.id;
    const id = `u:${crypto.randomUUID()}`;
    this.set({ heads: [...this.prefs.heads, { id, name: name.trim() }] });
    return id;
  }
  /** Önerisi olan ve elle seçilmemiş kanallar. */
  offers = $derived(desk.box!.rooms.filter((r) => r.kind !== 'dm' && !this.prefs.rooms[r.id]?.head && r.auto && r.auto.head !== OTHER));
  takeOffers(ids: readonly string[]) {
    const rooms = { ...this.prefs.rooms };
    for (const r of this.offers) if (ids.includes(r.id)) rooms[r.id] = { ...rooms[r.id], head: r.auto!.head };
    this.set({ rooms });
  }
  async save(): Promise<boolean> {
    let ok = false;
    await attempt(async () => {
      await api.keepChatPrefs(this.prefs);
      await desk.load();
      this.#from = JSON.stringify(this.prefs);
      ok = true;
    });
    return ok;
  }
}
