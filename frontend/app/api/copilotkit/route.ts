import { HttpAgent } from "@ag-ui/client";
import {
  CopilotRuntime,
  createCopilotRuntimeHandler,
} from "@copilotkit/runtime/v2";
import type { NextRequest } from "next/server";

const runtime = new CopilotRuntime({
  agents: {
    antigravity_agent: new HttpAgent({
      url: process.env.AGENT_URL ?? "http://localhost:8000",
    }),
    // HARNESS: the shared-state page uses agent "shared-state-read-write" and never shows registering it. Backed by backend/shared_state_main.py on :8232.
    "shared-state-read-write": new HttpAgent({ url: "http://localhost:8232" }),
    // HARNESS: agent "tool-rendering": the page's Code tab route.ts registers it as HttpAgent(`${AGENT_URL}/<name>`) on the showcase agent_server (built on the unpublished agents._common). Here backed by backend/tool_rendering_main.py on :8234.
    "tool-rendering": new HttpAgent({ url: "http://localhost:8234" }),
    // HARNESS: the Sub-Agents page shows no frontend agent id or registration. "subagents" (showcase id) is backed by backend/subagents_main.py on :8233.
    subagents: new HttpAgent({ url: "http://localhost:8233" }),
    // HARNESS (R2): "headless-simple" (Headless UI) is in no route on its page. "reasoning-default" (Reasoning Messages): the page's Code tab route.ts registers it as HttpAgent(`${AGENT_URL}/<name>`) on the showcase agent_server (built on the unpublished agents._common). Its reasoning.py needs the unpublished REASONING_MODEL, so both use the quickstart agent.
    "headless-simple": new HttpAgent({ url: process.env.AGENT_URL ?? "http://localhost:8000" }),
    // HARNESS 2026-11-16: now the doc's own reasoning.py (backend/r6_main.py :8236), with REASONING_MODEL as _common sets it, not the quickstart agent.
    "reasoning-default": new HttpAgent({ url: "http://localhost:8236/reasoning-default" }),
    // HARNESS (R1): "agentic_chat", "prebuilt-sidebar", "prebuilt-popup": the page's Code tab route.ts registers it as HttpAgent(`${AGENT_URL}/<name>`) on the showcase agent_server (built on the unpublished agents._common). Here backed by the quickstart agent on :8231.
    agentic_chat: new HttpAgent({ url: "http://localhost:8231" }),
    "prebuilt-sidebar": new HttpAgent({ url: "http://localhost:8231" }),
    "prebuilt-popup": new HttpAgent({ url: "http://localhost:8231" }),
    // HARNESS (R6): "gen-ui-tool-based": the page's Code tab route.ts registers it as HttpAgent(`${AGENT_URL}/<name>`) on the showcase agent_server (built on the unpublished agents._common). Here backed by backend/r6_main.py :8236/tool-based.
    "gen-ui-tool-based": new HttpAgent({ url: "http://localhost:8236/tool-based" }),
    // HARNESS (R6): "readonly-state-agent-context": the page's Code tab route.ts registers it as HttpAgent(`${AGENT_URL}/<name>`) on the showcase agent_server (built on the unpublished agents._common). Here backed by backend/r6_main.py :8236/app-context.
    "readonly-state-agent-context": new HttpAgent({ url: "http://localhost:8236/app-context" }),
    // HARNESS: "hitl-in-chat": the page's Code tab route.ts registers it as HttpAgent(`${AGENT_URL}/<name>`) on the showcase agent_server (built on the unpublished agents._common). Here backed by the quickstart agent.
    "hitl-in-chat": new HttpAgent({
      url: process.env.AGENT_URL ?? "http://localhost:8000",
    }),
    // HARNESS (R3): multimodal-attachments and headless-threads use the placeholder agentId "my-agent"; "reasoning-custom" and "default" are in the Code tab route.ts (showcase agent_server). Backed by the quickstart agent on :8231.
    "my-agent": new HttpAgent({ url: "http://localhost:8231" }),
    "reasoning-custom": new HttpAgent({ url: "http://localhost:8236/reasoning-custom" }), // HARNESS 2026-11-16: the doc's reasoning.py, not the quickstart agent
    default: new HttpAgent({ url: "http://localhost:8231" }),
    // HARNESS: "frontend_tools" and "chat-customization-css" (Code-tab pages of Frontend Tools and CSS Customization): the page's Code tab route.ts registers it as HttpAgent(`${AGENT_URL}/<name>`) on the showcase agent_server (built on the unpublished agents._common). Here backed by the quickstart agent on :8231.
    frontend_tools: new HttpAgent({ url: "http://localhost:8231" }),
    "chat-customization-css": new HttpAgent({ url: "http://localhost:8231" }),
  },
});

const handler = createCopilotRuntimeHandler({
  runtime,
  basePath: "/api/copilotkit",
  mode: "single-route",
});

export const POST = (req: NextRequest) => handler(req);
