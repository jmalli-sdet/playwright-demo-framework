//
//  ProductDisplaySteps.ts
//  = ProductDisplaySteps.kt
//
//  Covers: direct deep-link navigation, hover, quantity input, modal dialog
//  handling, URL assertions.
//

import { expect, type Page, type Locator } from '@playwright/test';
import { test } from '@playwright/test';
import { SutAvailabilityHelper } from '../../utils/helpers/SutAvailabilityHelper';

export class ProductDisplaySteps {

    // ─── Companion-object–style constants ──────────────────────────────────────
    // Same pattern used by ProfileSteps / CheckoutSteps / OnboardingSteps /
    // DeeplinkSteps / LoginSteps / FavoritesSteps.
    private static readonly PDP_GOTO_ATTEMPTS                   = 4;
    private static readonly PDP_GOTO_BACKOFF_MS                 = 1_500;
    /** How many times to re-click Add-to-Cart if the modal never appears. */
    private static readonly ADD_TO_CART_MODAL_ATTEMPTS          = 3;
    /** Short per-attempt wait for the modal's "View Cart" link to show up. */
    private static readonly ADD_TO_CART_MODAL_TIMEOUT_MS        = 5_000;
    private static readonly ADD_TO_CART_RETRY_BACKOFF_MS        = 1_500;

    private readonly productName:       Locator;
    private readonly productPrice:      Locator;
    private readonly quantityInput:     Locator;
    private readonly addToCartBtn:      Locator;
    private readonly viewCartLink:      Locator;
    private readonly continueShopping:  Locator;

    constructor(private readonly page: Page) {
        this.productName      = page.locator('.product-information h2').first();
        this.productPrice     = page.locator('.product-information span span');
        this.quantityInput    = page.locator('#quantity');
        this.addToCartBtn     = page.locator('button.cart');
        this.viewCartLink     = page.getByRole('link', { name: /view cart/i });
        this.continueShopping = page.getByRole('button', { name: /continue shopping/i });
    }

    async openPdpById(productId: number): Promise<void> {
        await test.step(`Open PDP /product_details/${productId}`, async () => {
            // Route through the challenge-aware helper so a Cloudflare or
            // "queue full" interstitial on the PDP triggers backoff + retry
            // instead of a misleading downstream "productName not visible".
            await SutAvailabilityHelper.gotoWithChallengeRetry(
                this.page,
                `/product_details/${productId}`,
                {
                    attempts: ProductDisplaySteps.PDP_GOTO_ATTEMPTS,
                    initialBackoffMs: ProductDisplaySteps.PDP_GOTO_BACKOFF_MS,
                    waitForSelector: '.product-information',
                    label: `ProductDisplaySteps.openPdpById → /product_details/${productId}`,
                },
            );
        });
    }

    async verifyPdpDetailsVisible(): Promise<void> {
        await test.step('Verify name + price + availability + condition + brand are shown', async () => {
            await expect(this.productName).toBeVisible();
            await expect(this.productPrice).toBeVisible();
            await expect(this.page.locator('.product-information').getByText(/availability/i)).toBeVisible();
            await expect(this.page.locator('.product-information').getByText(/condition/i)).toBeVisible();
            await expect(this.page.locator('.product-information').getByText(/brand/i)).toBeVisible();
        });
    }

    async setQuantity(q: number): Promise<void> {
        await test.step(`Set quantity to ${q}`, async () => {
            await this.quantityInput.fill(String(q));
        });
    }

    async addToCart(): Promise<void> {
        await test.step('Add to cart', async () => {
            await this.addToCartBtn.click();
        });
    }

    async goToCartFromModal(): Promise<void> {
        await test.step('Open cart from the Added-to-cart modal', async () => {
            // Under SUT overload the Add-to-Cart POST can silently fail
            // (503) and no modal ever appears. Playwright's addToCart()
            // click returns immediately, so without a retry here the next
            // `viewCartLink.toBeVisible()` burns the full 10s timeout on a
            // modal that will never come. We re-click addToCartBtn up to N
            // times until the modal actually renders.
            let modalAppeared = false;
            for (let attempt = 1; attempt <= ProductDisplaySteps.ADD_TO_CART_MODAL_ATTEMPTS; attempt++) {
                try {
                    await this.viewCartLink.waitFor({
                        state: 'visible',
                        timeout: ProductDisplaySteps.ADD_TO_CART_MODAL_TIMEOUT_MS,
                    });
                    modalAppeared = true;
                    break;
                } catch {
                    if (attempt === ProductDisplaySteps.ADD_TO_CART_MODAL_ATTEMPTS) break;
                    console.warn(
                        `[ProductDisplaySteps] goToCartFromModal: Add-to-Cart modal did not ` +
                        `appear after attempt ${attempt}/${ProductDisplaySteps.ADD_TO_CART_MODAL_ATTEMPTS}; ` +
                        `re-clicking Add-to-Cart.`,
                    );
                    // Re-trigger the Add-to-Cart POST. The server is
                    // idempotent on quantity; re-adding the same product
                    // just updates the row.
                    await this.addToCartBtn.click();
                    await this.page.waitForTimeout(ProductDisplaySteps.ADD_TO_CART_RETRY_BACKOFF_MS);
                }
            }

            if (!modalAppeared) {
                // Final assertion so the failure message is the familiar
                // locator-not-visible, not a loop-boundary error.
                await expect(this.viewCartLink).toBeVisible();
            }

            await this.viewCartLink.click();
            await expect(this.page).toHaveURL(/\/view_cart$/);
        });
    }

    async dismissAddedToCartModal(): Promise<void> {
        await test.step('Dismiss the Added-to-cart modal', async () => {
            await this.continueShopping.click();
        });
    }

    // ── Gridwall (on /products) ───────────────────────────────────────────────

    /** Hovers over the Nth product tile and clicks its "View Product" overlay. */
    async hoverTileAndOpen(nth: number): Promise<void> {
        await test.step(`Hover tile #${nth} and click "View Product"`, async () => {
            const tile = this.page.locator('.features_items .product-image-wrapper').nth(nth);
            await tile.scrollIntoViewIfNeeded();
            await tile.hover();
            await tile.getByRole('link', { name: /view product/i }).first().click();
            await expect(this.page).toHaveURL(/\/product_details\/\d+/);
        });
    }
}
