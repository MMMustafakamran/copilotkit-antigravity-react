import { type Page } from 'playwright';
import { type PageActionHandler, type PageRecordConfig, type ActionContext } from '../core/types';
import { sendPrompt, waitForAgentResponseCompletion, AgentSilentError, runStandardAction } from '../core/actions';
import { sleep } from '../core/overlays/cursor';
import { glideClick, glideTo } from '../core/glide-click';
import { checkpoint, mark, probeText } from '../core/timeline';
import { waitForUiOrRunEnd } from '../core/run-watch';
import { SELECTORS } from '../config/selectors.config';

/**
 * Page actions for Google Antigravity + React. Each one drives the feature its doc page
 * teaches and checks the effect the page promises. A missing effect calls ctx.fail, so a
 * broken page fails its take instead of passing quietly.
 */

async function settle(page: Page, msgCount: number, ctx: ActionContext): Promise<void> {
  try {
    await waitForAgentResponseCompletion(page, 2500, msgCount);
  } catch (e) {
    ctx.warn(`Reply did not complete cleanly: ${String(e).slice(0, 160)}`);
  }
}

/** Frontend Tools: the agent calls change_background and the page background changes. */
export const runFrontendToolsAction: PageActionHandler = async (page, config, _root, ctx) => {
  const bg = page.locator('[data-testid="frontend-tools-background"]');
  const before = await bg.getAttribute('data-background-value').catch(() => null);
  const msgCount = await sendPrompt(page, config.prompt, { timeoutMs: 15000 });
  const changed = await page
    .waitForFunction(
      (prev) => document.querySelector('[data-testid="frontend-tools-background"]')?.getAttribute('data-background-value') !== prev,
      before,
      { timeout: 60000 },
    )
    .then(() => true)
    .catch(() => false);
  if (!changed) ctx.fail('change_background never ran: the background did not change.');
  await settle(page, msgCount, ctx);
  await sleep(2500);
};

/** HITL: a picker appears in the chat, the user picks a slot, the run resumes. */
function pickSlotAction(slotLabel: string): PageActionHandler {
  return async (page: Page, config: PageRecordConfig, _root, ctx) => {
    const msgCount = await sendPrompt(page, config.prompt, { timeoutMs: 15000 });
    const slot = page.getByRole('button', { name: slotLabel }).first();
    const appeared = await slot.waitFor({ state: 'visible', timeout: 90000 }).then(() => true).catch(() => false);
    if (!appeared) {
      ctx.fail(`The time picker never appeared (no "${slotLabel}" button).`);
      return;
    }
    await glideTo(page, page.getByText('Book a call', { exact: false }).first(), 2500);
    await glideClick(page, slot);
    await sleep(1500);
    await settle(page, msgCount, ctx);
    await sleep(3000);
  };
}

export const runHitlAction = pickSlotAction('Tomorrow 2:00 PM');

/** Shared State: the UI writes a name into state, the agent reads it and writes a note back. */
export const runSharedStateAction: PageActionHandler = async (page, config, _root, ctx) => {
  const name = page.locator('[data-testid="pref-name"]');
  await glideClick(page, name);
  await name.pressSequentially('Zara', { delay: 120 });
  await name.blur();
  await sleep(1200);
  const msgCount = await sendPrompt(page, config.prompt, { timeoutMs: 15000 });
  const noted = await page
    .locator('[data-testid="notes-list"] li')
    .first()
    .waitFor({ state: 'visible', timeout: 90000 })
    .then(() => true)
    .catch(() => false);
  if (!noted) ctx.fail('set_notes never updated the notes panel.');
  await settle(page, msgCount, ctx);
  await glideTo(page, page.locator('[data-testid="notes-list"]'), 2500);
};

