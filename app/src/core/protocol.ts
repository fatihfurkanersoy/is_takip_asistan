// Arayüz ile ana süreç arasında geçen bilgiler.
import type { AiLog, Tokens } from './ai-log.ts';
import type { Pref } from './ai-memory.ts';
import type { PromptId, PromptTexts } from './ai-prompts.ts';
import type { Asked } from './chat/ask.ts';
import type { ChatAnswer, ChatArchiveView, ChatBox, ChatFound, ChatNews, ChatSource, ChatSpan, Held } from './chat/box.ts';
import type { ChatPrefs, ChatQuery, TopicChoice } from './chat/types.ts';
import type { Command } from './commands.ts';
import type { Day } from './dates.ts';
import type { TemplateBy } from './issue-form.ts';
import type { LabelPlan, Pairs, PlanPatch } from './label-plan.ts';
import type { LabelName, ProjectLabel } from './label-projects.ts';
import type { Group, Labels, PoolIssue } from './match.ts';
import type { Change, Id, State } from './model.ts';
import type { NoteTask } from './notes.ts';
import type { FontId, Settings, SettingsPatch, Theme } from './settings.ts';
import type { Team, TeamChoice } from './team.ts';
import type { Cover } from './time-cover.ts';
import type { WikiPage } from './wiki.ts';

export interface UndoLabel { text: string; about: string }
export interface UndoInfo {
  /** `effect`: geri alınca görevde, günlükte ve GitLab’da ne olacağı. Söylenecek bir şey yoksa null. */
  undo: (UndoLabel & { effect: string | null }) | null;
  redo: UndoLabel | null;
}
export interface RunResult { rev: number; changes: Change[]; notice: string | null; created: Id | null; undo: UndoInfo }
export interface HistoryEntry { id: number; at: number; kind: 'do' | 'undo' | 'redo' | 'restore'; text: string; about: string }

/** Pencerenin doğrudan açması istenen yer, örneğin hatırlatılan toplantı. */
export interface Place { day: Day; meeting: Id | null }

/** İsteğe bağlı bir bağlantının durumu. Kimlik bilgisi içermez. */
export interface LinkStatus {
  /** Kullanılmaya hazır: anahtar var, model seçili ya da klasör yerinde. */
  ready: boolean; busy: boolean;
  /** Son başarılı çalışma. */
  at: number | null;
  problem: string | null; note: string | null;
}

export const noLink: LinkStatus = { ready: false, busy: false, at: null, problem: null, note: null };

/** Ekip okumasının durumu. Kişisel okumadan ayrıdır. */
export interface TeamStatus {
  /** Bağlantı açık ve anahtarı var. */
  ready: boolean;
  /** Şu an okunan: işler ve üyeler ya da yorumlar. */
  reading: 'issues' | 'notes' | null;
  /** Son okuma neden tamamlanamadı? Geçiciyse eldeki bilgi durur. */
  problem: string | null;
  /** Anahtar bu projeyi artık okuyamıyor, eldeki bilgi de silindi. */
  denied: boolean;
}
/** GitLab sekmesinin, Planım’daki “Issues” ile Takvim’in gösterdiği ekip bilgisi. Kayıtlara, aramaya ve önerilere geçmez. */
export interface TeamBox {
  status: TeamStatus; team: Team | null;
  /** Kişinin numarası → küçük fotoğrafı, `data:` adresi olarak. */
  faces: Record<number, string>;
  /** Bu sunucu, proje ve hesapta en son seçilenler. */
  choice: TeamChoice;
}
export const noTeam: TeamStatus = { ready: false, reading: null, problem: null, denied: false };

