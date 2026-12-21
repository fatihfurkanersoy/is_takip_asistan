# Optional features: Git/GitHub sync, Android, local AI (read-only) — per candidate and app-independent

Research date: 2026-12-21. About 17 search/fetch calls. Most sources are official docs, GitHub/F-Droid pages and community forums. Forum and third-party claims are marked as such.

## Which candidates have the best existing story for all three optional features (Git sync, GitHub issues, Android, local AI)?

### Takeaway
No candidate covers all three natively. **Super Productivity** does best on the task-manager side: an official Android app, a read-only GitHub issue import, and an opt-in local MCP endpoint with separate permission toggles. It has no Git sync. Sync goes through Dropbox, WebDAV or a local file instead. **Obsidian** (not OSS) and **SilverBullet** do best for Markdown, Git and AI through plugins. **Joplin** and **Trilium** have good AI options but do not store plain Markdown files.

### Cited Findings

**Super Productivity (MIT, Electron/Angular)**
- Sync backends: SuperSync, Dropbox, OneDrive, Nextcloud, WebDAV or a local file. — [SP docs: Choose Sync Backend](https://super-productivity.com/docs/how-to/choose-sync-backend/)
- "Local file" sync targets a folder on the device and works on desktop and Android only. The docs warn against pointing Syncthing or similar tools at the same sync folder because of conflicts. — [SP Quickstart sync](https://super-productivity.com/docs/tutorials/configure-data-synchronization/)
- SuperSync is "very new" and in beta. Dropbox is described as stable. — [SP Sync Integration Comparison](https://super-productivity.com/docs/reference/sync-integration-comparison/)
- Android WebDAV caveats: an upload that times out may still complete on the server, and Android trusts only system and user-installed CAs, so a self-signed server needs extra steps. — [SP docs](https://super-productivity.com/docs/how-to/choose-sync-backend/)
- GitHub integration imports issues and PRs as **read-only** tasks. Status transitions and worklogs are not supported, but comments can be tracked. — [SP Issue Integration Comparison](https://super-productivity.com/docs/reference/issue-integration-comparison/)
- Official Android app exists, described as collecting no user data. — [It's FOSS](https://itsfoss.com/super-productivity-android-app/)
- AI: the desktop app exposes an opt-in local MCP endpoint at `http://127.0.0.1:3876/mcp`, protected by a Bearer access key. It listens only on localhost and refuses requests from web pages. All permissions start off and are separate toggles: "Read tasks", "Also read task notes", "Add new tasks to Inbox", and "Start/stop time tracking". Archived tasks are never exposed. The web app and the Mac App Store build cannot serve it. There is an LM Studio `mcp.json` setup recipe, and with a local model the data stays on the machine. — [SP docs: Connect an AI Assistant](https://super-productivity.com/docs/how-to/connect-an-ai-assistant/)
- Plugin API: a global `PluginAPI` object, typings on npm, custom UI, hooks such as on-task-complete, and access to tasks and projects. — [SP Develop a Plugin](https://super-productivity.com/docs/contributing/develop-a-plugin/); [SP API reference](https://super-productivity.com/docs/reference/api/)
- Community MCP servers also exist (unofficial; one needs SP desktop 18.x+). — [glama: super-productivity-mcp](https://glama.ai/mcp/servers/@rochadelon/super-productivity-mcp/tree/59659c10b9d3467b40169081e1f3e15b3a82203d); [mcpmarket](https://mcpmarket.com/server/super-productivity-sync)
- No Ollama/OpenAI-compatible AI plugin was found for SP. A search returned nothing. — (negative result, search only)

**Obsidian (proprietary, free for personal use; NOT OSS) + community plugins (mostly OSS)**
- obsidian-git: on mobile it uses isomorphic-git, a JavaScript reimplementation, because plugins cannot call native git on Android or iOS. Documented limits: no SSH auth, repo size limited by memory, no rebase merge strategy, no submodules. The README calls it "highly unstable on mobile". — [obsidian-git GitHub](https://github.com/vinzent03/obsidian-git); [Discussion #526 on SSH](https://github.com/Vinzent03/obsidian-git/discussions/526)
- Alternatives: "native-git-bridge" (Android-only, runs the real git binary via Termux, work in progress) and simple-git-sync. — [native git bridge](https://community.obsidian.md/plugins/native-git-bridge); [simple git sync](https://community.obsidian.md/plugins/simple-git-sync)
- AI: Copilot for Obsidian supports Ollama and LM Studio (LM Studio base URL commonly `http://localhost:1234/v1`). Smart Connections offers "Custom Local (OpenAI Format)" and "Local (Ollama)" embeddings. Common pitfall: CORS. You must set `OLLAMA_ORIGINS` or enable CORS in LM Studio's Developer tab. — [obsidian-copilot](https://github.com/logancyang/obsidian-copilot); [NVIDIA blog](https://blogs.nvidia.com/blog/ai-decoded-obsidian); [Using Copilot with Local LLM](https://da5is.github.io/ai/2025/04/27/UsingObsidianCopilotWithLocalLLM.html); [Smart Connections issue #559](https://github.com/brianpetro/obsidian-smart-connections/issues/559)
- Many other local-LLM plugins: ollama-assistant, local-llm-helper, ai-providers, llm-endpoint-manager. — [ollama assistant](https://community.obsidian.md/plugins/ollama-assistant); [ai providers](https://community.obsidian.md/plugins/ai-providers); [local llm helper](https://community.obsidian.md/plugins/local-llm-helper)
- An Obsidian Tasks MCP plugin exists for managing tasks with AI (2026 blog). — [Tasks MCP Plugin blog](https://dss99911.github.io/tools/obsidian/2026/01/06/Obsidian-Tasks-MCP-Plugin.html)

**Logseq (AGPL)**
- File graphs have built-in git auto-commit (commit on close, configurable interval). Auto-commit does not pull or push automatically. — [Softpedia changelog 0.10.x](https://www.softpedia.com/progChangelog/Logseq-Changelog-266238.html); [logseq-ja guide](https://scrapbox.io/logseq-ja/Git%E3%82%92%E7%94%A8%E3%81%84%E3%81%9F%E3%82%B0%E3%83%A9%E3%83%95%E3%81%AE%E7%AE%A1%E7%90%86)
- Android: no git inside the app. Users pull and push manually with MGit, or with Termux plus cron (for example every 15 minutes). — [Logseq forum: git only reliable sync 2025](https://discuss.logseq.com/t/discussion-is-git-the-only-truly-reliable-self-hosted-sync-for-multiple-devices-in-2025/33502); [Logseq-Git-Sync-101](https://gitee.com/apoloye/Logseq-Git-Sync-101); [logseq/git-auto](https://github.com/logseq/git-auto)
- DB version (v2): the new RTC sync is alpha with possible data loss, and backups are recommended. Git sync for a DB graph depends on the "Markdown Mirror" feature plus a custom auto-commit loop. — [chromic.org: Logseq DB and git sync](https://chromic.org/blog/logseq-db-git-sync/)
- Syncthing plus Logseq Android reports: sync-conflict files, stale deletions, "DB version not compatible" errors. One contributor notes that two running instances writing to the same Markdown files cause conflicts. Other users report no issues. — [Logseq forum 10062](https://discuss.logseq.com/t/strange-and-annoying-syncthing-problem/10062); [Logseq forum 8462](https://discuss.logseq.com/t/how-to-sync-your-logseq-graph-across-devices/8462/7)
- AI: ollama-logseq plugin (summarize/expand blocks). — [ollama-logseq](https://www.github.com/omagdy7/ollama-logseq)

**SilverBullet (MIT, web app served locally)**
- The SilverBullet AI plug supports Ollama and any OpenAI-compatible API. Set `useProxy: false` for local services. The plug is "in active development". The forum has reports of Ollama connection errors and earlier v2 incompatibilities. — [ai.silverbullet.md](https://ai.silverbullet.md/); [llms-full.txt](https://ai.silverbullet.md/llms-full.txt); [community thread](https://community.silverbullet.md/t/new-plug-openai-llm-ai-integration/211)
- The silverbullet-git plug has a "Git: Sync" command (commit "Snapshot", pull, push) and timed auto-commit and auto-sync. — [jceb/silverbullet-git](https://github.com/jceb/silverbullet-git)

**Joplin (AGPL; data in SQLite, Markdown inside notes, not a plain folder)**
- The Jarvis plugin (v0.13.x 2026; README mentions 0.14.2) supports offline LLMs via Ollama's OpenAI-compatible endpoint and is "also on mobile". It has had regressions: in July 2025 custom endpoint settings were ignored, and there were "model could not be loaded" errors. — [Jarvis plugin page](https://joplinapp.org/plugins/plugin/joplin.plugin.alondmnt.jarvis/); [Joplin forum thread v0.13.2 2026-05-27](https://discourse.joplinapp.org/t/plugin-jarvis-ai-assistant-also-on-mobile-v0-13-2-2026-05-27/28316/77); [jsdelivr README 0.14.2](https://cdn.jsdelivr.net/npm/joplin-plugin-jarvis@0.14.2/README.md)
- NoteLLM (OpenAI-compatible local server such as Ollama; Markdown editor only). Joplin AI Agent defaults to `http://localhost:11434/v1` and is desktop-only (Joplin 3.6+). — [NoteLLM](https://joplinapp.org/plugins/plugin/home.sword.NoteLLM/); [Joplin AI Agent](https://joplinapp.org/plugins/plugin/com.hugovalim.joplin-ai-agent/)

**Trilium Notes (AGPL; SQLite database, not Markdown files)**
- Built-in LLM features are optional and off by default. The homepage says you can use OpenAI, Anthropic or Google with your own key "or point Trilium at a self-hosted, OpenAI-compatible model". Nothing is sent until you send a message. Third-party review mentions Ollama, LM Studio and a built-in MCP server. — [Trilium docs LLM](https://docs.triliumnotes.org/user-guide/llm); [Trilium privacy](https://docs.triliumnotes.org/user-guide/llm/Privacy); [triliumnotes.org](https://triliumnotes.org/); [promptquorum review (third-party)](https://www.promptquorum.com/power-local-llm/trilium-notes-review); [TriliumNext v0.94.0 release](https://newreleases.io/project/github/TriliumNext/Notes/release/v0.94.0)

**AppFlowy (AGPL)**
- Local AI via Ollama on macOS (M1+), Windows 10+ and Linux. Offline AI was documented as macOS-only, with Windows/Linux in progress. No Android local AI found. — [AppFlowy blog: local AI Ollama](https://appflowy.com/blog/appflowy_local_ai_ollama); [AppFlowy docs on-device AI](https://docs.appflowy.io/docs/appflowy/product/appflowy-ai-on-device)

**Tasks.org (GPL-3.0, Android only)**
- Fully offline, or syncs with Google Tasks, CalDAV or EteSync. The Play Store build gates sync behind a subscription (per Gizmodo, weak source). The F-Droid build is free. — [tasks.org CalDAV](https://tasks.org/caldav); [tasks.org docs](https://tasks.org/docs/sync_caldav); [Gizmodo (low reliability)](https://gizmodo.com/download/tasks-org-to-do-list-tasks)

**Planify**
- Listed on Flathub with Todoist integration (offline, syncs on reconnect). Not on Android. — [Flathub Planify](https://flathub.org/vi/apps/io.github.alainm23.planify)

**todo.txt ecosystem (Sleek desktop + Android apps)**
- 0x54ask (Simpletask fork, F-Droid) works offline with Syncthing. ntodotxt syncs local or via WebDAV. The official Todo.txt Android app needs Dropbox. — [0x54ask F-Droid](https://f-droid.org/packages/com.terokarvinen.x54ask/); [ntodotxt](https://github.com/wencgg/ntodotxt); [todo.txt-android](https://github.com/fazil-zoniversal/todo.txt-android)

### Inferences
- If the app must also be a plain Markdown vault, Obsidian plus plugins (git, Copilot or Smart Connections, Tasks) has the broadest optional-feature coverage. But Obsidian is not OSS, which fails the user's main constraint. SilverBullet is the OSS Markdown alternative with both git and AI plugs, but it is browser-based and has no native Android app (the PWA is unverified here).
- Super Productivity's MCP permissions are the closest thing found to a "read-only AI" switch: turn on only "Read tasks" and "Read task notes". It works with LM Studio as the MCP client, so no data leaves the PC. Its weaknesses are no Markdown storage and no Git sync. Its JSON data in a local-file sync folder could in principle be committed to git by an external script, but that is untested.
- Logseq's git story is good on desktop and weak on Android. The DB version transition adds risk.
- Joplin and Trilium have strong AI stories, but their storage is a database, which conflicts with the "Obsidian-like local Markdown files" preference.

### Gaps
- Kanri: no results found on sync, Android or AI.
- Sleek: desktop AI or git features not checked.
- SilverBullet Android/PWA offline behaviour not verified.
- Planify's CalDAV/Nextcloud support and Linux-only status not verified beyond the Flathub listing.
- No independent confirmation that Jarvis + Ollama works on the latest Joplin version (Dec 2026).
- Exact current Logseq DB-version Android status in Dec 2026 is unverified. Sources say iOS first, Android "coming soon".
- Super Productivity: whether the Android app supports the local MCP endpoint (docs imply desktop only) and full tool list not fetched.

## Which approaches work if data is plain Markdown in a folder (app-independent)?

### Takeaway
A plain Markdown folder opens a generic toolchain. Sync: Git on desktop plus GitSync or GitJournal on Android, or Syncthing-Fork. Mobile editing: Markor, or a Markdown app with built-in git such as GitJournal. Read-only AI: an MCP server with a read-only flag (markdown-vault-mcp) or a small script that reads the files and calls Ollama or LM Studio's OpenAI-compatible API. Every piece is replaceable, which suits a custom Tauri app well.

### Cited Findings
- **GitSync (ViscousPot)**: OSS git client for Android and iOS that syncs a folder with a git remote. It can sync on app open/close (via Accessibility Service), on a schedule, from a quick tile or from a widget. On F-Droid, build 1.8.62 dated 2026-07-31. Won "Gem of the Year 2024" (Obsidian tools). On iOS some features are premium (extra repos, LFS, git-crypt, background sync). Reviews call it "not the most reliable yet but actively maintained". — [GitSync GitHub](https://github.com/ViscousPot/GitSync); [F-Droid GitSync](https://f-droid.org/en/packages/com.viscouspot.gitsync/); [App Store](https://apps.apple.com/app/id6744980427); [Obsidian CN forum](https://forum-zh.obsidian.md/t/topic/45435)
- Pitfall: pushes failed silently until the commit email was set to GitHub's hidden noreply address. — [Obsidian CN forum](https://forum-zh.obsidian.md/t/topic/45435)
- **GitJournal**: mobile-first Markdown notes with transparent commits to any git host over SSH (GitHub, GitLab, Gitea, self-hosted). AGPL. 2026 maintenance status not verified. — [GitJournal GitHub mirror](https://github.com/holazt/GitJournal); [markdownguide.org GitJournal](https://www.markdownguide.org/tools/gitjournal/)
- **Markor**: lightweight Android editor for Markdown and todo.txt, on F-Droid. No git built in, so it is paired with GitJournal or MGit. — [Markor F-Droid](https://f-droid.org/en/packages/net.gsantner.markor/); [dev.to roundup](https://dev.to/dendron/best-mobile-note-taking-apps-for-markdown-21ln)
- **Syncthing-Fork (Android)**: actively maintained by new maintainers (2026). Version 2.1.2.0 added to F-Droid on 2026-07-10. Requests `MANAGE_EXTERNAL_STORAGE` (all-files access) to work around scoped storage. — [F-Droid Syncthing-Fork](https://f-droid.org/en/packages/com.github.catfriend1.syncthingfork); [BasicSync issue #1](https://github.com/chenxiaolong/BasicSync/issues/1); [Syncthing forum: Android 11 all files access](https://forum.syncthing.net/t/android-11-all-files-access-for-the-syncthing-app/14651/37)
- **MCP servers for Markdown vaults**:
  - markdown-vault-mcp (PyPI): generic Markdown vault server with FTS5 plus semantic search and Ollama embeddings. Write tools appear only when `MARKDOWN_VAULT_MCP_READ_ONLY=false`, so it is read-only by default in the example config. Defaults vary by version. — [PyPI markdown-vault-mcp](https://pypi.org/project/markdown-vault-mcp/1.22.0/); [glama](https://glama.ai/mcp/servers/pvliesdonk/markdown-vault-mcp)
  - Obsidian Semantic Search MCP: exposes search, read, index and status only, with no write/delete tools. Uses Ollama bge-m3 and a local SQLite index. — [glama Obsidian Semantic MCP](https://glama.ai/mcp/servers/DalecB/obsidian-semantic-mcp)
  - Ollama has no native MCP support, so a bridge such as mcphost is needed. — [mcpservers.org lwaetzig/obsidian-mcp](https://mcpservers.org/ko/servers/lwaetzig/obsidian-mcp)
  - Vault Cortex: read-write MCP server that works without Obsidian running. — [Obsidian forum](https://forum.obsidian.md/t/vault-cortex-an-open-source-mcp-server-that-gives-ai-tools-read-and-write-access-to-your-obsidian-vault-from-any-device-without-obsidian-running/117995)
- **OpenAI-compatible local endpoints**: Ollama defaults to `http://localhost:11434` (OpenAI-compatible under `/v1`) and LM Studio to `http://localhost:1234/v1`. Plugins disagree on whether `/v1` should be included. — [NVIDIA blog](https://blogs.nvidia.com/blog/ai-decoded-obsidian); [Joplin AI Agent](https://joplinapp.org/plugins/plugin/com.hugovalim.joplin-ai-agent/); [Joplin forum local LLM](https://discourse.joplinapp.org/t/integration-with-local-llm/36214/3)
- **Android AI clients**: the "Ollama App" for Android connects to an Ollama server on the LAN and does not host models itself. Off Grid runs models on-device. — [ollama-app-for-Android](https://github.com/SMuflhi/ollama-app-for-Android-); [Off Grid README](https://raw.githubusercontent.com/off-grid-ai/OGAM/main/README.md)

### Inferences
- Recommended generic stack for a custom or forked Markdown app: desktop app writes Markdown, git auto-commit/pull/push on desktop, GitSync on Android, and Markor or a future own Android app for editing. Read-only AI can be (a) a small script or app feature that reads the Markdown files and POSTs to `{baseUrl}/v1/chat/completions` (Ollama, LM Studio, any OpenAI-compatible server), or (b) a read-only MCP server such as markdown-vault-mcp used from LM Studio or another MCP client.
- "Read-only" is easiest to guarantee when the AI layer gets file contents only as prompt context and has no write tools. Plugin-based AI inside editors (Copilot, Jarvis, SilverBullet AI) usually can insert or modify text, so read-only there depends on user discipline, not enforcement.
- Linking tasks to GitHub issues: only Super Productivity has a built-in import, and it is read-only. For a Markdown-based tool this would need custom code (GitHub REST API, issue URL in task frontmatter). No ready Markdown-native solution was found.

### Gaps
- Did not verify GitJournal's or MGit's 2026 maintenance state, or whether GitJournal's free tier limits repo count.
- No benchmark found of Syncthing vs. git reliability for Markdown task files.
- A ready-made "daily summary from Markdown tasks via Ollama" script was not found as a maintained project. This is likely a small custom job (inference, not verified).

## Gaps and risks (merge conflicts, Android file access, etc.)

### Takeaway
The main risks: (1) concurrent edits causing git merge conflicts or Syncthing `.sync-conflict` files, (2) Android storage restrictions and plugin limits such as isomorphic-git's lack of SSH, memory limits and instability, (3) immature components such as Logseq DB sync, SuperSync beta and the AI plugin regressions, and (4) CORS and endpoint-URL mismatches with local LLM servers.

### Cited Findings
- Syncthing on Android plus Markdown apps: reports of Android-edited notes not reaching desktop and being destructively overwritten, and of conflicts on files edited on only one device. — [Syncthing forum 21350](https://forum.syncthing.net/t/obsidian-notes-modified-on-android-sometimes-not-updated-to-desktop-and-can-get-destructively-overwritten/21350); [Syncthing forum 25954](https://forum.syncthing.net/t/sync-conflicts-when-file-only-edited-on-one-device/25954)
- Two app instances writing to the same Markdown files cause conflicts (Logseq contributor). — [Logseq forum](https://discuss.logseq.com/t/how-to-sync-your-logseq-graph-across-devices/8462/7)
- Super Productivity warns that pointing Syncthing at its local sync folder can cause conflicts. Past GitHub issues include a WebDAV 404 (file had to be created manually) and Dropbox "Conflicting data" (about 3 years old, current status unknown). — [SP Quickstart](https://super-productivity.com/docs/tutorials/configure-data-synchronization/); [ecosyste.ms SP issues](https://issues.ecosyste.ms/hosts/GitHub/repositories/johannesjo%2Fsuper-productivity/issues?page=9)
- isomorphic-git on mobile: no SSH, memory-limited repo size, no rebase, no submodules. An initial clone on Android 14 crashed Obsidian (plugin v2.23.2, possibly fixed). Critics say it ignores sparse checkout and skip-worktree, so a sparse index can look like mass deletions. — [obsidian-git](https://github.com/vinzent03/obsidian-git); [Discussion #526](https://github.com/Vinzent03/obsidian-git/discussions/526)
- Android scoped storage: since Android 11, sync apps need all-files access (`MANAGE_EXTERNAL_STORAGE`) for native filesystem paths. SAF-based access stays scoped. — [Syncthing forum](https://forum.syncthing.net/t/android-11-all-files-access-for-the-syncthing-app/14651/37); [F-Droid Syncthing-Fork](https://f-droid.org/en/packages/com.github.catfriend1.syncthingfork)
- GitSync relies on the Accessibility Service permission for open/close-triggered sync, which is a sensitive permission. — [GitSync GitHub](https://github.com/ViscousPot/GitSync)
- Logseq DB RTC sync is alpha, with data loss possible. — [chromic.org](https://chromic.org/blog/logseq-db-git-sync/)
- Local LLM pitfalls: CORS (`OLLAMA_ORIGINS`, LM Studio CORS toggle), `/v1` suffix confusion, plugin settings ignored after updates (Jarvis July 2025). — [NVIDIA blog](https://blogs.nvidia.com/blog/ai-decoded-obsidian); [Joplin forum Jarvis](https://discourse.joplinapp.org/t/plugin-jarvis-ai-assistant-v0-10-4-2025-07-02/28316?page=7)
- An AI tool's privacy depends on the model provider. Super Productivity notes that whatever the assistant reads goes to its model. — [SP Connect an AI Assistant](https://super-productivity.com/docs/how-to/connect-an-ai-assistant/)

### Inferences
- File layout matters for git-friendliness: one file per project (or per sub-heading) with line-based tasks keeps merges small. One big JSON or SQLite file, as in Super Productivity, Joplin or Trilium, merges badly in git.
- For a single user who rarely edits on two devices at once, git with frequent auto-commit/pull is safer than Syncthing: history makes conflicts recoverable. Syncthing is easier to set up but resolves conflicts with duplicate files.
- A custom Tauri app can enforce read-only AI by design: a local-only HTTP call to a configurable OpenAI-compatible base URL, file contents sent as context, and no tool calls or write APIs exposed. Plugin ecosystems cannot guarantee this.
- An Android version of a Tauri 2 app is technically possible (Tauri 2 targets Android) but was not researched here. Android file access to a shared Markdown folder would face the scoped-storage issues above (unverified for Tauri specifically).

### Gaps
- No quantitative data on how often git or Syncthing conflicts occur for single-user setups.
- Tauri 2 Android filesystem/SAF behaviour for shared folders not researched.
- Security review of the community MCP servers (markdown-vault-mcp etc.) not performed. Their read-only claims come from their own docs.
