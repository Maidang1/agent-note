# Open-source autonomous/platform coding agents: OpenHands, SWE-agent / mini-swe-agent, Goose, Aider (state as of Nov 2026)

Research date: 2026-11-16. Sources were fetched during this session unless marked "[not re-fetched]". Those marked items come from well-known primary URLs (papers and docs) that I did not re-open this session. The report writer should treat them as lower-confidence.

---

## OpenHands: architecture (event stream, runtime, CodeAct, skills, condenser), V1 SDK refactor, product surfaces, benchmarks

### Takeaway
OpenHands has moved from a monolithic, Docker-coupled research platform (V0) to a layered, event-sourced SDK (V1: `openhands.sdk` / `tools` / `workspace` / `agent_server`). The SDK paper was published Nov 2025 and accepted at MLSys 2026. On top of it sits a new product layer, **Agent Canvas** (Jun 2026). Agent Canvas is a self-hostable control plane that runs OpenHands or third-party agents (Claude Code, Codex, Gemini CLI) over ACP, and it centres on scheduled and event-driven **Automations**. The project's focus has shifted from "best single coding agent" to "agent-agnostic infrastructure for running fleets of agents."

### Cited Findings
**V1 SDK paper (primary source)**
- Paper: "The OpenHands Software Agent SDK: A Composable and Extensible Foundation for Production Agents". Authors: Xingyao Wang, Simon Rosenberg, Juan Michelini, Calvin Smith, Hoang Tran, Engel Nyst, Rohit Malhotra, Xuhui Zhou, Valerie Chen, Robert Brennan, Graham Neubig. arXiv:2511.03690, v1 submitted 5 Nov 2025, v2 22 Apr 2026, accepted at MLSys 2026. — [arXiv abs](https://arxiv.org/abs/2511.03690)
- Stated design goals: (a) flexibility: a few lines for the default agent, extensible with custom tools and memory; (b) security and reliability: local-to-remote execution portability and integrated REST/WebSocket services; (c) human interaction: VSCode, VNC, browser, CLI and API interfaces. — [arXiv abs](https://arxiv.org/abs/2511.03690)
- **Why V1 (V0 problems):** V0 assumed every tool call ran in a sandboxed Docker container. Agent and sandbox were separate processes whose states could diverge, which corrupted sessions. Local execution needed duplicated MCP and tool implementations plus special-case bypasses. Configuration sprawled to 140+ fields, 15 classes and 2.8K lines of config code. A single monorepo mixed the agent core with applications and benchmark dependencies, so deployments were heavy and fragile. — [arXiv HTML](https://arxiv.org/html/2511.03690)
- **Four packages:** `openhands.sdk` holds the core abstractions (Agent, Conversation, LLM, Tool, MCP) and the event system. `openhands.tools` holds concrete tools. `openhands.workspace` holds execution environments (Docker, hosted API). `openhands.agent_server` is a REST/WebSocket server for remote execution. — [arXiv HTML](https://arxiv.org/html/2511.03690)
- **Event sourcing:** Agents, tools and LLMs are immutable Pydantic models validated at construction. `ConversationState` is the only mutable component: mutable metadata (agent_status, stats) plus an append-only event log. Persistence writes `base_state.json` on change and one JSON file per event, and resume works by replaying events. Measured overhead: median persist latency 0.20 ms per event, median full replay 4.1 ms. — [arXiv HTML](https://arxiv.org/html/2511.03690)
  - Internal inconsistency in the paper: the text says crash recovery takes "<20 ms", but Table 3 shows 32.1 ms at 358 events. — [arXiv HTML](https://arxiv.org/html/2511.03690)
- **Workspace abstraction:** `LocalWorkspace` runs in-process on the host filesystem and shell. `RemoteWorkspace` has the same interface but delegates over HTTP to an Agent Server, with `DockerWorkspace` and `APIRemoteWorkspace` as concrete variants. A factory returns a local workspace when given only `working_dir` and a remote one when given a host, so agent code does not change. — [arXiv HTML](https://arxiv.org/html/2511.03690)
- **Condenser:** `LLMSummarizingCondenser` is the default and reportedly cuts API cost by up to 2×. — [arXiv HTML](https://arxiv.org/html/2511.03690)
- **Skills (formerly "microagents"):** Loaded from markdown in `.openhands/skills/`, `.cursorrules` or `agents.md`. A skill is either always-on or keyword-triggered. — [arXiv HTML](https://arxiv.org/html/2511.03690)
- **Security:** A `SecurityAnalyzer` rates each action low, medium, high or unknown risk. The `ConfirmRisky` policy blocks actions above a threshold (default: high) and enters `WAITING_FOR_CONFIRMATION`. — [arXiv HTML](https://arxiv.org/html/2511.03690)
- **Multi-LLM:** `RouterLLM.select_llm()` picks a model per request. LiteLLM gives access to 100+ providers. MCP tools are first-class SDK tools, with their JSON Schema converted to Action models. — [arXiv HTML](https://arxiv.org/html/2511.03690)
- **Benchmarks (best SDK result per category):**

  | Benchmark | SDK result | Published SOTA |
  |---|---|---|
  | SWE-Bench Verified | 76.6% | 79.2% |
  | Commit0 | 56.2% | 12.5% |
  | SWE-Bench Multimodal | 44.1% | none published |
  | SWT-Bench Verified | 78.8% | 84.0% |
  | GAIA test | 80.0% | 74.6% |

  - With Claude Sonnet 4.5, SWE-Bench Verified rose from 64.6% (V0) to 72.8% (V1). With Sonnet 4, both versions scored 68.0%.
  - Internal inconsistency: the text claims GPT-5.4 reached 62.5% on greenfield work, but the table's best is 56.2%.
  - [arXiv HTML](https://arxiv.org/html/2511.03690)
- **Production reliability (15-day rollout):** System-attributable errors fell from 78.0 to 30.0 per 1k conversations, a 61% drop. V0 infrastructure errors were 69.8 per 1k; V1 had 0.0. — [arXiv HTML](https://arxiv.org/html/2511.03690)
- **SDK comparison table (paper's own claims):** OpenHands is the only SDK marked fully supporting native remote sandboxed execution, LLM-based security analysis and built-in academic benchmark evaluation.
  - The Claude Agent SDK is marked as lacking model-agnostic (100+ LLM) support and a security analyzer. It is credited with context files, skills and condensation.
  - [arXiv HTML](https://arxiv.org/html/2511.03690)

**Product evolution 2026**
- **Agent Canvas** was introduced on 16 Jun 2026 as "the new interface for OpenHands" and its main interface going forward.
  - It is a self-hostable frontend that connects to agent backends: laptop, VM, Docker, Kubernetes, enterprise VPC, OpenHands Cloud/Enterprise, Modal.
  - Its headline feature is **Automations**: workflows that run on a schedule or on Slack, GitHub or Linear events, such as PR review, issue triage and dependency checks.
  - It added **LLM Profiles**, which switch models mid-conversation or put cheaper models on background automations.
  - Stated motivation: most agent work is still "manual, one-off sessions", and the goal is to run recurring engineering workflows.
  - [OpenHands blog, Introducing Agent Canvas](https://www.openhands.dev/blog/introducing-agent-canvas)
- **ACP / third-party agents (18 Jun 2026):** Agent Canvas and the SDK's `ACPAgent` can drive Claude Code, Codex, Gemini CLI and other ACP agents. The ACP server owns its own LLM calls and tools; the SDK only relays messages.
  - On the OpenHands Index "alternative agents" leaderboard (blog's characterisation, no exact numbers): with Anthropic models, OpenHands was more accurate and cheaper than Claude Code at API pricing. With OpenAI models, OpenHands beat Codex at somewhat higher cost. With Gemini, Gemini CLI somewhat beat OpenHands at much higher cost.
  - [OpenHands blog, ACP](https://www.openhands.dev/blog/use-any-coding-agent-in-openhands-with-acp)
- **Repository and ownership:** The repo is now under the `OpenHands` GitHub org (≈93.6k stars, 12.5k forks, MIT). The README positions it as "OpenHands Agent Canvas", installable via npm (`@openhands/agent-canvas`), Docker or from source.
  - It is split across four repos: OpenHands/OpenHands, software-agent-sdk, typescript-client and automation.
  - Integrations named: Slack, GitHub, Linear, Notion, Datadog. A `helm/agent-canvas` directory exists.
  - [GitHub README](https://github.com/OpenHands/OpenHands)
- The desktop app was renamed "OpenHands Agent Canvas" in v1.11.0. "Canvas Extensions" were renamed "Apps" in v1.17.0. — [docs.openhands.dev release notes, via search](https://docs.openhands.dev/openhands/usage/agent-canvas/release-notes/v1.17.0)
- **Release cadence:** v1.32.0 through v1.40.0 shipped between 23 Oct and 12 Nov 2026, roughly one release every 2–3 days. Highlights:
  - per-conversation Docker runtime (v1.34, 27 Oct)
  - Automations: service accounts, webhooks, Bitbucket Data Center / Azure DevOps (v1.36)
  - Cloud Stop button interrupts the agent rather than pausing the sandbox (v1.38)
  - stop-hook feedback kept out of chat (v1.39)
  - agent-server bumped to 1.62.0
  - supply-chain policy: third-party dependencies must be ≥7 days old (v1.32)
  - [GitHub releases](https://github.com/All-Hands-AI/OpenHands/releases)
- [not re-fetched] CodeAct ("Executable Code Actions Elicit Better LLM Agents", Wang et al., arXiv 2402.01030, ICML 2024) is the origin of OpenHands' "code as action" approach: the agent emits executable Python or bash instead of JSON tool calls. — [arXiv](https://arxiv.org/abs/2402.01030)
- [not re-fetched] The original OpenHands platform paper (arXiv 2407.16741, ICLR 2025) describes the event-stream architecture and the Docker sandbox runtime. — [arXiv](https://arxiv.org/abs/2407.16741)

### Inferences
- V1's core motivation is reliability and deployability, not model quality. The paper's own evidence is error-rate reduction, and infrastructure errors went to zero.
- Event sourcing gives cheap resume, replay and audit, plus the same code path locally and remotely. This is what makes Automations and Cloud-scale parallel sessions feasible.
- Agent Canvas plus ACP turns OpenHands into a harness-agnostic orchestration layer that can run Claude Code inside its sandboxes. OpenHands is positioning itself as complementary to Claude Code as much as competing with it.
- Moving "microagents" to "skills" and supporting `agents.md` lines up with the cross-vendor convergence on AGENTS.md and Agent Skills.

### Gaps
- No primary source fetched on the current OpenHands CLI (V1 CLI, its TUI, or whether ACP serves IDEs).
- No exact current OpenHands Index numbers.
- No primary source on the GitHub/Slack resolver internals beyond the Automations descriptions.
- No source fetched on the exact date of the All-Hands-AI to OpenHands org rename.

---

## SWE-agent and mini-swe-agent: ACI design, bash-only philosophy, research and RL use

### Takeaway
SWE-agent (NeurIPS 2024) showed that a purpose-built Agent-Computer Interface helped GPT-4-era models substantially: 18.0% vs 11.0% for shell-only on SWE-bench Lite. Its sibling mini-swe-agent (the same Princeton/Stanford team) shows that with 2025–2026 frontier models, a roughly 100-line, bash-only agent with no tool-calling reaches >74% on SWE-bench Verified. The value of elaborate tools has shrunk as models improved. Mini is now the de facto neutral scaffold for comparing models and for RL and fine-tuning.

### Cited Findings
- **SWE-agent paper:** Yang, Jimenez, Wettig, Lieret, Yao, Narasimhan, Press. arXiv 2405.15793, v1 May 2024, v3 Nov 2024. It reported 12.5% pass@1 on SWE-bench and 87.7% on HumanEvalFix, then SOTA. — [arXiv abs](https://arxiv.org/abs/2405.15793)
- **Four ACI principles:**
  1. Simplicity: "Simple commands with a few options and concise documentation are easier for agents to use."
  2. Compactness and efficiency: consolidate common operations.
  3. Informative but concise feedback.
  4. Guardrails: "Guardrails mitigate error propagation and hasten recovery."
  - [arXiv HTML v3](https://arxiv.org/html/2405.15793v3)
- **Custom tools:**
  - File viewer: `open`, `goto`, `scroll_up` and `scroll_down`, showing at most a 100-line window.
  - Search: `search_file`, `search_dir` and `find_file`, capped at 50 results, with a prompt to refine the query beyond that.
  - Editing: `edit n:m`, with a flake8 linter that rejects syntax-breaking edits.
  - Also `create` and `submit`.
  - Context management: observations older than the last 5 are collapsed to one line.
  - [arXiv HTML v3](https://arxiv.org/html/2405.15793v3)
- **Ablations (SWE-bench Lite, GPT-4 Turbo), all versus the full 18.0%:**

  | Ablation | % resolved |
  |---|---|
  | Shell-only | 11.0 |
  | Edit without linting | 15.0 |
  | No edit command | 10.3 |
  | Iterative search | 12.0 |
  | No search | 15.7 |
  | 30-line window | 14.3 |
  | Full-file viewer | 12.7 |
  | Full history (no observation collapsing) | 15.0 |

  [arXiv HTML v3](https://arxiv.org/html/2405.15793v3)
- **mini-swe-agent design:**
  - The agent class is about 100 lines of Python.
  - Bash is the only tool, and it does **not** use the LM's tool-calling API, so it works with almost any model.
  - Each action is an independent `subprocess.run` with no persistent shell, which the project says makes sandboxing and scaling trivial (swap in `docker exec`).
  - History is linear, so trajectory equals prompt, which helps debugging and fine-tuning.
  - [GitHub README](https://github.com/SWE-agent/mini-swe-agent)
- **Results:** Scores ">74% on SWE-bench Verified". A news item notes "Gemini 3 Pro reaches 74% on SWE-bench verified with mini-swe-agent". The project claims it "beats Claude Code and Codex on DeepSWE" and "starts much faster than Claude Code". — [mini-swe-agent docs](https://mini-swe-agent.com/latest/); [GitHub](https://github.com/SWE-agent/mini-swe-agent)
- **Version 2:** The current release is mini-swe-agent **v2**, with a migration guide and v1 kept on a branch. It supports `/completion` and `/response` endpoints and interleaved thinking. No release date was found. — [docs](https://mini-swe-agent.com/latest/)
- **Research and RL positioning:**
  - It is recommended for teams "doing FT or RL" that don't want to overfit to one scaffold.
  - Listed users: Meta, NVIDIA, Essential AI, IBM, Nebius, Anyscale, Princeton, Stanford.
  - It powers the "SWE-bench (bash only)" leaderboard that compares LMs under one scaffold, and Ramp's SWE-bench runs.
  - A related research blog post: "Randomly switching between GPT-5 and Sonnet 4 boosts performance" (Aug).
  - The new ProgramBench benchmark is promoted.
  - About 9.7k stars.
  - [GitHub](https://github.com/SWE-agent/mini-swe-agent); [docs](https://mini-swe-agent.com/latest/)
- The project recommends mini as the default, and full SWE-agent for experimenting with tool sets or history processors. — [GitHub](https://github.com/SWE-agent/mini-swe-agent)

### Inferences
- **Tool-design lesson:** ACI scaffolding (windowed viewer, lint guardrails, observation collapsing) was worth about +64% relative for 2024 models. By 2025–2026, frontier models trained heavily on shell use reach 74%+ with bash alone. Scaffold complexity now matters less than model capability, and simple scaffolds are better for apples-to-apples model evaluation.
- Linear history plus stateless `subprocess` calls make trajectories directly usable as SFT or RL data and make parallel sandboxed rollouts trivial. This is why labs adopt mini for training.
- The lessons that survive are the ACI principles themselves (concise feedback, guardrails, bounded outputs), now embedded in tool design across Claude Code, OpenHands and goose.

### Gaps
- mini-swe-agent v2 release date and full changelog not fetched.
- Current top entries of the bash-only leaderboard not retrieved.
- SWE-smith and SWE-agent 1.x recent changes (2025–2026) not fetched.

---

## Goose: Rust core, MCP extensions, recipes, subagents, multi-model, AAIF donation

### Takeaway
Goose is a local-first agent framework from Block: a Rust core (`crates/goose`), a CLI, an ACP server and an Electron desktop app. Every capability is an MCP extension, and reusable workflows are YAML recipes. Block donated it to the Linux Foundation's Agentic AI Foundation (announced 9 Dec 2025) alongside Anthropic's MCP and OpenAI's AGENTS.md. The repo now lives at `aaif-goose/goose` and ships about weekly. Recent releases (Oct–Nov 2026) rewrote the agent loop into a state machine, hardened subagents and context compaction, and added many model providers.

### Cited Findings
- **AAIF announcement (9 Dec 2025):** The Linux Foundation formed the Agentic AI Foundation as a "neutral, open foundation". The founding projects were MCP (Anthropic), goose (Block) and AGENTS.md (OpenAI).
  - Goose is described as an "open source, local-first AI agent framework" combining LMs, extensible tools and standardized MCP-based integration.
  - Platinum members: AWS, Anthropic, Block, Bloomberg, Cloudflare, Google, Microsoft, OpenAI.
  - Block's Manik Surtani said contributing goose "ensures that agentic AI remains shaped by the community and driven by merit."
  - [Linux Foundation press release](https://www.linuxfoundation.org/press/linux-foundation-announces-the-formation-of-the-agentic-ai-foundation)
- AGENTS.md was released by OpenAI in Aug 2025 and adopted by 60,000+ OSS projects (secondary). — [SD Times](https://sdtimes.com/ai/linux-foundation-forms-agentic-ai-foundation-to-be-new-home-for-mcp-goose-and-agents-md/); [WorkOS](https://workos.com/blog/the-linux-foundation-launches-the-aaif)
- **Repo move:** The releases page now shows the repo at `aaif-goose/goose`. — [GitHub releases](https://github.com/block/goose/releases)
- **Architecture (from sample codebase paths in the docs):** `crates/goose/src/agents/` for agent orchestration and tool execution, `crates/goose-cli/`, `crates/goose/src/acp/` for an ACP server over HTTP/WebSocket, and `ui/desktop/` (Electron + TypeScript/React). — [goose docs, subagents](https://goose-docs.ai/docs/guides/context-engineering/subagents)
- **Extensions = MCP:** Extensions are based on MCP. Built-ins include Extension Manager and Summon. — [goose docs, using extensions](https://goose-docs.ai/docs/getting-started/using-extensions); [Summon](https://goose-docs.ai/docs/mcp/summon-mcp)
- **Recipes:** YAML files packaging instructions, extensions, parameters and prompts into shareable configurations. `sub_recipes` compose them. The CLI accepts `.yaml`, not `.yml`. — [Recipe reference](https://goose-docs.ai/docs/guides/recipes/recipe-reference)
- **Subagents:**
  - Temporary isolated instances spawned through the `delegate` tool of the `summon` extension.
  - They run only in autonomous mode and are disabled in manual, smart-approval and chat-only modes.
  - They run sequentially or in parallel, with a default limit of 5 concurrent subagents and a 5-minute timeout.
  - They inherit the parent's extensions by default.
  - Turn-limit precedence: `delegate` `max_turns`, then the child recipe's settings, then `GOOSE_SUBAGENT_MAX_TURNS`, then `GOOSE_MAX_TURNS`, then the default of 1000.
  - Subagents can use a different model or provider via `GOOSE_SUBAGENT_MODEL` / `GOOSE_SUBAGENT_PROVIDER`.
  - Subagents may not spawn subagents, modify extensions or edit schedules.
  - External agents such as Codex CLI can be attached as stdio MCP servers.
  - [goose docs, subagents](https://goose-docs.ai/docs/guides/context-engineering/subagents)
- **Recent releases (2026), highlights:**
  - **v1.53.0 (2 Oct):**
    - MCP Apps picture-in-picture window.
    - Live models.dev metadata.
    - Lean ACP-only binary.
    - Opus 5.5 and GPT-6 support.
    - GDK agent loop runs on wasm32.
    - MCP streamable-HTTP redirects hardened against SSRF.
    - MCP sampling code removed.
  - **v1.54.0 (8 Oct):**
    - Extension operations run through leases.
    - Foreground subagents moved into the state-machine loop.
    - HTML session export.
    - Nostr session sharing removed.
  - **v1.55.0 (16 Oct):**
    - W3C trace-context propagation from ACP prompts to MCP tool calls.
    - 225k-token default cap on auto-compaction.
    - Subagents inherit the parent's hooks, mode and approvals.
    - Background subagents and the orchestrator removed.
    - Legacy agent loop deleted.
  - **v1.56.0 (23 Oct):**
    - Automatic thinking levels.
    - Resume failed or cancelled subagents.
    - `GOOSE_MAX_CONCURRENT_SUBAGENTS`.
    - Boa JS runtime replaces PCTX "code mode".
    - Provider-safe MCP tool names.
    - Skills discovery moved into the GDK.
  - **v1.58.0 (9 Nov):**
    - Opt-in context-relevance operation.
    - Context window report and viewer.
    - New providers: AIHubMix, RouterPlex, Lemonade.
    - Agent and AgentManager replaced by one StateMachineServices per process.
    - ACP client-delegated developer tools removed.
  - **v1.59.0 (10 Nov):**
    - Minimal deferred MCP tools.
    - Live voice.
    - ACP session filtering.
    - Stop, approval and tool hooks.
    - Resuming completed subagent delegates.
  - **v1.59.2 (16 Nov).**
  - [GitHub releases](https://github.com/block/goose/releases)

### Inferences
- **"Everything is an MCP server":** Goose has no proprietary plugin API, so any MCP server, including other agents such as Codex, is a goose capability. The AAIF placement makes goose the natural open reference *host* for MCP and AGENTS.md. Note that the LF release does not literally call it a "reference implementation".
- Foundation governance implies vendor neutrality, multi-company contribution and long-term stewardship independent of Block's priorities. It also makes goose a hedge for enterprises wary of single-vendor agents.
- The Oct–Nov 2026 rework targets reliability and composability:
  - a state-machine loop that compiles to wasm
  - extension leases
  - subagent resume and inheritance
  - "code mode" (a JS runtime that executes tool calls as code, a CodeAct-like idea)
  - deferred MCP tools and context reports to tame context bloat from many MCP tools
  - tracing across ACP and MCP for observability
- Multi-model is first-class: many providers, a separate subagent model, and Databricks, Gemini and OpenAI fixes in every release.

### Gaps
- No primary source fetched on the exact date the repo moved from `block/goose` to `aaif-goose/goose`.
- No primary source on goose's lead/worker model feature or its "code mode" design rationale.
- No published SWE-bench numbers for goose were found.

---

## Aider: repo map, edit formats, architect/editor, git-native loop, polyglot leaderboard, development pace

### Takeaway
Aider pioneered several now-standard ideas: a ranked repo map built with tree-sitter and graph ranking, plain-text edit formats chosen per model, architect/editor two-model splitting, git auto-commit as the undo/audit layer, and a widely cited polyglot benchmark. Mainline development, however, has slowed to near-maintenance:
- The last feature release was v0.86.0 (9 Aug 2025).
- The only release since is the v0.86.2 patch (12 Feb 2026).
- The leaderboard was last updated 20 Nov 2025.

Community energy has partly moved to the fork `aider-ce`, renamed `cecli`.

### Cited Findings
- **Repo map:**
  - A "concise map of your whole git repository" listing key classes and functions with signatures.
  - It is ranked by a graph algorithm "computed on a graph where each source file is a node and edges connect files which have dependencies".
  - Only the most relevant portions are sent. The budget is `--map-tokens`, default 1k tokens, and it resizes dynamically, for example growing when no files are in the chat.
  - [aider docs, repomap](https://aider.chat/docs/repomap.html)
- **Tree-sitter:** v0.77.0 adopted a tree-sitter language pack, adding about 130 languages for linting and about 20 for repo maps. Later releases added Scala (v0.80), MATLAB and Clojure (v0.85) repo maps. — [aider HISTORY](https://aider.chat/HISTORY.html)
  - [not re-fetched] The graph ranking is PageRank, per the 2023 blog [aider.chat/2023/10/22/repomap.html](https://aider.chat/2023/10/22/repomap.html).
- **Architect/editor mode (26 Sep 2024):** The architect model describes the solution and the editor model turns it into file edits.
  - Motivation: o1 models reason well but produce badly formatted edits.
  - Results: o1-preview + DeepSeek or o1-mini scored 85.0% (whole format). o1-preview + Claude 3.5 Sonnet scored 82.7%. Sonnet self-paired rose from 77.4% to 80.5%, and GPT-4o from 71.4% to 75.2%.
  - [aider blog](https://aider.chat/2024/09/26/architect.html)
- **Edit formats:** v0.82.0 added a `patch` format. GPT-5 was forced to `diff` (v0.85.5). — [aider HISTORY](https://aider.chat/HISTORY.html)
  - [not re-fetched] Formats include whole, diff (search/replace), diff-fenced (for Gemini), udiff and editor-diff/editor-whole. — [aider docs, edit formats](https://aider.chat/docs/more/edit-formats.html)
- **Polyglot leaderboard:** 225 hard Exercism exercises in C++, Go, Java, JS, Python and Rust. Last updated 20 Nov 2025. — [aider leaderboards](https://aider.chat/docs/leaderboards/)

  | Model | Score | Cost | Format |
  |---|---|---|---|
  | gpt-5 (high) | 88.0% | $29.08 | diff |
  | gpt-5 (medium) | 86.7% | | |
  | o3-pro (high) | 84.9% | $146.32 | |
  | gemini-2.5-pro-preview-06-05 (32k think) | 83.1% | | diff-fenced |
  | o3 (high) + gpt-4.1 | 78.2% | | architect |
- **Release cadence (PyPI):**
  - 52 releases in 2025, many weekly from Jan–May.
  - Then 0.85.0 (27 Jun), 0.85.2 (15 Jul), 0.86.0 (9 Aug), 0.86.1 (13 Aug 2025).
  - Then only **0.86.2 (12 Feb 2026)**, the latest.
  - [PyPI](https://pypi.org/project/aider-chat/#history)
- The main branch has unreleased support for Claude 4.5/4.6, Gemini 3 preview and GPT-5.1–5.4, plus an `/ok` shortcut. "Aider wrote 62%" of that code; aider self-reports this per release (e.g., 88% for v0.86.0, 92% for v0.82.0). — [aider HISTORY](https://aider.chat/HISTORY.html)
- **Third-party assessment (June 2026):** Aider is "now in maintenance mode".
  - The most recent commit noted is 22 May 2026, adding Claude model names.
  - About 46k stars, a community "large but cooling".
  - Mindshare is shifting to Claude Code, Codex CLI and OpenCode.
  - Aider lacks subagents and background tasks.
  - [rywalker.com research](https://rywalker.com/research/aider) (secondary, single source)
- **Community fork:** `aider-ce` (renamed `cecli` / `cecli-dev` on PyPI) is a "community-driven fork" whose roadmap includes an async main-loop refactor and a fuller TUI. — [PyPI aider-ce](https://pypi.org/project/aider-ce/0.96.8/)

### Inferences
- Aider's design is "human-in-the-loop pair programmer": the user adds files and the model edits them, with git commits as checkpoints. This is not autonomous exploration, so it never needed sandboxing or subagents. That explains why it lost relative ground once agentic tool-use loops (Claude Code, Codex) became the norm in 2025.
- Its enduring contributions are:
  - The repo map: static, cheap, deterministic context without the agent spending turns on `grep`.
  - Edit-format research: models differ in which diff syntax they produce reliably, so the format is a per-model knob.
  - Architect/editor splitting: a reasoning model plans, a cheap model edits.
  - The polyglot benchmark, which became a standard model-release metric in 2025.
- The leaderboard freeze in Nov 2025 means it no longer tracks 2026 models, which reduces aider's role as an evaluation hub.

### Gaps
- No official statement from Paul Gauthier about project status was found.
- Lint/test loop details (`--lint-cmd`, `--test-cmd`, `--auto-test`) and the auto-commit default were not re-fetched this session. They are documented at aider.chat/docs (git, lint-test) [not re-fetched].
- The cecli fork's activity level and maintainers are unverified.

---

## Recent changes 2025–2026 and their motivation (cross-agent summary)

### Takeaway
All four projects moved the same way: from single-session coding assistants toward reliable, composable infrastructure. The exception is aider, which mostly stood still. OpenHands rebuilt around an event-sourced SDK and then an automation control plane. Goose moved to neutral foundation governance and rewrote its loop as a state machine. mini-swe-agent became the minimal standard scaffold for evaluation and RL.

### Cited Findings
- **OpenHands:**
  - Nov 2025: V1 SDK (reliability, local/remote portability, config simplification). — [arXiv HTML](https://arxiv.org/html/2511.03690)
  - Jun 2026: Agent Canvas and Automations (recurring, event-triggered agent work) and ACP third-party agents (harness neutrality). — [Agent Canvas blog](https://www.openhands.dev/blog/introducing-agent-canvas); [ACP blog](https://www.openhands.dev/blog/use-any-coding-agent-in-openhands-with-acp)
  - Oct–Nov 2026: per-conversation Docker runtime, automation webhooks and service accounts, a supply-chain 7-day dependency policy. — [releases](https://github.com/All-Hands-AI/OpenHands/releases)
- **Goose:**
  - Dec 2025: AAIF donation (neutral governance). — [LF](https://www.linuxfoundation.org/press/linux-foundation-announces-the-formation-of-the-agentic-ai-foundation)
  - Oct–Nov 2026: state-machine loop, wasm agent loop, subagent resume and inheritance, compaction cap, deferred MCP tools, tracing, SSRF hardening. — [releases](https://github.com/block/goose/releases)
- **mini-swe-agent:** v2 (endpoint and interleaved-thinking support), a bash-only leaderboard, adoption by labs for RL and fine-tuning. — [GitHub](https://github.com/SWE-agent/mini-swe-agent)
- **Aider:** 2025 work was mostly model support (GPT-5 reasoning_effort, Gemini 2.5 thinking tokens, Grok-4), a tree-sitter language pack and a patch format. There have been no feature releases since Aug 2025. — [HISTORY](https://aider.chat/HISTORY.html); [PyPI](https://pypi.org/project/aider-chat/#history)

### Inferences
- The motivating pressure in 2026 is operational: running many agents unattended (automations, CI, Slack) safely and reproducibly. Raw SWE-bench gains have saturated in the mid-70s for most scaffolds.
- Context management (condensers, compaction caps, deferred tools, context reports) is a shared 2026 theme, driven by MCP tool proliferation and long-running sessions.

### Gaps
- No unified, dated SWE-bench Verified leaderboard snapshot for Nov 2026 was fetched.

---

## Cross-cutting design lessons

### Takeaway
Five lessons emerge:
1. Tools vs bash: elaborate ACIs helped weak models, but strong models do nearly as well with bash only.
2. Code-as-action: CodeAct, and goose's JS "code mode", compress multi-step tool use.
3. Sandbox-first: OpenHands and mini make isolation the default execution substrate.
4. Event sourcing: OpenHands V1 gives replay, resume and audit cheaply.
5. Benchmark-driven design: SWE-agent ablations, aider's edit-format and architect experiments, and OpenHands' multi-benchmark evaluation.

### Cited Findings
- ACI ablation: 18.0% full vs 11.0% shell-only (GPT-4 Turbo, SWE-bench Lite, 2024). — [SWE-agent HTML](https://arxiv.org/html/2405.15793v3)
- Bash-only mini: >74% SWE-bench Verified (2025–2026 models). — [mini-swe-agent](https://github.com/SWE-agent/mini-swe-agent)
- Stateless `subprocess.run` per action makes sandboxing and scaling trivial, and linear history aids fine-tuning. — [mini-swe-agent](https://github.com/SWE-agent/mini-swe-agent)
- Event sourcing costs 0.20 ms per event and 4.1 ms median replay. Agent/sandbox state divergence was a key V0 failure. — [OpenHands SDK HTML](https://arxiv.org/html/2511.03690)
- Same SDK code runs local or remote via the Workspace factory. — [OpenHands SDK HTML](https://arxiv.org/html/2511.03690)
- Goose replaced its "PCTX code mode" with a Boa JS runtime (v1.56.0), i.e. tools invoked from code. — [goose releases](https://github.com/block/goose/releases)
- Aider: a two-model architect/editor split boosts both reasoning and formatting. — [aider architect](https://aider.chat/2024/09/26/architect.html)

### Inferences
- ACI principles (bounded outputs, guardrails, concise feedback) remain valid even when the "tool" is bash. The improvement now comes from model training rather than scaffold engineering.
- Stateless, sandboxed, linear-history scaffolds are what make massive parallel rollouts possible. That is the shared substrate of RL-for-SWE (mini, OpenHands remote runtime) and of fleet automation.

### Gaps
- No controlled 2026 study directly comparing CodeAct vs JSON tool-calling on frontier models was found.

---

## Advantages vs Claude Code, and weaknesses

### Takeaway
The open agents' advantages over Claude Code are model-agnosticism, self-hosting and open governance, sandbox-by-default remote execution, research reproducibility and transparency, and native fleet and automation orchestration. Aider adds static repo-map context. Their weaknesses are a smaller first-party model-harness co-optimization, uneven polish and pace (aider has stalled), and more operational burden.

### Cited Findings
- **Model-agnostic:**
  - OpenHands supports 100+ providers via LiteLLM plus RouterLLM. It flags the Claude Agent SDK as not model-agnostic. — [arXiv HTML](https://arxiv.org/html/2511.03690)
  - Goose ships new providers each release and supports a per-subagent model. — [goose releases](https://github.com/block/goose/releases); [subagents](https://goose-docs.ai/docs/guides/context-engineering/subagents)
  - Mini avoids tool-calling APIs, so it works with "almost any model". — [mini](https://github.com/SWE-agent/mini-swe-agent)
- **Sandbox-first and scalable:**
  - OpenHands offers Docker, remote API and Kubernetes workspaces, per-conversation Docker runtimes, and Agent Canvas backends across laptop, VM, K8s and VPC. — [arXiv HTML](https://arxiv.org/html/2511.03690); [Agent Canvas](https://www.openhands.dev/blog/introducing-agent-canvas); [releases](https://github.com/All-Hands-AI/OpenHands/releases)
- **Can host Claude Code itself:** OpenHands runs Claude Code via ACP. It claims OpenHands beat Claude Code on accuracy and cost with Anthropic models on its Index (vendor claim, no numbers given). — [ACP blog](https://www.openhands.dev/blog/use-any-coding-agent-in-openhands-with-acp)
- **Research reproducibility:** mini is used by Meta, NVIDIA, IBM and others for RL and fine-tuning, and it claims to beat Claude Code on DeepSWE. — [mini](https://github.com/SWE-agent/mini-swe-agent)
- **Governance:** Goose is under the LF AAIF, so it is vendor-neutral. — [LF](https://www.linuxfoundation.org/press/linux-foundation-announces-the-formation-of-the-agentic-ai-foundation)
- **Aider repo map:** gives deterministic, ranked whole-repo context in about 1k tokens. — [aider repomap](https://aider.chat/docs/repomap.html)
- **Weakness, Aider:** maintenance mode, lacks subagents and background tasks, mindshare moving to Claude Code, Codex and OpenCode. — [rywalker](https://rywalker.com/research/aider)
- **Weakness, OpenHands:** in the SDK paper's own table, the SDK trails published SOTA on SWE-Bench Verified (76.6 vs 79.2) and SWT-Bench (78.8 vs 84.0). — [arXiv HTML](https://arxiv.org/html/2511.03690)
- **Weakness, Gemini:** on the OpenHands Index, Gemini CLI somewhat outperformed OpenHands with Gemini models, though at significantly higher cost. — [ACP blog](https://www.openhands.dev/blog/use-any-coding-agent-in-openhands-with-acp)

### Inferences
- Claude Code's main edge is tight co-design with Anthropic models and a fast feature cadence (subagents, hooks, skills). The open agents copied these features quickly: goose has hooks, subagents and skills, and OpenHands has skills, hooks and condensers.
- The open agents' structural edges are deployment (self-hosted, sandboxed, multi-tenant fleets), model choice and cost routing, and auditability (event logs, linear trajectories).
- The ACP trend means harness lock-in is weakening. Orchestration layers (Agent Canvas, goose ACP) can wrap Claude Code, so "vs Claude Code" increasingly becomes "with Claude Code inside a sandbox".

### Gaps
- No independent (non-vendor) head-to-head benchmark of these agents vs Claude Code on the same model in 2026 was found.
- OpenHands Index figures were not retrieved.