/** Günlükteki tik GitLab’a süre yazar mı? `scope`: anahtarın `api` izni yok. `old`: sunucunun sürümü yetmiyor. */
export type SendMode = 'on' | 'off' | 'scope' | 'old';
/** Süren gönderim. `unsure`: yanıt gelmedi, GitLab yeniden okunana kadar sonucu bilinmiyor. */
export type TimeWork = 'sending' | 'removing' | 'unsure';
/** Süre eşitlemesinin durumu. Farkların kendisi kayıtlardan çıkar (time-view.ts). */
export interface TimesView {
  /** Projenin ve hesabın kaydı. Daha hiç okunmadıysa null. */
  scope: string | null;
  busy: boolean;
  /** Hangi günler ne zaman kontrol edildi? */
  covers: Cover[];
  /** Bütün geçmiş daha alınmadı: şimdiye kadar okunan kayıtlar ve sunucunun saydığı. Alındıysa null. Bitene kadar eşitleme ve gönderim beklenir. */
  first: { read: number; total: number | null } | null;
  /** Son okuma neden tamamlanamadı? */
  problem: string | null;
  /** GitLab’dan eklenenlere en son ne zaman bakıldı? */
  seen: number;
  /** Karttaki son gelenler en son ne zaman temizlendi? */
  tidied: number;
  send: SendMode;
  /** Çalışma satırı → süren gönderimi. */
  working: Record<Id, TimeWork>;
}
export const noTimes: TimesView = { scope: null, busy: false, covers: [], first: null, problem: null, seen: 0, tidied: 0, send: 'off', working: {} };
/** `sent` yazıldı. `there` süre zaten GitLab’daydı, yeniden yazılmadı. `look` karşılığı belirsiz ya da farklı: kullanıcı bakmalı. */
export type Sent = 'sent' | 'there' | 'look';

/**
 * Üst çubuktaki zilin bildirimi. Uyarı değildir: bekleyen GitLab farkları Çalışma Günlüğü’ndeki üçgende durur.
 * `past` yalnız Geçmiş’te görünür: listeden temizlenmiş ya da ekranda bir an çıkmış uyarıdır, zilde nokta yakmaz.
 */
export interface BellItem {
  id: Id; at: number; text: string; about: string; go: 'times' | 'chat' | 'task' | null; past?: true;
  /** `go` görevse hangisi. */
  task?: Id;
}
export interface BellView { items: BellItem[]; seen: number }

/** Bir metin için istenen öneri. Kayıtlara dokunmaz. */
export interface Ask {
  /** Formun ya da panelin kimliği. Aynı yerden gelen yeni istek eskisini geçersiz kılar. */
  form: string;
  /** Çalışma ekle formu, kayıtlı işin incelemesi, Hızlı ekle ya da görevi bitirirken açılan süre formu. */
  place: 'add' | 'review' | 'quick' | 'finish';
  text: string; projectId: Id | null;
  /** Uyan iş (yoksa taslak ve yazım da), yalnız yazım ya da yalnız yeni bir taslak. */
  want: 'issue' | 'text' | 'draft';
  /** Kullanıcı mı istedi? Değilse yazarken kendiliğinden sorulur. */
  asked: boolean;
  /** “Yeniden öner” denen başlık. */
  avoid?: string;
  /** İncelenen kayıt. Aynı işe girebilecek öbür kayıtlar buna göre aranır. */
  record?: Id;
  /** Kullanıcının aynı iş için seçili bıraktığı kayıtlar. Yeni taslağın başlığı onları da kapsar. */
  with?: Id[];
}
export interface IssueDraft {
  title: string;
  /** Başlık önerilemedi. `title` yalnız alışılmış başlangıçtır ya da boştur, yapılan işi kullanıcı yazar. */
  partial: boolean;
  /** S2 yazılandan ya da tek seçenek kaldığından anlaşılmadıysa boştur, kullanıcı seçer. */
  labels: Labels;
  /** Projede bilinen etiketler. */
  choices: Record<Group, string[]>;
  /** Ürün → kullanıldığı platformlar. Ürün değişince S2 adayları bununla yeniden bulunur. */
  pairs: Pairs;
  /** Modelin S2 için dediği. Yalnız adayların sırasını değiştirir. */
  hint: string | null;
  notes: LabelPlan['notes'];
  /** Takım etiketi ve yerine seçilebilecek öbür grupsuz etiketler. */
  team: string | null; plain: string[];
}
export type FormLabels = Labels & { team: string | null };
/** Formun açıklamasına ne konacak? */
export interface FormView {
  template: string | null; by: TemplateBy | null;
  /** Projenin şablonları. */
  names: string[];
  /** Şablonda olmayan, en alta eklenecek etiketler. */
  adds: string[];
  /** Şablonlar neden okunamadı? */
  problem: string | null;
}
/** Taslakta seçilenler. `template`: null şablonsuz, yazmıyorsa kendiliğinden seçilir. */
export interface FormChoice {
  labels: FormLabels; template?: string | null;
  /** Dönünce açılan issue aransın, `opened` haberiyle gelsin. */
  watch: boolean;
}
export interface OpenedForm extends DraftCheck {
  opened: boolean;
  /** Adrese sığmadığı için panoya kopyalanan etiket satırı. */
  paste: string | null;
}
/** Ayarlar’daki etiket düzeni: projede bilinenler ve kullanıcının değiştirdikleri. */
export interface LabelDesk {
  groups: Record<Group, string[]>; plain: string[]; plan: LabelPlan;
  /** Geçerli düzen ve yalnız eski issue’lardan çıkan hâli. */
  pairs: Pairs; found: Pairs;
  /** Kendiliğinden bulunan takım etiketi. */
  team: string | null;
  templates: string[]; problem: string | null;
}
/**
 * Kararı kim verdi? `model`: adayları model değerlendirdi. `local`: modele gerek kalmadı ya da model kapalı. `silent`: model yanıt veremedi, eldeki bilgiye bakıldı.
 * `late`: süre dolduğu için eldeki bilgiyle dönüldü, modelin yanıtı `laterAdvice` ile beklenir.
 */
