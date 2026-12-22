# Claude Code as the Baseline: Design, Architecture, Features, and Criticisms (as of mid-November 2026)

Research date: 2026-11-16. Primary sources are code.claude.com docs, the anthropics/claude-code GitHub repo and CHANGELOG, and Anthropic engineering posts. Items marked **[training-knowledge, not re-fetched]** come from the researcher's prior knowledge of 2025 Anthropic announcements. Their URLs are the known canonical announcement pages, but they were not re-opened in this session, so the report writer should treat them as lower-confidence.

Note on version and date context: the latest CHANGELOG entry seen is **v2.1.325**. A third-party digest dates v2.1.318 to Nov 3, 2026. Claude Code ships releases at a very high cadence, in the 2.1.x series since about early 2026. Most "recent changes" below come from the official weekly "What's new" digest, which runs from Week 13 (Mar 23, 2026) to Week 37 (Sep 7–11, 2026), and from the changelog for Oct–Nov 2026.

---

## 1. Architecture: source availability, runtime, agent loop, tools, edit approach

### Takeaway
Claude Code is a proprietary, closed-source agent harness. It is distributed as native binaries (npm install is deprecated), and its public GitHub repo holds docs, plugins, examples and an issue tracker rather than the core source. The core is one model-driven agentic loop ("gather context → act → verify"). It has a large, fast-growing built-in tool set (about 45 tools by Nov 2026), and file edits use exact `old_string`→`new_string` replacement with a read-before-edit check. The full source was accidentally exposed through an npm source map on Mar 31, 2026, so its internals are now widely analyzed even though it is not open source.

