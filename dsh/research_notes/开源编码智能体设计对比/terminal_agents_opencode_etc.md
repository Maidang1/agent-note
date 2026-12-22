# Provider-agnostic open-source terminal coding agents: OpenCode, Crush, pi, Kimi CLI / Kimi Code (+ Kilo CLI), as of Nov 2026

Scope note: the research was done on 2026-11-16 in about 21 tool calls. Primary sources were GitHub repos and READMEs, GitHub release pages, opencode.ai docs, and Mario Zechner's blog. Secondary sources (news flashes, blogs) are labelled. Items marked "[prior knowledge, not re-verified]" come from the researcher's background knowledge (cutoff mid-2026) and had no fresh source in this session. Treat them as leads, not facts.

Big-picture changes since the brief was written. All are sourced below.
- OpenCode now lives at `anomalyco/opencode`. Version 2.0 (Sep–Oct 2026) rewrote it around a single shared background service.
- pi moved to `earendil-works/pi` after Earendil (Armin Ronacher's company) brought Mario Zechner on (Apr 2026). Pi 1.0 shipped around 2 Oct 2026 and reversed the earlier "no MCP" stance through a code-mode environment.
- The Python `MoonshotAI/kimi-cli` is **archived**. It was replaced by the TypeScript `MoonshotAI/kimi-code` (open-sourced around June 2026), whose TUI is built on pi-tui.
- Crush (v0.101.0, 12 Nov 2026) added hooks, subagents and a client/server mode in Oct–Nov 2026.

---

## 1. Architecture (language/runtime, client/server split, agent loop, session storage, TUI)

### Takeaway
All four have moved toward a "headless core plus thin clients" design. OpenCode 2.0 is the most extreme case: one local service is shared by the TUI, desktop and web clients. Crush now has a client/server mode with shared workspaces. pi is a layered TypeScript library stack (pi-ai → pi-agent-core → pi-coding-agent / pi-tui), now with a durable runtime. Kimi Code was rebuilt in TypeScript on top of pi-tui.

### Cited Findings
**OpenCode (anomalyco/opencode)**
- The repo is `anomalyco/opencode` (the old `sst/opencode` URL resolves there), branch `dev`. It has about 227.2k stars, 30.8k forks and 22,733 commits. The README offers a TUI, a desktop app (BETA) for macOS, Windows and Linux, and v2 installers/Homebrew formula (`opencode-v2`). The repo contains `packages`, `services`, `sdks/vscode` and `specs/v2`, plus `bun.lock`, `bunfig.toml` and `tsconfig.json` (TypeScript/Bun monorepo) — [GitHub repo](https://github.com/anomalyco/opencode)
- A June 2026 roundup put OpenCode at 172,198 stars, ahead of Gemini CLI (105,104) and Codex (89,991). That is roughly +55k stars in 5 months — [morphllm (secondary)](https://www.morphllm.com/best-ai-cli-tools-2026)
- OpenCode 2.0's headline change is a **shared background service**. The terminal, desktop and web clients all connect to the same underlying sessions. The release also brought a rebuilt API, an embeddable SDK (`@opencode/sdk`) and "Code Mode" — [The New Stack headline/snippet](https://thenewstack.io/opencode-2-shared-service/); [saascity (secondary)](https://saascity.io/blog/opencode-2-shared-service-code-mode-2026); [ccleaks (secondary)](https://ccleaks.com/news/opencode-2-0-sep-2026)
- A single secondary source claims 2.0 moved from Bun to Node and the desktop app from Tauri to Electron. **Unconfirmed**; no other source repeats it — [KuCoin flash (secondary)](https://www.kucoin.com/news/flash/opencode-2-0-major-rewrite-api-overhaul-node-migration-and-electron-desktop-shift)
- The 2.0 dates conflict across sources: public beta in July, an npm 2.0.0 around 11 Sep 2026, and a launch note around 12 Oct 2026. GitHub tags v2.0.11–v2.0.21 date from late Sep 2026 — [search aggregation incl. ccleaks/turboai](https://ccleaks.com/news/how-to-migrate-opencode-v1-to-v2-sep-2026); [GitHub releases](https://github.com/anomalyco/opencode/releases)
- In V2 the server API and clients have new contracts. Clients use the `@opencode/client` package. Server auth is set through `OPENCODE_PASSWORD` (the username is always `opencode`). Terminal-client config moved from layered `tui.json(c)` to a global `~/.config/opencode/cli.json`, which "the background service doesn't load". This shows the client and service are separate processes with separate config — [Migrate from V1](https://opencode.ai/docs/migrate-v1/)
- Web access: `opencode pair` generates a one-time connection link that expires in 5 minutes. Docker images are versioned, e.g. `ghcr.io/anomalyco/opencode:2.0.0` — [opencode.ai docs](https://opencode.ai/docs/)
- There is a separate **process-daemon** (`opencode-pty`, `@opencode/pty`, protocol 8, v0.5.0 on 5 Nov and v0.5.2 on 11 Nov 2026). Desktop terminals are persistent PTYs that survive restarts with scrollback (v2.2.4, 30 Oct). Local Windows shell commands run through the daemon (v2.3.0, 13 Nov) — [GitHub releases](https://github.com/anomalyco/opencode/releases)
- The TUI uses **OpenTUI**: "TUI plugins need OpenTUI 0.8 or later" (breaking change, v2.2.3, 30 Oct 2026) — [GitHub releases](https://github.com/anomalyco/opencode/releases)
- Schedules run under `opencode serve` and fire once across multiple server processes (v2.2.4). This confirms a long-running server model — [GitHub releases](https://github.com/anomalyco/opencode/releases)

**Crush (charmbracelet/crush)**
- Written in Go (`go install github.com/charmbracelet/crush@latest`) and "built on the Charm ecosystem". About 29.1k stars, 2.4k forks and 4,532 commits. License **FSL-1.1-MIT** (Functional Source License that converts to MIT), so it is source-available rather than OSI open source at release time — [GitHub repo](https://github.com/charmbracelet/crush)
- The preferred config is a Bash-like `crushrc`: "Because Crush has a native, built-in Bash interpreter, Bash-based config works identically across all platforms". `crush.json` is deprecated. "Both `crushrc` and `crush.json` are trusted code" — [GitHub repo](https://github.com/charmbracelet/crush)
- Shared workspaces: "Two clients with the same `--cwd` join the same underlying workspace" — [GitHub repo](https://github.com/charmbracelet/crush)
- Client/server (v0.99.0, 29 Oct 2026): hosts can theme the TUI and supply context such as open files. `CRUSH_PERMISSIONS_PIPED=1` lets a host answer permission prompts. `SIGHUP` reloads config without stopping the server, and `http://` is an alias for `tcp://`. In v0.101.0 (12 Nov), `crush run` no longer spawns a server if none is running — [Crush releases](https://github.com/charmbracelet/crush/releases)
- Sessions: "maintain multiple work sessions and contexts per project" — [GitHub repo](https://github.com/charmbracelet/crush)

**pi (badlogic/pi-mono → earendil-works/pi)**
- Now at `earendil-works/pi`, described as "a minimal, extensible agent harness that you can make your own". About 122.3k stars and 15.8k forks, MIT, 8,007 commits. Packages: `pi-ai` (unified multi-provider LLM API), `pi-agent-core` (agent runtime with tool calling and state), `pi-coding-agent` (CLI), `pi-tui` (differential-rendering TUI), `pi-durable` (durable conversation/task/document runtime), `pi-telemetry`, and `chord` ("object runtime for apps across processes"). The pi.dev domain was donated by exe.dev — [GitHub repo](https://github.com/earendil-works/pi)
- pi-ai is built on four native APIs (OpenAI Completions, OpenAI Responses, Anthropic Messages, Google Generative AI) and handles provider quirks (e.g. Mistral/Chutes `max_tokens`, Grok rejecting `reasoning_effort`). Cross-provider context handoff is best-effort: Anthropic thinking traces become `<thinking>` text when switching to OpenAI. Tool results are split into an LLM part and a UI part. Arguments are validated with TypeBox and AJV, and abort propagates through the pipeline — [Zechner, Nov 2025](https://mariozechner.at/posts/2025-11-30-pi-coding-agent/)
- pi-tui uses native terminal scrollback (not a full-screen buffer). Retained-mode components expose `render(width)` with cached output, and only changed lines are redrawn. Synchronized output (`CSI ?2026h/l`) reduces flicker — [Zechner, Nov 2025](https://mariozechner.at/posts/2025-11-30-pi-coding-agent/). Note: Pi 1.0 "starts fullscreen by default" with a new TUI design, which reverses the scrollback-first default — [Trending Topics (secondary)](https://www.trendingtopics.eu/pi-1-0-earendil/)
- Sessions support continue, resume, branching and HTML export. The design goal was "a cleanly documented session format I can post-process automatically" — [Zechner, Nov 2025](https://mariozechner.at/posts/2025-11-30-pi-coding-agent/)
- Pi Durable (released alongside 1.0) checkpoints every agent step, so an agent resumes after a crash, sleep or container restart. One harness runs and branches many conversations in parallel, several users can join a running conversation, and it runs on any JS runtime including Bun and Cloudflare Durable Objects. It is about 15k LOC, "kept small so an AI agent can read all of it" — [Trending Topics (secondary)](https://www.trendingtopics.eu/pi-1-0-earendil/)

**Kimi CLI → Kimi Code CLI (MoonshotAI)**
- `MoonshotAI/kimi-cli` (the "Legacy Python Kimi CLI", Apache-2.0, ~11.4k stars) is archived: "This project has been archived and is no longer maintained". Its packages were `kimi-cli`, `kosong`, `pykaos` and `kimi-sdk`. Migration is `kimi migrate` (leaves `~/.kimi/` intact) — [kimi-cli repo](https://github.com/MoonshotAI/kimi-cli)
- kimi-cli 1.51.0 archived the repo, and 1.52.0 redirects the CLI entry points to a Kimi Code installer — [releases.sh](https://releases.sh/moonshotai/overview.md)
- `MoonshotAI/kimi-code` is MIT, ~8.2k stars and 1,888 commits. It is TypeScript (dev requires Node ≥ 24.15.0, pnpm 10.33.0, oxlint). It ships as a single binary (no Node needed to run), and its **TUI is built on `pi-tui`** (acknowledged in the README) — [kimi-code repo](https://github.com/MoonshotAI/kimi-code)
- Open-sourced in early June 2026. A directory listing shows the repo was created 22 May 2026 (minor date conflict) — [The Context (secondary)](https://the-context.pages.dev/en/news/2026-06-10-kimi-code-cli-agent-runtime/); [search aggregate](https://awesome.ecosyste.ms/projects/github.com%2FMoonshotAI%2Fkimi-code)
- A secondary report says Kimi Code uses Commander.js and replaced Rich/prompt-toolkit with React Ink, "aligning with Claude Code architecture". This **conflicts** with the primary README, which says pi-tui — [KuCoin flash](https://www.kucoin.com/news/flash/moonshot-rewrites-terminal-ai-agent-kimi-cli-as-kimi-code-aligns-with-claude-code-architecture) vs [kimi-code repo](https://github.com/MoonshotAI/kimi-code)

### Inferences
- OpenCode's v1 client/server (HTTP server + TUI + generated SDK) became in v2 a single persistent per-machine service with multiple clients (TUI/desktop/web/ACP), a PTY daemon and scheduling. The design looks aimed at long-running and background work: schedules, `/goal`, background subagents, worktrees.
- pi-tui is becoming shared infrastructure (Kimi Code uses it). This is a sign of pi's "library, not product" positioning.
- [prior knowledge, not re-verified] OpenCode v1's TUI was originally Go/Bubble Tea and was rewritten to OpenTUI (Zig core + TS bindings) in late 2025. v1 session storage was JSON files under `~/.local/share/opencode`. Crush's TUI is Bubble Tea v2 and its sessions live in a per-project SQLite DB (`.crush/`). Legacy kimi-cli used `kosong` as its LLM abstraction and YAML agent specs.

### Gaps
- Exact OpenCode 2.0 GA date, the Bun→Node / Tauri→Electron claims, and the V2 session storage format: no primary source fetched (The New Stack returned 403).
- Agent-loop internals for each (step limits, parallel tool calls) were not verified from source code.
- Kimi Code's session storage and compaction: not documented on the README.

---

## 2. Tool design (edit format, shell, LSP, search, todo/plan) and pi's minimalism

### Takeaway
pi is the reference point for minimalism: 4 default tools and a system prompt plus tool definitions under 1k tokens. OpenCode V2 notably **removed built-in LSP and made todos opt-in**, moving toward pi-style "use your own lint/typecheck commands" and Code Mode. Crush still advertises LSP-enhanced context.

### Cited Findings
**pi**
- "pi's system prompt and tool definitions together come in below 1000 tokens." The four default tools are read, write, edit and bash. grep, find and ls are available but disabled by default. The only injection is AGENTS.md — [Zechner, Nov 2025](https://mariozechner.at/posts/2025-11-30-pi-coding-agent/)
- Reasoning: "if I don't need it, it won't be built". He wants control over context and full observability. No built-in todos, because they "generally confuse models more than they help", so he uses TODO.md. No plan mode; he writes PLAN.md and uses `pi --tools read,grep,find,ls` for read-only work. No background bash; he uses tmux so both agent and user can observe — [Zechner, Nov 2025](https://mariozechner.at/posts/2025-11-30-pi-coding-agent/)
- Evidence offered: on Terminal-Bench 2.0 with Claude Opus 4.5 (5 trials/task, leaderboard-eligible), pi was competitive. He notes Terminus 2, a minimal tmux-only agent, also performs well, and concedes that "benchmarks aren't representative of real-world performance" — [Zechner, Nov 2025](https://mariozechner.at/posts/2025-11-30-pi-coding-agent/)
- Pi 1.0 (Oct 2026): tools load only when needed to save context. Prompts and tools can change mid-session ("mid-session system messages"). Anthropic cache warming was added — [Trending Topics (secondary)](https://www.trendingtopics.eu/pi-1-0-earendil/)

**OpenCode**
- V2 permission-action renames show the tool set: `bash`→`shell`, `task`→`subagent`, `write`/`patch`→`edit`. "Todos are off by default", enabled with `experimental.todo` — [Migrate from V1](https://opencode.ai/docs/migrate-v1/)
- **LSP removed in V2**: "LSP config is preserved, but LSP servers, tools, and diagnostics are no longer provided. Use lint, typecheck, or compiler commands instead" — [Migrate from V1](https://opencode.ai/docs/migrate-v1/)
- The V1 LSP docs say OpenCode "can integrate with LSP servers to use diagnostics as feedback for the agent". It was disabled by default (`"lsp": true`), with auto-downloaded servers for Astro, bash, clangd, Kotlin, Lua, PHP, Svelte, Terraform, tinymist, Vue and yaml-ls. The docs already advised that "running lint, typecheck, or other CLI diagnostics directly and documenting them in AGENTS.md or skills may work better than LSP" — [OpenCode LSP docs (V1)](https://opencode.ai/docs/lsp/)
- Code Mode: `write`, `edit`, `patch` and `skill` return simpler structured results (v2.3.0). An experimental bytecode VM for Code Mode is behind `experimental.codemode_vm` (v2.2.6). Secondary coverage frames Code Mode as cutting MCP context bloat — [GitHub releases](https://github.com/anomalyco/opencode/releases); [saascity (secondary)](https://saascity.io/blog/opencode-2-shared-service-code-mode-2026)
- Recent shell and read changes: tool calls named `bash` run as `shell`, and `read`/`edit` errors are clearer (v2.2.5). `read` accepts a negative `offset`, and shell results end with an exit code (v2.2.7). `shell_timeout_background` moves timed-out commands to the background (v2.3.0). Background shell output has a Stop action on desktop (v2.2.1). Webfetch rejects URLs containing credentials, and served file reads are sandboxed (v2.2.6) — [GitHub releases](https://github.com/anomalyco/opencode/releases)
- New opt-in tools: `artifact_create/read/update/delete` (v2.2.4), `image_generate` (v2.2.1; on by default in v2.2.2 when an image provider is connected), and schedule tools — [GitHub releases](https://github.com/anomalyco/opencode/releases)

**Crush**
- "LSP-Enhanced: Crush uses LSPs for additional context, just like you do" — [GitHub repo](https://github.com/charmbracelet/crush)
- `.crushignore` uses gitignore syntax — [GitHub repo](https://github.com/charmbracelet/crush)
- v0.101.0 shows per-tool running timers. v0.100.0 added PGP/SSH pinentry handling so GPG and SSH prompts work inside the agent's shell — [Crush releases](https://github.com/charmbracelet/crush/releases)

**Kimi Code / Kimi CLI**
- Kimi Code reads and edits code, runs shell commands, searches files and fetches web pages. Users can paste video clips for model analysis (a stated differentiator) — [The Context (secondary)](https://the-context.pages.dev/en/news/2026-06-10-kimi-code-cli-agent-runtime/)
- Legacy kimi-cli shell mode: Ctrl-X switches to running shell commands directly ("Built-in shell commands like `cd` are not supported yet"). A zsh plugin, `zsh-kimi-cli`, toggles agent mode with Ctrl-X from the shell — [kimi-cli repo](https://github.com/MoonshotAI/kimi-cli)

### Inferences
- OpenCode V2 dropped LSP and turned todos off, and Code Mode lets the model compose tool calls in code. Together these suggest OpenCode concluded, as pi did, that fewer, more composable tools beat bespoke integrations. This partly undercuts "LSP" as an OpenCode-vs-Claude-Code advantage as of Nov 2026, so the report should not list LSP as a current OpenCode V2 advantage.
- [prior knowledge, not re-verified] OpenCode V1 edit used exact string replacement with fuzzy-match fallbacks plus an `apply_patch` tool for GPT models. Crush's edit tool is str_replace-style with `multiedit`. pi's edit is exact old/new text replacement.

### Gaps
- OpenCode V2 edit-tool format details and its search tools (grep/glob still present?): not documented in the fetched pages.
- Whether Crush feeds LSP diagnostics back automatically after edits (versus on-demand): not confirmed in this session.

---

## 3. Agents/modes, subagents, custom agents, permission model

### Takeaway
OpenCode (build/plan primary agents, Tab to switch, `@general` subagent, now background subagents) and Kimi Code (coder/explore/plan subagents; YOLO/Auto/Plan modes) look most like Claude Code. Crush added background subagents and a "sysadmin mode" in Nov 2026. pi deliberately has no subagents, no plan mode and no permission prompts (YOLO by default).

### Cited Findings
- **OpenCode agents:** `build` is the "Default, full-access agent for development work". `plan` is read-only: it denies file edits by default and asks before bash. `general` is a subagent invoked with `@general`. Tab switches primary agents — [GitHub repo](https://github.com/anomalyco/opencode)
- **OpenCode V2 agent config:** `agent`/`mode` → `agents`, `prompt` → `system`, `maxSteps` → `steps`. Sampling options move to model variants. Agent files live in `.opencode/agents/`, and V1 `mode/` files need `mode: primary`. Delegated commands "now run automatically in the background" and report back to the parent session — [Migrate from V1](https://opencode.ai/docs/migrate-v1/)
- **OpenCode permissions:** V2 uses an ordered `permissions` array instead of a per-tool object. "`external_directory` is allowed by default" (V1 asked first). Policy actions `mcp.use`, `skill.use`, `plugin.use` and `integration.use` arrived in v2.2.3. Provider filters moved to policies — [Migrate from V1](https://opencode.ai/docs/migrate-v1/); [GitHub releases](https://github.com/anomalyco/opencode/releases)
- **OpenCode background subagents** (v2.3.0, 13 Nov 2026): subagents "return immediately, continue in the background" and report when idle. The `session.fork` hook was added. **`/goal`** (v2.2.1, 29 Oct 2026) "keeps the session working until a reviewer confirms the goal" (pause/resume/clear) — [GitHub releases](https://github.com/anomalyco/opencode/releases)
- **Crush permissions:** "By default, Crush will ask you for permission before running tool calls", with allow/deny lists and `--yolo` — [GitHub repo](https://github.com/charmbracelet/crush). v0.100.0 (5 Nov 2026) added subagents that can be "dispatched in the background, messaged mid-run, stopped, or moved to a different model". The same release added sysadmin mode ("Be careful") and the `permissions safe/block/unblock` commands. In v0.101.0, YOLO mode blocks dangerous commands without asking — [Crush releases](https://github.com/charmbracelet/crush/releases)
- **pi:** "Full YOLO mode by default". Since an agent with code execution and network access can't be fully secured, "pi just gives in"; use a container if you need guardrails. No subagents: "You have zero visibility into what that sub-agent does". Instead, spawn pi itself via bash or in tmux — [Zechner, Nov 2025](https://mariozechner.at/posts/2025-11-30-pi-coding-agent/). The repo still says "Pi ships with powerful defaults but skips features like sub-agents and plan mode", leaving these to extensions — [earendil-works/pi](https://github.com/earendil-works/pi)
- **Kimi Code:** side-effecting calls show an approval panel and read-only calls are not gated. Modes are `/yolo`, `/auto` (auto-approves and does not ask clarifying questions) and Plan. Allow/deny rules are kept in config. Built-in `coder`, `explore` and `plan` subagents run in isolated contexts, in parallel. The approval design is described as "a near-direct match to Claude Code's" — [The Context (secondary)](https://the-context.pages.dev/en/news/2026-06-10-kimi-code-cli-agent-runtime/); [kimi-code repo](https://github.com/MoonshotAI/kimi-code)

### Inferences
- Convergence: by Nov 2026 OpenCode, Crush and Kimi Code all have background or parallel subagents and plan-style read-only modes, the same pattern as Claude Code's Task/Explore/Plan. pi is the deliberate outlier.
- OpenCode V2 allowing `external_directory` by default is a loosening of safety defaults relative to V1 and to Claude Code.

### Gaps
- Whether OpenCode V2 still ships `explore` or other built-in subagents beyond `general`: not confirmed.

---

## 4. Context management (AGENTS.md, compaction, multi-session, sharing)

### Takeaway
AGENTS.md is the common standard across all four. OpenCode V2 **dropped the CLAUDE.md fallback**. Compaction is configurable in OpenCode, and Crush exposes compaction hooks. Multi-session and worktrees are now central to OpenCode, and Pi Durable adds branching and multi-user sessions.

### Cited Findings
- OpenCode V2: "only `AGENTS.md` is discovered. There's no `CLAUDE.md` fallback". Compaction config: the token budget sits under `keep.tokens`, the reserve is renamed `buffer` and may be a percentage, and `tail_turns`/`prune` are ignored — [Migrate from V1](https://opencode.ai/docs/migrate-v1/). `compaction.buffer` accepts `"20%"` (v2.2.5) — [GitHub releases](https://github.com/anomalyco/opencode/releases)
- OpenCode multi-session and worktrees: `opencode run -w` starts a session in a new git worktree, and `--archived` keeps scripted sessions out of lists (v2.2.6). Desktop has worktree and base-branch pickers (v2.2.5/2.2.2), tabs and mark-as-read (v2.2.7) — [GitHub releases](https://github.com/anomalyco/opencode/releases)
- OpenCode plugins can attach and update keyed session instructions (v2.2.0) — [search summary of v2.2.0 release](https://github.com/anomalyco/opencode/releases/tag/v2.2.0)
- Crush: `crush init` creates the project context file, `AGENTS.md` by default (renameable via `initialize-as`). Hooks cover compaction events (v0.99.0) — [GitHub repo](https://github.com/charmbracelet/crush); [Crush releases](https://github.com/charmbracelet/crush/releases)
- pi: AGENTS.md is loaded from global and project locations. Sessions support resume, branching and HTML export — [Zechner, Nov 2025](https://mariozechner.at/posts/2025-11-30-pi-coding-agent/). The 1.0 `/session` command breaks down cost per model and cache usage — [Trending Topics](https://www.trendingtopics.eu/pi-1-0-earendil/)
- Kimi Code: built-in subagents keep the main conversation clean (context isolation). The repo includes AGENTS.md and CLAUDE.md files — [kimi-code repo](https://github.com/MoonshotAI/kimi-code)

### Inferences
- [prior knowledge, not re-verified] OpenCode V1 had `/share` producing public opncd.ai links. pi's session format is a JSONL tree supporting in-place branching via `/tree`.

### Gaps
- Whether OpenCode V2 still has `/share` public session links: not confirmed in fetched V2 docs.
- Kimi Code compaction strategy: not documented in fetched sources.

---

## 5. Extensibility (MCP, plugins, commands, ACP, SDK, headless, GitHub)

### Takeaway
OpenCode has the richest platform: plugins (server and GUI), a typed SDK, ACP, MCP pooling, schedules and artifacts. Crush adds hooks and host-embedding via its server. pi bets on TypeScript extensions and npm/git "Pi packages" (2,000+ third-party extensions reported) and added MCP via code mode in 1.0. Kimi Code has a plugin marketplace, hooks and ACP.

### Cited Findings
- **OpenCode:**
  - "V1 plugin implementations do not run in V2". Plugins are now objects `{package, options}` discovered from `.opencode/plugins/`.
  - Skills live at `.opencode/skills/<id>/SKILL.md`, and commands at `.opencode/commands/` — [Migrate from V1](https://opencode.ai/docs/migrate-v1/)
  - MCP servers sit under `mcp.servers` with separate `catalog`/`execution` timeouts — [Migrate from V1](https://opencode.ai/docs/migrate-v1/)
  - MCP connection pooling via `pool: true` (v2.2.6). Remote MCP logins survive refresh-token rotation (v2.2.7). Experimental `mcp_events` (v2.3.0) — [GitHub releases](https://github.com/anomalyco/opencode/releases)
  - ACP via `opencode acp`, which cleans up empty sessions (v2.2.6) — [GitHub releases](https://github.com/anomalyco/opencode/releases)
  - SDK/plugin surface: `client.experimental.schedule.*`, `client.experimental.artifacts.*`, an `experimental.idle` hook, a `session.fork` hook, `ToolContext.signal`, and GUI plugins that add themes and code-block actions — [GitHub releases](https://github.com/anomalyco/opencode/releases)
  - Headless use: `opencode run` waits for background jobs and exits with 143 on SIGTERM (v2.2.6). A VS Code SDK lives in `sdks/vscode` — [GitHub releases](https://github.com/anomalyco/opencode/releases); [repo](https://github.com/anomalyco/opencode)
- **Crush:**
  - MCP over http/stdio/sse with OAuth (including pre-registered clients). Known sessionless MCP servers (e.g. GitHub MCP) are auto-detected.
  - Supports the Agent Skills open standard, with "preliminary support for hooks" — [GitHub repo](https://github.com/charmbracelet/crush)
  - Hooks for sessions, turns, permissions and compaction. `PostToolUse`/`PostToolUseFailure` can redact output or stop a turn (v0.99.0). Skills can be toggled from the command palette (v0.101.0). Projects can configure their regularly run commands (v0.100.0) — [Crush releases](https://github.com/charmbracelet/crush/releases)
  - ACP is not mentioned in the README — [GitHub repo](https://github.com/charmbracelet/crush)
- **pi:**
  - Customization is via "extensions, skills, prompt templates, and themes", bundled as Pi packages and shared via npm or git — [earendil-works/pi](https://github.com/earendil-works/pi)
  - Original stance: no MCP, because Playwright MCP's 21 tools cost 13.7k tokens and Chrome DevTools MCP's 26 tools cost 18k ("7-9% of your context window gone"). Use CLI tools with READMEs instead. Headless JSON streaming and RPC modes exist. The author is "dictatorial" about scope and encourages forks — [Zechner, Nov 2025](https://mariozechner.at/posts/2025-11-30-pi-coding-agent/)
  - **Reversal in 1.0**: native MCP through a JavaScript code-mode environment where the agent scripts and combines tool calls. Earendil's quote, translated: "the best way to influence something positively is to embrace it". "Virtual models" via extensions (e.g. plan with Claude Opus, implement with GPT) — [Trending Topics](https://www.trendingtopics.eu/pi-1-0-earendil/)
  - About 45k stars and 2,000+ third-party extensions as of a May 2026 analysis — [Trending Topics citing Implicator](https://www.trendingtopics.eu/pi-1-0-earendil/)
  - OpenClaw is cited as a real-world integration — [earendil-works/pi](https://github.com/earendil-works/pi)
- **Kimi:**
  - Kimi Code: ACP over stdio (`kimi acp`) for Zed and JetBrains. MCP is configured conversationally via `/mcp-config`. A plugin marketplace installs skills, MCP servers and data sources from any GitHub repo and shows trust levels up front. Lifecycle hooks can gate risky tool calls or send notifications — [kimi-code repo](https://github.com/MoonshotAI/kimi-code)
  - Legacy kimi-cli was an early ACP adopter (`kimi acp` configured in Zed's `settings.json`) and had `kimi mcp add/list/remove/auth` — [kimi-cli repo](https://github.com/MoonshotAI/kimi-cli)

### Inferences
- Code mode is a cross-project trend: OpenCode Code Mode, Pi 1.0 MCP-via-JS and Kilo's agentic platform. Its purpose is to keep MCP's reach while avoiding tool-schema context bloat.
- [prior knowledge, not re-verified] OpenCode V1 had a GitHub Action / `opencode github install` agent triggered by `/opencode` comments, and GitLab integration.

### Gaps
- Whether OpenCode V2 retains the GitHub Action: not seen in fetched pages. Crush ACP support: not found.

---

## 6. Model support (providers, local models, subscription reuse, gateways)

### Takeaway
All four are multi-provider. OpenCode is the broadest (AI SDK provider packages, its own Zen/Go gateway, Copilot, and since Oct 2026 a "Claude Agent" provider that wraps the Claude Code login). Subscription reuse was reshaped by Anthropic's Jan–Apr 2026 ban on third-party use of Claude subscription OAuth, while OpenAI moved the other way and partnered with OpenCode.

### Cited Findings
- **OpenCode:**
  - V2 provider config uses `providers`, `package` with an `aisdk:` prefix (Vercel AI SDK packages) and `settings.baseURL` — [Migrate from V1](https://opencode.ai/docs/migrate-v1/)
  - "OpenCode Go", a $10/month plan, and the Console give access to coding models — [opencode.ai docs](https://opencode.ai/docs/)
  - Go limits were raised for DeepSeek V4.1 Flash (v2.2.4) — [GitHub releases](https://github.com/anomalyco/opencode/releases)
  - The Copilot picker gained an **Auto** router option (v2.2.7). mTLS client certificates via `settings.tls` (v2.3.0). The fal/BFL/Replicate/Stability providers were removed from `@opencode/ai` (v2.2.1) — [GitHub releases](https://github.com/anomalyco/opencode/releases)
  - **Claude Agent provider** (v2.2.3, 30 Oct 2026): "Built-in provider that uses your Claude Code login" (`OPENCODE_CLAUDE_PATH` overrides the executable), with guided setup in v2.2.4 — [GitHub releases](https://github.com/anomalyco/opencode/releases)
- **Anthropic subscription crackdown:**
  - 9 Jan 2026: server-side checks blocked third-party tools, including OpenCode, from subscription OAuth.
  - Feb 2026: OpenCode removed Claude Pro/Max login, with a commit citing "anthropic legal requests". Anthropic docs updated 19 Feb.
  - 4 Apr 2026: enforcement reached harnesses like OpenClaw.
  - OpenAI responded by extending Codex subscription support to OpenCode, OpenHands and RooCode — [The Register](https://www.theregister.com/2026/02/20/anthropic_clarifies_ban_third_party_claude_access); [AlternativeTo](https://alternativeto.net/news/2026/2/anthropic-officially-bans-using-subscription-authentication-for-third-party-claude-use); [falcao.org (secondary)](https://falcao.org/posts/anthropic-claude-access-crackdown-ecosystem-fallout/)
- **Crush:**
  - Model listings come from **Catwalk**. The README lists 25+ provider environment variables plus local models (Ollama, llama.cpp, LM Studio). "Hyper" is "the official model provider for Crush" — [GitHub repo](https://github.com/charmbracelet/crush)
  - Catwalk v3 (v0.99.0) types providers by wire protocol: `completions`, `responses` or `messages`. Grok/xAI OAuth login (v0.98.0). Copilot models route via the Responses API (v0.98.1). Bedrock `aws_auth_refresh`. Hyper requests are Brotli-compressed (v0.101.0) — [Crush releases](https://github.com/charmbracelet/crush/releases); [repo](https://github.com/charmbracelet/crush)
- **pi:** four native wire APIs cover all major providers, plus custom models and providers via JSON — [Zechner, Nov 2025](https://mariozechner.at/posts/2025-11-30-pi-coding-agent/). 1.0 can also connect non-language models (e.g. image models) — [Trending Topics](https://www.trendingtopics.eu/pi-1-0-earendil/)
- **Kimi Code:** works out of the box with Kimi models and "can also be configured to use other compatible providers". Described as "an MIT-licensed CLI that can run non-Kimi models" — [The Context](https://the-context.pages.dev/en/news/2026-06-10-kimi-code-cli-agent-runtime/)

### Inferences
- The OpenCode "Claude Agent" provider most likely shells out to the user's Claude Code binary (or the Agent SDK) rather than reusing OAuth tokens directly. This would be a ToS-compliant way to reach Claude subscriptions after the ban, though that interpretation is not confirmed.
- [prior knowledge, not re-verified] OpenCode's model catalog comes from models.dev (75+ providers), and OpenCode Zen (launched around Aug–Sep 2025) is a curated pay-as-you-go gateway of benchmarked coding models.

### Gaps
- The current models.dev provider count, and Zen pricing and model list as of Nov 2026: not fetched.

---

## 7. Recent changes 2025–2026 and their motivation

### Takeaway
The dominant themes are: (a) a headless shared service with multi-client UIs (OpenCode 2.0, Crush server); (b) background and autonomous work (background subagents, `/goal`, schedules, worktrees, Pi Durable); (c) context efficiency through code mode and lazy tools; (d) consolidation and commercialisation (Earendil/pi, OpenCode Go, Crush Hyper, Kimi Code's open-source distribution play); (e) responses to Anthropic's subscription lockout.

### Cited Findings (chronological)
- **Nov 2025**: Zechner publishes the pi design manifesto (minimal prompt, 4 tools, no MCP or subagents). The motive is control and observability against Claude Code's churn — [Zechner](https://mariozechner.at/posts/2025-11-30-pi-coding-agent/)
- **9 Jan – 4 Apr 2026**: Anthropic blocks subscription OAuth in third-party harnesses. OpenCode removes Claude Pro/Max login, and OpenAI extends Codex subscriptions to OpenCode — [The Register](https://www.theregister.com/2026/02/20/anthropic_clarifies_ban_third_party_claude_access); [AlternativeTo](https://alternativeto.net/news/2026/2/anthropic-officially-bans-using-subscription-authentication-for-third-party-claude-use)
- **8 Apr 2026**: Zechner joins Earendil and Earendil takes over pi. Accounts differ on whether this was an acquisition or a stakeholder arrangement. Zechner keeps technical direction, and the core stays MIT. Earendil also announces Lefos (an email-based agent platform) — [Armin Ronacher](https://lucumr.pocoo.org/2026/4/8/mario-and-earendil/); [Zechner "I've sold out"](https://mariozechner.at/posts/2026-04-08-ive-sold-out/); [Trending Topics](https://www.trendingtopics.eu/pi-1-0-earendil/)
- **May–Jun 2026**: Moonshot open-sources Kimi Code (TS, MIT, pi-tui) and archives the Python kimi-cli. The motive per analysis: "models are commoditizing… the runtime… creates switching costs", so Moonshot aims to become the default terminal agent with Kimi as the default model — [The Context](https://the-context.pages.dev/en/news/2026-06-10-kimi-code-cli-agent-runtime/); [kimi-cli repo](https://github.com/MoonshotAI/kimi-cli)
- **Jul–Oct 2026**: OpenCode 2.0 beta and launch. Changes: shared service for TUI, desktop and web; new plugin API (V1 plugins break); `@opencode/client`; Code Mode; LSP removed; todos opt-in; CLAUDE.md fallback dropped; `bash`→`shell` — [Migrate from V1](https://opencode.ai/docs/migrate-v1/); [The New Stack](https://thenewstack.io/opencode-2-shared-service/)
- **~2 Oct 2026**: Pi 1.0 plus Pi Durable. Changes: MCP via code mode, lazy tool loading, cache warming, mid-session prompt and tool changes, fullscreen TUI. The motive was to show stability "for companies to rely on". It reached #1 on HN with 1,000+ points — [Trending Topics](https://www.trendingtopics.eu/pi-1-0-earendil/)
- **Oct–Nov 2026, Crush**: v0.98 (8 Oct) OSC 7501 and Grok OAuth. v0.99 (29 Oct) hooks, Catwalk v3 and client/server host integration. v0.100 (5 Nov) subagents, sysadmin mode and safe-command lists. v0.101 (12 Nov) skill toggles and tool timers — [Crush releases](https://github.com/charmbracelet/crush/releases)
- **29 Oct – 13 Nov 2026, OpenCode 2.2.x–2.3.0**: `/goal`, schedules, image generation, artifacts, Claude Agent provider, worktree `run -w`, MCP pooling, Code Mode VM, persistent PTYs, background subagents, quieter collapsed transcripts — [GitHub releases](https://github.com/anomalyco/opencode/releases)

### Inferences
- OpenCode's pace (about 10 releases in 15 days) and breaking changes (plugin API, provider removals, OpenTUI 0.8) imply a high churn cost for plugin authors. That is the same complaint Zechner levelled at Claude Code.
- [prior knowledge, not re-verified] 2025 OpenCode milestones: the Charm/SST split (Crush forked from the original Go opencode in mid-2025), OpenTUI migration, Zen gateway, ACP support (Oct 2025) and desktop app beta (late 2025).

### Gaps
- Official OpenCode 2.0 launch post and its stated rationale (The New Stack article blocked). Crush 2025 history (launch date, Charm's fork rationale) was not re-fetched.

---

## 8. Advantages vs Claude Code, and weaknesses

### Takeaway
The shared advantages are model and provider freedom, open or inspectable code, headless and multi-client architectures (OpenCode service, Crush server, pi RPC, ACP), and deep customizability. pi additionally offers minimal and stable prompts. The weaknesses are loss of Claude subscription pricing (except OpenCode's Claude-Agent wrapper), faster breaking churn, looser default safety (pi YOLO, OpenCode external dirs), and in some cases a non-OSI license (Crush FSL).

### Cited Findings
- **Model freedom:** OpenCode supports AI SDK providers, Copilot Auto, Codex subscription partnership, Go plan and Claude Agent. Crush covers 25+ providers plus local models. pi covers all major APIs plus "virtual models" mixing Opus and GPT. Kimi Code is MIT and works with non-Kimi models — [OpenCode releases](https://github.com/anomalyco/opencode/releases); [Crush](https://github.com/charmbracelet/crush); [Trending Topics](https://www.trendingtopics.eu/pi-1-0-earendil/); [The Context](https://the-context.pages.dev/en/news/2026-06-10-kimi-code-cli-agent-runtime/)
- **Client/server and multi-surface:** OpenCode 2.0 offers one service for TUI, desktop, web (`opencode pair`) and ACP. Crush lets two clients share a workspace and lets hosts answer permissions via pipe — [The New Stack](https://thenewstack.io/opencode-2-shared-service/); [opencode docs](https://opencode.ai/docs/); [Crush releases](https://github.com/charmbracelet/crush/releases)
- **Minimalism and stability (pi vs CC):**
  - Zechner says Claude Code became "a spaceship with 80% of functionality I have no use for".
  - Its system prompt and tools change every release, which "breaks my workflows and changes model behavior".
  - It flickers, and it hides subagent activity, background processes and planning.
  - pi's sub-1k-token prompt and tools leave more context for work — [Zechner](https://mariozechner.at/posts/2025-11-30-pi-coding-agent/)
- **Open, inspectable and forkable:** MIT for OpenCode, pi, Kimi Code and Kilo. Pi Durable is "kept small so an AI agent can read all of it" — [earendil-works/pi](https://github.com/earendil-works/pi); [Trending Topics](https://www.trendingtopics.eu/pi-1-0-earendil/)
- **Kimi Code** is explicitly modelled on Claude Code (TUI, approvals, subagents, MCP), "the key difference… MIT license plus swappable models" — [The Context](https://the-context.pages.dev/en/news/2026-06-10-kimi-code-cli-agent-runtime/)
- **Weaknesses:**
  - Anthropic forbids using Claude Pro/Max OAuth in third-party tools, so these agents need API billing for Claude, with reported account restrictions — [The Register](https://www.theregister.com/2026/02/20/anthropic_clarifies_ban_third_party_claude_access)
  - OpenCode V2 broke all V1 plugins and dropped LSP and the CLAUDE.md fallback — [Migrate from V1](https://opencode.ai/docs/migrate-v1/)
  - pi has no permission gating by default — [Zechner](https://mariozechner.at/posts/2025-11-30-pi-coding-agent/)
  - Crush's licence is FSL-1.1-MIT, and its config files are "trusted code" — [Crush](https://github.com/charmbracelet/crush)
  - Pi's repo auto-closes issues and PRs from new contributors by default (a governance tradeoff) — [earendil-works/pi](https://github.com/earendil-works/pi)

### Inferences
- The "LSP advantage" of OpenCode over Claude Code no longer holds for OpenCode V2. Crush is now the main LSP-forward option among these.
- Feature convergence (subagents, plan modes, hooks, skills, marketplaces) means the differentiation is now mostly about **licence, model freedom and architecture (headless/multi-client)** rather than features.

### Gaps
- No quantitative head-to-head (e.g. Terminal-Bench 2.0 scores for OpenCode, Crush or Kimi Code against Claude Code as of Nov 2026) was fetched. No HN practitioner threads were fetched in this session.

---

## 9. Other comparably popular open-source terminal agent: Kilo CLI

### Takeaway
Kilo CLI (Kilo-Org/kilocode, MIT, ~28k stars) is the main other candidate. It is a **fork of OpenCode** embedded in the Kilo platform (VS Code, JetBrains, cloud agent, code review), which shows that OpenCode's core is becoming a reusable engine.

### Cited Findings
- FAQ: "Kilo CLI is a fork of OpenCode, enhanced to work within the Kilo agentic engineering platform". It has Code, Plan, Ask and Debug agents plus custom agents, and claims "500+ models" at provider rates with zero markup.
- It has a marketplace for agents, skills, MCP servers and plugins. `kilo run --auto` "auto-approves permission prompts unless a rule explicitly denies the action".
- New features must target the `v2` branch. It is MIT-licensed, with ~28k stars and 3.4k forks — [Kilo-Org/kilocode](https://github.com/Kilo-Org/kilocode)
- Crush is listed at 26.7k stars and Continue CLI at 35k in one curated list (secondary, numbers vary by date) — [search aggregate](https://github.com/echoVic/awesome-cli-coding-agents)

### Inferences
- Kilo CLI moving to a `v2` branch likely tracks OpenCode 2.0's architecture.
- OpenClaw (Peter Steinberger's personal agent, built on pi) is hugely popular but is a general personal-assistant agent, not a terminal coding agent. It matters mainly as pi's largest downstream user.

### Gaps
- Cline CLI and Continue CLI architecture were not researched within the tool budget. Kilo's latest release date was not visible.
