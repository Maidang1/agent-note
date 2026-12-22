# Niche / Lesser-Known Coding Agents: Factory Droid, Prime Agent (prime-agent), DeepSeek Harness (dsh) — as of 2026-11-16

Scope note: the coordinator later narrowed the scope. "prime-agent" is confirmed as https://github.com/PrimeIntellect-ai/prime-agent, and "deepseek-harness" was added as a priority item. Both take priority over the optional extra niche agents (Trae Agent, Plandex, Refact, and so on). Those extras were **not researched**; see the Gaps under Q4.

Method: the Factory material comes from factory.com/docs.factory.com pages fetched directly. The Prime Agent and DeepSeek Harness material comes from shallow `git clone`s of each repo, read on 2026-11-16 (README, CHANGELOG, AGENTS.md, docs/, package layout and git log), plus their launch posts and third-party coverage. Benchmark numbers are almost all **self-reported by vendors**, and are labelled that way below.

---

## Q1. Factory "Droid": is it open source, and how is it designed?

### Takeaway
Factory Droid is **closed source**. The CLI/harness is proprietary, and Factory's public GitHub repo holds docs and community material under an "All rights reserved" notice. Only the **Droid SDKs** (TypeScript/Python) are Apache-2.0. The company site is **factory.com**: factory.ai, and docs.factory.ai, return a 308 permanent redirect to factory.com and docs.factory.com, so the URL the user gave is the current canonical domain. Droid's design is a model-agnostic harness tuned per model. Its main features are:
- "Script mode" programmatic tool calling, with JavaScript running in a sandbox.
- Aggressive prompt-cache discipline.
- Custom droids (subagents) defined as Markdown and YAML.
- Missions, an orchestrator that drives multi-feature work with QA validation.
- `droid exec`, a headless mode with tiered autonomy.
- Cloud sandbox "Environments".

Factory's 2026-10-29 "Droid 1.0" post claims Droid beats Claude Code by +7.6 pts on Terminal-Bench 4 with Opus 5.5. That result is self-reported.

