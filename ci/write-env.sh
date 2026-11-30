#!/usr/bin/env bash
# CI only: writes this repo's env files from the job's secrets (never logged). Called by the
# generated .github/workflows/daily.yml; this file is the repo-specific part of that workflow.
set -eu
# Google Antigravity runs only on Gemini; the doc's main.py reads GEMINI_API_KEY (agents/_common.py also
# accepts GOOGLE_API_KEY). Written from whichever secret is set; servers still start without it.
KEY="${GEMINI_API_KEY:-${GOOGLE_API_KEY:-}}"
[ -n "$KEY" ] || echo "::warning::no GEMINI_API_KEY / GOOGLE_API_KEY secret: the Antigravity agents start but every model call fails"
printf 'GEMINI_API_KEY=%s\n' "$KEY" > backend/.env
printf 'AGENT_URL=http://localhost:8231\n' > frontend/.env.local
# Threads pages (Intelligence): optional; without it those pages show the doc's no-key behaviour.
if [ -n "${CPK_INTELLIGENCE_API_KEY:-}" ]; then printf 'CPK_INTELLIGENCE_API_KEY=%s\n' "$CPK_INTELLIGENCE_API_KEY" >> frontend/.env.local; fi
# CHANGED: Voice page transcription key (doc: OPENAI_TRANSCRIPTION_API_KEY), from the OpenAI key.
printf 'OPENAI_TRANSCRIPTION_API_KEY=%s\n' "${OPENAI_API_KEY:-}" >> frontend/.env.local
# CHANGED: agents/_common.py defaults its workspace and save dir under /data, which a CI runner can't create;
# its own env overrides point them at /tmp.
printf 'ANTIGRAVITY_WORKSPACE=/tmp/antigravity/ws\nANTIGRAVITY_SAVE_DIR=/tmp/antigravity/sessions\n' >> backend/.env
mkdir -p /tmp/antigravity/ws /tmp/antigravity/sessions
# CHANGED: the doc's main.py hardcodes workspaces=["/srv/agents/w1"]; /srv needs root on Linux.
sudo mkdir -p /srv/agents/w1 && sudo chown -R "$(id -un)" /srv/agents
