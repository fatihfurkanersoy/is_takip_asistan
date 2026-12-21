# İzlek'i hazır bulamazsın, Tauri ile kur

Araştırılan açık kaynak uygulamalardan hiçbiri hedef ekranı (İzlek) tek başına karşılamıyor. Kâğıt üzerindeki en iyi aday **Super Productivity**: MIT lisanslı, Windows'ta setup ve portable EXE sunuyor, 12 özelliği tek tek kapatmaya izin veriyor ve temel gereksinimlerin **%86'sını** karşılıyor. Ne var ki veriyi Markdown'da değil IndexedDB'de tutuyor ve Git ile senkronize olmuyor. **Mindwtr** (Tauri + React + TS, AGPL) yerel AI desteğinde en güçlü aday ama verisi SQLite'ta ve GTD yöntemini dayatıyor. Markdown'da en iddialı olan **maham** ise 3 yıldızlı, Rust/egui ile yazılmış çok genç bir proje. **Logseq OG** ve **SilverBullet** Markdown tarafını karşılıyor; ancak OG yalnızca bakım alıyor, SilverBullet Desktop ise ticari bir ürün ve görev takip aracı değil, programlanabilir bir wiki. **Obsidian** ücretsiz ama kapalı kaynak, bu yüzden elendi. Hedef ekranın iki ayırt edici öğesini (erteleme sayacıyla "Ertelenen kritik işler" paneli ve proje içi "Yerel AI özeti" kartı) **hiçbir aday yerleşik olarak sunmuyor**. Fork için uygun bir temel de yok: adaylar ya yığın olarak uyumsuz (Angular/Electron, Rust/egui, Clojure) ya da Markdown'a geçmek için veri katmanının baştan yazılması gerekiyor. Önerim **Tauri 2 + React + TS ile sıfırdan geliştirmek**. Opensidian, Taskmate ve maham fork edilmeyecek, referans kod olarak okunacak. Kod yazılana kadar ara çözüm olarak özellikleri kapatılmış bir Super Productivity kullanılabilir.

## Beş aday öne çıkıyor, her birinin farklı bir ölümcül eksiği var

Ön elemeden sonra beş aday kaldı. Super Productivity (SP) olgun bir görev yöneticisi. Mindwtr yığın ve AI desteği bakımından en yakın aday. maham "görevler için Obsidian" fikrine en çok yaklaşan proje. Logseq OG ile SilverBullet Desktop ise Markdown tabanlı not uygulamaları. Aşağıdaki künye kullanıcının istediği sekiz maddeyi (1–8) tek tabloda topluyor.

