# Claude projects

This repo holds my Claude projects. Each project gets its own folder.

## Tools: use them whenever they fit

Plugins (installed from `.claude/settings.json`):

- **Writing for people**: before you show me any prose I'll publish or send (posts, emails, READMEs, docs, copy), run it through the **humanizer** skill.
- **Large outputs**: when a command, log, file or fetch would put a lot of text into context, use **context-mode**'s `ctx_*` tools instead.
- **Starting a build from a brief**: use **briefproof** (`/briefproof:build`) to turn the brief into a spec and tickets, and its checker to confirm the result matches the brief.
- **Understanding a codebase**: use **floorplan** to produce a plain-English map of the app before making large changes to unfamiliar code.
- **Testing a website**: use **web-agent-testers** (`/web-agent-testers:test-site`) to have persona testers walk through the site and turn their paths into Playwright tests.
- **AI search visibility / AEO**: use **openaeo** to audit how a product shows up in ChatGPT, Claude, Gemini and similar.
- **Video**: for promo clips, animated explainers, or any MP4 made from HTML or animation, use **hyperframes**. It needs Node 22.19+ and FFmpeg.

Local apps, available only on my own computer and only while they're running. If one doesn't respond, ask me to start it instead of working around it.

- **Voicebox** (MCP server `voicebox`): text-to-speech, voice cloning, transcription.
- **ComfyUI**: image and video generation through its HTTP API at `http://127.0.0.1:8188`.
- **ACE-Step 1.5**: music generation through its REST API at `http://localhost:8001` (start it with `uv run acestep-api` in the ACE-Step-1.5 folder).
- **ego-lite**: a browser that shares my logged-in sessions. Its plugin is off by default because it needs the desktop app (macOS/Windows).
- **Handy**: my dictation app. It's for me, not for you; nothing to call.

In a cloud session, the local apps aren't reachable. Say so instead of faking their output.