/** Inspector: run one turn, open the launcher, walk the panes the doc names. */
export const runInspectorAction: PageActionHandler = async (page, config, _root, ctx) => {
  const msgCount = await sendPrompt(page, config.prompt, { timeoutMs: 15000 });
  await settle(page, msgCount, ctx);
  const inspector = page.locator('cpk-web-inspector');
  if ((await inspector.count()) === 0) {
    ctx.fail('No <cpk-web-inspector> on the page.');
    return;
  }
  await glideClick(page, inspector.locator('button').first());
  await sleep(2500);
  for (const pane of ['Agent', 'AG-UI Events', 'Frontend Tools', 'Rich Threads']) {
    const link = inspector.getByText(pane, { exact: true }).first();
    if (await link.isVisible().catch(() => false)) {
      await glideClick(page, link);
      await sleep(3500);
    } else if (pane !== 'Frontend Tools') {
      ctx.warn(`Inspector pane "${pane}" not found.`);
    }
  }
};

/** Sub-Agents: the supervisor delegates; each sub-agent call lands in the delegation log mid-run. */
export const runSubagentsAction: PageActionHandler = async (page, config, _root, ctx) => {
  const sentAt = Date.now() - 5000; // the run POST may start while sendPrompt is still returning
  const msgCount = await sendPrompt(page, config.prompt, { timeoutMs: 15000 });
  const entries = page.locator('[data-testid="delegation-entry"]');
  // Stop waiting as soon as the run errors (e.g. "fetch failed" when the sub-agents server is down).
  const runError = page.locator('[data-testid="copilot-error-banner"]').or(page.getByText(/fetch failed|Agent error/i)).first();
  const outcome = await Promise.race([
    waitForUiOrRunEnd(page, entries.first(), { timeoutMs: 180000, sinceT: sentAt })
      .then((r) => (r.ui ? ('delegated' as const) : ('timeout' as const))),
    runError.waitFor({ state: 'visible', timeout: 180000 }).then(() => 'error' as const),
  ]).catch(() => 'timeout' as const);
  if (outcome !== 'delegated') {
    mark('error');
    if (outcome === 'error') await glideTo(page, runError, 2500).catch(() => {});
    await sleep(3000);
    ctx.fail(
      outcome === 'error'
        ? 'The run failed before any delegation (error shown in the chat).'
        : 'No delegation ever reached the log (agent.state.delegations stayed empty).',
    );
    return;
  }
  mark('action', 'first delegation in the log');
  await glideTo(page, entries.first(), 2000);
  // The supervisor goes quiet between sub-agents for longer than the settle grace: wait (bounded)
  // for the third sub-agent first.
  await page
    .locator('[data-testid="subagent-indicators"] [data-fired="true"]')
    .nth(2)
    .waitFor({ state: 'attached', timeout: 240000 })
    .catch(() => {});
  await settle(page, msgCount, ctx);
  const fired = await page
    .locator('[data-testid="subagent-indicators"] [data-fired="true"]')
    .evaluateAll((els) => els.map((e) => e.getAttribute('data-role')));
  if (fired.length < 3) ctx.warn(`Supervisor called only: ${fired.join(', ') || 'none'} (doc: research, write, critique).`);
  await glideTo(page, page.locator('[data-testid="delegation-count"]'), 1500);
  // Scroll the log (the wheel scrolls what is under the cursor) so every delegation is seen.
  await glideTo(page, entries.first(), 500);
  for (let i = 0; i < 4; i++) {
    await page.mouse.wheel(0, 250);
    await sleep(700);
  }
  await sleep(1500);
};

/** Open, close, and feedback: the sidebar starts closed, so open it with the page's own button first. */
export const runChatControlsAction: PageActionHandler = async (page, config, root, ctx) => {
  const open = page.getByRole('button', { name: 'Ask the assistant' }).first();
  if (await open.isVisible({ timeout: 10000 }).catch(() => false)) {
    mark('click', 'Ask the assistant');
    await glideClick(page, open);
    await sleep(1500);
  } else {
    ctx.warn('No "Ask the assistant" button on the page.');
  }
  await runStandardAction(page, config, root, ctx);
};

// Threads pages run with the CopilotKit Intelligence key. Runtime: frontend/app/api/copilotkit-threads
// (the headless page's server.ts). Threads persist per user between runs, so older rows can be listed.
const DRAWER_ROW = 'copilotkit-threads-drawer li[role="option"][data-thread-id]';
const promptHead = (config: PageRecordConfig) => config.prompt.slice(0, 24);