export type AdviceBy = 'model' | 'local' | 'silent' | 'late';
export interface Advice {
  id: Id;
  /** Önerilen tek iş. */
  issue: PoolIssue | null;
  /** Aralarında karar verilemeyen yakın işler. */
  near: PoolIssue[];
  /** Uyan güçlü bir iş çıkmadıysa açılabilecek yeni iş. */
  draft: IssueDraft | null;
  /** Aynı işe girdiği düşünülen öbür günlük kayıtları. Seçili gelir, bağlamadan önce kullanıcı düzeltir. */
  mates: Id[];
  /** Yazımı düzeltilmiş metin. */
  text: string | null;
  /** Model neden yanıt veremedi? Yalnız kullanıcı istediyse dolar. Eldeki işlerden bulunanlar yine de yanındadır. */
  problem: string | null;
  /** Tek, açık ve metnin kendisinin de gösterdiği iş. Açık formda kullanıcının dokunmadığı alanı ancak böylesi doldurur. */
  sure: boolean;
  by: AdviceBy;
  /** Projenin ne kadarı okunmuştu? Hiç okunmadıysa “uygun iş yok” denemez. */
  read: 'none' | 'part' | 'project';
  /** Ölçüm, milisaniye: istekten önceki bekleyiş, kuyruk ve modelin yanıtı. Modele sorulmadıysa ya da yanıt bellekten geldiyse `model` null. */
  took: { wait: number; queue: number; model: number | null };
}
/**
 * Kullanıcının öneriyle ne yaptığı. Bağlamak ve uygulamak ancak kayıtta gerçekten görünüyorsa sayılır.
 * `filled`: alan kendiliğinden doldu ve öyle kaydedildi. Bağlanmış sayılır ama kullanıcı seçmediği için ondan öğrenilmez.
 */
