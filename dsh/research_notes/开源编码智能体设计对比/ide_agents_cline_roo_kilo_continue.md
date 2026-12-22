# Open-source IDE-embedded coding agents: Cline, Roo Code, Kilo Code, Continue (as of Nov 16, 2026)

> Method note: ~20 searches and fetches, run on 2026-11-16. Facts tagged **[verified]** come from pages fetched this session. Facts tagged **[prior-knowledge]** come from the researcher's training data (cutoff June 2026). They cite the canonical doc URL, but those pages were NOT re-fetched in this session, so the writer should treat them as lower-confidence. Many third-party "2026 review" pages are SEO aggregators with inconsistent dates. They are cited only where nothing primary was available, and they are flagged.
>
> **Headline status change (critical for the report):** Of the four projects, only **Cline** and **Kilo Code** are still active as of Nov 2026. **Roo Code was shut down on May 15, 2026** (repo archived). **Continue was acquired by Cursor (~June 2026)** and its repo is read-only and "no longer actively maintained".

---

## 1. Architecture (extension structure, agent loop, tool-calling format, JetBrains, CLI)

### Takeaway
In 2026 every surviving project moved its agent loop out of the VS Code extension process and into a standalone, headless runtime or server that the CLI, IDE plugins and cloud all share. Cline did this with `@cline/sdk` (May 2026). Kilo did it with an OpenCode-fork "Kilo CLI" server (Feb–Apr 2026). XML-in-prompt tool calling was retired in favor of native (provider API) tool calling. Roo removed the legacy XML code in Feb 2026, and Cline's new runtime uses native tools with new tool names.

