# Google Antigravity + react harness

<!-- GENERATED from registry.json by 2-shared/qa-kit/registry.py. Do not edit: change the registry entry. -->

Docs QA harness for CopilotKit + Google Antigravity (react): https://docs.copilotkit.ai/google-antigravity. One route per doc page, doc code verbatim, one clip per working page. The goal is to find doc defects; fixes that hide one are banned.

## Rules

`.qa/` is the vendored copy of the shared tooling and rules (written by the sync script; never edit it here). Only the core is always loaded; open the pack for the job at hand.

@.qa/rules/CORE.md

- Building or changing a page, probing, findings: [.qa/rules/packs/build.md](.qa/rules/packs/build.md)
- Recorder actions and clips: [.qa/rules/packs/clip.md](.qa/rules/packs/clip.md)
- Doc drift and versions: [.qa/rules/packs/drift.md](.qa/rules/packs/drift.md)

Every clip is watched by a person before it is uploaded. Never review, score or summarise a recorded clip, and never build anything that does.

## This harness

- Ports (never 3000 / 8000):
  - **3230**: frontend (Next.js; Copilot Runtime at /api/copilotkit*)
  - **8231**: quickstart agent (backend/main.py)
  - **8232**: Shared State agent (backend/shared_state_main.py; also Render agent state)
  - **8233**: Sub-agents supervisor (backend/subagents_main.py)
  - **8234**: Tool Call Rendering agent (backend/tool_rendering_main.py)
  - **8235**: A2UI / JSON Render / Hashbrown / Open Generative UI agents (backend/r5_main.py)
  - **8236**: Components as Tools, Agent Read-Only Context, Reasoning agents (backend/r6_main.py)
- Keys: `GEMINI_API_KEY`, `OPENAI_API_KEY`, `CPK_INTELLIGENCE_API_KEY`. Names in `.env.example`; values in gitignored env files locally and GitHub secrets in CI. Never print or commit them.
- No Gemini key yet: Antigravity runs only on Gemini, so agent pages fail until a GOOGLE_API_KEY / GEMINI_API_KEY secret is added; not filmed until then.
- `npm run dev` never type-checks: TS errors are build-only findings.
- The doc's port 8000 is overridden with `--port` and its own `AGENT_URL`.
- Guide pages' agents are registered in `frontend/app/api/copilotkit*/route.ts`.
- Env files: backend/.env (GEMINI_API_KEY, ANTIGRAVITY_WORKSPACE, ANTIGRAVITY_SAVE_DIR), frontend env (CPK_INTELLIGENCE_API_KEY, OPENAI_API_KEY for Voice transcription).
- Start everything: `bash start-all.sh`. Recorder: `autorecorder/` (`npm run record -- --pages=<id>`, `doctor`); `autorecorder/core/` is generated, never edited here.
- `assignment.json` is the single record per page: status, findings, and for a working page its clip.

## Working from this repo alone

The rules mention files of the pipeline workspace (`registry.json`, `2-shared/qa-kit/sync.sh`, `registry.py`, `3-output/`). Without that workspace:
- Shared tools are in `.qa/`: `python .qa/pages/deliver.py`, `node .qa/tools/drift.mjs`, `npx tsx ../.qa/tools/probe.mts` (from `autorecorder/`).
- Put downloaded CI runs and approved clips in `out/<YYYY-MM-DD>/runs/` and `out/<YYYY-MM-DD>/deliver/` (gitignored), in place of `3-output/<date>/`.
- Ports, CI settings, the rules and `autorecorder/core/` are set in the pipeline workspace: never edit them here; ask the owner.