export type AdviceEnd = 'linked' | 'filled' | 'applied' | 'skipped';
/** Taslak açılırken ve form açılmadan önce son bakış. */
export interface DraftCheck {
  /** Bu arada gelen, güçlü biçimde uyan işler. */
  issues: PoolIssue[];
  /** Eldeki iş bilgisi güncel mi? */
  fresh: boolean;
}
/** Yalnız bilinen işlerde; bilgi eskiyse tek sayfa okuyup; ya da GitLab’ın kendisinde, eski ve kapalı işler de içinde. */
export type FindHow = 'local' | 'fresh' | 'server';
export interface FoundIssues {
  issues: PoolIssue[];
  /** Gösterilmeyenlerin sayısı. */
  more: number;
  read: Advice['read'];
  /** GitLab’da neden aranamadı? */
  problem: string | null;
  /** GitLab’ın kendisinde de arandı. */
  asked: boolean;
}
export interface AiContext {
  /** Bağlam sınırı, token. Bilinmiyorsa null. */
  capacity: number | null;
  from: 'user' | 'server' | null;
  last: AiLog['last'];
  /** Bellekte duran öneriler. */
  answers: number;
}
export interface Trial { lines: string[]; tokens: Tokens | null; ms: number }
/** Modele gidecek istek, gönderilmeden. Gerçek isteği kuran koddan gelir. */
export interface PromptPreview {
  system: string; user: string;
  /** Mesajlar dışında gövdede kalan her şey: model, sıcaklık, yanıt sınırı ve tanıyorsa yanıtın şeması. */
  body: string;
  /** Metinde dolan yerler ve ne ile dolduğu. */
  filled: [name: string, value: string][];
  /** Tahmini boy ve ayrılan yer. `known` değilse modelin sınırı bilinmiyordur, yer varsayımdır ya da yoktur. Sığmayan istek gönderilmez. */
  tokens: number; room: number | null; known: boolean; fits: boolean;
  /** Sığsın diye çıkarılan veri. */
  cuts: string[];
}

/** Ayarlar ekranının gösterdiği, kayıtlara girmeyen canlı bilgiler. */
export interface Status {
  platform: string;
  /** Kısayolu başka bir program kullanıyorsa “taken”. */
  hotkey: 'ok' | 'taken' | 'off';
  backup: { last: string | null; failed: boolean };
  /** Şu anki yazı boyutu, yüzde. */
  textSize: number;
  gitlab: LinkStatus; rocket: LinkStatus; ai: LinkStatus; mirror: LinkStatus;
}
/** İlk açılıştaki kurulumun adımları, sırasıyla. Her biri ayrı atlanır. */
export const SETUP_STEPS = ['gitlab', 'ai', 'projects'] as const;
export type SetupStep = (typeof SETUP_STEPS)[number];

export interface BackupInfo { name: string; projects: number; tasks: number; meetings: number }

/** Sağ altta açılan küçük kart: yaklaşan toplantı ya da tek seferlik açıklama. */
export type Card =
  | { kind: 'meeting'; key: string; title: string; project: string; color: string; day: Day; start: number; duration: number; place: string | null }
  | { kind: 'tray'; key: string };
export type CardAction = 'ok' | 'later' | 'open' | 'quit';
export interface CardView { cards: Card[]; shift: number; accent: string; theme: Theme; fontId: FontId; sound: boolean }

export interface Boot {
  rev: number; state: State; undo: UndoInfo; settings: Settings; status: Status; times: TimesView; bell: BellView; place: Place | null;
  /** Tepside beklerken bırakılan pencerenin kaldığı yer. Yalnız arayüz anlar, bir kez verilir. */
  view: unknown;
  /** Deneme sırasında saate eklenen fark. Normalde sıfırdır. */
  shift: number;
  demo: boolean; version: string; folder: string;
  /** İlk kurulumda kalınan adım. Kayıt dosyası ilk kez bu bilgisayarda oluşunca başlar, bitirilince ya da geçilince null olur. */
  setup: SetupStep | null;
  /** Açılışta bir kez gösterilecek açıklama, örneğin yedekten kurtarma. */
  message: string | null;
  /** Güncellemeden sonraki ilk açılışta bir kez true. */
  updated: boolean;
}

/** Ana sürecin arayüze açtığı işlemlerin tamamı. */
export interface Api {
  boot(): Boot;
  run(command: Command): RunResult;
  undo(): RunResult;
  redo(): RunResult;
  rewind(entry: number): RunResult;
  /** `before` sayfalamak, `until` geçmişte bir anı bulmak içindir. */
  history(query: { before?: number; until?: number; limit?: number }): HistoryEntry[];
  settings(patch: SettingsPatch): Settings;
  demo(on: boolean): void;
  /** İlk kurulumun adımını saklar, program yeniden açılınca oradan sürer. Null kurulumu bitirir, bir daha açılmaz. */
  keepSetup(step: SetupStep | null): void;
  openLink(url: string): void;

