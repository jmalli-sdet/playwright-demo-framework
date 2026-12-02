//
//  P1NavigationTests.spec.ts
//  = P1NavigationTests.kt
//

import { test } from '../base/UITestBase';
import { Description, Jira, Priority } from '@jmalli-sdet/playwright-foundation/annotations';

test.describe('Navigation — P1 Smoke', { tag: ['@P1', '@smoke', '@nav'] }, () => {

    test('P1 | NAV | Anonymous user sees Signup/Login (no Logout)',
        async ({ navBarSteps, page }, testInfo) => {
            Description(testInfo, 'Default anonymous state: nav exposes Signup/Login and hides Logout.');
            Jira(testInfo, 'DEMO-601');
            Priority(testInfo, 'P1');
            await page.goto('/');
            await navBarSteps.verifyAnonymousNavItems();
        });
});
