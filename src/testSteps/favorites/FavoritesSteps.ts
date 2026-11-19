//
//  FavoritesSteps.ts
//  = reference FavoritesSteps.kt
//
//  automationexercise.com has no real wishlist, but it does expose a very
//  similar pattern: the "Brands" sidebar lets you drill into a branded gridwall
//  that we treat here as the "favorites" view for a brand.
//
//  This keeps the spec realistic without inventing UI that the AUT does not
//  10|  have — the test still exercises:
//     • an authenticated navigation (requires storageState)
//     • a sidebar filter → gridwall render assertion
//     • a product-count expectation per brand
//

import { expect, type Page, type Locator } from '@playwright/test';
import { test } from '@playwright/test';
import { SutAvailabilityHelper } from '../../utils/helpers/SutAvailabilityHelper';

export class FavoritesSteps {

    // ─── Companion-object–style constants ──────────────────────────────────────
    // Same pattern used by ProfileSteps / CheckoutSteps / OnboardingSteps /
    // DeeplinkSteps / LoginSteps — retry knobs live in one place.
    private static readonly PRODUCTS_GOTO_ATTEMPTS      = 4;
    private static readonly PRODUCTS_GOTO_BACKOFF_MS    = 1_500;
    private static readonly BRAND_URL_POLL_TIMEOUT_MS   = 5_000;
    private static readonly NAV_CLICK_ATTEMPTS          = 3;
    private static readonly NAV_RETRY_BACKOFF_BASE_MS   = 1_000;
    private static readonly NAV_RETRY_BACKOFF_STEP_MS   = 500;

    private readonly brandsSidebar: Locator;
    private readonly gridwallTitle:  Locator;
    private readonly gridwallTiles:  Locator;

    constructor(private readonly page: Page) {
        this.brandsSidebar = page.locator('.brands_products');
        this.gridwallTitle = page.locator('.features_items > .title').first();
        this.gridwallTiles = page.locator('.features_items .product-image-wrapper');
    }

    async openProducts(): Promise<void> {
        await test.step('Open /products', async () => {
            // Route through the challenge-aware helper so a Cloudflare or
            // "queue full" interstitial on /products triggers backoff + retry
            // instead of a misleading downstream "brandsSidebar not visible".
            await SutAvailabilityHelper.gotoWithChallengeRetry(this.page, '/products', {
                attempts: FavoritesSteps.PRODUCTS_GOTO_ATTEMPTS,
                initialBackoffMs: FavoritesSteps.PRODUCTS_GOTO_BACKOFF_MS,
                waitForSelector: '.brands_products',
                label: 'FavoritesSteps.openProducts → /products',
            });
        });
    }

    async openBrand(brand: string): Promise<void> {
        await test.step(`Open the "${brand}" brand gridwall from the Brands sidebar`, async () => {
            await expect(this.brandsSidebar).toBeVisible();
            // Click → /brand_products/<brand> is a GET navigation. Under SUT
            // overload it can be dropped (browser stays on /products) OR the
            // target page can be served as the queue-full interstitial.
            // Retry both failure modes.
            const brandLink = this.brandsSidebar.getByRole('link', { name: new RegExp(brand, 'i') });
            for (let attempt = 1; attempt <= FavoritesSteps.NAV_CLICK_ATTEMPTS; attempt++) {
                await brandLink.click();

                await SutAvailabilityHelper.recoverIfInterstitial(this.page, {
                    label: `FavoritesSteps.openBrand → /brand_products/${brand} (attempt ${attempt})`,
                });

                try {
                    await expect(this.page).toHaveURL(/\/brand_products\//, {
                        timeout: FavoritesSteps.BRAND_URL_POLL_TIMEOUT_MS,
                    });
                    return;
                } catch {
                    if (attempt === FavoritesSteps.NAV_CLICK_ATTEMPTS) break;
                    console.warn(
                        `[FavoritesSteps] openBrand: click #${attempt} did not navigate ` +
                        `(still at ${this.page.url()}), retrying…`,
                    );
                    // Re-GET /products so the brand link is on-screen again.
                    await SutAvailabilityHelper.gotoWithChallengeRetry(this.page, '/products', {
                        attempts: FavoritesSteps.PRODUCTS_GOTO_ATTEMPTS,
                        initialBackoffMs: FavoritesSteps.PRODUCTS_GOTO_BACKOFF_MS,
                        waitForSelector: '.brands_products',
                        label: 'FavoritesSteps.openBrand re-GET /products',
                    });
                    await this.page.waitForTimeout(
                        FavoritesSteps.NAV_RETRY_BACKOFF_BASE_MS
                            + attempt * FavoritesSteps.NAV_RETRY_BACKOFF_STEP_MS,
                    );
                }
            }

            // Exhausted — fall through to the strict assertion so the
            // failure message is the familiar URL diff.
            await expect(this.page).toHaveURL(/\/brand_products\//);
        });
    }

    async verifyBrandGridwallLoaded(brand: string): Promise<void> {
        await test.step(`Verify the branded gridwall title mentions "${brand}"`, async () => {
            // Pre-flight: /brand_products/<brand> can be flipped to the
            // queue-full page between openBrand and here if the SUT is
            // actively overflowing. One cheap check saves a 10s assertion
            // timeout on an interstitial.
            await SutAvailabilityHelper.recoverIfInterstitial(this.page, {
                label: 'FavoritesSteps.verifyBrandGridwallLoaded pre-flight',
            });
            await expect(this.gridwallTitle).toContainText(new RegExp(brand, 'i'));
        });
    }

    async verifyAtLeastOneBrandedTileShown(): Promise<void> {
        await test.step('Verify at least one product tile renders on the brand gridwall', async () => {
            await expect(this.gridwallTiles.first()).toBeVisible();
            expect(await this.gridwallTiles.count()).toBeGreaterThan(0);
        });
    }
}
