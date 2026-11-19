//
//  OnboardingSteps.ts
//  = OnboardingSteps.kt
//
//  Full UI signup flow for automationexercise.com. Covers:
//  - signup launch from /login
//  - the "Enter Account Information" form with selects (title, day/month/year/country)
//  - "Create Account" → "Continue" → logged-in state → "Delete Account" cleanup
//
//  Playwright concepts: selectOption, keyboard, dynamic form, cleanup teardown.
//

import { expect, type Page, type Locator } from '@playwright/test';
import { test } from '@playwright/test';
import { SutAvailabilityHelper } from '../../utils/helpers/SutAvailabilityHelper';

export interface SignupDetails {
    password: string;
    title: 'Mr' | 'Mrs';
    day:   string;    // "15"
    month: string;    // "January"
    year:  string;    // "1995"
    firstName: string;
    lastName:  string;
    address:   string;
    country:   string; // one of: India, United States, Canada, Australia, Israel, New Zealand, Singapore
    state:     string;
    city:      string;
    zipcode:   string;
    mobile:    string;
}

export class OnboardingSteps {

    // ─── Companion-object–style constants ──────────────────────────────────────
    // Direct TypeScript analogue of Kotlin's
    //     private companion object { const val NAME = value }
    // All retry / timeout knobs for the SUT-overload hardening live here so
    // callers tune them in one place instead of hunting through method bodies.
    // Same pattern used by ProfileSteps / CheckoutSteps / SutAvailabilityHelper.

    /** For /login goto — mirrors ProfileSteps.HOME_GOTO_* knobs. */
    private static readonly LOGIN_GOTO_ATTEMPTS                 = 4;
    private static readonly LOGIN_GOTO_BACKOFF_MS               = 1_500;

    /** For click-then-expect-visible transitions that cross a page boundary
     *  (startSignup → /signup, deleteAccount → /delete_account). */
    private static readonly NAV_CLICK_ATTEMPTS                  = 3;
    /** Base + per-attempt backoff between dropped-navigation retries. */
    private static readonly NAV_RETRY_BACKOFF_BASE_MS           = 1_000;
    private static readonly NAV_RETRY_BACKOFF_STEP_MS           = 500;

    /** Visible-element budgets on the various post-navigation screens. */
    private static readonly ENTER_ACCT_INFO_TIMEOUT_MS          = 10_000;
    private static readonly ACCOUNT_CREATED_TIMEOUT_MS          = 20_000;
    private static readonly ACCOUNT_DELETED_TIMEOUT_MS          = 20_000;

    constructor(private readonly page: Page) {}

    async openLoginSignup(): Promise<void> {
        await test.step('Open /login (signup section)', async () => {
            // Route through the challenge-aware helper so a Cloudflare or
            // "queue full" interstitial on /login triggers backoff + retry
            // instead of a misleading "signup-name not found" downstream.
            await SutAvailabilityHelper.gotoWithChallengeRetry(this.page, '/login', {
                attempts: OnboardingSteps.LOGIN_GOTO_ATTEMPTS,
                initialBackoffMs: OnboardingSteps.LOGIN_GOTO_BACKOFF_MS,
                waitForSelector: '[data-qa="signup-name"]',
                label: 'OnboardingSteps.openLoginSignup → /login',
            });
        });
    }

    async startSignup(name: string, email: string): Promise<void> {
        await test.step(`Start signup for ${email}`, async () => {
            // Belt-and-suspenders: openLoginSignup already waited for the
            // signup-name selector, but /login can be flipped mid-test if
            // a parallel worker is thrashing the SUT. One extra pre-flight
            // check costs nothing when the page is healthy.
            await SutAvailabilityHelper.recoverIfInterstitial(this.page, {
                label: 'OnboardingSteps.startSignup pre-flight (/login)',
            });

            await this.page.getByTestId('signup-name').fill(name);
            await this.page.getByTestId('signup-email').fill(email);

            // Click → /signup is a GET navigation. Under SUT overload either
            // the GET is dropped (browser stays on /login) or /signup is
            // served as the queue-full interstitial. Retry both cases.
            for (let attempt = 1; attempt <= OnboardingSteps.NAV_CLICK_ATTEMPTS; attempt++) {
                await this.page.getByTestId('signup-button').click();

                await SutAvailabilityHelper.recoverIfInterstitial(this.page, {
                    label: `OnboardingSteps.startSignup → /signup (attempt ${attempt})`,
                });

                try {
                    await expect(this.page.getByText(/enter account information/i)).toBeVisible({
                        timeout: OnboardingSteps.ENTER_ACCT_INFO_TIMEOUT_MS,
                    });
                    return;
                } catch {
                    if (attempt === OnboardingSteps.NAV_CLICK_ATTEMPTS) break;
                    console.warn(
                        `[OnboardingSteps] startSignup: click #${attempt} did not land on ` +
                        `the signup form (still at ${this.page.url()}), retrying…`,
                    );
                    // Re-GET /login so the signup button is on-screen again.
                    // Re-fill in the next loop iteration is idempotent.
                    await SutAvailabilityHelper.gotoWithChallengeRetry(this.page, '/login', {
                        attempts: OnboardingSteps.LOGIN_GOTO_ATTEMPTS,
                        initialBackoffMs: OnboardingSteps.LOGIN_GOTO_BACKOFF_MS,
                        waitForSelector: '[data-qa="signup-name"]',
                        label: 'OnboardingSteps.startSignup re-GET /login',
                    });
                    await this.page.getByTestId('signup-name').fill(name);
                    await this.page.getByTestId('signup-email').fill(email);
                    await this.page.waitForTimeout(
                        OnboardingSteps.NAV_RETRY_BACKOFF_BASE_MS
                            + attempt * OnboardingSteps.NAV_RETRY_BACKOFF_STEP_MS,
                    );
                }
            }

            // All attempts exhausted — fall through to the strict assertion
            // so the failure message is the familiar locator miss, not a
            // loop-boundary error.
            await expect(this.page.getByText(/enter account information/i)).toBeVisible({
                timeout: OnboardingSteps.ENTER_ACCT_INFO_TIMEOUT_MS,
            });
        });
    }

