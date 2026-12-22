# OpenAI Codex CLI: design, architecture, recent changes, and comparison with Claude Code (as of Nov 16, 2026)

Source conventions:
- **Release notes:** "rust-v0.X.Y" means `https://github.com/openai/codex/releases/tag/rust-v0.X.Y`.
- **Changelog:** the official changelog is at https://learn.chatgpt.com/docs/changelog. The old URL, developers.openai.com/codex/changelog, now 308-redirects there, and the docs have moved from developers.openai.com/codex to learn.chatgpt.com/docs.
- **Repo files:** these were read from `main` on 2026-11-16 through raw.githubusercontent.com and the GitHub API.
- **Versions in this period:** the latest stable release is **0.169.0 (2026-11-13)**. Releases ship roughly weekly, with many alphas in between.

---

## 1. Core architecture (language, agent loop, crates, client/server split, TUI vs exec, IDE/cloud)

### Takeaway
Codex CLI began as a TypeScript/Node app in 2025 and is now a large Rust Cargo/Bazel workspace (`codex-rs`) of more than 100 crates. The architecture is built around a JSON-RPC **app-server** (thread → turn → item primitives) that drives every rich client: the TUI, VS Code extension, desktop app, mobile/remote clients and SDKs. In 2026 the app-server grew a background **daemon**, remote WebSocket mode and a separate **exec-server** for remote command execution. The older "Codex as an MCP server" mode was **removed in Sept 2026** in favour of the app-server.

