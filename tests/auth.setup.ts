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
//  (`<title>One moment, please...</title>`) that auto-reloads every ~5s.
//  Passive `.waitFor` polling rides across self-reloads BUT on GitHub Actions
//  runner IPs the challenge frequently persists for 2–3 minutes straight,
//  outlasting a plain 60s budget. We therefore combine two strategies:
//
//    1. A generous per-wait budget (180s).
//    2. Active recovery: if we're still on the interstitial after ~45s, issue
//       a fresh `page.goto(url)` — a new TLS session can land on a different
//       Cloudflare edge or get a fresh challenge token, which is what
//       actually breaks us through when passive waiting won't.
//
//  History: logs_46/49 failed at 15s (one reload cycle); logs_53 failed at
//  60s (passive wait, 3 retries, challenge held for 3+ min). This revision
//  (active recovery at 180s/wait) is sized to survive the logs_53 scenario.

import { test as setup, type Page, type Locator } from '@playwright/test';
import { P1_DEMO_ACCOUNT } from '../src/resources/TestData';
import { AUTH_STATE_FILE, clearAutBlockedFlag, markAutBlocked } from '../src/resources/AuthState';
import { STEALTH_INIT_SCRIPT } from '../src/utils/extensions/StealthInit';
import * as path from 'path';
import * as fs from 'fs';

const ANTI_BOT_WAIT_MS   = 180_000;   // 3 min per wait
const RENAV_AFTER_MS     = 45_000;    // re-goto if still on interstitial this long
const POLL_SLICE_MS      = 3_000;     // short slices so we can re-check title often
const INTERSTITIAL_TITLE = /one moment/i;

/**
 * Wait for `locator` to become visible, actively recovering from the
 * automationexercise.com anti-bot interstitial. Falls back to re-navigating
 * to `url` if the interstitial persists past `RENAV_AFTER_MS` — this creates
 * a fresh request that can hit a different Cloudflare edge / challenge state.
 */
async function waitForWithInterstitialRecovery(
    page: Page,
    locator: Locator,
    url: string,
    label: string,
    budgetMs: number = ANTI_BOT_WAIT_MS,
): Promise<void> {
    const deadline     = Date.now() + budgetMs;
    let   lastReNavAt  = Date.now();
    let   reNavCount   = 0;

    while (Date.now() < deadline) {
        try {
            // Short poll slice — if it succeeds we're done.
            await locator.waitFor({ state: 'visible', timeout: POLL_SLICE_MS });
            if (reNavCount > 0) {
                console.log(`[auth.setup] ${label} visible after ${reNavCount} recovery re-nav(s).`);
            }
            return;
        } catch {
            const title          = await page.title().catch(() => '');
            const onInterstitial = INTERSTITIAL_TITLE.test(title);
            const stuck          = Date.now() - lastReNavAt > RENAV_AFTER_MS;

            if (onInterstitial && stuck) {
                reNavCount += 1;
                console.log(
                    `[auth.setup] Interstitial persistent (title="${title}") — ` +
                    `re-navigating to ${url} (recovery #${reNavCount})…`,
                );
                await page
                    .goto(url, { waitUntil: 'domcontentloaded', timeout: 60_000 })
                    .catch((e) => console.log(`[auth.setup] recovery goto failed: ${e.message}`));
                lastReNavAt = Date.now();
            }
            // else: let the interstitial's own 5s self-reload keep running.
        }
    }

    const finalTitle = await page.title().catch(() => 'unknown');
    throw new Error(
        `[auth.setup] ${label} not visible after ${budgetMs}ms ` +
        `(final page title: "${finalTitle}", recovery re-navs: ${reNavCount}). ` +
        `automationexercise.com anti-bot challenge is holding this IP longer than our budget.`,
    );
}

// Tag with every common filter so `--grep @P1` / `@P2` / `@smoke` / `@regression`
// still triggers this setup project (Playwright applies --grep to all projects,
// including setup dependencies).
/**
 * Marker substring used both when we throw from `waitForWithInterstitialRecovery`
 * and when we check caught errors here. Keep these in sync.
 */
const ANTI_BOT_ERROR_MARKER = 'anti-bot challenge is holding this IP';

setup('@setup @P1 @P2 @smoke @regression authenticate as P1 user and persist storageState',
    async ({ page }) => {
    // Sized for worst case: 2 waits × 180s + browser startup + form fill + goto
    // overhead + recovery re-navs. Per-test default (180s) is too tight.
    setup.setTimeout(420_000);

    fs.mkdirSync(path.dirname(AUTH_STATE_FILE), { recursive: true });

    // Apply stealth evasions BEFORE the first navigation. Low-cost "don't make
    // this worse" hardening; the heavy lifting against the interstitial still
    // relies on waitForWithInterstitialRecovery below.
    await page.context().addInitScript(STEALTH_INIT_SCRIPT);

    try {
        // domcontentloaded (not load) so we don't block on the interstitial's
        // auto-reload timer firing — we just want to start polling the DOM ASAP.
        await page.goto('/login', { waitUntil: 'domcontentloaded' });

        // Wait for the real login form, actively re-navigating if the
        // interstitial hangs around.
        const emailInput = page.getByTestId('login-email');
        await waitForWithInterstitialRecovery(page, emailInput, '/login', 'login form');

        await emailInput.fill(P1_DEMO_ACCOUNT.email);
        await page.getByTestId('login-password').fill(P1_DEMO_ACCOUNT.password);
        await page.getByTestId('login-button').click();

        // Post-submit, the AUT 302s to `/`. Same interstitial can re-appear
        // there; recovery target is `/` not `/login`.
        const loggedInBanner = page.getByText(/Logged in as/i);
        await waitForWithInterstitialRecovery(page, loggedInBanner, '/', '"Logged in as" banner');

        await page.context().storageState({ path: AUTH_STATE_FILE });
        clearAutBlockedFlag();
        console.log(`[auth.setup] storageState persisted → ${AUTH_STATE_FILE}`);
    } catch (e) {
        const message = (e as Error)?.message ?? String(e);

        // If this is the specific "Cloudflare held this IP longer than our
        // budget" case — i.e. the anti-bot wall we cannot reasonably break
        // through from a GitHub Actions runner — degrade GRACEFULLY: write a
        // sentinel so downstream tests show as SKIPPED (with a clear reason)
        // instead of cascading into a wall of red "did not run" errors.
        //
        // Anything else is a genuine bug and must surface as a failure.
        if (message.includes(ANTI_BOT_ERROR_MARKER)) {
            markAutBlocked(message);
            console.log(
                '[auth.setup] ⚠️  AUT (automationexercise.com) is blocking this CI runner IP via ' +
                'its anti-bot interstitial. Setup will PASS and downstream tests will be SKIPPED ' +
                'with this reason instead of failing — see ' +
                '.auth/aut-blocked.flag.json and src/testSteps/base/UITestBase.ts beforeEach.',
            );
            return;
        }

        throw e;
    }
    });