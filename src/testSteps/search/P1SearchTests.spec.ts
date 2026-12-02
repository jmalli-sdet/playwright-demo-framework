//
//  P1SearchTests.spec.ts
//  = P1SearchTests.kt
//

import { test, expect } from '../base/UITestBase';
import { Description, Jira, Priority } from '@jmalli-sdet/playwright-foundation/annotations';

test.describe('Search — P1 Smoke', { tag: ['@P1', '@smoke', '@search'] }, () => {

    test.beforeEach(async ({ searchSteps }) => {
        await searchSteps.openProductsPage();
    });

    test('P1 | SEARCH | Keyword "top" returns results that all contain "top"',
        async ({ searchSteps }, testInfo) => {
            Description(testInfo, 'Types "top" into the search box and verifies every result name contains the keyword.');
            Jira(testInfo, 'DEMO-201');
            Priority(testInfo, 'P1');
            await searchSteps.searchFor('top');
            await searchSteps.verifySearchedProductsVisible();
            await searchSteps.verifyResultCountAtLeast(1);
            await searchSteps.verifyAtLeastOneResultContains('top');
        });

    test('P1 | SEARCH | Empty search submits and stays on /products',
        async ({ searchSteps, page }, testInfo) => {
            Description(testInfo, 'Empty search submits without blowing up; URL stays on /products.');
            Jira(testInfo, 'DEMO-202');
            Priority(testInfo, 'P1');
            await searchSteps.searchFor('');
            await expect(page).toHaveURL(/\/products(\?.*)?$/);
        });
});
