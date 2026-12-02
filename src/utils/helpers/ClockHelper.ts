//
//  ClockHelper.ts
//  Thin consumer-side shim over the foundation's ClockHelper.
//
//  The published @jmalli-sdet/playwright-foundation@^0.2.0 exposes
//  `ClockHelper.install/fastForward/uninstall`. This project's existing specs
//  (tests/clock.spec.ts etc.) were written against the older in-repo API —
//  `freezeAt/advance/resume/pause` — so we re-export those names here as a
//  stable adapter.  New code should prefer the foundation API directly:
//
//      import { ClockHelper } from '@jmalli-sdet/playwright-foundation/helpers';
//

import type { Page } from '@playwright/test';
import { ClockHelper as FoundationClockHelper } from '@jmalli-sdet/playwright-foundation/helpers';

export class ClockHelper {

    /** Freeze the browser's clock at a specific moment. */
    static async freezeAt(page: Page, isoDate: string): Promise<void> {
        await FoundationClockHelper.install(page, isoDate);
    }

    /** Advance the frozen clock by `ms` milliseconds without waiting in real time. */
    static async advance(page: Page, ms: number): Promise<void> {
        // Playwright's page.clock.fastForward accepts number (= ms) or 'mm:ss' /
        // 'hh:mm:ss'. The foundation's wrapper is typed `string`-only, so we fall
        // through to the raw API here. TODO: widen the foundation signature to
        // `number | string` and route through it instead.
        await page.clock.fastForward(ms);
    }

    /** Resume real-time progression. */
    static async resume(page: Page): Promise<void> {
        await FoundationClockHelper.uninstall(page);
    }

    /** Pause the clock at its current moment. */
    static async pause(page: Page): Promise<void> {
        await page.clock.pauseAt(new Date());
    }
}