/** Threads Drawer: chat once, the thread is listed, New Conversation resets the chat, the row replays it. */
export const runThreadsDrawerAction: PageActionHandler = async (page, config, root, ctx) => {
  await page.locator('copilotkit-threads-drawer').first().waitFor({ state: 'attached', timeout: 30000 }).catch(() => {});
  await sleep(3000); // the drawer loads its list
  const rowsBefore = await page.locator(DRAWER_ROW).count();
  await runStandardAction(page, config, root, ctx);
  const mine = page.locator(DRAWER_ROW).filter({ hasText: promptHead(config) });
  const listed = await page
    .waitForFunction((n) => (document.querySelector('copilotkit-threads-drawer')?.shadowRoot
      ?.querySelectorAll('li[role="option"][data-thread-id]').length ?? 0) > n, rowsBefore, { timeout: 45000, polling: 500 })
    .then(() => true)
    .catch(() => false);
  void checkpoint('thread', 'the new conversation is listed in the drawer', async () => `${await page.locator(DRAWER_ROW).count()} row(s), was ${rowsBefore}`, {
    ok: () => listed,
  });
  if (!listed) {
    ctx.fail('The Threads Drawer did not list the new conversation.');
    return;
  }
  await sleep(4000); // the thread name fills in
  await glideTo(page, page.locator(DRAWER_ROW).first(), 2000);
  mark('click', 'New Conversation');
  await glideClick(page, page.getByText('New Conversation', { exact: true }).first());
  const userBubble = page.getByText(config.prompt, { exact: false }).first();
  const reset = await userBubble.waitFor({ state: 'hidden', timeout: 15000 }).then(() => true).catch(() => false);
  void checkpoint('new', '"New Conversation" clears the chat', async () => reset);
  if (!reset) ctx.fail('"New Conversation" did not reset the chat.');
  await sleep(2500);
  mark('click', 'reopen thread');
  const row = (await mine.count()) > 0 ? mine.first() : page.locator(DRAWER_ROW).first();
  await glideClick(page, row);
  const replayed = await userBubble.waitFor({ state: 'visible', timeout: 20000 }).then(() => true).catch(() => false);
  void checkpoint('replay', 'selecting the thread replays its history', () => probeText(page.getByText(config.prompt, { exact: false })));
  if (!replayed) ctx.fail('Selecting the thread in the drawer did not replay its conversation.');
  await sleep(4000);
};

/** Headless Threads: chat once, the useThreads sidebar lists it, selecting another row switches the chat, and back. */
export const runHeadlessThreadsAction: PageActionHandler = async (page, config, root, ctx) => {
  await runStandardAction(page, config, root, ctx);
  // The doc's ThreadSidebar: <div><button>{name}</button><button>Rename</button><button>Archive</button></div>
  const rows = page.locator('div:has(> button:text-is("Rename")) > button:first-child');
  const listed = await rows.first().waitFor({ state: 'visible', timeout: 45000 }).then(() => true).catch(() => false);
  void checkpoint('thread', 'the useThreads sidebar lists the thread (Rename / Archive row)', async () => `${await rows.count()} row(s)`, {
    ok: () => listed,
  });
  if (!listed) {
    ctx.fail('The chat ran, but the useThreads sidebar lists no threads.');
    return;
  }
  await sleep(4000); // the thread name fills in
  const userBubble = page.getByText(config.prompt, { exact: false }).first();
  const other = rows.filter({ hasNotText: promptHead(config) });
  if ((await other.count()) > 0) {
    mark('click', 'other thread');
    await glideClick(page, other.first());
    const switched = await userBubble.waitFor({ state: 'hidden', timeout: 20000 }).then(() => true).catch(() => false);
    void checkpoint('switch', 'selecting another thread switches the chat away from this one', async () => switched);
    if (!switched) ctx.fail('Selecting another thread in the sidebar did not switch the chat.');
    await sleep(3000);
  }
  mark('click', 'reopen thread');
  const mine = rows.filter({ hasText: promptHead(config) });
  await glideClick(page, (await mine.count()) > 0 ? mine.first() : rows.first());
  const replayed = await userBubble.waitFor({ state: 'visible', timeout: 20000 }).then(() => true).catch(() => false);
  void checkpoint('replay', 'selecting the thread replays its history', () => probeText(page.getByText(config.prompt, { exact: false })));
  if (!replayed) ctx.fail('Selecting the thread in the sidebar did not replay its conversation.');
  await sleep(4000);
};

