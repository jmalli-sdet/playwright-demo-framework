//
//  P2ProductDetailTests.spec.ts
//

import { test } from '../base/UITestBase';
import { Description, Jira, Priority } from '@jmalli-sdet/playwright-foundation/annotations';

test.describe('Product Detail — P2 Regression', { tag: ['@P2', '@regression', '@pdp'] }, () => {

    test('P2 | PDP | Gridwall hover reveals "View Product" overlay and navigates',
        async ({ productDisplaySteps, page }, testInfo) => {
            Description(testInfo, 'Hover interaction surfaces the overlay; clicking it goes to a /product_details/<id> URL.');
            Jira(testInfo, 'DEMO-399');
            Priority(testInfo, 'P2');
            await page.goto('/products');
            await productDisplaySteps.hoverTileAndOpen(0);
        });
});
