// Seçilen klasöre tek yönlü Markdown kopyası. Yalnız Asistan’ın kendi yazdığı dosyalar değişir.
import fs from 'node:fs';
import path from 'node:path';
import { dayAt } from '../core/dates.ts';
import { MARK, markdownFiles } from '../core/markdown.ts';
import { noLink, type LinkStatus } from '../core/protocol.ts';
import type { Records } from './records.ts';

interface Options { records: Records; now: () => number; onStatus?: () => void; log?: (where: string, error: unknown) => void }
interface Memory { at: number; files: string[] }
/** Art arda gelen değişiklikler tek yazımda toplanır. */
const SETTLE = 3000;

export class Mirror {
  status = noLink;
  #o: Options;
  #timer: NodeJS.Timeout | undefined;
  #day = '';

  constructor(options: Options) {
    this.#o = options;
    options.records.own.onChange(() => {
      if (!this.#folder) return;
      clearTimeout(this.#timer);
      this.#timer = setTimeout(() => this.write(), SETTLE);
    });
  }
  get #folder() {
    const { on, folder } = this.#o.records.settings.mirror;
    return on ? folder : '';
  }
  connect(folder: string) {
    this.#o.records.saveSettings({ mirror: { on: true, folder } });
    this.write();
  }
  /** Her dakika çağrılır: gün değişince ya da önceki deneme başarısızsa yazar. */
  tick() {
    if (this.#day !== dayAt(this.#o.now()) || this.status.problem) this.write();
  }
  /** Kapanırken: bekleyen değişiklik varsa şimdi yazılır. */
  stop() {
    if (this.#timer) this.write();
  }

  write() {
    clearTimeout(this.#timer);
    this.#timer = undefined;
    const folder = this.#folder, { records, now } = this.#o, at = now();
    const report = (patch: Partial<LinkStatus>) => {
      this.status = { ...this.status, ready: !!folder, ...patch };
      this.#o.onStatus?.();
    };
    if (!folder) return report({ problem: null });
    this.#day = dayAt(at);
    if (!fs.existsSync(folder)) return report({ problem: 'Klasör bulunamadı, geri gelince devam edilir.' });
    try {
      const root = path.join(folder, 'Asistan'), files = markdownFiles(records.own.state, at), taken: string[] = [];
      for (const [name, content] of files) if (!put(path.join(root, name), content)) taken.push(path.basename(name));
      // Adı değişen projenin eski dosyası kalkar. Geçmiş haftalar arşiv olarak durur.
      const before = records.own.getMeta<Memory>('mirror')?.files ?? [], kept = new Set([...files.keys()].map((name) => name.toLowerCase()));
      for (const name of before) if (name.startsWith('Projeler/') && !kept.has(name.toLowerCase())) drop(path.join(root, name));
      records.own.setMeta('mirror', { at, files: [...files.keys()] } satisfies Memory);
      report({ at, problem: taken.length ? `${taken[0]} sana ait bir dosya, üzerine yazılmadı.` : null });
    } catch (error) {
      this.#o.log?.('markdown', error);
      report({ problem: 'Klasöre yazılamadı.' });
    }
  }
}

const read = (file: string) => (fs.existsSync(file) ? fs.readFileSync(file, 'utf8') : null);
function put(file: string, content: string) {
  const old = read(file);
  if (old === content) return true;
  if (old !== null && !old.includes(MARK)) return false;
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, content);
  return true;
}
function drop(file: string) {
  if (read(file)?.includes(MARK)) fs.rmSync(file);
}
