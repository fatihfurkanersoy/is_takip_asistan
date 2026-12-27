// Pencereler, tepsi simgesi, hatırlatma kartı ve her yerden hızlı ekleme.
import { app, BrowserWindow, globalShortcut, Menu, Notification, powerMonitor, screen, Tray, type Display } from 'electron';
import { clock, dayAt, minutesAt } from '../core/dates.ts';
import type { Card, CardAction, CardView, Place, Push, Status } from '../core/protocol.ts';
import { nextMeeting, nextMeetingLine, type Reminder } from '../core/reminders.ts';
import { nextTextSize, type Settings } from '../core/settings.ts';
import { asset, HIDDEN, now, QUICK, quiet, REST_AFTER, shift, startHidden, testing } from './env.ts';
import type { Links } from './links.ts';
import { log } from './log.ts';
import type { Records } from './records.ts';
import { ReminderWatch } from './reminder.ts';
import { createMainWindow, createWindow, fitFrame, place, reveal, SHADES, textSizeOn } from './windows.ts';

const CARD_WIDTH = 372, QUICK_WIDTH = 760, SAMPLE = 'deneme', EXPLAIN = 'tepsi';
/** Projesi olmayan toplantının rengi. */
const PLAIN = '#8a97a6';
const send = (win: BrowserWindow | null, event: Push) => { if (win && !win.isDestroyed()) win.webContents.send('asistan', event); };
type Meeting = Extract<Card, { kind: 'meeting' }>;

export class Desktop {
  leaving = false;
  #records: Records;
  #links: Links;
  #watch: ReminderWatch;
  #main: BrowserWindow | null = null;
  #quick: BrowserWindow | null = null;
  #cards: BrowserWindow | null = null;
  #tray: Tray | null = null;
  /** Hatırlatma dışındaki kartlar: açıklama ve deneme. */
  #extra: Card[] = [];
  /** Windows’un gösteremediği uyarılar. Kendi kartımızda çıkar, gerçek uyarı gibi ertelenir ve toplantıyı açar. */
  #failed = new Set<string>();
  #place: Place | null = null;
  #loaded = false;
  /** Bırakılan ana pencerenin kaldığı yer. Pencere yeniden kurulunca arayüze geri verilir. */
  #view: unknown = null;
  #rest: NodeJS.Timeout | undefined;
  /** Tepsi menüsünde şu an yazan toplantı. */
  #trayShows: string | undefined;
  /** Yazı büyüklüğü, kat olarak. Chromium aynı adresteki sayfaları birlikte büyütür, bu yüzden bütün pencerelerde ortaktır. */
  #scale = 1;
  /** Küçük pencerelerin istediği son yükseklik, büyütülmemiş. */
  #heights = new WeakMap<BrowserWindow, number>();
  #hotkey: Status['hotkey'] = 'off';
  #backupFailed = false;
  #backupDay = '';
  #timer: NodeJS.Timeout | undefined;
  #notices = new Set<Notification>();

