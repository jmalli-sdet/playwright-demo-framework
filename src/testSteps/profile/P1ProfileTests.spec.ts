//
//  P1ProfileTests.spec.ts
//  = P1ProfileTests.kt
//

import { test } from '../base/UITestBase';
import { Description, Jira, Priority } from '@jmalli-sdet/playwright-foundation/annotations';
import { AUTH_STATE_FILE } from '../../resources/AuthState';

test.use({ storageState: AUTH_STATE_FILE });

test.describe('Profile — P1 Smoke', { tag: ['@P1', '@smoke', '@profile'] }, () => {

    test('P1 | PROFILE | Logged-in banner shows the P1 user name',
        async ({ profileSteps, testData }, testInfo) => {
            Description(testInfo, 'storageState login persists across sessions → banner reads the correct user name. Self-heals via one UI re-login if the AUT dropped the shared session (common under parallel load).');
            Jira(testInfo, 'DEMO-501');
            Priority(testInfo, 'P1');
            const p1 = testData.getP1User();
            await profileSteps.goToHome();
            await profileSteps.ensureLoggedInAs(p1.name, { email: p1.email, password: p1.password });
        });
});