### Cited Findings
**Cline**
- [prior-knowledge] The original (v3.x) design was a VS Code extension with a React webview UI. The agent loop lived in a `Task` class inside the extension host, which built the system prompt, streamed the model response, parsed XML-style tool tags (e.g. `<read_file>`, `<replace_in_file>`, `<execute_command>`), and asked the user to approve each tool. — [cline/cline repo](https://github.com/cline/cline)
- [verified] Cline's own explanation for the 2026 rebuild: Cline "began as a VS Code extension" and the agent loop grew inside it as terminal integration, computer use, subagents, multi-agent teams and custom tools were added. "The runtime was becoming harder to separate from the IDE around it." "The architecture that got us there was not the modular and extensible framework we would choose for what comes next." — [Cline blog: Introducing Cline SDK, May 13 2026](https://cline.bot/blog/introducing-cline-sdk-the-upgraded-agent-runtime)
- [verified] The new stack is called "Cline 2.0", a layered TypeScript stack in which "each layer has a single responsibility and depends only on the layer beneath it". Teams can install individual packages, such as the provider layer `@cline/llms` (custom providers implement `ApiHandler` and register via `llms.registerHandler`) or a stateless loop for serverless runtimes. Cline also "rewrote the prompts, simplified the loop, tightened context management, improved feedback loops and error handling, and rethought how tools are defined and surfaced to the model." — [Cline blog](https://cline.bot/blog/introducing-cline-sdk-the-upgraded-agent-runtime)
- [verified] Current repo layout: `sdk/` (Node agent API "powered by the same engine that runs the CLI, desktop app, VS Code extension, and JetBrains plugin"), `apps/cli/`, `apps/vscode/`, and a desktop app example ("Tauri shell, Bun sidecar, Next.js UI"). The JetBrains plugin is a client of the shared core, and "Currently we are not open-sourcing JetBrains plugins." — [cline/cline README](https://github.com/cline/cline)
- [verified] Rollout order: the CLI and Kanban were built on the new SDK first, and the VS Code and JetBrains extensions are "being migrated". — [Cline blog](https://cline.bot/blog/introducing-cline-sdk-the-upgraded-agent-runtime); [MarkTechPost summary, May 14 2026](https://www.marktechpost.com/2026/05/14/cline-releases-cline-sdk-an-open-source-agent-runtime-now-powering-its-cli-and-kanban-with-ide-extensions-being-migrated/) (search snippet only; fetching it returned 403)
- [verified] v4.1.0 (Jul 31 2026) shipped "a combined A/B package with the SDK-based extension, rolled out gradually starting at 1%", with fallback to the legacy extension if the new one fails to activate. v4.1.1–4.1.2 settings show whether the "Legacy" or "Next" variant is active. — [gradually.ai Cline changelog mirror](https://www.gradually.ai/en/changelogs/cline/) (aggregator of GitHub releases)
- [verified] Tool calling: native tool calling was added in the 3.35.0 line. Later fixes enabled it for more providers (Bedrock parallel calls; Dify, SAP AI Core, etc.). — [search summary of Cline changelog](https://github.com/cline/cline/blob/0d04205d/CHANGELOG.md). Per Cline's tool docs, the older XML-style tool names are "legacy" and the current runtime uses names like `read_files`, `apply_patch`, `run_commands`. — [docs.cline.bot Tools reference](https://docs.cline.bot/tools-reference/all-cline-tools) (search snippet, not fetched)
- [verified] Per-model native tool enablement continued in 2026, e.g. v4.0.11 (Jul 24 2026) "Enabled native tool calling for Kimi K3", and v4.1.13 "Restored tool calling for custom OpenAI-compatible models". — [gradually.ai changelog](https://www.gradually.ai/en/changelogs/cline/)
- [verified] CLI: installed with `npm i -g cline`. It runs interactive or headless, and headless supports piped stdin and JSON output for CI (`git diff origin/main | cline "Review these changes for issues"`). MCP is managed via `cline mcp`. — [cline/cline README](https://github.com/cline/cline). Cline CLI 2.0 became available in early Feb 2026. — [search summary](https://www.havoptic.com/releases/cline/2026/2) (aggregator)
- [verified] Benchmark Cline published for the new CLI harness (Terminal-Bench 2.0 pass@1, as of May 8 2026): claude-opus-4.7 74.2%, gpt-5.3-codex 73.0%, claude-opus-4.6 71.9%, gemini-3.1-pro-preview 57.3%, kimi-k2.6 55.1%, deepseek-v4-pro 53.9%, glm-5.1 49.4%. — [Cline blog](https://cline.bot/blog/introducing-cline-sdk-the-upgraded-agent-runtime)

**Roo Code**
- [prior-knowledge] Roo used the same architecture as Cline (VS Code extension, React webview, `Task` loop, XML tools) because it is a Cline fork. Its Marketplace ID stayed `RooVeterinaryInc.roo-cline`. — [morphllm Roo page](https://www.morphllm.com/roo-code) (verified for the ID)
- [verified] Roo migrated to native tool calling. v3.35 notes: native tool calling for "15+ providers", models tagged for native tools use it by default, and LiteLLM models assume native support. v3.46.0 (Jan 30 2026) added parallel tool calling. The changelog for 3.48.0 (Feb 17 2026) lists "removal of the legacy XML tool calling code" and native tool calling for Mistral, LM Studio and Qwen-Code. — [Roo 3.35 notes](https://docs.roocode.com/update-notes/v3.35); [Roo 3.46.0 notes](https://roocodeinc.github.io/Roo-Code/update-notes/v3.46.0/); [Roo CHANGELOG](https://github.com/RooCodeInc/Roo-Code/blob/main/CHANGELOG.md) (via search summary)
- [verified] Motivation visible in the 3.41.1 fix (Jan 16 2026): Ollama stopped offering models that cannot do native tool calling, to avoid loops where "the model outputs tool JSON as text instead of actually invoking tools". — [Roo 3.41.1 notes](https://roocodeinc.github.io/Roo-Code/update-notes/v3.41.1/) (search summary)

**Kilo Code**
- [verified] The current Kilo VS Code extension is a "ground-up rebuild of the old Kilo Code extension using Kilo CLI as the backend". The extension runs a CLI server manager and talks to it via SDK calls. The webview is **Solid.js** (not React), built with esbuild, and uses `@kilocode/kilo-ui`. The extension and webview share no state and communicate via typed `postMessage`. — [Kilo opencode-migration-plan.md](https://github.com/Kilo-Org/kilocode/blob/main/packages/kilo-vscode/docs/opencode-migration-plan.md)
- [verified] Division of labor: the CLI owns agent orchestration, the MCP lifecycle, tool execution, search, session storage, permissions, custom commands and skills. The extension owns VS Code APIs (code actions, inline completions, terminal, SCM), rendering and auth. The rebuild has "no `Task.ts` or `webviewMessageHandler.ts`", so the CLI server replaces the in-process loop. Permissions use the CLI's ask/reply model. — [Kilo migration plan](https://github.com/Kilo-Org/kilocode/blob/main/packages/kilo-vscode/docs/opencode-migration-plan.md)
- [verified] Kilo CLI is "a fork of OpenCode that Kilo maintains". — [kilo.ai/cli/opencode](https://kilo.ai/cli/opencode) (search snippet). Kilo CLI 1.0 shipped Feb 3 2026 on the OpenCode server. — [morphllm comparison](https://www.morphllm.com/comparisons/opencode-vs-kilo-code) (secondary). Rebuilt extension: public beta Mar 10 2026, GA Apr 2 2026. One `kilo.jsonc` config is shared across CLI, VS Code and Cloud Agents, and sessions carry between CLI and VS Code. — [Kilo Roo→Kilo migration guide, Apr 22 2026](https://kilo.ai/articles/roo-to-kilo-migration-guide)
- [verified] An OpenCode V2 port is in progress on a `kilo-v2` branch. "The isolated Kilo v2 CLI/runtime foundation is implemented", there was a dev preview around Sep 10 2026, and `main` stays on v1. — [Kilo issue #13750](https://github.com/Kilo-Org/kilocode/issues/13750) (search summary)
- [verified] JetBrains: a native Kilo Code v7 plugin on the JetBrains Marketplace, "doesn't require Node.js". The legacy v5.x extension still ships the Roo-derived codebase. — [Kilo migration guide](https://kilo.ai/articles/roo-to-kilo-migration-guide)

**Continue**
- [prior-knowledge] Continue's architecture was `core/` (TypeScript agent and LLM logic), `gui/` (React webview), `extensions/vscode` and `extensions/intellij` (JetBrains via a Kotlin host talking to the bundled core binary over IPC), with config in `config.yaml` (earlier `config.json`) and assistants and blocks shared via Continue Hub. — [continuedev/continue](https://github.com/continuedev/continue)
- [verified] The final state: a "Final 2.0.0 Release" of the VS Code extension, CLI (`@continuedev/cli`, binary `cn`) and JetBrains plugin. It removed anonymous telemetry and authentication. The JetBrains plugin moved to GitHub Releases, and the README recommends the CLI instead. — [continuedev/continue README](https://github.com/continuedev/continue)
- [verified] The `cn` CLI supported TUI and headless (`-p`) modes for scripts and CI. — [Continue docs mirror](https://continue-docs.mintlify.app/agents/intro) (search summary)

### Inferences
- The convergent design move of 2026 is **"headless agent core + thin clients"**. Cline (SDK → CLI, Kanban, VS Code, JetBrains, desktop, chat connectors) and Kilo (OpenCode server → CLI, VS Code, JetBrains, Cloud Agents) are both structurally closer to Claude Code + Agent SDK than to their 2024–25 selves. The `Task`-in-extension-host design is now legacy in both.
- The XML → native tool calling move was motivated by reliability across providers (fewer parse failures, text-as-tool-JSON loops), parallel tool calls, and lower prompt overhead. The evidence is changelog behavior; no official essay states the rationale.

### Gaps
- No primary Cline post explains *why* native tool calling specifically. The SDK blog only says tools were "rethought".
- The exact date Cline's VS Code extension defaulted to the SDK ("Next") variant for 100% of users was not found.
- I did not verify whether Cline's JetBrains plugin has finished migrating to the SDK.

---

## 2. Interaction model (Plan/Act, modes, orchestrator, approvals, checkpoints, browser)

### Takeaway
Cline keeps a two-mode Plan/Act model with per-action approval and workspace checkpoints, and adds subagents and multi-agent teams. Roo's signature was custom modes plus the Orchestrator ("Boomerang") that spawned subtasks. Kilo's 2026 rebuild deprecated Orchestrator mode in favor of native parallel subagents and git-worktree-isolated parallel sessions (Agent Manager).

### Cited Findings
- [verified] Cline Plan mode explores, asks and proposes a strategy, and Act mode executes. File edits and terminal commands need approval unless auto-approve is enabled. Edits show as diffs in VS Code and JetBrains. "All changes are tracked with checkpoints, so you can easily undo the agent's work." — [cline/cline README](https://github.com/cline/cline)
- [verified] 2026 Plan/Act hardening: v4.1.4 (Aug 5 2026) "Blocked file-editing shell commands in Plan mode" and removed model-initiated plan→act switching. v4.1.8 (Aug 11) removed the "Yolo Mode" toggle in favor of the auto-approve menu. v4.1.15 (Aug 23): the "Use MCP servers" toggle auto-approves all MCP tools. — [gradually.ai changelog](https://www.gradually.ai/en/changelogs/cline/)
- [prior-knowledge] Cline checkpoints use a **shadow git repository**, separate from the user's own git, which snapshots the workspace after each tool use. Users can compare or restore "files only", "task only" or both. — [docs.cline.bot checkpoints](https://docs.cline.bot/features/checkpoints)
- [verified] v4.1.3 (Aug 2 2026) "Restored reliable checkpoints, so restores rewind the whole workspace". v4.1.7 restored "View Changes" backed by SDK checkpoints. v4.1.19 sped up checkpoints. — [gradually.ai changelog](https://www.gradually.ai/en/changelogs/cline/)
- [prior-knowledge] Cline's `browser_action` tool drives a Puppeteer-controlled headless Chrome, taking screenshots and console logs for computer-use-capable models. — [docs.cline.bot](https://docs.cline.bot/tools-reference/all-cline-tools). [verified] The README now mentions browsing only in passing ("browse the web… with human-in-the-loop approval"). v4.1.10 (Aug 14 2026) added a web search toggle. — [README](https://github.com/cline/cline); [changelog](https://www.gradually.ai/en/changelogs/cline/)
- [verified] Cline subagents: v3.58.0 (Feb 12 2026) replaced the legacy subagents with a native `use_subagents` tool. Subagents can read files, search and use skills, and the feature is experimental in VS Code and the CLI. — [Cline v3.58.0 release](https://github.com/cline/cline/releases/tag/v3.58.0) (search summary). v4.1.20 (Sep 22 2026): sub-agents run same-step tool calls concurrently, and aborting a task cancels its subagents. — [gradually.ai](https://www.gradually.ai/en/changelogs/cline/)
- [verified] Cline SDK: "Subagents and agent teams" are built into the core runtime, each with its own model, tools and prompts. Bundled tools start subagents, message them, read status and store handoff notes. The README calls this "Multi-Agent Teams", where a coordinator "breaks the work into subtasks and delegates to specialist agents", and team state persists across sessions. — [Cline blog](https://cline.bot/blog/introducing-cline-sdk-the-upgraded-agent-runtime); [README](https://github.com/cline/cline)
- [verified] Cline Kanban is "the orchestration surface for the same agent runtime" (a board of CLI agents). — [cline.bot/cli](https://cline.bot/cli) (search snippet)
- [verified] Roo modes: Code, Architect, Ask, Debug and Custom. — [Roo-Code README](https://github.com/RooCodeInc/Roo-Code). Roo "used modes to split one agent into roles with narrower jobs, while Cline kept a single general agent". — [morphllm](https://www.morphllm.com/roo-code)
- [prior-knowledge] Roo Orchestrator (originally "Boomerang Tasks", early 2025): an orchestrator mode decomposes work and calls `new_task` to spawn a subtask in a specialized mode with isolated context. The subtask returns a summary via `attempt_completion`, and that summary "boomerangs" back to the parent. Custom modes are defined in `.roomodes` or global settings, with per-mode tool groups (read, edit with file-regex restrictions, browser, command, mcp) and per-mode rules. — [docs.roocode.com boomerang tasks](https://docs.roocode.com/features/boomerang-tasks); [custom modes](https://docs.roocode.com/features/custom-modes)
- [verified] Roo 3.35 introduced "metadata-driven subtasks that never lose their parent connection". 3.48.0 re-enabled parallel tool calling "with new_task isolation safeguards". — [Roo 3.35](https://docs.roocode.com/update-notes/v3.35); [CHANGELOG](https://github.com/RooCodeInc/Roo-Code/blob/main/CHANGELOG.md)
- [verified] Kilo (rebuilt): built-in agents `code`, `ask`, `debug` and `plan` (plan replaces Architect), plus a Code Reviewer agent. Custom modes became Markdown + YAML-frontmatter agents in `.kilo/agents/`. Roo's tool groups were replaced by `allow`/`ask`/`deny` permission rules with glob patterns. "Sticky Models" pin a model per agent. **Orchestrator mode is deprecated**: full-tool agents delegate to subagents natively and in parallel. As of v7.2.10, subagents cannot spawn subagents (two levels). Agent Manager runs multiple chats, each in its own **git worktree**. — [Kilo migration guide](https://kilo.ai/articles/roo-to-kilo-migration-guide)
- [verified] Kilo checkpoints in the rebuild are snapshots stored outside the repo (`~/.local/share/kilo/snapshot/`, detached worktrees), taken per user turn rather than per agent action. This "fixes the nested-.git problem some Roo users hit". — [Kilo migration guide](https://kilo.ai/articles/roo-to-kilo-migration-guide). The migration plan lists checkpoint restore UI and diff viewing as still to do (CLI has undo/redo/fork). — [migration plan](https://github.com/Kilo-Org/kilocode/blob/main/packages/kilo-vscode/docs/opencode-migration-plan.md)

### Inferences
- Approval granularity is diverging. Cline still centers on per-action approval with an auto-approve menu. Kilo adopted OpenCode's declarative allow/ask/deny glob permissions, which is closer to Claude Code's `permissions` allow/deny rules.
- Roo's Orchestrator idea won and was absorbed into "native subagents" in Cline (`use_subagents`, agent teams) and Kilo. The separate orchestrator *mode* became unnecessary once any agent can spawn subagents.
- Kilo's per-turn snapshots trade granularity for performance and robustness compared with Cline's per-tool shadow-git checkpoints.

### Gaps
- No 2026 primary source confirms whether Cline's browser tool is still Puppeteer-based after the SDK migration.
- The Kilo docs page for Agent Manager was not fetched for details such as merge flow.

---

## 3. Editing approach (diff format, diff view, auto-approve)

### Takeaway
All four began with model-emitted search/replace blocks rendered in VS Code's native diff editor, where the user accepts or rejects each change. Cline's new runtime moved to an `apply_patch` tool. Roo's distinctive contribution was pluggable diff strategies (multi-search-replace with fuzzy matching).

### Cited Findings
- [prior-knowledge] Cline v3 tools: `write_to_file` (full file) and `replace_in_file` (SEARCH/REPLACE blocks). Edits stream into a VS Code diff view, and the user can edit inside the diff before approving. Cline also watches for linter and compiler errors after each edit. — [docs.cline.bot tools](https://docs.cline.bot/tools-reference/all-cline-tools)
- [verified] Current Cline runtime tool names include `apply_patch`, `read_files` and `run_commands`, and older XML names are legacy. — [docs.cline.bot tools](https://docs.cline.bot/tools-reference/all-cline-tools) (search snippet)
- [verified] Edits appear as diffs in VS Code and JetBrains and require approval unless auto-approve is on. — [Cline README](https://github.com/cline/cline)
- [prior-knowledge] Roo's `apply_diff` used a "multi-search-replace" diff strategy with line-number hints and fuzzy-match thresholds, plus `insert_content` and `search_and_replace` tools. Auto-approve was granular (read, write, execute with command allowlist, browser, MCP, mode switch, subtasks), with a max-requests limit. — [docs.roocode.com](https://docs.roocode.com/advanced-usage/available-tools/apply-diff)
- [verified] Kilo rebuild: the permission model is allow/ask/deny with globs, and `AGENTS.md` is write-protected, so the agent needs approval to modify it. — [Kilo migration guide](https://kilo.ai/articles/roo-to-kilo-migration-guide)
- [prior-knowledge] Continue's agent mode used `edit_existing_file` / `search_and_replace_in_file`, with an "Apply" model and accept/reject of diff blocks per hunk inline in the editor. Tool policies were set per tool ("Ask first" / "Automatic" / "Excluded"). — [docs.continue.dev](https://docs.continue.dev/)

### Inferences
- The "edit inside the diff before approving" UX is the clearest IDE-native advantage over Claude Code's terminal flow. Claude Code also has VS Code and JetBrains integrations that open diffs, but its review is primarily terminal-first.

### Gaps
- No primary source describes the patch format of Cline's `apply_patch` (Codex-style V4A or otherwise). It was not verified.
- Whether Kilo's rebuild still uses VS Code's native diff editor for approval was not confirmed.

---

## 4. Context management (rules, memory bank, condensing, indexing, focus chain/todo)

### Takeaway
Cline relies on rules (`.clinerules`), skills, Focus Chain (todo list) and auto-compaction, and does **not** do embedding-based indexing by design. Roo (and the legacy Kilo) offered embedding-based codebase indexing with Qdrant. Kilo's 2026 rebuild has *not yet* ported vector indexing and has standardized on `AGENTS.md`.

### Cited Findings
- [verified] Cline project rules live in `.clinerules` and are auto-loaded by the CLI, VS Code and JetBrains. Skills let "the model load specific rules when needed". — [Cline README](https://github.com/cline/cline). v4.1.4: skills appear in the slash menu. v4.1.20: the Rules panel shows all loaded rules. v4.1.23 (Oct 7 2026): Generate Commit Message follows `.clinerules`, MCP outputs that exceed context can be paged through `read_files`, and leftover Focus Chain rows were fixed. — [gradually.ai](https://www.gradually.ai/en/changelogs/cline/)
- [prior-knowledge] The Cline Memory Bank is a documented prompting pattern (custom instructions plus a `memory-bank/` folder of markdown files: projectbrief, activeContext, progress, etc.), not a built-in feature. Focus Chain (introduced ~Aug 2025, v3.25) is an auto-maintained todo checklist re-injected into context every N messages. Auto-Compact summarizes the conversation near the context limit. — [Memory Bank docs](https://docs.cline.bot/prompting/cline-memory-bank); [Focus Chain docs](https://docs.cline.bot/features/focus-chain); [Auto-compact docs](https://docs.cline.bot/features/auto-compact)
- [verified] Compaction in 2026: v4.1.19 (Sep 17) compaction also uses provider-reported token counts. v4.1.21 (Sep 24): local models compact and retry when they hit output limits. — [gradually.ai](https://www.gradually.ai/en/changelogs/cline/)
- [prior-knowledge] Cline's stated position (2025 blog "Why Cline doesn't index your codebase") is that agentic exploration with grep, file reads and AST/definition listing beats RAG chunking, and that it avoids sending code to an embedding service. — [cline.bot blog](https://cline.bot/blog/why-cline-doesnt-index-your-codebase-and-why-thats-a-good-thing)
- [prior-knowledge] Roo codebase indexing (2025): Tree-sitter chunking → embeddings (OpenAI, Gemini, Ollama, OpenAI-compatible, etc.) → a **Qdrant** vector DB (local Docker or cloud), exposed as a `codebase_search` tool. It also offered "Intelligent Context Condensing" (LLM summarization at a threshold, with a configurable condensing model and prompt). — [docs.roocode.com codebase indexing](https://docs.roocode.com/features/codebase-indexing); [context condensing](https://docs.roocode.com/features/intelligent-context-condensing)
- [verified] Kilo rebuild: codebase indexing is "Not yet ported. Roo's Qdrant and embeddings pipeline isn't in the new extension". Community PR #6966 is in review. Interim options are `@file`/`@terminal` mentions and "Local Recall" (search over past sessions across worktrees). Memory Bank was **replaced by `AGENTS.md`** (old Memory Bank files still work, and subdirectory `AGENTS.md` takes precedence). Migration maps `.roorules`→`AGENTS.md`, `.roo/rules/`→`.kilo/rules/`, and `.rooignore`→`.kilocodeignore`. — [Kilo migration guide, Apr 2026](https://kilo.ai/articles/roo-to-kilo-migration-guide). The migration plan likewise lists "vector indexing and semantic search" as remaining work. — [migration plan](https://github.com/Kilo-Org/kilocode/blob/main/packages/kilo-vscode/docs/opencode-migration-plan.md)
- [prior-knowledge] Continue had the earliest embeddings index among the four (local LanceDB + transformers.js embeddings by default, `@codebase` retrieval, rerankers). It later de-emphasized `@codebase` in favor of agent-mode tools. Rules live in `.continue/rules/*.md`. — [docs.continue.dev](https://docs.continue.dev/); [verified for rules path: pondero guide](https://pondero.ai/coding/guides/continue-dev-shutdown-alternatives-june-2026/)

### Inferences
- The semantic-index advantage over Claude Code is now weaker than in 2025. The only one of the four that shipped vector indexing at scale (Roo) is shut down, Continue is unmaintained, and Kilo's rebuild dropped it pending a PR. Only legacy Kilo v5.x and the Zoo Code fork still carry Roo's Qdrant indexing. Cline never had it, and that matches Claude Code's grep-first philosophy.
- `AGENTS.md` convergence (Kilo) lowers switching costs between tools, Claude Code included if `CLAUDE.md` imports it.

### Gaps
- The current status of Kilo PR #6966 (merged by Nov 2026?) is unknown.
- I did not confirm whether Focus Chain survives as a named feature in the SDK-based Cline extension. The v4.1.23 fix implies it exists in some form.

---

## 5. Extensibility (MCP, marketplace, workflows, hooks, skills, cloud/background agents)

### Takeaway
Cline has the broadest 2026 extensibility surface: MCP + marketplace with enterprise controls, hooks, skills, an SDK plugin system, cron-scheduled agents, chat-app connectors, Kanban and (Oct 2026) Cline Cloud sandboxes. Kilo shares one engine across CLI, IDE and Cloud Agents. Continue's 2025 pivot to CI/background agents (Mission Control, `cn`) ended with the Cursor acquisition. Roo's cloud agents moved to a separate product, Roomote.

### Cited Findings
- [verified] Cline SDK plugins "register tools, observe lifecycle events, add rules and commands, and shape what the agent sees". They start as a local .ts/.js module and can be packaged with a `cline.plugins` manifest. Built-ins: custom tools, MCPs, skills, scheduled cron jobs, checkpointing, web search and MCP connectors. Experimental connectors (Telegram, WhatsApp, Slack, etc.) are set up via `cline connect`. — [Cline SDK blog](https://cline.bot/blog/introducing-cline-sdk-the-upgraded-agent-runtime). The README adds Discord, Google Chat and Linear connectors with per-thread sessions, plus "Scheduled Agents… on cron schedules". — [README](https://github.com/cline/cline)
- [verified] Cline hooks: the SDK can "register tools and lifecycle hooks programmatically" for logging, auditing and policy enforcement. — [README](https://github.com/cline/cline); see also [Cline blog: plugins and hooks](https://cline.bot/blog/extend-cline-with-plugins-and-hooks) (search result, not fetched). In 2026, v4.1.16 resolved hooks per window, and v4.1.20 let hooks "inject context again". — [gradually.ai](https://www.gradually.ai/en/changelogs/cline/)
- [verified] MCP marketplace enterprise controls arrived in v4.1.12–4.1.13 (Aug 22 2026), and MCP tool routing moved to server names in v4.1.1–4.1.2. — [gradually.ai](https://www.gradually.ai/en/changelogs/cline/)
- [prior-knowledge] Cline Workflows are markdown files in `.clinerules/workflows/` invoked as `/workflow.md` slash commands (v3.17+, 2025). Cline has had an in-extension MCP Marketplace since early 2025. — [docs.cline.bot workflows](https://docs.cline.bot/features/slash-commands/workflows)
- [verified] Cline Cloud: v4.1.25 (Oct 16 2026) "Introduced Cline Cloud sessions in hosted sandboxes, rolling out gradually", and v4.1.26 (Oct 26) added a Local | Cloud toggle. — [gradually.ai](https://www.gradually.ai/en/changelogs/cline/)
- [verified] Kilo: Cloud Agents run on the same OpenCode engine as the CLI and VS Code. Skills, rules, custom commands and MCP are partly implemented in the rebuild, with UI gaps, and the CLI manages MCP servers. — [Kilo migration guide](https://kilo.ai/articles/roo-to-kilo-migration-guide); [migration plan](https://github.com/Kilo-Org/kilocode/blob/main/packages/kilo-vscode/docs/opencode-migration-plan.md)
- [verified] Roo: the sunset covered the extension, **Roo Code Cloud and Roo Code Router**. The team went "all-in on Roomote" (roomote.dev, cloud agents). — [Roo sunset page](https://docs.roocode.com/sunset) (URL redirects to roocodeinc.github.io, and the fetch returned an empty page, so the content comes from search summaries of it); [morphllm](https://www.morphllm.com/roo-code)
- [verified] Continue agents could be run from the CLI, Mission Control or automation, with headless `-p`, `cn ls --json` and `cn review --format json` for CI and PR checks. — [Continue docs mirror](https://continue-docs.mintlify.app/agents/intro) (search summary); Mission Control as the hosted control plane. — [baeseokjae guide](https://baeseokjae.github.io/posts/continue-cli-cloud-agents-guide-2026/) (secondary; sources disagree on the URL: app.continue.dev vs hub.continue.dev/agents)
- [prior-knowledge] Continue's 2025 pivot: `cn` CLI (~Jul–Aug 2025), "Continuous AI" framing, and later Mission Control and cloud agents triggered by GitHub, Sentry, Slack, etc., plus AI checks on PRs. — [continue.dev blog](https://blog.continue.dev/) (not fetched; the ghost.io agents post returned HTTP 402)

### Inferences
- Every project's 2025–26 roadmap converged on **async and cloud agents** (Cline Cloud and connectors, Kilo Cloud Agents, Roomote, Continue Mission Control). This is the same direction as Claude Code (GitHub Actions, web and cloud sessions). The IDE extension is increasingly one client among several.

### Gaps
- No primary Continue blog post about Mission Control could be fetched (HTTP 402).
- Roomote's feature set was not researched (out of scope beyond lineage).

---

## 6. Model support and business models

### Takeaway
All four are BYOK-any-provider (including OpenRouter and local Ollama/LM Studio), and that remains their core differentiator against Claude Code. Monetization: Cline sells an inference provider, a subscription ("ClinePass") and enterprise features. Kilo sells a zero-markup gateway plus Kilo Pass credit tiers. Roo's Router and Cloud are gone. Continue's paid Hub/teams ended with the acquisition.

### Cited Findings
- [verified] Cline providers: Anthropic, OpenAI, Google, OpenRouter, AWS Bedrock, Ollama, LM Studio and any OpenAI-compatible API. — [README](https://github.com/cline/cline). The SDK adds Mistral, LiteLLM, vLLM, Together and Fireworks via `@cline/llms`. — [SDK blog](https://cline.bot/blog/introducing-cline-sdk-the-upgraded-agent-runtime)
- [verified] Cline 2026 commercial and provider changes: GPT-5.6 ChatGPT-subscription models (v4.0.9, Jul 17). Free Cline models in the picker (v4.0.12). A Claude Code provider that "now runs its own native tools and loads project settings" (v4.1.9, Aug 13). ClinePass promoted (v4.1.17, Sep 2). Cost estimates hidden for subscription-billed providers (v4.1.16). Claude Sonnet 5.5 is the default for Cline and OpenRouter providers (v4.1.24, Oct 13). — [gradually.ai](https://www.gradually.ai/en/changelogs/cline/)
- [verified] Kilo Gateway: 500+ models at zero markup and free BYOK. Kilo Pass is $19/mo (Starter), $49/mo (Pro) or $199/mo (Expert). "Auto Models" pick a model for a price point. Providers include OpenRouter, Anthropic, OpenAI, Gemini, DeepSeek, Mistral, Bedrock, Ollama, LM Studio, LiteLLM, Groq and xAI. — [Kilo migration guide](https://kilo.ai/articles/roo-to-kilo-migration-guide). Kilo's CLI page also says "Kilo Gateway credits, no token markup". — [kilo.ai/cli/opencode](https://kilo.ai/cli/opencode) (search snippet). A community plugin exposes Kilo Gateway inside stock OpenCode. — [opencode-kilo-auth](https://github.com/JungHoonGhae/opencode-kilo-auth)
- [verified] Roo: unused balances refunded, and billing questions go to billing@roocode.com. — [Roo README](https://github.com/RooCodeInc/Roo-Code); [sunset page](https://docs.roocode.com/sunset) (via search summary)
- [verified] Continue: "Continue was acquired by Cursor." The open-source code "remains freely available as a foundation for others." — [continue.dev homepage](https://www.continue.dev/). The ~Jun 16 2026 date, billing switched off before Jun 22, and a Jul 15 2026 Hub data-export deadline come from a secondary source citing The New Stack. The same source claims the deal coincided with SpaceX buying Cursor for $60B. **Treat that as unverified.** — [pondero.ai, Jun 23 2026](https://pondero.ai/coding/guides/continue-dev-shutdown-alternatives-june-2026/)

### Inferences
- Cost transparency (per-request token and $ display) is a long-standing Cline/Roo/Kilo UX feature. Cline now *hides* it for subscription-billed providers, which reflects a shift toward subscription bundles like Claude Code's.

### Gaps
- Cline Enterprise pricing and feature list (SSO, audit, self-host) were not fetched. The README does not discuss enterprise.
- ClinePass pricing was not found.

---

## 7. Recent changes 2025–2026 and their motivation (timeline)

### Takeaway
2026 was a consolidation year: two of the four exited (Roo → Roomote cloud, Continue → Cursor), and both survivors rebuilt on a headless runtime to serve CLI, cloud and multi-agent use cases.

### Cited Findings (chronological)
- 2025 [prior-knowledge]: Cline added Plan/Act, MCP Marketplace, Workflows, Focus Chain, Auto-compact, the first CLI preview and JetBrains (~late 2025). Roo added Boomerang/Orchestrator, codebase indexing, context condensing, Roo Cloud and Router. Kilo launched (~Mar 2025) as a Roo fork that also merged Cline features. Continue launched Hub (1.0, ~Feb 2025), then the `cn` CLI and Mission Control. — sources as cited in §§2–5
- 2025-late / 2026-Jan [verified]: Roo native tool calling for 15+ providers (3.35), parallel tool calls (3.46.0, Jan 30 2026). — [Roo 3.35](https://docs.roocode.com/update-notes/v3.35); [3.46.0](https://roocodeinc.github.io/Roo-Code/update-notes/v3.46.0/)
- 2026-02-03 [verified, secondary]: Kilo CLI 1.0 (OpenCode fork). — [morphllm](https://www.morphllm.com/comparisons/opencode-vs-kilo-code)
- 2026-02 (early) [verified, aggregator]: Cline CLI 2.0. — [havoptic](https://www.havoptic.com/releases/cline/2026/2)
- 2026-02-12 [verified]: Cline v3.58.0 adds a native `use_subagents` tool. — [release](https://github.com/cline/cline/releases/tag/v3.58.0)
- 2026-02-17 [verified]: Roo 3.48.0 removes legacy XML tool calling. — [CHANGELOG](https://github.com/RooCodeInc/Roo-Code/blob/main/CHANGELOG.md)
- 2026-03-10 / 04-02 [verified]: Kilo rebuilt extension beta / GA. — [Kilo guide](https://kilo.ai/articles/roo-to-kilo-migration-guide)
- 2026-04-20/21 [verified; sources differ by a day]: Roo shutdown announced. Stated reason: the team doesn't believe IDEs are the future of coding, and it is going all-in on Roomote. Roo recommends Cline ("They've incorporated much of what we built"). — [Roo sunset](https://docs.roocode.com/sunset); [Kilo guide](https://kilo.ai/articles/roo-to-kilo-migration-guide)
- 2026-04-23 [verified]: the Zoo Code community fork was created by ex-Roo contributors (Apache-2.0, `ZooCodeOrganization.zoo-code`, ~2k stars by Oct 25 2026). — [morphllm Roo](https://www.morphllm.com/roo-code)
- 2026-05-13 [verified]: Cline SDK / "Cline 2.0" runtime. — [Cline blog](https://cline.bot/blog/introducing-cline-sdk-the-upgraded-agent-runtime)
- 2026-05-15 [verified]: Roo extension, Cloud and Router shut down, and the repo was archived (24.2k stars). — [Roo-Code repo](https://github.com/RooCodeInc/Roo-Code)
- 2026-~06-16 [verified homepage; date secondary]: Continue acquired by Cursor, with a final 2.0.0 release and the repo made read-only. — [continue.dev](https://www.continue.dev/); [repo](https://github.com/continuedev/continue); [pondero](https://pondero.ai/coding/guides/continue-dev-shutdown-alternatives-june-2026/)
- 2026-07-31 → Oct [verified]: Cline v4.1 A/B-rolls out the SDK-based extension, plus concurrent subagents, hooks fixes, enterprise MCP controls and Cline Cloud sandboxes (Oct 16). The latest is v4.1.26 (Oct 26 2026). — [gradually.ai](https://www.gradually.ai/en/changelogs/cline/)
- 2026-09-10 [verified, issue]: Kilo v2 (OpenCode V2) dev preview. — [issue #13750](https://github.com/Kilo-Org/kilocode/issues/13750)
- [verified, unconfirmed claim] A competitor blog reports a critical auto-approve bypass issue left open in the Roo repo at archiving. — [search summary of morphllm/related](https://www.morphllm.com/roo-code) (unverified)

### Inferences
- Motivations, mapped to capabilities: the **SDK/headless core** supports CLI, CI, cloud, chat connectors and multi-IDE parity. **Native tool calling** gives reliability and parallelism across many providers. **Subagents/teams** provide context isolation and parallel work (absorbing Roo's Orchestrator). **Worktrees** (Kilo Agent Manager) let parallel agents run without conflicts. **Cloud sandboxes** support async and background work. **Gateway/subscriptions** give a revenue path for BYOK-centric tools.

### Gaps
- An exact Roo shutdown rationale beyond the quoted sentence (e.g., financial) is not documented by primary sources.

---

## 8. Lineage (Cline → Roo → Kilo; Continue independent)

### Takeaway
Cline (originally "Claude Dev", 2024) is the root. Roo Code forked Cline (late 2024) to add modes and orchestration and to iterate faster. Kilo forked Roo in 2025, positioning itself as a superset of Roo and Cline with a hosted gateway. In 2026 Kilo abandoned that lineage for an OpenCode-based core, and Roo's code lives on in Zoo Code and Kilo's legacy v5.x. Continue is an independent lineage (2023).

### Cited Findings
- [verified] Roo started as a Cline fork, and its Marketplace ID `RooVeterinaryInc.roo-cline` is a remnant of that. — [morphllm](https://www.morphllm.com/roo-code). Roo's README points users back to Cline, "where Roo Code originated". — [Roo README](https://github.com/RooCodeInc/Roo-Code)
- [verified] "Kilo started as a fork of Roo Code" (2025) and the two share git history. The legacy v5.x Kilo extension "still ships the Roo-derived codebase". — [Kilo guide](https://kilo.ai/articles/roo-to-kilo-migration-guide)
- [prior-knowledge] Cline began as "Claude Dev" by Saoud Rizwan (mid-2024) and was renamed Cline in late 2024. Roo Cline appeared ~Nov–Dec 2024 and was renamed Roo Code in early 2025. Kilo marketed itself as "a superset of Roo and Cline" and regularly merged upstream changes from both. — [Cline repo](https://github.com/cline/cline); [Kilo repo](https://github.com/Kilo-Org/kilocode)
- [verified] What each fork changed: Roo split the single agent into role modes plus custom modes. — [morphllm](https://www.morphllm.com/roo-code). Kilo added Ghost inline autocomplete (Roo had none), Sticky Models, Agent Manager with worktrees and the zero-markup Gateway, and moved to an OpenCode core with `AGENTS.md` and allow/ask/deny permissions. — [Kilo guide](https://kilo.ai/articles/roo-to-kilo-migration-guide)

### Inferences
- The fork tree ended up "re-rooted". Kilo's current core descends from OpenCode, not Cline. Ideas still flow across the tree (subagents, Orchestrator → native delegation), while code no longer does.

### Gaps
- The exact fork dates for Roo and Kilo were not verified this session.

---

## 9. Advantages vs Claude Code, and weaknesses

### Takeaway
Remaining advantages: model freedom and BYOK (including local and open-weight models), IDE-native diff review with per-action approval, open-source transparency, visible per-task cost, and (only in legacy Kilo and Zoo) semantic indexing. Weaknesses: project instability (two of four exited in 2026), feature regressions during rebuilds, weaker harness/model co-optimization than Claude Code + Claude models, and approval fatigue.

### Cited Findings
- [verified] Model freedom: Cline supports Anthropic, OpenAI, Google, OpenRouter, Bedrock, Ollama, LM Studio and OpenAI-compatible endpoints. — [Cline README](https://github.com/cline/cline). Kilo offers 500+ gateway models at zero markup plus BYOK. — [Kilo guide](https://kilo.ai/articles/roo-to-kilo-migration-guide). Cline publishes open-weight scores in its harness (kimi-k2.6 55.1%, deepseek-v4-pro 53.9% on Terminal-Bench 2.0). — [Cline blog](https://cline.bot/blog/introducing-cline-sdk-the-upgraded-agent-runtime)
- [verified] Cline even wraps Claude Code as a provider (v4.1.9: the "Claude Code provider now runs its own native tools and loads project settings"), so users can use a Claude subscription inside Cline's UI. — [gradually.ai](https://www.gradually.ai/en/changelogs/cline/)
- [verified] IDE-native review: edits shown as diffs in VS Code and JetBrains with approval, and checkpoints to undo. — [Cline README](https://github.com/cline/cline)
- [verified] Open source: Cline (Apache-2.0, though the JetBrains plugin is not open-sourced), Roo (Apache-2.0, archived), Kilo (MIT per a comparison site), Continue (Apache-2.0, read-only). — [Cline README](https://github.com/cline/cline); [Roo README](https://github.com/RooCodeInc/Roo-Code); [morphllm OpenCode vs Kilo](https://www.morphllm.com/comparisons/opencode-vs-kilo-code); [pondero](https://pondero.ai/coding/guides/continue-dev-shutdown-alternatives-june-2026/)
- [verified] Instability and risk: Roo shut down with ~3 weeks' notice (Apr 20/21 → May 15 2026). — [Kilo guide](https://kilo.ai/articles/roo-to-kilo-migration-guide). Continue's homepage FAQ lists open questions about data and subscriptions, and a secondary source reports "no press release, no transition plan". — [continue.dev](https://www.continue.dev/); [pondero](https://pondero.ai/coding/guides/continue-dev-shutdown-alternatives-june-2026/)
- [verified] Rebuild regressions: Kilo's rebuild lacks vector indexing, a checkpoint restore UI and parts of the MCP/skills UI. — [migration plan](https://github.com/Kilo-Org/kilocode/blob/main/packages/kilo-vscode/docs/opencode-migration-plan.md). Cline needed fixes to "restore reliable checkpoints" and "View Changes" after the SDK switch (Aug 2026). — [gradually.ai](https://www.gradually.ai/en/changelogs/cline/)

### Inferences
- **Advantages over Claude Code**: (1) any model, including cheap open-weight and local models for privacy and air-gapped work; (2) in-editor diff review where the user can edit before accepting, and checkpoint restore of the whole workspace; (3) auditable source and prompts, which Claude Code's harness is not; (4) per-request cost display with BYOK pricing; (5) semantic search, now mostly historical; (6) Cline's chat connectors, Kanban and cron agents, and Kilo's worktree Agent Manager and Ghost autocomplete (Claude Code has no inline autocomplete).
- **Weaknesses compared with Claude Code**: (1) harness quality depends on the user's model choice, and Claude Code is co-tuned with Claude models; (2) frequent breaking rebuilds and vendor exits; (3) heavier per-action approval UX by default; (4) the surviving tools are converging on Claude Code's own design (headless core, CLI-first, subagents, hooks, skills, `AGENTS.md`-style memory), which narrows differentiation to model freedom and the IDE UI.

### Gaps
- No independent, controlled head-to-head benchmark (same model, Cline vs Kilo vs Claude Code harness) dated 2026 was found. Cline's Terminal-Bench numbers are self-reported.
- Practitioner comparisons found were mostly SEO/aggregator sites, so they were not relied on for factual claims.
