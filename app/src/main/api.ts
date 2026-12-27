import fs from 'node:fs';
import path from 'node:path';
import { app, BrowserWindow, clipboard, dialog, ipcMain, shell } from 'electron';
import { DEFAULTS } from '../core/ai-prompts.ts';
import { readQuery } from '../core/chat/prefs.ts';
import { Refusal } from '../core/commands.ts';
import { dayAt, isDay, type Day } from '../core/dates.ts';
import { noTeam, type Api, type Push, type Reply } from '../core/protocol.ts';
import { START_CHOICE } from '../core/team.ts';
import { hintsOf, markOf } from '../core/time-view.ts';
import { workFileName, workMarkdown } from '../core/work-markdown.ts';
import type { Desktop } from './desktop.ts';
import { folder, now, shift } from './env.ts';
import type { Links } from './links.ts';
import { log } from './log.ts';
import { isOurs } from './pages.ts';
import type { Records } from './records.ts';

/** Bir pencereye iletilemeyen haber ötekilere yine gider. Haberi kaçıran pencere, sonrakinde sıranın atladığını görüp kayıtları baştan okur. */
export function broadcast(event: Push) {
  follow(...BrowserWindow.getAllWindows().map((win) => () => win.webContents.send('asistan', event)));
}
/** Kayıt yazıldıktan sonra yapılanlar. Birinin hatası sonrakileri durdurmaz, yazılmış kaydı da “kaydedilmedi” diye göstermez. */
function follow(...steps: (() => void)[]) {
  for (const step of steps) {
    try {
      step();
    } catch (error) {
      log('kayıt sonrası', error);
    }
  }
}
const FILTERS = [{ name: 'Asistan yedeği', extensions: ['db'] }];

