// 2026-12-04（作り直し W1）：_worker.js から移した定期処理（wrangler.jsonc の crons）。中身は変えていない。
import { runPrivacyCleanup } from '../privacy/cleanup.js';

export function handleScheduled(controller, env, context) {
  const scheduledAt = Number(controller?.scheduledTime) || Date.now();
  // X automated posting ended on 2026-11-15 (owner decision); only cleanup runs.
  context.waitUntil(runPrivacyCleanup(env, scheduledAt));
}