  /** Yedeği kullanıcının seçtiği yere yazar. Vazgeçilirse boş döner. */
  backup(): Promise<string | null>;
  /** Yedek dosyası seçtirir ve içindekileri sayar. Hiçbir şeyi değiştirmez. */
  pickBackup(): Promise<BackupInfo | null>;
  /** Son seçilen yedeğe döner. */
  restore(): void;
  openFolder(): Promise<void>;

  /** Günlüğün verilen günlerini Markdown olarak panoya koyar. İki uç da dahildir, metni ana süreç üretir. */
  copyWork(from: Day, to: Day): Promise<void>;
  /** Aynı metni kullanıcının seçtiği dosyaya yazar ve adını döndürür. Vazgeçilirse boş döner, hiçbir şey yazılmaz. */
  saveWork(from: Day, to: Day): Promise<string | null>;

  /** Adresi ve anahtarı sınar, bağlanır, ilk okumayı yapar. Anahtar boşsa kayıtlı olan kullanılır. */
  connectGitLab(address: string, token: string): Promise<void>;
  leaveGitLab(): Promise<void>;
  readGitLab(): Promise<void>;
  /** Bağlı projenin S3 etiketleri. Kayıtlara yazılmaz, önizleme tablosu bunlardan kurulur. */
  projectLabels(): Promise<ProjectLabel[]>;
  /** Modelin etiketlerden çıkardığı proje adları. Hiçbir şey eklemez. */
  nameLabels(labels: string[]): Promise<LabelName[]>;
  /** Çalışma Günlüğü’ne girildi: son iki hafta ve görünen günler hemen, son iki ay ardından okunur. */
  enterTimes(from: Day, to: Day): void;
  /** Dönem seçildi. Eksik ya da eskimiş bölümü sıranın önüne alınır, güncel bölümü için istek gitmez. */
  lookTimes(from: Day, to: Day): void;
  /** “Yenile”: dönem, az önce okunmuş olsa da yeniden okunur. */
  readTimes(from: Day, to: Day): void;
  /** Satırın süresini GitLab’a yazar. Önce o gün yeniden okunur, karşılığı varsa yazılmaz. */
  sendTime(id: Id): Promise<Sent>;
  /** Onaylanan düzeltme, işareti kaldırma ve satır silme. `sign` onaylanan plandır (planSign): bu arada değiştiyse hiçbir şey yazılmaz. */
  fixTime(id: Id, sign: string): Promise<void>;
  clearTime(id: Id, sign: string): Promise<void>;
  dropTime(id: Id, sign: string): Promise<void>;
  /** GitLab’dan eklenenlere bakıldı. */
  seeTimes(): void;
  /** Karttaki son gelenler temizlendi. Günlükteki satırlar durur. */
  tidyTimes(): void;
  seeBell(): void;
  /** Ekranda bir an görünüp giden uyarı, sonradan okunabilsin diye Geçmiş’e yazılır. */
  noteBell(text: string, about: string): void;
  /** Listeyi boşaltır, bildirimler Geçmiş’te durur. */
  clearBell(): void;
  /** Geçmişi de siler. */
  wipeBell(): void;
  /** Wiki’nin sayfaları. Wiki bağlı GitLab’da değilse null döner. */
  wikiPages(address: string): Promise<WikiPage[] | null>;
  /** Pencere kurulunca ve GitLab sekmesi açılınca (`tab`). Eldeki bilgi hemen gelir; yoksa ya da eskidiyse okuma ayrıca başlar, sonucu `team` haberiyle gelir. */
  openTeam(tab: boolean): Promise<TeamBox>;
  /** GitLab sekmesi açıkken her dakika. `now` verilirse (Yenile) süresini beklemez. Öbür ekranlar için ana süreç kendisi okur. */
  readTeam(now: boolean): void;
  /** Sekmenin seçimlerini, ait oldukları ekip için saklar. */
  keepTeam(key: string, choice: TeamChoice): void;
  /** Kimliği ve anahtarı sınar, bağlanır, bekleyen mesajları okur. İkisi de boşsa kayıtlı olan kullanılır. */
  connectRocket(address: string, user: string, token: string): Promise<void>;
  leaveRocket(): Promise<void>;
  /** Okunamayan mesajları yeniden dener. */
  readRocket(): Promise<void>;
  /**
   * Model sunucusunu sınar, bağlanır ve modellerini döndürür. Anahtar boşsa o sunucu için kayıtlı olan kullanılır.
   * Sunucu model listesi vermiyorsa null döner, `model` yazılınca doğrudan o denenir.
   */
  connectAi(address: string, token: string, model: string): Promise<string[] | null>;
  leaveAi(): Promise<void>;
  aiModels(): Promise<string[]>;
  runAi(): Promise<void>;
  /** Nottaki işleri modele çıkartır. Hiçbir kaydı değiştirmez. */
  noteTasks(id: Id): Promise<NoteTask[]>;
  /**
   * Yazılan çalışma için öneri. Yazarken sorulan, yazma durana kadar bekler; araya yeni istek girerse ya da gösterilecek bir şey yoksa null döner.
   * Eşleştirme en geç iki saniyede döner. GitLab’a yalnız kullanıcı istediğinde ve bilgi eskiyse gidilir.
   */
  advise(ask: Ask): Promise<Advice | null>;
  /** `late` dönen önerinin asıl yanıtı. Metin değiştiyse, form kapandıysa ya da kaydedildiyse null döner. */
  laterAdvice(form: string): Promise<Advice | null>;
  /** Formdan çıkıldı, kaydedildi ya da vazgeçildi: bekleyen öneri artık gösterilmez. `stop` süren isteği de bırakır. */
  cancelAdvice(form: string, stop: boolean): void;
  /** `record` seçimin yazıldığı çalışma ya da görevdir. Elle seçilen iş için `id` null olur, yalnız tercih öğrenilir. */
  settleAdvice(id: Id | null, end: AdviceEnd, record: Id | null): void;
  checkDraft(id: Id): Promise<DraftCheck>;
  /** Elle arama. Boş metin son kullanılanları verir. */
  findIssues(text: string, how: FindHow): Promise<FoundIssues>;
  /** Bağlı projenin yeni iş formunu tarayıcıda açar. `sure` değilse ve bu arada uyan bir iş geldiyse açmaz, onu döndürür. `form` yoksa boş açılır. */
  openIssueForm(title: string, advice: Id | null, sure: boolean, form: FormChoice | null): Promise<OpenedForm>;
  /** Etiketlere uyan şablon. Şablonlar GitLab’dan ancak burada ve Ayarlar’da okunur. */
  issueForm(labels: FormLabels, template?: string | null): Promise<FormView>;
  /** Ayarlar’daki etiket düzeni. `again` yeniden okutur. */
  labelDesk(again: boolean): Promise<LabelDesk>;
  keepLabels(patch: PlanPatch): Promise<LabelDesk>;
  aiLog(): AiLog;
  clearAiLog(): void;
  /** Bu hesap ve projede kabul edilen tercihler. */
  aiMemory(): Pref[];
  pinMemory(id: Id, pinned: boolean): Pref[];
  forgetMemory(id: Id): Pref[];
  clearMemory(): Pref[];
  aiContext(): AiContext;
  /** Bekleyen incelemeleri ve bellekteki önerileri bırakır. Tercihler, geçmiş ve kayıtlar durur. */
  clearAiContext(): AiContext;
  /** Kaydedilmemiş yönergeyi örnek metinle dener. Kayıt, tercih ya da iş oluşturmaz. */
  tryPrompt(id: PromptId, texts: PromptTexts, sample: string): Promise<Trial>;
  /** Aynı örneğin modele gidecek hâli, istek göndermeden. `together`: günlükte birlikte sorulan bölümlerle. */
  previewPrompt(id: PromptId, texts: PromptTexts, sample: string, together: boolean): PromptPreview;
  /** Markdown kopyasının yazılacağı klasörü seçtirir. Vazgeçilirse hiçbir şey değişmez. */
  pickMirror(): Promise<void>;

