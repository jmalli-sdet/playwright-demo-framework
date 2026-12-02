//
//  UITestBase.ts
//  playwright-demo-framework — consumer-side extension of the shared foundation.
//
//  = Nike consumer app that depends on the `mpe.foundation.ui-testing` plugin:
//    this file is the equivalent of a consumer repo's `UITestBase.kt` that
//    extends `UITestingFactory.createUITesting(...)` and adds app-specific
//    page objects / API clients on top.
//
//  The rule chain (UncaughtExceptionRule → DisabledTestRule → NotificationsRule
//  → BotProtectionHeaderRule → ad-blocker → TestWatcherRule) is now owned by
//  `@jmalli-sdet/playwright-foundation` — pinned via `^0.2.0` in package.json.
//  Everything below is purely consumer-owned: feature `*Steps` fixtures,
//  API clients, test-data, and the per-test region setup hook.
//

import type { APIRequestContext } from '@playwright/test';
import {
    createUITestBase,
    expect,
    type Page,
    type BrowserContext,
} from '@jmalli-sdet/playwright-foundation/base';
import { setRegion }                      from '@jmalli-sdet/playwright-foundation/helpers';
import { applyPdpConfigurationRule }      from '@jmalli-sdet/playwright-foundation/rules';
import { BrowserContextWrapper }          from '@jmalli-sdet/playwright-foundation/wrappers';

// Register this project's custom matchers (toHaveCurrencyFormat('Rs.') etc.).
// Side-effect import — the file calls registerCustomMatchers() on load.
import '../../utils/extensions/ExpectExtensions';
import { STEALTH_INIT_SCRIPT } from '../../utils/extensions/StealthInit';

// ── Resources (= resources/ in reference) ──────────────────────────────────────────
import { TestData }            from '../../resources/TestData';
import { readAutBlockedFlag }  from '../../resources/AuthState';

// ── API clients (= utils/api/clients/ in reference) ───────────────────────────────
import { AuthorizationApiClient } from '../../utils/api/clients/AuthorizationApiClient';
import { UserAccountApiClient }    from '../../utils/api/clients/UserAccountApiClient';

// ── Feature steps (= testSteps/<area>/<Area>Steps in reference) ───────────────────
import { LoginSteps }            from '../login/LoginSteps';
import { SearchSteps }           from '../search/SearchSteps';
import { ProductDisplaySteps }   from '../productDetail/ProductDisplaySteps';
import { CheckoutSteps }         from '../checkout/CheckoutSteps';
import { ProfileSteps }          from '../profile/ProfileSteps';
import { NavBarSteps }           from '../navigation/NavBarSteps';
import { MemberHomeSteps }       from '../memberHome/MemberHomeSteps';
import { ShopHomeSteps }         from '../shopHome/ShopHomeSteps';
import { SettingSteps }          from '../settings/SettingSteps';
import { OnboardingSteps }       from '../onboarding/OnboardingSteps';
import { DeeplinkSteps }         from '../deeplinking/DeeplinkSteps';
import { FavoritesSteps }        from '../favorites/FavoritesSteps';
import { UserLocaleConfigurationSteps } from '../userLocaleConfiguration/UserLocaleConfigurationSteps';

/**
 * Fixture set exposed to every test in the framework.
 *
 * Direct Reference analog:
 *     protected val testData = TestData()
 *     protected val loginSteps = LoginSteps()
 *     protected val checkoutSteps = CheckoutSteps(composeTestRule)
 *     ...
 */
type UIFixtures = {
    // resources + api
    testData: TestData;
    authApi: AuthorizationApiClient;
    userAccountApi: UserAccountApiClient;

    // foundation wrapper — thin helper over the raw BrowserContext for steps
    // that need per-context ops (grantPermissions, clearCookies, setLocale, ...)
    browserContextWrapper: BrowserContextWrapper;

    // feature steps (= *Steps.kt classes)
    loginSteps:          LoginSteps;
    searchSteps:         SearchSteps;
    productDisplaySteps: ProductDisplaySteps;
    checkoutSteps:       CheckoutSteps;
    profileSteps:        ProfileSteps;
    navBarSteps:         NavBarSteps;
    memberHomeSteps:     MemberHomeSteps;
    shopHomeSteps:       ShopHomeSteps;
    settingSteps:        SettingSteps;
    onboardingSteps:     OnboardingSteps;
    deeplinkSteps:       DeeplinkSteps;
    favoritesSteps:      FavoritesSteps;
    userLocaleConfigurationSteps: UserLocaleConfigurationSteps;
};

