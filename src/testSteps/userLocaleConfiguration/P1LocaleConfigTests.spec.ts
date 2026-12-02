//
//  P1LocaleConfigTests.spec.ts
//  = reference P1LocaleConfigTests.kt
//
//  Cross-project locale smoke. Playwright runs this spec under every project
//  in the matrix (chromium-en-US, webkit-en-US, chromium-fr-FR, …) — we read
//  the project's locale from testInfo and assert the browser context + outgoing
//  request headers agree with it.
//
//  This is the Playwright equivalent of the reference suite's per-market build-flavor coverage.
//    10|
import { test } from '../base/UITestBase';
import { Description, Jira, Priority } from '@jmalli-sdet/playwright-foundation/annotations';

// Anonymous — locale checks don't require a login.
test.use({ storageState: { cookies: [], origins: [] } });

test.describe('Locale — P1 Smoke', { tag: ['@P1', '@smoke', '@locale'] }, () => {

    test('P1 | LOCALE | navigator.language matches the active project locale',
        async ({ userLocaleConfigurationSteps }, testInfo) => {
            const locale = testInfo.project.use.locale ?? 'en-US';
            Description(testInfo, `Verifies the browser context's navigator.language matches the ${locale} project.`);
            Jira(testInfo, 'DEMO-1301');
            Priority(testInfo, 'P1');

            await userLocaleConfigurationSteps.openHome();
            await userLocaleConfigurationSteps.verifyNavigatorLocale(locale);
        });

    test('P1 | LOCALE | Accept-Language header reflects the active locale',
        async ({ userLocaleConfigurationSteps }, testInfo) => {
            const locale = testInfo.project.use.locale ?? 'en-US';
            Description(testInfo, `Verifies outgoing Accept-Language contains ${locale}.`);
            Jira(testInfo, 'DEMO-1302');
            Priority(testInfo, 'P1');

            await userLocaleConfigurationSteps.openHome();
            await userLocaleConfigurationSteps.verifyAcceptLanguageContains(locale);
        });

    test('P1 | LOCALE | Core page structure is stable across locales',
        async ({ userLocaleConfigurationSteps }, testInfo) => {
            Description(testInfo, 'Markup regions (hero carousel, features, footer) must render in every locale.');
            Jira(testInfo, 'DEMO-1303');
            Priority(testInfo, 'P1');

            await userLocaleConfigurationSteps.openHome();
            await userLocaleConfigurationSteps.verifyCorePageStructureStable();
        });
});