  // Chat. Mesaj metni yalnız açılan kaynakta ve arama sonuçlarında gelir. Rocket.Chat’e hiçbir şey yazılmaz.

  /** Özet. Eldeki bilgi hemen gelir, sunucuyu beklemez. */
  chatBox(): Promise<ChatBox>;
  /** Chat ekranına girildi ya da çıkıldı. Son kontrol eskidiyse eşitleme başlar. */
  seeChat(on: boolean): void;
  /** “Chat takibini başlat”. `fresh`: anahtarı kaybolmuş eski arşivi silip yenisine başlamaya kullanıcı izin verdi. */
  startChat(fresh: boolean, first: Pick<ChatPrefs, 'dms' | 'ai' | 'aiDms' | 'aiFor'>): Promise<void>;
  /** “Yenile”. İstek gitmediyse nedeni döner: az önce bakıldı ya da sunucu bekletiyor. */
  readChat(): Held;
  chatSource(room: string, topic: string): ChatSource;
  /** Yalnız bu bilgisayardaki arşivde arar. */
  findChat(query: ChatQuery, page: { offset?: number; limit?: number; latest?: boolean }): Promise<ChatFound>;
  /** “AI ile bul”. Rocket.Chat’in geçmişine ancak bu cümle açıkça istiyorsa gidilir. */
  askChat(text: string, before: Asked | null): Promise<ChatAnswer>;
  stopChatPast(): void;
  chooseChat(room: string, topic: string, patch: Partial<TopicChoice> & { drop?: (keyof TopicChoice)[] }): void;
  keepChatPrefs(prefs: ChatPrefs): void;
  /** Yalnız bu konuşmanın son hâli okunur. */
  checkChat(room: string): Promise<void>;
  /** Mesajın kendi fotoğrafı, `data:` adresi olarak. Diske yazılmaz. */
  chatPhoto(room: string, post: string, file: string): Promise<string>;
  openChatPost(room: string, post: string): void;
  chatArchive(): ChatArchiveView;
  countChat(span: ChatSpan): number;
  /** Seçilen dönemi arşivden siler. Silinen, eşitlemede geri gelmez. */
  clearChat(span: ChatSpan): void;
  /** Hesabın arşivini tümüyle siler, takip durur. */
  forgetChat(): void;

