#!/usr/bin/env bash
# Installs the Claude Code tools for this repo at user scope on your own computer,
# so they work in every project, not just this repo.
# Run it once: bash install-local.sh
set -u

add() { # marketplace repo, plugin@marketplace
  claude plugin marketplace add "$1" || true
  claude plugin install "$2" || true
}

add anthropics/claude-plugins-official frontend-design@claude-plugins-official
add mksglu/context-mode            context-mode@context-mode
add blader/humanizer               humanizer@humanizer
add pierridotite/web-agent-testers web-agent-testers@web-agent-testers
add haydenschmitty/floorplan       floorplan@floorplan
add wespreadjam/openaeo            openaeo@jam
add dmitribogatenkov/briefproof    briefproof@briefproof
add heygen-com/hyperframes         hyperframes@hyperframes

# Voicebox MCP server (works while the Voicebox app is running)
claude mcp add --scope user --transport http voicebox http://127.0.0.1:17493/mcp \
  --header "X-Voicebox-Client-Id: claude-code" || true

cat <<'MSG'

Done. These are separate desktop apps to install yourself if you want them:
  Handy (dictation):    brew install --cask handy   |  winget install cjpais.Handy
  Voicebox:             https://github.com/jamiepine/voicebox (releases)
  ego-lite (browser):   https://github.com/citrolabs/ego-lite, then: npx skills add citrolabs/ego-lite
  ComfyUI:              pip install comfy-cli && comfy install
  ACE-Step 1.5:         git clone https://github.com/ACE-Step/ACE-Step-1.5 && cd ACE-Step-1.5 && uv sync
MSG
