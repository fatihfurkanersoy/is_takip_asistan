// Ekip planının deneme projesi. Kurallar, sahte sunucu ve gerçek pencere aynı işlerle denenir.
// Alanlar GitLab’ın yanıtındaki gibidir. Beklenen sonuçlar testlerde elle yazılıdır, buradan üretilmez.
export interface OrnekKisi { id: number; username: string; name: string; avatar_url: string | null; state?: string }
export interface OrnekIs {
  project_id: number; iid: number; title: string; description: string | null; state: string; labels?: string[];
  created_at: string | null; updated_at: string; due_date: string | null; milestone: { id: number; title: string; due_date: string | null } | null;
  assignees: OrnekKisi[]; web_url: string; user_notes_count?: number;
}
export interface OrnekYorum { id: number; system: boolean; body: string }

export const BUGUN = '2026-12-23', SAAT = `${BUGUN}T09:50:05`;
const kisi = (id: number, username: string, name: string): OrnekKisi => ({ id, username, name, avatar_url: null });
export const deniz = kisi(101, 'deniz', 'Deniz Yılmaz Kara'), ahmet = kisi(102, 'ahmet', 'Ahmet'), osman = kisi(103, 'osman', 'Osman'), eda = kisi(104, 'eda', 'Eda');
export const uyeler = [deniz, ahmet, osman, eda];

const cizim = (yuzde: number) => `\n\n\`\`\`mermaid\ngantt\n    Tamamlanan Kısım: done, t1, 0, ${yuzde}\n\`\`\``;
export const ornekIs = (iid: number, title: string, acildi: string, son: string | null, atanan: OrnekKisi[], description: string | null = null, ek: Partial<OrnekIs> = {}): OrnekIs => ({
  project_id: 7, iid, title, description, state: 'opened', labels: [], created_at: `${acildi}T12:00:00Z`, updated_at: `${BUGUN}T05:00:00Z`, due_date: son, milestone: null,
  assignees: atanan, web_url: `https://git.test/ekip/isler/-/issues/${iid}`, ...ek,
});
/** Çağıran değiştirebilsin diye her seferinde yenisi verilir. */
export const ornekIsler = (): OrnekIs[] => [
  ornekIs(47, 'Ölçüm raporu', '2026-12-03', '2026-12-20', [deniz], `@deniz proje çalışanı\n@ahmet proje çalışanı\n@ahmet proje çalışanı${cizim(75)}`),
  ornekIs(38, 'Mesaj kontrolü', '2026-12-11', '2026-12-23', [], '@deniz proje çalışanı'),
  ornekIs(52, 'Kart doğrulama', '2026-12-16', '2026-12-25', [deniz], '@eda proje çalışanı'),
  ornekIs(2, 'Arayüz taslağı', '2026-12-09', '2026-12-29', [], '@deniz proje çalışanı\n@ahmet proje çalışanı\n@osman takım lideri'),
  ornekIs(1, 'Sunucu taslağı', '2026-12-12', '2026-12-31', [deniz], '@deniz proje çalışanı\n@osman takım lideri'),
  ornekIs(56, 'Paket kaybı', '2026-12-21', '2027-01-01', [eda], 'Ayrıntılar yorumlarda.'),
  ornekIs(61, 'Not düzeni', '2026-12-18', null, [], '@deniz proje çalışanı\n@ahmet proje çalışanı'),
  ornekIs(49, 'Besleme kontrolü', '2026-12-06', '2026-12-28', [ahmet], 'Yazışma: ekip@deniz.example ve destek@osman'),
  ornekIs(42, 'Sürüm incelemesi', '2026-12-16', '2027-01-09', [osman], 'Kod: `@deniz` ve bilinmeyen @deniz2'),
  ornekIs(67, 'Deneme planı', '2026-12-20', null, [osman], null, { milestone: { id: 9, title: 'Ara sürüm', due_date: null } }),
  ornekIs(71, 'Akım sınırı', '2026-12-09', '2026-12-22', [eda]),
  ornekIs(75, 'Hata kayıtları', '2026-12-19', '2026-12-30', []),
  ornekIs(79, 'Ön deneme', '2026-11-23', '2026-12-21', [deniz], cizim(45).trim(), { state: 'closed' }),
  ornekIs(81, 'Derleme ayarları', '2026-12-12', '2026-12-25', [eda], cizim(100).trim()),
];
export const ornekYorumlar = (): Record<number, OrnekYorum[]> => ({
  56: [{ id: 501, system: false, body: '@deniz ölçümü tekrar kontrol edebilir misin?' }, { id: 503, system: true, body: 'assigned to @osman' }],
  75: [{ id: 502, system: true, body: 'unassigned @deniz' }],
});
