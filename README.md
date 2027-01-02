# Claude projects

This repo is home for my Claude projects. Each project gets its own folder. The repo comes with a set of tools that Claude Code turns on automatically.

## Projects

| Folder | What it is |
|---|---|
| [`stock-quant-bot/`](stock-quant-bot/) | qbot: a daily trading bot in Rust for US stocks, EU funds and crypto, with a backtest and paper-trading dashboard. Start with its [README](stock-quant-bot/README.md). |
| [`money-fair-shorts/`](money-fair-shorts/) | A daily cartoon channel for YouTube, TikTok and Instagram. The first 23 films are The Money Fair, about money. From 15 January 2027 it is [Weird Side Quests](money-fair-shorts/weird-side-quests/), about people on ridiculous missions. |
| [`post-everywhere/`](post-everywhere/) | A small app for your computer that posts one video to YouTube, TikTok and Instagram at once, through a free Buffer account. |

## What's set up

| File | What it does |
|---|---|
| `.claude/settings.json` | Registers the plugin marketplaces and enables their plugins. Claude Code installs them when you open this repo and trust the folder. That includes cloud sessions on claude.ai/code. |
| `.mcp.json` | Adds the Voicebox MCP server. It only works on your computer while the Voicebox app is running. |
| `CLAUDE.md` | How Claude should work here (agent loop, design rule) and when to use each tool. |
| `WORKFLOW.md` | The full working process, taken from Anthropic's published guidance, with sources. |
| `install-local.sh` | Installs the same plugins at user scope on your own computer, so you get them in every project. |

## Tools

| Tool | Type | Use |
|---|---|---|
| [frontend-design](https://github.com/anthropics/claude-plugins-official/tree/main/plugins/frontend-design) | plugin (skill) | **All design work.** Used instead of Claude's built-in design tools |
| [context-mode](https://github.com/mksglu/context-mode) | plugin (hooks + MCP) | Keeps large tool outputs out of the context window |
| [humanizer](https://github.com/blader/humanizer) | plugin (skill) | Removes AI-writing patterns from prose |
| [web-agent-testers](https://github.com/pierridotite/web-agent-testers) | plugin | Persona testers that browse your site and generate Playwright tests |
| [floorplan](https://github.com/haydenschmitty/floorplan) | plugin (skill) | Plain-English interactive map of a codebase |
| [openaeo](https://github.com/wespreadjam/openaeo) | plugin (skill) | Audits how visible a product is in AI answer engines |
| [briefproof](https://github.com/dmitribogatenkov/briefproof) | plugin (skills + hooks) | Brief → spec → tickets → blind check against the brief |
| [hyperframes](https://github.com/heygen-com/hyperframes) | plugin (skills + CLI) | HTML/animation → MP4 video |
| [ego-lite](https://github.com/citrolabs/ego-lite) | plugin, **off** | Agent browser with your logged-in sessions. Needs the desktop app |
| [Voicebox](https://github.com/jamiepine/voicebox) | MCP server | TTS, voice cloning, transcription (local app) |
| [ComfyUI](https://github.com/Comfy-Org/ComfyUI) | local app + API | Image/video generation |
| [ACE-Step 1.5](https://github.com/ACE-Music/ACE-Step-1.5) | local app + API | Music generation |
| [Handy](https://github.com/cjpais/Handy) | desktop app | Speech-to-text dictation for you |

To turn a plugin off, set it to `false` in `.claude/settings.json`. context-mode and briefproof install hooks that run on every session. Turn those two off first if a session behaves strangely.
