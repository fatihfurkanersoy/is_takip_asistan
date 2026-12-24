// Yapay zekâya verilen yönergeler. Kullanıcı üslubu ve eşleştirme ölçüsünü değiştirebilir.
// Yanıtın biçimi, onay ve veri kuralları burada değildir (assist.ts, brief.ts, notes.ts); hiçbir yönerge onları kaldıramaz.

export const PROMPT_IDS = ['match', 'issue', 'text', 'status', 'day', 'notes', 'ideas'] as const;
export type PromptId = (typeof PROMPT_IDS)[number];
/** Boş yönerge varsayılan demektir. */
export type Prompts = Record<PromptId, string>;
export const PROMPT_MAX = 2000;

export const PROMPT_NAMES: Record<PromptId, string> = {
  match: 'Issue eşleştirme', issue: 'Yeni issue önerisi', text: 'Yazım düzeltmesi', status: 'Proje özeti', day: 'Günün özeti', notes: 'Nottan görev çıkarma', ideas: 'Notlardan iş önerisi',
};
export const DEFAULT_PROMPTS: Prompts = {
  match: [
    'Çalışma kaydına en uygun açık GitLab işini bul.',
    'Önce bana atanan veya etiketlendiğim işleri değerlendir. Ekipten bir işi ancak aynı bileşen ve aynı çalışma açıkça eşleşiyorsa öner.',
    'Sonuçtan emin değilsen eşleşme olmadığını belirt. Listede bulunmayan bir issue numarası üretme.',
  ].join('\n'),
  issue: [
    'Uygun iş yoksa açılacak yeni iş için kısa bir başlık yaz. Önce ürün ya da bileşen adı, sonra yapılan iş gelsin: “XXX | Ölçüm Altyapısı Geliştirme”. Listedeki başlıkların yazılışına uy.',
    'S1, S2 ve S3 etiketlerini birbirinden bağımsız seç. Uygun etiket yoksa o alanı boş bırak.',
    'Toplantı, yazışma ya da kısa destek gibi ayrı iş gerektirmeyen çalışmada başlığı boş bırak.',
  ].join('\n'),
  text: [
    'Çalışma metnindeki yazım ve dil bilgisi hatalarını düzelt. Kullanıcının kendi anlatımını koru, resmî ya da kurumsal bir dile çevirme.',
    'Kodları, teknik terimleri, kişi ve ürün adlarını, sayıları, süreyi ve anlamı değiştirme. Hata yoksa boş bırak.',
  ].join('\n'),
  status: 'Bir projede en son ne yapıldığını ve ne kaldığını sahibine tek cümleyle hatırlat.',
  day: 'Kullanıcının bir günde yaptıklarını ona tek cümleyle hatırlat. “sen” diye seslen, gün adı yazma.',
  notes: 'Bir toplantı ya da çalışma notundan yapılacak işleri çıkar. Yalnız notta açıkça yapılacağı söylenenleri al; bilgi, karar ve bitmiş işleri alma.',
  ideas: 'Yazılanlarda açıkça yapılacağı söylenen ama listede olmayan tek bir iş varsa kısa adını ve kaynağının numarasını ver.',
};
export const noPrompts = (): Prompts => ({ match: '', issue: '', text: '', status: '', day: '', notes: '', ideas: '' });

/** Kullanılacak yönerge. */
export const promptOf = (prompts: Partial<Prompts> | undefined, id: PromptId) => prompts?.[id]?.trim() || DEFAULT_PROMPTS[id];
/** Kullanıcı varsayılanı değiştirmiş mi? Aynı metni geri yazan değiştirmiş sayılmaz. */
export const isEdited = (prompts: Partial<Prompts> | undefined, id: PromptId) => promptOf(prompts, id) !== DEFAULT_PROMPTS[id];

/** Sabit kurallar değişince artar, eski öneriler o zaman da geçersiz olur. */
const RULES = 1;
/** Yönergelerin sürümü. Biri değişince değişir, işlem geçmişinde hangi metinle çalışıldığını gösterir. */
export function promptVersion(prompts: Partial<Prompts> | undefined, ids: readonly PromptId[]): string {
  let h = 0x811c9dc5;
  for (const c of ids.map((id) => promptOf(prompts, id)).join('\n\n')) h = Math.imul(h ^ c.codePointAt(0)!, 0x01000193);
  return `${RULES}.${(h >>> 0).toString(36)}`;
}
