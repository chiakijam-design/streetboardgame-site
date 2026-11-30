import { expect, test as base } from '@playwright/test';
import { installTestNetworkGuard, isGoogleAnalyticsRequest } from '../helpers/test-network-guard.mjs';
export { isGoogleAnalyticsRequest };

export const test = base.extend({
  // A service worker must not bypass the context's route interception.
  serviceWorkers: 'block',
  analyticsBlocker: [async ({ context }, use) => {
    const guard = await installTestNetworkGuard(context);
    try { await use(guard.state); } finally { await guard.dispose(); }
  }, { auto: true }],
});
export { expect };

// 2026-11-30: share buttons outside the top three live in the "more ways" panel. Open it when closed.
export async function openMoreShare(scope) {
  const more = scope.locator('[data-result-share-more]');
  if (!(await more.evaluate((detail) => detail.open))) await more.locator(':scope > summary').click();
  await expect(more).toHaveAttribute('open', '');
}