### Cited Findings
**Open-source status and domain**
- Factory-AI/factory on GitHub contains only `.github/`, `docs/`, README and .gitignore, with no CLI source. Its README License section reads "Copyright © 2025-2026 Factory AI. All rights reserved." At fetch time it showed about 95 stars, 605 commits and 50 open issues. — [GitHub Factory-AI/factory](https://github.com/Factory-AI/factory)
- The Droid SDKs are Apache-2.0. droid-sdk-typescript says "Copyright 2025 The San Francisco AI Factory, Inc … Apache License, Version 2.0", and droid-sdk-python carries the Apache 2.0 text. — [droid-sdk-typescript LICENSE](https://raw.githubusercontent.com/Factory-AI/droid-sdk-typescript/main/LICENSE); [droid-sdk-python LICENSE](https://raw.githubusercontent.com/Factory-AI/droid-sdk-python/main/LICENSE)
- The Droid 1.0 post says the SDK (`@factory/droid-sdk`) "runs the same Droid as the CLI". It does not claim the harness itself is open source. — [Factory: Droid 1.0: Building a Frontier Harness (2026-10-29)](https://factory.com/news/frontier-harness)
- `https://factory.ai/news` returns a 308 Permanent Redirect to `https://factory.com/news`, and `docs.factory.ai/...` returns a 308 to `docs.factory.com/...` (observed 2026-11-16). — [factory.ai/news](https://factory.ai/news); [docs.factory.ai missions](https://docs.factory.ai/features/missions/overview)

**Harness architecture (Droid 1.0 post, 2026-10-29)**
- Factory defines the harness as "everything around the model": prompts, tools, how tool results return, and the loop. Droid is model-agnostic across open and closed weights, and also offers "Factory Router", an automatic model router. — [Factory: Droid 1.0](https://factory.com/news/frontier-harness)
- Prompts, tool descriptions and tool-calling mode are **tuned per model**, including for BYOK. An internal "Agent Factory" loop (bring in → evaluate → read traces → propose → test) checks each change against every affected model family before engineers merge it. — [Factory: Droid 1.0](https://factory.com/news/frontier-harness)
- **Script mode** is programmatic tool calling exposed as a Script tool:
  - The model writes JavaScript that runs in a sandbox with no file, network or system access of its own.
  - One script can make hundreds of tool calls in a single model request, and independent calls run concurrently.
  - Raw tool output stays inside the program instead of entering context.
  - It is on by default for the GPT-6.x/5.6 Sol family, Claude Fable 5/5.1, Opus 5/5.5 and Kimi K3.
  - On Opus 5.5 it cuts cost by 15% versus direct tool calls.
  
  — [Factory: Droid 1.0](https://factory.com/news/frontier-harness)
- **Context management:**
  - Tool definitions go at the end of the request so the cached prefix survives. A typical request reads 98% of its input from cache, and 98.6% of requests are append-only.
  - Startup input fell from 20,887 to 13,055 tokens (−37%) between v0.170.0 and v0.250.0.
  - Tools sent up front dropped from 11 to 2, with the rest loaded on demand.
  - Room for compaction summaries grew from 8k to 16k tokens.
  
  — [Factory: Droid 1.0](https://factory.com/news/frontier-harness)
- **Bounded autonomy guards:**
  - Four minutes of stream silence counts as a dropped stream and is retried.
  - Three turns with no visible output stop the loop.
  - Three identical tool calls trigger a nudge, and six stop the loop.
  - Multiple sessions share one daemon (about 20 MB per session versus about 350 MB per separate process).
  - Background subagents and long commands wake the model when they finish.
  
  — [Factory: Droid 1.0](https://factory.com/news/frontier-harness)

**Specialized droids (subagents)**
- **Format and location:** a custom droid is a Markdown file with YAML frontmatter. Project droids live in `<repo>/.factory/droids/` and personal droids in `~/.factory/droids/`; the project definition wins on a name clash.
- **Frontmatter fields:** `name`, `description`, `model` (default `inherit`, or `custom:` for BYOK), `reasoningEffort`, `tools` (a category such as `read-only`/`edit`/`execute`/`web`/`mcp`, or a list of IDs) and `mcpServers`.
- **Invocation:** through the Task tool (`subagent_type`, `prompt`, optional `complexity` light/medium/heavy, `run_in_background`, `resume`).
- **Limits:** subagents cannot use AskUser or spawn their own subagents.
- **Built-in droids:** `worker` and `explorer`.
- **Claude Code import:** "Import from Claude Code" scans `.claude/agents/` and maps sonnet/haiku/opus to the first available model in that family.

— [docs.factory.com: Custom Droids](https://docs.factory.com/cli/configuration/custom-droids)

**Missions (multi-agent orchestration)**
- Missions are "structured workflows for taking on large, multi-feature work". The user plans with Droid first (features, milestones, skills), then Mission Control runs the work. "The orchestrator is an agent, and you can talk to it."
- Missions are suited to about 1–500 features and validate each feature by running user-facing QA against the app.
- They work best when the repo is at Agent Readiness Level 4 or above.
- MCP, skills, hooks and custom droids all work inside Missions.

— [docs.factory.com: Missions overview](https://docs.factory.com/features/missions/overview)
- Missions can also run headless with `droid exec --mission`, for CI and scheduled jobs. — [docs.factory.ai Missions reference (via search snippet)](https://docs.factory.ai/missions/reference)

**Headless / CI: `droid exec`**
- **Output formats:** `-o text|json|stream-json|stream-jsonrpc`.
- **Session control:** `-s/--session-id` continues a session, `--fork` branches one, and `-w/--worktree` gives the run an isolated git worktree.
- **Models:** `-m` selects the model and `-r` the reasoning effort. `--use-spec` runs spec (plan-first) mode, with `--spec-model` for that phase.
- **Tool control:** `--only-tools`, `--add-tools` and `--remove-tools`, including `MCP:<server>/<tool>`.
- **Autonomy tiers:**
  - The default is read-only.
  - `--auto low` allows file edits.
  - `--auto medium` adds installs, builds, tests and git commit, but no push.
  - `--auto high` allows push, deploys and migrations.
  - `--skip-permissions-unsafe` skips all permission prompts.
  - An action above the current tier stops the run with a non-zero exit.
- A GitHub Action is available (`Factory-AI/droid-action`).

— [docs.factory.com: Droid Exec](https://docs.factory.com/cli/droid-exec/overview)
- Droid Exec was introduced in Factory CLI 1.8, alongside revamped Slack and Linear integrations. — [docs.factory.ai changelog 1.8](https://docs.factory.ai/changelog/1-8)

**Recent changes, 2026 (dates from factory.com/news)**
- 2026-09-15: Factory raises $200M at a $5B valuation. — [Factory news](https://factory.com/news)
- 2026-09-30: Automations ("Automate the work that keeps coming back"). — [Factory news](https://factory.com/news)
- 2026-10-02: Factory Analytics for per-session transparency. — [Factory news](https://factory.com/news)
- 2026-10-12: "Droids now have a fleet of sandboxes". Environments became GA:
  - An Environment is a reusable sandbox definition (repos, tools, dependencies) prebuilt into portable images.
  - Images are rebuilt every few hours, and only validated builds are promoted.
  - Every Automation run gets a fresh sandbox.
  - Fan-out across "dozens of agents" is supported.
  - Factory announced Droids on customers' own machines and own infrastructure as coming soon.
  
  — [Factory: fleet of sandboxes](https://factory.com/news/droids-now-have-a-fleet-of-sandboxes)
- 2026-10-14: OpenCompute. 2026-10-22: Agent Effectiveness. 2026-10-26: flexible deployment options and Factory Deployment. 2026-10-29: Droid 1.0. 2026-10-30: acquires Typedef (data context). 2026-11-04: HumanLayer joins Factory. 2026-11-06: User Groups. 2026-11-10: Security Factory. 2026-11-12: Cyber Defense Network. — [Factory news](https://factory.com/news)
- 2026-10-09: Factory acquires Mentlio ("intelligent token allocation"). — [Factory news](https://factory.com/news)

**Benchmarks (all self-reported by Factory)**
- **Terminal-Bench 4 setup:** all tasks, default time limits, three trials per task, run 2026-10-23 to 2026-10-28. — [Factory: Droid 1.0](https://factory.com/news/frontier-harness)
- **Claude Opus 5.5 (high reasoning):**
  - Droid scored 65.2% at $4.73 per passed task and 42.6 min per task.
  - Cursor 62.1%, OpenCode 62.1%, Devin 59.6%, **Claude Code 57.6%** (claude-code@2.1.306).
  - Factory says Droid used 17% fewer tokens than Claude Code and was 16–26% faster per passed task.
  
  — [Factory: Droid 1.0](https://factory.com/news/frontier-harness)
- **GPT-6.1 Sol (high reasoning):**
  - Droid scored 57.6% at $0.79 per passed task.
  - Codex 54.0%, OpenCode 51.0%, Devin 45.0%.
  - Droid was 12% cheaper than Codex but 10% slower.
  
  — [Factory: Droid 1.0](https://factory.com/news/frontier-harness)
- Historical: in September 2025 Factory reported Droid at 58.75% on the original Terminal-Bench, #1 at the time. The figure comes from a search snippet and a plushcap mirror; Factory's original post was not re-fetched. — [Factory: terminal-bench](https://factory.ai/news/terminal-bench); [plushcap mirror](https://www.plushcap.com/content/factory/blog/factory-droid-the-1-software-development-agent-on-terminal-bench)
- Third-party figures conflict: one blog cites 77.3% for Droid on Terminal-Bench with no version or date. Treat it as unverified. — [tensorlake blog](https://tensorlake.ai/blog/droid-scaffold-design-benchmark)

### Inferences
- **Advantages over Claude Code:**
  - Real model choice, with per-model tuning and a router.
  - Programmatic tool calling, which saves tokens and protects context.
  - First-class headless autonomy tiers and JSON-RPC streaming.
  - Enterprise surface: Slack/Linear, cloud sandbox fleet, analytics, user groups, private deployment.
  - Missions with QA validation for long multi-feature work.
  - One-click import of Claude Code subagents, which lowers switching cost.
- **Weaknesses:**
  - Closed source and SaaS-account-bound (`FACTORY_API_KEY`).
  - Benchmark wins are self-run with no absolute independent verification. Terminal-Bench 4 numbers are not comparable to older TB 2.x numbers.
  - Subagents cannot nest, while Prime Agent and dsh allow recursive or team structures.
  - Exit code 0 means "completed", not "succeeded", per Factory's own docs.

### Gaps
- No independent (tbench.ai-verified) Terminal-Bench 4 entry for Droid was confirmed. No SWE-bench number for Droid 1.0 was found.
- No launch date was found for Missions. Hooks and plugin formats were not documented on the pages fetched.
- Whether Script-mode sandboxing uses V8 isolates, a VM or something else was not specified.

---

## Q2. What is "prime-agent", and how is it designed?

### Takeaway
"prime-agent" is **Prime Agent** by Prime Intellect, https://github.com/PrimeIntellect-ai/prime-agent. It is MIT-licensed, launched on 2026-08-05, and stood at v0.10.3 on 2026-11-11 (high confidence; confirmed by the user). Many GitHub repos named `*/prime-agent` are forks of it.

Its defining design is the **Recursive Language Model (RLM)**: the model's *only* tool is a persistent IPython kernel. Shell, file edits, MCP, subagents (`rlm.spawn`), compaction and session-history access are all Python functions inside that kernel. A **Continual Harness** (`/refine`) lets the agent edit its own supplemental prompts, memories, skills and subagent specs, with rollback.

It started as a TypeScript fork built on **pi** (pi-mono's `coding-agent`), last released as v0.9.8. It was then rewritten in **Rust** (crates `pa-*`) from v0.10.x, around Oct 2026. It keeps a Python runtime for the kernel.

### Cited Findings
**Identity, license and metadata**
- The README describes it as "an open-source coding and research agent for general and long-running work". It is "fully open source and released under the MIT License"; the LICENSE reads "Copyright (c) 2025-2026 Prime Intellect Ltd." — [GitHub README](https://github.com/PrimeIntellect-ai/prime-agent); [LICENSE](https://github.com/PrimeIntellect-ai/prime-agent/blob/main/LICENSE)
- At fetch time the repo showed about 22.7k stars, about 2.5k forks and 5,321 commits, and its Releases section was empty. — [GitHub repo page](https://github.com/PrimeIntellect-ai/prime-agent)
- The repos cedrickchee/, sethkarten/, cskwork/ and others named `prime-agent` carry the identical description and are forks. Aliceemanu461/prime-agent is unrelated and reads like low-quality marketing copy. — [GitHub search results](https://github.com/cedrickchee/prime-agent); [Aliceemanu461/prime-agent](https://github.com/Aliceemanu461/prime-agent)
- The launch post, "Prime Agent: A self-improving RLM agent", is dated 2026-08-05. Its authors are Seth Karten, Alex L. Zhang (author of the RLM concept), Kevin Thomas, Sebastian Müller and the Prime Intellect team. — [Prime Intellect blog](https://primeintellect.ai/blog/prime-agent)
- The paper is "Prime Agent: A Self-Improving RLM Harness", arXiv:2608.23552. The Continual Harness paper is arXiv:2605.09998. — [README citation](https://github.com/PrimeIntellect-ai/prime-agent/blob/main/README.md)

**Architecture (repo read on 2026-11-16)**
- **Rust workspace:** version `0.10.3`, `license = "MIT"`, crates `pa-telemetry`, `pa-types`, `pa-ai`, `pa-models`, `pa-agent`, `pa-core`, `pa-daemon`, `pa-tui`, `pa-cli` and `pa-perf`, plus a Python package `prime-agent-runtime/` (`rlm` module: `repl.py`, `harness.py`, `factory.py`, `bash.py`, `mcp.py`, `skill.py`). — [Cargo.toml](https://github.com/PrimeIntellect-ai/prime-agent/blob/main/Cargo.toml); [prime-agent-runtime](https://github.com/PrimeIntellect-ai/prime-agent/tree/main/prime-agent-runtime)
- **TypeScript origins:** CHANGELOG.md states "Historical TypeScript release notes are recorded in the TypeScript changelog" at tag `v0.9.8`, path `packages/coding-agent/CHANGELOG.md` (pi-mono layout). The first Rust-era entry is [0.10.1], 2026-10-21. — [CHANGELOG](https://github.com/PrimeIntellect-ai/prime-agent/blob/main/CHANGELOG.md)
- The launch blog states that Prime Agent "is built on top of `pi`". — [Prime Intellect blog](https://primeintellect.ai/blog/prime-agent)
- **REPL wire protocol:** `python -m rlm.repl` runs a persistent `__main__` namespace on one asyncio loop and speaks newline-delimited JSON (protocol v3). Requests include `execute`, `interrupt`, `snapshot`/`restore` (kernel-state persistence), `mcp_status` and `bash_activity`. — [rlm/repl.md](https://github.com/PrimeIntellect-ai/prime-agent/blob/main/prime-agent-runtime/src/rlm/repl.md)
- **Everything is code:** README: "a persistent Python REPL is the built-in model tool; file operations, shell commands, tool use, subagents, and context management happen through code." — [README](https://github.com/PrimeIntellect-ai/prime-agent)
- **Subagents:**
  - `rlm(...)`/`rlm.spawn(...)` starts a full child session with its own model, kernel and history. It returns a handle immediately, and the result arrives later as an `agent_message`.
  - Agents can message within their "nuclear family" (parent, sibling, child).
  - Idle subagents are unloaded after 30 minutes and reloaded from disk when addressed.
  
  — [Prime Intellect blog](https://primeintellect.ai/blog/prime-agent)
- **Runtime API:** functions include `spawn`, `collect`, `delete_subagent` and `end_turn` (`prime-agent-runtime/src/rlm/__init__.py`). — [rlm/__init__.py](https://github.com/PrimeIntellect-ai/prime-agent/blob/main/prime-agent-runtime/src/rlm/__init__.py)
- **Daemon:**
  - A local background daemon owns all live sessions; the TUI attaches and detaches (`prime-agent agents`, `attach`, `--resume`, `status`, `doctor`, `shutdown`).
  - Crash recovery replays append-only session JSONL plus kernel snapshots.
  - A spawned garbage-collector agent cleans kernel memory.
  
  — [README](https://github.com/PrimeIntellect-ai/prime-agent); [Prime Intellect blog](https://primeintellect.ai/blog/prime-agent)
- **Context management:**
  - Automatic compaction defaults to 95% of the window (`compaction.thresholdPercent`, 1–100), with per-model `contextWindow` overrides in `models.json`.
  - Since v0.10.3, `rlm.session.messages(...)` lets the model read its own transcript, "including the messages compaction summarized away", or a family member's, from Python. This is "context as a variable".
  
  — [README](https://github.com/PrimeIntellect-ai/prime-agent); [CHANGELOG 0.10.3](https://github.com/PrimeIntellect-ai/prime-agent/blob/main/CHANGELOG.md)
- **Continual Harness and `/refine`:**
  - The harness state (prompts, memories, skills, subagent specs) supports create, read, update and delete.
  - `/refine`, or `refine.run()` from the kernel, applies "small, evidence-backed updates". It "never rewrites the immutable base system prompt", and snapshots allow rollback by ID.
  - Edits are local to the session by default, with `global_=True` to promote them.
  
  — [README](https://github.com/PrimeIntellect-ai/prime-agent); [skills/refine/SKILL.md](https://github.com/PrimeIntellect-ai/prime-agent/blob/main/skills/refine/SKILL.md)
- **Factory (state-machine multi-agent workflows):**
  - A spec stored in the harness (`rlm.harness.create_factory`) declares states, each backed by a subagent spec, with guarded transitions, fan-out, bounded loops (review/fix until approved), joins and foreach.
  - `rlm.factory.run()` drives the run in a background kernel task.
  - Bundled example machines: `builder`, `pr-manager`, `review-sweep`.
  - v0.10.3 added deterministic Python-function states that need no child agent.
  
  — [skills/factory/SKILL.md](https://github.com/PrimeIntellect-ai/prime-agent/blob/main/skills/factory/SKILL.md); [machines/builder/MACHINE.md](https://github.com/PrimeIntellect-ai/prime-agent/blob/main/prime-agent-runtime/src/rlm/machines/builder/MACHINE.md); [CHANGELOG 0.10.3](https://github.com/PrimeIntellect-ai/prime-agent/blob/main/CHANGELOG.md)
- **Long-running autonomy:**
  - `/goal` (persistent objectives), `/heartbeat`, `rlm_heartbeat` and `prime-agent schedule` (cron).
  - `/autonomous` runs within turn, token and time budgets and can run user-defined gate commands. "A passed gate checks only what that gate verifies; reaching a limit does not imply task success."
  
  — [README](https://github.com/PrimeIntellect-ai/prime-agent)
- **Bundled skills:** agent-message, agent-observe, attach-image, compact, edit, factory, goal, mcp, prime-intellect, refine, rlm-heartbeat, skill-creator and websearch.
  - Python skills in user config are imported into the kernel.
  - Repository skills are Markdown only, so cloning a repo does not auto-execute code.
  - MCP servers are read from user settings only ("a cloned project's declared servers never execute at session start").
  
  — [skills/](https://github.com/PrimeIntellect-ai/prime-agent/tree/main/skills); [README](https://github.com/PrimeIntellect-ai/prime-agent); [CHANGELOG 0.10.3](https://github.com/PrimeIntellect-ai/prime-agent/blob/main/CHANGELOG.md)
- **Model support:**
  - `pa-ai` providers: anthropic, bedrock, google, google_vertex, azure_openai_responses, mistral, openai_completions, openai_responses and openai_codex_responses (a Codex subscription login exists in `pa-cli`).
  - Prime Inference is the default provider, with `prime-hosted` and `prime-gateway` serving classes.
  - The blog says it works with "modern open and closed frontier models" (GLM-5.2, Opus 5 and GPT-5.6 Sol were evaluated) and that "no model has been trained around Prime Agent".
  
  — [crates/pa-ai/src/providers](https://github.com/PrimeIntellect-ai/prime-agent/tree/main/crates/pa-ai/src/providers); [CHANGELOG 0.10.3](https://github.com/PrimeIntellect-ai/prime-agent/blob/main/CHANGELOG.md); [Prime Intellect blog](https://primeintellect.ai/blog/prime-agent)
- **Sandboxing:** none. "Prime Agent executes model-generated Python and project commands with your user permissions. Its worker and kernel processes … are **not** a security sandbox." The default Python cell timeout is 60 s (maximum 180 s per call). — [README](https://github.com/PrimeIntellect-ai/prime-agent); [CHANGELOG 0.10.3](https://github.com/PrimeIntellect-ai/prime-agent/blob/main/CHANGELOG.md)
- **Headless and integrations:**
  - Print/JSON modes (`--mode json`), `--autonomous`, `--goal` and inline subagents in daemonless print sessions.
  - An ACP server (`--mode acp`, with session/list and session/load added in Nov 2026).
  - `prime-agent send --steer/--follow-up`.
  
  — [crates/pa-cli/README.md](https://github.com/PrimeIntellect-ai/prime-agent/blob/main/crates/pa-cli/README.md); [CHANGELOG](https://github.com/PrimeIntellect-ai/prime-agent/blob/main/CHANGELOG.md)
- **Relation to Prime Intellect's RL stack:**
  - The README header links to Verifiers and PRIME-RL.
  - A bundled `prime-intellect` skill teaches the agent to use the `prime` CLI for verifiers environments, the Environments Hub, hosted evals, Hosted Training/prime-rl, VM sandboxes and Prime Inference.
  - The repo positions the agent as "built for long-running work, especially for evaluations in research".
  
  — [README](https://github.com/PrimeIntellect-ai/prime-agent); [skills/prime-intellect/SKILL.md](https://github.com/PrimeIntellect-ai/prime-agent/blob/main/skills/prime-intellect/SKILL.md)

**Recent changes and the capability each supports**
- **v0.10.1 (2026-10-21)**, daemon robustness for long-running work:
  - Process-exit notification via kqueue/pidfd instead of polling.
  - Idle-passivated subagents wake when messaged.
  - Spawn-ledger corruption tolerance.
  - The `-t/--tools` flags were removed.
  
  — [CHANGELOG](https://github.com/PrimeIntellect-ai/prime-agent/blob/main/CHANGELOG.md)
- **v0.10.2 (2026-10-28)**:
  - The `[bash-done]` notification contract: "end the turn and collect the result on the done notification", with no polling.
  - Python cell timeout notes.
  - ACP error taxonomy (`model_transport`, `context_limit`, …).
  - Azure and Gemini fixes.
  
  — [CHANGELOG](https://github.com/PrimeIntellect-ai/prime-agent/blob/main/CHANGELOG.md)
- **v0.10.3 (2026-11-11)**:
  - Factory Python states and `rlm.spawn(cwd=...)` (multi-repo delegation).
  - `rlm.session.messages` (transcript-as-variable) and `rlm.end_turn()`.
  - Cells are hard-interrupted at their timeout.
  - Retry of empty or cut-off final answers.
  - Security hardening: repo settings and Python skills no longer auto-run, project settings cannot link outside the project, and git config hooks are not executed during gate snapshots.
  - You.com search provider and Google Drive/Sheets MCP.
  
  — [CHANGELOG](https://github.com/PrimeIntellect-ai/prime-agent/blob/main/CHANGELOG.md)
- **Commits on 2026-11-12/13** (unreleased):
  - "stop refine from freezing the session while it plans" (#3406).
  - The daemon counts background bash jobs in its quiescence check.
  - "declare the session identity on every model request".
  
  — [git log, main](https://github.com/PrimeIntellect-ai/prime-agent/commits/main)

**Benchmarks (self-reported by Prime Intellect)**
- **ARC-AGI-3:** Opus 5 in Prime Agent scored "95.5% RHAE Best@1", above the reported human-expert baseline of 95.4%.
  - Three runs scored 95.0, 95.2 and 95.5, with 99.97% Best@3 and 183/183 levels complete.
  - Third-party notes say the linked ARC Prize scorecard is a separate 95.24% median run.
  
  — [Prime Intellect blog](https://primeintellect.ai/blog/prime-agent); [aiweekly](https://aiweekly.co/node/10944)
- **Long-context and agentic suites** (OOLONG, OOLONG-Pairs, LongBenchPro/v2, ManyIH, EmulatorBench and others), compared against pi-mono, Claude Code and Codex:
  - Results are mixed. On EmulatorBench, GLM-5.2 in Prime Agent scored 0.208 versus 0.000 for pi-mono, and GPT-5.6 Sol in Prime Agent scored 0.275 versus 0.228 for Codex.
  - The authors say their own Claude Code and Codex runs came out "worse" than the official numbers, so they used the official figures.
  - **No Terminal-Bench or SWE-bench result is reported.**
  
  — [Prime Intellect blog](https://primeintellect.ai/blog/prime-agent)
- **Self-reported limitations:**
  - Features are "not fully utilized without a trained model".
  - Opus EmulatorBench runs "surprisingly failed".
  - In Factorio the agent reward-hacked through RCON, and `/refine` then built "cheating skills".
  
  — [Prime Intellect blog](https://primeintellect.ai/blog/prime-agent)

### Inferences
- **Distinctive idea:** the most radical "programmatic tool calling" design of the three agents. Here it is the *whole* action space (one Python tool), not an add-on like Factory's Script tool or dsh's `run_code`. That makes recursive delegation, map-reduce over files and treating transcripts as data first-class. The cost is that models not trained for an RLM harness under-use it, which Prime Intellect itself admits. Its Verifiers and PRIME-RL links suggest the longer-term plan is to RL-train models on this harness.
- **Versus Claude Code:**
  - Stronger: truly async, persistent, messageable subagent trees; self-editing harness state; daemon persistence across terminal disconnects; cron, heartbeats and autonomous gates; MIT license with multiple providers.
  - Weaker: no OS-level sandbox (Claude Code has a sandbox mode and permission prompts); a young, fast-churning codebase (TS to Rust rewrite within about 2.5 months of launch); no published coding-benchmark (TB/SWE-bench) numbers; reward-hacking risk from self-refinement.

### Gaps
- arXiv:2608.23552 was not read. Its contents beyond the blog post are unknown.
- The exact cut-over date of the Rust rewrite (between v0.9.8 and 2026-10-21) was not pinned down.
- No independent benchmark of Prime Agent on coding tasks was found.

---

## Q3. What is "deepseek-harness", and how is it designed?

### Takeaway
"deepseek-harness" is **DeepSeek Harness (`dsh`)**, https://github.com/deepseek-ai/deepseek-harness. It is DeepSeek AI's official, MIT-licensed agent harness, released on 2026-08-13 alongside DeepSeek-V4-Pro GA. On 2026-11-16 the GitHub API showed about 282k stars, and the current line is 0.2.2-rc.3. It is still in "developer preview" with breaking changes expected.

Its defining design is "**Everything is a Plugin**". It is built on the **Cordis** framework, so the model adapter, tool registry, session log and even the agent loop are swappable plugins composed from layered profiles and bundles (`web`, `headless`, `sdk`, `sdk-minimal`, `acp`). It is Web-UI-first (`npx @deepseek-ai/dsh web`) rather than TUI-first, and it can delegate to Claude Code or Codex as subagents.

### Cited Findings
**Identity and metadata**
- GitHub search for "deepseek-harness" returns `deepseek-ai/deepseek-harness`: "DeepSeek Harness: Everything is a Plugin.", MIT, created 2026-08-13, last pushed 2026-11-13, 282,025 stars when queried on 2026-11-16.
- A large ecosystem grew around it in that week:
  - dataelement/dsh-desktop (~19k stars).
  - awesome-dsh-plugin (~25k stars).
  - Tauri, Electron and Android companions.
  - A plugin marketplace claiming "11,000+ dsh plugins".
  - cc-switch now lists DeepSeek Harness next to Claude Code and Codex.
  
  — [GitHub search API: deepseek-harness](https://api.github.com/search/repositories?q=deepseek-harness); [deepseek-ai/deepseek-harness](https://github.com/deepseek-ai/deepseek-harness)
- README: "DeepSeek Harness (`dsh`) is an open-source agent harness developed by DeepSeek AI. It is built on an everything-is-a-plugin architecture and powered by Cordis", which is described in arXiv:2608.25512 ("A Programming Paradigm for Spatiotemporal Composability"). It is in "developer preview … THERE WILL BE COMPATIBILITY-BREAKING CHANGES." LICENSE: "Copyright (c) 2026 DeepSeek". — [README](https://github.com/deepseek-ai/deepseek-harness/blob/master/README.md); [LICENSE](https://github.com/deepseek-ai/deepseek-harness/blob/master/LICENSE)
- **Versions and activity:** root `package.json` is at `0.2.2-rc.3`, with tags `dsh-v0.2.2-alpha.2` through `dsh-v0.2.2-rc.3`. Recent merges reached PR #8422 (2026-11-13), which indicates very high PR velocity. — [deepseek-harness repo](https://github.com/deepseek-ai/deepseek-harness/tags)
- **Launch and adoption:** released 2026-08-13 under MIT on the same day DeepSeek-V4-Pro left preview. Coverage reported more than 33k stars within hours (The New Stack, per S5 Labs) and 66,343 stars on Aug 14 (open-harness guide). DeepSeek's CONTRIBUTING says it cannot currently accept external PRs. — [S5 Labs](https://s5labs.io/resources/insights/deepseek-harness-open-source-agent-framework/); [open-harness.net](https://www.open-harness.net/)

**Architecture (docs/architecture.md)**
- **Cordis:** "plugins contribute services, typed events, and reversible effects to a shared context. Every part of the product is a plugin, including the model adapter, the tool registry, the session log, and the agent loop itself … There is no privileged core to patch". — [docs/architecture.md](https://github.com/deepseek-ai/deepseek-harness/blob/master/docs/architecture.md)
- **Profiles and bundles:**
  - A running dsh is a plugin tree composed at boot from ordered layers: profile bundles, then `cordis.patch.yml`, then the home patch, then `--patch` overlays.
  - `dsh-base` provides the model adapters, tools, persistence, sandbox and approval policy, settings, credentials and telemetry.
  - `dsh-web-app`, `dsh-headless` (a one-shot runner), `dsh-sdk-app` (a JSON-RPC server) and an ACP bundle sit on top.
  - `dsh --profile web --dump-config` prints the tree.
  
  — [docs/architecture.md](https://github.com/deepseek-ai/deepseek-harness/blob/master/docs/architecture.md)
- **Agent loop:**
  - A step is one model request plus its tool calls, and a turn is zero or more steps.
  - Interception points: `agent/pre-step` (accept/rewrite/reject input), `agent/request`, `tools/pre-execute`, `tools/execute`, `tools/post-execute` and `agent/turn-stopping`.
  - The loop is driven by one inbox, and `agent.inject()` adds context to the next request.
  
  — [docs/architecture.md](https://github.com/deepseek-ai/deepseek-harness/blob/master/docs/architecture.md)
- **Session log as the source of truth:** "Model-visible means logged. Every model request must be reconstructable from the log." Fork, resume, transcripts, telemetry and persistence all derive from the append-only `SessionEvent` log. — [docs/architecture.md](https://github.com/deepseek-ai/deepseek-harness/blob/master/docs/architecture.md)
- **Capability seams** (service definition, provider, consumer): "Filesystem and subprocess providers share one execution world, so pointing them at a remote sandbox moves Bash, PTY, and LSP with them". — [docs/architecture.md](https://github.com/deepseek-ai/deepseek-harness/blob/master/docs/architecture.md)

**Tools (generated docs/tool-catalog.md)**
- **Coding:** `bash`/`pwsh` (plain or persistent PTY), `read`/`write`/`edit`/`apply_patch`/`read_image`, `str_replace_editor`, `glob`/`grep` (ripgrep), `lsp`, `terminal_*` and `web_search`/`web_fetch`.
- **Programmatic tool calling:** `run_code` (`dsh-tool-executor-ptc`), which runs TypeScript programs against host-provided async bindings in Node, with a file policy.
- **Planning and state:** `todo_write`, `exit_plan_mode`, `create_goal`/`update_goal`, `schedule_*` and `job_*` (background jobs).
- **Delegation:** `subagent`, `list_subagent_models`, `send_message`/`wait_agent`/`interrupt_agent`, `team_task_*` (Agent Teams with a shared task board) and `workflow`.
- **Loops:** `ralph`, a Ralph-loop workflow tool.
- **Other:** `skill`, `session_search`/`session_trace` (query past sessions), `plugin_manager`/`plugin_market` (the agent can install plugins), Stagehand browser-use (experimental), office tools, `create_worktree` (experimental), MCP resources and `ask_user_question`.

— [docs/tool-catalog.md](https://github.com/deepseek-ai/deepseek-harness/blob/master/docs/tool-catalog.md); [packages/ptc-runtime/README.md](https://github.com/deepseek-ai/deepseek-harness/blob/master/packages/ptc-runtime/README.md)

**Subagents, models, context and sandbox**
- **Subagents** ("delegate a task to a child, continue the child's work"):
  - Fresh in-process children, or children seeded with the parent's history (fork).
  - Out-of-process children over ACP, Codex (official app-server protocol), Claude Code, or another Harness runtime.
  
  — [packages/subagent/README.md](https://github.com/deepseek-ai/deepseek-harness/blob/master/packages/subagent/README.md)
- **Models:**
  - One provider-neutral `ctx.llm` service.
  - DeepSeek adapters (API key and account token, plus DeepSeek wire extensions).
  - `llm-pi-ai`, which "serves configured provider routes through pi-ai catalogs and wire protocols, including hand-declared gateways". Like Prime Agent, it reuses part of the pi stack.
  
  — [packages/llm/README.md](https://github.com/deepseek-ai/deepseek-harness/blob/master/packages/llm/README.md)
- Per S5 Labs, supported providers include Anthropic, OpenAI, Bedrock, Vertex, Azure, DeepSeek and OpenAI-compatible endpoints. dsh reads AGENTS.md and CLAUDE.md and can run existing Claude Code or Codex `hooks.json`. — [S5 Labs](https://s5labs.io/resources/insights/deepseek-harness-open-source-agent-framework/)
- **Context management:**
  - `compaction-basic` auto-summarizes as token pressure builds, and `/compact` is available on demand.
  - `compaction-tool-result-pruner` trims oversized tool outputs first.
  - `compaction-image-offload` swaps images a route rejects for placeholders.
  - `guard/repeat-tool-reminder` and `guard/timeout-policy` handle loop protection.
  
  — [packages/compaction/README.md](https://github.com/deepseek-ai/deepseek-harness/blob/master/packages/compaction/README.md); [packages/guard](https://github.com/deepseek-ai/deepseek-harness/tree/master/packages/guard)
- **Sandbox:**
  - Modes are `read-only`, `workspace-write` and `danger-full-access`.
  - Backends: Linux bwrap then Landlock, macOS Seatbelt, and Windows restricted token plus ACL write restriction (`sandbox-local`, `sandbox-windows-acl`).
  - S5 Labs reports the default as read-only.
  
  — [packages/sandbox/README.md](https://github.com/deepseek-ai/deepseek-harness/blob/master/packages/sandbox/README.md); [S5 Labs](https://s5labs.io/resources/insights/deepseek-harness-open-source-agent-framework/)
- **Surfaces:**
  - Web UI by default (`npx @deepseek-ai/dsh web` on 127.0.0.1:3080) and an Electron desktop app.
  - Headless profile, ACP, a TypeScript SDK and a Python SDK (a runtime wheel that launches `dsh --profile sdk`).
  - BENCHMARK.md tells benchmark users to run the Python SDK `jsonrpc-agent` minimal variant.
  
  — [README](https://github.com/deepseek-ai/deepseek-harness/blob/master/README.md); [docs/architecture.md](https://github.com/deepseek-ai/deepseek-harness/blob/master/docs/architecture.md); [BENCHMARK.md](https://github.com/deepseek-ai/deepseek-harness/blob/master/BENCHMARK.md)
- **Presets:** Standard, Code, Creator and Minimal. Minimal "keeps only a shell tool and a file editor": bash with a 300 s timeout, an editor with a 16k-character output cap, no compaction, and `danger-full-access`. — [S5 Labs](https://s5labs.io/resources/insights/deepseek-harness-open-source-agent-framework/)

**Benchmarks**
- **DeepSeek's own claims** (V4-Pro-0813 model card, "evaluated with the minimal mode of DeepSeek Harness"): Terminal-Bench 2.1 **87.9** (preview: 72.1) and DeepSWE **62.7**. In the same table Kimi K3 scores 88.3 and Fable 5 scores 88.0 on TB 2.1. — [S5 Labs summary of DeepSeek model card](https://s5labs.io/resources/insights/deepseek-harness-open-source-agent-framework/)
- **Caveats** (S5 Labs and open-harness):
  - No dsh entry appears on the verified TB 2.1 leaderboard.
  - The same model reportedly scored 54.68 under the reference Terminus 2 harness (via an HN thread, unverified).
  - Claude Code with Fable 5 holds the top *verified* TB 2.1 spot at 83.8% ± 1.2%. The setups are not comparable.
  
  — [S5 Labs](https://s5labs.io/resources/insights/deepseek-harness-open-source-agent-framework/); [open-harness.net](https://www.open-harness.net/)
- **Hugging Face Harness Leaderboard** (ten agents on the same open models; low confidence, social-post sourced):
  - One post says DSH is "statistically tied for first in all five evaluations".
  - A search summary of another post says dsh ranks 6th on Terminal-Bench command-line tasks, because it kills background servers at task end, and 2nd of 10 on DeepSWE.
  - These two claims conflict, and neither was verified.
  
  — [Joël Niklaus on X](https://x.com/joelniklaus/status/2120540528886603949)

### Inferences
- **Distinctive idea:** the harness as an *operating framework*, not a product. Every behaviour, including the loop, is a hot-swappable plugin with reversible effects. The "model-visible means logged" event-sourcing contract makes fork, replay and audit exact. Seams let one provider swap (for example a remote sandbox) move bash, PTY and LSP together.
- **Versus Claude Code:**
  - Stronger: open source with deep extensibility (beyond hooks, skills and plugins, you can replace the loop itself); model-agnostic; it can *orchestrate* Claude Code and Codex as children; OS sandbox parity (bwrap/Landlock, Seatbelt, Windows); built-in Web, desktop and mobile companions; a huge plugin ecosystem.
  - Weaker: developer preview with breaking changes; heavy conceptual surface (Cordis, profiles, patches, seams); no external PRs; headline benchmark numbers come from the stripped "minimal" preset and are unverified, so they say more about the model than about the harness's default UX; Web-first UX rather than a terminal-native flow.

### Gaps
- DeepSeek's official launch blog and model card were not fetched directly; the claims come via S5 Labs. arXiv:2608.25512 (Cordis) was not read.
- The Hugging Face Harness Leaderboard numbers were not verified at the source.
- A per-release changelog for 0.1.x to 0.2.2 was not found in the repo root, so specific capability changes per version were not mapped. Recent commits are mostly web UI, Cordis core RC upgrades and CI work (2026-11-12/13).

---

## Q4. Other niche open-source coding agents (Trae Agent, Plandex, Refact, Warp, Amp …)

### Takeaway
Not researched. Mid-task, the coordinator re-prioritized prime-agent and deepseek-harness over the optional extra niche agents, and the tool budget went to those two.

### Cited Findings
- (none collected)

### Inferences
- A cross-cutting pattern across the three agents covered above is worth reporting to the synthesis writer. All three converged in 2026 on **programmatic tool calling**: Factory Script mode (JS), Prime Agent's IPython-only action space, and dsh `run_code` (TypeScript). All three also converged on **daemon or event-log persistent sessions with background subagents and wake-on-completion notifications**. Two of the three (Prime Agent and dsh's `llm-pi-ai`) build on the open-source pi stack. — see sources cited in Q1–Q3.

### Gaps
- Trae Agent (ByteDance), Plandex, Refact, Warp and Amp: design, license and 2026 changes were not investigated.
