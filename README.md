# copilotkit-antigravity-react: CopilotKit docs QA (Google Antigravity, React)

QA harness for https://docs.copilotkit.ai/google-antigravity. Every reachable doc page has a route in a real Next.js app with the doc's snippets pasted **verbatim**; every page that works as documented gets a clip of a reader following it. Defects are listed in [FINDINGS.md](FINDINGS.md). The only allowed edits are marked `CHANGED:`, `ADDED:` or `HARNESS`.

## Layout

```
backend/        Google Antigravity agents over AG-UI (ag-ui-antigravity, FastAPI):
                main.py 8231 (quickstart), shared_state_main 8232, subagents_main 8233,
                tool_rendering_main 8234, r5_main 8235 (A2UI, JSON Render, Hashbrown, Open Generative UI),
                r6_main 8236 (Components as Tools, Agent Read-Only Context, Reasoning)
frontend/       Next.js app (3230), one route per doc page; Copilot Runtime at /api/copilotkit*
autorecorder/   clip recorder (config/pages.config.ts, actions/); films only ✅ pages
doc-snapshot/   docs snapshot used by the drift check
assignment.json per-page status, findings and clip links
start-all.sh    starts every server on the harness ports (never 3000 / 8000)
```

## Run

1. `backend/.env`: `GEMINI_API_KEY=...`; `frontend/.env.local`: `AGENT_URL=http://localhost:8231` (see `.env.example`). Threads pages also need `CPK_INTELLIGENCE_API_KEY`, the Voice page `OPENAI_TRANSCRIPTION_API_KEY`.
2. `cd backend && uv sync`, `cd frontend && npm install`, then `bash start-all.sh`.
3. Open http://localhost:3230 (quickstart) or http://localhost:3230/<route>.