/**
 * `test` is the UITestBase equivalent. Every spec imports from here:
 *     import { test, expect } from '../../testSteps/base/UITestBase';
 *
 * The foundation's `createUITestBase({...})` owns the full rule chain and
 * exposes two hooks (`beforeEach` / `afterEach`) for consumer-specific setup.
 * We use `beforeEach` to apply the PdpConfigurationRule (console forwarding)
 * and do the per-test region setup — same semantics as the original hand-rolled
 * `page` fixture, now delegated to the shared foundation.
 */
export const test = createUITestBase({
    // Don't send the framework's `x-automation` header — it tips off bot filters.
    disableBotProtectionHeader: true,
    beforeEach: async ({ page, context, testInfo }) => {
        // Make the browser look like a normal user, not an automated one.
        // Must run before the first page load to take effect.
        await context.addInitScript(STEALTH_INIT_SCRIPT);

        // Forward SUT console.error / console.warn to CI logs.
        applyPdpConfigurationRule(page);

        // Per-test region/locale setup — mirrors Nike's regionSetUp() @Before.
        await setRegion(context, testInfo.project.use.locale ?? 'en-US');
    },
}).extend<UIFixtures>({

    // ── Resources ─────────────────────────────────────────────────────────────
    testData: async ({}, use) => {
        await use(new TestData());
    },

    // ── API clients (share the browser's APIRequestContext → shared cookies) ─
    authApi:        async ({ request }, use) => { await use(new AuthorizationApiClient(request)); },
    userAccountApi: async ({ request }, use) => { await use(new UserAccountApiClient(request)); },

    // ── Foundation wrappers ───────────────────────────────────────────────────
    browserContextWrapper: async ({ context }, use) => { await use(new BrowserContextWrapper(context)); },

    // ── Feature steps — same lifetime as the `page` fixture ───────────────────
    loginSteps:          async ({ page }, use) => { await use(new LoginSteps(page)); },
    searchSteps:         async ({ page }, use) => { await use(new SearchSteps(page)); },
    productDisplaySteps: async ({ page }, use) => { await use(new ProductDisplaySteps(page)); },
    checkoutSteps:       async ({ page }, use) => { await use(new CheckoutSteps(page)); },
    profileSteps:        async ({ page }, use) => { await use(new ProfileSteps(page)); },
    navBarSteps:         async ({ page }, use) => { await use(new NavBarSteps(page)); },
    memberHomeSteps:     async ({ page }, use) => { await use(new MemberHomeSteps(page)); },
    shopHomeSteps:       async ({ page }, use) => { await use(new ShopHomeSteps(page)); },
    settingSteps:        async ({ page }, use) => { await use(new SettingSteps(page)); },
    onboardingSteps:     async ({ page }, use) => { await use(new OnboardingSteps(page)); },
    deeplinkSteps:       async ({ page }, use) => { await use(new DeeplinkSteps(page)); },
    favoritesSteps:      async ({ page }, use) => { await use(new FavoritesSteps(page)); },
    userLocaleConfigurationSteps: async ({ page }, use) => { await use(new UserLocaleConfigurationSteps(page)); },
});

/**
 * Graceful-skip hook. If auth.setup.ts couldn't get past the AUT's anti-bot
 * interstitial, it writes a sentinel file (see AuthState.ts). Every dependent
 * test consults that sentinel here and SKIPS with a clear reason instead of
 * failing against an empty storageState. CI then shows a clean "SKIPPED —
 * AUT unavailable" instead of a cascade of red "did not run" errors.
 */
test.beforeEach(({}, testInfo) => {
    const flag = readAutBlockedFlag();

    if (flag) {
        testInfo.skip(
            true,
            `AUT (automationexercise.com) blocked setup at ${flag.at}. ` +
            `This is an upstream anti-bot / IP-reputation issue on the CI runner, ` +
            `not a test failure. Details: ${flag.reason}`,
        );
    }
});

export { expect };
export type { Page, BrowserContext, APIRequestContext };
