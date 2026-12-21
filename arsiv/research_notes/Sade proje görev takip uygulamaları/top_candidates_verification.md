# Önde gelen adaylar: eksik bilgi doğrulaması (Aralık 2026)

Doğrulama tarihi: 2026-12-21. Ekran görüntüsü URL'lerinin hepsi `curl -L` ile HTTP 200 ve image/* içerik tipiyle kontrol edildi (aşağıda "✅ 200" diye işaretli). [V] = kaynakla doğrulandı, [U] = doğrulanamadı.

## 1. Super Productivity: depolama, hiyerarşi, özellik kapatma, notlar, tema

### Takeaway
Electron tabanlı, MIT lisanslı ve aktif geliştiriliyor (v20.4.0, 18 Aralık 2026). Veriyi IndexedDB'de tutuyor, Markdown kullanmıyor; yedekler JSON. Gereksiz özellikleri kapatma desteği en güçlü aday bu: Settings → General → App Features ekranında 12 anahtar var. Projelerde not, backlog ve alt görev var. "Section" ifadesi dokümanda bir kez geçiyor ama nasıl çalıştığı belgelenmemiş.

### Cited Findings
- [V] GitHub: https://github.com/super-productivity/super-productivity · Site: https://super-productivity.com. MIT lisanslı, "free and open source since 2017". — [README](https://raw.githubusercontent.com/super-productivity/super-productivity/master/README.md)
- [V] Platformlar: Linux, macOS, Windows, Android (Play, F-Droid, Obtainium), iOS ve web. Senkronizasyon seçenekleri: SuperSync (E2E şifreli, self-host edilebilir), Dropbox, WebDAV. — [README](https://raw.githubusercontent.com/super-productivity/super-productivity/master/README.md)
- [V] Son sürüm v20.4.0 (18 Aralık 2026), bir önceki v20.3.2 (6 Aralık 2026). Windows varlıkları: `Super-Productivity-Setup.exe`, `-x64.exe`, `-arm64.exe`. Linux için `.deb` var. Sayfada portable, MSI ya da macOS DMG görünmedi; sayfa kısmen okundu (25 varlığın yaklaşık 15'i görüldü). — [Releases](https://github.com/super-productivity/super-productivity/releases)
- [V] Depolama: masaüstünde Electron'un yönettiği IndexedDB ve localStorage. Ana veritabanları `SUP_OPS` (operation-log) ve `sup-sync`. Konum Windows'ta `%APPDATA%\superProductivity`. Doküman bu dosyalara elle dokunulmamasını söylüyor ("do not move or edit these files manually"). Otomatik yedekler `backups/YYYY-MM-DD_HHmmss.json` adıyla, düz JSON olarak tutuluyor. — [User Data docs](https://super-productivity.com/docs/reference/user-data/)
- [V] Özellik kapatma: Settings → General → App Features altında Planner, Schedule, Views, Habits, Time tracking, Focus mode, Finish day, Issues panel, Project notes, Sync button, Search ve Donate page kapatılabiliyor. Yan menüde sağ tık → "Disable feature" de aynı işi görüyor. — [Turn off features docs](https://super-productivity.com/docs/how-to/turn-off-features-you-do-not-need/)
- [V] Proje notları: "Each project can have its own notes, separate from task notes". Projelerin ayrı bir backlog listesi var, alt görevler ebeveyn görevle birlikte taşınıyor. Board, proje içinde değil, projeler arası ayrı bir görünüm. — [Project View docs](https://super-productivity.com/docs/explanation/project-view/)
- [V/kısmi] Bölümler: dokümanda yalnızca görevleri "into a section or the project root" bırakma ifadesi var. Bölümün nasıl oluşturulduğu ya da adlandırıldığı anlatılmıyor. — [Project View docs](https://super-productivity.com/docs/explanation/project-view/)
- [V] Tema: Arc, Dracula ve Velvet temaları modu koyuya zorluyor, diğer temalar o anki modu izliyor. Settings → General → Theme altından özel `.css` tema yüklenebiliyor. — [Theming docs](https://super-productivity.com/docs/reference/theming/)
- [V] Ekran görüntüleri:
  - https://raw.githubusercontent.com/super-productivity/super-productivity/master/docs/screens/banner.png ✅ 200
  - https://raw.githubusercontent.com/super-productivity/super-productivity/master/docs/screens/reel.gif ✅ 200 (animasyon)

### Inferences
- Proje > Bölüm > Görev yapısı ancak "Proje > ebeveyn görev > alt görev" ile kurulabiliyor. Bölümler yarım yamalak var gibi görünüyor ama belgelenmemiş.
- Markdown dosyası olmadığı için Obsidian benzeri bir iş akışı mümkün değil. Git senkronizasyonu doğrudan yok; JSON yedek ya da WebDAV ile dolaylı olarak yapılabilir.
- Uygulama özellik bakımından zengin, ama App Features anahtarları "sadelik" isteğini büyük ölçüde karşılıyor.

### Gaps
- [U] Uygulama içinde Dark/Light/System seçicisinin kesin konumu ve adı; dokümandaki seçici docs sitesine ait olabilir.
- [U] Portable Windows EXE ve macOS DMG var mı? Releases sayfası tam okunamadı.
- [U] GitHub yıldız sayısı bu turda alınmadı.

## 2. Mindwtr: yıldız, sürüm, depolama, platformlar, AI, yapı

### Takeaway
AGPL-3.0 lisanslı, Tauri + React + TypeScript ile yazılmış ve çok aktif (v1.4.0, 13 Aralık 2026; 12 binden fazla commit). Windows EXE, portable ZIP, DMG, AppImage, DEB ve Android APK sunuyor. Veri SQLite'ta, senkronizasyon ve yedek için `data.json` kullanılıyor; Markdown yok. AI isteğe bağlı ve varsayılan olarak kapalı. Özel OpenAI-uyumlu base URL ile Ollama ve LM Studio açıkça destekleniyor, AI değişiklikleri onay olmadan uygulamıyor. GTD odaklı (Inbox, Areas, Projects, Focus), dolayısıyla kullanıcının istediğinden daha "metodolojik".

### Cited Findings
- [V] GitHub: https://github.com/dongdongbh/Mindwtr · Site: https://mindwtr.app · Dokümanlar: https://mindwtr-docs.pages.dev (bu turda ECONNRESET verdi) · Wiki aynası: https://sourceforge.net/p/mindwtr/wiki/
- [V] Yaklaşık 2.6k yıldız, 186 fork, AGPL-3.0, 12,089 commit. — [GitHub repo](https://github.com/dongdongbh/Mindwtr)
- [V] Teknoloji: Bun monorepo, ortak TypeScript çekirdek (`packages/core`). Masaüstü Tauri + React. iOS Swift/SwiftUI, Android Kotlin/Jetpack Compose. Eski React Native uygulaması donduruldu. — [GitHub repo](https://github.com/dongdongbh/Mindwtr)
- [V] Sürümler: v1.4.0 "Latest" 13 Aralık 2026; v1.4.1-rc.1 ön sürüm 20 Aralık 2026; v1.4.0-rc.2 9 Aralık 2026. v1.4.0 varlıkları: `mindwtr_1.4.0_x64-setup.exe`, `mindwtr_1.4.0_windows_x64_portable.zip`, `mindwtr_1.4.0_aarch64.dmg`, `Mindwtr-1.4.0-x86_64.AppImage`, `mindwtr_1.4.0_amd64.deb`, `mindwtr-1.4.0.apk`, `mindwtr-1.4.0-foss.apk`. MSI listelenmemiş. — [Releases](https://github.com/dongdongbh/Mindwtr/releases)
- [V] Dağıtım kanalları: Microsoft Store, Winget, Chocolatey, Scoop, Mac App Store, Homebrew, Flathub, Snap, AUR, APT/RPM, F-Droid, IzzyOnDroid, Google Play, App Store. — [README](https://raw.githubusercontent.com/dongdongbh/Mindwtr/main/README.md)
- [V] Depolama: tüm veri cihazda tutuluyor. Linux'ta konum `~/.local/share/mindwtr/data.json`, Windows'ta `%APPDATA%/mindwtr/`. FAQ'ta "local-first SQLite data model" ifadesi geçiyor. — [Mindwtr FAQ wiki](https://sourceforge.net/p/mindwtr/wiki/FAQ)
- [V/ikincil] Arama özetine göre SQLite (`mindwtr.db`) masaüstünde birincil depo, JSON anlık görüntüsü ise sync ve yedek için kullanılıyor. Kaynaklar: resmi [database schema](https://mindwtr-docs.pages.dev/developers/database-schema) sayfası (doğrudan açılamadı) ve [DeepWiki](https://deepwiki.com/dongdongbh/Mindwtr) (üçüncü taraf).
- [V] Sync isteğe bağlı: iCloud, Dropbox, paylaşılan klasör, WebDAV ya da kendi sunucun. Uygulama çevrimdışı çalışıyor ("Works offline"). — [README](https://raw.githubusercontent.com/dongdongbh/Mindwtr/main/README.md), [mindwtr.app](https://mindwtr.app/)
- [V] AI: "off by default", BYOK, anahtar yalnızca yerelde saklanıyor. Desteklenen sağlayıcılar OpenAI, Gemini ve Anthropic. Settings → AI assistant'ta OpenAI-uyumlu özel base URL tanımlanabiliyor: Ollama `http://localhost:11434/v1`, LM Studio `http://localhost:1234/v1`, LocalAI/vLLM `http://localhost:8080/v1`. Doküman "Copilot never applies changes without your approval" diyor; görev parçalama (breakdown) için de "You choose what to apply". — [AI Assistant wiki](https://sourceforge.net/p/mindwtr/wiki/AI%20Assistant/)
- [V] Yapı: Next Actions, Projects ve Areas ("Areas group related projects"). Sayfadaki mobil ekran görüntüsünün alt metni "a project with sections" diyor. — [FAQ](https://sourceforge.net/p/mindwtr/wiki/FAQ), [mindwtr.app](https://mindwtr.app/)
- [V] Sadeleştirme: "progressive disclosure", isteğe bağlı alanlar varsayılan olarak gizli. Settings → GTD → Task Editor Layout'tan açılıyor. Tema seçenekleri Light, Dark ve System. — [FAQ](https://sourceforge.net/p/mindwtr/wiki/FAQ)
- [V] Focus görünümü "today's schedule and your next actions in one view". Ayrıca Inbox, Waiting For, Someday/Maybe ve haftalık gözden geçirme var. — [README](https://raw.githubusercontent.com/dongdongbh/Mindwtr/main/README.md)
- [V] Ekran görüntüleri:
  - https://mindwtr.app/assets/screenshots/landing_image.png ✅ 200
  - https://mindwtr.app/assets/screenshots/showcase-dark.webp ✅ 200 (Focus görünümü, koyu mod)
  - https://mindwtr.app/assets/screenshots/showcase-board.webp ✅ 200
  - https://mindwtr.app/assets/screenshots/showcase-calendar-plan.webp, https://mindwtr.app/assets/screenshots/showcase-mobile.webp (sayfada listeleniyor, HEAD ile kontrol edilmedi)

### Inferences
- Kullanıcının AI gereksinimine (Ollama, LM Studio, OpenAI-uyumlu uç nokta, onaysız değişiklik yok) en iyi uyan aday bu. Tauri + React + TS yığını da kullanıcının sıfırdan geliştirme planıyla birebir aynı, bu da fork etmeyi cazip kılıyor.
- Eksikler: Markdown/Obsidian tarzı dosya yok (SQLite + JSON). GTD kavramları (contexts, waiting, someday) "sadelik" isteğine ters düşebilir. Monorepo büyük (12 binden fazla commit, birden çok native mobil uygulama), bu da fork bakımını zorlaştırır.

### Gaps
- [U] Proje içindeki "sections" özelliği metin olarak belgelenmiş değil; yalnızca ekran görüntüsü alt metninde geçiyor.
- [U] AI'ı salt-okunur moda kilitleme seçeneği var mı? Mevcut tasarım öneri + onay şeklinde.
- [U] Gömülü MCP ya da API'nin varsayılan olarak açık olup olmadığı.

## 3. SilverBullet Desktop: çevrimdışı, sunucu, teknoloji, Windows, görev sorguları

### Takeaway
Çekirdek SilverBullet MIT lisanslı (6.9k yıldız). Notlar düz Markdown klasöründe duruyor. Masaüstü sürümü ayrı bir sunucu gerektirmeden yerel klasörle çalışıyor, ama bu sürüm ticari bir ürün: kişisel kullanım ve eğitim için ücretsiz, iş kullanımı "Pro" ile kişi başı yıllık 50 $. Masaüstü sürümünün açık kaynak olup olmadığı belirtilmemiş. Görevler Markdown checkbox, "bugünün görevleri" sayfası Space Lua sorgularıyla kurulabiliyor, ancak sorgu sözdizimi sürümler arasında değişmiş.

### Cited Findings
- [V] GitHub: https://github.com/silverbulletmd/silverbullet · Site: https://silverbullet.md · Dokümanlar: https://docs.silverbullet.md
- [V] Çekirdek MIT lisanslı ("Copyright 2022, Zef Hemel"), yaklaşık 6.9k yıldız. İstemci TypeScript + CodeMirror 6 + Preact, sunucu Rust, eklentiler Space Lua ile. — [GitHub](https://github.com/silverbulletmd/silverbullet), [LICENSE](https://raw.githubusercontent.com/silverbulletmd/silverbullet/main/LICENSE.md)
- [V] Notlar "a folder of markdown files under your control". — [silverbullet.md](https://silverbullet.md/)
- [V] Masaüstü sürümü macOS, Windows ve Linux'ta çalışıyor, her alanı bilgisayardaki bir klasörde tutuyor. Doküman "Desktop does not need an external Server" diyor; sunucuyla senkronizasyon isteğe bağlı. — [Features/Desktop](https://docs.silverbullet.md/Features/Desktop)
- [V] Kurulum: macOS için disk image, Windows için "installer" (dosya türü belirtilmemiş), Linux için "an AppImage or Flatpak". "Open space"/"New space" komutları yerel klasör açıyor, yalnızca "Join Space" sunucuya bağlanıyor. Uygulama kendini otomatik güncelliyor. — [Desktop Install](https://docs.silverbullet.md/Administration/Desktop/Install)
- [V] Fiyat: "Using it at work requires Pro, at $50 per user per year"; kişisel kullanım ve eğitim ücretsiz. Yerel klasörlerle "online or off" çalışıyor. — [silverbullet.md/desktop](https://silverbullet.md/desktop)
- [V] Masaüstü sürümü önce "SilverBullet+" adıyla 15 Mayıs 2026'da duyuruldu. Duyuruda "I decided to make SilverBullet+ a commercial product" ve "No server to install" ifadeleri geçiyor; mobil uygulama henüz aktif geliştirilmiyor. — [Community announcement](https://community.silverbullet.md/t/silverbullet-release/4142)
- [V/topluluk] Görev sorgusu örnekleri: `task where deadline <= "{{today}}" and not done` ([forum](https://community.silverbullet.md/t/query-tasks-by-deadline/747)); tüm görevler için `from index.tag "task"`, buna `where not done` eklenerek açık görevler süzülüyor ([forum](https://community.silverbullet.md/t/how-can-i-gather-all-open-tasks/2511)). Lua'da tarih karşılaştırması 2.x'te tırnak gerektiriyor ([forum](https://community.silverbullet.md/t/date-manipulation-problems/2389)).
- [V] Ekran görüntüleri:
  - https://silverbullet.md/media/stills/home-write.webp ✅ 200
  - https://silverbullet.md/media/stills/malleable-query.webp ✅ 200 (sorgu görünümü)
  - https://silverbullet.md/media/stills/tour-personal-home.webp ✅ 200

### Inferences
- Markdown ve "sunucusuz yerel" gereksinimlerini karşılıyor. Ancak "ücretsiz ve açık kaynak" kriterine masaüstü sürümü için tam uymuyor: kişisel kullanım ücretsiz, kaynak kodun açıklığı belirsiz.
- Gerçek bir görev yöneticisi değil, programlanabilir bir wiki. "Today" ekranı ve proje hiyerarşisi kullanıcının kendi sorgu ve şablonlarıyla kurulmalı, bu da sadelik ve hız kriterine ters.

### Gaps
- [U] Masaüstü sürümünün kaynak kodu açık mı ve hangi çatıyla yapılmış (Tauri/Electron)? Hiçbir resmi sayfa belirtmiyor.
- [U] Windows kurulum dosyasının türü (EXE/MSI) ve portable sürüm olup olmadığı.
- [U] Güncel 2.x sürümü için resmi Space Lua "bugünün açık görevleri" sorgu sözdizimi; resmi Tasks dokümanı URL'leri 404 döndü.

## 4. maham: lisans, dosya biçimi, Git, Windows, son commit

### Takeaway
Gereksinimlere kâğıt üzerinde çok iyi uyuyor: MIT lisans, her görev YAML frontmatter'lı bir `.md` dosyası, arka planda Git commit/pull/push, Windows EXE ve portable ZIP, koyu tema. Ancak proje çok yeni ve küçük (3 yıldız, 1 fork). En son commit'ler 9 Aralık 2026 tarihli. Rust/egui ile yazılmış, yani web teknolojisi değil.

### Cited Findings
- [V] GitHub: https://github.com/sikka-software/maham. Ayrı bir resmi site bulunamadı.
- [V] Açıklama: "A local-first Markdown task manager for the desktop and the browser. Like Obsidian but for tasks." 3 yıldız, 1 fork, 342 commit. — [GitHub](https://github.com/sikka-software/maham)
- [V] Lisans: MIT ("Copyright (c) 2026 Maham contributors"). — [LICENSE](https://raw.githubusercontent.com/sikka-software/maham/main/LICENSE)
- [V] Dosya biçimi: "Every task is a plain `.md` file with YAML frontmatter". Görevlerde status, priority, due ve tags alanları var. Serbest Markdown notları (checklist dahil) destekleniyor. Organizasyon birimleri Spaces > Folders > Lists. — [GitHub](https://github.com/sikka-software/maham)
- [V] Git: değişiklikleri arka planda commit ediyor, remote tanımlıysa rebase ile pull edip push ediyor. Web sürümü GitHub Git Data API üzerinden yazıyor. — [GitHub](https://github.com/sikka-software/maham)
- [V] Platformlar: Windows için portable `.zip` ve installer `.exe`, macOS için universal `.dmg`, Linux için `.deb` ve `.tar.gz`, ayrıca WebAssembly web sürümü. Repo sayfasında Releases bölümü boş görünüyor ama indirme linkleri `releases/latest`'e gidiyor. — [GitHub](https://github.com/sikka-software/maham)
- [V] Teknoloji: Rust 1.95+, egui/eframe, wgpu, WASM (Trunk). Yanında bir CLI (`maham-cli`) ve bir MCP sunucusu (`maham-mcp`) var. — [GitHub](https://github.com/sikka-software/maham)
- [V] Son commit'ler 9 Aralık 2026 tarihli, örneğin "feat: add task clipboard, group reorder, and goal progress chart". Commit sayfasının ilk sayfası 8–9 Aralık 2026 aralığını kapsıyor. — [Commits](https://github.com/sikka-software/maham/commits/main)
- [V] Ekran görüntüleri:
  - https://raw.githubusercontent.com/sikka-software/maham/main/docs/screenshot-dark.png ✅ 200
  - https://raw.githubusercontent.com/sikka-software/maham/main/docs/screenshot-light.png ✅ 200
  - https://raw.githubusercontent.com/sikka-software/maham/main/docs/screenshot-board.png ✅ 200

### Inferences
- Gereksinim uyumu yüksek (Markdown, Git, EXE, MIT), ama olgunluk ve topluluk riski çok yüksek: tek bir şirkete ait, 3 yıldızlı ve yoğun bir commit patlamasıyla kısa sürede oluşmuş bir proje.
- Rust/egui ile yazıldığı için React/TS bilen biri için fork etmek zor. Dosya biçimi ise kendi yazılacak bir uygulama için iyi bir referans olabilir.

### Gaps
- [U] "Today" görünümü var mı? README'de geçmiyor.
- [U] Gerçek release varlıkları ve tarihleri; Releases sayfası boş görünüyor.
- [U] İlk commit tarihi, yani projenin yaşı.
- [U] Android desteği; belirtilmemiş, yalnızca WASM web sürümü var.

## 5. Logseq OG (dosya tabanlı) ve "today journal" görev akışı

### Takeaway
Logseq ikiye ayrıldı. Ana `logseq/logseq` 2.0 ile birlikte SQLite tabanlı DB sürümüne geçti (beta). Markdown dosya tabanlı sürüm artık ayrı bir repoda, `logseq/og` adıyla "Logseq OG" olarak sürdürülüyor: 1.0.0 (15 Nisan 2026, "Beta Testing" etiketli), nightly 23 Kasım 2026. Bu sürüm yalnızca bakım alıyor (güvenlik ve Electron güncellemeleri), yeni özellik eklenmiyor. Bugünün journal sayfasında yerleşik bir "Scheduled & Deadline" bölümü var ve `config.edn` içindeki `:default-queries` ile özelleştirilebiliyor.

### Cited Findings
- [V] Logseq OG GitHub: https://github.com/logseq/og. AGPL-3.0, 382 yıldız, 78 fork, 12,872 commit. Repo "Logseq OG (this repo) maintains the prior file-based approach" ve "As of 2.0, logseq/logseq has switched from using markdown files on disk to using a graph database" diyor. — [GitHub logseq/og](https://github.com/logseq/og)
- [V] Sürümler: 1.0.0 "Desktop/Android APP 1.0.0 (Beta Testing)" 15 Nisan 2026, Latest olarak işaretli. Nightly 20261123 (ön sürüm). Windows `Logseq-OG-win-x64-1.0.0.exe`, macOS arm64/x64 `.dmg`, Linux `.AppImage` ve `.zip`. — [logseq/og releases](https://github.com/logseq/og/releases)
- [V] Ana repo: https://github.com/logseq/logseq. 46k yıldız, AGPL-3.0. "The DB version is in beta status… data loss is possible." — [GitHub logseq](https://github.com/logseq/logseq). Site: https://logseq.com
- [V/ikincil] OG yalnızca güvenlik yamaları, Electron ve bağımlılık güncellemeleri alacak, yeni özellik gelmeyecek. Zorunlu geçiş yok, iki uygulama yan yana kurulabiliyor. — [Logseq split announcement (logseq.io)](https://logseq.io/p/e3YDyX5AYr), [Kompozy](https://kompozy.io/news/logseq-2-0-db-version-beta)
- [V/topluluk] Bugünün journal sayfasında yerleşik "Scheduled & Deadline" bölümü var. `:scheduled/future-days` kaç gün ilerisinin gösterileceğini belirliyor, `:feature/disable-scheduled-and-deadline-query?` bölümü kapatıyor. `:default-queries {:journals [...]}` ile eklenen sorgular yalnızca bugünün journal sayfasında görünüyor. — [Logseq forum](https://discuss.logseq.com/t/simplify-default-journal-queries/10579), [forum](https://discuss.logseq.com/t/configurable-display-of-overdue-tasks-in-daily-journal/23387)
- [V/topluluk] Bilinen tuhaflık: saat girilmeden yalnızca tarih verilen görevler varsayılan sorguda bugün için görünmeyebiliyor. — [forum](https://discuss.logseq.com/t/simplify-default-journal-queries/10579)
- [V] Ekran görüntüleri (ana repo README'sinden):
  - https://user-images.githubusercontent.com/25513724/220608753-f33db466-af72-4611-b603-411440c15ed0.png ✅ 200
  - https://user-images.githubusercontent.com/25513724/221387376-4dc419c2-0d0a-460c-a920-2d211e78b456.gif ✅ 200 (demo)

### Inferences
- Logseq OG Markdown + Git (git auto-commit) + EXE + Android ihtiyaçlarını karşılıyor. Ama outliner yapısı "proje > alt başlık > görev" kurgusuna dolaylı olarak uyuyor ve OG'nin geleceği belirsiz (yalnızca bakım, 1.0.0 hâlâ "beta" etiketli).
- DB sürümü artık Markdown'ı yalnızca okuma amaçlı bir "mirror" olarak yazıyor ([forum changelog](https://discuss.logseq.com/t/logseq-db-changelog/30013/37)). Bu yüzden Obsidian benzeri dosya isteği için DB sürümü uygun değil.

### Gaps
- [U] logseq/og son commit tarihi; repo sayfasında görünmedi.
- [U] Resmi logseq.com indirme sayfasında OG'ye doğrudan link olup olmadığı; yalnızca üçüncü taraf bir sayfa öyle olduğunu söylüyor ([smartremotegigs](https://smartremotegigs.com/software/logseq/)).
- [U] OG'ye özgü (DB sürümü olmayan) bir ekran görüntüsü URL'si bulunamadı. Yukarıdaki görseller 2023 tarihli ana README'den ve dosya tabanlı döneme ait.

## 6. Obsidian + Tasks eklentisi: lisans ve ekran görüntüsü

### Takeaway
Obsidian her türlü kullanım için ücretsiz (Şubat 2025'ten beri iş kullanımı da dahil; ticari lisans isteğe bağlı), ama kapalı kaynak/tescilli. Tasks eklentisi MIT lisanslı açık kaynak ve `due before tomorrow` gibi sorgularla "bugün" listesi oluşturabiliyor.

### Cited Findings
- [V] Obsidian lisans sayfası her türlü kullanımın (kişisel, ticari, kâr amacı gütmeyen) ücretsiz olduğunu söylüyor. Şirket, uygulama kodu dahil içerikler üzerindeki hakları saklı tutuyor, yani tescilli bir model. — [obsidian.md/license](https://www.obsidian.md/license)
- [V] Ticari lisans Şubat 2025'te isteğe bağlı hale geldi. — [Obsidian blog: free for work](https://obsidian.md/blog/free-for-work/), [AlternativeTo](https://alternativeto.net/news/2025/2/obsidian-is-now-free-for-work-purposes-making-the-commercial-license-optional)
- [V] Sync ve Publish ücretli eklenti hizmetler. — [obsidian.md/license](https://www.obsidian.md/license)
- [V] Tasks eklentisi: https://github.com/obsidian-tasks-group/obsidian-tasks. MIT lisanslı ("Copyright (c) 2021 Clare Macrae, Ilyas Landikov and Martin Schenck"). Due (📅), scheduled (⏳) ve tekrarlayan görevleri destekliyor. Örnek sorgu `due before tomorrow`, yani bugün ve öncesi. — [README](https://raw.githubusercontent.com/obsidian-tasks-group/obsidian-tasks/main/README.md), [LICENSE](https://raw.githubusercontent.com/obsidian-tasks-group/obsidian-tasks/main/LICENSE). Dokümanlar: https://publish.obsidian.md/tasks/
- [V] Ekran görüntüleri:
  - https://github.com/obsidian-tasks-group/obsidian-tasks/raw/main/docs/images/tasks_queries.png ✅ 200 (sorgu görünümü)
  - https://raw.githubusercontent.com/obsidian-tasks-group/obsidian-tasks/main/docs/images/tasks_queries.png ✅ 200 (aynı dosyanın raw adresi)
  - https://github.com/obsidian-tasks-group/obsidian-tasks/raw/main/docs/images/acme.png ✅ 200

### Inferences
- "Ücretsiz ve açık kaynak" kriterini Obsidian karşılamıyor (kapalı kaynak). Buna karşılık Markdown, çevrimdışı çalışma, EXE, Android ve topluluk eklentileriyle Git/AI desteği açısından en olgun ekosistem. Eklentiler eklendikçe sadelikten uzaklaşma riski var.

### Gaps
- [U] Lisans koşullarının Aralık 2026 itibarıyla değişmediği; bulunan en yeni resmi duyuru Şubat 2025 tarihli, lisans sayfası güncel görünüyor ama sayfada tarih yok.
- [U] Obsidian Tasks son sürüm tarihi bu turda kontrol edilmedi.