### Cited Findings
- **Language today:** the repo is Apache-2.0 licensed and GitHub reports Rust as the primary language: about 87.0 MB of Rust against about 0.10 MB of TypeScript, 1.75 MB of Python and 82 KB of PowerShell. It has about 135k stars and was last pushed 2026-11-16 — [GitHub API repo](https://api.github.com/repos/openai/codex), [languages](https://api.github.com/repos/openai/codex/languages)
- **Rust rewrite, announced around late May/early June 2025** in GitHub discussion #1174. Stated reasons:
  - "Zero-dependency install": "Node v22+ is required, which is frustrating or a blocker for some users."
  - Native security bindings (Linux sandboxing was already in Rust).
  - No GC, so lower memory use.
  - An "extensible protocol" so the agent can be extended from TS/JS, Python and MCP.
  - The TS version was kept on bug fixes until the Rust version reached parity, and the native build was previewed via `npm i -g @openai/codex@native`.
  - Sources: [InfoQ, Jun 4 2025](https://www.infoq.com/news/2025/06/codex-cli-rust-native-rewrite); [discussion #1174](https://github.com/openai/codex/discussions/1174); [DevClass](https://www.devclass.com/ai-ml/2025/06/02/nodejs-frustrating-and-inefficient-openai-rewrites-ai-coding-tool-in-rust/1619589)
- **Current workspace** (`codex-rs/`, listed 2026-11-16) includes these crates — [GitHub codex-rs](https://github.com/openai/codex/tree/main/codex-rs):
  - Core and protocol: `core`, `core-api`, `protocol`, `codex-api`, `codex-client`.
  - App-server family: `app-server`, `app-server-protocol`, `app-server-client`, `app-server-daemon`, `app-server-transport`.
  - Exec-server family: `exec-server`, `exec-server-protocol`, `exec-server-cli`.
  - Front ends: `tui`, `exec`, `cli`.
  - Sandboxing: `sandboxing`, `linux-sandbox`, `bwrap`, `windows-sandbox-rs`, `windows-sandbox-service`, `mxc-sandbox`, `process-hardening`, `network-proxy`, `execpolicy`.
  - Tools and code mode: `apply-patch`, `tools`, `code-mode`, `code-mode-host`, `code-mode-runtime`, `v8-poc`.
  - Context and history: `memories`, `rollout`, `rollout-trace`, `thread-store`, `state`, `history`, `context-fragments`.
  - Extensibility: `hooks`, `skills`, `plugin`, `plugin-host`, `core-plugins`, `rmcp-client`, `codex-mcp`, `connectors`.
  - Multi-agent: `agent-roles`, `agent-graph-store`, `agent-message-board-*`, `message-board-mcp`, `runtime-agent-instance`.
  - Model providers: `model-provider`, `models-manager`, `ollama`, `lmstudio`, `aws-auth`.
  - Cloud and remote: `cloud-tasks`, `cloud-tasks-client`, `backend-client`, `responses-api-proxy`.
  - Other: `worktree`, `realtime-webrtc`, `voice-host`, `otel`, `feedback` and more.
- **`codex-core`:** "implements the business logic for Codex. It is designed to be used by the various Codex UIs written in Rust." The binary multiplexes on arg0/arg1: it acts as `codex-linux-sandbox` when arg0 matches, and simulates a virtual `apply_patch` CLI when arg1 is `--codex-run-as-apply-patch` — [core/README.md](https://github.com/openai/codex/blob/main/codex-rs/core/README.md)
- **App-server:**
  - It is "the interface Codex uses to power rich clients (for example, the Codex VS Code extension)".
  - Protocol: JSON-RPC 2.0, bidirectional, "like MCP", with the jsonrpc header omitted on the wire. Transports are stdio (JSONL, the default), WebSocket and unix sockets.
  - Primitives: **Thread** (conversation), **Turn** (one user request plus the agent work after it) and **Item** (user message, agent message, command run, file change, tool call).
  - Lifecycle: `initialize` → `thread/start|resume|fork` → `turn/start` → `turn/steer` / `turn/interrupt` → stream `item/started`, `item/completed`, `item/agentMessage/delta` → `turn/completed`.
  - `codex --remote ws://…` attaches the TUI to a remote app-server.
  - The docs mark app-server as "experimental and isn't supported for production workloads", and point CI/automation users to the SDK instead.
  - Source: [App Server docs](https://learn.chatgpt.com/docs/app-server.md)
- **Exec on app-server:** "Upgraded app-server command execution with streaming stdin/stdout/stderr plus TTY/PTY support, and wired `exec` to the new in-process app server path" (#13640, #14005). This means `codex exec` (headless mode) now runs on the same app-server path as the TUI — [changelog](https://learn.chatgpt.com/docs/changelog)
- **MCP-server mode removed:**
  - `codex mcp-server` was deprecated on 2026-08-24, and both it and the standalone `codex-mcp-server` binary were removed on Sept 5, 2026.
  - Migration target: "Use the Codex app server… It isn't an MCP server or a drop-in replacement."
  - External MCP *client* support continues via `codex mcp`.
  - In Jan 2026 the mcp-server `codex` tool had gained `threadId` for use with `codex-reply` (0.81.0, 0.87.0); that path is now superseded.
  - Sources: [MCP server removal doc](https://learn.chatgpt.com/docs/mcp-server.md); [changelog](https://learn.chatgpt.com/docs/changelog); [rust-v0.81.0](https://github.com/openai/codex/releases/tag/rust-v0.81.0)
- **Background daemon:**
  - `codex-app-server-daemon` (experimental) "backs the machine-readable `codex app-server` lifecycle commands used by remote clients such as the desktop and mobile apps… intended for Codex instances launched over SSH".
  - Commands: `codex app-server daemon start|restart|update|enable-remote-control|…`. It auto-updates hourly by default.
  - Release history:
    - 0.154.0 (2026-09-09): Windows sessions can share a background server.
    - 0.157.0 (2026-09-25): "automatic background-server startup for eligible interactive sessions".
    - 0.156.0: `/daemon` and `--no-daemon`.
  - Sources: [app-server-daemon README](https://github.com/openai/codex/blob/main/codex-rs/app-server-daemon/README.md); [changelog](https://learn.chatgpt.com/docs/changelog); [rust-v0.157.0](https://github.com/openai/codex/releases/tag/rust-v0.157.0)
- **Exec-server:** `codex-exec-server` is "a small JSON-RPC server for spawning and controlling subprocesses through `codex-utils-pty`". It speaks over WebSocket (`--remote URL --environment-id ID`) with bearer-token auth and exports `CODEX_THREAD_ID` and `CODEX_TOOL_CALL_ID` to child processes. This splits model/agent orchestration from the machine where commands run — [exec-server README](https://github.com/openai/codex/blob/main/codex-rs/exec-server/README.md)
- **Multiple environments:** "App-server sessions can now manage multiple environments and choose an environment and working directory per turn" (0.124.0, 2026-04-23) — [rust-v0.124.0](https://github.com/openai/codex/releases/tag/rust-v0.124.0)
- **Remote control:** `codex remote-control` gives "a simpler entrypoint for starting a headless, remotely controllable app-server" (0.130.0, 2026-05-08). "Codex Remote" reached GA on 2026-06-23, allowing use from the ChatGPT mobile app — [rust-v0.130.0](https://github.com/openai/codex/releases/tag/rust-v0.130.0); [changelog](https://learn.chatgpt.com/docs/changelog)
- **Agent loop:**
  - OpenAI's blog post "Unrolling the Codex agent loop" (Jan 23 2026, Michael Bolin) describes the loop as orchestrating user ↔ model (Responses API) ↔ tools.
  - Secondary summaries report three points:
    - Each request's prompt is an exact prefix extension of the previous one, to maximise prompt caching.
    - Cache misses come from changing tools, model or sandbox permissions.
    - Compaction uses a Responses `compact` endpoint once `auto_compact_limit` is exceeded.
  - Sources: [OpenAI blog](https://openai.com/index/unrolling-the-codex-agent-loop/) (403 to my fetcher); summaries via [search result aggregators](https://news.lavx.hu/article/unrolling-the-codex-agent-loop) and [codex.danielvaughan.com](https://codex.danielvaughan.com/2026/04/21/codex-cli-prompt-caching-maximise-cache-hits-cost-reduction/)
- **Front ends:**
  - The TUI got a full-screen transcript by default in 0.157.0.
  - Newer TUI features: side chats (`/side`) and an "agent command center" (`codex agents`).
  - `codex exec` is the headless/CI mode, with `--json`, `--output-schema`, `resume` and `fork`.
  - `codex exec resume --output-schema` arrived in 0.132.0; `codex exec fork` in 0.148.0.
  - Sources: [rust-v0.157.0](https://github.com/openai/codex/releases/tag/rust-v0.157.0); [rust-v0.167.0](https://github.com/openai/codex/releases/tag/rust-v0.167.0); [rust-v0.132.0](https://github.com/openai/codex/releases/tag/rust-v0.132.0); [changelog](https://learn.chatgpt.com/docs/changelog)
- **IDE and cloud:**
  - The IDE extension (VS Code/Cursor/Windsurf) launched in late Aug 2025, with "Move work between local ↔ cloud" (hand-off to Codex web).
  - The Codex macOS desktop app launched 2026-02-12, and the Windows app in March 2026.
  - Codex "joins the ChatGPT desktop app" (26.707, July 2026).
  - `/app` hands a CLI thread to Desktop (0.138.0, 2026-06-08).
  - Sources: [changelog](https://learn.chatgpt.com/docs/changelog); [rust-v0.138.0](https://github.com/openai/codex/releases/tag/rust-v0.138.0)
- **What is open source:** the CLI, SDK and app-server are open source. The IDE extension and Codex cloud are **not**. The `openai/codex` repo "doesn't accept external code contributions or pull requests" (issues only) — [Open Source doc](https://learn.chatgpt.com/docs/open-source.md)

### Inferences
- The center of gravity has moved from "a CLI" to "a local agent runtime/server with many clients". The TUI is now one client of app-server, and `codex exec` uses the in-process app server. That explains why so many 2026 release notes are app-server API items (fork, rollback, paginate, environments).
- Splitting app-server (orchestration) from exec-server (execution) and code-mode-host (JS runtime) supports remote and devbox execution, mobile control and enterprise deployments where the model loop and the code live on different machines.

### Gaps
- I could not fetch the primary OpenAI "Unrolling the Codex agent loop" post (HTTP 403). Details on prefix caching and compaction come from secondary summaries, so treat them as unverified wording.
- I did not read `core/src` source directly, for example the turn loop file names. The crate-level structure comes from directory listings and READMEs only.

---

## 2. Tool design (shell, apply_patch, editing, planning, web search, images, unified exec/PTY, code mode)

### Takeaway
Codex edits files mainly through the model-native **`apply_patch`** format (V4A-style, using context lines rather than line numbers, which OpenAI models are trained on). It runs commands through a shell tool that has evolved into **unified exec** (persistent PTY sessions, `exec_command`/`write_stdin`). In 2026 it added **Code Mode**, a JavaScript/V8 runtime from which the model calls tools programmatically. It also has built-in web search (cached by default since Jan 2026), image in/out, image generation and audio. Notably, the `update_plan` planning tool became **opt-in** in Sept 2026.

### Cited Findings
- **apply_patch format and why:**
  - OpenAI calls V4A "one recommended diff format, on which the model has been extensively trained".
  - Patches are wrapped in `*** Begin Patch` / `*** End Patch`, with per-file `*** Update File:` / `*** Add File:` / `*** Delete File:` and `-`/`+` lines.
  - No line numbers are used: 3 lines of context before and after, plus `@@` class/function anchors when context is ambiguous.
  - Source: [GPT-4.1 prompting guide](https://developers.openai.com/cookbook/examples/gpt4-1_prompting_guide)
- **apply_patch implementation:**
  - It lives in a dedicated `apply-patch` crate. `codex-core` simulates a virtual `apply_patch` executable via `--codex-run-as-apply-patch`, so patches can run through the same sandbox/exec path — [core README](https://github.com/openai/codex/blob/main/codex-rs/core/README.md)
  - Recent fixes: tolerant of whitespace-padded markers (0.79.0) and preserves CRLF line endings by default (0.162.0) — [rust-v0.79.0](https://github.com/openai/codex/releases/tag/rust-v0.79.0); [rust-v0.162.0](https://github.com/openai/codex/releases/tag/rust-v0.162.0)
  - Hooks treat `apply_patch` as matchable via `Edit` or `Write` aliases, which mirrors Claude Code's tool names — [Hooks doc](https://learn.chatgpt.com/docs/hooks.md)
- **Unified exec / PTY:**
  - "Enabled unified_exec on all non-Windows platforms" (0.96.0, 2026-02-04).
  - "Unified exec cleans up background processes" (0.86.0).
  - `/ps` command for background terminals (0.76.0, Dec 2025).
  - Piped non-PTY commands no longer hang on stdin (0.87.0).
  - "User shell commands now run under the user snapshot so aliases and shell config are honored" (0.87.0).
  - Sources: [rust-v0.96.0](https://github.com/openai/codex/releases/tag/rust-v0.96.0); [rust-v0.86.0](https://github.com/openai/codex/releases/tag/rust-v0.86.0); [rust-v0.76.0](https://github.com/openai/codex/releases/tag/rust-v0.76.0); [rust-v0.87.0](https://github.com/openai/codex/releases/tag/rust-v0.87.0)
  - The exec-server docs note that `exec_command` supplies the originating call ID — [exec-server README](https://github.com/openai/codex/blob/main/codex-rs/exec-server/README.md)
- **JS REPL to Code Mode:**
  - 0.100.0 (2026-02-12): "experimental, feature-gated JavaScript REPL runtime (js_repl) that can persist state across tool calls".
  - 0.106.0: promoted to /experimental, Node ≥22.22.0.
  - 0.114.0 (2026-03-11): "experimental code mode".
  - 0.120.0: code-mode tool declarations include MCP `outputSchema` types.
  - 0.146.0: app-server can use remote Code Mode hosts over WebSocket.
  - 0.162.0: "JavaScript helpers for streaming promise results… opt-in ranked tool search in Code Mode".
  - 0.166.0: switched Bazel to source-built **V8**.
  - Hooks still apply to tool calls made from code-mode JS.
  - Sources: [rust-v0.100.0](https://github.com/openai/codex/releases/tag/rust-v0.100.0); [rust-v0.114.0](https://github.com/openai/codex/releases/tag/rust-v0.114.0); [rust-v0.162.0](https://github.com/openai/codex/releases/tag/rust-v0.162.0); [rust-v0.166.0](https://github.com/openai/codex/releases/tag/rust-v0.166.0); [App Server doc](https://learn.chatgpt.com/docs/app-server.md); [Hooks doc](https://learn.chatgpt.com/docs/hooks.md)
- **Planning tool and Plan mode:**
  - Plan mode became default-on in 0.94.0 (2026-02-02), after "collaboration mode" beta (Coding vs Plan) in 0.90.0.
  - `request_user_input` was extended to Default mode in 0.106.0.
  - Plan Mode can "start implementation in a fresh context" (0.122.0).
  - **0.152.0 (2026-09-01): "The planning tool is disabled by default; enable it with `tools.update_plan.enabled = true`" (#41744).**
  - Sources: [rust-v0.94.0](https://github.com/openai/codex/releases/tag/rust-v0.94.0); [rust-v0.90.0](https://github.com/openai/codex/releases/tag/rust-v0.90.0); [rust-v0.122.0](https://github.com/openai/codex/releases/tag/rust-v0.122.0); [changelog](https://learn.chatgpt.com/docs/changelog)
- **Long-running goals:** `/goal` persisted workflows "with app-server APIs, model tools, runtime continuation" (0.128.0, 2026-04-30) — [rust-v0.128.0](https://github.com/openai/codex/releases/tag/rust-v0.128.0)
- **Web search:**
  - `web_search_cached` was added in 0.79.0 (2026-01-07).
  - Cached was the default in 0.92.0. On 2026-01-28, web search became enabled by default: `web_search = "cached" | "live" | "disabled"`. The cache is an "OpenAI-maintained index", and `--yolo` defaults to live.
  - An "indexed" mode in 0.142.0 allows live search while limiting direct page access to server-approved URLs.
  - Sources: [rust-v0.79.0](https://github.com/openai/codex/releases/tag/rust-v0.79.0); [changelog](https://learn.chatgpt.com/docs/changelog); [rust-v0.142.0](https://github.com/openai/codex/releases/tag/rust-v0.142.0)
- **Images and audio:**
  - Images in (Aug 2025).
  - Tool discovery and image generation on by default (0.122.0).
  - Audio inputs and realtime V3 voice (0.145.0); voice on by default (0.156.0).
  - Animated GIF generation (0.168.0).
  - Sources: [changelog](https://learn.chatgpt.com/docs/changelog); [rust-v0.122.0](https://github.com/openai/codex/releases/tag/rust-v0.122.0); [rust-v0.168.0](https://github.com/openai/codex/releases/tag/rust-v0.168.0)
- **Parallel tools:** read-only MCP tools with `readOnlyHint` run concurrently (0.134.0), and "independent read-only tools in parallel" (0.163.0) — [rust-v0.134.0](https://github.com/openai/codex/releases/tag/rust-v0.134.0); [rust-v0.163.0](https://github.com/openai/codex/releases/tag/rust-v0.163.0)
- **Dynamic tools:** "API v2 threads can now inject dynamic tools at startup" (0.92.0) — [rust-v0.92.0](https://github.com/openai/codex/releases/tag/rust-v0.92.0)

### Inferences
- The apply_patch choice is co-design between model and harness: OpenAI trains its models on that exact format, so a model-native patch grammar is more reliable for GPT models than a str_replace-style editor. The flip side is that the harness is tuned for OpenAI models.
- Code Mode, ranked tool search and deferred tool loading (#36856, "Support deferred loading for freeform tools") all aim to reduce tool-schema bloat in context as plugins, MCP and connectors grow.
- Making `update_plan` opt-in suggests newer models (GPT-6.x) plan internally well enough that an explicit TODO tool was no longer worth its tokens. That is inference; no rationale was stated.

### Gaps
- I did not verify the exact current tool names in source (e.g. `shell` vs `exec_command`/`write_stdin`) or whether apply_patch is currently exposed as a "freeform/custom" (grammar) tool or a JSON function. Release items reference "freeform tools" only indirectly.

---

## 3. Context management (AGENTS.md, compaction, caching, resume/fork, memory)

### Takeaway
Codex layers **AGENTS.md** files (global → repo root → cwd, 32 KiB cap) and **Team Config** `.codex/` layers. It compacts history automatically, server-side through the Responses compact endpoint, and supports full resume/fork/rollback/archive of threads stored as rollouts plus a SQLite state DB. Since late 2026 it ships a two-phase background **memories** pipeline (memory v2 default for fresh profiles from 0.165.0).

### Cited Findings
- **AGENTS.md discovery:**
  - Global scope is `~/.codex/AGENTS.override.md` or `AGENTS.md` (first non-empty file).
  - Project scope walks from the git root down to cwd, checking `AGENTS.override.md`, then `AGENTS.md`, then fallback names.
  - Files are concatenated root-down, so closer files win.
  - Discovery stops at `project_doc_max_bytes` (32 KiB default). `project_doc_fallback_filenames` lets repos reuse e.g. `TEAM_GUIDE.md`.
  - Source: [AGENTS.md doc](https://learn.chatgpt.com/docs/agent-configuration/agents-md.md)
- **Team Config (2026-01-23):** shares `config.toml`, `rules/` and `skills/` via `.codex/` folders in cwd, parents and repo root, plus `~/.codex/` and `/etc/codex/`. `requirements.toml` enforces admin constraints. Project-local `.codex/config.toml` arrived in 0.78.0 — [changelog](https://learn.chatgpt.com/docs/changelog); [rust-v0.78.0](https://github.com/openai/codex/releases/tag/rust-v0.78.0)
- **Compaction history:**
  - Auto-compaction and `codex resume` arrived with GPT-5-Codex in Sept 2025 — [changelog](https://learn.chatgpt.com/docs/changelog)
  - App-server `thread/compact` async RPC (0.96.0) — [rust-v0.96.0](https://github.com/openai/codex/releases/tag/rust-v0.96.0)
  - Accurate token estimation during compaction (0.87.0) — [rust-v0.87.0](https://github.com/openai/codex/releases/tag/rust-v0.87.0)
  - "remote conversation compaction for Amazon Bedrock" (0.147.0) — [changelog](https://learn.chatgpt.com/docs/changelog)
  - "remote compaction capabilities for custom Responses-compatible model providers" (0.162.0) — [rust-v0.162.0](https://github.com/openai/codex/releases/tag/rust-v0.162.0)
  - Failed compaction no longer leaves partial summaries (0.164.0) — [rust-v0.164.0](https://github.com/openai/codex/releases/tag/rust-v0.164.0)
  - Reasoning-token accounting preserved across resume/fork "to avoid premature compaction" (0.166.0) — [rust-v0.166.0](https://github.com/openai/codex/releases/tag/rust-v0.166.0)
  - `PreCompact`/`PostCompact` hooks — [Hooks doc](https://learn.chatgpt.com/docs/hooks.md)
- **Experimental context management (0.153.0, 2026-09-03):** `features.context_management.experimental_mode` enables "token-budget context, history notes, and the new_context tool" for eligible ChatGPT plans on the Codex backend (not API keys or custom providers) — [changelog](https://learn.chatgpt.com/docs/changelog)
- **Rollout token budgets (0.142.0):** "Configurable rollout token budgets track usage across agent threads… abort turns when exhausted" — [rust-v0.142.0](https://github.com/openai/codex/releases/tag/rust-v0.142.0)
- **Prompt caching:** secondary analyses of the OpenAI agent-loop post say Codex keeps prompts append-only, so each request is a prefix extension. Changing tools, model or sandbox mid-session breaks the cache — [codex.danielvaughan.com](https://codex.danielvaughan.com/2026/04/21/codex-cli-prompt-caching-maximise-cache-hits-cost-reduction/) (third-party, unverified against primary)
- **Resume, fork and related thread operations:**
  - Fork endpoints (0.80.0, 2026-01-09).
  - `thread/rollback` "so IDE clients can undo the last N turns" (0.79.0).
  - `thread/unarchive` (0.92.0).
  - Paginated thread history and efficient resume (0.145.0).
  - Temporary forks (0.146.0).
  - `codex exec fork` (0.148.0).
  - Archive/delete (0.136.0, 0.140.0).
  - Experimental "attached thread forks" (0.165.0).
  - Local history search (0.134.0).
  - Sources: [rust-v0.80.0](https://github.com/openai/codex/releases/tag/rust-v0.80.0); [rust-v0.79.0](https://github.com/openai/codex/releases/tag/rust-v0.79.0); [changelog](https://learn.chatgpt.com/docs/changelog); [rust-v0.165.0](https://github.com/openai/codex/releases/tag/rust-v0.165.0)
- **Memories pipeline:**
  - It runs at root-session start, only for non-ephemeral sessions that are not sub-agents and have a state DB.
  - **Phase 1** extracts a structured `raw_memory` and `rollout_summary` per eligible idle rollout, in parallel, with secrets redacted.
  - **Phase 2** consolidates.
  - Crates: `codex-memories-read` (injection and citation parsing) and `codex-memories-write`.
  - Source: [memories README](https://github.com/openai/codex/blob/main/codex-rs/memories/README.md)
- **Memories timeline:**
  - `/m_update`, `/m_drop` (0.100.0).
  - "diff-based forgetting and usage-aware memory selection" (0.106.0).
  - Workspace-scoped writes and "guardrails against saving stale or polluted facts" (0.110.0).
  - "memory v2 by default for fresh profiles and… importing external-agent memories" (0.165.0, 2026-10-27).
  - Sources: [rust-v0.100.0](https://github.com/openai/codex/releases/tag/rust-v0.100.0); [rust-v0.106.0](https://github.com/openai/codex/releases/tag/rust-v0.106.0); [rust-v0.110.0](https://github.com/openai/codex/releases/tag/rust-v0.110.0); [rust-v0.165.0](https://github.com/openai/codex/releases/tag/rust-v0.165.0)
- **Memories guidance:** the docs say to treat memories "as a helpful recall layer, not as the only source for rules", and to keep required guidance in AGENTS.md. Users can choose whether tool-assisted chats contribute to memories — [Memories doc](https://learn.chatgpt.com/docs/customization/memories.md)

### Inferences
- Codex's context strategy relies on server-side features: Responses compaction, encrypted reasoning carry-over, and the OpenAI web-search cache. Some features are gated to the "Codex backend" or ChatGPT sign-in and do not apply to API-key or custom-provider sessions, so a full experience is tied to OpenAI's backend.

### Gaps
- No primary source confirmed the exact default `auto_compact_limit` or the compaction prompt.

---

## 4. Safety (per-OS sandbox, approvals, network)

### Takeaway
Codex is **sandboxed by default**: OS-enforced, workspace-write, with no network by default. The implementation differs by OS:
- **macOS:** Seatbelt (`sandbox-exec`).
- **Linux:** bubblewrap plus seccomp. Landlock is now legacy.
- **Windows:** native sandboxes, either MXC BaseContainer (recommended), "elevated" or "unelevated" restricted-token.

The sandbox is paired with approval policies, a managed network proxy (allow/deny lists, MITM "limited" mode), execpolicy rules, permission profiles, and an LLM "auto-review" (Guardian) agent for approvals.

### Cited Findings
- **Defaults:** "By default, the agent runs with network access turned off. Locally, Codex uses an OS-enforced sandbox that limits what it can touch (typically to the current workspace), plus an approval policy." The `Auto` preset is `--sandbox workspace-write --ask-for-approval on-request` — [Agent approvals & security](https://learn.chatgpt.com/docs/agent-approvals-security.md)
- **Retired policy:** `approval_policy = "untrusted"` is retired and can block startup. Use `[projects."…"] trust_level = "untrusted"` instead — [same](https://learn.chatgpt.com/docs/agent-approvals-security.md)
- **Destructive tool calls:** these MCP/app calls (destructive annotation) always require approval — [same](https://learn.chatgpt.com/docs/agent-approvals-security.md)
- **macOS:** expects `/usr/bin/sandbox-exec`. The Seatbelt profile allows writes in writable roots but keeps `.git` (including the resolved `gitdir:`) and `.codex` read-only — [core README](https://github.com/openai/codex/blob/main/codex-rs/core/README.md)
- **Linux helper:**
  - "uses bubblewrap for filesystem and namespace isolation, and seccomp for syscall filtering". Rules are `--ro-bind / /` by default, `--bind` for writable roots, and `.git`/`.codex` re-applied read-only.
  - Namespaces: `--unshare-user`, `--unshare-pid`, and `--unshare-net` when network is restricted.
  - seccomp blocks network syscalls under restricted network and always blocks `io_uring`.
  - It uses system `bwrap`, falling back to a bundled `bwrap`. WSL1 is unsupported.
  - "The legacy Landlock option is rejected for these policies because it cannot isolate app-server Unix sockets."
  - Managed-proxy mode uses a TCP→UDS→TCP bridge, plus an optional "transparent TCP" mode with a private DNS stub.
  - Source: [linux-sandbox README](https://github.com/openai/codex/blob/main/codex-rs/linux-sandbox/README.md)
  - History: Jan 2026, fallback to Landlock-only when user namespaces are unavailable, later reverted (0.85.0); read-only mounts (0.81.0) — [rust-v0.85.0](https://github.com/openai/codex/releases/tag/rust-v0.85.0); [rust-v0.81.0](https://github.com/openai/codex/releases/tag/rust-v0.81.0)
- **Windows sandboxes:** three implementations — [Windows sandbox doc](https://learn.chatgpt.com/docs/windows/windows-sandbox.md):
  - `mxc` (recommended): "native process isolation without administrator-approved setup, additional Windows accounts, or local firewall rules".
  - `elevated`: needs admin setup.
  - `unelevated`: restricted token, with weaker network isolation and no denied-read paths.
- **MXC backend:** routes through Microsoft's MXC `BaseContainerRunner`. It allows loopback (for the proxy) and denies direct non-loopback egress — [mxc-sandbox README](https://github.com/openai/codex/blob/main/codex-rs/mxc-sandbox/README.md)
- **Windows timeline:**
  - Elevated sandbox onboarding and `/elevate-sandbox` (0.80.0, Jan 2026).
  - Windows sandbox OS-level proxy-only egress rules (0.118.0, 2026-03-31).
  - `codex sandbox setup --elevated` alpha (0.136.0).
  - Windows Codex app with native sandbox (Mar 2026), "without moving your workflow into WSL… or by deactivating the sandbox".
  - Sources: [rust-v0.80.0](https://github.com/openai/codex/releases/tag/rust-v0.80.0); [rust-v0.118.0](https://github.com/openai/codex/releases/tag/rust-v0.118.0); [rust-v0.136.0](https://github.com/openai/codex/releases/tag/rust-v0.136.0); [changelog](https://learn.chatgpt.com/docs/changelog)
- **Network proxy:**
  - `codex-network-proxy` runs a local HTTP proxy (127.0.0.1:3128) and SOCKS5 proxy (:8081), configured under `[permissions.<profile>.network]`.
  - Modes: `full` and `limited` (read-only; HTTPS MITM with an in-memory CA). It supports allow/deny host lists and blocks local/private IPs by default.
  - It was introduced in 0.90.0 ("network sandbox proxy with policy enforcement").
  - Structured network approvals came in 0.102.0.
  - Sources: [network-proxy README](https://github.com/openai/codex/blob/main/codex-rs/network-proxy/README.md); [rust-v0.90.0](https://github.com/openai/codex/releases/tag/rust-v0.90.0); [rust-v0.102.0](https://github.com/openai/codex/releases/tag/rust-v0.102.0)
- **Permission profiles:**
  - Split filesystem policies (e.g. `/repo = write`, `/repo/a = none`) and deny-read globs (e.g. `"**/*.env" = "none"`).
  - Timeline: deny-read glob policies (0.122.0); permission profiles with built-in defaults (0.128.0); `--profile` as primary selector (0.134.0); `.aws` protected by default under writable roots (0.159.0).
  - Sources: [linux-sandbox README](https://github.com/openai/codex/blob/main/codex-rs/linux-sandbox/README.md); [rust-v0.122.0](https://github.com/openai/codex/releases/tag/rust-v0.122.0); [rust-v0.128.0](https://github.com/openai/codex/releases/tag/rust-v0.128.0); [rust-v0.159.0](https://github.com/openai/codex/releases/tag/rust-v0.159.0)
- **Exec policy / rules:** control which commands may run outside the sandbox. Rules can carry justifications (0.78.0). Managed `prompt-user` rules require a fresh human decision even under auto-review — [Rules doc](https://learn.chatgpt.com/docs/agent-configuration/rules.md); [rust-v0.78.0](https://github.com/openai/codex/releases/tag/rust-v0.78.0); [app-server README](https://github.com/openai/codex/blob/main/codex-rs/app-server/README.md)
- **Auto-review:** "sends eligible approval requests to a separate reviewer agent". It only applies with interactive approvals (`on-request`). It was announced in the Codex app on 2026-04-20 as "Automatic approval reviews" — [Auto-review doc](https://learn.chatgpt.com/docs/sandboxing/auto-review.md); [changelog](https://learn.chatgpt.com/docs/changelog)
- **GPT-6 Astra monitoring:** includes asynchronous safety monitoring that "can pause a task" — [Agent approvals & security](https://learn.chatgpt.com/docs/agent-approvals-security.md)
- **Enterprise controls:**
  - `requirements.toml` (`allowed_sandbox_modes`, 0.77.0), `/etc/codex/requirements.toml` (0.76.0), and macOS MDM-managed config (0.78.0).
  - `ExternalSandbox` policy (0.76.0), for when Codex runs inside an already-sandboxed container.
  - A closed policy bypass via `CODEX_MANAGED_CONFIG_PATH` (0.79.0).
  - Sources: [rust-v0.77.0](https://github.com/openai/codex/releases/tag/rust-v0.77.0); [rust-v0.76.0](https://github.com/openai/codex/releases/tag/rust-v0.76.0); [rust-v0.78.0](https://github.com/openai/codex/releases/tag/rust-v0.78.0); [rust-v0.79.0](https://github.com/openai/codex/releases/tag/rust-v0.79.0)
- **Credential masking:** "Mask credentials during supported remote Bash commands" (0.164.0) — [rust-v0.164.0](https://github.com/openai/codex/releases/tag/rust-v0.164.0)

### Inferences
- The move from Landlock to bubblewrap on Linux and the new MXC backend on Windows both serve richer, *split* filesystem policies (deny-read carve-outs, reopened children) and socket isolation needed by the daemon/app-server architecture. The release notes say policies that can't be enforced "fail closed".
- Security hardening appears in nearly every release (symlink, case-variant path and DNS-before-permission fixes). This is a heavy ongoing investment, but it also signals a large attack surface.

### Gaps
- I did not inspect the Seatbelt `.sbpl` profile text or the seccomp syscall list directly.

---

## 5. Extensibility (MCP, prompts/slash commands, skills, hooks, plugins, SDKs, GitHub Action, multi-agent)

### Takeaway
By late 2026 Codex has an extension surface comparable to Claude Code's:
- MCP client (OAuth, streamable HTTP).
- Skills (agentskills.io folder standard); custom prompts deprecated in favour of skills.
- Stable hooks with Claude-Code-like event names, plus MCP-tool hooks and async hooks.
- Plugins bundling skills, MCP, apps and hooks, with marketplaces, including importing Claude Code plugin marketplaces.
- TypeScript and Python SDKs, a GitHub Action, and multi-agent V2 with roles and depth/thread caps.

### Cited Findings
- **Skills:**
  - Launched in Dec 2025 as "reusable bundles of instructions (plus optional scripts and resources)" following the agentskills.io folder standard, installable per user or per repo — [changelog](https://learn.chatgpt.com/docs/changelog)
  - Default-on in 0.76.0, with admin-scoped skills — [rust-v0.76.0](https://github.com/openai/codex/releases/tag/rust-v0.76.0)
  - `SKILL.toml` metadata (0.86.0) — [rust-v0.86.0](https://github.com/openai/codex/releases/tag/rust-v0.86.0)
  - `.agents/skills` (0.94.0) — [rust-v0.94.0](https://github.com/openai/codex/releases/tag/rust-v0.94.0)
- **Custom prompts:** deprecated 2026-01-22: "Use skills for reusable instructions" — [changelog](https://learn.chatgpt.com/docs/changelog)
- **`/presets`:** ten numbered slots for reusable prompts and slash commands (0.164.0) — [rust-v0.164.0](https://github.com/openai/codex/releases/tag/rust-v0.164.0)
- **Hooks:**
  - Experimental engine with SessionStart/Stop (0.114.0, 2026-03-11) and `userpromptsubmit` (0.116.0).
  - "Hooks are now stable, can be configured inline in config.toml and managed requirements.toml, and can observe MCP tools as well as apply_patch and long-running Bash" (0.124.0, 2026-04-23).
  - Async hooks and hooks that invoke MCP tools (0.148.0); Interrupt hooks (0.150.0).
  - Current events: `PreToolUse`, `PostToolUse`, `PermissionRequest`, `PreCompact`, `PostCompact`, `PreModelRequest`, `PostModelRequest`, `SessionStart` (startup, resume, clear, compact, fork), `SessionEnd`, `SubagentStart`, `SubagentStop`, `UserPromptSubmit`, `Stop` and `Interrupt`.
  - Admins can set `allow_managed_hooks_only`.
  - Sources: [rust-v0.114.0](https://github.com/openai/codex/releases/tag/rust-v0.114.0); [rust-v0.116.0](https://github.com/openai/codex/releases/tag/rust-v0.116.0); [rust-v0.124.0](https://github.com/openai/codex/releases/tag/rust-v0.124.0); [changelog](https://learn.chatgpt.com/docs/changelog); [Hooks doc](https://learn.chatgpt.com/docs/hooks.md); [docs/config.md](https://github.com/openai/codex/blob/main/docs/config.md)
- **Plugins:**
  - The system arrived in 0.110.0 (2026-03-05): load "skills, MCP entries, and app connectors from config or a local marketplace".
  - Announced in March 2026. Structure is a `.codex-plugin/plugin.json` manifest plus `skills/`, `.app.json`, `.mcp.json` and `assets/`, installable per user (`~/.agents/plugins/marketplace.json`) or per repo.
  - Plugin-bundled hooks (0.128.0); remote plugins on by default (0.143.0).
  - "Support Agent Plugins manifests… additional plugin marketplaces for Amazon Bedrock and Claude Code" (0.146.0, 2026-07-29); "portable Agent Plugins" (0.147.0).
  - Sources: [rust-v0.110.0](https://github.com/openai/codex/releases/tag/rust-v0.110.0); [changelog](https://learn.chatgpt.com/docs/changelog); [rust-v0.128.0](https://github.com/openai/codex/releases/tag/rust-v0.128.0)
- **MCP client:**
  - OAuth for streamable HTTP without a feature flag (0.77.0).
  - OAuth scopes in config (0.92.0).
  - Per-tool `output_token_limit` (0.152.0).
  - `/mcp login` (0.161.0).
  - Enterprise MCP auth (0.164.0).
  - Connectors (ChatGPT apps) via app-server and MCP (0.90.0).
  - Sources: [rust-v0.77.0](https://github.com/openai/codex/releases/tag/rust-v0.77.0); [rust-v0.92.0](https://github.com/openai/codex/releases/tag/rust-v0.92.0); [changelog](https://learn.chatgpt.com/docs/changelog); [rust-v0.161.0](https://github.com/openai/codex/releases/tag/rust-v0.161.0); [rust-v0.164.0](https://github.com/openai/codex/releases/tag/rust-v0.164.0); [rust-v0.90.0](https://github.com/openai/codex/releases/tag/rust-v0.90.0)
- **TypeScript SDK (`@openai/codex-sdk`):**
  - "wraps the `codex` CLI… spawns the CLI and exchanges JSONL events over stdin/stdout".
  - API: `startThread()`, `run()` / `runStreamed()`, and `outputSchema` for structured output.
  - Launched with Codex GA (Oct 2025) together with the Codex GitHub Action.
  - Sources: [sdk/typescript README](https://github.com/openai/codex/blob/main/sdk/typescript/README.md); [changelog](https://learn.chatgpt.com/docs/changelog)
- **Python SDK (`pip install openai-codex`):** `Codex().thread_start().run(...)`, with first-class auth since 0.132.0 (2026-05-20) — [sdk/python README](https://github.com/openai/codex/blob/main/sdk/python/README.md); [rust-v0.132.0](https://github.com/openai/codex/releases/tag/rust-v0.132.0)
- **Multi-agent / subagents timeline:**
  - Jan 2026 "agent control" lets a session spawn or message other conversations (0.79.0).
  - `spawn_agent` with role presets and `send_input` with interrupt (0.85.0).
  - Wait on multiple IDs (0.87.0).
  - Explorer role and max-depth guardrails (0.92.0).
  - Custom roles via config (0.102.0).
  - MultiAgentV2 thread caps and depth (0.128.0).
  - "Stabilized the opt-in multi-agent V2… configurable sub-agent models, reasoning levels, concurrency" (0.145.0).
  - Delegation modes disabled / explicit-only / proactive (0.142.0).
  - Current docs: "Current Codex releases enable subagent workflows by default", with custom agents that use different models and instructions. Subagents "consume more tokens".
  - Sources: [rust-v0.79.0](https://github.com/openai/codex/releases/tag/rust-v0.79.0); [rust-v0.85.0](https://github.com/openai/codex/releases/tag/rust-v0.85.0); [rust-v0.92.0](https://github.com/openai/codex/releases/tag/rust-v0.92.0); [rust-v0.102.0](https://github.com/openai/codex/releases/tag/rust-v0.102.0); [rust-v0.128.0](https://github.com/openai/codex/releases/tag/rust-v0.128.0); [changelog](https://learn.chatgpt.com/docs/changelog); [rust-v0.142.0](https://github.com/openai/codex/releases/tag/rust-v0.142.0); [Subagents doc](https://learn.chatgpt.com/docs/agent-configuration/subagents.md)
  - 0.168.0 warns when `features.multi_agent` is set and points to `agents.enabled` — [changelog](https://learn.chatgpt.com/docs/changelog)
- **Worktrees:** experimental `--worktree` / `/worktree` (0.154.0); on by default (0.156.0); managed worktree tools (0.162.0) — [changelog](https://learn.chatgpt.com/docs/changelog); [rust-v0.162.0](https://github.com/openai/codex/releases/tag/rust-v0.162.0)
- **Migration from competitors:**
  - `/import` from Claude Code (0.140.0, 2026-06-15).
  - Expanded to migrate "Cursor and Claude Code settings, MCP servers, plugins, sessions, commands, and project-scoped memories" (0.145.0).
  - Sources: [rust-v0.140.0](https://github.com/openai/codex/releases/tag/rust-v0.140.0); [changelog](https://learn.chatgpt.com/docs/changelog)

### Inferences
- Codex has largely converged on Claude Code's extension vocabulary: hooks event names, `Edit`/`Write` matcher aliases, skills, plugins and subagents. It explicitly imports Claude Code configs and marketplaces, which lowers switching costs.

### Gaps
- I did not read the GitHub Action (`openai/codex-action`) details or the full subagent config schema.

---

## 6. Model support and reasoning effort

### Takeaway
Codex is built around OpenAI models. Model history: gpt-5-codex (Sept 2025) → 5.1-Codex(-Max) → 5.2-Codex → 5.3-Codex → GPT-5.4/5.5 → GPT-6 Sol/Luna/Astra → GPT-6.1 Sol (default Sept 2026) / Terra (Oct 2026). Configurable providers have expanded a lot: Amazon Bedrock and Google Vertex AI are built in, and there are custom Responses/Chat-compatible providers plus Ollama/LM Studio crates. Some features remain Codex-backend-only.

### Cited Findings
- **Model timeline:**
  - GPT-5-Codex (2025-09-15; API 2025-09-23).
  - gpt-5-codex-mini, GPT-5.1-Codex/-Mini, GPT-5.1-Codex-Max (Nov 2025).
  - GPT-5.2-Codex (Dec 2025).
  - GPT-5.3-Codex (0.98.0, 2026-02-05).
  - GPT-5.3-Codex-Spark research preview (Feb 2026, deprecated 2026-09-14).
  - GPT-5.4 and 5.4 mini (Mar 2026).
  - GPT-5.5 (2026-04-22; retiring 2026-10-14).
  - GPT-6 Sol/Luna (0.157.0, Sept 2026) and GPT-6-Astra (0.154.0).
  - GPT-6.1 Sol default (0.161.0, 2026-10-07).
  - GPT-6.1 Terra (0.165.0).
  - Sources: [changelog](https://learn.chatgpt.com/docs/changelog); [rust-v0.98.0](https://github.com/openai/codex/releases/tag/rust-v0.98.0); [rust-v0.161.0](https://github.com/openai/codex/releases/tag/rust-v0.161.0); [rust-v0.165.0](https://github.com/openai/codex/releases/tag/rust-v0.165.0)
- **Docs today:** `codex --model gpt-6.1-sol` or `codex -m gpt-6.1-terra`. GPT-6.1 Sol offers "near-Astra performance at a lower cost" — [Models doc](https://learn.chatgpt.com/docs/models.md)
- **Reasoning effort:**
  - Alt+, and Alt+. shortcuts (0.124.0).
  - Model-defined effort levels advertised in model order (0.138.0).
  - "Ultra reasoning" with multi-agent concurrency warning (0.144.0).
  - Max reasoning effort on Bedrock (0.143.0).
  - Mid-conversation effort changes default-on (0.165.0).
  - Fast/flex service tiers (0.110.0); Fast default for eligible plans (0.124.0).
  - Sources: [rust-v0.124.0](https://github.com/openai/codex/releases/tag/rust-v0.124.0); [rust-v0.138.0](https://github.com/openai/codex/releases/tag/rust-v0.138.0); [changelog](https://learn.chatgpt.com/docs/changelog); [rust-v0.165.0](https://github.com/openai/codex/releases/tag/rust-v0.165.0); [rust-v0.110.0](https://github.com/openai/codex/releases/tag/rust-v0.110.0)
- **Non-OpenAI-hosted providers:**
  - Amazon Bedrock: announced June 2026. SigV4 for OpenAI-compatible providers (0.124.0); built-in Bedrock Runtime provider (0.148.0).
  - Google Cloud Vertex AI built-in provider `model_provider = "gcp"` (0.165.0, 2026-10-27).
  - Custom providers with dynamic bearer tokens (0.118.0); add/edit custom providers from the TUI (0.169.0).
  - Chat Completions compatibility fixes (0.78.0).
  - `ollama` and `lmstudio` crates in the workspace.
  - Sources: [changelog](https://learn.chatgpt.com/docs/changelog); [rust-v0.124.0](https://github.com/openai/codex/releases/tag/rust-v0.124.0); [rust-v0.165.0](https://github.com/openai/codex/releases/tag/rust-v0.165.0); [rust-v0.118.0](https://github.com/openai/codex/releases/tag/rust-v0.118.0); [rust-v0.169.0](https://github.com/openai/codex/releases/tag/rust-v0.169.0); [rust-v0.78.0](https://github.com/openai/codex/releases/tag/rust-v0.78.0); [codex-rs tree](https://github.com/openai/codex/tree/main/codex-rs)
- **Backend-gated features:** "context_management.experimental_mode… API-key sessions, custom providers… [excluded]" (0.153.0); Daybreak (cyber-access program) gated by account eligibility (0.161.0–0.163.0) — [changelog](https://learn.chatgpt.com/docs/changelog); [rust-v0.161.0](https://github.com/openai/codex/releases/tag/rust-v0.161.0)
- **Sign-in:** recommended via a ChatGPT plan (Plus/Pro/Business/Edu/Enterprise); API key is supported with "additional setup" — [README](https://github.com/openai/codex/blob/main/README.md)

### Inferences
- In practice Codex is "OpenAI models anywhere": the Bedrock and Vertex providers serve OpenAI models through those clouds rather than arbitrary third-party frontier models. Truly third-party/OSS models go through custom or Ollama providers, which lose apply_patch training alignment and backend-only features.

### Gaps
- No source confirmed whether Bedrock/Vertex support covers non-OpenAI models, such as Anthropic models on Bedrock. Release notes only mention GPT models in those catalogs.

---

## 7. Notable recent changes (Nov 2025 → Nov 2026) and the capability each supports

### Takeaway
The last 12 months moved Codex in four directions:
- **From a single-terminal agent to a multi-client agent platform:** app-server, daemon, remote, mobile, desktop and worktrees.
- **From one agent to orchestrated multi-agent:** subagents, roles, goals, auto-review.
- **Toward enterprise and multi-cloud:** requirements.toml, MDM, Bedrock/Vertex, managed hooks and network policy, Windows-native sandbox.
- **Toward an extension ecosystem:** skills → plugins → hooks, with migration from Claude Code and Cursor.

### Cited Findings (date — version — change → capability)
- **2025-12-18, 0.74.0:** GPT-5.2-Codex; `/experimental` → feature-flag rollout channel — [rust-v0.74.0](https://github.com/openai/codex/releases/tag/rust-v0.74.0)
- **2025-12-19, 0.76.0:** skills default-on, admin-scoped skills, `ExternalSandbox` policy, `/etc/codex/requirements.toml`, `/ps` → reusable workflows, enterprise policy, containerised deployments — [rust-v0.76.0](https://github.com/openai/codex/releases/tag/rust-v0.76.0)
- **2026-01-06, 0.78.0:** project `.codex/config.toml` layering and MDM-managed requirements on macOS → team/enterprise config — [rust-v0.78.0](https://github.com/openai/codex/releases/tag/rust-v0.78.0)
- **2026-01-07, 0.79.0:** multi-conversation "agent control" and `thread/rollback` → multi-agent and IDE undo — [rust-v0.79.0](https://github.com/openai/codex/releases/tag/rust-v0.79.0)
- **2026-01-09, 0.80.0:** thread fork, `requirement/list`, elevated Windows sandbox onboarding → branching sessions, Windows safety — [rust-v0.80.0](https://github.com/openai/codex/releases/tag/rust-v0.80.0)
- **2026-01-14, 0.81.0:** default API model gpt-5.2-codex; device-code login for headless runs; Bazel build → headless/SSH use — [rust-v0.81.0](https://github.com/openai/codex/releases/tag/rust-v0.81.0)
- **2026-01-25, 0.90.0:** network sandbox proxy; connectors; Plan/Coding collaboration modes → controlled egress, ChatGPT apps, plan→execute flow — [rust-v0.90.0](https://github.com/openai/codex/releases/tag/rust-v0.90.0)
- **2026-02-04, 0.96.0:** unified_exec on all non-Windows; `thread/compact` RPC → long-running interactive processes, client-driven compaction — [rust-v0.96.0](https://github.com/openai/codex/releases/tag/rust-v0.96.0)
- **2026-02-05, 0.98.0:** GPT-5.3-Codex; steer mode stable (Enter sends during a running task) → mid-task steering — [rust-v0.98.0](https://github.com/openai/codex/releases/tag/rust-v0.98.0)
- **2026-02-12, 0.100.0:** js_repl, app-server WebSocket transport, memory commands → programmatic tool use, remote clients, memory. Codex macOS app launched the same day — [rust-v0.100.0](https://github.com/openai/codex/releases/tag/rust-v0.100.0); [changelog](https://learn.chatgpt.com/docs/changelog)
- **2026-03-05, 0.110.0:** plugin system, `/fast` service tiers, memory guardrails → ecosystem, speed/cost trade-off — [rust-v0.110.0](https://github.com/openai/codex/releases/tag/rust-v0.110.0)
- **2026-03-11, 0.114.0:** code mode (experimental), hooks engine (experimental), `/readyz` and `/healthz` → isolated JS tool orchestration, lifecycle automation, server deployments — [rust-v0.114.0](https://github.com/openai/codex/releases/tag/rust-v0.114.0)
- **2026-03-31, 0.118.0:** Windows OS-level proxy-only egress; dynamic provider tokens → Windows network safety, enterprise gateways — [rust-v0.118.0](https://github.com/openai/codex/releases/tag/rust-v0.118.0)
- **2026-04-20, 0.122.0:** `/side` chats, deny-read glob policies, tool discovery and image generation default → secret protection, context isolation — [rust-v0.122.0](https://github.com/openai/codex/releases/tag/rust-v0.122.0)
- **2026-04-23, 0.124.0:** hooks stable; multi-environment app-server; Bedrock SigV4 → enterprise automation, remote/multi-workspace, multi-cloud — [rust-v0.124.0](https://github.com/openai/codex/releases/tag/rust-v0.124.0)
- **2026-04-30, 0.128.0:** `/goal` persisted long-running workflows; permission profiles; external-agent session import → long-horizon autonomy, migration — [rust-v0.128.0](https://github.com/openai/codex/releases/tag/rust-v0.128.0)
- **2026-05-08, 0.130.0:** `codex remote-control` headless app-server → mobile/remote control (Codex Remote GA 2026-06-23) — [rust-v0.130.0](https://github.com/openai/codex/releases/tag/rust-v0.130.0); [changelog](https://learn.chatgpt.com/docs/changelog)
- **2026-06-15, 0.140.0:** `/import` from Claude Code; encrypted local credential storage → competitive migration, security — [rust-v0.140.0](https://github.com/openai/codex/releases/tag/rust-v0.140.0)
- **2026-06-22, 0.142.0:** rollout token budgets; delegation modes; indexed web search → cost control for multi-agent, safer web — [rust-v0.142.0](https://github.com/openai/codex/releases/tag/rust-v0.142.0)
- **2026-07-21, 0.145.0:** multi-agent V2 stabilised; audio and realtime V3; Bedrock login; `/import` from Cursor/Claude Code expanded — [changelog](https://learn.chatgpt.com/docs/changelog)
- **2026-08-18, 0.148.0:** async/MCP hooks, `codex exec fork`, Bedrock Runtime built-in — [changelog](https://learn.chatgpt.com/docs/changelog)
- **2026-08-24 / 2026-09-05:** `codex mcp-server` deprecated, then removed → consolidate on app-server — [changelog](https://learn.chatgpt.com/docs/changelog)
- **2026-09-01, 0.152.0:** `update_plan` tool opt-in → leaner default toolset — [changelog](https://learn.chatgpt.com/docs/changelog)
- **2026-09-03, 0.153.0:** experimental token-budget context management with `new_context` tool → long sessions — [changelog](https://learn.chatgpt.com/docs/changelog)
- **2026-09-09 to 09-25, 0.154.0–0.157.0:** worktrees (default-on in 0.156.0), shared background daemon (incl. Windows), voice default, GPT-6 models, auto-start daemon → parallel isolated tasks, multi-client sessions — [changelog](https://learn.chatgpt.com/docs/changelog); [rust-v0.157.0](https://github.com/openai/codex/releases/tag/rust-v0.157.0)
- **2026-10-07, 0.161.0:** GPT-6.1 Sol default; `/mcp login`; Daybreak / Cyber access program → security research tiers — [rust-v0.161.0](https://github.com/openai/codex/releases/tag/rust-v0.161.0)
- **2026-10-15, 0.163.0:** steer-while-responding; parallel read-only tools; network proxy DNS hardening — [rust-v0.163.0](https://github.com/openai/codex/releases/tag/rust-v0.163.0)
- **2026-10-27, 0.165.0:** Vertex AI provider, memory v2 default, attached thread forks — [rust-v0.165.0](https://github.com/openai/codex/releases/tag/rust-v0.165.0)
- **2026-11-06 / 11-13, 0.167.0–0.169.0:**
  - Agent command center (`codex agents`), backend switching, GCP setup wizard.
  - Terminal workspace with side-chat tabs; opt-in Cloud connection from the terminal.
  - `codex exec` keeps project config and MCP disabled in untrusted directories (`--trust`).
  - Sources: [rust-v0.167.0](https://github.com/openai/codex/releases/tag/rust-v0.167.0); [rust-v0.168.0](https://github.com/openai/codex/releases/tag/rust-v0.168.0); [rust-v0.169.0](https://github.com/openai/codex/releases/tag/rust-v0.169.0)
- **Superseded or older items, flagged:**
  - The TS `codex-cli` (2025) is superseded by Rust.
  - `codex mcp-server` was removed Sept 2026.
  - Custom prompts were deprecated Jan 2026.
  - The `untrusted` approval policy is retired.
  - Landlock is legacy on Linux.
  - Default-on `update_plan` was reverted to opt-in.
  - "Codex Cloud (Legacy)" is distinguished from current cloud.
  - Sources: [changelog](https://learn.chatgpt.com/docs/changelog); [Agent approvals & security](https://learn.chatgpt.com/docs/agent-approvals-security.md); [linux-sandbox README](https://github.com/openai/codex/blob/main/codex-rs/linux-sandbox/README.md)

### Inferences
- Release cadence is very high: 0.66 in Dec 2025 to 0.169 in Nov 2026 is about 100 minor versions in a year. Many features ship behind `features.*` flags or `/experimental` first. This means fast iteration, but also config churn and breaking removals (mcp-server, untrusted policy, legacy profile configs rejected in 0.134.0).

### Gaps
- I did not read the GitHub Releases for every odd-numbered minor version between 0.88 and 0.142 (I sampled the even ones). Some notable items in odd versions may be missing.

---

## 8. Advantages vs Claude Code, and weaknesses

### Takeaway
Codex's concrete differentiators are:
- An Apache-2.0 open-source runtime.
- A native Rust single binary with no Node runtime needed.
- OS-level sandboxing **on by default** on all three OSes, including native Windows, plus a managed network proxy.
- A documented open JSON-RPC app-server and exec-server for embedding and remote execution.
- Model-native apply_patch.
- Inclusion in ChatGPT plans.

Weaknesses:
- It is optimised for and partly gated to OpenAI's backend and models.
- No external PRs are accepted.
- App-server is still labelled experimental.
- Rapid churn and breaking removals.
- The IDE extension and cloud are closed.
- Feature parity work, such as importing Claude Code configs, suggests Codex was often the follower on extension UX.

### Cited Findings
- **Open source:** Apache-2.0 license — [repo](https://github.com/openai/codex); the IDE extension and Codex cloud are not open source; no external PRs accepted — [Open Source doc](https://learn.chatgpt.com/docs/open-source.md)
- **Native install:** the Rust rewrite was motivated by zero-dependency install, native sandbox bindings and no GC — [InfoQ](https://www.infoq.com/news/2025/06/codex-cli-rust-native-rewrite). Standalone installers `curl … install.sh | sh` and PowerShell `install.ps1` ship musl static Linux binaries — [README](https://github.com/openai/codex/blob/main/README.md)
- **Sandbox default:** no network and workspace-only writes, enforced by the OS — [Agent approvals & security](https://learn.chatgpt.com/docs/agent-approvals-security.md). Windows runs natively with a sandbox "without moving your workflow into WSL… or by deactivating the sandbox" — [changelog](https://learn.chatgpt.com/docs/changelog)
- **Embedding protocol:** app-server JSON-RPC with thread/turn/item primitives powers VS Code, the desktop app and the TUI, and is open source — [App Server doc](https://learn.chatgpt.com/docs/app-server.md). But it is "experimental and isn't supported for production workloads" — [MCP server removal doc](https://learn.chatgpt.com/docs/mcp-server.md)
- **Competitive pressure:** Codex added `/import` of Claude Code settings, MCP servers, plugins, sessions, commands and memories, and supports Claude Code plugin marketplaces — [rust-v0.140.0](https://github.com/openai/codex/releases/tag/rust-v0.140.0); [changelog](https://learn.chatgpt.com/docs/changelog). The hooks schema mirrors Claude Code names (PreToolUse, PostToolUse, UserPromptSubmit, Stop, SubagentStart/Stop, PreCompact; `Edit`/`Write` aliases) — [Hooks doc](https://learn.chatgpt.com/docs/hooks.md)
- **Backend gating:** some context-management features exclude API-key and custom-provider sessions — [changelog](https://learn.chatgpt.com/docs/changelog)
- **Analysis on language choice:** a third-party write-up contrasts OpenAI's switch to Rust with Claude Code staying on TypeScript — [mer.vin, Dec 2025](https://mer.vin/2025/12/ai-cli-tools-comparison-why-openai-switched-to-rust-while-claude-code-stays-with-typescript/?amp=1) (commentary, not primary)

### Inferences
- **Advantages, inferred from the cited Codex facts; I did not do a side-by-side Claude Code check:**
  1. Auditable and forkable source (Apache-2.0) for the full agent harness, sandbox and protocol.
  2. A sandbox that is on by default and enforced by the OS kernel on macOS, Linux and Windows, plus a first-party egress proxy with domain allowlists and MITM "limited" mode.
  3. A single static binary with fast startup and no Node dependency.
  4. A documented client/server split (app-server, exec-server, daemon, remote TUI) suited to remote devboxes and mobile control.
  5. A patch format that matches its models' training.
  6. ChatGPT-plan pricing.
- **Weaknesses:**
  1. The best experience is tied to OpenAI models and backend.
  2. Very high churn and feature-flag sprawl.
  3. External code contributions are closed, despite the OSS license.
  4. Key embed API still "experimental".
  5. Windows sandbox has several backends with different guarantees (unelevated has weaker network isolation).
  6. Codex appears to have followed Claude Code on hooks, skills and plugins conventions.

### Gaps
- I did not research Claude Code in this task. Statements about Claude Code's architecture (e.g. TypeScript implementation, closed source, sandbox defaults) are not verified here and should be checked against the Claude Code researcher's notes.
- I found no reliable benchmark data comparing Codex CLI and Claude Code performance or resource use.
