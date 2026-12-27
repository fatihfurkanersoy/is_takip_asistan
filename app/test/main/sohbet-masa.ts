// Chat’in tamamı, penceresiz: kayıtlar, bağlantı, arşiv, eşitleme, konular ve hazır yanıt veren model.
import type { Asked } from '../../src/core/chat/ask.ts';
import type { ChatNews } from '../../src/core/chat/box.ts';
import { demoChat } from '../../src/core/chat/demo.ts';
import { targetOf } from '../../src/core/chat/prefs.ts';
import type { ChatPrefs, Post } from '../../src/core/chat/types.ts';
import { dayAt } from '../../src/core/dates.ts';
import { Bell } from '../../src/main/bell.ts';
import type { Outcome, Spec } from '../../src/main/assist-queue.ts';
import { ChatDesk } from '../../src/main/chat-desk.ts';
import { Records } from '../../src/main/records.ts';
import { RocketClient } from '../../src/main/rocket-client.ts';
import { RocketLink } from '../../src/main/rocket-link.ts';
import { denemeAgi } from '../ag.ts';
import { JETON, KULLANICI, sahteMesaj, type SahteRocket } from '../sahte-rocket.ts';
import { bellek } from './kasa.ts';
import { elSaati } from './saat.ts';
import { BASLANGIC, DK, iso, klasorAc } from './sohbet.ts';

const ben = (id: string) => (id === 'U01' ? KULLANICI : id);
/** Örnek konuşmaları sahte sunucuya koyar. */
export function ornekYukle(r: SahteRocket, an = BASLANGIC) {
  const d = demoChat(dayAt(an)), kisi = (id: string) => d.people.find((p) => p.id === id)!;
  for (const o of d.rooms) r.odalar[o.id] = { tur: o.kind === 'dm' ? 'd' : 'c', ad: o.name, ...(o.kind === 'dm' && { kisiler: o.people }) };
  for (const p of d.posts) r.mesajlar[p.id] = sunucuda(p, kisi);
  return d;
}
const sunucuda = (p: Post, kisi: (id: string) => { username: string; name: string }) => sahteMesaj(p.id, p.text, {
  rid: p.room, ts: iso(p.at), _updatedAt: iso(p.at), ...(p.root && { tmid: p.root }), u: { _id: ben(p.from), username: kisi(p.from).username, name: kisi(p.from).name },
  mentions: p.mentions.map((m) => ({ _id: ben(m), username: m === 'all' ? 'all' : kisi(m).username })),
  ...(p.files.length && { files: p.files.map((f, i) => ({ _id: `${p.id}-d${i}`, name: f.name, type: f.type, size: f.size ?? 10 })), attachments: p.files.map((f, i) => ({ title: f.name, title_link: `/file-upload/${p.id}-d${i}/${encodeURIComponent(f.name)}` })) }),
});

export async function masa(r: SahteRocket, { klasor = klasorAc(), rcKasa = bellek(), kasa = bellek(), an = BASLANGIC, bagli = true } = {}) {
  const ag = denemeAgi(), saat = elSaati(an, ag.durul), records = new Records(klasor, () => saat.simdi), bell = new Bell(records, () => saat.simdi);
  r.saat = () => saat.simdi;
  const d = demoChat(dayAt(an)), sorulan: string[] = [], hatalar: string[] = [], acilan: string[] = [], haberler: ChatNews[] = [];
  const model = {
    acik: true, url: 'http://model.deneme:1234/v1',
    /** Varsayılan: örneğin hazır yanıtları. */
    yanit: (spec: Spec): string | null => { const [oda, konu] = spec.key.split('/'), y = d.answers[`${oda}/${konu}`]; return y ? JSON.stringify(spec.key.endsWith('/1') ? y.first : y.second) : null; },
  };
  const client = new RocketClient({ clock: saat, fetch: ag.fetch, gap: 0, window: 0, load: () => records.own.getMeta('rocketWait'), save: (x) => records.own.setMeta('rocketWait', x) });
  const durum = { gorunur: true };
  const rc: RocketLink = new RocketLink({ records, vault: rcKasa, now: () => saat.simdi, client, onAccount: () => chat.account() });
  const chat: ChatDesk = new ChatDesk({
    records, clock: saat, client, vault: kasa, folder: klasor, bell, access: () => rc.access(), refuse: () => rc.refuse(), isShown: () => durum.gorunur,
    ai: () => ({ ...records.settings.ai, url: model.url }), usable: () => model.acik && !records.demo, capacity: () => 32_000, open: (url) => acilan.push(url), photo: () => Buffer.from('ffd8ff00', 'hex'),
    ask: async (spec): Promise<Outcome | null> => {
      sorulan.push(spec.prompt.system + spec.prompt.user);
      const text = model.yanit(spec);
      return { text: text !== null && spec.check(text) ? text : null, problem: text === null ? 'Yapay zekâ yanıt vermedi.' : null, row: null, tokens: null, ms: 1, queue: 0, cached: false };
    },
    onNews: (news) => haberler.push(news), log: (nerede, hata) => { hatalar.push(`${nerede}: ${(hata as Error).stack}`); },
  });
  /** Uygulama gibi dakikada bir bakar. */
  const gecsin = async (ms: number) => { for (let kalan = ms; kalan > 0; kalan -= DK) { void rc.tick(); chat.tick(); await saat.ilerle(Math.min(DK, kalan)); } };
  const durul = async () => { for (let i = 0; i < 40; i++) await ag.durul(); };
  if (bagli && !records.settings.rocket.on) await rc.connect(r.url, KULLANICI, JETON);
  const kapat = async () => { chat.stop(); await durul(); records.close(); };
  /** Verilmezse kullanıcı ilk ekranda her şeye izin vermiştir. */
  const basla = async (ilk: Partial<ChatPrefs> = { ai: true, aiDms: true, aiFor: targetOf(model.url) }) => { await durul(); await chat.start(false, ilk); await gecsin(3 * DK); await durul(); };
  const tarama = async (metin: string, once: Asked | null = null) => { const y = chat.ask(metin, once); await saat.ilerle(0); const x = await y; await durul(); await chat.past; return x; };
  return { klasor, rcKasa, kasa, records, own: records.own, saat, bell, rc, chat, client, model, sorulan, hatalar, acilan, haberler, durum, gecsin, durul, kapat, basla, tarama };
}