  /** `rest` haberine yanıt: yarım iş yoksa kalınan yer verilir, gizli pencere kapanır. */
  rest(view: unknown): void;

  cards(): CardView;
  card(key: string, action: CardAction): void;
  /** Ayarlar’daki “Dene”. */
  tryReminder(): void;
  /** Küçük pencereler kendi içeriği kadar yer kaplar. */
  fit(height: number): void;
}
export type Remote = { [K in keyof Api]: (...args: Parameters<Api[K]>) => Promise<Awaited<ReturnType<Api[K]>>> };
export type Reply<T = unknown> = { ok: true; value: T } | { ok: false; message: string };

/** Ana süreçten arayüze kendiliğinden gelen haberler. */
export type Push =
  | { type: 'changes'; rev: number; changes: Change[]; undo: UndoInfo }
  | { type: 'settings'; settings: Settings }
  | { type: 'status'; status: Status }
  /** Ekip okumasından yenilik. Yazmayan alan değişmemiştir. */
  | { type: 'team'; box: Pick<TeamBox, 'status'> & Partial<TeamBox> }
  | { type: 'times'; view: TimesView }
  | { type: 'bell'; view: BellView }
  /** Chat’in durumu. `rev` değiştiyse özet yeniden istenir, mesaj metni bu haberle gelmez. */
  | { type: 'chat'; news: ChatNews }
  | { type: 'place'; place: Place }
  /** İnceleme panelinden açılan formla oluşturulan issue bulundu. Bağı kullanıcı kurar. */
  | { type: 'opened'; issue: PoolIssue }
  | { type: 'cards'; view: CardView }
  /** Pencere bir süredir gizli, bırakılabilir mi? */
  | { type: 'rest' }
  | { type: 'reload' };

/** Köprünün (preload) arayüze verdiği tek nesne. */
export interface Bridge {
  call(method: string, ...args: unknown[]): Promise<Reply>;
  on(listener: (event: Push) => void): void;
}
