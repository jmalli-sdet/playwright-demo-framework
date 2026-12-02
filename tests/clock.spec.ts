//
//  clock.spec.ts
//
//  Demonstrates page.clock — freeze + fast-forward + resume. Used in
//  production tests to validate time-sensitive UI (promo countdowns, token
//  expiry warnings, scheduled flags) without actually waiting.
//

import { test, expect } from '@playwright/test';
import { Description, Jira, Priority } from '@jmalli-sdet/playwright-foundation/annotations';
import { ClockHelper } from '@jmalli-sdet/playwright-foundation/helpers';

// ── Test fixtures ────────────────────────────────────────────────────────────
//
// A single named "frozen moment" the whole spec file reuses. Chosen under
// four constraints:
//   1. UTC (`Z`)                — stable across projects with different
//                                 timezoneId (en-US, fr-FR, ja-JP).
//   2. Not near a DST boundary  — adding/subtracting an hour never crosses
//                                 a spring-forward / fall-back transition.
//   3. Round hour, no rollover  — +1h stays in the same day/month/year, so
//                                 prefix assertions are trivial.
//   4. Plausible real-world     — not epoch-0 or year-9999, which some
//                                 browser APIs clamp.
//
// `ADVANCE_HOURS` is the amount the fast-forward test moves the clock by.
// Both expected prefixes below are *derived* from these two constants, so
// swapping the moment only requires a single-line edit.
const FROZEN_MOMENT_UTC = '2026-01-15T10:00:00Z';
const ADVANCE_HOURS     = 1;

/** First 16 chars of an ISO-8601 string = "YYYY-MM-DDTHH:MM". */
const isoMinutePrefix = (d: Date): string => d.toISOString().slice(0, 16);

const FROZEN_PREFIX    = isoMinutePrefix(new Date(FROZEN_MOMENT_UTC));
const ADVANCED_PREFIX  = isoMinutePrefix(new Date(new Date(FROZEN_MOMENT_UTC).getTime() + ADVANCE_HOURS * 60 * 60 * 1_000));
const ADVANCE_DURATION = `${String(ADVANCE_HOURS).padStart(2, '0')}:00:00`; // hh:mm:ss for ClockHelper.fastForward

test.describe('Clock mocking — @P2 @clock', { tag: ['@P2', '@regression', '@clock'] }, () => {

    test('P2 | CLOCK | Install clock → Date.now reads the frozen moment',
        async ({ page }, testInfo) => {
            Description(testInfo, 'page.clock.install freezes the browser clock so time-dependent code sees a deterministic moment.');
            Jira(testInfo, 'DEMO-1201');
            Priority(testInfo, 'P2');

            await ClockHelper.install(page, FROZEN_MOMENT_UTC);
            await page.goto('/');

            const browserNow = await page.evaluate(() => new Date().toISOString());
            expect(browserNow.startsWith(FROZEN_PREFIX)).toBeTruthy();
        });

    test('P2 | CLOCK | fastForward advances the frozen clock instantly',
        async ({ page }, testInfo) => {
            Description(testInfo, 'page.clock.fastForward advances time without a real-world wait.');
            Jira(testInfo, 'DEMO-1202');
            Priority(testInfo, 'P2');

            await ClockHelper.install(page, FROZEN_MOMENT_UTC);
            await page.goto('/');
            await ClockHelper.fastForward(page, ADVANCE_DURATION);

            const browserNow = await page.evaluate(() => new Date().toISOString());
            expect(browserNow.startsWith(ADVANCED_PREFIX)).toBeTruthy();
        });
});
