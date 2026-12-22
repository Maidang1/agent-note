# Gemini CLI family (Google Gemini CLI, Alibaba Qwen Code, other forks): design, recent changes, and comparison with Claude Code (as of 2026-11-16)

Method note: most facts come from primary sources pulled on 2026-11-16: the GitHub API (repo metadata, release list), raw files on `main` (README, ROADMAP, `docs/`, `package.json`), and the curated changelog `docs/changelogs/index.md`, which has a per-release "Announcements" section. Gemini CLI's GitHub release bodies are auto-generated PR lists. The curated changelog index is the better primary source for what each release was meant to do. Repo stats from the GitHub API on 2026-11-16: gemini-cli has 108,865 stars and 14,957 forks (Apache-2.0); qwen-code has 30,575 stars and 3,541 forks (Apache-2.0). Sources: [api: gemini-cli](https://api.github.com/repos/google-gemini/gemini-cli), [api: qwen-code](https://api.github.com/repos/QwenLM/qwen-code).

---

## 0. Most important context change (read first): Gemini CLI's product status changed in mid-2026

### Takeaway
On 2026-05-19 Google announced that free and consumer (Google AI Pro/Ultra) use of Gemini CLI would move to the new, Go-based **Antigravity CLI (`agy`)**. The cutover took effect 2026-06-18. Gemini CLI is now positioned as an enterprise (Gemini Code Assist Standard/Enterprise) and paid-API-key tool, and its README says it is "not optimized for Gemini 4+". Any "free tier / generous quota" advantage of Gemini CLI over Claude Code is therefore **superseded** as of June 2026.

