# Local-first Markdown note/task apps as a simple personal project & task tracker (state: 2026-12-21)

Method note: repo metadata (stars, license SPDX, language, last push, latest release tag/date, release asset names) was pulled from the public GitHub REST API on 2026-12-21 (`https://api.github.com/repos/<owner>/<repo>` and `/releases/latest`). The unauthenticated rate limit was hit before Mindwtr, Super Productivity, Reor and Kanri were queried, so their numbers come from README pages or are missing. Statements marked "(prior knowledge, unverified)" were not checked against a live source in this session.

## 1. Candidate metadata: license, stack, storage, activity

### Takeaway
All the big Markdown and notes apps are actively maintained (each had a push in Dec 2026). They are general note-taking tools, though, not project/task trackers. Several are AGPL/GPL, which matters if the user wants to fork. Obsidian is free for every use but is **not open source**.

### Cited Findings
**Logseq**: https://github.com/logseq/logseq · https://logseq.com
- 45,970 stars, AGPL-3.0, Clojure. Last push 2026-12-21. Latest release **2.0.4 (2026-12-04)**. The release assets include Windows/macOS/Linux builds and an **Android APK** (`Logseq-android-2.0.4.apk`). — [GitHub API repo](https://api.github.com/repos/logseq/logseq), [latest release](https://github.com/logseq/logseq/releases/latest)
- README: "The DB version is in beta status while the new mobile app and RTC is in alpha". It warns "data loss is possible so we recommend automated backups". It still advertises "support for multiple file formats, including Markdown and Org-mode". The README text says Android is "coming soon", which contradicts the APK attached to release 2.0.4, so the README appears stale. — [Logseq README](https://raw.githubusercontent.com/logseq/logseq/master/README.md)
- DB graphs store data in SQLite, and the DB is the canonical source. Markdown is an export option or a read-only "Markdown Mirror". Per a May 2026 forum post, two-way mirror sync was still on a feature branch and had not shipped. — [What's New with Logseq DB – May 16 2026](https://discuss.logseq.com/t/whats-new-with-logseq-db-may-16th-2026/35020), [Logseq DB changelog thread](https://discuss.logseq.com/t/logseq-db-changelog/30013/37), [db-version doc](https://raw.githubusercontent.com/logseq/docs/master/db-version.md)
- Search snippets say file (Markdown) graphs are now maintained separately as "Logseq OG" and keep working, with an importer for migration. Forum thread title: "Is anyone planning to use OG version indefinitely?" — [forum thread](https://discuss.logseq.com/t/is-anyone-planning-to-use-og-version-indefinitely/35091?page=2), [Backwards compatibility thread](https://discuss.logseq.com/t/backwards-compatibility-between-current-logseq-version-and-next-db/31306) (only the search snippet was read, not the full thread)
- Screenshot (demo GIF): https://user-images.githubusercontent.com/25513724/221387376-4dc419c2-0d0a-460c-a920-2d211e78b456.gif — [README](https://raw.githubusercontent.com/logseq/logseq/master/README.md)

**SilverBullet**: https://github.com/silverbulletmd/silverbullet · https://silverbullet.md
- 6,854 stars, MIT, TypeScript. Last push 2026-12-21. Latest release **3.0.1 (2026-11-26)**. Assets include `sb-windows-x86_64.zip`, `sb-darwin-*`, `sb-linux-*`, plus separate `silverbullet-server-*` zips. — [GitHub API](https://api.github.com/repos/silverbulletmd/silverbullet), [release 3.0.1](https://github.com/silverbulletmd/silverbullet/releases/tag/3.0.1)
- The docs now list two editions. "SilverBullet Desktop", which "keeps a space in a folder on your computer" with an optional external Server connection. And "SilverBullet Server", a self-hosted web app. Knowledge is kept "as (primarily) Markdown files under your control". — [SilverBullet docs](https://docs.silverbullet.md/)
- Release 3.0.1 notes mention "Linked Tasks now show each task's tags and attributes" and a Windows-specific server path security fix. — [release 3.0.1](https://github.com/silverbulletmd/silverbullet/releases/tag/3.0.1)

**Joplin**: https://github.com/laurent22/joplin · https://joplinapp.org
- 57,745 stars, TypeScript. Last push 2026-12-21. Latest release **v3.7.27 (2026-12-20)** with dmg/AppImage/deb (and Windows assets beyond the first 12 listed). — [GitHub API](https://api.github.com/repos/laurent22/joplin), [releases](https://github.com/laurent22/joplin/releases/latest)
- License: "All code in this repository is licensed under the AGPL-3.0-or-later License" unless a subdirectory has its own LICENSE. `packages/server` has its own LICENSE.md. Logos are all rights reserved, and Joplin is a registered trademark. — [Joplin LICENSE](https://raw.githubusercontent.com/laurent22/joplin/dev/LICENSE)

**Obsidian** (+ Tasks plugin): https://obsidian.md
- "Obsidian is free for all purposes, including personal, commercial, and non-profit use". It needs no account. The license page never calls it open source and states "We own and reserve rights to our content, including text, images, and code in the app". **So Obsidian is proprietary freeware, not open source.** — [Obsidian license](https://obsidian.md/license)
- Obsidian Tasks plugin: 4,165 stars, MIT, TypeScript. Release 8.7.0 (2026-11-25). Last push 2026-12-21. — [GitHub API](https://api.github.com/repos/obsidian-tasks-group/obsidian-tasks), [docs](https://publish.obsidian.md/tasks/)

**Zettlr**: https://github.com/Zettlr/Zettlr · https://www.zettlr.com
- 14,054 stars, GPL-3.0, TypeScript. Release **v4.11.1 (2026-12-11)**. Assets include `Zettlr-4.11.1-x64.exe`, dmg, AppImage, deb, rpm. — [GitHub API](https://api.github.com/repos/Zettlr/Zettlr), [release](https://github.com/Zettlr/Zettlr/releases/latest)

**Trilium Notes (TriliumNext)**: https://github.com/TriliumNext/Trilium · https://triliumnotes.org
- 39,585 stars, AGPL-3.0, TypeScript. Release **v0.108.1 (2026-12-11)**. Assets include an **Android APK** (`TriliumNotes-v0.108.1-android.apk`), desktop Linux builds and server tarballs. — [GitHub API](https://api.github.com/repos/TriliumNext/Trilium), [release](https://github.com/TriliumNext/Trilium/releases/latest)

**Notesnook**: https://github.com/streetwriters/notesnook · https://notesnook.com
- 15,104 stars, GPL-3.0, TypeScript. Release **v3.4.15 (2026-12-12)**. AppImage, dmg and `latest.yml` (Windows electron-updater manifest) are present. — [GitHub API](https://api.github.com/repos/streetwriters/notesnook), [release](https://github.com/streetwriters/notesnook/releases/latest)

**Tangent**: https://github.com/suchnsuch/Tangent · https://www.tangentnotes.com
- 596 stars, Apache-2.0, TypeScript. Last push 2026-12-21. `/releases/latest` returned no release, so it may ship pre-releases only or distribute from its site. — [GitHub API](https://api.github.com/repos/suchnsuch/Tangent)
- The site says it is free and open source (Apache 2.0) for Mac, Windows and Linux, and that notes are local Markdown files editable in any text editor. Task features, dark theme, mobile and sync are not mentioned on the homepage. Screenshot: https://www.tangentnotes.com/shots/thread-short-light.jpeg and https://www.tangentnotes.com/map.png — [tangentnotes.com](https://www.tangentnotes.com/)

**Foam** (VS Code extension): https://github.com/foambubble/foam · https://foam.md
- 17,545 stars, license reported as NOASSERTION by the API. Latest tag `vscode@0.53.0` (2026-12-19). No binaries, because it runs inside VS Code. — [GitHub API](https://api.github.com/repos/foambubble/foam)

**Tasks.md**: https://github.com/BaldissaraMatheus/Tasks.md
- 2,232 stars, MIT, JavaScript. Release 3.3.0 (2026-03-08), and the last push is the same day (~9 months idle). Homepage is a Docker Hub image, so it is **server/Docker-only and excluded**. — [GitHub API](https://api.github.com/repos/BaldissaraMatheus/Tasks.md)

**sleek** (todo.txt, not Markdown): https://github.com/ransome1/sleek
- 2,073 stars, MIT, TypeScript (Electron). Release **v2.3.0 (2026-12-06)**. Linux/mac/FreeBSD assets plus `latest.yml` (Windows). — [GitHub API](https://api.github.com/repos/ransome1/sleek)

**Mindwtr** (GTD app, adjacent category): https://github.com/dongdongbh/Mindwtr
- About 2.6k stars, AGPL-3.0, 12,089 commits. Desktop app uses Tauri + React, Android is native Kotlin, iOS is native Swift, with a shared TS core. Platforms: Windows (MS Store/WinGet/Choco/Scoop/GitHub Releases), macOS, Linux, iOS, Android. Offline, no account. Features include a "Focus" today view, projects, notes, and optional sync (iCloud/Dropbox/folder/WebDAV/own server). The optional AI helper is off by default and works with your own key or a local AI. It also has a local API and an MCP server. The README does not state the storage format, and no screenshots were found in it. — [Mindwtr README](https://github.com/dongdongbh/Mindwtr)

**Lokus**: https://github.com/lokus-ai/lokus · https://lokusmd.com
- 852 stars, Rust/Tauri. Plain Markdown folder, and Windows x64 setup .exe (unsigned). Tasks board/list, and the AI accepts any OpenAI-compatible key. **License is the Fair Core License (FCL-1.0-MIT), which is source-available, not OSI open source**: no competing product, and each version turns MIT after 2 years. Status v2.0.0-alpha.11. Accounts via Supabase, PostHog telemetry. No mobile app. — [Lokus README](https://github.com/lokus-ai/lokus)

### Inferences
- Activity is not a differentiator among the big apps. Licensing and data model are.
- Lokus fails the "open source" requirement (FCL), and its alpha status, Supabase accounts and PostHog telemetry go against "no account, simple".
- Logseq's flagship line is moving off plain Markdown toward SQLite. Choosing Logseq for Markdown now means the "OG" file-graph line, whose long-term maintenance is uncertain.

### Gaps
- No direct check of Logseq's release page to see whether 2.0.4 still offers file-graph creation in the same binary, or whether OG is a separate download.
- Exact Windows installer names for Joplin, Notesnook, sleek, Trilium and SilverBullet Desktop (the API truncated to the first 12 assets; I only saw `latest.yml`, which implies an NSIS .exe).
- SilverBullet Desktop's tech stack and its offline behaviour without a server are not confirmed. The docs page does not say whether `sb-windows-x86_64.zip` is the desktop app or the CLI.
- Tangent's latest version/date and task features are unverified.

## 2. Fit against hard requirements (simple project > sub-heading > task tracker, Win EXE, offline, no account, Markdown, today view, dark UI)

### Takeaway
None of the established apps is a project/task tracker out of the box. All are note apps where tasks are Markdown checkboxes. "Project > sub-heading > task" maps naturally to "one .md file per project, `##` headings, `- [ ]` tasks", and a "Today" view needs query plugins (Obsidian Tasks, Logseq queries, SilverBullet queries). The closest Markdown-native setups are Obsidian+Tasks (not OSS), Logseq OG (Markdown future unclear), and SilverBullet Desktop (newly desktop, verify).

### Cited Findings
- Obsidian: free, no account, but not open source, so it **fails the OSS requirement**. The Tasks plugin itself is MIT. — [Obsidian license](https://obsidian.md/license), [obsidian-tasks](https://api.github.com/repos/obsidian-tasks-group/obsidian-tasks)
- Logseq DB: SQLite canonical, Markdown mirror is read-only, beta with possible data loss, so it **fails "local Markdown" for the DB line**. — [Logseq README](https://raw.githubusercontent.com/logseq/logseq/master/README.md), [forum May 2026](https://discuss.logseq.com/t/whats-new-with-logseq-db-may-16th-2026/35020)
- SilverBullet: Markdown files plus a Desktop edition that keeps the space in a local folder. Task attributes and linked tasks exist. — [docs](https://docs.silverbullet.md/), [release 3.0.1](https://github.com/silverbulletmd/silverbullet/releases/tag/3.0.1)
- Zettlr ships a direct `x64.exe`. — [release](https://github.com/Zettlr/Zettlr/releases/latest)
- Tangent: local Markdown files, Apache-2.0, Win/Mac/Linux. — [tangentnotes.com](https://www.tangentnotes.com/)
- Mindwtr: closest to the "today screen + projects + offline + Android + optional local AI" profile, but it is GTD-oriented and its storage format is not stated. — [Mindwtr README](https://github.com/dongdongbh/Mindwtr)

Requirement matrix (Y = yes, P = partial, N = no, ? = unverified):

| Candidate | FOSS | Win/Lin/Mac | Win EXE | Offline / no account | Plain .md | Proj>Heading>Task | Per-project notes | Today home screen | Disable features | Dark minimal |
|---|---|---|---|---|---|---|---|---|---|---|
| Obsidian + Tasks | **N** (app proprietary) | Y | Y? | Y | Y | P (files/headings/checkboxes) | Y | P (Tasks query note as homepage) | Y (core plugins toggle)? | Y? |
| Logseq OG (file graph) | Y AGPL | Y | Y? | Y | Y | P (outline blocks) | Y | P (journal page + queries) | P? | Y? |
| Logseq 2.0 DB | Y AGPL | Y | Y? | Y | **N** (SQLite) | P | Y | P | ? | Y? |
| SilverBullet Desktop | Y MIT | ? (zips for all 3) | P (zip) | Y? | Y | P (queries) | Y | P (index page + task query) | P (plugs) | ? |
| Joplin | Y AGPL | Y | Y? | Y | **N**? (internal DB; see gaps) | P (notebooks/to-do notes) | Y | N? | P (plugins) | Y? |
| Zettlr | Y GPL | Y | **Y** (.exe) | Y? | Y | N (no task mgmt?) | Y | N? | ? | Y? |
| Tangent | Y Apache | Y | ? | Y? | Y | N? | Y | N? | ? | ? |
| Trilium | Y AGPL | Y | Y? | Y? | **N**? | P | Y | N? | ? | Y? |
| Notesnook | Y GPL | Y | Y? | ? | **N**? | N? | Y | N? | ? | Y? |
| Foam | ? | Y (via VS Code) | N (needs VS Code) | Y | Y | P | Y | N | — | Y (VS Code) |
| Mindwtr | Y AGPL | Y | Y? | Y | ? | P (projects/next actions) | Y | **Y** (Focus) | ? | ? |
| Lokus | **N** (FCL) | Y | Y | P (accounts for team) | Y | P | Y | ? | ? | ? |

### Inferences
- For the user's 3-column UI (project list with priority/due, project page with GitHub link, AI card, quick note, collapsible sub-heading task groups with issue links, "Today focus" and "repeatedly postponed critical tasks"), **no candidate matches without heavy customisation**. Obsidian+Tasks+Dataview/Homepage comes closest by configuration, but it is not OSS. "Repeatedly postponed" tracking needs custom metadata (e.g. a reschedule counter) that none of these tools tracks natively. That last point is prior knowledge, unverified.
- Prior knowledge (unverified this session): Joplin stores notes in an internal SQLite DB and exports or syncs Markdown. Trilium uses SQLite. Notesnook uses an encrypted local DB. Zettlr and Tangent are writing/note editors without a task layer. These points should be confirmed by other researchers if they are decisive.

### Gaps
- Dark theme quality and the ability to toggle off features were not verified per app (no live UI inspection).
- Whether SilverBullet Desktop works fully without the server binary was not confirmed.

## 3. Newer small "Markdown-native task manager" desktop apps (fork-base candidates)

### Takeaway
2026 has seen many tiny Tauri-based Markdown task apps. Most have very few stars, and they suit inspiration or forking better than daily use. Taskmate (MIT, Tauri 2 + React + TS, one .md per task, SQLite only as a rebuildable index, Git ops) is architecturally closest to what the user would build from scratch.

### Cited Findings
- **Taskmate** (https://github.com/itvincent-git/taskmate): MIT. Tauri 2, React, TypeScript, CodeMirror 6, Rust, SQLite (Git-ignored, rebuildable index). Each task is a Markdown file with YAML frontmatter, organised in `tasks/`, `archive/` and `attachments/` folders. Features: nested folders, a "body todos" panel collecting checklist items by file and heading with write-back, and guarded Git operations. It has 1 star and 203 commits, the Releases section is empty, and the README promises Windows x64 installers. No today view, dark theme or AI is mentioned, and the README has no screenshots. — [Taskmate README](https://github.com/itvincent-git/taskmate)
- **taskrail** (https://github.com/Mowonhua/taskrail): Tauri + Svelte. Each project is a plain .md file, with nested tasks and themes. Targets Windows, Android is listed, and the README is in Chinese. — [search snippet](https://github.com/Mowonhua/taskrail) (repo page not fetched)
- **second-brain-workspace** (https://github.com/GsirGinRay/second-brain-workspace): Tauri 2 + React. Tasks and projects are stored as ordinary Markdown files and work alongside Obsidian/VS Code. — [search snippet](https://github.com/GsirGinRay/second-brain-workspace) (not fetched)
- **lens077/ToDo**: Rust core, CLI and Tauri desktop MVP, with a per-repo TODO.md. — [search snippet](https://github.com/lens077/ToDo)
- **local-schedule-file-system** (kzaria): MIT, Markdown+YAML calendar/tasks, Tauri 2, Linux/macOS/Android, CLI plus an MCP server. Windows is not listed in the snippet. — [search snippet](https://github.com/kzaria/local-schedule-file-system)
- Markdown kanban desktop apps: **KamKan** (Tauri+React, Windows 10/11, each task a .md, license unknown) — [site](https://dayeggpi.github.io/kamkan/); **Signboard** (lists = directories, cards = .md files) — [ecosyste.ms](https://awesome.ecosyste.ms/projects/github.com%2Fcdevroe%2Fsignboard); **Kanbito** (kanban + Markdown + optional Git) — [AlternativeTo](https://alternativeto.net/software/kanbito/about). **Kanri** (https://github.com/kanriapp/kanri) is a Windows-capable kanban app but stores JSON, not Markdown. — [search result](https://github.com/kanriapp/kanri)

### Inferences
- These micro-projects show the exact "Tauri 2 + React + TS + Markdown files" pattern the user is considering. None is mature enough to adopt as-is. They are useful as reference code (MIT ones can be borrowed from freely).

### Gaps
- Stars, release dates and screenshots of taskrail, second-brain-workspace, KamKan, Signboard and Kanbito were not verified (only search snippets were read; the GitHub API rate limit was exhausted).

## 4. Fork suitability

### Takeaway
The large apps are poor fork bases for a "radically simpler" tracker. They are huge codebases (Logseq in Clojure, Joplin/Trilium monorepos) and mostly copyleft (AGPL/GPL). MIT/Apache options with small codebases (SilverBullet as a plug platform, Tangent, Taskmate, the Obsidian Tasks plugin as logic reference) are more practical.

### Cited Findings
- Licenses: Logseq AGPL-3.0, Trilium AGPL-3.0, Joplin AGPL-3.0-or-later (plus trademark and logo restrictions), Mindwtr AGPL-3.0, Zettlr GPL-3.0, Notesnook GPL-3.0, SilverBullet MIT, Tangent Apache-2.0, Obsidian Tasks MIT, Tasks.md MIT, sleek MIT, Taskmate MIT, Lokus FCL (source-available). — [GitHub API data above](https://api.github.com/repos/logseq/logseq); [Joplin LICENSE](https://raw.githubusercontent.com/laurent22/joplin/dev/LICENSE); [Lokus README](https://github.com/lokus-ai/lokus); [Mindwtr README](https://github.com/dongdongbh/Mindwtr)
- Logseq's main language is Clojure(Script), which most React/TS developers are unfamiliar with. — [GitHub API](https://api.github.com/repos/logseq/logseq)
- Mindwtr has 12,089 commits and is a multi-platform monorepo (Tauri desktop, Kotlin Android, Swift iOS, cloud server). — [Mindwtr README](https://github.com/dongdongbh/Mindwtr)

### Inferences
- AGPL/GPL is fine for a private personal fork that is never distributed. Publishing the fork requires releasing its source under the same license. A Joplin fork also cannot reuse the name or logo.
- SilverBullet's "plugs" plus Space Lua might let the user build the 3-column dashboard as an extension rather than a fork. This is an inference; plug API capabilities were not verified.
- For a Tauri 2 + React + TS from-scratch build, Taskmate's architecture (Markdown as source of truth, frontmatter for metadata, rebuildable SQLite index, Git via the OS credential manager) is a good blueprint.

### Gaps
- Codebase sizes (LOC) were not measured.

## 5. Optional features: Android, Git sync, AI (Ollama / OpenAI-compatible, read-only)

### Takeaway
Android is covered by Logseq (APK in 2.0.4, DB line), Trilium (APK) and Mindwtr (native Kotlin). Joplin and Obsidian have Android apps (prior knowledge). Git sync is native in Taskmate and Kanbito, and plugin-based elsewhere (unverified). Local-AI support exists in Mindwtr (off by default, "AI on your computer") and Lokus (OpenAI-compatible). For others, AI depends on community plugins.

### Cited Findings
- Logseq 2.0.4 ships `Logseq-android-2.0.4.apk`. — [release](https://github.com/logseq/logseq/releases/latest)
- Trilium v0.108.1 ships `TriliumNotes-v0.108.1-android.apk`. — [release](https://github.com/TriliumNext/Trilium/releases/latest)
- Mindwtr: native Android app. Optional AI with your own AI account or a local AI. MCP server and local API. — [Mindwtr README](https://github.com/dongdongbh/Mindwtr)
- Lokus: AI accepts an OpenAI-compatible key and asks before making changes. — [Lokus README](https://github.com/lokus-ai/lokus)
- Taskmate: guarded Git operations. — [Taskmate README](https://github.com/itvincent-git/taskmate); Kanbito: optional Git version control — [AlternativeTo](https://alternativeto.net/software/kanbito/about)
- Logseq DB sync is "RTC", in alpha. — [Logseq README](https://raw.githubusercontent.com/logseq/logseq/master/README.md)

### Inferences
- A read-only AI summariser over a folder of Markdown files is simple to build independently of any app: read the files and call an OpenAI-compatible `/v1/chat/completions` endpoint, which Ollama and LM Studio both expose. That argues for keeping data in plain Markdown whatever UI is chosen (prior knowledge about the Ollama/LM Studio endpoints, unverified this session).
- Obsidian Git and Obsidian AI/Ollama plugins exist (prior knowledge, unverified), but Obsidian still fails the OSS requirement.

### Gaps
- Whether Mindwtr's local AI works with Ollama or LM Studio by name was not verified.
- Git plugins for Logseq, Joplin and SilverBullet were not verified.
- Android apps for Joplin, Obsidian, SilverBullet and Zettlr were not checked this session.