    async fillAccountInformation(d: SignupDetails): Promise<void> {
        await test.step('Fill "Enter Account Information" form', async () => {
            await this.page.locator(`#id_gender${d.title === 'Mr' ? '1' : '2'}`).check();
            await this.page.getByTestId('password').fill(d.password);
            await this.page.getByTestId('days').selectOption(d.day);
            await this.page.getByTestId('months').selectOption(d.month);
            await this.page.getByTestId('years').selectOption(d.year);
        });

        await test.step('Fill address block', async () => {
            await this.page.getByTestId('first_name').fill(d.firstName);
            await this.page.getByTestId('last_name').fill(d.lastName);
            await this.page.getByTestId('address').fill(d.address);
            await this.page.getByTestId('country').selectOption(d.country);
            await this.page.getByTestId('state').fill(d.state);
            await this.page.getByTestId('city').fill(d.city);
            await this.page.getByTestId('zipcode').fill(d.zipcode);
            await this.page.getByTestId('mobile_number').fill(d.mobile);
        });

        await test.step('Submit "Create Account"', async () => {
            await this.page.getByTestId('create-account').click();
            // POST → redirect to /account_created (a GET). Reload-to-recover
            // on the result GET is safe; the form isn't re-submitted.
            await SutAvailabilityHelper.recoverIfInterstitial(this.page, {
                label: 'OnboardingSteps.fillAccountInformation → /account_created',
            });
            await expect(this.page.getByTestId('account-created')).toBeVisible({
                timeout: OnboardingSteps.ACCOUNT_CREATED_TIMEOUT_MS,
            });
        });
    }

    async clickContinueAfterCreation(): Promise<void> {
        await test.step('Click Continue after account creation', async () => {
            await this.page.getByTestId('continue-button').click();
            // Navigates to / (home) — recover if it lands on an interstitial.
            await SutAvailabilityHelper.recoverIfInterstitial(this.page, {
                label: 'OnboardingSteps.clickContinueAfterCreation → /',
            });
        });
    }

    async verifyLoggedInAs(expectedName: string): Promise<void> {
        await test.step(`Verify "Logged in as ${expectedName}"`, async () => {
            // Pre-flight so the assertion's error message is "name mismatch"
            // rather than "element not found on queue-full page".
            await SutAvailabilityHelper.recoverIfInterstitial(this.page, {
                label: 'OnboardingSteps.verifyLoggedInAs pre-flight (/)',
            });
            await expect(this.page.getByText(/Logged in as/i)).toContainText(expectedName);
        });
    }

    /** Cleanup — deletes the just-created account so re-runs don't collide. */
    async deleteAccount(): Promise<void> {
        await test.step('Delete the account (cleanup)', async () => {
            // Same click-retry pattern as startSignup — /delete_account is a
            // GET and can be served as the queue-full interstitial.
            for (let attempt = 1; attempt <= OnboardingSteps.NAV_CLICK_ATTEMPTS; attempt++) {
                await this.page.locator('a[href="/delete_account"]').click();

                await SutAvailabilityHelper.recoverIfInterstitial(this.page, {
                    label: `OnboardingSteps.deleteAccount → /delete_account (attempt ${attempt})`,
                });

                try {
                    await expect(this.page.getByTestId('account-deleted')).toBeVisible({
                        timeout: OnboardingSteps.ACCOUNT_DELETED_TIMEOUT_MS,
                    });
                    await this.page.getByTestId('continue-button').click();
                    return;
                } catch {
                    if (attempt === OnboardingSteps.NAV_CLICK_ATTEMPTS) break;
                    console.warn(
                        `[OnboardingSteps] deleteAccount: click #${attempt} did not reach ` +
                        `the delete confirmation (still at ${this.page.url()}), retrying…`,
                    );
                    // Re-GET home so the nav link is back on-screen.
                    await this.page.goto('/');
                    await SutAvailabilityHelper.recoverIfInterstitial(this.page, {
                        label: 'OnboardingSteps.deleteAccount re-GET /',
                    });
                    await this.page.waitForTimeout(
                        OnboardingSteps.NAV_RETRY_BACKOFF_BASE_MS
                            + attempt * OnboardingSteps.NAV_RETRY_BACKOFF_STEP_MS,
                    );
                }
            }

            // Exhausted — let the standard assertion produce the final diff.
            await expect(this.page.getByTestId('account-deleted')).toBeVisible({
                timeout: OnboardingSteps.ACCOUNT_DELETED_TIMEOUT_MS,
            });
            await this.page.getByTestId('continue-button').click();
        });
    }
}
