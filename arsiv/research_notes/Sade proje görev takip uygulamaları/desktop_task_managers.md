# Free/OSS offline desktop task & project managers (as of 2026-12-21)

Method note: Repo metadata (stars, license SPDX, archived flag, last push, latest release tag/date) was pulled from the public GitHub REST API on 2026-12-21 for the repos listed under "API-verified". The anonymous API rate limit (60/h) was hit partway through, so some repos (Mindwtr, Sleek assets, Takma, maham, Dooit, Endeavour, etc.) have metadata only from their README/release pages via WebFetch, or not at all. These are flagged. Kanri/Sleek README screenshot URLs are signed `private-user-images` links that expire after about 5 minutes. Use the repo page or wiki instead.

## Q1. Which candidates exist, and what are their core facts (links, license, stack, storage, activity)?

### Takeaway
Only a few mature candidates are fully OSS, cross-platform (Win/Linux/macOS), offline, account-free, and ship a Windows EXE: **Super Productivity** (MIT), **Mindwtr** (AGPL-3.0), **Kanri** (GPL-3.0, kanban only) and **Sleek** (MIT, todo.txt). Small new projects come close to the "local Markdown + Git" ideal: **maham** (MIT, Rust, Markdown+YAML frontmatter, Git sync) and **Backlog.md**-based tools. Several requested candidates fail the hard requirements: Planify, Errands and Endeavour are Linux/GNOME-only. Vikunja needs a server. Focalboard is unmaintained. AppFlowy is Notion-like. Everdo and Godspeed are proprietary. Tasks.org is Android-only.

### Cited Findings

