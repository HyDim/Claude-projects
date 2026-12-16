# How work gets done in this repo

Taken from Anthropic's own published guidance on building with Claude and agents (sources at the bottom). CLAUDE.md has the short version. This file has the reasoning behind it.

## 1. The agent loop: gather context → take action → verify → repeat

This is the loop Anthropic describes for Claude Code and the Claude Agent SDK. Every task in this repo runs through it.

1. **Gather context.** Start with agentic search: `grep`, globbing, reading folder structure and logs. Load files when you need them ("just-in-time"), not all up front. For broad or noisy exploration, send a subagent. It works in its own context window and returns a short summary.
2. **Plan.** For anything bigger than a small fix, write the plan down first: which files change, and what "done" looks like. Show your planning steps; Anthropic lists transparency as a core principle.
3. **Take action.** Make the change in small steps. Prefer few, clear tools: bash for general work, code for precise operations, MCP for integrations.
4. **Verify.** Run a check that passes or fails before calling anything done, and show the evidence, not just "done". In order of preference:
   - **Rules:** tests, build, typecheck, linter.
   - **Visual feedback:** for UI, render the page with Playwright, screenshot it, and check layout, styling, hierarchy and responsiveness.
   - **LLM as a judge:** a fresh reviewer subagent for fuzzy criteria. Anthropic calls this the least robust option, so use it last.
5. **Repeat** until the checks pass. After two failed corrections on the same problem, stop, re-gather context and re-plan instead of patching again.

## 2. Pick the simplest pattern that works

From *Building effective agents*: start simple, and add complexity only when it measurably helps. Workflows follow fixed code paths. An agent decides its own steps. Use these patterns:

| Pattern | Use it when | In this repo |
|---|---|---|
| **Prompt chaining** | The task splits into fixed steps, with a check between steps | brief → spec → tickets → build (briefproof) |
| **Routing** | Different kinds of input need different handling | Design → frontend-design, prose → humanizer, video → hyperframes |
| **Parallelization** | Independent parts can run at once, or several takes help | Parallel subagents or worktree sessions for independent features |
| **Orchestrator-workers** | The subtasks can't be known up front (e.g. multi-file changes) | Main session plans and delegates to subagents, then merges the results |
| **Evaluator-optimizer** | Clear criteria exist and iterating improves the result | Build → test/screenshot → fix, loop. Writer session + fresh reviewer session |
| **Agent** | Open-ended work with no fixed number of steps | Long tasks with a clear stopping condition and a budget |

## 3. Context engineering

- Keep context small and high-signal. Recall drops as context grows ("context rot").
- **Structured notes:** for multi-session work, keep a `NOTES.md` (plan, decisions, open to-dos) in the project folder, and read it back at the start of the next session.
- **Compaction:** `/compact` with a focus when context gets long. `/clear` between unrelated tasks.
- **Subagents** for exploration and review, so noisy output stays out of the main thread.

## 4. Review and parallel work

- **Writer/reviewer:** one session builds. A fresh session or subagent reviews without seeing the build history (`/code-review`). A fresh reviewer helps because it's independent, not because it's smarter.
- **Parallel features:** separate git worktrees, one per task.
- **Unattended runs:** define "done" up front, let Claude check its own work, limit scope and turns, and have me approve anything irreversible.

## 5. Rules vs. guidance

CLAUDE.md is guidance the model can skip. For a rule that must never be broken, use a hook (e.g. a `Stop` hook that runs the tests) and keep that set small.

## Sources

- Anthropic, [Building effective agents](https://www.anthropic.com/engineering/building-effective-agents)
- Anthropic, [Building agents with the Claude Agent SDK](https://claude.com/blog/building-agents-with-the-claude-agent-sdk)
- Anthropic, [Effective context engineering for AI agents](https://www.anthropic.com/engineering/effective-context-engineering-for-ai-agents)
- Claude Code docs, [Best practices](https://code.claude.com/docs/en/best-practices)
- Boris Cherny (Claude Code lead), [Claude Code & the evolution of agentic coding](https://ai.engineer/talks/claude-code-the-evolution-of-agentic-coding), and the [InfoQ write-up of his workflow](https://www.infoq.com/news/2026/01/claude-code-creator-workflow): parallel sessions, a shared CLAUDE.md that records Claude's recurring mistakes, rigorous verification.
