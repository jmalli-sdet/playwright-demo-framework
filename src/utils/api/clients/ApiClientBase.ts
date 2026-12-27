//
//  ApiClientBase.ts
//  = ApiClientBase.kt
//
//  Base class for every REST client. Wraps APIRequestContext so subclasses
//  only declare endpoint-specific methods. In the reference suite, this centralises OkHttp
//  setup + interceptors + auth header injection.
//
//  Resilience note:
//  automationexercise.com intermittently fronts its APIs with an anti-bot
//  interstitial ("One moment, please..." / "Just a moment...") that returns
//  200 OK with an HTML body + a 5-second JS auto-reload, instead of the
//  expected JSON. Rather than surface that as `Expected JSON from …` to every
//  caller, every verb is routed through `sendWithAntiBotRetry` which detects
//  the interstitial and retries with exponential backoff before giving up.
//


import type { APIRequestContext, APIResponse } from '@playwright/test';

export abstract class ApiClientBase {

    /** Max attempts (first try + retries) when the upstream returns an anti-bot interstitial. */
    private static readonly ANTI_BOT_MAX_ATTEMPTS = 4;
    /** Backoff doubles each attempt: 1s → 2s → 4s. Total worst-case wait ≈ 7s. */
    private static readonly ANTI_BOT_INITIAL_BACKOFF_MS = 1_000;

    protected constructor(
        protected readonly request: APIRequestContext,
        protected readonly baseUrl: string = process.env.API_BASE_URL ?? 'https://automationexercise.com/api',
    ) {}

    protected async get(path: string, params?: Record<string, string | number>): Promise<APIResponse> {
        return this.sendWithAntiBotRetry(() => this.request.get(this.url(path), { params }));
    }

    protected async post(path: string, form?: Record<string, string>): Promise<APIResponse> {
        // automationexercise APIs expect application/x-www-form-urlencoded, not JSON.
        return this.sendWithAntiBotRetry(() => this.request.post(this.url(path), { form }));
    }

    protected async delete(path: string, form?: Record<string, string>): Promise<APIResponse> {
        return this.sendWithAntiBotRetry(() => this.request.delete(this.url(path), { form }));
    }

    protected url(path: string): string {
        return path.startsWith('http') ? path : `${this.baseUrl}${path}`;
    }

    protected async asJson<T>(res: APIResponse): Promise<T> {
        const text = await res.text();
        try { return JSON.parse(text) as T; }
        catch {
            throw new Error(`Expected JSON from ${res.url()} but got:\n${text.slice(0, 400)}`);
        }
    }

    /**
     * Runs `send()` up to ANTI_BOT_MAX_ATTEMPTS times. If a response body is an
     * anti-bot interstitial (HTML with a known challenge signature), we back
     * off and retry. All other responses — including 4xx/5xx with a real
     * JSON body — are returned to the caller on the first try.
     *
     * APIResponse buffers its body on the first `.text()` call, so re-reading
     * the body later in `asJson()` does not re-hit the network.
     */
    private async sendWithAntiBotRetry(send: () => Promise<APIResponse>): Promise<APIResponse> {
        let lastRes: APIResponse | undefined;
        for (let attempt = 1; attempt <= ApiClientBase.ANTI_BOT_MAX_ATTEMPTS; attempt++) {
            const res = await send();
            const body = await res.text();
            if (!ApiClientBase.isAntiBotChallenge(body)) {
                return res;
            }
            lastRes = res;
            if (attempt < ApiClientBase.ANTI_BOT_MAX_ATTEMPTS) {
                const backoff = ApiClientBase.ANTI_BOT_INITIAL_BACKOFF_MS * 2 ** (attempt - 1);
                // eslint-disable-next-line no-console
                console.warn(
                    `[ApiClientBase] Anti-bot interstitial from ${res.url()} ` +
                    `(attempt ${attempt}/${ApiClientBase.ANTI_BOT_MAX_ATTEMPTS}), retrying in ${backoff}ms…`,
                );
                await new Promise(resolve => setTimeout(resolve, backoff));
            }
        }
        // All attempts hit the interstitial — return the last response so the
        // caller's existing error-path (`asJson` → "Expected JSON …") still fires
        // and surfaces the HTML body in the log for diagnosis.
        return lastRes!;
    }

    /**
     * Heuristic check for the automationexercise.com / Cloudflare-style
     * "please wait" interstitial. Signatures seen in CI (from logs_46 &
     * logs_49, chromium-fr-FR & chromium-en-US shards):
     *   • <title>One moment, please...</title>
     *   • setTimeout(function(){ window.location.reload(); }, 5000);
     * Also catches the generic Cloudflare "Just a moment..." / "Checking your
     * browser" variants in case upstream switches providers.
     */
    private static isAntiBotChallenge(body: string): boolean {
        if (!body) return false;
        const head = body.slice(0, 2_000).toLowerCase();
        if (!head.includes('<!doctype html') && !head.includes('<html')) return false;
        return (
            head.includes('one moment, please') ||
            head.includes('just a moment') ||
            head.includes('attention required') ||
            head.includes('checking your browser') ||
            head.includes('window.location.reload')
        );
    }
}