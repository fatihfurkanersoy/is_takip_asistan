# Tauri 2 + React + TypeScript ile sıfırdan geliştirme vs. fork: fizibilite, efor, trade-off'lar (Aralık 2026)

## 1. Tauri 2 durumu (sürüm, Windows EXE, WebView2, boyut, macOS/Linux, mobil)

### Takeaway
Tauri 2 olgun ve aktif. Son kararlı sürüm 2.13.1 (12 Aralık 2026), 2.13 duyurusu 7 Aralık 2026'da yapıldı. Windows'ta resmi çıktı NSIS `-setup.exe` veya MSI. Resmi bir "portable EXE" hedefi yok, ama `target/release` altındaki tek exe zip'lenip dağıtılabiliyor. Win10/11'de WebView2 zaten kurulu geliyor. Paralelde Tauri 3.0 alpha serisi başladı; bu ileride bir migrasyon riski demek.

### Cited Findings
- Son kararlı core sürüm tauri 2.13.1 (12 Aralık 2026). Windows release build'lerinde çok sayıda command kaydedildiğinde oluşan stack overflow'u düzeltiyor. 2.12.0 ise 26 Eylül 2026 tarihli — [Tauri release sayfası (2.13.1)](https://v2.tauri.app/de/release/tauri/v2.13.1/), [2.12.0](https://v2.tauri.app/release/tauri/v2.12.0/)
- Blog sırası: "Announcing Tauri 2.13" 7 Aralık 2026, "Announcing Tauri 2.12" 26 Eylül 2026. Blogda Tauri 3 duyurusu yok — [Tauri Blog](https://v2.tauri.app/blog/)
- GitHub releases'ta `tauri v3.0.0-alpha.7` görünüyor (13 Aralık; yıl sayfada yazmıyor). v3 alpha'larında runtime açıkça seçiliyor (Wry veya CEF). `tauri::android_binding!` makrosu `tauri_runtime_wry`'ye taşındı (breaking change). alpha.3, 2.12 değişikliklerini içeri çekiyor — [GitHub Releases](https://github.com/tauri-apps/tauri/releases), [newreleases v3.0.0-alpha.0](https://newreleases.io/project/github/tauri-apps/tauri/release/tauri-v3.0.0-alpha.0), [alpha.3](https://newreleases.io/project/github/tauri-apps/tauri/release/tauri-v3.0.0-alpha.3)
- Windows dağıtımı iki yolla yapılıyor: MSI (WiX v3, yalnızca Windows'ta build edilebiliyor) ya da NSIS `-setup.exe`. NSIS, Linux/macOS'tan cross-compile edilebiliyor (`cargo-xwin`), ama doküman bunu "az test edilmiş, son çare" olarak niteliyor. MSI build'i için VBSCRIPT opsiyonel özelliği gerekiyor — [Tauri Windows Installer](https://v2.tauri.app/distribute/windows-installer/)
- WebView2 kurulum modları ve installer'a eklediği boyut: `downloadBootstrapper` (varsayılan, internet gerekir, +0 MB), `embedBootstrapper` (~+1.8 MB, internet gerekir), `offlineInstaller` (~+127 MB, internet gerekmez), `fixedRuntime` (~+180 MB), `skip` (önerilmiyor). Windows 10 (Nisan 2018 ve sonrası) ile Windows 11'de WebView2 hazır geliyor — [Tauri Windows Installer](https://v2.tauri.app/distribute/windows-installer/)
- Portable EXE: dokümanda yerleşik bir portable hedef yok. Release notları, uygulama verisini tek bir konumda (örneğin exe'nin yanında) tutmak için bir path override'dan söz ediyor; runtime'da `Context::config_mut` ile ayarlanabiliyor. PortableApps forumunda konu çözümsüz duruyor. Üçüncü taraf `tauriless` crate'i var ama kendini "uzun vadeli çözüm değil" diye tanımlıyor — [tauriless docs](https://docs.rs/crate/tauriless/latest), [PortableApps forum](https://portableapps.com/node/80662), [Tauri release notları](https://v2.tauri.app/de/release/tauri/)
- Dağıtım formatları: Linux için AppImage, .deb, RPM, Flatpak/Flathub, Snap, AUR. macOS için App Bundle, DMG, App Store; App Store dışı dağıtımda da imzalama + notarization gerekiyor. Windows için Microsoft Store ve Windows Installer. Android için Google Play. iOS için App Store — [Tauri Distribute](https://v2.tauri.app/distribute/)
- Kanri ve Opensidian imzasız dağıtılıyor. Kanri'de Apple Silicon kullanıcıları `xattr` komutu çalıştırmak zorunda; Opensidian'da Windows/macOS ilk açılışta güvenlik uyarısı veriyor. Yani imzasız kişisel kullanım mümkün ama sürtünmeli — [Kanri GitHub](https://github.com/kanriapp/kanri), [Opensidian GitHub](https://github.com/markusbegerow/opensidian)
- Android sorunları (kalite olarak karışık kaynaklar):
  - R8/ProGuard, release build'de Tauri bridge sınıflarını silebiliyor; keep rule eklemek gerekiyor — [coldfusion-example blog, Şubat 2026](https://coldfusion-example.blogspot.com/2026/02/debugging-invokerejected-proguard.html)
  - Production'da beyaz ekran sorunu — [dev.to](https://dev.to/leo_zhang_0141218398e1788/fixing-the-tauri-v2-white-screen-in-production-and-the-6-release-bugs-right-behind-it-16jk)
  - Android'de sidecar çalışmıyor; maintainer, 2.0 için planlanmadığını söylemiş — [GitHub issue #9502](https://github.com/tauri-apps/tauri/issues/9502)
  - Android 15 / SDK hedefleme uyarısı — [issue #14141](https://github.com/tauri-apps/tauri/issues/14141)
- Mobilde fs plugin varsayılan olarak yalnızca uygulamanın kendi klasörüne erişebiliyor. Ortak dizinler için `READ/WRITE_EXTERNAL_STORAGE` izni gerekiyor — [Tauri FS plugin](https://v2.tauri.app/plugin/file-system/)

### Inferences
- Win10/11 hedefi için `downloadBootstrapper` ya da `embedBootstrapper` yeterli; WebView2 zaten kurulu olduğundan installer muhtemelen 5–15 MB bandında kalır. Tamamen offline kurulum garantisi isteniyorsa `offlineInstaller` +127 MB ekliyor.
- "Doğrudan EXE" gereksinimi pratikte iki yolla karşılanır: (a) NSIS setup.exe, `currentUser` modunda (admin gerektirmez); (b) `target/release/app.exe` zip'lenip WebView2'nin kurulu olduğu varsayılarak dağıtılır, veri de exe'nin yanında tutulur (portable). (b) resmi olarak desteklenen bir hedef değil, test edilmeli.
- Tauri 3 alpha sürüyor. v2 ile başlayan proje 2027'de bir migrasyonla karşılaşabilir; ancak v1→v2'nin aksine ilk alpha'larda değişiklikler sınırlı görünüyor (runtime seçimi, Android makrosu). Bu bir çıkarım, doğrulanmadı.
- Android, Tauri 2'de çalışıyor ama release build tuzakları (ProGuard, beyaz ekran) ve dosya erişimi kısıtları (SAF yok, yalnızca app klasörü) "Obsidian vault'una Android'den erişim" senaryosunu zorlaştırıyor.

### Gaps
- 2.13 blog yazısının içeriği okunamadı (URL 404 verdi), yani 2.13'ün yenilikleri doğrulanamadı.
- Tauri 3 için resmi bir yol haritası ya da kararlı sürüm tarihi bulunamadı.
- Gerçek bir "hello world" React + Tauri 2.13 installer boyutu ölçülmedi. Kaynaklardaki rakamlar 8.6 MiB ile 57 MB arasında değişiyor (bkz. Bölüm 7).
- Tauri mobil desteğinin 2026'daki resmi olgunluk etiketi (stable/beta) doğrulanmadı.

## 2. İlgili Tauri 2 plugin'leri, dosya izleme, güvenlik/capabilities modeli

### Takeaway
İhtiyaç duyulan tüm plugin'ler resmi `plugins-workspace` içinde mevcut. fs plugin `watch`/`watchImmediate` ile dosya izlemeyi destekliyor (`watch` cargo feature'ı açılmalı). Güvenlik modeli capability dosyalarındaki permission + scope'a dayanıyor; tehlikeli komutlar varsayılan olarak kapalı.

### Cited Findings
- fs plugin:
  - `watch` debounce'lu çalışıyor (`delayMs`), `watchImmediate` olayı anında iletiyor.
  - Dizin izleme varsayılan olarak recursive değil; `recursive: true` gerekiyor.
  - Cargo.toml'da `tauri-plugin-fs` için `watch` feature'ı açılmalı.
  - Plugin Rust 1.94+ gerektiriyor.
  
  — [Tauri FS plugin](https://v2.tauri.app/plugin/file-system/)
- Permission/scope modeli:
  - `fs:allow-exists` gibi bir izin tek başına hiçbir yola erişim vermiyor; ayrıca `allow` scope'u gerekiyor, yoksa "forbidden path" hatası alınıyor.
  - `deny`, `allow`'u ezer.
  - Kullanılabilen yol değişkenleri: `$APPDATA`, `$APPCONFIG`, `$DOCUMENT`, `$HOME`, `$TEMP` vb.
  - Unix'te dotfile'lar (örn. `.obsidian`) açık glob gerektiriyor.
  
  — [Tauri FS plugin](https://v2.tauri.app/plugin/file-system/)
- HTTP plugin:
  - İzinli origin'ler `capabilities/default.json` içinde `http:default` altında allow/deny URL desenleriyle tanımlanıyor. Varsayılan durumda hiçbir origin'e izin yok.
  - Forbidden header'lar için `unsafe-headers` feature'ı, SOCKS için `socks` feature'ı gerekiyor.
  - Windows, Linux, macOS, Android ve iOS'ta listeleniyor.
  
  — [Tauri HTTP client plugin](https://v2.tauri.app/plugin/http-client/)
- Opensidian (Tauri 2 + React) dosya izleme için Rust `notify` crate'ini, dosya I/O için Rust katmanını kullanıyor ve atomic write yapıyor. Bu, referans alınabilecek bir mimari örneği — [Opensidian GitHub](https://github.com/markusbegerow/opensidian)

### Inferences
- Kullanıcının seçtiği vault klasörüne erişim için olası yol: dialog plugin ile klasör seçtirmek, persisted-scope plugin ile izni kalıcı kılmak; ya da tüm I/O'yu kendi Rust command'larında yapıp (Opensidian gibi) fs-plugin scope'larıyla hiç uğraşmamak. Bu tek kullanıcılı uygulama için ikinci yol daha basit ve daha hızlı.
- store plugin (ayarlar, açık/kapalı feature flag'leri), notification (hatırlatma), updater (opsiyonel; kişisel kullanımda gereksiz olabilir), shell (git CLI çağırmak için) ve sql (indeks/cache için SQLite) plugin'leri ihtiyaca göre eklenebilir. Bunların her biri için ayrı doküman okunmadı.

### Gaps
- dialog, store, sql, shell, updater, notification ve persisted-scope plugin sayfaları bu turda okunmadı; detaylar doğrulanmadı.
- HTTP plugin dokümanı response streaming'i açıkça belgelemiyor; yalnızca `fetch-read-body`/`fetch-cancel-body` izinleri var. Stream desteği doğrulanmadı.
- `http://localhost:11434` gibi localhost URL'lerinin scope eşleşmesine dair örnek dokümanda yok.

## 3. Markdown işleme ve Obsidian uyumlu görev formatları

### Takeaway
Obsidian uyumluluğu için en yaygın konvansiyon Obsidian Tasks emoji formatı (📅 due, ⏳ scheduled, ⏫ priority vb.). JS tarafında remark/unified + remark-gfm, React ekosisteminde fiilen standart (Opensidian da bunu kullanıyor). Asıl risk, dosyanın round-trip'te (oku → değiştir → yaz) kullanıcı biçimlendirmesini bozması.

### Cited Findings
- Obsidian Tasks emoji formatı:
  - Tarihler: created ➕, scheduled ⏳, start 🛫, due 📅, done ✅, cancelled ❌
  - Öncelik: highest 🔺, high ⏫, medium 🔼, low 🔽, lowest ⏬; normal önceliğin emojisi yok
  - Tekrar: 🔁 (örn. "every day when done"); tamamlanınca davranış: 🏁 keep/delete
  - Bağımlılık: 🆔 id, ⛔ dependsOn
  - Örnek: `- [ ] #task ... 🔁 every day 🏁 delete`
  
  — [Obsidian Tasks – Emoji Format](https://publish.obsidian.md/tasks/Reference/Task+Formats/Tasks+Emoji+Format)
- Opensidian render için react-markdown + remark-gfm + rehype-highlight, editör olarak CodeMirror 6 kullanıyor — [Opensidian GitHub](https://github.com/markusbegerow/opensidian)

### Inferences
- Önerilen veri modeli: proje başına tek `.md` dosyası. YAML frontmatter'da `priority`, `due`, `repo`, `status` alanları; `## Alt başlık` başlıkları altında `- [ ] görev 📅 2026-12-22 ⏫` satırları; `## Notlar` bölümünde kısa notlar. Bu yapı Proje > Alt başlık > Görev hiyerarşisini doğrudan karşılıyor ve dosya Obsidian'da açılabiliyor.
- Round-trip riskini azaltmak için tam AST serialize etmek (remark-stringify) yerine satır bazlı "surgical edit" yapmak daha güvenli olabilir: yalnızca değişen görev satırını regex/offset ile güncellemek. remark-stringify liste işaretlerini, boşlukları ve escape'leri normalize edebiliyor. Bu bir çıkarım, kaynakla doğrulanmadı.
- "Sürekli ertelenen kritik görevler" özelliği için erteleme sayısını saklamak gerekecek. Obsidian Tasks'ta böyle bir alan yok; özel bir inline alan ya da frontmatter/yan dosya gerekecek. Bu, uyumluluktan küçük bir sapma demek.
- Bağımsız seçenekler (yalnızca isim olarak; detaylar doğrulanmadı): gray-matter (frontmatter), markdown-it (hızlı parse, serialize yok), Rust tarafında pulldown-cmark / comrak (comrak AST'den CommonMark çıktısı üretebiliyor).

### Gaps
- Dataview inline field sözdizimi (`[due:: 2026-12-22]`) Tasks dokümanından doğrulanamadı; ilgili sayfa okunmadı.
- remark-stringify, gray-matter, comrak ve pulldown-cmark'ın round-trip sadakati için bir kaynak/benchmark bulunamadı.
- todo.txt formatı araştırılmadı.

## 4. Git / GitHub entegrasyonu

### Takeaway
gitoxide hâlâ push desteklemiyor (README'de işaretsiz). Bu yüzden sync için git2-rs (libgit2) ya da sistemdeki `git` CLI'ını shell plugin/Rust `Command` ile çağırmak gerçekçi seçenekler. Tek kullanıcılı, geliştirici bir kullanıcı için `git` CLI'ı çağırmak en az eforlu yol.

### Cited Findings
- gitoxide 0.49.0 README'sinde "push" maddesi işaretsiz; merge commit ve rebase de bitmemiş olarak listeleniyor — [gitoxide 0.49.0 docs.rs](https://docs.rs/crate/gitoxide/0.49.0/source/README.md), [crate-status.md](https://github.com/Byron/gitoxide/blob/c8bef2c39d4a6f8f547422405eb1827d520ea96d/crate-status.md)
- Notewright (DamTchorzewski/markdown-notes), Tauri 2 + React 19 ile "E2E encrypted Git sync" sunuyor; Tauri'de git sync'in yapılabildiğine dair bir referans — [GitHub](https://github.com/DamTchorzewski/markdown-notes)

### Inferences
- Kullanıcı zaten bir geliştirici ve git kurulu. MVP için "commit + pull --rebase + push" düğmesini `git` CLI ile yapmak 1–2 günlük iş. git2-rs ise kimlik doğrulama (SSH/credential helper) yüzünden ek zorluk getirir.
- GitHub issue linkleme için ilk aşamada API'ye gerek yok: görev satırında `#123` ya da tam URL saklanır, tıklanınca tarayıcıda açılır. Issue başlığı/durumunu çekmek için Octokit ya da düz REST (`GET /repos/{o}/{r}/issues/{n}`) ve bir PAT gerekir; bu offline gereksinimiyle opsiyonel olarak bağdaşıyor.

### Gaps
- git2-rs'in 2026 durumu (sürüm, push/SSH desteği) bu turda doğrulanmadı.
- Octokit'in Tauri webview'inde CORS/fetch davranışı doğrulanmadı.

## 5. Ollama / LM Studio / OpenAI uyumlu API çağrısı (CORS, streaming)

### Takeaway
Webview'den doğrudan `fetch` ile Ollama'ya gitmek CORS'a takılabilir: Ollama varsayılan olarak yalnızca `127.0.0.1` ve `0.0.0.0` origin'lerine izin veriyor, Tauri webview origin'i (`tauri://localhost` / `http://tauri.localhost`) listede yok. İki çözüm var: `OLLAMA_ORIGINS` ortam değişkeni, ya da isteği Rust tarafından yapmak (http plugin veya kendi `reqwest` command'ı).

### Cited Findings
- Ollama FAQ: `127.0.0.1` ve `0.0.0.0` origin'lerinden gelen cross-origin isteklere varsayılan olarak izin var; ek origin'ler `OLLAMA_ORIGINS` ile tanımlanıyor (örn. `chrome-extension://*`) — [Ollama FAQ](https://docs.ollama.com/faq)
- Opensidian, AI sohbet panelini "herhangi bir OpenAI uyumlu API" ile çalıştırıyor (Ollama, LM Studio, vLLM). Varsayılan hedef yerel sunucular, LLM ayarları localStorage'da tutuluyor — [Opensidian GitHub](https://github.com/markusbegerow/opensidian)
- Tauri HTTP plugin'de URL'lerin capability'de allow listesine eklenmesi gerekiyor — [Tauri HTTP plugin](https://v2.tauri.app/plugin/http-client/)

### Inferences
- En sağlam yol: Rust'ta `reqwest` ile `/v1/chat/completions` çağıran bir command yazmak ve SSE/stream chunk'larını Tauri event ya da Channel API ile frontend'e iletmek. Bu yolda CORS tamamen devre dışı kalıyor ve hem Ollama hem LM Studio hem OpenAI tek koddan destekleniyor (base URL + API key + model ayarı yeterli).
- "AI sadece okusun" gereksinimi mimari olarak kolay: AI command'ı yalnızca markdown içeriğini (ya da özetlenmiş bir JSON'u) prompt'a koyar, dosya yazma yetkisi yoktur.

### Gaps
- LM Studio'nun CORS varsayılanları doğrulanmadı.
- Ollama'nın OpenAI uyumlu endpoint'i (`/v1/...`) FAQ sayfasında geçmiyor; ayrı API dokümanı okunmadı.
- Tauri HTTP plugin'in streaming desteği doğrulanmadı (bkz. Bölüm 2).

## 6. Referans / başlangıç şablonu olabilecek açık kaynak Tauri uygulamaları

### Takeaway
Doğrudan "Proje > Alt başlık > Görev + Markdown + bugün ekranı" sunan olgun bir Tauri uygulaması bulunamadı. Kanri (Kanban, JSON, Nuxt/Vue, GPL-3.0, 2.1k⭐) en olgun Tauri görev uygulaması, ama veri formatı ve framework'ü uyumsuz. Markdown notes tarafında Tauri 2 + React örnekleri (Opensidian, Notewright, Open Notes, Marrow) mimari referans olarak yararlı; çoğu küçük ve yeni projeler.

### Cited Findings
- **Kanri** — [github.com/kanriapp/kanri](https://github.com/kanriapp/kanri)
  - 2.1k yıldız, 182 fork, 2.213 commit, 122 açık issue
  - Lisans GPL-3.0; logo ve marka açık kaynak değil
  - Tauri + Nuxt 3/Vue 3 + TypeScript + Tailwind + pnpm
  - Veri tek bir `.json` dosyasında, offline
  - Win/macOS/Linux; macOS build'i imzasız
  - Son release/commit tarihi sayfada görünmedi
- **Opensidian** (markusbegerow) — [GitHub](https://github.com/markusbegerow/opensidian)
  - 7 yıldız, 19 commit, MIT (2026)
  - Tauri 2 + React 18 + TS 5.3 + Vite 5 + CodeMirror 6 + Tailwind 3 + Zustand + `notify` crate
  - Düz `.md` vault, atomic write, OpenAI uyumlu AI sohbet (Ollama/LM Studio)
  - Görev yönetimi yok
  - Aynı isimli opensidian.org sitesi GPLv3 diyor; farklı proje olabilir — [opensidian.org](https://opensidian.org/)
- **Notewright** (DamTchorzewski/markdown-notes) — [GitHub](https://github.com/DamTchorzewski/markdown-notes)
  - MIT; Tauri 2 + React 19 + Rust
  - Wiki link, graph, Kanban, E2E şifreli Git sync
- **Open Notes** (marcos-vinicius14) — [GitHub](https://github.com/marcos-vinicius14/open-notes)
  - Tauri v2 + React + StyleX + CodeMirror 6, "modular", yerel MCP köprüsü
- **Marrow** (mahbub-khan25) — [GitHub](https://github.com/mahbub-khan25/marrow)
  - MIT; Rust + Tauri, düz `.md` klasörü, wikilink/backlink indeksleme
- **HelixNotes** — [Lemmy](https://lemmy.ml/comment/23975357), [Codeberg](https://codeberg.org/ArkHost/HelixNotes)
  - AGPL-3.0; Tauri 2 + SvelteKit + Tantivy; Obsidian importer
- **Noteriv** — [noteriv.com](https://www.noteriv.com/)
  - MIT, Tauri, düz markdown
- **Binderus** — [binderus.com](https://www.binderus.com/)
  - ~9 MB, Tauri; yalnızca editörü açık kaynak (tam açık kaynak değil)
- openalternative.co'da "Tauri kullanan görev yönetimi" kategorisi var (ek aday taraması için) — [openalternative](https://openalternative.co/categories/task-management/using/tauri)

### Inferences
- Fork için en uygun teknik temel Opensidian (MIT, React + TS + Tauri 2, md vault, AI hazır). Ama içinde graph, wikilink ve editör gibi görev takibine gereksiz çok şey var; sadeleştirmek, sıfırdan yazmakla benzer efor tutabilir. Opensidian'ı fork etmek yerine "referans kod" olarak kullanmak (Rust fs/watch/atomic write ve AI client katmanını kopyalamak) muhtemelen en verimli yol.
- Kanri'yi fork etmek önerilmez: Vue/Nuxt (React değil), JSON veri, GPL-3.0 (kişisel kullanımda sorun değil ama copyleft), Kanban odaklı.
- Küçük repolar (≤ birkaç düzine yıldız) bakım garantisi vermiyor; fork, upstream'den kopuk "sahiplenilmiş kod" anlamına gelir.

### Gaps
- Kanri dışındaki repoların yıldız sayısı ve son commit tarihi (Opensidian hariç) doğrulanmadı.
- awesome-tauri listesi bu turda taranmadı.
- Obsidian vault'u üzerinde çalışan bir Tauri *görev* uygulaması bulunamadı.

## 7. Tauri vs Electron vs Wails / Flutter

### Takeaway
Bu kullanım senaryosunda (küçük, hızlı, offline masaüstü uygulaması + React/TS) Tauri en dengeli seçim. Electron'a kıyasla belirgin biçimde küçük ve hafif; Wails Go gerektiriyor; Flutter React/TS yığınını dışarıda bırakıyor ama Android'de daha olgun. Rakamlar kaynaktan kaynağa çok değişiyor.

### Cited Findings
- Better Stack benchmark (Temmuz 2026): Tauri 57 MB, Deno Desktop 111 MB, Electron 323 MB, Electrobun 418 MB — [Better Stack](https://betterstack.com/community/guides/scaling-nodejs/tauri-vs-electron-vs-deno-vs-electrobun/)
- Hopp benchmark: Tauri 8.6 MiB / Electron 244 MiB bundle; bellek 172 MB / 409 MB — [dev.to (Hopp)](https://dev.to/gethopp/tauri-vs-electron-performance-bundle-size-and-the-real-trade-offs-1el4)
- HackerNoon: Tabularis (Tauri) ile Beekeeper Studio (Electron) installer karşılaştırması; Windows 12 vs 201 MB, macOS 18 vs 290 MB. Farklı uygulamalar olduğu için karşılaştırma gevşek — [HackerNoon](https://hackernoon.com/six-months-with-tauri-the-benefits-and-the-bill)
- Wails için ~15 MB bundle rakamı üreticinin kendi beyanı; Wails'i içeren bağımsız 2026 bellek benchmark'ı bulunamadı — [digitalapplied](https://www.digitalapplied.com/blog/desktop-apps-web-stack-tauri-electron-deno-wails-2026), [tech-insider Wails v3](https://tech-insider.org/wails-v3-tutorial-go-desktop-app-diskscout-13-steps-70-min/)
- Tauri ve Wails OS webview'ini kullandığı için platformlar arası render farkı olabilir; Electron Chromium'u kendi içinde paketliyor — [tech-insider](https://tech-insider.org/tauri-vs-electron-desktop-app-framework-2026/)

### Inferences
- Linux'ta Tauri WebKitGTK kullanıyor; CSS/performans farklılıkları en sık orada görülür (genel bilgi, bu turda doğrulanmadı).
- Obsidian'ın kendisi Electron; "Obsidian plugin olarak yazmak" da ayrı bir alternatif olarak değerlendirilebilir (araştırma kapsamı dışı).
- Electron, kişisel kullanımda boyut dışında bir dezavantaj taşımıyor; ama "hız ve sadelik" kriteri Tauri'yi öne çıkarıyor.

### Gaps
- Flutter desktop ile ilgili bu turda kaynak toplanmadı.
- Linux WebKitGTK sorunlarına dair 2026 deneyim raporu okunmadı.

## 8. Gerçekçi MVP efor tahmini ve ana riskler

### Takeaway
Tauri 2 + React + TS ile, kullanıcının tarif ettiği 3 sütunlu MVP (proje listesi, proje detayı, bugün paneli; markdown dosya I/O ve izleme; feature toggle'ları; koyu tema), AI destekli tek bir geliştirici için kabaca 2–4 haftalık yarı zamanlı iş görünüyor. Git sync ve AI özeti her biri 2–5 gün ekler, Android ise ayrı ve belirsiz bir iş kalemi. Bu bir tahmin; doğrudan kaynağı yok.

### Cited Findings
- Kanri gibi olgun bir Tauri görev uygulaması 2.213 commit ve 122 açık issue'ya ulaşmış durumda. "Basit" görev uygulamaları zamanla büyüyor, bakım yükü gerçek — [Kanri GitHub](https://github.com/kanriapp/kanri)
- Opensidian benzer bir yığınla (Tauri 2 + React + md vault + AI) 19 commit'te çalışır bir uygulamaya ulaşmış; küçük kapsamlı bir uygulamanın hızlı yapılabildiğine işaret ediyor — [Opensidian GitHub](https://github.com/markusbegerow/opensidian)
- Tauri sık güncelleniyor (2.12 Eylül, 2.13 Aralık 2026), plugin'ler Rust 1.94+ istiyor, v3 alpha sürüyor. Bunlar bakım yükünün kaynakları — [Tauri Blog](https://v2.tauri.app/blog/), [FS plugin](https://v2.tauri.app/plugin/file-system/), [GitHub Releases](https://github.com/tauri-apps/tauri/releases)
- Release/imzalama tuzakları gerçek: updater'da anahtar uyuşmazlığı, imzasız macOS uygulamasının Gatekeeper tarafından karantinaya alınması, production'da beyaz ekran — [dev.to](https://dev.to/leo_zhang_0141218398e1788/fixing-the-tauri-v2-white-screen-in-production-and-the-6-release-bugs-right-behind-it-16jk)

### Inferences
Kaba MVP iş kırılımı (doğrulanmamış tahmin):
| İş kalemi | Süre |
|---|---|
| Scaffold + tema + 3 sütun layout | 1–2 gün |
| Markdown şema + parser/serializer + testler | 3–5 gün |
| Dosya izleme + çakışma tespiti | 1–2 gün |
| Bugün paneli ve erteleme mantığı | 1–2 gün |
| Feature flag/ayarlar | 1 gün |
| Paketleme (NSIS + portable zip, Linux AppImage/deb, macOS dmg) + CI | 1–3 gün |

Ana riskler:
- **Markdown round-trip sadakati:** Kullanıcı aynı dosyayı Obsidian'da elle düzenlediğinde biçim bozulması ya da veri kaybı. Önlem: satır bazlı düzenleme ve golden-file testleri.
- **Dosya çakışması:** Obsidian ile uygulama aynı dosyaya eşzamanlı yazarsa ya da Git/Syncthing sync sırasında çakışma çıkarsa. Önlem: mtime/hash kontrolü, atomic write (Opensidian bunu yapıyor), dış değişiklikte yeniden yükleme.
- **Kapsam kayması:** "Basit" uygulamanın Kanri gibi büyümesi. Önlem: feature-flag disiplini.
- **Framework bakımı:** Tauri 2→3 geçişi, Rust toolchain güncellemeleri.
- **Android:** Tauri mobilde vault klasörüne erişim kısıtlı. Android büyük olasılıkla ayrı bir çözüm ister (örn. Obsidian mobil + aynı markdown formatı).
- Sıfırdan yazmanın en büyük avantajı: tam olarak istenen 3 sütunlu UI'ya sahip olmak ve gereksiz kod taşımamak. Fork, ancak hedefe çok yakın bir uygulama varsa avantajlı; araştırmada böyle bir Tauri uygulaması bulunamadı.

### Gaps
- Tauri ile solo/AI destekli MVP süresine dair ölçülmüş bir deneyim raporu bulunamadı; tahminler çıkarım.
- Obsidian + harici uygulama eşzamanlı yazma çakışmalarına dair somut raporlar araştırılmadı.
