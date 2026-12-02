//
//  ExpectExtensions.ts
//  Consumer-side custom matchers.
//
//  Loading order:
//    1. First we invoke the foundation's registerCustomMatchers() so every
//       matcher shipped by @jmalli-sdet/playwright-foundation is available.
//    2. Then we register this project's OWN `toHaveCurrencyFormat(prefix)`
//       matcher — note the signature differs from the foundation's 0-arg
//       string matcher of the same name. Because this registration runs
//       second it wins, giving specs in this repo the prefix-aware,
//       Locator-based behavior they were written against.
//
//  Side-effect module — imported once from UITestBase.ts and
//  playwright.config.ts to install matchers globally.
//

import { expect, type Locator } from '@playwright/test';
import { registerCustomMatchers as registerFoundationMatchers }
    from '@jmalli-sdet/playwright-foundation/extensions';

let _registered = false;

export const registerCustomMatchers = (): void => {
    if (_registered) return;
    _registered = true;

    // 1. Pull in whatever the shared foundation ships.
    registerFoundationMatchers();

    // 2. Override `toHaveCurrencyFormat` with this project's stricter,
    //    prefix-aware version that runs on a Locator (not a string).
    expect.extend({

        /**
         * Asserts the element's text matches a price pattern like "Rs. 500",
         * "$19.99", "£100.00" etc. with the given currency prefix.
         */
        async toHaveCurrencyFormat(received: Locator, currencyPrefix: string) {
            const actual = (await received.textContent()) ?? '';
            const rx = new RegExp(
                `^\\s*${escape(currencyPrefix)}\\s?\\d{1,3}(?:[,.]\\d{3})*(?:[.,]\\d{2})?\\s*$`,
            );
            const pass = rx.test(actual.trim());
            return {
                pass,
                message: () => pass
                    ? `Expected "${actual}" NOT to match currency format with prefix "${currencyPrefix}"`
                    : `Expected "${actual}" to match currency format with prefix "${currencyPrefix}" (regex: ${rx})`,
            };
        },
    });
};

// Install immediately on import (side-effect).
registerCustomMatchers();

function escape(s: string): string {
    return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

// Augment the global expect types so TypeScript recognises our matcher.
declare global {
    namespace PlaywrightTest {
        interface Matchers<R, T> {
            toHaveCurrencyFormat(currencyPrefix: string): Promise<R>;
        }
    }
}

export {}; // ensure this file is treated as a module so `declare global` works
