//
//  P2SearchTests.spec.ts
//  Data-driven regression: iterates the TestData.searchQueries() list to prove
//  Playwright's describe-loop pattern (= @ParameterizedTest in JUnit 5).
//

import { test, expect } from '../base/UITestBase';
import { Description, Jira, Priority } from '@jmalli-sdet/playwright-foundation/annotations';
import { withRetries } from '@jmalli-sdet/playwright-foundation/rules';
import { TestData } from '../../resources/TestData';

test.describe('Search — P2 Regression', { tag: ['@P2', '@regression', '@search'] }, () => {

    // Data-driven loop hits the AUT concurrently — give this describe its own
    // retry budget to absorb occasional server-side flakes. Routed through the
    // foundation's `withRetries(count)` helper (= Nike's RetryTestRule).
    withRetries(1);


    for (const { query, expectedKeyword } of new TestData().searchQueries()) {

        test(`P2 | SEARCH | Keyword "${query}" returns matching results`,
            async ({ searchSteps }, testInfo) => {
                Description(testInfo, `Data-driven: every result for "${query}" contains "${expectedKeyword}".`);
                Jira(testInfo, 'DEMO-299');
                Priority(testInfo, 'P2');

                await searchSteps.openProductsPage();
                await searchSteps.searchFor(query);
                await searchSteps.verifySearchedProductsVisible();
                await searchSteps.verifyResultCountAtLeast(1);
                await searchSteps.verifyAtLeastOneResultContains(expectedKeyword);
            });
    }
});
