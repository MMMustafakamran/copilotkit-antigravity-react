#!/usr/bin/env bash
# CHANGED: starts the Google Antigravity + React harness on its own ports (QA-RULES §4: never 3000/8000).
#   8231 quickstart agent (backend/main.py; doc command `uv run uvicorn main:app --port 8000`)
#   8232 Shared State agent           8233 Sub-agents supervisor     8234 Tool Call Rendering agent
#   8235 A2UI / JSON Render / Hashbrown / Open Generative UI agents (backend/r5_main.py)
#   8236 Components as Tools, Agent Read-Only Context, Reasoning agents (backend/r6_main.py)
#   3230 Next.js frontend; Copilot Runtime at /api/copilotkit (AGENT_URL in frontend/.env.local, the doc's own override)
# Backends use --env-file because the doc's main.py never loads .env (FINDINGS.md #1).
cd "$(dirname "$0")"
mkdir -p logs
(cd backend && uv run --env-file .env uvicorn main:app --host 0.0.0.0 --port 8231 > ../logs/backend-8231.log 2>&1) &
# ── PAGE AGENTS: one line per page backend (ports 8232-8236)
(cd backend && uv run --env-file .env uvicorn shared_state_main:app --host 0.0.0.0 --port 8232 > ../logs/backend-8232.log 2>&1) &  # shared state, render agent state
# CHANGED: agents/subagents.py imports httpx, which the page's install step never names (FINDINGS.md #49)
(cd backend && uv run --env-file .env --with httpx uvicorn subagents_main:app --host 0.0.0.0 --port 8233 > ../logs/backend-8233.log 2>&1) &  # sub-agents
(cd backend && uv run --env-file .env uvicorn tool_rendering_main:app --host 0.0.0.0 --port 8234 > ../logs/backend-8234.log 2>&1) &  # tool call rendering
# CHANGED: the A2UI agent files import ag_ui_a2ui_toolkit and httpx, which no install step on those pages names
(cd backend && uv run --env-file .env --with ag-ui-a2ui-toolkit --with httpx uvicorn r5_main:app --host 0.0.0.0 --port 8235 > ../logs/backend-8235.log 2>&1) &  # a2ui, json render, hashbrown, open gen ui
(cd backend && uv run --env-file .env uvicorn r6_main:app --host 0.0.0.0 --port 8236 > ../logs/backend-8236.log 2>&1) &  # tool-based, app context, reasoning
# ── END PAGE AGENTS
# CHANGED: the Voice page's transcription-service.ts reads OPENAI_TRANSCRIPTION_API_KEY (the page never says to set it); same OpenAI key.
export OPENAI_TRANSCRIPTION_API_KEY="${OPENAI_TRANSCRIPTION_API_KEY:-${OPENAI_API_KEY:-}}"
(cd frontend && npm run dev > ../logs/frontend-3230.log 2>&1) &
wait