| Madde | Super Productivity | Mindwtr | maham | Logseq OG | SilverBullet Desktop |
|---|---|---|---|---|---|
| **1. GitHub / site** | [GitHub](https://github.com/super-productivity/super-productivity) · [super-productivity.com](https://super-productivity.com) | [GitHub](https://github.com/dongdongbh/Mindwtr) · [mindwtr.app](https://mindwtr.app/) | [GitHub](https://github.com/sikka-software/maham) · resmi site yok | [GitHub logseq/og](https://github.com/logseq/og) · [logseq.com](https://logseq.com) | [GitHub](https://github.com/silverbulletmd/silverbullet) · [silverbullet.md](https://silverbullet.md) |
| **3. Lisans** | MIT | AGPL-3.0 | MIT | AGPL-3.0 | Çekirdek MIT; Desktop ticari ürün, kişisel kullanım ücretsiz, iş kullanımı 50 $/kişi/yıl |
| **4a. Teknoloji** | Electron + TypeScript | Tauri + React + TS (Bun monorepo), Android Kotlin | Rust + egui/eframe, WASM web | Clojure(Script), Electron | TS + CodeMirror 6 + Preact, Rust sunucu, Space Lua |
| **4b. Veri** | IndexedDB (`%APPDATA%\superProductivity`), JSON yedek | SQLite + `data.json` (sync/yedek) | Görev başına `.md` + YAML frontmatter | Düz Markdown dosyaları | Düz Markdown klasörü |
| **5. Son sürüm / aktiflik** | v20.4.0, 18 Ara 2026; 24.8k ⭐ | v1.4.0, 13 Ara 2026; ~2.6k ⭐, 12k+ commit | Son commit 9 Ara 2026; 3 ⭐, 342 commit | 1.0.0 "Beta", 15 Nis 2026; yalnızca bakım; 382 ⭐ | 3.0.1, 26 Kas 2026; ~6.9k ⭐ |
| **6. Temel uyum** | **%86** | **%77** | **%73** | **%77** | **%68** |
| **7. Kritik eksik** | Markdown yok, Git sync yok | Markdown yok, GTD karmaşası | Bugün ekranı belirsiz, olgunluk yok, Android yok | Geleceği belirsiz, outliner mantığı | Görev aracı değil, sorgu yazmak gerekir, OSS durumu belirsiz |
| **8. Fork uygunluğu** | ⚠️ MIT ama çok büyük | ⚠️ Yığın aynı ama dev monorepo, AGPL, veri katmanı değişmeli | ⚠️ MIT ve küçük ama Rust/egui | ❌ Clojure, AGPL, bakım modunda | ⚠️ Fork yerine plug ile genişletme (doğrulanmadı) |

**Super Productivity**, "sadelik" isteğini kapatma anahtarlarıyla karşılayan tek olgun uygulama. Settings → General → App Features altında Planner, Schedule, Views, Habits, Time tracking, Focus mode, Finish day, Issues panel, Project notes, Sync button, Search ve Donate page **tek tek kapatılabiliyor** ([SP docs](https://super-productivity.com/docs/how-to/turn-off-features-you-do-not-need/)). Her projenin görev notlarından ayrı kendi notları ve backlog'u var. Ancak dokümanda "section" kavramı yalnızca bir cümlede geçiyor ve nasıl oluşturulduğu anlatılmıyor ([Project View](https://super-productivity.com/docs/explanation/project-view/)). Bu yüzden "Proje > Alt başlık > Görev" yapısı pratikte "Proje > ebeveyn görev > alt görev" olarak kurulabiliyor. Veri, Electron'un yönettiği IndexedDB'de duruyor ve doküman bu dosyalara elle dokunulmamasını söylüyor ([User Data](https://super-productivity.com/docs/reference/user-data/)). Bu da Obsidian tarzı dosya iş akışını tamamen dışarıda bırakıyor. Windows'ta setup ve **portable `superProductivity.exe`** (x64/arm64) dağıtılıyor ([Downloads](https://super-productivity.com/docs/how-to/downloads-and-install/)). Arc, Dracula ve Velvet temaları koyu modu zorunlu kılıyor; özel `.css` tema da yüklenebiliyor ([Theming](https://super-productivity.com/docs/reference/theming/)).

**Mindwtr** kullanıcının planladığı yığınla birebir aynı: masaüstü Tauri + React, çekirdek ortak TypeScript ([GitHub](https://github.com/dongdongbh/Mindwtr)). v1.4.0 sürümünde `x64-setup.exe`, `windows_x64_portable.zip`, DMG, AppImage, DEB ve APK varlıkları var ([Releases](https://github.com/dongdongbh/Mindwtr/releases)). Veri cihazda SQLite'ta, sync ve yedek için `data.json` kullanılıyor ([FAQ](https://sourceforge.net/p/mindwtr/wiki/FAQ)). Arayüz "progressive disclosure" ile isteğe bağlı alanları varsayılan olarak gizliyor. Focus görünümü bugünün planını ve sıradaki işleri tek ekranda gösteriyor. Fakat Inbox, Waiting For, Someday/Maybe ve haftalık gözden geçirme gibi **GTD kavramları sadelik isteğine ters düşüyor** ([README](https://raw.githubusercontent.com/dongdongbh/Mindwtr/main/README.md)).

**maham** "Like Obsidian but for tasks" diye tanıtılıyor. Her görev YAML frontmatter'lı (status, priority, due, tags) bir `.md` dosyası. Hiyerarşi Spaces > Folders > Lists. Değişiklikleri arka planda Git'e commit ediyor, remote tanımlıysa `pull --rebase` ve push yapıyor ([GitHub](https://github.com/sikka-software/maham)). Gereksinim listesine kâğıt üzerinde çok iyi uyuyor. Ancak **3 yıldızlı, tek kuruma ait ve Releases bölümü boş görünen** bir proje; README'de Today görünümü geçmiyor.

**Logseq OG**, Logseq'in ana dalı SQLite'a geçtikten sonra dosya tabanlı sürümü sürdüren ayrı repo. AGPL lisanslı, Windows için `Logseq-OG-win-x64-1.0.0.exe` sunuyor ([Releases](https://github.com/logseq/og/releases)). Yalnızca güvenlik ve Electron güncellemeleri alıyor, yeni özellik eklenmiyor ([Logseq duyurusu](https://logseq.io/p/e3YDyX5AYr)). Ana dal (DB sürümü) Markdown'ı artık sadece okunur bir "mirror" olarak yazıyor ve README "data loss is possible" uyarısı taşıyor ([Logseq README](https://raw.githubusercontent.com/logseq/logseq/master/README.md)). Bu yüzden Markdown isteyen biri için yalnızca OG kalıyor. Bugünün journal sayfasındaki yerleşik "Scheduled & Deadline" bölümü `config.edn` ile ayarlanabiliyor ([forum](https://discuss.logseq.com/t/simplify-default-journal-queries/10579)).

**SilverBullet Desktop** yerel bir Markdown klasörüyle sunucusuz çalışıyor ("Desktop does not need an external Server") ([Docs](https://docs.silverbullet.md/Features/Desktop)). Geliştirici duyuruda masaüstü sürümünü **ticari ürün** yapmaya karar verdiğini söylüyor; iş kullanımı Pro lisans gerektiriyor ([duyuru](https://community.silverbullet.md/t/silverbullet-release/4142), [fiyat](https://silverbullet.md/desktop)). Görevler Markdown checkbox'ları. "Bugün" sayfası ise `task where deadline <= ...` tarzı sorgularla elle kurulmalı ve sorgu sözdizimi sürümler arasında değişmiş ([forum](https://community.silverbullet.md/t/query-tasks-by-deadline/747)).

### Arayüz ekran görüntüleri

**Super Productivity**: ![Super Productivity](https://raw.githubusercontent.com/super-productivity/super-productivity/master/docs/screens/banner.png) Animasyon: [reel.gif](https://raw.githubusercontent.com/super-productivity/super-productivity/master/docs/screens/reel.gif)

**Mindwtr**: ![Mindwtr koyu Focus](https://mindwtr.app/assets/screenshots/showcase-dark.webp) Ek görseller: [landing](https://mindwtr.app/assets/screenshots/landing_image.png) · [board](https://mindwtr.app/assets/screenshots/showcase-board.webp) · [takvim](https://mindwtr.app/assets/screenshots/showcase-calendar-plan.webp) · [mobil](https://mindwtr.app/assets/screenshots/showcase-mobile.webp)

**maham**: ![maham koyu](https://raw.githubusercontent.com/sikka-software/maham/main/docs/screenshot-dark.png) Ek görseller: [açık tema](https://raw.githubusercontent.com/sikka-software/maham/main/docs/screenshot-light.png) · [board](https://raw.githubusercontent.com/sikka-software/maham/main/docs/screenshot-board.png)

**Logseq** (2023 tarihli ana README görseli, OG'ye özgü değil): ![Logseq](https://user-images.githubusercontent.com/25513724/220608753-f33db466-af72-4611-b603-411440c15ed0.png) Demo: [GIF](https://user-images.githubusercontent.com/25513724/221387376-4dc419c2-0d0a-460c-a920-2d211e78b456.gif)

**SilverBullet**: ![SilverBullet](https://silverbullet.md/media/stills/home-write.webp) Ek görseller: [sorgu görünümü](https://silverbullet.md/media/stills/malleable-query.webp) · [kişisel ana sayfa](https://silverbullet.md/media/stills/tour-personal-home.webp)

## Super Productivity %86 ile önde ama Markdown satırında sıfır alıyor

**Puanlama yöntemi:** Kullanıcının 11 temel gereksinimi eşit ağırlıkta sayıldı. ✅ = 1, ⚠️ (kısmi) = 0,5, ❌ = 0, ❓ (doğrulanamadı) = 0 puan. Doğrulanamayan özellik bilerek sıfır puan aldı; puanlar bu yüzden alt sınır niteliğinde. "Sadelik" ve "sürdürülebilirlik" öznel olduğu için puana katılmadı, tablonun altında ayrıca gösterildi. Opsiyonel özellikler ayrı bir 4 puanlık skalada değerlendirildi.

| # | Temel gereksinim | Super Productivity | Mindwtr | Logseq OG | maham | SilverBullet Desktop |
|---|---|---|---|---|---|---|
| 1 | Ücretsiz + açık kaynak | ✅ MIT | ✅ AGPL | ✅ AGPL | ✅ MIT | ⚠️ çekirdek MIT, Desktop ticari, kaynağı ❓ |
| 2 | Win 10/11 + Linux + macOS | ✅ | ✅ | ✅ | ✅ | ✅ |
| 3 | Windows'ta doğrudan EXE | ✅ setup + portable | ✅ setup + portable zip | ✅ exe | ⚠️ README'de exe/zip (imzasız), Releases boş | ⚠️ "installer", türü belirsiz |
| 4 | İnternetsiz | ✅ | ✅ | ✅ | ✅ | ✅ |
| 5 | Hesap/sunucu zorunlu değil | ✅ | ✅ | ✅ | ✅ | ✅ |
| 6 | Yerel Markdown dosyaları | ❌ IndexedDB | ❌ SQLite + JSON | ✅ | ✅ | ✅ |
| 7 | Proje > Alt başlık > Görev | ⚠️ alt görevle; section belgesiz | ⚠️ Area > Proje; section ❓ | ⚠️ outliner blokları | ✅ Space > List > Task | ⚠️ başlık + sorgu |
| 8 | Proje bazlı notlar | ✅ | ⚠️ not var, proje düzeyi net değil | ✅ sayfa | ⚠️ serbest .md not | ✅ sayfa |
| 9 | Bugün ana ekranı | ✅ günlük planlayıcı | ✅ Focus | ⚠️ journal + sorgu | ❓ | ⚠️ sorgu yazılmalı |
| 10 | Gereksiz özellikleri kapatma | ✅ 12 anahtar | ⚠️ progressive disclosure | ⚠️ `config.edn` | ❓ | ⚠️ plug'lar |
| 11 | Modern, minimal, koyu tema | ✅ koyu temalar + CSS | ✅ Light/Dark/System | ❓ | ✅ koyu tema | ❓ |
| | **Puan (11 üzerinden)** | **9,5 → %86** | **8,5 → %77** | **8,5 → %77** | **8 → %73** | **7,5 → %68** |
| — | Sadelik (öznel, puansız) | ⚠️ özellik yoğun ama kapatılabiliyor | ⚠️ GTD kavramları | ⚠️ outliner/wiki mantığı | ✅ minimal görünüyor (denenmedi) | ❌ programlanabilir wiki |
| — | Sürdürülebilirlik (puansız) | ✅ 24.8k ⭐, 2017'den beri | ✅ çok aktif | ⚠️ yalnızca bakım, "beta" | ❌ 3 ⭐, çok yeni | ✅ aktif, ama Desktop ticari |

Kaynaklar: [SP README](https://raw.githubusercontent.com/super-productivity/super-productivity/master/README.md), [SP Downloads](https://super-productivity.com/docs/how-to/downloads-and-install/), [Mindwtr FAQ](https://sourceforge.net/p/mindwtr/wiki/FAQ), [Logseq OG](https://github.com/logseq/og), [maham](https://github.com/sikka-software/maham), [SilverBullet Install](https://docs.silverbullet.md/Administration/Desktop/Install).

Opsiyonel özelliklerde tablo tersine dönüyor. Mindwtr Ayarlar → AI assistant ekranında OpenAI uyumlu özel base URL kabul ediyor; Ollama için `http://localhost:11434/v1`, LM Studio için `http://localhost:1234/v1` açıkça belgelenmiş. AI varsayılan olarak kapalı ve **"Copilot never applies changes without your approval"** ([AI wiki](https://sourceforge.net/p/mindwtr/wiki/AI%20Assistant/)). SP, "salt okunur AI" fikrine en yakın mekanizmaya sahip. Yerel MCP uç noktası (`127.0.0.1:3876`) varsayılan olarak kapalı, izinleri tek tek açılıyor ve yalnızca "Read tasks" ile "Also read task notes" açılarak salt okunur kullanılabiliyor. Ancak AI istemcisi uygulamanın içinde değil, LM Studio gibi harici bir araçta çalışıyor ([SP AI docs](https://super-productivity.com/docs/how-to/connect-an-ai-assistant/)). Git senkronizasyonunu yerleşik olarak yalnızca maham yapıyor. Logseq'in dosya grafiği otomatik commit atıyor ama pull/push yapmıyor ([Softpedia changelog](https://www.softpedia.com/progChangelog/Logseq-Changelog-266238.html)).

| Opsiyonel | SP | Mindwtr | Logseq OG | maham | SilverBullet |
|---|---|---|---|---|---|
| Git/GitHub sync | ❌ Dropbox/WebDAV/OneDrive/yerel dosya ([docs](https://super-productivity.com/docs/how-to/choose-sync-backend/)) | ❌ iCloud/Dropbox/klasör/WebDAV | ⚠️ auto-commit, push yok | ✅ commit + pull --rebase + push | ⚠️ topluluk plug'ı ([silverbullet-git](https://github.com/jceb/silverbullet-git)) |
| Android | ✅ Play/F-Droid | ✅ Play/F-Droid/APK | ⚠️ 1.0.0 beta, uygulamada git yok | ❌ yalnızca WASM web | ❌ mobil geliştirilmiyor |
| Ollama/LM Studio/OpenAI uyumlu | ⚠️ yerel MCP, harici istemci | ✅ özel base URL | ⚠️ [ollama-logseq](https://www.github.com/omagdy7/ollama-logseq) eklentisi | ⚠️ MCP sunucusu + CLI | ⚠️ [AI plug](https://ai.silverbullet.md/), geliştirme aşamasında |
| AI yalnızca okusun | ✅ izin anahtarları | ⚠️ öneri + onay, kilit ❓ | ❌ eklenti yazabiliyor | ❓ | ❌ plug yazabiliyor |
| **Puan (4 üzerinden)** | **2,5** | **2,5** | **1,5** | **1,5** | **1** |

### İzlek hedef ekranıyla karşılaştırma

Referans tasarımın altı belirleyici öğesi var: projeye bağlı GitHub reposu ve issue numaraları, proje içinde "Yerel AI özeti" kartı ve önerilen adım, hızlı not girişi, ilerleme sayacıyla (ör. "CAN haberleşmesi 1/3") katlanabilir alt başlıklar, "Bugünün odağı" (ilk 3 görev) ve erteleme sayısını gösteren "Ertelenen kritik işler". Bu öğelerin hiçbiri, hangi aday seçilirse seçilsin hazır gelmiyor.

| İzlek öğesi | SP | Mindwtr | Logseq OG | maham | SilverBullet |
|---|---|---|---|---|---|
| GitHub repo + issue no | ⚠️ issue/PR'ları salt okunur içe aktarıyor ([docs](https://super-productivity.com/docs/reference/issue-integration-comparison/)) | ❓ | ⚠️ elle link | ⚠️ elle link | ⚠️ elle link |
| Proje içi AI özet kartı | ❌ yalnızca harici MCP | ⚠️ AI asistan var, özet kartı ❓ | ⚠️ eklenti | ❌ harici MCP | ⚠️ plug |
| Hızlı proje notu | ✅ proje notları | ⚠️ | ✅ | ⚠️ | ✅ |
| Katlanabilir alt başlık + ilerleme | ⚠️ alt görevler | ❓ sections | ⚠️ outline katlama | ⚠️ listeler | ⚠️ başlıklar |
| Bugünün odağı (ilk 3) | ✅ planlayıcı | ✅ Focus | ⚠️ journal sorgusu | ❓ | ⚠️ sorgu |
| Erteleme sayacı paneli | ❌ (en yakını anti-procrastination özelliği, uyumu doğrulanmadı) | ❌ | ❌ | ❌ | ❌ |

Erteleme sayısını tutan bir uygulama bulunamadı. Obsidian Tasks formatında da böyle bir alan yok; bu bilgi özel bir alanla saklanmak zorunda ([Tasks Emoji Format](https://publish.obsidian.md/tasks/Reference/Task+Formats/Tasks+Emoji+Format)). Kısacası İzlek'in **en kişisel özelliği, hazır ekosistemde hiç karşılığı olmayan özellik**.

## Elenenler: Obsidian kapalı kaynak, diğerleri platform, sunucu ya da karmaşıklık yüzünden

**Obsidian** her türlü kullanım için ücretsiz ve hesap istemiyor. Ancak lisans sayfası şirketin uygulama koduna dair tüm hakları sakladığını açıkça yazıyor, yani **tescilli bir yazılım ve "açık kaynak" şartını karşılamıyor** ([Obsidian lisansı](https://obsidian.md/license)). Ticari lisans Şubat 2025'te isteğe bağlı hale geldi ([Obsidian blog](https://obsidian.md/blog/free-for-work/)). Ekosistem olarak en geniş seçenek bu olurdu: MIT lisanslı Tasks eklentisi (`due before tomorrow` sorgusu) ([Tasks](https://github.com/obsidian-tasks-group/obsidian-tasks)), obsidian-git ve Ollama/LM Studio destekleyen Copilot ([obsidian-copilot](https://github.com/logancyang/obsidian-copilot)) var. Yine de obsidian-git kendi README'sinde mobilde "highly unstable" olduğunu ve SSH desteklemediğini söylüyor ([obsidian-git](https://github.com/vinzent03/obsidian-git)). Pratik bir sonuç çıkıyor: Obsidian'ı uygulama olarak seçmek gerekmiyor, ama **dosya formatını Obsidian Tasks uyumlu tutmak** gelecekte her iki dünyaya da kapı açık bırakıyor.

| Aday | Elenme nedeni | Kaynak |
|---|---|---|
| Kanri | Yalnızca Kanban, tek JSON dosyası, bugün ekranı yok, son release Eylül 2025; Vue/Nuxt; marka ve logo açık değil | [GitHub](https://github.com/kanriapp/kanri) |
| Sleek | todo.txt, düz liste + etiket; hiyerarşi ve Android yok | [GitHub](https://github.com/ransome1/sleek) |
| Planify, Errands | Yalnızca Linux/GNOME | [Planify](https://github.com/alainm23/planify), [Errands](https://github.com/mrvladus/Errands) |
| Vikunja | Sunucu uygulaması; masaüstü sarmalayıcı repo arşivlenmiş | [desktop](https://github.com/go-vikunja/desktop) |
| Focalboard | "currently not maintained", son release Haziran 2024 | [GitHub](https://github.com/mattermost-community/focalboard) |
| AppFlowy | Notion benzeri "AI collaborative workspace" | [GitHub](https://github.com/AppFlowy-IO/AppFlowy) |
| Joplin, Trilium, Zettlr, Tangent | Not uygulamaları; görev/bugün katmanı yok | [Joplin](https://github.com/laurent22/joplin), [Trilium](https://github.com/TriliumNext/Trilium) |
| Lokus | FCL lisansı (OSI açık kaynak değil), alpha, Supabase hesapları, PostHog telemetrisi | [GitHub](https://github.com/lokus-ai/lokus) |
| Todofy | "All rights reserved", açık kaynak değil (Today UI'ı [referans görsel](https://github.com/salarzeidanlou/todofy/raw/main/docs/today.png) olarak faydalı) | [GitHub](https://github.com/salarzeidanlou/todofy) |
| Everdo, Godspeed | Tescilli | [AlternativeTo](https://alternativeto.net/software/everdo/about) |
| Tasks.md | Docker/sunucu gerektiriyor | [GitHub](https://github.com/BaldissaraMatheus/Tasks.md) |
| Tasks.org, Taskwarrior | Yalnızca Android / yalnızca CLI | [Tasks.org](https://github.com/tasks/tasks), [Taskwarrior](https://github.com/GothenburgBitFactory/taskwarrior) |

## Doğrulanamayanlar

| Konu | Durum |
|---|---|
| SP: proje içi "section" özelliği | Dokümanda tek cümleyle geçiyor; oluşturma ve adlandırma belgelenmemiş |
| SP: uygulama içi Dark/Light/System seçicisinin yeri; macOS DMG | Releases sayfası kısmen okundu |
| SP: Angular kullandığı | Yalnızca ön bilgi, kaynakla doğrulanmadı |
| SP: "anti-procrastination" özelliğinin erteleme panelinin yerini tutup tutmadığı | Denenmedi |
| Mindwtr: projede "sections" | Yalnızca bir ekran görüntüsünün alt metninde geçiyor |
| Mindwtr: AI'ı salt okunur moda kilitleme; MCP/API'nin varsayılan durumu | Belgelenmemiş |
| Mindwtr: SQLite şeması | Resmi şema sayfasına erişilemedi; bilgi ikincil kaynaktan (DeepWiki) |
| maham: Today görünümü, özellik kapatma, Android, gerçek release dosyaları ve proje yaşı | README'de yok; Releases boş görünüyor |
| Logseq OG: son commit tarihi, koyu tema, OG'ye özgü ekran görüntüsü | Bulunamadı |
| SilverBullet Desktop: kaynak kodunun açık olup olmadığı, kullandığı çatı (Tauri/Electron), Windows kurulum dosyası türü, 2.x/3.x için resmi "bugünün görevleri" sorgusu | Hiçbir resmi sayfa belirtmiyor; Tasks doküman URL'leri 404 döndü |
| Obsidian: lisansın Aralık 2026 itibarıyla aynı olduğu | En yeni resmi duyuru Şubat 2025 |
| Kanri/Sleek: Windows paket türü (exe/msi/portable) | API limiti nedeniyle doğrulanamadı |
| Taskmate, taskrail, KamKan, Signboard, Kanbito: yıldız, sürüm, ekran görüntüsü | Yalnızca arama özetleri okundu |
| Kullanıcının denediği "Morrow" | Bilinen bir uygulama bulunamadı; GitHub'daki küçük "Morrow" repolarından biri olabilir (tahmin) |
| Tauri MVP süresi; installer boyutu | Ölçülmüş bir kaynak yok; aşağıdaki süreler tahmin |

## Üç seçenek: fork bu projede sıfırdan yazmanın pahalı bir kılığı

**Seçenek 1: mevcut uygulamayı kullanmak.** Bugün kurup kullanmaya başlamak için en iyi seçim **Super Productivity**: MIT lisanslı, portable EXE ve Android sürümü var, özellikler kapatılabiliyor, salt okunur MCP ile yerel AI bağlanabiliyor. Bedeli ise İzlek'in kalbinden vazgeçmek. Markdown dosyası yok, Git dostu veri yok (tek bir veritabanı Git'te kötü merge oluyor), erteleme paneli yok, uygulama içi AI kartı yok. Markdown şartı pazarlık dışıysa ve kod yazılmayacaksa, ikinci tercih geleceği belirsiz Logseq OG ya da açık kaynak şartından vazgeçilerek Obsidian + Tasks olur.

**Seçenek 2: fork edip sadeleştirmek.** Kâğıt üzerinde cazip, pratikte her aday aynı yere çıkıyor. SP'yi sadeleştirmek, değerini oluşturan genişliği (11 issue entegrasyonu, eklenti sistemi, zaman takibi) söküp atmak demek ([README](https://github.com/super-productivity/super-productivity)). Mindwtr yığın olarak birebir uyuyor. Ancak 12.089 commit'lik, native Android/iOS içeren bir monorepo ([GitHub](https://github.com/dongdongbh/Mindwtr)). Markdown'a geçmek için veri katmanını yeniden yazmak gerekiyor ve AGPL kodu kopyalayan her dosya AGPL kalıyor; kişisel kullanımda sorun değil, dağıtımda kaynak açma zorunluluğu getiriyor. maham MIT lisanslı ve küçük, ama Rust/egui ile yazıldığı için React planıyla uyumsuz. Opensidian (MIT, Tauri 2 + React + TS, 19 commit) teknik olarak en uygun temel, fakat görev yönetimi hiç yok ([Opensidian](https://github.com/markusbegerow/opensidian)). Bu yüzden onu fork etmek de fiilen sıfırdan yazmak anlamına geliyor. Upstream'den kopan bir fork, bakımını tek başına üstlenilen "sahiplenilmiş kod"a dönüşüyor.

**Seçenek 3: Tauri 2 + React + TypeScript ile sıfırdan geliştirmek.** Altyapı hazır ve olgun. Son kararlı sürüm **Tauri 2.13.1 (12 Aralık 2026)** ([Tauri release](https://v2.tauri.app/de/release/tauri/v2.13.1/)). Windows'ta NSIS `-setup.exe` ya da MSI üretiliyor. WebView2, Windows 10 (Nisan 2018 sonrası) ve Windows 11'de hazır geldiği için installer'a ek yük binmiyor ([Windows Installer](https://v2.tauri.app/distribute/windows-installer/)). Resmi bir portable hedefi yok; `target/release` altındaki exe'yi zip'leyip dağıtmak mümkün ama test edilmesi gerekiyor. Bağımsız ölçümlerde Tauri paketleri Electron'a göre belirgin biçimde küçük: 8,6 MiB'a karşı 244 MiB ([Hopp](https://dev.to/gethopp/tauri-vs-electron-performance-bundle-size-and-the-real-trade-offs-1el4)), 57 MB'a karşı 323 MB ([Better Stack](https://betterstack.com/community/guides/scaling-nodejs/tauri-vs-electron-vs-deno-vs-electrobun/)). Bu, "hız" kriterini doğrudan destekliyor.

Opsiyonel özellikler bu mimaride basit kalıyor. Ollama varsayılan olarak yalnızca `127.0.0.1`/`0.0.0.0` origin'lerine izin veriyor ([Ollama FAQ](https://docs.ollama.com/faq)). Bu nedenle AI çağrısı webview yerine Rust tarafından yapılırsa CORS sorunu hiç doğmuyor; tek bir base URL + model ayarıyla Ollama, LM Studio ve OpenAI aynı koddan destekleniyor. AI katmanına yazma yetkisi verilmezse "yalnızca okuyan AI" ayara değil mimariye dayanıyor. gitoxide hâlâ push desteklemediği için ([gitoxide](https://docs.rs/crate/gitoxide/0.49.0/source/README.md)) Git sync için sistemdeki `git` CLI'ını çağırmak en az eforlu yol. Android ise ertelenmeli. Tauri Android'de release build tuzakları var ([dev.to](https://dev.to/leo_zhang_0141218398e1788/fixing-the-tauri-v2-white-screen-in-production-and-the-6-release-bugs-right-behind-it-16jk)) ve fs plugin varsayılan olarak yalnızca uygulamanın kendi klasörüne erişebiliyor ([FS plugin](https://v2.tauri.app/plugin/file-system/)). Aynı Markdown klasörü Android'de GitSync ([F-Droid](https://f-droid.org/en/packages/com.viscouspot.gitsync/)) ile senkronize edilip Markor ile düzenlenebilir.

Riskler de gerçek. Tauri 3.0 alpha serisi başladı (`v3.0.0-alpha.7`) ve ileride bir migrasyon gerektirebilir ([Tauri releases](https://github.com/tauri-apps/tauri/releases)). Kanri gibi "basit" bir Tauri görev uygulaması bile 2.213 commit ve 122 açık issue'ya ulaşmış ([Kanri](https://github.com/kanriapp/kanri)); kapsam kayması en büyük tehdit. Markdown dosyası Obsidian'da elle düzenlendiğinde oku-değiştir-yaz döngüsü biçimi bozabilir. Tam AST serialize etmek yerine yalnızca değişen satırı güncellemek ve atomic write (Opensidian'ın yaptığı gibi) bu riski azaltır. Kaynağı olmayan kaba bir tahminle 3 sütunlu MVP, AI destekli tek geliştirici için **2–4 hafta yarı zamanlı** iş; Git sync ve AI özeti her biri 2–5 gün ekliyor.

| | Mevcut (SP) | Fork (Mindwtr/Opensidian) | Sıfırdan Tauri 2 |
|---|---|---|---|
| İlk kullanım | Bugün | Haftalar | 2–4 hafta (tahmin) |
| İzlek'e uyum | Düşük | Orta, yoğun söküm sonrası | Tam |
| Markdown + Git | ❌ | Veri katmanı yeniden yazılmalı | Doğal |
| Bakım yükü | Yok | Yüksek (upstream'den kopuk) | Orta (Tauri sürümleri) |
| Sadelik garantisi | Anahtarlarla | Söküm kadar | Tasarım gereği |

**Karar: Seçenek 3.** Belirleyici üç neden var. Birincisi, hedef ekranın ayırt edici öğeleri (erteleme sayacı, proje içi AI kartı, projeye bağlı repo ve issue'lar) hiçbir adayda yok. İkincisi, Markdown'ı birincil veri yapan olgun bir Tauri/React temeli bulunmadığı için fork, sıfırdan yazmanın daha pahalı bir versiyonuna dönüşüyor. Üçüncüsü, kullanıcı bir geliştirici ve kapsam küçük. Yine de tamamen sıfırdan başlanmayacak; şu repolar fork edilmeden **referans** olarak okunmalı. **Opensidian** (MIT): Rust `notify` ile dosya izleme, atomic write, OpenAI uyumlu AI istemcisi. **Taskmate** (MIT, Tauri 2 + React + TS): Markdown'ı tek doğruluk kaynağı yapan, SQLite'ı yalnızca yeniden kurulabilir indeks olarak kullanan, korumalı Git işlemleri olan mimari ([Taskmate](https://github.com/itvincent-git/taskmate)). **maham** (MIT): YAML frontmatter dosya düzeni ve commit/pull --rebase/push akışı. **Mindwtr**: AI ayar ekranı ve öneri + onay akışı için yalnızca UX referansı; AGPL olduğu için kod kopyalanmamalı. Küçük MIT başlangıç şablonları olarak `chlee1001/kabin` ve `Zane-up/CheckIt` (Tauri 2 + React + SQLite) de incelenebilir ([GitHub arama](https://api.github.com/search/repositories?q=offline+kanban+desktop&sort=stars)).

## Sonuç

Bu araştırmanın asıl dersi şu: belirleyici karar arayüz değil, **veri formatı**. Proje başına tek bir `.md` dosyası (frontmatter'da öncelik, termin, repo ve durum; `##` alt başlıklar; Obsidian Tasks emoji formatında `- [ ]` görevler; erteleme sayısı için özel bir alan) seçildiğinde Git senkronizasyonu, Android'de GitSync + Markor, salt okunur AI ve hatta ileride Obsidian'a geçiş "bedava" geliyor. Uygulama da gerektiğinde değiştirilebilir bir kabuğa dönüşüyor. Super Productivity gibi veritabanı tabanlı bir araçla başlamak bugünü kurtarır, ama bu kapıların hepsini kapatır.

**Önerilen sonraki adım (kod yok):** Önce Markdown şemasını bir sayfalık spesifikasyon olarak yaz ve "Motor Kontrol ECU" gibi 2–3 gerçek projeyi bu formatta, herhangi bir editörde elle bir hafta yürüt. Böylece formatın gerçekten yetip yetmediği kodlamadan önce görülür. Ardından MVP kapsamını (3 sütun, bugün paneli, erteleme sayacı, özellik anahtarları) ve "yapılmayacaklar" listesini yazılı hale getir; Git sync, AI ve Android MVP sonrasına kalsın. Son olarak Opensidian ve Taskmate'in dosya I/O, izleme ve AI istemcisi katmanlarını okuyarak mimariyi netleştir. O süre içinde bir araç gerekiyorsa, gereksiz modülleri kapatılmış Super Productivity'yi geçici olarak kullan.