### Cited Findings
- **Repo contents and scale:** The public repo `anthropics/claude-code` contains `.claude-plugin`, `.claude/commands`, `.devcontainer`, `examples`, `mods`, `plugins`, `scripts`, `CHANGELOG.md`, `CLAUDE.md`, `LICENSE.md`, and `SECURITY.md`. No core CLI source directory is visible. It has about 155.8k stars, 25.0k forks and 5k+ open issues. Official plugins are developed in a separate repo, `anthropics/claude-plugins-official`. — [GitHub anthropics/claude-code](https://github.com/anthropics/claude-code)
- **Licensing:** Practitioner comparisons describe Claude Code as "not open source", and as "a closed product with an open plugin surface", in contrast to Codex CLI and OpenCode. The LICENSE.md text could not be retrieved in this session (see Gaps). — [codemyspec.com](https://codemyspec.com/blog/open-source-vs-vendor-locked-ai-coding-tools); [alexcloudstar.com](https://alexcloudstar.com/md/blog/claude-code-alternatives-2026/)
- **Distribution and runtime:** The recommended installs are `curl -fsSL https://claude.ai/install.sh | bash`, Homebrew cask, `irm https://claude.ai/install.ps1 | iex`, and WinGet. `npm install -g @anthropic-ai/claude-code` is marked deprecated. — [GitHub README](https://github.com/anthropics/claude-code)
- **Move to native binaries:** The CLI moved to native binaries in Week 16 (Apr 13–17, 2026). — [What's new](https://code.claude.com/docs/en/whats-new.md)
- **Source-map leak (Mar 31, 2026):** v2.1.88 of `@anthropic-ai/claude-code` on npm shipped a roughly 59.8 MB source map that exposed the unminified TypeScript source. Reports put it at about 512k lines. Claude Code is built with **Bun's bundler**, which emits source maps by default. Anthropic reportedly said no customer data or credentials were exposed, and it steered users to its native installer. — [heise](https://heise.de/-11242079); [InfoQ](https://infoq.com/news/2026/04/claude-code-source-leak); [NodeSource](https://nodesource.com/blog/anthropic-claude-code-source-leak-bun-bug); [The New Stack](https://thenewstack.io/claude-code-source-leak/)
  - Reports disagree on prior incidents. One says earlier 2025 versions (v0.2.8 and v0.2.28) also shipped source maps. These reports are secondary.
- **Agent loop (official description):** The loop has three blended phases, "gather context, take action, verify results." Claude "decides what each step requires based on what it learned from the previous step, chaining dozens of actions together." The user can interrupt with Esc, or queue a steering message that is read "as soon as those [tool] calls finish, within the same turn." Anthropic calls Claude Code "the agentic harness": "the layer around the model that provides the tools and manages the context the model sees." — [How Claude Code works](https://code.claude.com/docs/en/how-claude-code-works.md)
- **Sessions:** Every message, tool use and result is written to plaintext JSONL under `~/.claude/projects/`. This supports resume (`--continue`/`--resume`), forking (`--fork-session`, `/branch`) and rewind. — [How Claude Code works](https://code.claude.com/docs/en/how-claude-code-works.md)
- **Execution environments:** There are three: **Local**, **Cloud** (Anthropic-managed VMs or self-hosted environments), and **Remote Control** (local execution driven from a browser or phone). Interfaces are terminal, desktop app, IDE extensions, claude.ai/code, Remote Control, Slack and CI/CD. "The underlying agentic loop is identical" across them. — [How Claude Code works](https://code.claude.com/docs/en/how-claude-code-works.md)
- **Built-in tools (Nov 2026, official tools reference):**
  - **Core file, exec and web:** `Read`, `Write`, `Edit`, `NotebookEdit`, `Bash`, `PowerShell`, `Monitor`, `WebFetch`, `WebSearch`, `LSP`, `Glob`, `Grep`
  - **Orchestration:** `Agent` (subagents, teammates and forks), `SendMessage`, `ListAgents`, `TaskCreate/Get/List/Update/Stop`, `TodoWrite` (legacy), `Workflow` (dynamic multi-subagent workflows), `Skill`, `ToolSearch`, `WaitForMcpServers`, `ListMcpResourcesTool`, `ReadMcpResourceTool`, `SubagentHandback`
  - **UX and plan:** `AskUserQuestion`, `EnterPlanMode`, `ExitPlanMode`, `EnterWorktree`, `ExitWorktree`
  - **Scheduling:** `CronCreate/Delete/List`, `ScheduleWakeup`, `RemoteTrigger`
  - **Product surfaces:** `Artifact`, `PushNotification`, `SendUserFile`, `SendFeedback`, `ShareOnboardingGuide`, `ReportFindings`, `EndConversation`

  `TaskOutput` was removed in v2.1.277. — [Tools reference](https://code.claude.com/docs/en/tools-reference.md)
- **Glob and Grep are off by default on macOS, Linux and WSL:** "Claude Code leaves Glob and Grep out of the default tool set, and Claude searches with `find` and `grep` through the Bash tool instead. In Claude's shell those two commands run embedded versions of `bfs` and `ugrep`." Glob results are capped at 100 files and sorted by mtime. — [Tools reference](https://code.claude.com/docs/en/tools-reference.md)
- **Edit semantics:** "The Edit tool performs exact string replacement. It takes an `old_string` and a `new_string`... It doesn't use regex or fuzzy matching." Three checks apply:
  - **Read-before-edit.** Opus 4.6, Haiku 4.5 and older models always require a prior read. Newer models may edit an unread file when reading it would need no prompt.
  - **Exact match.** "A single character of whitespace or indentation difference is enough to miss."
  - **Uniqueness.** The `old_string` must match once, or `replace_all: true` must be set.

  Viewing a file with `cat`, `head`, `sed -n`, `grep`, `rg` and similar commands counts as a read. — [Tools reference](https://code.claude.com/docs/en/tools-reference.md)
- **Todo/Task tools are model-dependent:** They are on by default only for Opus 4.7, Sonnet 4.6, Haiku 4.5 and earlier. On newer models "Claude keeps track of multi-step work without a written checklist, and the tools' definitions and reminders take up context" (v2.1.268+). This shows the harness pruning scaffolding as models improve. — [Tools reference](https://code.claude.com/docs/en/tools-reference.md)
- **Code Mode (experimental):** v2.1.323 added an experimental opt-in "Code Mode" in which Claude writes JavaScript to call its tools. — [CHANGELOG](https://raw.githubusercontent.com/anthropics/claude-code/main/CHANGELOG.md)
- **Leaked-source analyses** (The New Stack, akitaonrails, etc.) describe internal structure. — [akitaonrails](https://akitaonrails.com/en/2026/03/31/claude-code-source-code-leaked-what-we-found-inside/); [The New Stack](https://thenewstack.io/claude-code-source-leak/)

### Inferences
- The loop itself is simple: one model-driven loop with tool calls. The complexity is in the harness: tool definitions, permission and classifier layers, context management, and many product surfaces. This matches the "simple single-threaded master loop" description common in 2025 practitioner teardowns. Since 2026, multi-agent features layer on top of it: background subagents, forks, agent teams, Workflow, and cross-session messaging.
- Two tool-set changes are notable design shifts toward "fewer, more general tools", driven by stronger models: removing Glob/Grep in favor of Bash with embedded fast search tools, and dropping TodoWrite for newer models. The open-source agents differ in how much they do this.
- Closed source plus a public issue tracker and an open plugin/skills format is a deliberate split. The extension surface is open, the harness is not.

### Gaps
- The exact LICENSE.md text was not retrieved. It is commonly described as proprietary, under Anthropic commercial terms. The writer should confirm it before quoting.
- No primary Anthropic statement on the source-map leak was retrieved; only secondary reporting.
- The "simple single-threaded loop" phrasing comes from 2025 practitioner analyses (e.g., PromptLayer/MinusX blog posts) that were not re-fetched. The official docs describe the loop but don't use that phrase.
- Whether the leaked code confirmed the Ink/React TUI in 2026 was not verified this session. Ink/React TypeScript was widely reported in 2025. **[training-knowledge]**

---

## 2. Context management: CLAUDE.md, memory, compaction, caching, context windows, subagents

### Takeaway
Claude Code manages context in layers:
- persistent instructions (CLAUDE.md hierarchy, AGENTS.md fallback, path-scoped rules)
- an auto-memory file (MEMORY.md)
- automatic summarization-based compaction, with user-directed `/compact` and "Summarize up to here"
- deferred or lazy loading (MCP tool search on by default, skills load bodies on demand)
- prompt caching (5-minute vs 1-hour TTL buckets)
- context isolation through subagents and forks

By late 2026 the default models have native 1M-token windows.

### Cited Findings
- **CLAUDE.md:** It stores project instructions and conventions. "If your repository has an AGENTS.md for other coding agents, Claude can read that in place of a CLAUDE.md." Subdirectory CLAUDE.md files and path-scoped rules load when Claude views files in those paths, including via `cat`/`grep` through Bash. — [How Claude Code works](https://code.claude.com/docs/en/how-claude-code-works.md); [Tools reference](https://code.claude.com/docs/en/tools-reference.md)
- **Auto memory:** "Learnings Claude saves automatically as you work... The first 200 lines or 25KB of MEMORY.md, whichever comes first, load at the start of each session." — [How Claude Code works](https://code.claude.com/docs/en/how-claude-code-works.md)
- **Compaction:** Claude Code "compacts the conversation into a summary." Early instructions can be lost, so persistent rules belong in CLAUDE.md. Compaction can be steered with a "Compact Instructions" section or `/compact focus on ...`. Thrash protection stops auto-compacting "after a few attempts" when a single huge output refills context. — [How Claude Code works](https://code.claude.com/docs/en/how-claude-code-works.md)
- **Rewind summaries:** Week 20 (May 2026) added "Summarize up to here" in the Rewind menu, which compresses earlier context. Week 26 (Jun 2026) let `/rewind` resume from before `/clear`. — [What's new](https://code.claude.com/docs/en/whats-new.md)
- **Compaction controls:** In v2.1.311 (Oct 26, 2026) `DISABLE_COMPACT` can only turn compaction off. In v2.1.316, auto-compact assumes a 200K window for unrecognized models. In v2.1.323 the assumed window for unrecognized model IDs changed to 1M (`CLAUDE_CODE_DISABLE_1M_CONTEXT=1` restores 200K). In v2.1.325, `CLAUDE_CODE_MAX_CONTEXT_TOKENS` sets the window for unrecognized `claude-` IDs. — [claude-world digest](https://claude-world.com/articles/claude-code-november-2026-whats-new/); [CHANGELOG](https://raw.githubusercontent.com/anthropics/claude-code/main/CHANGELOG.md)
- **MCP tool search:** "MCP tool definitions are deferred by default and loaded on demand via tool search, so only tool names and server instructions consume context until Claude uses a specific tool." — [How Claude Code works](https://code.claude.com/docs/en/how-claude-code-works.md)
- **Skills progressive disclosure:** "Claude sees skill descriptions at session start, but the full content only loads when a skill is used." `disable-model-invocation: true` hides descriptions entirely. `/skill-doctor` (Week 36, Sep 2026) shows each skill's context cost and usage. — [How Claude Code works](https://code.claude.com/docs/en/how-claude-code-works.md); [What's new](https://code.claude.com/docs/en/whats-new.md)
- **Subagents isolate context:** "Subagents work in their own context window... the subagent's tool calls stay out of your context, and Claude gets back a summary." A **fork** instead starts with a copy of the conversation. Fork mode became default-on in interactive sessions in Week 33 (Aug 2026). Subagents run in the background by default since Week 27 (late Jun 2026). Sub-agents can spawn sub-agents, with background chains capped at 5 levels, since Week 24 (Jun 2026). — [How Claude Code works](https://code.claude.com/docs/en/how-claude-code-works.md); [What's new](https://code.claude.com/docs/en/whats-new.md)
- **Prompt caching:** In-process teammate and subagent requests fall outside the main conversation's cache TTL bucket. Their cache holds 5 minutes by default; `subagentPromptCacheTtl: "1h"` extends it, and the API bills 1-hour cache writes at a higher rate. `/cd` (Week 24) moves the working directory "without rebuilding the prompt cache". — [Agent teams](https://code.claude.com/docs/en/agent-teams.md); [What's new](https://code.claude.com/docs/en/whats-new.md)
- **Context window sizes (Nov 2026):**
  - **Claude Sonnet 5** (Week 27, Jun 29–Jul 3, 2026): "native 1M-token context window", adaptive thinking on by default.
  - **Claude Opus 5** (Week 30, Jul 2026): 1M context.
  - **Claude Fable 5.1** (Week 36): 1M context.
  - **Claude Fable 5.2:** default Fable model with 1M context (v2.1.321).
  - **Opus 5.5, Sonnet 5.5 and Haiku 5.5** appear in the Oct 2026 changelog (`ultrathink` → `xhigh` effort).

  — [What's new](https://code.claude.com/docs/en/whats-new.md); [CHANGELOG](https://raw.githubusercontent.com/anthropics/claude-code/main/CHANGELOG.md); [claude-world digest](https://claude-world.com/articles/claude-code-november-2026-whats-new/)
- **Context visibility:** `/context` shows what is using space. — [How Claude Code works](https://code.claude.com/docs/en/how-claude-code-works.md)
- **Earlier context-engineering framing:** Anthropic's engineering post "Effective context engineering for AI agents" (Sep 2025) describes compaction, structured note-taking, sub-agent architectures, and "just-in-time" retrieval via tools (glob/grep) over pre-indexed RAG. — [Anthropic Engineering](https://www.anthropic.com/engineering/effective-context-engineering-for-ai-agents) **[training-knowledge, not re-fetched]**

### Inferences
- Claude Code deliberately does **agentic search** (grep/find through Bash) rather than embedding-based codebase indexing. Most of its context design follows from that choice: deferred tools, lazy skills, and subagents as "context garbage collectors". Some open-source agents (and Cursor) take a different approach with repo maps (Aider) or indexes.
- 1M-token native windows on the defaults (Sonnet 5, Opus 5) reduce how often compaction triggers. Compaction controls are still being tuned in Oct–Nov 2026, though, which suggests long-session quality is still an active problem.

### Gaps
- The full CLAUDE.md precedence order (managed policy → user → project → local, imports via `@path`) was not re-fetched from the memory docs page this session.
- The exact auto-compact trigger threshold (percent of window) is not documented in the pages fetched.

---

## 3. Safety: permission modes, rules, sandboxing, hooks, checkpoints

### Takeaway
Claude Code's safety model has several layers:
1. Permission modes, cycled with Shift+Tab: **Auto** (a classifier, the default for new sessions since Aug 2026), **Manual/default**, **Accept edits**, **Plan**, plus `dontAsk` and `bypassPermissions`.
2. Allow, ask and deny rules down to tool parameters, plus managed (enterprise) settings.
3. An opt-in OS-level Bash sandbox (Seatbelt; bubblewrap + socat proxy) whose runtime **is open source** (`@anthropic-ai/sandbox-runtime`).
4. Hooks.
5. File checkpoints/rewind.

### Cited Findings
- **Permission modes:**
  - **Auto:** "a classifier reviews most actions in the background and blocks the risky ones instead of asking you." From v2.1.283 it is the built-in starting mode for interactive terminal and VS Code sessions.
  - **Manual:** asks before edits and shell commands.
  - **Accept edits:** edits and common filesystem commands run without prompting.
  - **Plan:** explores and proposes without editing.

  — [How Claude Code works](https://code.claude.com/docs/en/how-claude-code-works.md)
- **Auto mode timeline:**
  - Research preview in Week 13 (Mar 23–27, 2026): "the middle ground between approving everything and `--dangerously-skip-permissions`."
  - Pro plan plus Sonnet 4.6 support in Week 21 (May 2026).
  - Bedrock, Vertex (Google Cloud Agent Platform) and Foundry for Opus 4.7/4.8 in Week 23 (Jun 2026).
  - Blocks destructive git commands in Week 25.
  - Blocks transcript tampering and asks before `rm -rf` on unresolved variables in Week 28.
  - Hard deny rules in Week 19.
  - Became the default for new sessions on Pro, Max and Team from Aug 14, 2026 (Week 32).

  — [What's new](https://code.claude.com/docs/en/whats-new.md)
- **Auto-mode controls:** `CLAUDE_CODE_AUTO_MODE_SERVER` (v2.1.319) controls the server-side check, including behind LLM gateways. "Calls the server can't check are asked about or denied." — [CHANGELOG](https://raw.githubusercontent.com/anthropics/claude-code/main/CHANGELOG.md)
- **Inter-agent trust:** In auto mode the classifier "treats an approval claim relayed from another agent as untrusted input" and reviews each inter-agent message before delivery. A teammate "can't approve a permission prompt or supply consent on your behalf." — [Agent teams](https://code.claude.com/docs/en/agent-teams.md)
- **Permission rules:** Rule syntax is tool-scoped: `Bash(npm run *)`, `Read(~/secrets/**)`, `Edit(/src/**)`, `WebFetch(domain:example.com)`, `Agent(Explore)`, `Skill(deploy *)`. Since Week 25 (Jun 2026), deny and ask rules can match tool parameters (`Tool(param:value)`, e.g., `Agent(model:opus)`). — [Tools reference](https://code.claude.com/docs/en/tools-reference.md); [What's new](https://code.claude.com/docs/en/whats-new.md)
- **New permission settings:**
  - `permissions.denyInsteadOfPrompting` (v2.1.319)
  - `permissions.blockWritesOutsideWorkingDirectories` (v2.1.314)
  - `--restricted`, which starts without command-running tools or user/project settings, for eval harnesses (Week 35)
  - `--safe-mode`, which disables all customizations (Week 24)
  - In acceptEdits mode, a prompt before writing files that can run code (Week 23)

  — [CHANGELOG](https://raw.githubusercontent.com/anthropics/claude-code/main/CHANGELOG.md); [claude-world digest](https://claude-world.com/articles/claude-code-november-2026-whats-new/); [What's new](https://code.claude.com/docs/en/whats-new.md)
- **Sandbox basics:** The sandbox is an OS-enforced boundary around Bash, PowerShell and Monitor and their child processes. It is **off by default** and enabled with `/sandbox` or `sandbox.enabled: true`.
  - **macOS:** Seatbelt.
  - **Linux/WSL2:** bubblewrap plus `socat` relaying to a local proxy, with an optional seccomp filter that blocks Unix sockets.
  - **Native Windows:** commands run **unsandboxed**. WSL1 is unsupported.

  — [Sandboxing docs](https://code.claude.com/docs/en/sandboxing.md)
- **Sandbox policies:**
  - **Writes:** allowed to the working directory, a temp directory and added directories. Protected paths are always denied: `.claude` settings, hooks, `.mcp.json`, shell rc files, and `.git` hooks and config.
  - **Reads:** "allowed for most of the machine by default, including `~/.ssh` and `~/.aws/credentials`" unless restricted.
  - **Network:** a proxy with an allowlist (`network.allowedDomains`) that starts empty. UDP, QUIC and ICMP are blocked. The default proxy does not inspect TLS.

  — [Sandboxing docs](https://code.claude.com/docs/en/sandboxing.md)
- **Sandbox caveats:**
  - These run outside the sandbox: file tools (Read, Edit, WebFetch), hooks, local MCP servers, LSP servers and status line.
  - Claude can retry with `dangerouslyDisableSandbox` unless `allowUnsandboxedCommands: false`.
  - Docker, watchman, and git-over-SSH on macOS are incompatible.

  — [Sandboxing docs](https://code.claude.com/docs/en/sandboxing.md)
- **Sandbox runtime is open source:** "The sandbox is built on `@anthropic-ai/sandbox-runtime`, which is open source", and it can wrap the whole Claude Code process. The launch post (Oct 20, 2025) released it as an open-source research preview at `anthropic-experimental/sandbox-runtime` and encouraged other agent teams to adopt it. — [Sandboxing docs](https://code.claude.com/docs/en/sandboxing.md); [Anthropic Engineering: Claude Code sandboxing](https://www.anthropic.com/engineering/claude-code-sandboxing)
- **Sandbox motivation and metric:** The sandbox "safely reduces permission prompts by 84%" (internal usage). The threat model is prompt injection: modifying system files, exfiltration, malware download. For Claude Code on the web, git credentials and signing keys stay outside the sandbox. A git proxy validates scoped credentials and the operation (e.g., push only to the configured branch) before attaching the real token. — [Anthropic Engineering](https://www.anthropic.com/engineering/claude-code-sandboxing)
- **Sandbox default changed (v2.1.325, Nov 2026):** "Sandboxed Bash commands now follow the normal permission flow by default." `sandbox.autoAllowBashIfSandboxed: true` restores prompt-free runs. The sandbox also refuses writes to `.claude` settings, skills, agents, commands and hooks in added directories. — [CHANGELOG](https://raw.githubusercontent.com/anthropics/claude-code/main/CHANGELOG.md)
- **Checkpoints:** "Before Claude edits a file, it snapshots the current contents." Esc Esc or `/rewind` restores. Checkpoints are separate from git and only cover file edits; remote side effects can't be checkpointed. In v2.1.309, edits made through `sed -i` in Bash are not restored by `/rewind`. — [How Claude Code works](https://code.claude.com/docs/en/how-claude-code-works.md); [claude-world digest](https://claude-world.com/articles/claude-code-november-2026-whats-new/)
- **Hooks:** Hooks gate behavior deterministically. Examples:
  - The agent-team events `TeammateIdle`, `TaskCreated` and `TaskCompleted`, where exit code 2 blocks and sends feedback.
  - Conditional `if` hooks (Week 13).
  - Hooks see `effort.level` (Week 19).
  - Agent SDK hook callbacks accept `onFailure: "block"` (v2.1.317).
  - A cap of 24 concurrent prompt/agent hooks (v2.1.312).

  — [Agent teams](https://code.claude.com/docs/en/agent-teams.md); [What's new](https://code.claude.com/docs/en/whats-new.md); [claude-world digest](https://claude-world.com/articles/claude-code-november-2026-whats-new/)

### Inferences
- Claude Code's safety story is now **classifier-first**: auto mode is the default. Codex CLI is sandbox-first, with OS sandboxing on by default plus approval policies. Many open-source agents rely on prompts, containers or Docker (e.g., OpenHands). This is a meaningful design contrast for the study.
- The sandbox runtime is one of the few open-sourced pieces of Claude Code. It is reusable by other agents, which narrows the "closed" critique for this layer specifically.
- Auto mode relies on an Anthropic server-side classifier. That couples safety to Anthropic infrastructure, a lock-in aspect that open-source agents avoid.

### Gaps
- The auto-mode classifier's model, false-positive/negative rates, or published evals were not found.
- The "Security limitations" section of the sandboxing page was truncated in retrieval.

---

## 4. Extensibility: MCP, commands, hooks, subagents, skills, plugins, SDK, headless, CI, IDE, web, desktop

### Takeaway
Claude Code has arguably the broadest extension surface of any coding agent:
- MCP, with tool search, `claude mcp login`, background MCP tasks and MCP Apps
- slash commands merged into **Skills**; the Agent Skills standard was donated to the Linux Foundation's Agentic AI Foundation on Oct 22, 2026
- hooks; subagents; agent teams (experimental)
- **plugins and marketplaces**, plus a new "mods" layer and `claude plugin eval`
- output styles; the Claude Agent SDK; headless `-p`
- GitHub Actions, PR auto-fix, Routines and `/ultrareview`
- VS Code/JetBrains integrations, Claude Code on the web, Desktop (macOS, Windows, Linux beta), Remote Control, Slack, Chrome, and Artifacts

### Cited Findings
- **Extension layers:** Skills, MCP, hooks and subagents "form a layer on top of the core agentic loop." Skills run "through the existing `Skill` tool rather than adding a new tool entry", and custom tools come via MCP. — [How Claude Code works](https://code.claude.com/docs/en/how-claude-code-works.md); [Tools reference](https://code.claude.com/docs/en/tools-reference.md)
- **2025 milestones [training-knowledge, not re-fetched]:**
  - Hooks launched around Jun 30, 2025, and custom subagents in Jul 2025.
  - Claude Code 2.0 on Sep 29, 2025, alongside Sonnet 4.5, added checkpoints/rewind and a native VS Code extension. The Claude Code SDK was renamed the **Claude Agent SDK**. — [Anthropic news](https://www.anthropic.com/news/enabling-claude-code-to-work-more-autonomously); [Building agents with the Claude Agent SDK](https://www.anthropic.com/engineering/building-agents-with-the-claude-agent-sdk)
  - **Plugins and marketplaces** (public beta) on Oct 9, 2025. — [Anthropic news](https://www.anthropic.com/news/claude-code-plugins)
  - **Agent Skills** on Oct 16, 2025. — [Anthropic news](https://www.anthropic.com/news/skills)
  - **Claude Code on the web** on Oct 20, 2025. — [Anthropic news](https://www.anthropic.com/news/claude-code-on-the-web)
  - Agent Skills published as an open standard (agentskills.io) in Dec 2025.
- **Agent Skills donation:** Anthropic donated the Agent Skills standard to the Agentic AI Foundation (Linux Foundation) on Oct 22, 2026. — [claude-world digest](https://claude-world.com/articles/claude-code-november-2026-whats-new/) (secondary; primary announcement not fetched)
- **Plugin evolution in 2026:**
  - Plugins load from `.zip` and URLs (`--plugin-url`) since Week 19.
  - `/plugin list` (Week 23).
  - `claude plugin eval` runs a plugin against test cases with a no-plugin baseline (Week 37, Sep 2026).
  - `engines["claude-code"]` version ranges and TypeScript hooks-module type-checking (v2.1.323).
  - Plugin MCP bundles (`.mcpb`/`.dxt`) (v2.1.325).
  - Custom themes via plugin (Week 17).
  - A "mods" layer is referenced in docs and changelog (e.g., the `agent.spawn` hook and `$.model.fork`).
  - Code intelligence (LSP) is delivered **as plugins**.

  — [What's new](https://code.claude.com/docs/en/whats-new.md); [CHANGELOG](https://raw.githubusercontent.com/anthropics/claude-code/main/CHANGELOG.md); [Tools reference](https://code.claude.com/docs/en/tools-reference.md)
- **MCP in 2026:**
  - Tool search is deferred by default.
  - Per-tool MCP result-size override up to 500K (Week 14).
  - `claude mcp login/logout` (Week 26).
  - MCP tasks run as background tasks (v2.1.319).
  - Published artifacts can call each viewer's own MCP connectors (Week 29).

  — [What's new](https://code.claude.com/docs/en/whats-new.md); [CHANGELOG](https://raw.githubusercontent.com/anthropics/claude-code/main/CHANGELOG.md)
- **Multi-agent features:**
  - **Agent teams** are "experimental and disabled by default" (`CLAUDE_CODE_EXPERIMENTAL_AGENT_TEAMS=1`). A lead session works with teammates through a shared task list (file-locked claiming) and per-agent JSON mailboxes under `~/.claude/teams/`. Display is in-process or split panes (tmux/iTerm2). Teams "use significantly more tokens."
  - Limitations: no resume of in-process teammates, one team per session, no nested teams, a fixed lead, task status can lag.
  - **Dynamic workflows** orchestrate "dozens to hundreds of subagents from a script Claude writes" (Week 22, May 2026).
  - **Cross-session messaging** (Week 32).
  - **Agent view** (`claude agents`, Week 20).
  - `/goal` continues until a condition holds (Week 20).
  - `/loop` and cron tools.

  — [Agent teams](https://code.claude.com/docs/en/agent-teams.md); [What's new](https://code.claude.com/docs/en/whats-new.md)
- **Cloud and CI:**
  - **Routines** (cloud agents triggered by schedule, GitHub event or API) in Week 16, Apr 2026.
  - **Ultraplan** (cloud planning with a web review editor) in Week 15.
  - **`/ultrareview`**, a "fleet of bug-hunting agents" in the cloud, in Week 17, with `claude ultrareview` for CI in Week 18.
  - PR auto-fix on web in Week 13, and `/autofix-pr` in Week 15.
  - **Self-hosted environments** for cloud sessions (public beta, Team/Enterprise) in Week 32.
  - GitHub Actions/CI/CD is listed as an interface.

  — [What's new](https://code.claude.com/docs/en/whats-new.md); [How Claude Code works](https://code.claude.com/docs/en/how-claude-code-works.md)
- **Desktop, IDE and other surfaces:**
  - Computer use in the Desktop app (Week 13) and the CLI (Week 14, research preview).
  - In-app browser on Desktop (Week 28).
  - iOS Simulator pane (Week 30).
  - Desktop on Linux beta (Week 27).
  - CLI sessions resume in Desktop (Week 35).
  - Claude in Chrome GA (Week 27).
  - VS Code Focus view (Week 32).
  - Remote Control with phone device cards (Week 34).
  - Mobile push notifications (Week 16).
  - Artifacts, shareable live pages (Week 25, beta Team/Enterprise).
  - `/design` artboards (Week 34).
  - Screen-reader mode (Week 29).

  — [What's new](https://code.claude.com/docs/en/whats-new.md)
- **Output styles:** A built-in **Concise** output style was added in Week 34, and output-style instructions are injected as system context. — [What's new](https://code.claude.com/docs/en/whats-new.md); [How Claude Code works](https://code.claude.com/docs/en/how-claude-code-works.md)
- **Agent SDK and headless:** The Agent SDK exposes the same `allowedTools`/`tools` options as the CLI, and the `RemoteTrigger` input reference lives in the SDK TypeScript docs. Headless `claude -p` exits 1 on startup or transcript-write failure (v2.1.314, v2.1.317). Agent teams don't spawn in `-p`/SDK sessions. — [Tools reference](https://code.claude.com/docs/en/tools-reference.md); [claude-world digest](https://claude-world.com/articles/claude-code-november-2026-whats-new/); [Agent teams](https://code.claude.com/docs/en/agent-teams.md)
- **Windows:** Git Bash is no longer required, and PowerShell becomes the shell tool when Bash is absent (Week 18). — [What's new](https://code.claude.com/docs/en/whats-new.md)

### Inferences
- Claude Code's moat is increasingly **product surface and integration** rather than the CLI loop: cloud VMs, routines, ultrareview, Desktop, mobile, Chrome, artifacts and Slack. Open-source agents mostly can't match this breadth because it depends on a hosted backend.
- Skills (now an LF-governed standard), MCP (donated earlier to AAIF) and AGENTS.md compatibility mean the **content formats** are portable even though the harness isn't. Open-source agents (Codex CLI, Gemini CLI, OpenCode, Goose, etc.) can and do consume the same skills and MCP servers.

### Gaps
- The JetBrains plugin's current status was not verified this session.
- The GitHub Actions (`anthropics/claude-code-action`) feature set was not re-fetched.
- Official dates for 2025 milestones (hooks, subagents, plugins, skills, web) are from training knowledge, not re-verified.

---

## 5. Model support

### Takeaway
Officially Claude-only: Anthropic API, Amazon Bedrock (including "Mantle" and "Claude Platform on AWS"), Google Cloud Vertex / "Agent Platform", and Microsoft Foundry. Gateways (LiteLLM-style, or Anthropic's own "Claude apps gateway") are supported for routing to Claude. Anthropic "doesn't support routing Claude Code to non-Claude models through any gateway". In practice, people still point `ANTHROPIC_BASE_URL` at Anthropic-format proxies serving other models, and Claude Code has added handling for unrecognized model IDs.

### Cited Findings
- **Official stance on gateways:** "Any gateway that exposes a supported API format works. Anthropic doesn't endorse, maintain, or audit third-party gateway products, and doesn't support routing Claude Code to non-Claude models through any gateway." `allowedProviders` can pin managed machines to one endpoint (v2.1.285+). — [LLM gateway docs](https://code.claude.com/docs/en/llm-gateway.md)
- **Gateway billing:** Gateway or API-key credentials replace the subscription login, so "the subscription's usage limits don't apply" and traffic is billed per token. — [LLM gateway docs](https://code.claude.com/docs/en/llm-gateway.md)
- **Handling of non-standard model IDs:**
  - Unrecognized model names on third-party providers get a shorter system prompt (v2.1.312).
  - Dotted model IDs behind gateways no longer inherit an older model's limits (v2.1.314).
  - `/model` warns on unrecognized models (v2.1.316).
  - The default assumed context for unrecognized IDs is 1M (v2.1.323), with `CLAUDE_CODE_MAX_CONTEXT_TOKENS` (v2.1.325).
  - Task tools are left out for "a custom model name served through an LLM gateway."

  — [claude-world digest](https://claude-world.com/articles/claude-code-november-2026-whats-new/); [CHANGELOG](https://raw.githubusercontent.com/anthropics/claude-code/main/CHANGELOG.md); [Tools reference](https://code.claude.com/docs/en/tools-reference.md)
- **Provider and model management:** A signed model catalog loads on Bedrock, Mantle, Vertex and Foundry (v2.1.311). `fallbackModel` takes up to three fallbacks (Week 24). Foundry falls back to an older model in the family (v2.1.314). — [claude-world digest](https://claude-world.com/articles/claude-code-november-2026-whats-new/); [What's new](https://code.claude.com/docs/en/whats-new.md)
- **Model timeline:**
  - Opus 4.7, new `xhigh` effort (Week 16, Apr 2026)
  - Opus 4.8, default for Max/API (Week 22, May 2026)
  - Sonnet 5, default for Pro/Team Standard/Enterprise seats (Week 27, Jul 2026)
  - Opus 5 (Week 30, Jul 2026)
  - Fable 5.1 (Week 36, Sep 2026) and Fable 5.2 (v2.1.321)
  - Opus/Sonnet/Haiku 5.5 (by Oct 2026)

  Opus 4.8 fast mode is deprecated and will be removed on Nov 30, 2026. — [What's new](https://code.claude.com/docs/en/whats-new.md); [claude-world digest](https://claude-world.com/articles/claude-code-november-2026-whats-new/)

### Inferences
- The changelog keeps adding handling for "unrecognized model IDs": shorter prompt, context-window overrides, Task-tool omission. That suggests non-Anthropic or custom-model use behind gateways is common enough to engineer for, while staying officially unsupported.
- Versus OpenCode, Cline/Roo/Kilo, Aider, Goose and OpenHands, which are model-agnostic by design, Claude Code's single-vendor model support is its clearest structural difference.

### Gaps
- No primary source was retrieved on specific community workarounds (claude-code-router, LiteLLM to GPT/Gemini/DeepSeek/Kimi/GLM Anthropic-compatible endpoints) and how widely they're used in 2026. Several Chinese model vendors offered Anthropic-compatible endpoints for Claude Code in 2025 **[training-knowledge]**; current status not verified.

---

## 6. Recent changes, 2025–2026 (timeline)

### Takeaway
2025 built the extension platform: hooks, subagents, the SDK, plugins, skills, web, sandbox. 2026 moved toward **autonomy and orchestration**: auto mode as default, background subagents, forks, agent teams, dynamic workflows, cross-session messaging, routines, ultrareview and computer use. It also added **multi-surface presence** (Desktop/Linux, mobile, Chrome, artifacts, self-hosted cloud) and **enterprise control** (gateways, managed settings, version pinning).

### Cited Findings (dated)
- **2025 [training-knowledge, not re-fetched]:**
  - Feb 24: research preview with Claude 3.7 Sonnet.
  - May 22: GA with Claude 4.
  - Jun–Jul: hooks and subagents.
  - Late Aug: weekly usage limits introduced.
  - Sep 29: Claude Code 2.0, checkpoints, VS Code extension, Agent SDK rename. — [Anthropic news](https://www.anthropic.com/news/enabling-claude-code-to-work-more-autonomously)
  - Oct 9: plugins.
  - Oct 16: Skills.
  - Oct 20: web and sandboxing; the sandboxing date is confirmed by the fetched [engineering post](https://www.anthropic.com/engineering/claude-code-sandboxing).
- **Week 13 (Mar 23–27, 2026):** auto mode preview, Desktop computer use, PR auto-fix on web, transcript search, PowerShell tool, conditional hooks.
- **Mar 31, 2026:** source-map leak. — [heise](https://heise.de/-11242079)
- **Week 14:** CLI computer use, flicker-free alt-screen rendering, MCP 500K results.
- **Week 15:** Ultraplan, Monitor tool, self-paced `/loop`, `/team-onboarding`.
- **Week 16:** Opus 4.7 with `xhigh`, Routines, mobile push, native binaries.
- **Week 17:** `/ultrareview` preview, web redesign.
- **Week 18:** no Git Bash requirement on Windows, `claude ultrareview` CI.
- **Week 19:** plugins from zip/URL, worktree baseRef, hard deny rules.
- **Week 20:** agent view, `/goal`, "Summarize up to here".
- **Week 21:** auto mode on Pro, `/usage` breakdown, `/code-review`.
- **Week 22:** Opus 4.8, dynamic workflows, security-guidance plugin, fast mode.
- **Week 23:** auto mode on 3P clouds, version requirements.
- **Week 24:** `/cd`, nested subagents (5 deep), `--safe-mode`, `fallbackModel`.
- **Week 25:** Artifacts, param-level deny rules, auto mode blocks destructive git.
- **Week 26:** `claude mcp login`, background subagent prompts surfaced.
- **Week 27:** Sonnet 5 (1M), Chrome GA, background subagents by default, Desktop Linux beta.
- **Week 28:** in-app browser, `/doctor`.
- **Week 29:** artifacts with MCP, screen-reader mode, `/fork`.
- **Week 30:** Opus 5, iOS Simulator pane, Claude Security plugin, background `/code-review`.
- **Week 32:** cross-session messaging, self-hosted environments, **auto mode default from Aug 14**, VS Code Focus view.
- **Week 33:** auto-continue after limits on Desktop, fork mode default, GitLab support.
- **Week 34:** `/design`, Concise output style, Remote Control device cards.
- **Week 35:** Desktop `/resume` of CLI sessions, `--restricted`.
- **Week 36:** Fable 5.1, background computer use, `/skill-doctor`.
- **Week 37:** `claude plugin eval`, `maxEffortLevel`.

  (Week 13 through Week 37 entries: [What's new](https://code.claude.com/docs/en/whats-new.md))
- **Oct 22–Nov 3, 2026 (v2.1.308–2.1.318):**
  - `ultrathink` → `xhigh` on the 5.5 models.
  - Signed model catalog.
  - `blockWritesOutsideWorkingDirectories`.
  - Opus 4.8 fast-mode deprecation, removal Nov 30.
  - `CLAUDE_CODE_SUBAGENT_EFFORT`.
  - Asks before a tool sends the account email.
  - Sign-in expiry warnings.
  - Agent Skills donated to AAIF (Oct 22).

  — [claude-world digest](https://claude-world.com/articles/claude-code-november-2026-whats-new/)
- **Nov 2026 (v2.1.319–2.1.325):**
  - Background MCP tasks, `denyInsteadOfPrompting`.
  - Fable 5.2 default.
  - Code Mode (experimental).
  - Unrecognized models default to 1M.
  - Sandboxed Bash returns to the normal permission flow by default.

  — [CHANGELOG](https://raw.githubusercontent.com/anthropics/claude-code/main/CHANGELOG.md)

### Inferences
- What the changes were meant to support:
  - **Skills and plugins:** packaging and distributing team workflows while keeping context lean.
  - **Sandbox and auto mode:** cutting approval fatigue for long autonomous runs.
  - **Background, fork, teams, workflows and cross-session features:** parallelism and long-horizon work.
  - **Web, Routines, Remote Control and mobile:** asynchronous, unattended agents.
  - **Gateways, managed settings and version ranges:** enterprise governance.
- The release cadence is several versions per week (over 300 patch versions in 2.1.x). Practitioners cite it as both a strength (fast iteration) and a stability and regression risk; see the 5k+ open issues.

### Gaps
- The CHANGELOG has no dates in-file. Dates come from the official weekly digest or third-party trackers.
- No official digest entries were found after Week 37 (Sep 2026); Oct–Nov coverage relies on the changelog and one third-party digest.

---

## 7. Known criticisms vs open-source agents, and benchmark standing

### Takeaway
The main criticisms:
- closed source, made more visible by the Mar 2026 leak
- vendor and model lock-in
- opaque or shifting **usage limits**, with Anthropic blocking subscription OAuth for third-party harnesses (OpenCode, OpenClaw) in early 2026
- dependence on Anthropic cloud services for many features
- a sandbox that is off by default and absent on native Windows
- LSP only via plugins and inactive in cloud sessions
- a heavy, fast-moving surface

Its strengths are model-plus-harness co-design, top-tier output quality in practitioner tests, and unmatched breadth of surfaces and extension formats. On Terminal-Bench 2.0, current tops are held by other harnesses (Codex CLI + GPT-5.5 around 82%, and research harnesses on Claude models), not the shipping Claude Code CLI. Leaderboard data could not be verified directly.

### Cited Findings
- **Closed source:** Comparisons note that anyone wanting to "read the harness, fork it, or audit what it sends needs a different tool". Codex CLI is "fully open-source", while Claude Code is "a closed product with an open plugin surface". — [codemyspec.com](https://codemyspec.com/blog/open-source-vs-vendor-locked-ai-coding-tools); [alexcloudstar.com](https://alexcloudstar.com/md/blog/claude-code-alternatives-2026/)
- **Third-party OAuth lock-out:**
  - Around Jan 9, 2026, Anthropic deployed server-side checks blocking third-party tools such as OpenCode from authenticating with Pro/Max subscription OAuth.
  - On Feb 19, 2026, docs reportedly clarified that using subscription OAuth tokens in third-party tools violates the terms.
  - In Mar 2026, OpenCode reportedly removed Anthropic OAuth after legal requests (PR #18186).
  - In Apr 2026, enforcement extended to other harnesses (OpenClaw).

  Secondary sources only; Anthropic's own wording was not retrieved. — [VentureBeat](https://venturebeat.com/ai/anthropic-cracks-down-on-unauthorized-claude-usage-by-third-party-harnesses/); [Gigazine](https://gigazine.net/gsc_news/en/20260220-anthropic-third-party-block); [falcao.org](https://falcao.org/posts/anthropic-claude-access-crackdown-ecosystem-fallout/); [AlternativeTo](https://alternativeto.net/news/2026/2/anthropic-officially-bans-using-subscription-authentication-for-third-party-claude-use)
- **Rate limits and pricing:**
  - Practitioner reviews say Claude Code "burns through its session limit faster" than Codex CLI, while scoring higher in blind quality tests.
  - Anthropic doesn't publish exact limit figures (Claude and Claude Code share one pool).
  - Reports conflict on 2026 changes: five-hour limits doubled around the May 2026 Code with Claude event, and agentic usage was split into separate credits around Jun 2026.
  - A Jul 25, 2026 piece reports developers moving to Codex over rate limits.

  — [agenticwire](https://www.agenticwire.news/article/codex-cli-vs-claude-code); [startupfortune](https://startupfortune.com/developers-flee-claude-code-rate-limits-for-openai-codex-as-throughput-war-heats-up/); [ucstrategies](https://ucstrategies.com/news/why-developers-are-suddenly-turning-against-claude-code/) (low-quality and conflicting sources; flag)
- **Official responses to limits:** `/usage` breakdown by skill, subagent, plugin and MCP (Weeks 16 and 21), and Desktop auto-continue after limit reset (Week 33). — [What's new](https://code.claude.com/docs/en/whats-new.md)
- **LSP:** "Claude Code keeps the tool inactive until you install a code intelligence plugin... In cloud sessions, Claude Code doesn't start plugin language servers... you install the server binary yourself." The 2025 critique of "no LSP" is therefore partly obsolete: LSP exists, but it is opt-in and plugin-delivered. Some open-source agents (OpenCode, Cline) integrate LSP diagnostics by default. — [Tools reference](https://code.claude.com/docs/en/tools-reference.md)
- **Dependence on Anthropic infrastructure:** `PushNotification`, `SendUserFile` and `RemoteTrigger`/routines "run through Anthropic-hosted infrastructure" and are unavailable on Bedrock, Vertex and Foundry. — [Tools reference](https://code.claude.com/docs/en/tools-reference.md)
- **Sandbox gaps:** The sandbox is off by default, native Windows runs unsandboxed, file tools, hooks and MCP run outside it, and reads of `~/.ssh` are allowed by default. — [Sandboxing docs](https://code.claude.com/docs/en/sandboxing.md)
- **Benchmarks (Terminal-Bench 2.0):**
  - Secondary rankings list Codex CLI with GPT-5.5 at about 82.2% as the top named CLI agent.
  - A research harness, "vix" with Claude Opus 4.7, is reported at 90.2%.
  - An older guide lists Claude Code at 58% on Opus 4.6, and Gemini CLI at 52% with Gemini 2.5 Pro.
  - Vals.ai (Jun 4, 2026) has GPT-5.5 (Terminus 2) first at 73.2%; BenchLM (Oct 29, 2026) has GPT-5.5 leading at 82%.

  These sources conflict. — [ssojet](https://ssojet.com/blog/best-cli-coding-agents-ranked); [wetheflywheel](https://wetheflywheel.com/en/guides/ai-coding-agent-benchmark-terminal-bench/); [vals.ai](https://www.vals.ai/benchmarks/terminal-bench-2); [benchlm.ai](https://benchlm.ai/benchmarks/terminalBench2)
- **Current official leaderboard:** The page at tbench.ai now captions results as "Terminal-Bench 4.1 tasks," and no rows were extractable. — [tbench.ai](https://www.tbench.ai/leaderboard/terminal-bench/2.0)
- **Open-source pull:** OpenCode is described as drawing developers "hedging against Anthropic", citing about 157k stars, model flexibility, and the OAuth block. — [daily.dev](https://daily.dev/posts/why-157-000-developers-are-hedging-against-anthropic-with-opencode-myktaoppc) (title only; not fetched)

### Inferences
- **Strengths relative to open-source agents:**
  1. Tight co-design of model and harness. Anthropic tunes tool defaults per model, e.g., dropping Todo tools and Glob/Grep for newer models.
  2. The broadest first-party surface set: cloud, desktop, mobile, IDE, Chrome, Slack, CI.
  3. Mature enterprise governance: managed settings, gateways, version pinning, OTLP.
  4. A layered safety model with classifier-based auto mode plus an open-sourced OS sandbox.
  5. Extension formats (Skills, MCP, plugins) that became cross-industry standards.
- **Weaknesses relative to open-source agents:**
  1. A closed harness; no auditing or forking except through the leak.
  2. Claude-only models, so cost and capacity are tied to one vendor's limits.
  3. Subscription economics usable only in Anthropic's own harness after the OAuth block.
  4. Key features tied to Anthropic cloud services.
  5. A very fast cadence with 5k+ open issues, and complexity that grows with every release.
- **Benchmarks:** Harness-level comparisons are confounded by model choice. Terminal-Bench results suggest that by late 2026 the best Claude-model scores come from third-party harnesses rather than the shipping Claude Code CLI. The study should compare harnesses with the model held constant where possible.

### Gaps
- No verified current (Nov 2026) Terminal-Bench or SWE-bench entry for the shipping Claude Code CLI was found. The official leaderboard rows were not extractable, and the benchmark version has apparently moved past 2.0.
- No SWE-bench Verified/Pro figures specific to Claude Code (as a harness, rather than Claude models) were retrieved.
- No Anthropic primary statements on the OAuth policy or rate-limit changes were retrieved; the timeline rests on secondary sources.
- Specific claims of an "Opus nerf" in 2026 are unverified rumor and shouldn't be reported as fact.