### Cited Findings
- README banner (current `main`): "Enterprise Code Assist only: Designed for Gemini Code Assist Standard / Enterprise licenses and Code Assist for GitHub on Google Cloud"; "No free tier or Google AI plans: Free individual access and Google AI Pro / Ultra (Google One) moved to Antigravity CLI on June 18, 2026"; "Not optimized for Gemini 4+ … (for example, Gemini 4 Argon)"; "Don't use Gemini CLI to benchmark Gemini models — its harness isn't tuned for Gemini 4+ and produces unrepresentative scores." — [Gemini CLI README](https://github.com/google-gemini/gemini-cli/blob/main/README.md)
- The README's "Which Google CLI do you need?" table lists three tools. Antigravity CLI (`agy`) is the "interactive multi-agent coding terminal" for Gemini 4 Argon+, free, and AI Pro/Ultra users. Gemini API CLI (`gemini-api`) is a "stateless API CLI (not a coding harness)" that gives other agents ("agy, Claude Code, Codex"), scripts, and CI direct access to Gemini models and media generation. Gemini CLI (`gemini`) is for Code Assist Standard/Enterprise orgs "plus legacy paid API / Vertex keys". — [Gemini CLI README](https://github.com/google-gemini/gemini-cli/blob/main/README.md)
- Transition post (dated 2026-05-19, by Dmitry Lyalin and Taylor Mullen):
  - Antigravity CLI is available to everyone from May 19.
  - On June 18, Gemini CLI and the Code Assist IDE extensions stop serving Google AI Pro/Ultra subscribers and users of Code Assist for individuals (free).
  - Code Assist for GitHub stops new installs on June 18 and stops serving requests in the following weeks.
  - Code Assist Standard/Enterprise access is unchanged, and Gemini CLI remains usable with paid Gemini API / Enterprise Agent Platform keys.
  - Antigravity CLI is "built in Go", "shares the same agent harness as Antigravity 2.0", and can orchestrate multiple background agents.
  - It is not at 1:1 parity with Gemini CLI, but keeps Agent Skills, Hooks, Subagents, and Extensions (renamed "Antigravity plugins").
  - Stated rationale: user needs shifted toward multi-agent work, and terminal tools need a backend shared with the rest of the workflow, so Google is focusing on "a single product built for today's multi-agent reality".
  - The post cites ">100,000 GitHub stars, 6,000 merged pull requests".
  — [Google Developers Blog: transitioning Gemini CLI to Antigravity CLI](https://developers.googleblog.com/an-important-update-transitioning-gemini-cli-to-antigravity-cli/)
- The transition post does not state Antigravity CLI's license or whether it is open source. — [same post](https://developers.googleblog.com/an-important-update-transitioning-gemini-cli-to-antigravity-cli/)
- Gemini CLI still ships weekly. The latest stable is v0.68.0 (2026-11-10), with v0.67.0 (11-04), v0.66.0 (10-27), and v0.65.0 (10-20) before it. — [GitHub releases API](https://api.github.com/repos/google-gemini/gemini-cli/releases); [latest.md](https://github.com/google-gemini/gemini-cli/blob/main/docs/changelogs/latest.md)
- v0.66.0 included "Update ROADMAP.md to no longer reference outdated 2025 roadmap" (#29723). v0.68.0 included "docs(readme): clarify Gemini CLI scope, limitations, and tool landscape" (#29995). — [v0.66.0 release](https://github.com/google-gemini/gemini-cli/releases/tag/v0.66.0); [v0.68.0 release](https://github.com/google-gemini/gemini-cli/releases/tag/v0.68.0)
- **Conflict / stale doc:** `docs/resources/quota-and-pricing.md` on `main` still says "Gemini CLI offers a generous free tier", with 1,000 requests/user/day for Google account (Code Assist Individual) and 250/day for an unpaid Gemini API key. This contradicts the README and the transition post. Treat the doc as stale. — [quota-and-pricing.md](https://github.com/google-gemini/gemini-cli/blob/main/docs/resources/quota-and-pricing.md) vs [README](https://github.com/google-gemini/gemini-cli/blob/main/README.md)
- A third-party blog claims Gemini CLI is "sunsetting as of July 10, 2026". This is unverified and conflicts with the primary sources, which say enterprise and paid-key use continues. — [CodeMySpec review (unverified)](https://codemyspec.com/blog/gemini-cli-review-2026); counter-evidence: [codenote.net on OSS continuity](https://codenote.net/en/posts/gemini-cli-oss-continuity-license-risk-antigravity/)

### Inferences
- Since June 2026, Gemini CLI's release highlights have been dominated by security hardening, reliability, sandbox isolation, and internal "caretaker" triage automation, with few new user-facing agent capabilities (see Section 6). This fits a maintenance/enterprise mode. Google's frontier harness work has moved to the closed or unclear-license Antigravity CLI.
- For a comparison with Claude Code in late 2026, "Gemini CLI" means two things: (a) the open Apache-2.0 *reference harness/codebase* that forks build on, and (b) an enterprise Code Assist client. It is no longer Google's flagship consumer coding agent.

### Gaps
- Antigravity CLI's license, source availability, and architecture beyond "Go, shared harness with Antigravity 2.0" were not found in primary sources.
- I could not confirm whether the gemini-cli repo will keep accepting community PRs long-term. The ROADMAP still invites contributions.

---

## 1. Gemini CLI core architecture (packages, agent loop, tool registry, TUI, headless, ACP/Zed, IDE companion)

### Takeaway
Gemini CLI is a TypeScript/Node monorepo. A React + Ink TUI front-end (`packages/cli`) sits on a model-agnostic-ish backend (`packages/core`) that owns the Gemini API client, prompt construction, tool registry and scheduler, policy, hooks, routing, and context management. Other front-ends attach to the same core: headless/JSON streaming, ACP for Zed/JetBrains, an A2A server, an SDK, and a VS Code companion.

### Cited Findings
- Packages on `main`: `a2a-server`, `cli`, `core`, `devtools`, `sdk`, `test-utils`, `vscode-ide-companion`. — [repo tree](https://github.com/google-gemini/gemini-cli/tree/main/packages)
- `packages/core/src` subsystems include `agent`, `agents`, `availability`, `billing`, `code_assist`, `confirmation-bus`, `context`, `core`, `fallback`, `hooks`, `ide`, `mcp`, `policy`, `prompts`, `routing`, `safety`, `sandbox`, `scheduler`, `services`, `skills`, `telemetry`, `tools`, and `voice`. — [packages/core/src](https://github.com/google-gemini/gemini-cli/tree/main/packages/core/src)
- Core's role: Gemini API interaction, prompt construction (history, tool definitions, GEMINI.md), tool registration/interpretation/execution, session state, and config. The CLI package is "the user interface". — [docs/core/index.md](https://github.com/google-gemini/gemini-cli/blob/main/docs/core/index.md)
- CLI dependencies: `react` 19.2.4 and `ink` aliased to a fork, `npm:@jrichman/ink@6.6.9`, plus `ink-spinner` and `ink-gradient`. It also depends on `@agentclientprotocol/sdk` 0.16.1. Core depends on `@google/genai` 1.30.0, `@modelcontextprotocol/sdk` 1.23.0, `@a2a-js/sdk` 0.3.11, `web-tree-sitter` 0.25.10, and `simple-git`. — [packages/cli/package.json](https://github.com/google-gemini/gemini-cli/blob/main/packages/cli/package.json); [packages/core/package.json](https://github.com/google-gemini/gemini-cli/blob/main/packages/core/package.json)
- Agent loop and scheduler evolution:
  - v0.27.0 (2026-02-03): "The CLI now uses a new event-driven scheduler for tool execution", plus queued tool confirmations.
  - v0.26.0 (2026-01-27): "core scheduler has been significantly refactored".
  - v0.24.0 (2026-01-14): "mandatory MessageBus injection, marking Phase 3 of a hard migration to a more robust internal communication system".
  - v0.66.0 (2026-10-27): "Emitted tool call groups directly from the scheduler".
  — [changelog index](https://github.com/google-gemini/gemini-cli/blob/main/docs/changelogs/index.md)
- Tool registry: v0.50.0 (2026-07-08) "Tool Registry Discovery … automatically detect and register available tools". v0.36.0 (2026-04-01) "multi-registry architecture". Tool declarations are now per model family (`tools/definitions/model-family-sets/gemini-3.ts` and `default-legacy.ts`, plus `modelFamilyService.ts`). — [changelog index](https://github.com/google-gemini/gemini-cli/blob/main/docs/changelogs/index.md); [tools/definitions](https://github.com/google-gemini/gemini-cli/tree/main/packages/core/src/tools/definitions)
- TUI history:
  - v0.15.0 (2025-11-03): "flicker-free display with sticky headers … mouse support", announced in the blog post "Making the terminal beautiful one pixel at a time".
  - v0.18.0 (2025-11-17): the new UI was temporarily rolled back to an opt-in "Use Alternate Screen Buffer".
  - v0.38.0 (2026-04-14): "Terminal Buffer" mode solved flicker.
  - v0.66.0 (2026-10-27): "synchronized output mode and isolated spinner rendering … preserved terminal scrollback".
  — [changelog index](https://github.com/google-gemini/gemini-cli/blob/main/docs/changelogs/index.md); [Google Dev Blog UI post](https://developers.googleblog.com/en/making-the-terminal-beautiful-one-pixel-at-a-time/)
- Headless / non-interactive mode:
  - `--output-format json` (v0.6.0, 2025-09-15).
  - `--output-format stream-json` JSONL events (v0.11.0, 2025-10-20).
  - Positional prompt `gemini "Hello"` (v0.5.0).
  - Custom and MCP slash commands work headless (v0.7, v0.11).
  - "Autonomous plan execution in non-interactive mode to support unattended agent workflows" (v0.63.0, 2026-10-06).
  - Session export/import flag (v0.43.0, 2026-05-22).
  — [changelog index](https://github.com/google-gemini/gemini-cli/blob/main/docs/changelogs/index.md)
- ACP mode:
  - Started with `gemini --acp`. JSON-RPC 2.0 over stdio, implemented in `packages/cli/src/acp/acpClient.ts`.
  - Core methods: `initialize`, `authenticate`, `newSession`, `loadSession`, `prompt`.
  - The client can pass its own MCP server during `initialize`, so the IDE exposes tools to the agent.
  - Gemini CLI is listed in the ACP Agent Registry, used by JetBrains and Zed.
  - The permission request carries `_meta['gemini-cli'].mcp.server_name/tool_name`.
  — [docs/cli/acp-mode.md](https://github.com/google-gemini/gemini-cli/blob/main/docs/cli/acp-mode.md)
- Zed: Gemini 3 was usable in the Zed integration from v0.19.0 (2025-11-24, PR by @benbrandt). v0.64.0 (2026-10-13) bridged `PromptResponse.usage` and emits ACP `usage_update`. — [changelog index](https://github.com/google-gemini/gemini-cli/blob/main/docs/changelogs/index.md); [v0.64.0 release](https://github.com/google-gemini/gemini-cli/releases/tag/v0.64.0)
- IDE companion:
  - An IDE plugin spec was published in v0.7.0 (2025-09-22) "to enable rich context-aware experiences and native in-editor diffing in your IDE of choice".
  - Positron support came in v0.28.0 (2026-02-10), and Sublime Text and Emacs Client in v0.44.0 (2026-05-27).
  - v0.67.0 (2026-11-04) bridged the IDE companion into container sandboxes "over exec stdio".
  — [changelog index](https://github.com/google-gemini/gemini-cli/blob/main/docs/changelogs/index.md); [ide-companion-spec.md](https://github.com/google-gemini/gemini-cli/blob/main/docs/ide-integration/ide-companion-spec.md)
- SDK: v0.30.0 (2026-02-25) "Introduced the initial SDK package, enabling dynamic system instructions, `SessionContext` for SDK tool calls, and support for custom skills." — [changelog index](https://github.com/google-gemini/gemini-cli/blob/main/docs/changelogs/index.md)
- Release engineering: nightly (daily 00:00 UTC), preview (Tuesdays 23:59 UTC), and stable (Tuesdays 20:00 UTC, promoting the previous week's preview). — [README](https://github.com/google-gemini/gemini-cli/blob/main/README.md)

### Inferences
- The cli/core split, together with ACP, A2A server, and SDK front-ends, is why forks such as Qwen Code could swap the model layer and add new surfaces (desktop, web, daemon) without rewriting the TUI.
- Gemini CLI's Ink fork (`@jrichman/ink`) and the repeated flicker work (v0.15 → v0.18 rollback → v0.38 → v0.66) show that TUI rendering has been a long-running engineering cost for the project.

### Gaps
- No primary design doc describing the turn loop (Turn/GeminiChat/scheduler interactions) step by step was fetched. Details come from changelog descriptions, not source reading.

---

## 2. Tool design (edit/replace, shell, web fetch/search grounding, memory, checkpointing, todo/tracker, plan mode)

### Takeaway
The built-in tools are deliberately few and Gemini-specific:
- `read_file`, `read_many_files`, `write_file`, `replace`, `glob`, `grep_search` (ripgrep), and `list_directory`
- `run_shell_command`, with PTY for interactive programs and background processes
- `google_web_search` (server-side Search grounding) and `web_fetch`
- memory, `write_todos` / tracker, plan-mode tools, `ask_user`, and `activate_skill`

Checkpointing uses a shadow Git repo.

### Cited Findings
- Tool argument schemas:
  - `replace`: `file_path`, `old_string`, `new_string`, `instruction`, `allow_multiple`
  - `run_shell_command`: `command`, `description`, `dir_path`, `is_background`
  - `google_web_search`: `query`
  - `web_fetch`: `prompt` only (URLs are embedded in the prompt)
  - `write_todos`: `todos`
  - tracker tools: `tracker_create_task`, `tracker_update_task`, `tracker_add_dependency`, `tracker_visualize`, …
  - `update_topic`: `title`, `summary`, `strategic_intent`
  - `enter_plan_mode` and `exit_plan_mode(plan_path)`
  - `complete_task`, which a subagent uses to return results
  — [docs/reference/tools.md](https://github.com/google-gemini/gemini-cli/blob/main/docs/reference/tools.md)
- Edit tool design:
  - `replace` by default "expects to find and replace exactly ONE occurrence of `old_string`".
  - `instruction` (required) is a "Semantic description of the change". It feeds LLM-based correction when matching fails (the "smart edit" lineage).
  - History: the experimental "smart edit" tool (`useSmartEdit: true`) arrived in v0.4.0 (2025-09-01); "Edit Tool improvements … far more capable" in v0.5.0.
  - v0.43.0 (2026-05-22): "Steered Gemini models to prefer the `edit` tool for surgical modifications".
  - v0.52.0 (2026-07-22): "Bypassed LLM correction for JSON and IPYNB files in `write_file` and `replace`".
  - `omissionPlaceholderDetector.ts` in tools suggests detection of "// rest of code unchanged" style placeholders (inferred from filename only).
  — [docs/tools/file-system.md](https://github.com/google-gemini/gemini-cli/blob/main/docs/tools/file-system.md); [changelog index](https://github.com/google-gemini/gemini-cli/blob/main/docs/changelogs/index.md); [tools dir](https://github.com/google-gemini/gemini-cli/tree/main/packages/core/src/tools)
- Shell tool:
  - `tools.shell.enableInteractiveShell: true` uses `node-pty`, falling back to `child_process`.
  - Interactive shell (vim, `rebase -i`, even nested `gemini`) launched in v0.9.0 (2025-10-06), with a Google Dev Blog post.
  - Model-initiated interactive tool calls arrived in v0.10.0.
  - Tab switches focus between shell and input (v0.24/v0.25), and interactive shell autocompletion came in v0.32.0.
  - `shellBackgroundTools.ts` exists. v0.41.0 added "Advanced Shell Validation … core tools allowlist", and v0.24.0 added "granular allowlisting for shell commands".
  — [docs/tools/shell.md](https://github.com/google-gemini/gemini-cli/blob/main/docs/tools/shell.md); [changelog index](https://github.com/google-gemini/gemini-cli/blob/main/docs/changelogs/index.md); [interactive shell blog](https://developers.googleblog.com/en/say-hello-to-a-new-level-of-interactivity-in-gemini-cli/)
- Google Search grounding: `google_web_search` "Returns a generated summary based on search results", "Includes source URIs and titles for factual grounding", and "The Gemini API processes the search results before returning a synthesized response". — [docs/tools/web-search.md](https://github.com/google-gemini/gemini-cli/blob/main/docs/tools/web-search.md)
- Web fetch:
  - JSON and non-HTML content support came in v0.11.0.
  - "experimental direct web fetch … rate limiting to mitigate DDoS risks" in v0.31.0 (2026-02-27).
  - v0.60.0 "improve destination validation and connection routing in web fetch utilities" (#29120).
  — [changelog index](https://github.com/google-gemini/gemini-cli/blob/main/docs/changelogs/index.md); [v0.60.0 release](https://github.com/google-gemini/gemini-cli/releases/tag/v0.60.0)
- Checkpointing and rewind:
  - Before any approved file-modifying tool runs, the CLI commits a snapshot to "a special, shadow Git repository … (`~/.gemini/history/<project_hash>`)". It also saves the conversation and the pending tool call. `/restore` reverts.
  - `/rewind` was added in v0.26/v0.27 (Jan–Feb 2026).
  — [docs/cli/checkpointing.md](https://github.com/google-gemini/gemini-cli/blob/main/docs/cli/checkpointing.md); [docs/cli/rewind.md](https://github.com/google-gemini/gemini-cli/blob/main/docs/cli/rewind.md); [changelog index](https://github.com/google-gemini/gemini-cli/blob/main/docs/changelogs/index.md)
- Todos, tracker, and narration:
  - Experimental `write_todos` (`useWriteTodos`) in v0.7.0 (2025-09-22); "Todo planning" became default behavior in v0.15.0.
  - An experimental task tracker with a dependency graph (`tracker_*` tools) was added later.
  - "Chapters" topic grouping (v0.37–v0.38, April 2026) and "topic update narrations by default" (v0.40.0) are driven by the `update_topic` tool.
  — [changelog index](https://github.com/google-gemini/gemini-cli/blob/main/docs/changelogs/index.md); [docs/tools/tracker.md](https://github.com/google-gemini/gemini-cli/blob/main/docs/tools/tracker.md)
- Plan Mode:
  - `/plan` and the `enter_plan_mode` tool arrived in v0.29.0 (2026-02-17).
  - Plans can be opened in an external editor and multi-select was added in v0.32.0.
  - v0.33.0 added "built-in research subagents, annotation support".
  - Plan Mode became the default in v0.34.0 (2026-03-17).
  - Plan mode is "a strict, read-only mode for research and design" in the policy engine.
  — [changelog index](https://github.com/google-gemini/gemini-cli/blob/main/docs/changelogs/index.md); [policy-engine.md](https://github.com/google-gemini/gemini-cli/blob/main/docs/reference/policy-engine.md)
- Browser agent: an experimental browser subagent arrived in v0.31.0 (2026-02-27). It needs Chrome ≥144 and has `persistent` / `isolated` / `existing` session modes. — [docs/core/subagents.md](https://github.com/google-gemini/gemini-cli/blob/main/docs/core/subagents.md)

### Inferences
- The `replace` tool's required `instruction` field is a distinctive design choice. It gives a second LLM a semantic hint to repair failed exact matches, instead of only failing and retrying as an exact-string editor does. The v0.52 exemption for JSON and IPYNB shows that LLM correction could corrupt structured files.
- Google Search grounding is server-side: the Gemini API does the search and synthesis. That is an architectural advantage tied to Google's backend, and forks lose it when they use other providers. Qwen replaced it with DashScope and subscription search backends (Section 7).

### Gaps
- I did not verify whether the memory tool (`save_memory`) still exists under that name after the v0.40 "prompt-driven, four-tier memory management system". The tool docs page `docs/tools/memory.md` exists but its details were not extracted.

---

## 3. Context management (GEMINI.md hierarchy, long context, compression, caching, loop detection)

### Takeaway
Context sources are layered:
- a GEMINI.md hierarchy (global → project/ancestors → JIT subdirectory files) with `@file.md` imports
- chat compression at a configurable threshold (default 0.5 of the window)
- a new `ContextManager` architecture (April–June 2026)
- adaptive token estimation
- API-key-only context caching
- automatic loop detection, which a user can disable

### Cited Findings
- GEMINI.md hierarchy: a global context file, project and ancestor files, and "Just-in-time (JIT) context files" loaded for accessed paths (searching "ancestors up to a trusted root"). Files are modular via `@file.md` imports (Memory Import Processor), and the filename is configurable via `context.fileName`. — [docs/cli/gemini-md.md](https://github.com/google-gemini/gemini-cli/blob/main/docs/cli/gemini-md.md); [docs/reference/memport.md](https://github.com/google-gemini/gemini-cli/blob/main/docs/reference/memport.md)
- JIT context discovery for file-system tools arrived in v0.35.0 (2026-03-24), "to improve model performance and accuracy". Subagents gained JIT context injection in v0.36.0. — [changelog index](https://github.com/google-gemini/gemini-cli/blob/main/docs/changelogs/index.md)
- Compression:
  - `model.compressionThreshold` is "the fraction of context usage at which to trigger context compression", default `0.5`.
  - It became configurable in v0.12.0 (2025-10-27), and "the default has been made more proactive".
  - v0.38.0 (2026-04-14) added a "Context Compression Service".
  - v0.39.0 introduced a "decoupled `ContextManager` architecture", and v0.45.0 (2026-06-03) "Completed major architectural work to simplify the `ContextManager`".
  — [docs/reference/configuration.md](https://github.com/google-gemini/gemini-cli/blob/main/docs/reference/configuration.md); [changelog index](https://github.com/google-gemini/gemini-cli/blob/main/docs/changelogs/index.md)
- `model.summarizeToolOutput` sets per-tool token budgets; only `run_shell_command` supports it. Tool-output truncation that saves full output to a file was experimental from v0.5.0. v0.63.0 "Bounded tool output sizes … in long-running agent loops". — [configuration.md](https://github.com/google-gemini/gemini-cli/blob/main/docs/reference/configuration.md); [changelog index](https://github.com/google-gemini/gemini-cli/blob/main/docs/changelogs/index.md)
- v0.43.0 (2026-05-22) added an "adaptive token calculator for more accurate content size estimation". v0.64.0 (2026-10-13) added "append-only delta patching and bounded history windowing in ChatRecordingService" for long sessions. — [changelog index](https://github.com/google-gemini/gemini-cli/blob/main/docs/changelogs/index.md)
- Token caching is automatic for Gemini API key and Vertex AI users. It is "not available for OAuth users … the Code Assist API does not support cached content creation". Savings appear in `/stats`. — [docs/cli/token-caching.md](https://github.com/google-gemini/gemini-cli/blob/main/docs/cli/token-caching.md)
- Loop detection:
  - `model.disableLoopDetection` (default false) and `model.skipNextSpeakerCheck` (default true).
  - v0.4.0 removed the "next speaker" workaround that "would encourage Gemini CLI to continue conversations on your behalf".
  - v0.6.0 added a dialog to disable loop detection for the session.
  - v0.53.0 (2026-07-28) "mitigated infinite ReAct/prompt injection loops".
  — [configuration.md](https://github.com/google-gemini/gemini-cli/blob/main/docs/reference/configuration.md); [changelog index](https://github.com/google-gemini/gemini-cli/blob/main/docs/changelogs/index.md)
- Memory evolution:
  - v0.40.0 (2026-04-28) moved to a "prompt-driven, four-tier memory management system".
  - v0.39/v0.42 added a `/memory` inbox, and Auto Memory with a "canonical-patch contract".
  - Auto Memory is experimental and off by default. A background agent mines idle sessions (≥10 user messages, idle ≥3h) and drafts memory `.patch` diffs and `SKILL.md` drafts into an inbox for user approval. It "cannot directly edit active memory files, settings, credentials, or project GEMINI.md".
  — [changelog index](https://github.com/google-gemini/gemini-cli/blob/main/docs/changelogs/index.md); [docs/cli/auto-memory.md](https://github.com/google-gemini/gemini-cli/blob/main/docs/cli/auto-memory.md)
- Model fallback: if the "pro" model is rate-limited, the CLI switches to "flash" for the session. Internal utility calls such as classification and prompt completion use `gemini-2.5-flash-lite` with a silent fallback chain. — [docs/core/index.md](https://github.com/google-gemini/gemini-cli/blob/main/docs/core/index.md); [docs/cli/model-routing.md](https://github.com/google-gemini/gemini-cli/blob/main/docs/cli/model-routing.md)

### Inferences
- A default compression threshold of 50% of the window means a 1M-token model compresses around 500K. The very large windows serve as headroom rather than as fully used context.
- Auto Memory's review inbox, with patches that are never auto-applied, is a more conservative design than agents that write memory directly. It trades convenience for prompt-injection resistance.

### Gaps
- I did not re-verify the current context-window sizes (for example 1M tokens for Gemini 2.5/3 Pro) from a primary source in this session. The writer should cite Google's model docs before stating "1M tokens".
- No primary documentation of the loop detector's algorithm (repeated tool-call or content-chanting heuristics versus LLM check) was fetched.

---

## 4. Safety (sandboxing, trusted folders, approval modes, policy engine)

### Takeaway
Gemini CLI has one of the broadest built-in sandbox matrices among open coding agents:
- macOS Seatbelt
- Docker/Podman
- a Windows native sandbox
- Linux bubblewrap/seccomp
- gVisor and experimental LXC

These sit alongside a TOML policy engine with five priority tiers (admin-enforceable) and four approval modes (`plan` < `default` < `autoEdit` < `yolo`). Trust is fail-closed: untrusted folders run in "safe mode".

### Cited Findings
- Sandbox methods: macOS Seatbelt; container-based Docker/Podman (`{"tools": {"sandbox": "docker"}}`); Windows native sandbox (integrity levels); gVisor/runsc (Linux); LXC/LXD (Linux, experimental). The docs also cover "Tool sandboxing" and "Sandbox expansion". — [docs/cli/sandbox.md](https://github.com/google-gemini/gemini-cli/blob/main/docs/cli/sandbox.md)
- Sandbox timeline:
  - gVisor and LXC: v0.34.0 (2026-03-17).
  - v0.35.0 (2026-03-24) introduced "`SandboxManager` to isolate process-spawning tools and added Linux bubblewrap/seccomp".
  - v0.36.0 added native Seatbelt and Windows sandboxing "for enhanced subagent security".
  - v0.37.0 added dynamic sandbox expansion and worktree support.
  - v0.53.0 aligned Seatbelt profiles with "deny-default".
  - v0.58.0 isolated Docker and container sockets in Seatbelt.
  - v0.60.0 isolated settings and temp dirs inside sandboxes.
  - v0.68.0 added `--userns=keep-id` for rootless Podman.
  — [changelog index](https://github.com/google-gemini/gemini-cli/blob/main/docs/changelogs/index.md)
- Policy engine:
  - Rules have conditions (tool name with wildcards, args pattern, execution environment), a decision (`allow` / `deny` / ask), and a priority.
  - Tiers: Default (1), Extension (2), Workspace (3, "Currently disabled"), User (4, `~/.gemini/policies/*.toml`), and Admin (5, `/etc/gemini-cli/policies` / `/Library/Application Support/GeminiCli/policies` / `C:\ProgramData\gemini-cli\policies`, which must be root-owned and not group/world-writable).
  - Rules can be scoped to a subagent.
  — [docs/reference/policy-engine.md](https://github.com/google-gemini/gemini-cli/blob/main/docs/reference/policy-engine.md)
- Approval modes are `plan` (read-only), `default`, `autoEdit`, and `yolo` ("all tools are auto-approved"). Persistent approvals are mode-aware: an approval in `plan` applies to all modes; one in `default` applies to default, autoEdit, and yolo; one in `yolo` applies only to yolo. — [policy-engine.md](https://github.com/google-gemini/gemini-cli/blob/main/docs/reference/policy-engine.md)
- Policy timeline:
  - Experimental behind a flag in v0.18.0 (2025-11-17), with a blog post "The guardrails of autonomy".
  - Persistent "Always Allow" in v0.20.0.
  - v0.30.0 (2026-02-25) added the `--policy` flag, strict Seatbelt profiles, and "deprecated `--allowed-tools` in favor of the policy engine".
  - v0.31.0 added project-level policies, MCP server wildcards, and tool annotation matching.
  - v0.38.0 added "context-aware persistent approvals".
  — [changelog index](https://github.com/google-gemini/gemini-cli/blob/main/docs/changelogs/index.md); [Allen Hutchison blog](https://allen.hutchison.org/2025/11/26/the-guardrails-of-autonomy/)
- Trusted folders:
  - The feature doc says Trusted Folders is "disabled by default". In untrusted folders the CLI runs a restricted "safe mode": no workspace settings, and no extension install or update. Headless mode throws `FatalUntrustedWorkspaceError`.
  - However, v0.24.0 (2026-01-14) states "default folder trust now set to untrusted", v0.59.0 (2026-09-08) "Enforced a secure, fail-closed workspace trust policy and filtered available `mcpServers` in restricted mode", and v0.65.0 enforced read-only workspace settings in untrusted folders.
  — [docs/cli/trusted-folders.md](https://github.com/google-gemini/gemini-cli/blob/main/docs/cli/trusted-folders.md); [changelog index](https://github.com/google-gemini/gemini-cli/blob/main/docs/changelogs/index.md)
- 2026 security hardening themes (from release highlights):
  - MCP OAuth SSRF prevention (v0.59)
  - RFC 9207 issuer checks in MCP OAuth (v0.60)
  - "envelope metadata provenance for untrusted tool outputs" and user consent for environment changes (v0.60)
  - "prevent indirect prompt injection via build file modifications and untrusted flags" (v0.61)
  - a case-insensitive sensitive-path blocklist (v0.51)
  - HTTPS enforcement to prevent credential leakage (v0.54)
  — [changelog index](https://github.com/google-gemini/gemini-cli/blob/main/docs/changelogs/index.md); [v0.61.0 release](https://github.com/google-gemini/gemini-cli/releases/tag/v0.61.0)
- Enterprise controls:
  - `enforcedAuthType` (v0.5.0).
  - Admins can allowlist specific MCP server configs (v0.29.0).
  - 30-day default chat retention (v0.33.0).
  - Custom OTLP telemetry headers (v0.65.0).
  - A dedicated enterprise doc.
  — [changelog index](https://github.com/google-gemini/gemini-cli/blob/main/docs/changelogs/index.md); [docs/admin/enterprise-controls.md](https://github.com/google-gemini/gemini-cli/blob/main/docs/admin/enterprise-controls.md)

### Inferences
- Gemini CLI's sandbox breadth (six back-ends, including gVisor and a native Windows sandbox) and its root-owned admin-policy tier are concrete enterprise-governance features. They fit its post-June-2026 positioning as an enterprise Code Assist client.

### Gaps / conflicts
- The trusted-folders doc ("disabled by default") conflicts with the v0.24.0 changelog ("default folder trust now set to untrusted"). It may be a stale doc, or the two may describe different settings. Not resolved.

---

## 5. Extensibility (MCP, extensions/gallery, custom commands, hooks, skills, subagents, A2A, GitHub Action)

### Takeaway
Gemini CLI layers many extension mechanisms:
- MCP (tools, resources, prompts)
- **Extensions**, which bundle MCP servers, context files, commands, policies, themes, and hooks, installable from GitHub URLs, with a gallery at geminicli.com/extensions
- TOML custom slash commands
- Claude-Code-style hooks (11 events)
- Agent Skills (agentskills.io format)
- Markdown-defined local subagents
- A2A remote subagents

Extensions launched 2025-09-29 with partner catalogs; the main Google partner focus was Cloud data and DevOps.

### Cited Findings
- Extensions launch, v0.8.0 (2025-09-29): `gemini extensions install <github url|folder path>`, plus install/uninstall/link/enable/disable/list/update/new commands and a gallery at geminicli.com/extensions. Partner extensions included Cloud Run, Security (`/security:analyze`), Google Data Cloud (AlloyDB, BigQuery, Cloud SQL, Spanner, Looker, …), Jules (v0.11.0), Hugging Face, Monday.com, Workspace (v0.18.0), and Conductor ("context-driven development", v0.22.0). — [changelog index](https://github.com/google-gemini/gemini-cli/blob/main/docs/changelogs/index.md); [Google blog: Gemini CLI extensions](https://blog.google/technology/developers/gemini-cli-extensions/); [Conductor blog](https://developers.googleblog.com/conductor-introducing-context-driven-development-for-gemini-cli/)
- Later extension work: themes in extensions (v0.28.0), parallel extension loading (v0.32.0), an extension exploration UI (v0.29.0), extension policy tier 2, consent prompts for environment changes from extensions (v0.60.0), and an extension validation command with per-extension install locking (v0.68.0, 2026-11-10). — [changelog index](https://github.com/google-gemini/gemini-cli/blob/main/docs/changelogs/index.md)
- Hooks:
  - Events: `SessionStart`, `SessionEnd`, `BeforeAgent`, `AfterAgent`, `BeforeModel` (can swap models or mock responses), `AfterModel` (redact), `BeforeToolSelection` (filter tools), `BeforeTool`, `AfterTool`, `PreCompress`, `Notification`.
  - Hooks are command-type only. Communication is JSON on stdout; exit code 2 means a hard block.
  - `SubagentStop` mapping was added in v0.68.0.
  — [docs/hooks/index.md](https://github.com/google-gemini/gemini-cli/blob/main/docs/hooks/index.md); [latest.md](https://github.com/google-gemini/gemini-cli/blob/main/docs/changelogs/latest.md)
- Agent Skills:
  - Experimental in preview v0.23.0 (2026-01-07), using the agentskills.io format.
  - Enabled by default in v0.25/v0.26 (Jan 2026), with built-in `skill-creator` and `pr-creator` skills, `/skills install|uninstall|reload`, and the `activate_skill` tool.
  - Plan Mode requires confirmation for skill activation (v0.39.0).
  — [changelog index](https://github.com/google-gemini/gemini-cli/blob/main/docs/changelogs/index.md); [docs/cli/skills.md](https://github.com/google-gemini/gemini-cli/blob/main/docs/cli/skills.md)
- Subagents:
  - The first built-in was `codebase_investigator` (v0.12.0, 2025-10-27). Current built-ins are `codebase_investigator`, `cli_help`, `generalist` (enabled v0.26/v0.32), and `browser_agent`.
  - Custom agents are Markdown files with YAML frontmatter in `.gemini/agents/*.md` or `~/.gemini/agents/*.md` (fields include `tools`, `model`, `max_turns`, default 30). Each has its own system prompt, tool set, and context window.
  - Users can force one with `@agent` syntax. Subagents can have their own MCP servers in frontmatter, and policy rules can target subagents.
  — [docs/core/subagents.md](https://github.com/google-gemini/gemini-cli/blob/main/docs/core/subagents.md); [changelog index](https://github.com/google-gemini/gemini-cli/blob/main/docs/changelogs/index.md)
- Remote subagents over A2A:
  - Defined with `kind: remote`, plus `agent_card_url` or inline `agent_card_json`.
  - Auth types: `apiKey`, `http` (Bearer/Basic), `google-credentials` (ADC), and `oauth` (PKCE). Dynamic secret values are supported via `$ENV` and `!command`.
  - History: A2A extension RFC in v0.5.0 (2025-09-08); remote agents in v0.24.0; HTTP auth and authenticated agent-card discovery in v0.33.0; A2A usage metadata in v0.45.0.
  - The `packages/a2a-server` package exposes Gemini CLI as an A2A agent, with workspace trust and task isolation enforced in v0.53.0.
  — [docs/core/remote-agents.md](https://github.com/google-gemini/gemini-cli/blob/main/docs/core/remote-agents.md); [changelog index](https://github.com/google-gemini/gemini-cli/blob/main/docs/changelogs/index.md)
- Custom commands: TOML files that support `@{path}` file embedding (v0.4.0) and run headless (`gemini "/joke …"`, v0.7.0). — [changelog index](https://github.com/google-gemini/gemini-cli/blob/main/docs/changelogs/index.md); [docs/cli/custom-commands.md](https://github.com/google-gemini/gemini-cli/blob/main/docs/cli/custom-commands.md)
- MCP: resources via `@` (v0.21.0) and MCP resource tools (v0.40.0); FastMCP integration (v0.5.0); OAuth hardening (v0.59/v0.60/v0.66). — [changelog index](https://github.com/google-gemini/gemini-cli/blob/main/docs/changelogs/index.md)
- GitHub Action: the repo `google-github-actions/run-gemini-cli` exists (HTTP 200 on 2026-11-16). Note that Code Assist for GitHub stopped new installs on 2026-06-18 for non-enterprise users. — [run-gemini-cli](https://github.com/google-github-actions/run-gemini-cli); [transition post](https://developers.googleblog.com/an-important-update-transitioning-gemini-cli-to-antigravity-cli/)

### Inferences
- Since late 2025 Gemini CLI has converged toward Claude Code's extensibility model: similar hook event names and exit-code-2 blocking, Markdown+YAML subagents, Agent Skills, and plan mode. Its distinct additions are A2A remote subagents with enterprise auth, `BeforeModel` / `BeforeToolSelection` hooks that can swap models or filter tools, and policy TOML with an admin tier.

### Gaps
- Current details of the GitHub Action (workflows, PR review / issue triage features, status after June 2026) were not fetched.

---

## 6. Recent changes timeline (Nov 2025 → Nov 2026) and what each enabled

### Takeaway
There were three phases:
1. **Nov 2025 – Mar 2026: capability race.** Gemini 3 support, policy engine, skills, subagents, plan mode, rewind, SDK, browser agent, and broad sandbox support.
2. **Apr – Jun 2026: memory, context, and UX re-architecture.** ContextManager, Auto Memory, voice mode, Gemma local routing, and Gemma 4 / 3.5 Flash.
3. **Jun – Nov 2026: post-Antigravity-transition mode.** Mostly security hardening, reliability, sandbox isolation, and enterprise and eval tooling.

### Cited Findings (all from the [changelog index](https://github.com/google-gemini/gemini-cli/blob/main/docs/changelogs/index.md) unless noted)
- **v0.16.0 (2025-11-10):** "Gemini 3 + Gemini CLI: launch".
- **v0.18.0 (11-17):** Gemini 3 for paid tiers via Preview Features; experimental policy engine.
- **v0.21.0 (12-15):** Gemini 3 Flash ("better, faster and cheaper than 2.5 Pro"); `/stats` quota visibility. — [Gemini 3 Flash blog](https://developers.googleblog.com/gemini-3-flash-is-now-available-in-gemini-cli/)
- **v0.22.0 (12-22):** free tier gets Gemini 3 Pro & Flash; Gemini CLI pre-installed in Colab; Conductor extension.
- **v0.23.0 (2026-01-07):** experimental Agent Skills.
- **v0.24.0 (01-14):** remote agents; untrusted-by-default folder trust; MessageBus migration; model routing to subagents.
- **v0.26.0 / v0.27.0 (01-27 / 02-03):** skills on by default, generalist agent, event-driven scheduler, `/rewind`.
- **v0.29.0 (02-17):** Plan Mode; **Gemini 3 default for all users**; admin MCP allowlists.
- **v0.30.0 (02-25):** SDK package; `--policy`; `--allowed-tools` deprecated.
- **v0.31.0 (02-27):** Gemini 3.1 Pro Preview; experimental browser agent; project-level policies.
- **v0.32.0 – v0.36.0 (Mar–Apr 1):** generalist agent; model steering; Plan Mode default (v0.34); gVisor/LXC; bubblewrap/seccomp `SandboxManager`; JIT context; customizable keybindings; git worktree support (v0.36); multi-registry.
- **v0.37.0 – v0.40.0 (Apr 2026):** dynamic sandbox expansion; Chapters; Context Compression Service; decoupled ContextManager; `/memory` inbox; four-tier memory; bundled ripgrep; `gemini gemma` local model setup.
- **v0.41.0 – v0.47.0 (May–Jun 2026):**
  - Real-time voice mode with cloud and local backends (v0.41)
  - Gemma 4 by default via Gemini API (v0.42)
  - Auto Memory inbox (v0.42)
  - Steering toward the surgical `edit` tool and session export/import (v0.43)
  - Unified Auto mode (v0.44)
  - ContextManager simplification (v0.45)
  - "Update auto mode to use 3.5 flash when the flag is enabled" (v0.47, [release](https://github.com/google-gemini/gemini-cli/releases/tag/v0.47.0))
- **2026-06-18:** free and Pro/Ultra access ends; see Section 0.
- **v0.50 – v0.68 (Jul–Nov 2026):**
  - Tool registry discovery (v0.50)
  - "Caretaker" LLM triage/egress automation for the repo (v0.52 – v0.54)
  - Antigravity agent runner for PR automation (v0.54)
  - Eval coverage reports (v0.53)
  - A long list of security fixes (v0.58 – v0.61)
  - Autonomous plan execution headless (v0.63)
  - Atomic writes and state persistence (v0.64)
  - Custom OTLP headers (v0.65)
  - TUI synchronized output (v0.66)
  - `models` command / `--list-models` and IDE bridging into container sandboxes (v0.67)
  - Extension validation, 429 countdown, and SubagentStop hook (v0.68)
- Model routing: v0.12.0 (2025-10-27) "Simple queries will be sent to Flash while complex … tasks will still use … Pro … your quota will last for a longer period." The default model is now `auto`. Experimental local Gemma routing (`gemini gemma setup`) runs routing decisions on-device. — [changelog index](https://github.com/google-gemini/gemini-cli/blob/main/docs/changelogs/index.md); [docs/cli/model-routing.md](https://github.com/google-gemini/gemini-cli/blob/main/docs/cli/model-routing.md); [docs/core/local-model-routing.md](https://github.com/google-gemini/gemini-cli/blob/main/docs/core/local-model-routing.md)

### Inferences
- The routing rationale ("quota will last for a longer period") shows routing was a cost and quota feature for the free and consumer tiers. After June 2026 it matters less for Gemini CLI itself.
- Google's frontier model, Gemini 4 Argon, is explicitly not targeted by Gemini CLI. Any harness-model co-tuning advantage now belongs to Antigravity CLI.

### Gaps
- Superseded/removed items: `--allowed-tools` (deprecated in v0.30 in favor of policies), `--all-files` and `--telemetry-*` flags (removed in v0.11), and `useSmartEdit` / `useWriteTodos` experimental flags (behaviors folded into defaults). I did not verify the exact removal versions of the experimental flags.

---

## 7. Qwen Code (Alibaba): what changed relative to Gemini CLI, and recent changes

### Takeaway
Qwen Code forked Gemini CLI v0.8.2 (around Sept–Oct 2025) and **stopped syncing upstream at Qwen Code v0.1**. By Nov 2026 it had grown into a far larger, multi-protocol platform:
- providers: OpenAI Chat/Responses, Anthropic, Gemini/Vertex, Qwen, DeepSeek, Kimi, and others
- surfaces: terminal, desktop app, Web Shell, a daemon (`qwen serve`) with HTTP+SSE/ACP, TypeScript/Python/Java SDKs, IM channels, and managed-agent servers
- a tool set that closely mirrors Claude Code's

The free Qwen OAuth tier ended 2026-04-15. A "Qwen Code 1.0 Preview" merges Alibaba's **Qoder** harness capabilities into the open-source release.

### Cited Findings
- Fork origin: "This project was originally based on Google Gemini CLI v0.8.2 … Starting from Qwen Code v0.1, we stopped syncing with upstream and began independent development as a multi-protocol, multi-platform agent framework." — [Qwen Code README](https://github.com/QwenLM/qwen-code/blob/main/README.md)
- Positioning:
  - "Multi-protocol — Supports OpenAI, Anthropic, Gemini, and Qwen APIs. Any third-party provider or local model (Ollama / vLLM). Switch at runtime."
  - "The framework and the Qwen models are open-source. They evolve together."
  - "Qwen Code is actively iterating on itself — using its own agent and models to file issues, submit PRs, review code, and run tests."
  — [README](https://github.com/QwenLM/qwen-code/blob/main/README.md)
- Provider layer:
  - `modelProviders` maps a provider id to `ModelConfig[]`.
  - Built-in protocol ids are `openai`, `gemini`, `anthropic`, `vertex-ai`, and `qwen-oauth`; custom ids map via `providerProtocol`.
  - The OpenAI protocol has a per-model `wireApi`: `chat-completions` or `responses` (Responses support since v0.23.3).
  - The model picker can also define image-generation routes and Live Voice routes.
  - `/auth` offers five options: Qwen Account (subscription OAuth), QwenCloud (Token Plan or pay-as-you-go), Alibaba ModelStudio (Coding Plan, Token Plan, API key), third-party providers (DeepSeek, Grok, MiniMax, Z.AI, Kimi, Idealab, ModelScope, OpenRouter, Requesty), and Custom Provider (OpenAI-, Anthropic-, or Gemini-compatible endpoints).
  — [model-providers.md](https://github.com/QwenLM/qwen-code/blob/main/docs/users/configuration/model-providers.md); [auth.md](https://github.com/QwenLM/qwen-code/blob/main/docs/users/configuration/auth.md)
- Web search: replaces Google Search grounding with backends in `web-search-dashscope.ts` and `web-search-subscription.ts`. Both QwenCloud access methods "enable the built-in `web_search` tool with no extra setup". — [qwen tools dir](https://github.com/QwenLM/qwen-code/tree/main/packages/core/src/tools); [auth.md](https://github.com/QwenLM/qwen-code/blob/main/docs/users/configuration/auth.md)
- **Free tier ended:** the README news log says the daily quota was cut from 1,000 to 100 requests/day on 2026-04-13, and on **2026-04-15** "Qwen OAuth free tier has been discontinued", with users told to switch to Alibaba Cloud Coding Plan, OpenRouter, Fireworks AI, or BYO key. The v0.15.0 (2026-04-22) release includes "docs: update authentication methods to reflect OAuth discontinuation" (#3325). Qwen OAuth now requires a paid **Plus or Pro** chat.qwen.ai subscription. — [Qwen Code v0.17.0 README (npm)](https://cdn.jsdelivr.net/npm/@qwen-code/qwen-code@0.17.0/README.md); [v0.15.0 release](https://github.com/QwenLM/qwen-code/releases/tag/v0.15.0); [auth.md](https://github.com/QwenLM/qwen-code/blob/main/docs/users/configuration/auth.md); secondary coverage: [Decrypt](https://decrypt.co/364501/alibaba-shuts-down-free-tier-qwen-code)
- Packages (Nov 2026): `acp-bridge`, `audio-capture`, `browser-use`, `channels`, `chrome-extension`, `cli`, `core`, `cua-driver` (computer use), `desktop`, `live-host`, `managed-agent-server`, `mobile-mcp`, `mobile-shell`, `node-repl`, `qwen-live`, `sdk-java`, `sdk-python`, `sdk-typescript`, `vscode-ide-companion`, `web-shell`, `web-templates`, and `zed-extension`. That is 22 packages versus 7 in Gemini CLI. — [qwen-code packages](https://github.com/QwenLM/qwen-code/tree/main/packages)
- Core tools now include:
  - `agent` (with `fork-subagent`), `advisor`, `code-mode`, `cron-create/delete/list`, `loop-wakeup`, and `monitor`
  - `team-create/delete`, `team-plan-approval`, `send-message`, `task-create/list/stop/update`, and `request-shutdown`
  - `enter-worktree` / `exit-worktree`, `enterPlanMode` / `exitPlanMode`, `askUserQuestion`, and `todoWrite`
  - `notebook-edit`, `lsp`, `tool-search`, `skill`, `image-gen`, `zoom-image`, `display-image`, and `artifact`
  - `autofix-pr`, `workflow`, `manage-memory`, `search-memory`, and `priorReadEnforcement`
  — [qwen tools dir](https://github.com/QwenLM/qwen-code/tree/main/packages/core/src/tools)
- README capabilities:
  - SubAgents (foreground and background)
  - Agent Teams (experimental): a leader plus teammates sharing a task list and messages
  - Agent Arena (experimental): "run the same task on multiple models in isolated Git worktrees, compare … merge the winner"; added in v0.13.0 (2026-03-23, #1912)
  - Dynamic Workflows (opt-in): "the model writes JavaScript workflows that orchestrate agents"
  - Goals (`/goal` keeps working "until an independent verifier accepts the outcome, within a token budget")
  - Scheduled tasks (`/loop`, cron)
  - Auto-Memory, with `QWEN.md` and `AGENTS.md` loading
  - Skills and Auto-Skills (`/learn`)
  - Voice input, Qwen Live speech-to-speech, and image generation
  - Hooks, MCP, LSP (experimental)
  - Computer and Browser Use
  - Plan mode plus a classifier-driven Auto Mode
  - Sandbox and worktrees
  — [README](https://github.com/QwenLM/qwen-code/blob/main/README.md); [v0.13.0 release](https://github.com/QwenLM/qwen-code/releases/tag/v0.13.0)
- Auto Mode design: "uses an LLM classifier to evaluate each tool call", between Auto-Edit and YOLO. It has three layers:
  1. An acceptEdits fast path for in-workspace edits. Writes to self-modification surfaces (`.qwen/settings*.json`, `QWEN.md`, `AGENTS.md`, `.qwen/hooks/`, `.mcp.json`, …) and persistence surfaces (`.git/`, `.husky/`, `package.json`, `.github/workflows/`, …) still go through the classifier.
  2. A safe-tool allowlist for read-only tools.
  3. The classifier.
  — [auto-mode.md](https://github.com/QwenLM/qwen-code/blob/main/docs/users/features/auto-mode.md)
- Daemon mode: `qwen serve --open` runs a Web Shell plus an HTTP+SSE API at `127.0.0.1:4170`, with multi-workspace support and `qwen daemon start|status|logs|stop`. Warning: "By default, the daemon listens on loopback without bearer authentication; any local process that can reach it can use the full API, including code execution". Use `QWEN_SERVER_TOKEN` with `--require-auth`. — [README](https://github.com/QwenLM/qwen-code/blob/main/README.md)
- Hooks evolution: the hooks extension mechanism arrived in v0.13.0. The experimental flag was removed in v0.14.0 (2026-04-03). v0.15.0 (2026-04-22) added HTTP hooks, function hooks, async hooks, and hooks over ACP. The same release added "managed auto-memory and auto-dream system" (#3087). — [v0.14.0](https://github.com/QwenLM/qwen-code/releases/tag/v0.14.0); [v0.15.0](https://github.com/QwenLM/qwen-code/releases/tag/v0.15.0)
- Other notable Qwen changes:
  - Concurrent task-tool execution (v0.13.0, #2434).
  - System prompt customization in SDK and CLI (v0.13.0).
  - "progressive MCP availability — MCP no longer blocks first input" (v0.16.0, #3994).
  - "use fastModel for Explore subagent" (v0.16.0, #4086).
  - `cache_control` on Anthropic `tool_result` blocks (v0.16.0).
  - "strip thinking blocks from history on model switch" (v0.15.0, #3315).
  — [v0.13.0](https://github.com/QwenLM/qwen-code/releases/tag/v0.13.0); [v0.15.0](https://github.com/QwenLM/qwen-code/releases/tag/v0.15.0); [v0.16.0](https://github.com/QwenLM/qwen-code/releases/tag/v0.16.0)
- Recent releases: v0.26.0 (2026-10-21) and v0.27.0 (2026-11-07), with the latest v0.27.4 on 2026-11-15. Desktop app releases run from desktop-v0.0.4 (2026-06-15) to desktop-v0.27.4, and the TypeScript SDK reached v0.1.34. v0.26/v0.27 highlights are mostly **managed-agent / hosted harness** work: Runtime Broker, Hosted Turn recovery "treats unprovable outcomes as unknown", 8 MiB attachments, and local/SSH workspace references. Other highlights are GitHub channel repo filters and shell `sed` CRLF/Unicode safety. — [GitHub releases API](https://api.github.com/repos/QwenLM/qwen-code/releases); [v0.27.0](https://github.com/QwenLM/qwen-code/releases/tag/v0.27.0); [v0.26.0](https://github.com/QwenLM/qwen-code/releases/tag/v0.26.0)
- Design-doc culture: `docs/design/` holds dated design docs, for example 2026-05-15 async memory recall, 2026-06-12 session shell permission policy, 2026-06-13 file-history snapshot persistence, 2026-06-30 unified reasoning-effort CLI, and 2026-07-11 managed-memory microcompaction. — [qwen-code docs/design](https://github.com/QwenLM/qwen-code/tree/main/docs/design)
- **Qwen Code 1.0 Preview** (separate `v1.0.0-preview` branch): "brings together the agent harness capabilities of Qoder and Qwen Code". New installers are hosted at `qwen-code.oss-accelerate.aliyuncs.com`. Connections include "Qwen Account or Qoder". "To focus on this phase of development, we are temporarily not accepting community pull requests. We expect to open PR contributions after December 2026." — [v1.0.0-preview README](https://github.com/QwenLM/qwen-code/blob/v1.0.0-preview/README.md)
- Harness-stability claim: on SWE-bench Verified, "seven Qwen Code versions scored 76.40%–77.80% on average using the same Qwen 3.7 Max model (500 tasks, three trials per version)", covering versions 0.0.14 through 0.22.0. — [README](https://github.com/QwenLM/qwen-code/blob/main/README.md); [docs/evaluation.md](https://github.com/QwenLM/qwen-code/blob/main/docs/evaluation.md)
- Ecosystem: AionUi, Gemini CLI Desktop (Piebald), qwen-audio-agent over ACP, and "Qwen Code Claw", which lets Claude Code or Codex delegate to Qwen Code via ACP (acpx). — [README](https://github.com/QwenLM/qwen-code/blob/main/README.md)

### Inferences
- Qwen Code's tool and feature names (Agent Teams with `send-message` / `task-*`, `monitor`, cron and `/loop`, `tool-search`, `notebook-edit`, worktree tools, `askUserQuestion`, classifier-based Auto Mode, `/review`, `/batch`, status line, output styles) track Claude Code's feature set closely. In practice it is a multi-provider, Apache-2.0 re-implementation of much of the Claude Code harness on a Gemini-CLI base.
- The SWE-bench chart (flat at roughly 76–78% across versions) suggests harness changes mostly add surface and features rather than raw benchmark gains. Score is dominated by the model.
- Pausing community PRs for 1.0 Preview and merging the commercial Qoder harness signals a shift from community fork toward an Alibaba-controlled product line, a mirror of Google's Antigravity move.

### Gaps
- No primary Qwen blog post on the original Qwen3-Coder launch tuning (for example, the custom tool-call parser and prompt changes for Qwen3-Coder in mid-2025) was fetched in this session.
- I did not determine whether 1.0 Preview remains Apache-2.0 or uses a different license for the Qoder-derived parts.

---

## 8. Other forks/derivatives

### Takeaway
iFlow CLI, from Alibaba's iFlow team, was a notable Gemini-CLI-derived agent offering free Kimi K2 / Qwen3 Coder / DeepSeek access. It **shut down on 2026-04-17**. Other community forks exist (llxprt-code, a multi-provider fork) but are less documented.

### Cited Findings
- iFlow CLI README: "iFlow CLI will be shutting down on April 17, 2026 (UTC+8)." It previously advertised "Free AI Models … including Kimi K2, Qwen3 Coder, DeepSeek v3" via the iFlow open platform. — [iFlow CLI README (jsDelivr mirror)](https://cdn.jsdelivr.net/gh/iflow-ai/iflow-cli@main/README.md)
- Chinese-language coverage describes iFlow CLI as built by modifying Gemini CLI, adding Claude-Code-like features such as todos and init instructions. — [Qbitai](https://www.qbitai.com/2025/10/341545.html); [CSDN/GitCode explainer](https://gitcode.csdn.net/6aa0df9d1a35784c84209144.html)
- A blog analysing Gemini CLI OSS continuity after the Antigravity transition notes the Apache-2.0 code remains reusable, and names Qwen Code (based on v0.8.2) and the multi-provider llxprt-code as forks. — [codenote.net](https://codenote.net/en/posts/gemini-cli-oss-continuity-license-risk-antigravity/)

### Inferences
- Between April and June 2026, three free-tier Gemini-CLI-family offerings ended: iFlow CLI (shut down 2026-04-17), Qwen OAuth free tier (2026-04-15), and Gemini CLI free / consumer access (2026-06-18). The "free agentic CLI" era of 2025 is effectively over.

### Gaps
- llxprt-code's current status and features were not verified from its own repo.

---

## 9. Advantages vs Claude Code, and weaknesses (as of Nov 2026)

### Takeaway
The durable advantages of the Gemini CLI family are:
- **Apache-2.0 source**, which is forkable, auditable, and embeddable
- **multi-provider freedom in forks** (Qwen Code: OpenAI, Anthropic, Gemini, Qwen, local)
- **server-side Google Search grounding** (Gemini CLI only)
- broad **built-in sandbox back-ends** and an admin policy tier
- **open protocols** (ACP, A2A)
- extra surfaces in Qwen Code: daemon, Web UI, desktop, IM channels, Java/Python SDKs

The once-headline advantage, a **free tier with large quotas, no longer holds**: Gemini CLI since 2026-06-18 and Qwen since 2026-04-15. Gemini CLI is also no longer Google's frontier harness.

### Cited Findings
- License: both repos are Apache-2.0 per the GitHub API. — [api: gemini-cli](https://api.github.com/repos/google-gemini/gemini-cli); [api: qwen-code](https://api.github.com/repos/QwenLM/qwen-code)
- Free tier gone or superseded: Gemini free and Pro/Ultra moved to Antigravity CLI on 2026-06-18; Qwen OAuth free tier discontinued 2026-04-15. — [Gemini README](https://github.com/google-gemini/gemini-cli/blob/main/README.md); [Qwen v0.17.0 README news](https://cdn.jsdelivr.net/npm/@qwen-code/qwen-code@0.17.0/README.md)
- Search grounding is server-side via the Gemini API with citations. — [web-search.md](https://github.com/google-gemini/gemini-cli/blob/main/docs/tools/web-search.md)
- Multi-provider support in Qwen Code: OpenAI (Chat and Responses), Anthropic, Gemini/Vertex, Qwen, nine named third-party providers, and custom endpoints, switchable at runtime. — [model-providers.md](https://github.com/QwenLM/qwen-code/blob/main/docs/users/configuration/model-providers.md); [auth.md](https://github.com/QwenLM/qwen-code/blob/main/docs/users/configuration/auth.md)
- Sandbox breadth (Seatbelt, Docker/Podman, Windows native, gVisor, LXC, bubblewrap/seccomp) and a root-owned admin policy directory. — [sandbox.md](https://github.com/google-gemini/gemini-cli/blob/main/docs/cli/sandbox.md); [policy-engine.md](https://github.com/google-gemini/gemini-cli/blob/main/docs/reference/policy-engine.md)
- Open protocol integration: ACP mode (Zed, JetBrains, ACP registry) and A2A remote subagents with OAuth/ADC auth. — [acp-mode.md](https://github.com/google-gemini/gemini-cli/blob/main/docs/cli/acp-mode.md); [remote-agents.md](https://github.com/google-gemini/gemini-cli/blob/main/docs/core/remote-agents.md)
- Qwen's "Agent Arena" (the same task on multiple models in worktrees) depends on multi-provider support. — [README](https://github.com/QwenLM/qwen-code/blob/main/README.md)
- Weaknesses:
  - Gemini CLI's own README says it is "not optimized for Gemini 4+" and should not be used to benchmark Gemini models. — [Gemini README](https://github.com/google-gemini/gemini-cli/blob/main/README.md)
  - Token caching is unavailable on the OAuth / Code Assist path, which is the enterprise path. — [token-caching.md](https://github.com/google-gemini/gemini-cli/blob/main/docs/cli/token-caching.md)
  - Repeated TUI flicker regressions and rollbacks (v0.15 → v0.18 rollback → v0.38 → v0.66). — [changelog index](https://github.com/google-gemini/gemini-cli/blob/main/docs/changelogs/index.md)
  - Qwen's daemon is unauthenticated on loopback by default. — [Qwen README](https://github.com/QwenLM/qwen-code/blob/main/README.md)
  - Qwen 1.0 Preview has paused community PRs until after Dec 2026. — [v1.0.0-preview README](https://github.com/QwenLM/qwen-code/blob/v1.0.0-preview/README.md)
  - Stale or contradictory docs in Gemini CLI (quota page, trusted-folder default). — see Sections 0 and 4

### Inferences
- Against Claude Code specifically, the most defensible late-2026 advantages are structural, not price-based: an open Apache-2.0 codebase that can be forked, self-hosted, and pointed at any model (Qwen Code), Google Search grounding and Google Cloud data extensions (Gemini CLI), and enterprise policy and sandbox controls. Many former differentiators (hooks, subagents, skills, plan mode, worktrees, auto/classifier approvals) have converged with Claude Code's design. In Qwen Code's case this looks like deliberate imitation, judging by tool names.
- Both upstream vendors moved their best harness work toward vendor-controlled products: Google to Antigravity CLI (license not stated) and Alibaba to the Qoder-merged Qwen Code 1.0 with PRs paused. This weakens the "open-source community harness" argument relative to its 2025 framing.

### Gaps
- I collected no primary-source Claude Code facts in this research thread (its license terms, current hooks and agent features, pricing). The report writer should take Claude Code specifics from the Claude Code research notes, not from here.
- No independent, recent (H2 2026) practitioner benchmark comparing Gemini CLI, Qwen Code, and Claude Code harnesses on the same model was found.
