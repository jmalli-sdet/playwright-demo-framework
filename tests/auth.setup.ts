//
//  auth.setup.ts
//
//  Playwright "setup project" pattern. Before any browser-project runs, this
//  file logs in as the P1 user via the real /login UI and persists the
//  browser context's storageState (cookies + localStorage) to .auth/user.json.
//
//  Any spec that needs an authenticated session just opts in:
//
//      test.use({ storageState: AUTH_STATE_FILE });
//
//  Mirrors the reference suite's `preTestLoginBySpecificAccount(testAccount)` call, except
//  it happens once and is reused — which is faster and far more stable.
//
//  Resilience note:
//  automationexercise.com intermittently serves an anti-bot interstitial
//  ("One moment, please...") on /login that auto-reloads itself every 5
//  seconds until the challenge clears. Playwright's polling-based `.waitFor`
//  and `.toBeVisible` ride transparently across those reloads, so the fix
//  here is simply to give them a generous budget — 60s — and to raise the
//  test timeout to match. Historically this test used 15s, which was too
//  tight to clear even a single reload cycle, producing the hard failures
//  seen on chromium-fr-FR shard 2/4 (logs_46) and chromium-en-US shard 1/4
//  (logs_49).
//

import { test as setup, expect } from '@playwright/test';
import { P1_DEMO_ACCOUNT } from '../src/resources/TestData';
import { AUTH_STATE_FILE } from '../src/resources/AuthState';
import * as path from 'path';
import * as fs from 'fs';

/** Wait budget that comfortably spans multiple interstitial auto-reloads (~5s each). */
const ANTI_BOT_WAIT_MS = 60_000;

// Tag with every common filter so `--grep @P1` / `@P2` / `@smoke` / `@regression`
// still triggers this setup project (Playwright applies --grep to all projects,
// including setup dependencies).
setup('@setup @P1 @P2 @smoke @regression authenticate as P1 user and persist storageState',
    async ({ page }) => {
    // Needed because the two 60s waits below can, worst-case, stack on top of
    // each other before the challenge finally clears. Default per-test timeout
    // (90s in playwright.config.ts) is too tight for that worst case.
    setup.setTimeout(180_000);

    fs.mkdirSync(path.dirname(AUTH_STATE_FILE), { recursive: true });

    // domcontentloaded (not load) so we don't block on the interstitial's
    // auto-reload timer firing — we just want to start polling the DOM ASAP.
    await page.goto('/login', { waitUntil: 'domcontentloaded' });

    // Explicitly wait for the real login form before interacting with it.
    // If the page is currently showing the anti-bot interstitial, this
    // locator keeps polling across the interstitial's self-reloads until
    // the real form is rendered.
    const emailInput = page.getByTestId('login-email');
    await emailInput.waitFor({ state: 'visible', timeout: ANTI_BOT_WAIT_MS });

    await emailInput.fill(P1_DEMO_ACCOUNT.email);
    await page.getByTestId('login-password').fill(P1_DEMO_ACCOUNT.password);
    await page.getByTestId('login-button').click();

    // After successful login the nav shows "Logged in as <name>".
    // The same anti-bot interstitial can appear post-submit, so give this
    // check the same generous budget — `toBeVisible` also polls across
    // reloads, so it will succeed as soon as the real home page lands.
    await expect(page.getByText(/Logged in as/i)).toBeVisible({ timeout: ANTI_BOT_WAIT_MS });

    await page.context().storageState({ path: AUTH_STATE_FILE });
    console.log(`[auth.setup] storageState persisted → ${AUTH_STATE_FILE}`);
    });