/**
 * MCP Apps: the thing under test is the Excalidraw iframe the built-in MCPAppsActivityRenderer
 * draws. The model sometimes ends the run right after the tool call with no closing text; when the
 * iframe is on screen that silence is not a page failure; with no iframe it still fails.
 */
export const runMcpAppsAction: PageActionHandler = async (page, config, _root, ctx) => {
  const before = await sendPrompt(page, config.prompt, { timeoutMs: 15000 });
  const frame = page.locator('iframe').last();
  const drawn = await frame
    .waitFor({ state: 'visible', timeout: ctx.timeouts.replyStartMs })
    .then(() => true)
    .catch(() => false);
  void checkpoint('mcp-app', 'MCP App iframe rendered', () => drawn);
  if (!drawn) {
    await waitForAgentResponseCompletion(page, config.waitAfterPromptMs ?? 4000, before, undefined, {
      startTimeoutMs: 20000,
      streamTimeoutMs: ctx.timeouts.replyStreamMs,
    });
    ctx.fail('No MCP App rendered: the agent reply came without the Excalidraw iframe.');
    return;
  }
  await glideTo(page, frame, 1500);
  await waitForAgentResponseCompletion(page, 6000, before, undefined, { startTimeoutMs: 25000, streamTimeoutMs: ctx.timeouts.replyStreamMs })
    .catch((e) => {
      if (!(e instanceof AgentSilentError)) throw e;
      console.log('   MCP App iframe rendered; the agent ended without closing text.');
    });
  await glideTo(page, frame, 4000);
};

/**
 * Voice: the demo uses the real mic. The take's browser plays `fakeMicWav` (pages config) as its
 * microphone (Chromium fake-media flags); click Transcribe, let the prompt play, click Finish, the
 * runtime's transcription service fills the composer, then send it and wait for the reply.
 */
export const runVoiceMicAction: PageActionHandler = async (page, _config, _root, ctx) => {
  const startBtn = page.locator('button[aria-label="Transcribe"]').first();
  const finishBtn = page.locator('button[aria-label="Finish"]').first();
  const input = page.locator('[data-testid="copilot-chat-textarea"], textarea').first();
  const assistant = SELECTORS.assistantMessage;
  if (!(await startBtn.waitFor({ state: 'visible', timeout: 30000 }).then(() => true, () => false))) {
    mark('error', 'no mic button in the composer');
    ctx.fail('No mic (Transcribe) button in the composer: the runtime does not report audioFileTranscriptionEnabled.');
    return;
  }
  const msgCount = await page.locator(assistant).count();
  await glideClick(page, startBtn);
  mark('action', 'mic on: speaking the prompt');
  await finishBtn.waitFor({ state: 'visible', timeout: 10000 }).catch(() => {});
  await sleep(4000); // the wav: 0.3 s lead-in, ~2 s of speech, then silence
  await glideClick(page, finishBtn);
  mark('action', 'mic off: transcribing');
  let text = '';
  const until = Date.now() + 45000;
  while (Date.now() < until && !text) {
    text = (await input.inputValue().catch(() => '')).trim();
    if (!text) await sleep(500);
  }
  console.log(`   Transcribed: "${text}"`);
  if (!text) {
    mark('error', 'transcription left the composer empty');
    ctx.fail('Nothing was transcribed into the composer.');
    return;
  }
  await glideTo(page, input, 1500);
  await glideClick(page, page.locator(SELECTORS.chatSubmit).first());
  await waitForAgentResponseCompletion(page, 3000, msgCount, undefined, {
    startTimeoutMs: ctx.timeouts.replyStartMs,
    streamTimeoutMs: ctx.timeouts.replyStreamMs,
  }).catch((e) => ctx.warn(`Reply did not complete cleanly: ${String(e).slice(0, 160)}`));
  const reply = (await page.locator(assistant).last().innerText().catch(() => '')).trim();
  console.log(`   Reply: "${reply.slice(0, 200)}"`);
  if (!reply) ctx.fail(`No reply to the transcribed prompt "${text}".`);
  await glideTo(page, page.locator(assistant).last(), 2500);
};
