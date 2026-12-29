//
//  StealthInit.ts
//
//  The highest-signal "stealth" evasions from puppeteer-extra-plugin-stealth,
//  inlined as a single init script. We don't install playwright-extra here
//  because:
//
//    1. Its only win vs. this file would be auto-updates to the evasion list.
//    2. The evasions below cover `navigator.webdriver`, `window.chrome`,
//       plugins, languages, and permissions — the five properties responsible
//       for the vast majority of "headless chromium detected" verdicts.
//    3. automationexercise.com's "One moment, please..." interstitial is served
//       at the Cloudflare edge based on IP reputation; it reads these values
//       after the first navigation to decide whether to let us through on
//       subsequent requests, not whether to challenge in the first place. So
//       stealth here is best understood as "don't make a bad situation worse"
//       rather than "break through the block".
//
//  Apply via `context.addInitScript(STEALTH_INIT_SCRIPT)` BEFORE any `page.goto`.
//  Combine with the launch args below to drop the `--enable-automation` banner
//  and the AutomationControlled blink feature.
//

/** Chromium launch args that further reduce bot-detection surface. */
export const STEALTH_LAUNCH_ARGS: readonly string[] = [
    '--disable-blink-features=AutomationControlled',
    '--disable-features=IsolateOrigins,site-per-process',
];

/**
 * Serialized as a string so Playwright ships it verbatim to the page. Runs
 * before any page script, in every new document in the context it's attached to.
 */
export const STEALTH_INIT_SCRIPT = `
    (() => {
        try {
            // 1. Hide the webdriver flag (most common single detector).
            Object.defineProperty(navigator, 'webdriver', { get: () => undefined });
        } catch (e) { /* ignore */ }

        try {
            // 2. Provide a plausible window.chrome runtime shim.
            if (!('chrome' in window)) {
                window.chrome = {
                    runtime: {},
                    loadTimes: function () { return {}; },
                    csi:       function () { return {}; },
                    app:       {},
                };
            }
        } catch (e) { /* ignore */ }

        try {
            // 3. Normalise navigator.permissions.query for 'notifications' so
            //    headless chromium doesn't give itself away as "denied".
            if (window.navigator.permissions && window.navigator.permissions.query) {
                const originalQuery = window.navigator.permissions.query.bind(window.navigator.permissions);
                window.navigator.permissions.query = function (parameters) {
                    if (parameters && parameters.name === 'notifications') {
                        return Promise.resolve({ state: Notification.permission });
                    }
                    return originalQuery(parameters);
                };
            }
        } catch (e) { /* ignore */ }

        try {
            // 4. Fake a non-empty plugins array — headless chromium's default is 0 length.
            Object.defineProperty(navigator, 'plugins', {
                get: () => [
                    { name: 'Chrome PDF Plugin',  filename: 'internal-pdf-viewer' },
                    { name: 'Chrome PDF Viewer',  filename: 'mhjfbmdgcfjbbpaeojofohoefgiehjai' },
                    { name: 'Native Client',      filename: 'internal-nacl-plugin' },
                ],
            });
        } catch (e) { /* ignore */ }

        try {
            // 5. Plausible languages tuple (matches Accept-Language we send anyway).
            Object.defineProperty(navigator, 'languages', { get: () => ['en-US', 'en'] });
        } catch (e) { /* ignore */ }
    })();
`;