**API-verified metadata (GitHub REST API, fetched 2026-12-21)**
- Super Productivity: `super-productivity/super-productivity` (redirected from johannesjo/super-productivity), 24,833 stars, MIT, not archived, last push 2026-12-21, TypeScript, latest release v20.4.0 (2026-12-18). Self-description: "A to-do list, time tracker and daily planner for focused personal work. Private, offline-first and open source". Site: super-productivity.com — [GitHub API/repo](https://github.com/super-productivity/super-productivity)
- Planify: `alainm23/planify`, 5,863 stars, GPL-3.0, Vala, last push 2026-12-21, release v4.21.3 (2026-12-08), "Task manager with Todoist, Nextcloud & CalDAV support designed for GNOME", site useplanify.com — [GitHub](https://github.com/alainm23/planify)
- Kanri: `kanriapp/kanri`, 2,118 stars, GPL-3.0, Vue, last push 2026-12-19, **latest release app-v0.8.2 dated 2025-09-24** (no release in ~15 months despite commits), site kanriapp.com — [GitHub](https://github.com/kanriapp/kanri)
- Focalboard: `mattermost-community/focalboard`, 26,586 stars, license NOASSERTION (custom/mixed LICENSE.txt), not archived, last push 2026-05-18, **last release v8.0.0 on 2024-06-13** — [GitHub](https://github.com/mattermost-community/focalboard)
- Vikunja: `go-vikunja/vikunja`, 6,424 stars, AGPL-3.0, Go, release v2.9.1 (2026-12-18), "The task manager you actually own." The separate `go-vikunja/desktop` repo is **archived**, last push 2024-02-08, and is a mirror of code.vikunja.io/desktop — [GitHub vikunja](https://github.com/go-vikunja/vikunja), [GitHub desktop](https://github.com/go-vikunja/desktop)
- AppFlowy: `AppFlowy-IO/AppFlowy`, 80,751 stars, AGPL-3.0, Dart/Flutter, release 0.15.3 (2026-12-11). Self-described as "the AI collaborative workspace", i.e. Notion-like — [GitHub](https://github.com/AppFlowy-IO/AppFlowy)
- Taskwarrior: `GothenburgBitFactory/taskwarrior`, 6,215 stars, MIT, C++, release v3.6.0 (2026-11-25), "Command line Task Management" — [GitHub](https://github.com/GothenburgBitFactory/taskwarrior)
- Sleek: `ransome1/sleek`, 2,073 stars, MIT, TypeScript, release v2.3.0 (2026-12-06), "todo.txt manager for Linux, Windows and macOS, free and open-source" — [GitHub](https://github.com/ransome1/sleek)
- Errands: `mrvladus/Errands`, 539 stars, **Zlib**, language C, release 51.3.1 (2026-12-12), "Todo application for those who prefer simplicity." — [GitHub](https://github.com/mrvladus/Errands)
- Tasks.org: `tasks/tasks`, 5,897 stars, GPL-3.0, Kotlin, release 15.15 (2026-12-20), Android app — [GitHub](https://github.com/tasks/tasks)
- The API returned "Not Found" for `Endeavour-app/endeavour`, and `kraanzu/dooit` redirected before the rate limit stopped the lookup. Neither was verified — [GitHub API attempt](https://api.github.com/repos/kraanzu/dooit)

**Super Productivity (details)**
- Features: tasks with sub-tasks, projects, tags; planner/schedule timeline; Kanban and Eisenhower boards; time tracking/timeboxing; Pomodoro/Flowtime focus; break reminders and an anti-procrastination feature; notes, attachments and project bookmarks; basic CalDAV — [README](https://github.com/super-productivity/super-productivity)
- Issue integrations: Jira, Trello, **GitHub**, GitLab, Gitea, OpenProject, Linear, ClickUp, Redmine, Nextcloud Deck, Azure DevOps — [README](https://github.com/super-productivity/super-productivity)
- Sync: SuperSync (own service, E2E encrypted, self-hostable), Dropbox, WebDAV. Git sync and plain-file sync are not mentioned in the README. Offline-first, no account required — [README](https://github.com/super-productivity/super-productivity)
- Platforms: Linux, macOS, Windows, Android, iOS, web. Has a plugin system and custom themes — [README](https://github.com/super-productivity/super-productivity)
- Windows: `Super-Productivity-Setup.exe` installer and **portable `superProductivity.exe`** (x64 + arm64), plus WinGet and Scoop. The docs recommend the MS Store "due to certification issues". Android: APK (arm64), Google Play, F-Droid — [Downloads docs](https://super-productivity.com/docs/how-to/downloads-and-install/)
- Linux data paths: `~/.config/superProductivity/` (Arch), Flatpak sandbox, Snap — [Downloads docs](https://super-productivity.com/docs/how-to/downloads-and-install/)
- AI: the desktop app exposes an optional **local MCP endpoint** (localhost-only, off by default) that lets an AI assistant read and add tasks. The docs include LM Studio setup. No built-in Ollama plugin was found — [SP docs: Connect an AI Assistant](https://super-productivity.com/docs/how-to/connect-an-ai-assistant/)
- Screenshots: https://github.com/super-productivity/super-productivity/raw/master/docs/screens/banner.png and https://github.com/super-productivity/super-productivity/raw/master/docs/screens/reel.gif — [README](https://github.com/super-productivity/super-productivity)

**Mindwtr (newly discovered, strong candidate)**
- "A free GTD to-do app for desktop and mobile. Works offline, no account needed". About 2.6k stars, 186 forks, 12,089 commits, **AGPL-3.0** — [GitHub](https://github.com/dongdongbh/Mindwtr)
- Stack: Bun monorepo with a shared TypeScript core. **Desktop is Tauri + React**. Android is native Kotlin/Compose running the core in QuickJS. iOS is SwiftUI — [GitHub](https://github.com/dongdongbh/Mindwtr)
- Platforms: Windows (MS Store, WinGet, Chocolatey, Scoop, GitHub Releases; install guides mention portable ZIPs), macOS, Linux (Flathub/Snap/AUR/APT/RPM), Android (Play, F-Droid, APK), iOS — [GitHub](https://github.com/dongdongbh/Mindwtr)
- Sync: iCloud, Dropbox, shared folder, WebDAV, own server. Git is not mentioned — [GitHub](https://github.com/dongdongbh/Mindwtr)
- AI: an optional AI helper that uses "your own AI account or one on your computer", off by default. The README does not name Ollama or OpenAI-compatible endpoints — [GitHub](https://github.com/dongdongbh/Mindwtr)
- Focus view shows today's schedule and next actions. Projects, notes and attachments are supported. The README does not state the storage format — [GitHub](https://github.com/dongdongbh/Mindwtr)
- Latest release v1.4.0 (13 Dec; year not shown on the page, presumed 2026). Assets include `mindwtr-1.4.0.apk` and `mindwtr-1.4.0-foss.apk` — [Releases](https://github.com/dongdongbh/Mindwtr/releases/latest)

**Kanri (details)**
- Offline Kanban app with columns, cards, rich-text descriptions, sub-tasks, due dates, tags, custom themes, keyboard shortcuts, Trello import and export. "No internet connection or account needed" — [README](https://github.com/kanriapp/kanri)
- Data is stored in a **single `.json` file**. No sync. Stack: Tauri + Nuxt 3/Vue 3 + TypeScript + Tailwind. License GPL-3.0, but the **logo, name and branding are not open source** — [README](https://github.com/kanriapp/kanri)
- Downloads come from kanriapp.com/download and GitHub Releases, plus Homebrew cask. The README does not specify the exact Windows installer format — [README](https://github.com/kanriapp/kanri)

**Sleek (todo.txt)**
- Uses plain todo.txt and done.txt files and watches them for external changes. Filtering, grouping, search. Topics list due dates, priorities, thresholds, recurring tasks, contexts and dark-mode — [README](https://github.com/ransome1/sleek)
- Stack: Electron + React + TypeScript. Distributed via MS Store, Mac App Store, Snap, Flathub, Homebrew, AUR, SourceForge and GitHub Releases. Screenshots are in the [wiki gallery](https://github.com/ransome1/sleek/wiki/Screenshots) — [README](https://github.com/ransome1/sleek)

**maham (newly discovered, closest to "Obsidian for tasks")**
- "A local-first Markdown task manager for desktop and the browser... Like Obsidian but for tasks". License MIT. **Only 3 stars, 1 fork** — [GitHub](https://github.com/sikka-software/maham)
- Storage: plain `.md` files with YAML frontmatter (id, title, status, priority, tags, due_date, created_at) under `tasks/<Space>/<List>/`. A filesystem watcher detects external edits. **Git sync** (commit, pull --rebase, push). Includes a CLI and an **MCP server** — [GitHub](https://github.com/sikka-software/maham)
- Hierarchy: Spaces > folders > lists > tasks. List and board views. Command palette. Dark and light themes — [GitHub](https://github.com/sikka-software/maham)
- Stack: Rust + egui/eframe (wgpu), so **not web tech/Tauri**. Windows portable zip + installer `.exe` (unsigned), macOS dmg, Linux deb/tar.gz. No "Today" view mentioned — [GitHub](https://github.com/sikka-software/maham)
- Screenshots: https://github.com/sikka-software/maham/raw/main/docs/screenshot-dark.png and https://github.com/sikka-software/maham/raw/main/docs/screenshot-board.png — [GitHub](https://github.com/sikka-software/maham)

**Takma**
- Trello-like Kanban (offline, Markdown, labels, due dates, checklists). Svelte + TypeScript + Tauri. AGPL-3.0, 151 stars, last push 2026-12-10. Screenshot: https://github.com/jam53/Takma/raw/master/Documentation/Pictures/TakmaBoardScreen_Quality90_Effort10.avif — [GitHub](https://github.com/jam53/Takma); stars/push date from the [GitHub search API](https://api.github.com/search/repositories?q=topic:tauri+todo)

**Todofy (excluded: not OSS)**
- A Tauri 2 + Preact + TS + SQLite app with a Today view, subtasks, Kanban and a dark default theme, with Windows NSIS exe and MSI (v1.15.0). **License: "© 2026 Salar Zeidanlou. All rights reserved."** It is source-available only, so it fails the OSS requirement. Still a useful UI reference: https://github.com/salarzeidanlou/todofy/raw/main/docs/today.png — [GitHub](https://github.com/salarzeidanlou/todofy)

**Planify (excluded: Linux only)**
- "Linux distribution with GTK4 support", designed for GNOME, distributed via Flathub. No Windows or macOS builds. Has sections, labels, dark mode, Todoist/Nextcloud/CalDAV. Screenshot: https://raw.githubusercontent.com/alainm23/planify/main/data/resources/screenshot/screenshot-03.png — [GitHub](https://github.com/alainm23/planify)

**Focalboard (excluded: unmaintained)**
- The README says "This repository is currently not maintained". The desktop apps for Win/macOS/Linux "package the server to run locally against SQLite" — [GitHub](https://github.com/mattermost-community/focalboard)

**Everdo / Godspeed (excluded: proprietary)**
- Everdo is closed source. Its developer cites revenue needs, and it is listed as proprietary on AlternativeTo — [Everdo forum](https://forum.everdo.net/t/privacy-concerns-closed-source-code/785), [AlternativeTo Everdo](https://alternativeto.net/software/everdo/about)
- Godspeed is listed as "Free, Proprietary" — [AlternativeTo Godspeed](https://alternativeto.net/software/godspeed/)

**Other 2026 GitHub discoveries (small; GitHub search API, 2026-12-21)**
- `chiriapp/chiri` (434 stars, Zlib, Tauri, cross-platform CalDAV task app); `lei-ctyh/MacroHardTodo` (67 stars, MIT, "local-first alternative to Microsoft To Do"); `hrach-gevorgyan/offlog` (20 stars, MIT, local-first, Windows + Android, Board/List/Agenda); `ldslds449/Cardbe` (6 stars, Apache-2.0, Rust, offline Kanban, "No account, no cloud"); `vocso-com/workbase` (7 stars, AGPL-3.0, offline nested-flow project manager); `azzamalmutairi/cascade` (1 star, MIT, "Markdown-backed project & task manager", Electron); `FMakareev/muster-backlog` (MIT, Go desktop over Backlog.md projects); `chlee1001/kabin` (3 stars, MIT, Tauri 2 + React 19 + SQLite Kanban); `Zane-up/CheckIt` (18 stars, MIT, Tauri 2 + React + Rust + SQLite) — [GitHub search: tauri todo](https://api.github.com/search/repositories?q=topic:tauri+todo&sort=stars), [search: local-first project management](https://api.github.com/search/repositories?q=local-first+project+management+desktop&sort=stars), [search: offline kanban](https://api.github.com/search/repositories?q=offline+kanban+desktop&sort=stars), [search: markdown task manager](https://api.github.com/search/repositories?q=markdown+task+manager+desktop&sort=stars)

**Morrow (what the user tried)**
- Neither web search returned a well-known app named "Morrow" — [search 1](https://alternativeto.net/browse/all/?tag=task-manager), [search 2](https://tasks.org/blog/desktop-app)
- The GitHub search surfaced several small "Morrow" repos. `AMiR-Mofateh/Morrow` (2 stars, license NOASSERTION, Python, pushed 2026-12-10) is "a calm, fast, offline-first productivity app for Windows: tasks, focus sessions, ...". `Dullest33/morrow` (TypeScript, 0 stars) is a "Local-first task planner: lists, board, timeline, filters, calendar, focus timer, habits". `apurvaNpradhan/morrow` is a "Real-time local-first workspace for projects, tasks and collaborative docs" — [GitHub search: morrow task](https://api.github.com/search/repositories?q=morrow+task&sort=stars)

### Inferences
- Super Productivity is the only mature, widely used candidate that ticks every hard requirement except Markdown storage and simplicity. It is feature-heavy (time tracking, Pomodoro, boards, metrics). Whether each feature can be toggled off is **unverified**.
- Mindwtr is the most architecturally aligned with the user's planned stack (Tauri + React + TS desktop, optional AI using a local model, Android). AGPL-3.0 is fine for personal forks but forces source disclosure if distributed or served.
- maham matches the "local Markdown + Git + AI-readable" vision best, but has 3 stars, so its bus factor is high. It is Rust/egui, so forking it means Rust UI work, not React.
- The Morrow the user found may be one of the small "Morrow" GitHub repos above (most likely `AMiR-Mofateh/Morrow` or `Dullest33/morrow`, both multi-feature planners), but this is a guess.

### Gaps
- The stored data format for Super Productivity (believed IndexedDB/JSON, with JSON backup export) and Mindwtr (unknown) was not confirmed from a primary source.
- Kanri's and Sleek's exact Windows asset formats (exe/msi/portable) were not confirmed because the API rate limit blocked the release-asset listing.
- Dooit (Python TUI, terminal-only, per prior knowledge), Endeavour (GNOME/Linux, per prior knowledge), Taskwarrior GUIs (e.g. taskwarrior-flutter), Kando (a pie-menu launcher, not a todo app, per prior knowledge) and Lazy were **not verified this session**.
- Whether a Tasks.org desktop app exists: a "tasks.org/blog/desktop-app" URL appeared in search results but was not read.
- Star counts and dates for Mindwtr, maham and Takma come from README/search pages, not the repo API.

## Q2. How well do the leading candidates meet the hard requirements?

### Takeaway
No existing app meets everything (Markdown files + Project > Sub-heading > Task + project notes + Today home + feature toggles + dark minimal UI). Super Productivity and Mindwtr cover the most, but use non-Markdown storage. maham has Markdown + Git but lacks a Today view and maturity. Kanri is Kanban-only with no Today view.

### Cited Findings
Requirement matrix (Y = yes, P = partial, N = no, ? = unverified):

| Requirement | Super Productivity | Mindwtr | Kanri | Sleek | maham |
|---|---|---|---|---|---|
| Free + OSS | Y (MIT) | Y (AGPL-3.0) | Y (GPL-3.0, branding excluded) | Y (MIT) | Y (MIT) |
| Win/Linux/macOS | Y | Y | Y | Y | Y |
| Windows EXE | Y (setup + portable exe) | Y (store/winget/releases; portable zip per guides) | ? (installers on site) | ? (Store/SourceForge/Releases) | Y (portable zip + exe, unsigned) |
| Offline, no account | Y | Y | Y | Y | Y |
| Local Markdown files | N (app DB; format ?) | ? / likely N | N (single JSON) | P (todo.txt plain text) | Y (.md + YAML frontmatter) |
| Project > Sub-heading > Task | P (projects + subtasks; sections ?) | P (projects + next actions) | P (board > column > card + subtasks) | N (flat + tags) | Y (Space > folder/list > task) |
| Project notes | Y (project notes) | Y (notes/attachments) | P (card rich-text only) | N | ? |
| Today home screen | Y (daily planner) | Y (Focus view) | N | P (filters) | N (not mentioned) |
| Disable features | ? (plugins exist; toggles ?) | P ("start simple"; AI off by default) | n/a (already minimal) | n/a | n/a |
| Dark minimal UI | Y (themes) | ? | Y (custom themes) | Y (dark-mode tag) | Y (dark screenshot) |
| Git/GitHub sync | P (GitHub *issue* import; no git sync) | N (WebDAV/Dropbox/folder) | N | P (any file sync) | Y (git commit/pull/push) |
| Android | Y | Y | N | N (per README platforms) | N (web build instead) |
| Local AI (Ollama/LM Studio) | P (local MCP endpoint, LM Studio docs) | P (local AI helper; endpoint type ?) | N | N | P (MCP server + CLI) |

Sources: [Super Productivity README](https://github.com/super-productivity/super-productivity), [SP downloads](https://super-productivity.com/docs/how-to/downloads-and-install/), [SP AI docs](https://super-productivity.com/docs/how-to/connect-an-ai-assistant/), [Mindwtr](https://github.com/dongdongbh/Mindwtr), [Kanri](https://github.com/kanriapp/kanri), [Sleek](https://github.com/ransome1/sleek), [maham](https://github.com/sikka-software/maham)

Excluded candidates and why:
- Planify: Linux/GNOME only — [GitHub](https://github.com/alainm23/planify)
- Errands: description says "for those who prefer simplicity", but no Windows/macOS builds were seen; GNOME app per prior knowledge (**unverified this session**) — [GitHub](https://github.com/mrvladus/Errands)
- Focalboard: unmaintained, last release June 2024 — [GitHub](https://github.com/mattermost-community/focalboard)
- Vikunja: a server app. Its desktop wrapper repo is archived — [GitHub desktop](https://github.com/go-vikunja/desktop)
- AppFlowy: Notion-like "AI collaborative workspace" — [GitHub](https://github.com/AppFlowy-IO/AppFlowy)
- Everdo/Godspeed: proprietary — [AlternativeTo](https://alternativeto.net/software/everdo/about)
- Tasks.org: Android app (Kotlin) — [GitHub](https://github.com/tasks/tasks)
- Taskwarrior: CLI — [GitHub](https://github.com/GothenburgBitFactory/taskwarrior)
- Todofy: not OSS — [GitHub](https://github.com/salarzeidanlou/todofy)

### Inferences
- Missing everywhere: the user's specific 3-column layout with an AI summary card, GitHub-repo link per project, and a "repeatedly postponed critical tasks" panel. Nothing found tracks postponement counts. Super Productivity's anti-procrastination feature is the nearest analogue (unverified fit).
- Super Productivity's GitHub integration imports issues into tasks, which partially matches the user's "tasks with GitHub issue links". It is not Git-based data sync.

### Gaps
- Feature-toggle capability in Super Productivity was not checked in its settings docs.
- Whether Super Productivity supports headings/sections inside a project (vs. only subtasks and tags) was not confirmed.

## Q3. How suitable are they for forking and simplifying?

### Takeaway
For a Tauri 2 + React + TS direction, the best fork bases are **Mindwtr** (Tauri + React, but large and AGPL) and small MIT Tauri/React projects such as `chlee1001/kabin` or `Zane-up/CheckIt`. Super Productivity (Angular/Electron, huge) is a poor simplification base. maham is a good *data-model reference* (Markdown + YAML frontmatter + Git), but its Rust/egui UI does not match a React plan.

### Cited Findings
- Super Productivity: TypeScript, very large and feature-rich (time tracking, boards, 11 issue integrations, plugin system). MIT allows forking freely — [README](https://github.com/super-productivity/super-productivity)
- Mindwtr: 12,089 commits, a monorepo with a shared TS core plus Tauri+React desktop, native Android/iOS, and a cloud server. AGPL-3.0 — [GitHub](https://github.com/dongdongbh/Mindwtr)
- Kanri: Tauri + Nuxt/Vue, single JSON file, GPL-3.0. The name and logo are not open, so a fork must rebrand — [README](https://github.com/kanriapp/kanri)
- maham: Rust engine crate separate from the egui UI, MIT, Markdown files, CLI + MCP — [GitHub](https://github.com/sikka-software/maham)
- Small MIT Tauri 2 + React starters: `chlee1001/kabin` (Tauri 2, React 19, SQLite Kanban) and `Zane-up/CheckIt` (Tauri 2 + React + Rust + SQLite) — [GitHub search](https://api.github.com/search/repositories?q=offline+kanban+desktop&sort=stars), [GitHub search tauri](https://api.github.com/search/repositories?q=topic:tauri+task-manager&sort=stars)

### Inferences
- Stripping Super Productivity down is likely more work than building a small app. Its value lies in the breadth the user wants to remove. Super Productivity's framework (Angular) is per prior knowledge and **not verified here**.
- A from-scratch Tauri 2 + React + TS app storing one Markdown file per project (frontmatter for priority, due date and repo URL; `##` headings as sub-headings; `- [ ]` tasks) would satisfy Markdown, hierarchy and Git-sync needs natively. maham's file layout and Git-sync approach is a proven MIT reference to borrow ideas from.
- AGPL (Mindwtr, Takma) and GPL (Kanri) are fine for purely personal use. MIT bases (Super Productivity, maham, kabin, CheckIt) give maximum freedom.

### Gaps
- Codebase sizes (LOC) and module boundaries were not measured for any repo.
- The UI frameworks of Super Productivity (Angular, per prior knowledge) and Sleek's renderer details were not confirmed this session.