  constructor(records: Records, links: Links) {
    this.#records = records;
    this.#links = links;
    links.isShown = () => !!this.#main && this.#main.isVisible() && !this.#main.isMinimized();
    links.onStatus = () => this.report();
    links.onTeam = (box) => send(this.#main, { type: 'team', box });
    links.onOpened = (issue) => send(this.#main, { type: 'opened', issue });
    links.onTimes = () => send(this.#main, { type: 'times', view: links.timesView });
    links.onChat = (news) => send(this.#main, { type: 'chat', news });
    links.bell.onView = () => send(this.#main, { type: 'bell', view: links.bell.view });
    this.#watch = new ReminderWatch({
      // Örnek veriler gezilirken de kullanıcının kendi toplantıları hatırlatılır.
      state: () => records.own.state, now, lead: () => records.settings.lead,
      load: () => records.own.getMeta('reminders'), save: (memory) => records.own.setMeta('reminders', memory),
    });
    records.onRestore(() => this.#watch.reload());
  }
  get #settings(): Settings {
    return this.#records.settings;
  }

  start() {
    this.apply();
    this.#records.own.onChange(() => this.check());
    screen.on('display-metrics-changed', () => this.#rescale());
    powerMonitor.on('resume', this.#tick);
    powerMonitor.on('unlock-screen', this.#tick);
    app.on('before-quit', () => (this.leaving = true));
    app.on('window-all-closed', () => { if (!this.#inTray) app.quit(); });
    app.on('will-quit', () => globalShortcut.unregisterAll());
    if (app.isPackaged && !quiet && process.platform === 'win32') {
      app.setUserTasks([{ program: process.execPath, arguments: QUICK, title: 'Hızlı ekle', description: 'Görev, toplantı ya da bekleyen ekle', iconPath: process.execPath, iconIndex: 0 }]);
    }
    if (!startHidden || !this.#inTray) this.open();
    this.#tick();
  }

  // Zaman

  #tick = () => {
    clearTimeout(this.#timer);
    this.#timer = setTimeout(this.#tick, 60_000 - (now() % 60_000) + 30);
    this.check();
    this.#backup();
    this.#links.tick();
  };
  /** Dakika başında ve kayıtlar değişince. */
  check() {
    const fresh = this.#watch.check(), open = new Set(this.#watch.open.map((r) => r.key));
    for (const key of this.#failed) if (!open.has(key)) this.#failed.delete(key);
    if (this.#settings.remind === 'system') for (const r of fresh) this.#notify(this.#card(r));
    this.#showCards();
    this.#refreshTray();
  }
  #backup() {
    const today = dayAt(now());
    if (this.#backupDay === today) return;
    try {
      if (!this.#records.own.dailyBackup()) return;
      this.#backupDay = today;
      this.#backupFailed = false;
    } catch (error) {
      log('yedek', error);
      this.#backupFailed = true;
    }
    this.report();
  }

  // Ayarlar

  /** Ayar değişince ve açılışta çağrılır. */
  apply(before?: Settings) {
    const { tray, hotkey, autostart } = this.#settings;
    if (before?.tray !== tray) this.#setTray(tray);
    if (before?.hotkey !== hotkey) this.#setHotkey(hotkey);
    if (before?.autostart !== autostart && (before || autostart) && app.isPackaged && !quiet && process.platform !== 'linux') {
      app.setLoginItemSettings({ openAtLogin: autostart, args: [HIDDEN] });
    }
    if (before && before.theme !== this.#settings.theme) this.#paint();
    this.#rescale();
    if (before) this.check();
  }
  /** Tema değişince açık pencerelerin sayfa dışında kalan yerleri. Sayfalar kendi renklerini kendileri değiştirir. */
  #paint() {
    const { theme } = this.#settings, { page, small } = SHADES[theme];
    this.#main?.setBackgroundColor(page);
    for (const win of [this.#quick, this.#cards]) win?.setBackgroundColor(small);
    if (this.#main) fitFrame(this.#main, this.#scale, theme);
  }

  // Yazı boyutu

  #scaleOn = (display: Display) => (this.#settings.textSize || textSizeOn(display)) / 100;
  /** Ayar değişince ve pencere başka ekrana geçince çağrılır. */
  #rescale(display?: Display) {
    const main = this.#main, bounds = main && (main.isMinimized() ? main.getNormalBounds() : main.getBounds());
    const scale = this.#scaleOn(bounds ? screen.getDisplayMatching(bounds) : (display ?? screen.getPrimaryDisplay()));
    if (scale === this.#scale) return;
    this.#scale = scale;
    for (const win of [main, this.#quick, this.#cards]) win?.webContents.setZoomFactor(scale);
    if (main) fitFrame(main, scale, this.#settings.theme);
    for (const win of [this.#quick, this.#cards]) if (win) this.fit(win, this.#heights.get(win) ?? NaN);
    this.report();
  }
  /** Chromium önceki açılıştan kalan boyutu uygulayabilir, sayfa yüklenince doğrusu verilir. */
  #keepScale(win: BrowserWindow) {
    win.webContents.on('did-finish-load', () => win.webContents.setZoomFactor(this.#scale));
    return win;
  }
  #stepText(step: 1 | -1 | 0) {
    this.#records.saveSettings({ textSize: step && nextTextSize(Math.round(this.#scale * 100), step) });
    this.#rescale();
  }
  #setHotkey(hotkey: string) {
    if (!quiet) globalShortcut.unregisterAll();
    try {
      this.#hotkey = !hotkey ? 'off' : quiet || globalShortcut.register(hotkey, () => this.quick(true)) ? 'ok' : 'taken';
    } catch {
      this.#hotkey = 'taken';
    }
    this.report();
  }
  get status(): Status {
    return {
      platform: process.platform, hotkey: this.#hotkey,
      backup: { last: this.#records.own.backups()[0]?.label ?? null, failed: this.#backupFailed }, textSize: Math.round(this.#scale * 100),
      ...this.#links.status,
    };
  }
  /** Ayarlar ekranındaki canlı bilgileri yeniler. */
  report() {
    if (this.#main) send(this.#main, { type: 'status', status: this.status });
  }

  // Tepsi

  get #inTray() {
    return this.#settings.tray;
  }
  #setTray(on: boolean) {
    this.#tray?.destroy();
    this.#tray = null;
    this.#trayShows = undefined;
    if (!on || quiet) return;
    this.#tray = new Tray(asset(process.platform === 'win32' ? 'tepsi.ico' : 'tepsi.png'));
    this.#tray.on('click', () => this.open());
    this.#refreshTray();
  }
  #refreshTray() {
    if (!this.#tray) return;
    const { state } = this.#records.own, line = nextMeetingLine(state, now()), next = nextMeeting(state, now());
    const shows = JSON.stringify([line, next?.id, next?.day]);
    if (shows === this.#trayShows) return;
    this.#trayShows = shows;
    this.#tray.setToolTip(line ? `Asistan\nSıradaki toplantı: ${line}`.slice(0, 120) : 'Asistan');
    this.#tray.setContextMenu(Menu.buildFromTemplate([
      { label: 'Asistan’ı aç', click: () => this.open() },
      { label: 'Hızlı ekle', click: () => this.quick() },
      { type: 'separator' },
      { label: line ?? 'Yaklaşan toplantı yok', enabled: !!next, click: () => next && this.open({ day: next.day, meeting: next.id }) },
      { type: 'separator' },
      { label: 'Çıkış', click: () => this.quit() },
    ]));
  }
  quit() {
    this.leaving = true;
    app.quit();
  }

  // Ana pencere

  open(where: Place | null = null) {
    this.#place = where ?? this.#place;
    clearTimeout(this.#rest);
    if (this.#main) {
      if (this.#loaded && this.#place) send(this.#main, { type: 'place', place: this.#place });
      if (this.#loaded) this.#place = null;
      return reveal(this.#main);
    }
    const win = (this.#main = this.#keepScale(createMainWindow({ theme: this.#settings.theme, scaleOn: this.#scaleOn, onStep: (step) => this.#stepText(step) })));
    this.#rescale();
    // Pencere başka ekrana taşınınca yazı oranın boyutuna geçer.
    let settle: NodeJS.Timeout | undefined;
    win.on('move', () => {
      clearTimeout(settle);
      settle = setTimeout(() => this.#rescale(), 250);
    });
    win.once('ready-to-show', () => reveal(win));
    win.on('session-end', () => (this.leaving = true));
    win.on('close', (event) => {
      if (this.leaving || !this.#inTray) return;
      event.preventDefault();
      win.hide();
      clearTimeout(this.#rest);
      this.#rest = setTimeout(() => { if (this.#resting(win)) send(win, { type: 'rest' }); }, REST_AFTER);
      if (this.#records.own.getMeta('trayExplained')) return;
      this.#records.own.setMeta('trayExplained', true);
      this.#extra.push({ kind: 'tray', key: EXPLAIN });
      this.#showCards();
    });
    win.on('closed', () => {
      clearTimeout(settle);
      clearTimeout(this.#rest);
      this.#main = null;
      this.#loaded = false;
      if (!this.#inTray) app.quit();
    });
  }
  /** Ana pencere verisini istediğinde, açması istenen yeri ve bırakılmadan önce kaldığı yeri de alır. */
  takePlace(win: BrowserWindow | null): { place: Place | null; view: unknown } {
    if (!win || win !== this.#main) return { place: null, view: null };
    const place = this.#place, view = this.#view;
    this.#place = this.#view = null;
    this.#loaded = true;
    return { place, view };
  }
  /** Simge durumundaki pencerenin yeri saklanmadığı için o bırakılmaz. */
  #resting(win: BrowserWindow) {
    return win === this.#main && this.#loaded && this.#inTray && !win.isDestroyed() && !win.isVisible() && !win.isMinimized();
  }
  /**
   * Tepside beklerken arayüzün belleği geri verilir, tepsi ve hatırlatmalar ana süreçte sürer.
   * Arayüz yarım iş varsa yanıt vermez, pencere o zaman eskisi gibi gizli bekler.
   */
  rest(win: BrowserWindow | null, view: unknown) {
    // İstek yanıtlandıktan sonra kapanır. O arada pencere açıldıysa vazgeçilir.
    setImmediate(() => {
      if (!win || !this.#resting(win)) return;
      this.#view = view;
      win.destroy();
    });
  }

  // Küçük pencereler

  #small(page: string, width: number, sound = false) {
    const win = createWindow(page, {
      width: Math.round(width * this.#scale), height: 120, frame: false, resizable: false, maximizable: false, minimizable: false, fullscreenable: false,
      alwaysOnTop: true, skipTaskbar: true, backgroundColor: SHADES[this.#settings.theme].small,
    }, { zoomFactor: this.#scale, ...(sound && { autoplayPolicy: 'no-user-gesture-required' }) });
    if (process.platform === 'darwin') win.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true });
    return this.#keepScale(win);
  }
  fit(win: BrowserWindow | null, height: number) {
    if (!win || (win !== this.#cards && win !== this.#quick) || !Number.isFinite(height)) return;
    const card = win === this.#cards, { x, y } = win.getContentBounds();
    const { workArea: area } = card ? screen.getPrimaryDisplay() : screen.getDisplayMatching(win.getContentBounds());
    this.#heights.set(win, height);
    const width = Math.min(Math.round((card ? CARD_WIDTH : QUICK_WIDTH) * this.#scale), area.width - 24);
    const h = Math.ceil(Math.max(48, Math.min(area.height - 24, height * this.#scale)));
    if (card) place(win, { x: area.x + area.width - width - 14, y: area.y + area.height - h - 14, width, height: h });
    else place(win, { x, y, width, height: h });
    if (win.isVisible()) return;
    if (card || testing) win.showInactive();
    else reveal(win);
  }

  /** Küçük ekleme penceresi. Kısayola ikinci kez basmak kapatır. */
  quick(toggle = false) {
    if (this.#quick) {
      if (toggle && this.#quick.isFocused()) this.#quick.close();
      else reveal(this.#quick);
      return;
    }
    const display = screen.getDisplayNearestPoint(screen.getCursorScreenPoint()), { workArea: area } = display;
    this.#rescale(display);
    const win = (this.#quick = this.#small('quick.html', QUICK_WIDTH)), width = Math.min(Math.round(QUICK_WIDTH * this.#scale), area.width - 24);
    win.on('closed', () => (this.#quick = null));
    place(win, { x: Math.round(area.x + (area.width - width) / 2), y: Math.round(area.y + area.height * 0.2), width, height: 120 });
  }

  // Hatırlatma

  #card({ key, title, projectId, day, start, duration, place }: Reminder): Meeting {
    const project = this.#records.own.state.projects[projectId ?? ''];
    return { kind: 'meeting', key, title, project: project?.name ?? '', color: project?.color ?? PLAIN, day, start, duration, place };
  }
  get cards(): CardView {
    const meetings = this.#watch.open.filter((r) => this.#settings.remind === 'card' || this.#failed.has(r.key)).map((r) => this.#card(r));
    const { accent, theme, fontId, sound } = this.#settings;
    return { cards: [...this.#extra, ...meetings], shift, accent, theme, fontId, sound };
  }
  #showCards() {
    const view = this.cards;
    if (!view.cards.length) {
      this.#cards?.destroy();
      this.#cards = null;
    } else if (this.#cards) send(this.#cards, { type: 'cards', view });
    else {
      const win = (this.#cards = this.#small('reminder.html', CARD_WIDTH, true));
      win.on('closed', () => { if (this.#cards === win) this.#cards = null; });
    }
  }
  answer(key: string, action: CardAction) {
    const card = this.cards.cards.find((c) => c.key === key);
    if (!card) return;
    const own = !this.#extra.includes(card);
    this.#extra = this.#extra.filter((c) => c !== card);
    this.#failed.delete(key);
    if (action === 'later' && own) this.#watch.snooze(key);
    else this.#watch.dismiss(key);
    this.#showCards();
    if (action === 'quit') this.quit();
    else if (action === 'open' && own && card.kind === 'meeting') this.open({ day: card.day, meeting: key.split('/')[0]! });
  }
  /** Ayarlar’daki “Dene”: gerçek uyarının aynısı, kayıt oluşturmaz. */
  sample() {
    const at = now() + this.#settings.lead * 60_000;
    const card: Card = { kind: 'meeting', key: SAMPLE, title: 'Deneme toplantısı', project: 'Asistan', color: this.#settings.accent, day: dayAt(at), start: minutesAt(at), duration: 30, place: null };
    if (this.#settings.remind === 'system') return this.#notify(card);
    this.#extra = [...this.#extra.filter((c) => c.key !== SAMPLE), card];
    this.#showCards();
  }
  #notify(card: Meeting) {
    if (quiet) return;
    const left = Math.round((new Date(`${card.day}T${clock(card.start)}`).getTime() - now()) / 60_000);
    let n: Notification | undefined;
    // Windows bildirimi gösteremiyorsa uyarı kaybolmasın, kendi kartımız çıkar.
    const failed = (error: unknown) => {
      log('bildirim', error);
      if (n) this.#notices.delete(n);
      if (card.key === SAMPLE) this.#extra = [...this.#extra.filter((c) => c.key !== SAMPLE), card];
      else this.#failed.add(card.key);
      this.#showCards();
    };
    try {
      n = new Notification({
        title: card.title, silent: !this.#settings.sound,
        body: [`${clock(card.start)}, ${left > 0 ? `${left} dk sonra` : 'başladı'}`, card.place, card.project].filter(Boolean).join(' · '),
      });
      const shown = n;
      // Tıklanana kadar bellekte tutulmazsa Windows tıklamayı iletmez.
      this.#notices.add(shown);
      shown.on('click', () => this.open(card.key === SAMPLE ? null : { day: card.day, meeting: card.key.split('/')[0]! }));
      shown.on('close', () => this.#notices.delete(shown));
      shown.on('failed', (_, error) => failed(error));
      shown.show();
    } catch (error) {
      failed(error);
    }
  }
}
