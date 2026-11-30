/**
 * Page id -> action. Pages not listed run the standard prompt-and-reply take.
 * Google Antigravity + React. Only working pages are filmed; a take that fails is not delivered.
 */
import { type ActionContext, type PageActionHandler, type PageRecordConfig } from '../core/types';
import { runStandardAction } from '../core/actions';
import { type Page } from 'playwright';

import { waitForPageReady } from '../core/page-ready';
import {
  runChatControlsAction,
  runFrontendToolsAction,
  runHeadlessThreadsAction,
  runHitlAction,
  runInspectorAction,
  runMcpAppsAction,
  runSharedStateAction,
  runSubagentsAction,
  runThreadsDrawerAction,
  runVoiceMicAction,
} from './antigravity.actions';

/** Keys are page ids from `config/pages.config.ts`. Doctor flags any orphans. */
export const ACTION_MAP: Record<string, PageActionHandler> = {
  'frontend-tools': runFrontendToolsAction,
  'human-in-the-loop': runHitlAction,
  'shared-state': runSharedStateAction,
  inspector: runInspectorAction,
  subagents: runSubagentsAction,
  'chat-controls': runChatControlsAction,
  voice: runVoiceMicAction, // spoken through the fake mic (fakeMicWav)
  'threads-drawer': runThreadsDrawerAction,
  'headless-threads': runHeadlessThreadsAction,
  // The MCP App iframe is the result, even when the agent adds no closing text.
  'mcp-apps': runMcpAppsAction,
};

export async function executePageAction(
  page: Page,
  config: PageRecordConfig,
  rootPath: string,
  ctx: ActionContext,
): Promise<void> {
  if (!config.docOnly) await waitForPageReady(page, { label: config.id });

  const handler = ACTION_MAP[config.id] ?? runStandardAction;
  await handler(page, config, rootPath, ctx);
}
