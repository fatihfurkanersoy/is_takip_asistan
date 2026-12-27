// Belgedeki örnek konuşmalar ve onların konuları. `expected` yalnız karşılaştırmada kullanılır.
import fs from 'node:fs';
import path from 'node:path';
import { mergeTopic, settleTopic, type AskedTopic } from '../../../src/core/chat/ai.ts';
import { demoChat } from '../../../src/core/chat/demo.ts';
import { groupDirect, groupPosts } from '../../../src/core/chat/group.ts';
import { readTopic } from '../../../src/core/chat/read.ts';
import type { Post, Reading } from '../../../src/core/chat/types.ts';

export const BUGUN = '2027-01-05';
interface Belge {
  exampleAt: string; me: string; localProjects: string[]; users: { id: string; name: string }[]; rooms: { id: string; type: 'channel' | 'dm'; name: string }[];
  messages: { id: string; room: string; threadRoot?: string; sender: string; at: string; text: string; mentions?: string[]; file?: string }[];
  expected: { root: string; group: string; column: string; title: string; label?: string; action: 'task' | 'meeting' | 'note'; summary: string }[];
}
export const belge = JSON.parse(fs.readFileSync(path.join(import.meta.dirname, '../../../../Docs/Tasarim/Chat-ornek.json'), 'utf8')) as Belge;
export const ornek = demoChat(BUGUN);
export const ad = (id: string) => ornek.people.find((p) => p.id === id)?.name ?? id;
export interface Konu { id: string; room: string; posts: Post[]; kural: Reading; soru: AskedTopic }
export function konular(): Konu[] {
  return ornek.rooms.flatMap((r) => {
    const posts = ornek.posts.filter((p) => p.room === r.id).sort((a, b) => a.at - b.at), grup = (r.kind === 'dm' ? groupDirect : groupPosts)(posts);
    return [...new Set(grup.values())].map((id) => {
      const kendi = posts.filter((p) => grup.get(p.id) === id), soru: AskedTopic = { me: ornek.me.id, kind: r.kind, now: ornek.now, names: ad, place: r.name, purpose: null, heads: [] };
      return { id, room: r.id, posts: kendi, kural: readTopic(kendi, soru), soru };
    });
  });
}
/** Hazır yanıtla: gerçek modelinkiyle aynı yoldan. */
export function cozulmus(k: Konu): Reading {
  const { first, second } = ornek.answers[`${k.room}/${k.id}`]!, m = mergeTopic(first, k.posts, k.kural, k.soru);
  if (!m) throw Error(`${k.id} okunamadı`);
  return settleTopic(m, second, k.posts);
}