export function serveApi(records: Records, desktop: Desktop, links: Links) {
  let message = records.own.recovered, { updated } = records.own;
  let picked: string | null = null;
  records.onSettings = (settings) => broadcast({ type: 'settings', settings });
  records.onChange = (changes) => broadcast({ type: 'changes', rev: records.store.rev, changes, undo: records.store.undoInfo });

  /** Yedekler kullanıcının kendi kayıtlarıdır, örnek veriler gezilirken alınmaz ve geri yüklenmez. */
  const ownOnly = () => {
    if (records.demo) throw new Refusal('Yedekler kendi kayıtların içindir. Önce kendi kayıtlarına dön.');
  };
  /** Dışa aktarılan metin hep buradaki kayıtlardan üretilir, arayüzün gönderdiği metin dosyaya yazılmaz. */
  const workText = (from: Day, to: Day) => {
    if (!isDay(from) || !isDay(to) || from > to) throw new Refusal('Geçerli bir tarih aralığı seç.');
    const { state } = records.store, { send, working } = links.timesView, hints = hintsOf(state, records.settings.gitlab, records.demo ? 'off' : send, records.demo ? {} : working);
    const { text } = workMarkdown(state, from, to, Infinity, (e) => markOf(e, state.timeLogs, hints));
    if (!text) throw new Refusal('Bu aralıkta kayıt yok.');
    return text;
  };
  /** Pano o an başka bir programdaysa yazma sessizce boşa gidebilir, bu yüzden geri okunur. */
  const copy = async (text: string) => {
    try {
      await clipboard.writeText(text);
      if ((await clipboard.readText()).replaceAll('\r\n', '\n') !== text) throw new Error('Panodaki metin farklı.');
    } catch (error) {
      log('panoya kopyalama', error);
      throw new Refusal('Panoya kopyalanamadı. Birazdan yeniden dene.');
    }
  };
  const { assist, book, pool } = links, scope = () => pool.look().scope, prefs = () => book.prefs(scope());
  const apiFor = (win: BrowserWindow | null): Api => ({
    boot() {
      const { store, settings, demo } = records, once = { message, updated };
      message = null;
      updated = false;
      return {
        rev: store.rev, state: store.state, undo: store.undoInfo, settings, status: desktop.status, times: links.timesView, bell: links.bell.view, ...desktop.takePlace(win),
        shift, demo, version: app.getVersion(), folder, setup: records.setup, ...once,
      };
    },
    run(command) {
      links.chat.guard(command);
      return records.store.run(command);
    },
    undo: () => records.store.undo(),
    redo: () => records.store.redo(),
    rewind: (entry) => records.store.rewind(entry),
    history: (query) => records.store.history(query),
    settings(patch) {
      const before = records.settings, settings = records.saveSettings(patch);
      follow(() => desktop.apply(before), () => links.apply());
      return settings;
    },
    demo(on) {
      records.setDemo(on);
      picked = null;
      follow(() => assist.apply(), () => links.chat.demo());
      broadcast({ type: 'reload' });
    },
    keepSetup: (step) => records.keepSetup(step),
    openLink(url) {
      const target = URL.parse(url);
      if (!target || !['https:', 'http:', 'obsidian:'].includes(target.protocol)) throw new Refusal('Bu bağlantı açılamıyor.');
      void shell.openExternal(target.href);
    },

    async backup() {
      ownOnly();
      const { canceled, filePath } = await dialog.showSaveDialog(win!, {
        title: 'Yedeği nereye kaydedelim?', filters: FILTERS, defaultPath: path.join(app.getPath('documents'), `Asistan yedeği ${dayAt(now())}.db`),
      });
      if (canceled || !filePath) return null;
      ownOnly();
      records.own.backupTo(filePath);
      return path.basename(filePath);
    },
    async pickBackup() {
      ownOnly();
      const { canceled, filePaths } = await dialog.showOpenDialog(win!, {
        title: 'Yedek dosyasını seç', filters: FILTERS, defaultPath: path.join(folder, 'yedekler'), properties: ['openFile'],
      });
      picked = null;
      if (canceled || !filePaths[0]) return null;
      ownOnly();
      const info = records.own.inspect(filePaths[0]);
      picked = filePaths[0];
      return { name: path.basename(picked), ...info };
    },
    restore() {
      ownOnly();
      if (!picked) throw new Refusal('Önce bir yedek seç.');
      const before = records.settings;
      records.restore(picked);
      picked = null;
      // Dönülen kayıtların işleri ve mesajları dakika başı beklenmeden okunur.
      follow(() => desktop.apply(before), () => links.apply(), () => links.tick());
      broadcast({ type: 'reload' });
    },
    async openFolder() {
      const failed = await shell.openPath(folder);
      if (failed) throw new Refusal('Klasör açılamadı.');
    },

    copyWork: async (from, to) => copy(workText(from, to)),
    async saveWork(from, to) {
      const text = workText(from, to);
      // Yalnız ad verilince Windows en son seçilen klasörü açar.
      const { canceled, filePath } = await dialog.showSaveDialog(win!, {
        title: 'Çalışma günlüğünü nereye kaydedelim?', filters: [{ name: 'Markdown', extensions: ['md'] }], defaultPath: workFileName(from, to),
      });
      if (canceled || !filePath) return null;
      try {
        fs.writeFileSync(filePath, text, 'utf8');
      } catch (error) {
        log('günlüğü kaydetme', error);
        throw new Refusal('Dosya yazılamadı. Başka bir klasör seçip yeniden dene.');
      }
      return path.basename(filePath);
    },

    connectGitLab: (address, token) => links.gitlab.connect(address, token),
    leaveGitLab: () => links.gitlab.leave(),
    readGitLab: () => links.gitlab.read(),
    projectLabels: () => links.gitlab.labels(),
    nameLabels: (labels) => links.ai.nameLabels(labels),
    enterTimes: (from, to) => { if (isDay(from) && isDay(to)) links.times.enter(from, to); },
    lookTimes: (from, to) => { if (isDay(from) && isDay(to)) links.times.look(from, to); },
    readTimes: (from, to) => { if (isDay(from) && isDay(to)) links.times.refresh(from, to); },
    sendTime: (id) => links.send.send(id),
    fixTime: (id, sign) => links.send.fix(id, sign),
    clearTime: (id, sign) => links.send.clear(id, sign),
    dropTime: (id, sign) => links.send.drop(id, sign),
    seeTimes: () => links.times.see(),
    tidyTimes: () => links.times.tidy(),
    seeBell: () => links.bell.see(),
    noteBell: (text, about) => links.bell.note(text, about),
    clearBell: () => links.bell.clear(),
    wipeBell: () => links.bell.wipe(),
    wikiPages: (address) => links.gitlab.wiki(address),
    // Örnek veriler gezilirken gerçek ekip gösterilmez.
    openTeam: async (tab) => (records.demo ? { status: noTeam, team: null, faces: {}, choice: START_CHOICE } : links.team.open(tab === true)),
    readTeam: (now) => { if (!records.demo) void links.team.read(now === true); },
    keepTeam: (key, choice) => { if (!records.demo) links.team.keep(key, choice); },
    connectRocket: (address, user, token) => links.rocket.connect(address, user, token),
    leaveRocket: () => links.rocket.leave(),
    readRocket: () => links.rocket.read(),
    async connectAi(address, token, model) {
      const models = await links.ai.connect(address, token, model);
      // Çalıştığı hemen görülsün. Büyük model dakikalar sürebilir, form onu beklemez.
      if (models) void links.ai.run(true);
      return models;
    },
    leaveAi: () => links.ai.leave(),
    aiModels: () => links.ai.models(),
    runAi: () => links.ai.run(true),
    noteTasks: (id) => links.ai.tasksOf(id),

    advise: (ask) => assist.advise(ask),
    laterAdvice: (form) => assist.later(form),
    cancelAdvice: (form, stop) => assist.cancel(form, stop),
    settleAdvice: (id, end, record) => assist.settle(id, end, record),
    checkDraft: (id) => assist.checkDraft(id),
    findIssues: (text, how) => assist.find(text, how),
    async openIssueForm(title, advice, sure, form) {
      const opened = await assist.openForm(title, advice, sure, form);
      if (opened.paste) await copy(opened.paste);
      return opened;
    },
    issueForm: (labels, template) => links.desk.form(labels, template),
    labelDesk: (again) => links.desk.view(again),
    keepLabels(patch) {
      links.desk.save(patch);
      return links.desk.view(false);
    },
    aiLog: () => book.log,
    clearAiLog: () => book.clearLog(),
    aiMemory: prefs,
    pinMemory(id, pinned) {
      book.pin(scope(), id, pinned);
      return prefs();
    },
    forgetMemory(id) {
      book.forget(scope(), id);
      return prefs();
    },
    clearMemory() {
      book.forgetAll(scope());
      return prefs();
    },
    aiContext: () => assist.context(),
    clearAiContext() {
      assist.clear();
      return assist.context();
    },
    tryPrompt: (id, texts, sample) => (id === 'probe' ? links.ai.tryProbe(texts.own.trim() || DEFAULTS.probe.own) : assist.tryPrompt(id, texts, sample)),
    previewPrompt: (id, texts, sample, together) => assist.previewPrompt(id, texts, sample, together),
    async pickMirror() {
      const { canceled, filePaths } = await dialog.showOpenDialog(win!, {
        title: 'Markdown kopyası hangi klasöre yazılsın?', defaultPath: records.settings.mirror.folder || app.getPath('documents'),
        properties: ['openDirectory', 'createDirectory'],
      });
      if (!canceled && filePaths[0]) links.mirror.connect(filePaths[0]);
    },

    chatBox: () => links.chat.box(),
    seeChat: (on) => links.chat.seen(on === true),
    startChat: (fresh, first) => links.chat.start(fresh === true, first),
    readChat: () => links.chat.refresh(),
    chatSource: (room, topic) => links.chat.source(room, topic),
    findChat: (query, page) => links.chat.search(readQuery(query), page),
    askChat: (text, before) => links.chat.ask(text, before),
    stopChatPast: () => links.chat.stopPast(),
    chooseChat: (room, topic, patch) => links.chat.choose(room, topic, patch),
    keepChatPrefs: (prefs) => links.chat.savePrefs(prefs),
    checkChat: (room) => links.chat.check(room),
    chatPhoto: (room, post, file) => links.chat.photo(room, post, file),
    openChatPost: (room, post) => links.chat.openPost(room, post),
    chatArchive: () => links.chat.archive(),
    countChat: (span) => links.chat.count(span),
    clearChat: (span) => links.chat.clear(span),
    forgetChat: () => links.chat.forget(),

    rest: (view) => desktop.rest(win, view),

    cards: () => desktop.cards,
    card: (key, action) => desktop.answer(key, action),
    tryReminder: () => desktop.sample(),
    fit: (height) => desktop.fit(win, height),
  });

  ipcMain.handle('asistan', async (event, method: keyof Api, args: unknown[]): Promise<Reply> => {
    const api = apiFor(BrowserWindow.fromWebContents(event.sender));
    if (!isOurs(event.senderFrame?.url) || !Object.hasOwn(api, method)) return { ok: false, message: 'Bu istek kabul edilmedi.' };
    try {
      return { ok: true, value: await (api[method] as (...args: unknown[]) => unknown)(...args) };
    } catch (error) {
      if (error instanceof Refusal) return { ok: false, message: error.message };
      log(method, error);
      return { ok: false, message: 'Bir sorun oluştu, değişiklik kaydedilmedi.' };
    }
  });
}
