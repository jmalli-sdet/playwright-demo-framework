# Interview Preparation — Playwright Demo Framework

> A plain-language reference you can study the night before an interview.
> Every concept is explained the way you'd explain it to a friend who's
> never seen Playwright, and then shows exactly where we use it in this
> repo so you can point to real code on the whiteboard.

---

## Table of contents

1. [Framework Architecture](#part-1--framework-architecture)
2. [All Playwright Concepts (definition + where we use it)](#part-2--all-playwright-concepts)
3. [CI Pipeline Deep-Dive](#part-3--ci-pipeline-deep-dive)
4. [Nightly Run Walkthrough & Live Q&A](#part-4--nightly-run-walkthrough--live-qa)

---

# PART 1 — Framework Architecture

## 1.1  The 30-second pitch

> *"It's a Playwright + TypeScript UI-and-API automation framework whose folder
> structure and base-class design mirror a prior enterprise Android automation suite
> framework, so I can walk from one job to the other without mental overhead.
> It targets `automationexercise.com`, runs on 4 browser/locale projects,
> shards across GitHub Actions, produces an HTML report plus a custom
> Markdown traceability matrix, and ships with Docker, Allure, and a Slack
> hook."*

That one paragraph is your opening. The rest of this document is the detail
to back it up.

## 1.2  Why we mirror the reference suite's Android automation

The reference suite's Android automation is built on **UITestBase.kt + RuleChain**:

```
UITestBase.kt
   @Rule chain = RuleChain
       .outerRule(UncaughtExceptionRule)
       .around(TestWatcherRule)
       .around(DisabledTestRule)
       .around(PdpConfigurationRule)
       .around(NotificationsRule)
       .around(BotProtectionHeaderRule)
```

Every test extends `UITestBase`, inherits the rule chain, and gets a set of
`*Steps` page-object classes (`checkoutSteps`, `loginSteps`, …).

**Playwright doesn't have JUnit `@Rule`,** but it has something equally
powerful: **fixtures**. A fixture is a bit of setup/teardown code the test
runner wires into every test. We compose fixtures in the exact same order
as the reference suite's RuleChain so the mental model carries over 1:1.

The payoff is huge in an interview:
- *"Here's `UITestBase.ts` — same filename, same job, same ordering as the
  Kotlin one. The difference is RuleChain is replaced by `test.extend()`
  because that's the idiomatic Playwright way."*
- You can speak fluently about either stack.

## 1.3  Folder tour — "what lives where and why"

```
playwright-demo-framework/
├── playwright.config.ts            ← Project matrix, reporters, timeouts
├── tests/                          ← Setup + cross-cutting specs
│   ├── global.setup.ts             ← Runs ONCE: bootstraps demo user via REST
│   ├── auth.setup.ts               ← Setup project: UI-logs-in and saves cookies
│   ├── clock.spec.ts               ← Standalone spec for page.clock
│   └── api/                        ← Pure API specs (no browser)
│       ├── health.api.spec.ts
│       └── response-stub.spec.ts
│
├── src/
│   ├── testSteps/                  ← One folder PER feature area (= reference pattern)
│   │   ├── base/
│   │   │   ├── UITestBase.ts       ← Our fixture composition (= reference UITestBase.kt)
│   │   │   └── rules/              ← Each rule mirrors a reference @Rule
│   │   │       ├── UncaughtExceptionRule.ts
│   │   │       ├── TestWatcherRule.ts
│   │   │       ├── DisabledTestRule.ts
│   │   │       ├── PdpConfigurationRule.ts
│   │   │       ├── NotificationsRule.ts
│   │   │       ├── BotProtectionHeaderRule.ts
│   │   │       └── RetryTestRule.ts
│   │   │
│   │   ├── login/                  ← Feature area "Login"
│   │   │   ├── LoginSteps.ts       ← Page object = reference LoginSteps.kt
│   │   │   ├── P1LoginTests.spec.ts   ← Smoke priority
│   │   │   └── P2LoginTests.spec.ts   ← Regression priority
│   │   │
│   │   ├── search/                 ← Same 3-file pattern, one per area
│   │   ├── productDetail/
│   │   ├── checkout/
│   │   ├── profile/
│   │   ├── navigation/
│   │   ├── memberHome/
│   │   ├── shopHome/
│   │   ├── favorites/
│   │   ├── onboarding/
│   │   ├── deeplinking/
│   │   ├── settings/
│   │   ├── preReceipt/
│   │   └── userLocaleConfiguration/
│   │
│   ├── testSuites/                 ← Logical grouping (optional, like the reference suite's suites)
│   │   └── P1SmokeTestsSuite.ts
│   │
│   ├── resources/                  ← Test data + env + strings (= reference resources/)
│   │   ├── TestData.ts             ← Central test-data store
│   │   ├── TestAccount.ts
│   │   ├── AuthState.ts            ← Path constant for storageState file
│   │   └── env/, strings/
│   │
│   ├── utils/
│   │   ├── annotations/            ← @Description, @Documentation (metadata helpers)
│   │   ├── api/
│   │   │   ├── clients/            ← REST clients (= reference utils/api/clients/)
│   │   │   ├── interfaces/
│   │   │   └── models/
│   │   ├── helpers/
│   │   │   ├── NetworkHelper.ts    ← Block ads, add bot headers
│   │   │   ├── RegionHelper.ts     ← Locale + geo setup
│   │   │   └── ClockHelper.ts      ← Wraps page.clock
│   │   ├── extensions/
│   │   │   └── ExpectExtensions.ts ← Custom matchers (expect.extend)
│   │   └── reporting/
│   │       └── DocumentationReporter.ts   ← Custom Markdown reporter
│   │
│   └── accessibility/              ← Axe wrapper + suppression repo
│       ├── AccessibilityCheck.ts
│       └── AccessibilitySuppressionsRepository.ts
│
├── .github/workflows/              ← CI
│   ├── pr.yml                      ← P1 smoke on every PR
│   ├── nightly.yml                 ← Full P2 regression nightly
│   ├── rc.yml                      ← Full suite on release-candidate tag
│   └── adhoc.yml                   ← Manual trigger with grep + project inputs
│
├── Dockerfile                      ← Runner image mirroring CI
├── .dockerignore
└── docker-compose.yml              ← tests / report / headed services
```

### How to describe this in one sentence

> *"Every feature area is its own folder with a `Steps` class and
> a `P1Tests` + `P2Tests` spec file — exactly the three-file-per-area
> pattern the reference suite's Android team uses. The base class is one TypeScript file
> composing fixtures in the same order as the reference suite's RuleChain."*

## 1.4  The RuleChain analogy — how UITestBase.ts actually works

Open [`src/testSteps/base/UITestBase.ts`](./src/testSteps/base/UITestBase.ts).

In plain English, this is what happens when any spec runs:

1. **Playwright gives us a fresh `page`.**
2. **Our fixture wraps that `page`** and applies each "rule" in order:
   - `UncaughtExceptionRule` → catches any unhandled page errors.
   - `DisabledTestRule` → checks the test's tags for `@disabled` and skips if found.
   - `PdpConfigurationRule` → per-test env tweaks (viewport, dark mode, etc.).
   - `NotificationsRule` → auto-dismisses browser notification prompts.
   - `BotProtectionHeaderRule` → adds a bypass header for bot-blocked sites.
3. **`NetworkHelper.blockAds()`** → kills ad/tracking requests so tests are
   faster and more stable.
4. **`setRegion()`** → sets locale/timezone to match the active project.
5. **Hands the `page` to the test.**
6. **After the test:** `TestWatcherRule` runs, grabbing extra screenshots on
   failure (mirrors the reference suite's `ScreenshotTaker.kt`).

Every page-object class (`LoginSteps`, `CheckoutSteps`, …) is also exposed
as a fixture so tests can just destructure them:

```typescript
test('P1 | CHECKOUT | happy path', async ({ checkoutSteps, profileSteps }) => {
    await profileSteps.verifyLoggedInAs('JM Demo P1');
    await checkoutSteps.proceedToCheckout();
    // ...
});
```

That syntax is doing exactly what `protected val checkoutSteps = CheckoutSteps(composeTestRule)`
does in the reference suite's Kotlin world — making each `Steps` instance available by
name inside the test body.

## 1.5  How a single test runs — the lifecycle

Picture this sequence when you type `npm run test:p1`:

```
┌─────────────────────────────────────────────────────────────────────────┐
│ 1. Playwright reads playwright.config.ts                                │
│    - loads the 4 projects                                               │
│    - registers reporters (list, html, junit, json, custom)              │
│    - resolves globalSetup → tests/global.setup.ts                       │
└─────────────────────────────────────────────────────────────────────────┘
                              │
                              ▼
┌─────────────────────────────────────────────────────────────────────────┐
│ 2. globalSetup runs ONCE                                                │
│    - DELETE /api/deleteAccount (clean slate)                            │
│    - POST   /api/createAccount (P1 demo user)                           │
│    - That account is now guaranteed to exist for every spec.            │
└─────────────────────────────────────────────────────────────────────────┘
                              │
                              ▼
┌─────────────────────────────────────────────────────────────────────────┐
│ 3. "setup" project runs (because other projects list it as dependency)  │
│    - tests/auth.setup.ts opens a browser, UI-logs-in as the P1 user,    │
│      and saves cookies → .auth/user.json                                │
└─────────────────────────────────────────────────────────────────────────┘
                              │
                              ▼
┌─────────────────────────────────────────────────────────────────────────┐
│ 4. Feature projects (chromium-en-US, webkit-en-US, …) start running.    │
│    For each test:                                                       │
│      a. UITestBase fixture creates the `page` with all rules applied.   │
│      b. test.use({ storageState: AUTH_STATE_FILE }) opts in to the      │
│         saved cookies → test starts LOGGED IN (no manual login steps).  │
│      c. Each test.step() wraps a chunk so the trace reads as a story.   │
│      d. On failure: screenshot, video, trace.zip, and failure-dom.html  │
│         are dropped into test-results/.                                 │
└─────────────────────────────────────────────────────────────────────────┘
                              │
                              ▼
┌─────────────────────────────────────────────────────────────────────────┐
│ 5. Reporters write their output:                                        │
│    - reports/html/           → interactive HTML dashboard                │
│    - reports/junit.xml       → CI-friendly XML                          │
│    - reports/results.json    → machine-readable JSON                    │
│    - reports/traceability-matrix.md → our custom Markdown table         │
│    - (optional) Slack POST summary if SLACK_WEBHOOK is set              │
└─────────────────────────────────────────────────────────────────────────┘
```

The important thing to say in an interview: **"Each layer solves exactly
one problem — I never cram login into every test, I never hard-code
cookies, I never commit screenshots, and I never leave a dirty account
behind."**

---

# PART 2 — All Playwright Concepts

Each concept below has three parts:

- **What it is** (layman)
- **Where in our project** (clickable file reference)
- **Interview one-liner** (exactly what to say)

They're grouped by theme so you can study in blocks.

---

## Group A — Core runner concepts

### A1. Test runner

**What it is:** Playwright ships with its own test runner (you don't need
Mocha or Jest). It discovers `.spec.ts` files, runs them in parallel across
worker processes, retries on failure, and emits reports.

**Where in our project:** Every file ending in `.spec.ts` under
`src/testSteps/**` and `tests/**` is auto-discovered — configured via:

- `playwright.config.ts` → `testDir: '.'` and `testMatch: [...]`

**Interview one-liner:**
> *"Playwright's own runner. Zero setup — no mocha, no karma, no jasmine —
> and it has parallelism, retries, sharding, and tracing built in."*

### A2. `playwright.config.ts`

**What it is:** The one file that controls the whole framework —
projects, reporters, timeouts, baseURL, retries, globalSetup.

**Where:** [`playwright.config.ts`](./playwright.config.ts)

**Interview one-liner:**
> *"Single source of truth. Everything from browsers to Slack hooks is
> driven from here, so there's never a 'how did this test know to…?'
> moment."*

### A3. Projects (`projects: [...]`)

**What it is:** A project is one named combination of
browser × locale × device × storage. Playwright can run every spec against
every project in parallel.

**In our project** we have 5 projects:

| Project name                 | Purpose                                    |
|------------------------------|--------------------------------------------|
| `setup`                      | Runs auth.setup.ts, writes storageState    |
| `chromium-en-US`             | Desktop Chrome, English US                 |
| `webkit-en-US`               | Desktop Safari, English US (cross-browser) |
| `mobile-chrome-pixel7`       | Pixel 7 device profile                     |
| `chromium-fr-FR`             | French locale (localisation coverage)      |

Each feature project has `dependencies: ['setup']`, which means Playwright
guarantees the setup project finishes first.

**Interview one-liner:**
> *"Projects give us a matrix for free. I run the same spec across Chrome,
> Safari, a mobile Pixel 7, and a French locale by changing one CLI flag."*

### A4. Fixtures (`test.extend`)

**What it is:** A fixture is a helper the test runner creates fresh for
every test. Think of it like dependency injection — you declare what you
need in the test signature and Playwright hands it to you.

**Where:** [`src/testSteps/base/UITestBase.ts`](./src/testSteps/base/UITestBase.ts)
— we extend the base `test` and add every `*Steps` page-object plus our
override of `page` (which runs the rule chain).

**Interview one-liner:**
> *"Fixtures are Playwright's version of dependency injection. Instead of
> `new LoginSteps(page)` in every test, I declare `{ loginSteps }` in the
> test parameters and the fixture builds it for me."*

### A5. `test.use({ ... })` — opt-in per spec/describe

**What it is:** A spec or `describe` block can override fixture values for
itself only.

**Where:** Every spec that requires login has:
```ts
test.use({ storageState: AUTH_STATE_FILE });
```
Every spec that must stay anonymous has:
```ts
test.use({ storageState: { cookies: [], origins: [] } });
```
(see [`P1ShopHomeTests.spec.ts`](./src/testSteps/shopHome/P1ShopHomeTests.spec.ts),
[`P1LocaleConfigTests.spec.ts`](./src/testSteps/userLocaleConfiguration/P1LocaleConfigTests.spec.ts))

**Interview one-liner:**
> *"`test.use` lets a single spec change its browser/storage/locale without
> touching the global config — I use it to opt in to the shared login
> cookies, and to opt out when I need an anonymous session."*

### A6. `test.describe` + `test.describe.configure`

**What it is:** Grouping. `describe` makes the output readable;
`describe.configure` sets group-scoped behaviour (retries, parallel mode).

**Where:** [`P2SearchTests.spec.ts`](./src/testSteps/search/P2SearchTests.spec.ts)
uses `test.describe.configure({ retries: 1 })` because search-result
counts fluctuate on the public AUT.

**Interview one-liner:**
> *"Describe gives me grouping for the HTML report; `describe.configure`
> lets me override retries just for one flaky group without raising the
> global retry count."*

### A7. `test.step()`

**What it is:** Wraps a chunk of a test so the trace viewer and HTML
report show it as a named sub-step. The test still runs linearly — this
is purely for readability.

**Where:** Every `*Steps` class wraps its public methods in `test.step`.
Example: [`CheckoutSteps.ts`](./src/testSteps/checkout/CheckoutSteps.ts).

**Interview one-liner:**
> *"Each `test.step` becomes a collapsible section in the HTML report.
> When something fails at 'Proceed to checkout', I don't have to scroll
> through 100 actions — the failing step is right there."*

### A8. Annotations (`testInfo.annotations`)

**What it is:** Arbitrary key/value metadata attached to a test (Jira ID,
priority, description, reproduction link, etc).

**Where:** Every spec's `testInfo.annotations.push({ type: 'jira', description: 'DEMO-101' })`
— consumed by our [`DocumentationReporter`](./src/utils/reporting/DocumentationReporter.ts)
to produce the traceability matrix.

**Interview one-liner:**
> *"Annotations are how I tie tests back to Jira. The custom reporter
> reads them and emits a Markdown traceability matrix that goes straight
> into the release notes."*

### A9. Tags and `--grep`

**What it is:** Tags like `@P1`, `@smoke`, `@regression` are strings in
the test title (or in `{ tag: [...] }`). `--grep "@P1"` runs only tests
whose title matches.

**Where:** Every spec is tagged `@P1 @smoke` or `@P2 @regression` plus a
feature tag (`@login`, `@checkout`, `@a11y`). NPM scripts:

```json
"test:p1": "playwright test --grep @P1",
"test:smoke": "playwright test --grep @smoke",
```

**Interview one-liner:**
> *"Tags let me slice the suite any way the CI pipeline needs —
> `--grep @P1` on PR, `--grep @P2` nightly, `--grep @a11y` for the
> accessibility channel."*

### A10. `test.skip`, `test.fixme`, `test.fail`, `test.slow`

**What it is:** Lifecycle modifiers.
- `skip` → skip unconditionally
- `fixme` → skip but flag "needs fixing"
- `fail` → test is expected to fail (passes if it fails, fails if it passes)
- `slow` → triples the per-test timeout

**Where:** Placeholder P2 specs use `test.fixme('TODO — add P2 scenarios …')`
so the traceability matrix tracks gaps instead of hiding them.

**Interview one-liner:**
> *"`test.fixme` is better than deleting — it keeps the gap visible in
> every report until someone fills it in."*

---

## Group B — Locators and interactions

### B1. Locators

**What it is:** A locator is a lazy reference to an element — it isn't
looked up until you interact with it. That's how Playwright gets its
auto-waiting magic.

**Where:** Every `*Steps` constructor. Example:

```typescript
this.loggedInBanner = page.getByText(/Logged in as/i);
```

**Interview one-liner:**
> *"Locators are lazy — they don't do a DOM query until action time.
> That's why Playwright auto-waits without me writing a single `sleep`."*

### B2. Role-based selectors (`page.getByRole`)

**What it is:** Find elements the way a screen-reader does — by ARIA role
and accessible name. Resilient to CSS/DOM rewrites.

**Where:** Used throughout — e.g. `page.getByRole('heading', { name: /order placed/i })`
in [`CheckoutSteps.ts`](./src/testSteps/checkout/CheckoutSteps.ts).

**Interview one-liner:**
> *"Role selectors give me accessibility-grade resilience for free —
> changing a CSS class doesn't break my tests."*

### B3. `page.getByTestId` + custom `testIdAttribute`

**What it is:** Finds elements by a dedicated test attribute. By default
Playwright looks for `data-testid`, but we told it to look for `data-qa`.

**Where:** `playwright.config.ts`:
```ts
testIdAttribute: 'data-qa',   // automationexercise.com convention
```

**Interview one-liner:**
> *"automationexercise.com tags inputs with `data-qa` rather than
> `data-testid`. One config flip and `page.getByTestId('name-on-card')`
> just works."*

### B4. Auto-waiting

**What it is:** Every action waits for the element to be visible,
enabled, and stable before acting — no manual `waitForElement`.

**Where:** Everywhere. That's why you don't see a single `sleep()` or
`waitForSelector()` in the project.

**Interview one-liner:**
> *"I've never written `Thread.sleep()` in this framework. Auto-waiting
> means a click is really 'wait until clickable, then click'."*

### B5. Keyboard interactions

**What it is:** `page.keyboard.press`, `locator.fill`, `locator.pressSequentially`.

- `fill` → instantly sets value (good for forms)
- `pressSequentially` → types one key at a time (simulates a real user)

**Where:** [`SearchSteps.ts`](./src/testSteps/search/SearchSteps.ts) uses
`pressSequentially` because the AUT's search box ignores `fill` for its
autocomplete.

**Interview one-liner:**
> *"`fill` is the lazy-fast way; `pressSequentially` triggers keydown
> events one by one for inputs that depend on key handlers."*

### B6. Mouse: click, hover, double-click, long-press, scroll

**What it is:** All methods on a `Locator`. `scrollIntoViewIfNeeded`
is the one you'll quote most often.

**Where:** `ProductDisplaySteps.hoverTileAndOpen()` hovers a product tile
to reveal the "View Product" overlay.

**Interview one-liner:**
> *"Hover-reveal UIs test cleanly because the locator for the overlay
> only becomes visible after the hover — Playwright waits for it
> automatically."*

### B7. File upload — `setInputFiles`

**What it is:** Attach a local file to an `<input type="file">`.

**Where:** [`SettingSteps.ts`](./src/testSteps/settings/SettingSteps.ts)
uploads a fake file on the contact-us form.

**Interview one-liner:**
> *"File upload is `locator.setInputFiles(path)` — no OS dialog
> interaction needed because Playwright sets the input directly."*

### B8. Download handling

**What it is:** Downloads emit a `page.on('download')` event. The API
pattern is `const [download] = await Promise.all([page.waitForEvent('download'), triggerClick()])`.

**Where:** [`CheckoutSteps.downloadInvoice`](./src/testSteps/checkout/CheckoutSteps.ts)
waits for the invoice download and asserts the filename.

**Interview one-liner:**
> *"Playwright gives me a `Download` object — I can read the suggested
> filename, save it anywhere, or read the bytes for assertion. I never
> actually touch the filesystem dialog."*

### B9. Dialog handling (`page.on('dialog')`)

**What it is:** `alert()`, `confirm()`, `prompt()` all emit a `dialog`
event. You attach a listener and call `.accept()` or `.dismiss()`.

**Where:** [`P1DeeplinkTests.spec.ts`](./src/testSteps/deeplinking/P1DeeplinkTests.spec.ts)
— a native `confirm()` scenario.

**Interview one-liner:**
> *"If you don't attach a dialog handler Playwright auto-dismisses it.
> I attach one explicitly so I can assert the message text."*

### B10. Popups / multi-tab (`context.waitForEvent('page')`)

**What it is:** When a link opens in a new tab, the new `Page` is emitted
on the context.

**Where:** Same deeplink spec — `_blank` link produces a second page.

**Interview one-liner:**
> *"`context.waitForEvent('page')` is the clean way to capture a popup.
> I then treat that second page like any other — same locators, same
> assertions."*

---

## Group C — Assertions

### C1. Web-first assertions (`expect(locator).toBeVisible()`)

**What it is:** These assertions auto-retry. `toBeVisible()` keeps
re-querying the DOM for up to 10 s (our configured `expect.timeout`)
instead of failing immediately.

**Where:** Every spec.

**Interview one-liner:**
> *"The reason there's no `waitFor` sprinkled through my code is these
> auto-retrying assertions — they *are* the wait."*

### C2. Non-web assertions (`expect(value).toBe(…)`)

**What it is:** The classic Jest-style assertions. Useful for API
responses, filenames, counts.

**Where:** [`health.api.spec.ts`](./tests/api/health.api.spec.ts),
`expect(json.products[0].name).toBe('Stubbed Demo Product')`.

### C3. Soft assertions (`expect.soft`)

**What it is:** The test continues after a failed soft assertion and
fails at the end. Useful when you want to collect multiple findings.

**Where:** [`AccessibilityCheck.ts`](./src/accessibility/AccessibilityCheck.ts)
— every axe violation becomes a soft fail so we see all of them, not
just the first.

**Interview one-liner:**
> *"Soft assertions are for 'tell me everything that's wrong', not
> 'stop at the first thing'. Perfect for accessibility scans."*

### C4. Polling assertions (`expect.poll`)

**What it is:** Calls a function repeatedly until it matches or times out.

**Where:** [`ShopHomeSteps.advanceHeroCarousel()`](./src/testSteps/shopHome/ShopHomeSteps.ts)
polls for the second slide to gain `.active` class.

**Interview one-liner:**
> *"`expect.poll` is auto-wait for anything that isn't a DOM query —
> perfect for class-transition animations."*

### C5. Custom matchers (`expect.extend`)

**What it is:** You can add your own assertions to `expect`. We added
`toHaveCurrencyFormat('Rs.')`.

**Where:** [`ExpectExtensions.ts`](./src/utils/extensions/ExpectExtensions.ts)

The tricky part (interview catnip): making TypeScript recognise it.
Playwright's types expose a global namespace:

```typescript
declare global {
    namespace PlaywrightTest {
        interface Matchers<R, T> {
            toHaveCurrencyFormat(currencyPrefix: string): Promise<R>;
        }
    }
}
```

**Interview one-liner:**
> *"The TypeScript augmentation goes on the global `PlaywrightTest.Matchers`
> namespace, not a module declaration — I debugged that by reading
> Playwright's `MakeMatchers<R, T, ExtendedMatchers>` type."*

### C6. Snapshot / visual assertions (`toHaveScreenshot`)

**What it is:** Pixel-diff against a committed baseline PNG. On first run
with `--update-snapshots` it writes the baseline; on subsequent runs it
asserts the image matches.

**Where:** [`P2ShopHomeTests.spec.ts`](./src/testSteps/shopHome/P2ShopHomeTests.spec.ts)
— captures the hero carousel.

**Interview one-liner:**
> *"Visual regression is one line per baseline. I store baselines
> alongside the spec and set `maxDiffPixels: 50` in config so sub-pixel
> AA doesn't flake us."*

---

## Group D — State, sessions, and data

### D1. `storageState` — persisted cookies + localStorage

**What it is:** A JSON file containing the browser's cookies and
localStorage. Playwright can load it into a fresh context so a test
starts "already logged in".

**Where:** `.auth/user.json`, written by [`tests/auth.setup.ts`](./tests/auth.setup.ts),
consumed by any spec that calls `test.use({ storageState: AUTH_STATE_FILE })`.

**Interview one-liner:**
> *"Login happens once per CI run, not once per test. The 20 tests that
> need a session share the same `.auth/user.json`."*

### D2. Setup project pattern

**What it is:** A Playwright project named `setup` that runs first and
other projects declare `dependencies: ['setup']` to wait for it.

**Where:** `playwright.config.ts`:
```ts
projects: [
    { name: 'setup', testMatch: /tests[\\/]auth\.setup\.ts/, … },
    { name: 'chromium-en-US', dependencies: ['setup'], … },
]
```

**Interview one-liner:**
> *"The setup project writes the storage state; the feature projects
> depend on it, so Playwright's own scheduler guarantees order without
> me writing shell glue."*

### D3. `globalSetup`

**What it is:** A one-shot TypeScript file that runs ONCE before any
projects start. Used for things that have to exist before even setup
can run — like "create our test user in the backend".

**Where:** [`tests/global.setup.ts`](./tests/global.setup.ts) —
`DELETE /api/deleteAccount` then `POST /api/createAccount`.

**Interview one-liner:**
> *"`globalSetup` is for the thing that even the login step depends on.
> In my case: the demo account itself, via REST, before any browser
> opens."*

### D4. API preconditioning — `APIRequestContext`

**What it is:** Playwright's built-in HTTP client. You get one for free
via `page.request` or `context.request`, and it shares cookies with the
browser.

**Where:** [`AuthorizationApiClient.ts`](./src/utils/api/clients/AuthorizationApiClient.ts),
[`UserAccountApiClient.ts`](./src/utils/api/clients/UserAccountApiClient.ts).

**Interview one-liner:**
> *"Instead of logging in through the UI 50 times, I POST to the login
> API, set the cookies on the context, and the browser is already
> logged in for the next 50 tests."*

### D5. `baseURL`

**What it is:** All navigations like `page.goto('/products')` are
resolved against this.

**Where:** `playwright.config.ts`:
```ts
baseURL: process.env.BASE_URL ?? 'https://automationexercise.com'
```

**Interview one-liner:**
> *"One env var swaps between dev/stage/prod. I never hard-code a URL
> in a spec."*

### D6. Test data (faker + static fixtures)

**What it is:** We blend stable constants (`P1_DEMO_ACCOUNT`) with
generated data (via `@faker-js/faker`) in one class: [`TestData.ts`](./src/resources/TestData.ts).

**Interview one-liner:**
> *"Stable where identity matters (the P1 account), generated where
> uniqueness matters (new signups) — all funneled through one `TestData`
> class."*

---

## Group E — Network interception

### E1. `context.route()` / `page.route()`

**What it is:** Intercepts every matching request. You can abort it,
let it continue, or fulfil it with a canned response.

**Where:**
- [`NetworkHelper.blockAds`](./src/utils/helpers/NetworkHelper.ts) → aborts
  ad/tracker requests.
- [`response-stub.spec.ts`](./tests/api/response-stub.spec.ts) → fulfils
  `/api/productsList` with a stub payload.
- [`BotProtectionHeaderRule.ts`](./src/testSteps/base/rules/BotProtectionHeaderRule.ts) → adds a header on the fly.

**Interview one-liner:**
> *"`context.route` is my hammer for three things: speeding up tests by
> aborting ads, driving UI through canned API responses, and adding
> headers without touching the app code."*

### E2. `route.fulfill` — serve a canned response

**What it is:** Pretend to be the server. You decide status, headers, body.

**Where:** [`response-stub.spec.ts`](./tests/api/response-stub.spec.ts).

**Interview one-liner:**
> *"If I want the UI to render an empty cart, an error state, or a
> million products, I don't touch the backend — I fulfil the response
> client-side."*

### E3. `route.abort`

**What it is:** Cancels the request. Browser sees it as a network error.

**Where:** `NetworkHelper.blockAds`.

### E4. `route.continue({ headers })`

**What it is:** Lets the request proceed but with modifications.

**Where:** `BotProtectionHeaderRule.ts` adds an `x-bot-bypass` header.

### E5. `page.waitForRequest` / `page.waitForResponse`

**What it is:** Not interception — observation. Assert that a given
request fires, and inspect it.

**Where:** Second test in [`response-stub.spec.ts`](./tests/api/response-stub.spec.ts)
proves navigating to `/products` issues a GET to `/products`.

**Interview one-liner:**
> *"`waitForRequest` is the API-level version of `expect(button).toHaveText`.
> It's how I prove the UI calls the right endpoint."*

### E6. Important subtlety — APIRequestContext doesn't always go through routes

In the stub test I originally used `page.request.get('/api/productsList')`
and it bypassed the route handler. The fix was to drive the request from
the page context:

```typescript
const json = await page.evaluate(async () => {
    const r = await fetch('/api/productsList');
    return r.json();
});
```

**Interview one-liner:**
> *"If a stubbed route isn't firing, nine times out of ten it's because
> the request is going through `APIRequestContext` instead of the page.
> `page.evaluate(fetch)` keeps it on the browser side."*

---

## Group F — Advanced browser control

### F1. `page.evaluate`

**What it is:** Execute arbitrary JavaScript inside the page. Useful
for reading `navigator.*`, firing custom events, or driving pages that
depend on in-page APIs.

**Where:** [`UserLocaleConfigurationSteps.ts`](./src/testSteps/userLocaleConfiguration/UserLocaleConfigurationSteps.ts)
reads `navigator.language`.

**Interview one-liner:**
> *"When you need to reach something only the page itself knows,
> `page.evaluate` is your trap door into the browser runtime."*

### F2. `page.clock` — virtual time

**What it is:** Install a fake clock inside the page so you can
fast-forward hours/days without actually waiting.

**Where:** [`ClockHelper.ts`](./src/utils/helpers/ClockHelper.ts),
[`clock.spec.ts`](./tests/clock.spec.ts).

**Interview one-liner:**
> *"`page.clock.install()` + `fastForward('24:00:00')` means a
> session-timeout test runs in 20 ms instead of 24 hours."*

### F3. BrowserContext

**What it is:** Think of a context as an incognito profile — its own
cookies, its own localStorage. One browser can host dozens of contexts.

**Where:** Every test gets its own context by default. Setup project
saves cookies to a storage state so later contexts can reuse them.

**Interview one-liner:**
> *"Contexts are how I isolate tests cheaply — no need to spawn a fresh
> browser per test."*

### F4. Trace Viewer (`trace: 'on-first-retry'`)

**What it is:** A time-travelling UI showing every action, DOM snapshot,
network request, and console log for a test run. Opens in a web UI from
a `.zip` file.

**Where:** `playwright.config.ts` — `trace: 'on-first-retry'` means we
record a trace only when a test fails once and is retrying, keeping
artifacts small.

**Interview one-liner:**
> *"The trace viewer is the killer feature. Click a failed test, open
> the zip, and you can scrub through time like a video with the DOM
> rebuilt at each tick."*

### F5. Screenshots and video

**What it is:** `screenshot: 'only-on-failure'`, `video: 'retain-on-failure'`
save a PNG and WebM only for failures.

**Where:** `playwright.config.ts`.

---

## Group G — Accessibility

### G1. `@axe-core/playwright`

**What it is:** Deque's industry-standard a11y scanner, wrapped so
Playwright can run it inside any page.

**Where:** [`AccessibilityCheck.ts`](./src/accessibility/AccessibilityCheck.ts)
runs axe, filters out known legacy issues via
[`AccessibilitySuppressionsRepository.ts`](./src/accessibility/AccessibilitySuppressionsRepository.ts),
and uses soft assertions so all violations surface.

**Where used:** [`P1MemberHomeTests.spec.ts`](./src/testSteps/memberHome/P1MemberHomeTests.spec.ts)
runs an a11y scan on the home page.

**Interview one-liner:**
> *"I treat a11y like any other quality gate. Axe runs in CI, known
> legacy violations live in a suppression registry with a reason, and
> any NEW violation fails the build."*

---

## Group H — Reporting

### H1. Built-in reporters: `list`, `html`, `junit`, `json`, `github`, `blob`

- `list` — live progress to terminal.
- `html` — interactive dashboard at `reports/html/index.html`.
- `junit` — XML for CI dashboards.
- `json` — machine-readable results.
- `github` — Actions annotations + grouping.
- `blob` — **binary blob report per shard** used only for `merge-reports`.

**Where:** `playwright.config.ts` — reporter stack flips based on
`PLAYWRIGHT_BLOB` and `ALLURE` env vars.

### H2. Custom reporter — `DocumentationReporter`

**What it is:** A class that implements the `Reporter` interface. We
hook `onTestEnd` to collect metadata and `onEnd` to emit a Markdown
traceability matrix + an optional Slack notification.

**Where:** [`DocumentationReporter.ts`](./src/utils/reporting/DocumentationReporter.ts).

**Interview one-liner:**
> *"The custom reporter reads my annotations (Jira ID, priority) and
> emits a Markdown table that goes straight into release notes — no
> human copy-paste."*

### H3. Allure (opt-in via `ALLURE=1`)

**What it is:** A richer report with trends, suites, severities,
history. Industry-standard for large QA orgs.

**Where:** `playwright.config.ts` conditionally appends the Allure
reporter; `npm run test:allure`, `npm run allure:generate`,
`npm run allure:open`.

**Interview one-liner:**
> *"Playwright's HTML report is per-run; Allure is the long-term
> dashboard with trends across runs."*

### H4. Slack hook

**What it is:** `DocumentationReporter.postToSlackIfConfigured` POSTs a
summary message to `$SLACK_WEBHOOK`. Fails silently if unreachable so a
Slack outage can never fail the suite.

**Interview one-liner:**
> *"Opt-in via env var. No Slack webhook, no POST — zero coupling."*

### H5. `merge-reports` + blob

**What it is:** When a suite is sharded across runners, each runner
emits a blob (`.zip`). A merge job downloads them all and runs
`playwright merge-reports --reporter html ./all-blob-reports` to produce
one unified HTML + traceability matrix.

**Where:** Every CI workflow ends with a `merge` job. See
[`pr.yml`](./.github/workflows/pr.yml) → `merge:` job.

**Interview one-liner:**
> *"Sharding gives me 4× speed, blob + merge-reports gives me one
> unified report. I don't make reviewers click into 4 separate HTML
> dashboards."*

---

## Group I — Organisation and scaling

### I1. Page Object Model

**What it is:** One class per screen or feature, exposing locators +
actions as methods. Tests never touch raw selectors.

**Where:** Every `*Steps.ts` file. Example:
[`CheckoutSteps.ts`](./src/testSteps/checkout/CheckoutSteps.ts).

**Interview one-liner:**
> *"When the Checkout CSS changes I update one file. The 10 tests that
> use it don't change at all."*

### I2. Data-driven loops

**What it is:** A `for` loop around `test('…', …)` creates one real
test per data row.

**Where:** [`P2SearchTests.spec.ts`](./src/testSteps/search/P2SearchTests.spec.ts)
loops over `testData.searchQueries()`.

**Interview one-liner:**
> *"Each row becomes its own test in the report — I can retry just the
> flaky one without touching the others."*

### I3. Sharding

**What it is:** `--shard=N/M` splits the suite into M buckets; shard N
runs its bucket only. Typically one shard per CI runner.

**Where:** `pr.yml` runs 2 shards, `nightly.yml` runs 4.

### I4. Retries

**What it is:** `retries: 2` in config means a failed test is tried up
to 3 times total. Trace is only recorded on retry, so passes stay fast.

### I5. Timeouts

| Level             | Default in this repo       | Overrideable via                    |
|-------------------|----------------------------|-------------------------------------|
| Per-test          | 90 s                        | `test.setTimeout(ms)`               |
| Per-action        | 15 s                        | `locator.click({ timeout })`        |
| Per-navigation    | 30 s                        | `page.goto(url, { timeout })`       |
| Per-assertion     | 10 s                        | `expect(l).toBeVisible({ timeout })`|

---

# PART 3 — CI Pipeline Deep-Dive

## 3.1  The big picture

You have four workflow files under `.github/workflows/`, each triggered
by a different event, but all built on the same pattern:

```
┌────────────┐    ┌────────────┐    ┌────────────┐
│  shard 1   │    │  shard 2   │    │  shard 3   │        (parallel)
│ (test run) │    │ (test run) │    │ (test run) │
└──────┬─────┘    └──────┬─────┘    └──────┬─────┘
       │                 │                 │
       ▼                 ▼                 ▼
   blob-report-1    blob-report-2     blob-report-3       (artifacts)
       │                 │                 │
       └─────────────────┼─────────────────┘
                         ▼
                ┌─────────────────┐
                │   merge job     │   playwright merge-reports …
                │                 │   custom reporter runs again
                └────────┬────────┘
                         ▼
             ┌───────────────────────┐
             │ html-report (merged)  │
             │ traceability-matrix   │
             │ job summary + Slack   │
             └───────────────────────┘
```

Why this pattern wins:
- Each shard is independent → no cross-shard flakes
- Final report looks like one run → reviewers click one link
- Our custom reporter re-runs in the merge job → traceability matrix
  always reflects the FULL suite, not just a shard

## 3.2  `pr.yml` — P1 smoke on every pull request

**Trigger:** every PR to `main`.

**Key behaviours:**

```yaml
concurrency:
  group: pr-${{ github.ref }}
  cancel-in-progress: true
```
> *"If someone pushes a new commit, the previous run for that PR is
> cancelled. No wasted compute."*

```yaml
strategy:
  fail-fast: false
  matrix:
    shard: [1, 2]
```
> *"Two shards in parallel — half the wall-clock time."*

```yaml
- uses: actions/cache@v4
  with:
    path: ~/.cache/ms-playwright
    key: ${{ runner.os }}-pw-${{ hashFiles('package-lock.json') }}
```
> *"Playwright browsers are ~300 MB each. We cache them keyed on
> `package-lock.json` so we only re-download when the Playwright version
> changes. Saves roughly a minute per shard."*

```yaml
- name: Run P1 smoke
  env:
    PLAYWRIGHT_BLOB: '1'
  run: npx playwright test --project=chromium-en-US --grep @P1 --shard=${{ matrix.shard }}/2
```
> *"`PLAYWRIGHT_BLOB=1` tells our config to swap the reporter stack —
> local gets HTML, CI gets blob + GitHub annotations."*

The `merge` job then:
1. Downloads every `blob-report-*` artifact into one folder
2. Runs `playwright merge-reports --reporter html,./src/utils/reporting/DocumentationReporter.ts ./all-blob-reports`
3. Uploads `html-report` + `traceability-matrix.md`
4. Prints the matrix into the GitHub step summary so reviewers see it
   without downloading anything

## 3.3  `nightly.yml` — full P2 regression

**Trigger:** cron `0 4 * * *` (04:00 UTC) + `workflow_dispatch`.

**Scale:** 3 projects × 4 shards = **12 parallel jobs**.
```yaml
matrix:
  project: [ chromium-en-US, webkit-en-US, chromium-fr-FR ]
  shard:   [ 1, 2, 3, 4 ]
```

**Extras over the PR workflow:**
- `ALLURE=1` env flips on the Allure reporter in addition to blob
- The `merge` job uploads the merged Allure data as its own artifact
  (90-day retention on the traceability matrix, 30-day on HTML)
- Slack webhook posts a message on failure:

```yaml
- name: Notify Slack on failure
  if: failure() && env.SLACK_WEBHOOK != ''
  run: |
    curl -sS -X POST -H 'content-type: application/json' \
      --data "{\"text\":\":red_circle: Nightly P2 regression failed …\"}" \
      "$SLACK_WEBHOOK"
```

**Interview one-liner:**
> *"Nightly runs the full regression across 3 locales × 4 shards in
> parallel, publishes an Allure report, and only pings Slack if
> something breaks — 'quiet success, loud failure' operations model."*

## 3.4  `rc.yml` — release candidate

**Trigger:** push of a tag matching `v*`, plus manual dispatch.

**Scale:** 4 projects × 4 shards = **16 parallel jobs** — this is the
widest matrix (includes mobile Pixel 7).

**Unique piece — release notes generation:**

```yaml
- name: Write release notes
  run: |
    mkdir -p dist
    {
      echo "# ${{ github.ref_name }} — RC test summary"
      echo
      echo "- Workflow run: …"
      echo "- Tag: \`${{ github.ref_name }}\`"
      echo
      cat reports/traceability-matrix.md
      # ...plus optional free-text input
    } > dist/release-notes.md
```

Then `dist/release-notes.md` is uploaded as a 365-day artifact.

**Interview one-liner:**
> *"Each RC tag auto-generates a Markdown release-notes file with the
> full test matrix embedded. Release managers can paste it straight into
> Confluence."*

## 3.5  `adhoc.yml` — manual coverage runs

**Trigger:** `workflow_dispatch` only. Lets anyone kick a run with
custom inputs from the Actions tab:

```yaml
inputs:
  grep:    { description: 'Grep expression', default: '@smoke' }
  project: { type: choice, options: [chromium-en-US, webkit-en-US, mobile-chrome-pixel7, chromium-fr-FR] }
  shards:  { type: choice, options: ['1', '2', '4'] }
```

**Interview one-liner:**
> *"If a dev wants to run just `@checkout` tests on the French locale
> before merging, they don't need me — one click, three dropdowns, done."*

## 3.6  Docker — reproducible local == CI

### `Dockerfile`

```dockerfile
FROM mcr.microsoft.com/playwright:v1.49.0-jammy

USER root
WORKDIR /work
COPY package*.json ./
RUN npm ci --no-audit --no-fund
COPY . .
RUN chown -R pwuser:pwuser /work

USER pwuser
ENV CI=1 PLAYWRIGHT_BLOB=1
CMD ["npx", "playwright", "test"]
```

**Why `pwuser`?**
> *"The Playwright image ships with an unprivileged user already set up
> with browsers. Running tests as root is a bad habit — containers that
> run as root can break host file permissions when they write into
> volume mounts."*

### `.dockerignore`

```
node_modules
.auth
reports
test-results
playwright-report
.git
.github
*.log
.env
.env.local
.DS_Store
```

**Why it matters:**
> *"Without this, every Docker build uploads `node_modules/` (~400 MB)
> into the build context. With it, builds are under 10 MB and layer
> caching actually works."*

### `docker-compose.yml`

Three services, same image:

| Service   | What it does                                            |
|-----------|---------------------------------------------------------|
| `tests`   | Headless run; writes `reports/` and `test-results/` back to host |
| `report`  | Serves the HTML report on `http://localhost:9323`       |
| `headed`  | Opens an X11 window (macOS: XQuartz) for visual debugging |

**Interview one-liner:**
> *"`docker compose run --rm tests` is my 'reproduce the exact CI
> failure locally' button. Same image, same env vars, same browsers."*

## 3.7  Allure vs built-in HTML reporter

| Dimension       | Built-in HTML             | Allure                                 |
|-----------------|---------------------------|----------------------------------------|
| Trends          | Per-run only              | Across all runs                        |
| Grouping        | Flat tree                 | By suite/severity/epic                 |
| History         | None                      | Flaky test detection, history graphs   |
| Setup cost      | Zero                      | Needs `allure-playwright` + CLI to generate |
| Default?        | Yes                       | Opt-in via `ALLURE=1`                  |

**Interview one-liner:**
> *"I keep Playwright HTML on for fast feedback — it's instant. I turn
> Allure on nightly because that's where trending data comes from."*

## 3.8  Slack notifications — two layers

There are TWO Slack integrations:

1. **GitHub Actions curl** in `nightly.yml` — fires if the whole
   workflow fails. Quick and dumb.
2. **`DocumentationReporter.postToSlackIfConfigured`** — fires at end
   of every run with pass/fail totals. More detailed, works locally
   too, not tied to GitHub Actions.

Both are gated behind `SLACK_WEBHOOK` so turning them off is
"delete the secret".

## 3.9  Sharding math (interview gotcha)

**Q: "You have 46 tests and 4 shards — how long does the suite take?"**

Playwright splits by *file*, not test. If one file has 20 tests and the
others have 2 each, shard 1 does the heavy lifting. Rule of thumb:

- Expected wall-clock = (longest shard's wall-clock) + merge overhead
- Longest shard = roughly `total_runtime / shards` **only if** tests are
  evenly distributed across files

**Fix:** split big spec files into smaller ones, or set `fullyParallel: true`
(which we have) so tests within a file can parallelise across workers.

## 3.10  Quick reference — running everything

```bash
# Local
npm test                                   # everything, every project
npm run test:p1                            # @P1 only
npm run test:smoke                         # @smoke only
npm run test:chromium                      # one project
npm run test:ui                            # interactive UI mode
npm run test:allure                        # with Allure output

# CI simulation
PLAYWRIGHT_BLOB=1 npm test                 # blob reporter (same as CI)
npm run ci:merge                           # merge blob dir → html + custom

# Docker
npm run docker:test                        # docker compose run --rm tests
npm run docker:report                      # docker compose up report  →  http://localhost:9323

# Report
npm run report                             # open HTML report
npm run allure:generate && npm run allure:open
```

---

# PART 4 — Nightly Run Walkthrough & Live Q&A

> This section is a Q&A log built by walking through a real nightly run
> (`runs/45413417209`, workflow #21, head `e07405c`) end-to-end. Every
> answer is grounded in actual logs, actual line numbers, and actual
> Playwright `--list` output — nothing invented. Study these if you want
> to speak confidently about the live behaviour of the nightly, not just
> the theory.

---

## 4.1  How many P2 tests execute in the nightly?

**Starting number: 20 P2 test entries per browser/locale project** (confirmed
by `npx playwright test --grep @P2 --list --project=<proj>`).

| Type | Count | What it is |
|---|---:|---|
| Real, executable P2 tests | **10** | Real scenarios that run and assert |
| `test.fixme` placeholders | **9** | Empty stubs — collected by Playwright but skipped at runtime |
| `tests/auth.setup.ts` | **1** | Login + save storageState; tagged `@P2` so `--grep @P2` matches it |
| **Subtotal per project** | **20** | |

Multiply by the matrix:

- **3 projects** (`chromium-en-US`, `webkit-en-US`, `chromium-fr-FR`)
- **4 shards per project** (`--shard=1/4 … 4/4`)
- = **12 parallel GitHub Actions jobs**

End-to-end nightly totals (what you see in the logs):

| Metric | Value |
|---|---:|
| Playwright per-shard `Running N tests` sum across all 12 shards | **69** |
| Of those, real P2 content executions | **30** (10 × 3) |
| Of those, fixme placeholders (skipped) | **27** (9 × 3) |
| Of those, auth.setup runs (1 per shard, re-runs because sharding = separate processes) | **12** (4 shards × 3 projects) |

## 4.2  The 10 real P2 tests + the 9 fixme placeholders

### The 10 that actually assert something

| # | File | Test name |
|---|---|---|
| 1 | `src/testSteps/profile/P2ProfileTests.spec.ts` | `P2 \| PROFILE \| Logout flow redirects to /login` |
| 2 | `src/testSteps/shopHome/P2ShopHomeTests.spec.ts` | `P2 \| HOME \| Hero carousel matches visual baseline` |
| 3 | `src/testSteps/productDetail/P2ProductDetailTests.spec.ts` | `P2 \| PDP \| Gridwall hover reveals "View Product" overlay and navigates` |
| 4 | `src/testSteps/search/P2SearchTests.spec.ts` | `P2 \| SEARCH \| Keyword "dress" returns matching results` |
| 5 | `src/testSteps/search/P2SearchTests.spec.ts` | `P2 \| SEARCH \| Keyword "top" returns matching results` |
| 6 | `src/testSteps/search/P2SearchTests.spec.ts` | `P2 \| SEARCH \| Keyword "jeans" returns matching results` |
| 7 | `tests/api/response-stub.spec.ts` | `P2 \| NET \| /api/productsList can be stubbed to return a canned payload` |
| 8 | `tests/api/response-stub.spec.ts` | `P2 \| NET \| page.waitForRequest asserts the AUT calls expected endpoint` |
| 9 | `tests/clock.spec.ts` | `P2 \| CLOCK \| Install clock → Date.now reads the frozen moment` |
| 10 | `tests/clock.spec.ts` | `P2 \| CLOCK \| fastForward advances the frozen clock instantly` |

**Gotcha:** `P2SearchTests.spec.ts` only contains one `test(...)` call, but
it lives inside a `for` loop over `TestData.searchQueries()` (3 entries:
`dress`, `top`, `jeans`). Playwright materialises that into 3 runtime
tests — hence 1 test() call → 3 runtime entries.

### The 9 `test.fixme` placeholders

All on **line 8** of their respective files, shape `test.fixme('TODO — add P2 scenarios for X', async () => {});`:

| # | File | Line | Placeholder |
|---|---|---:|---|
| 1 | `src/testSteps/checkout/P2CheckoutTests.spec.ts` | 8 | Checkout |
| 2 | `src/testSteps/deeplinking/P2DeeplinkTests.spec.ts` | 8 | Deeplink |
| 3 | `src/testSteps/favorites/P2FavoritesTests.spec.ts` | 8 | Favorites |
| 4 | `src/testSteps/memberHome/P2MemberHomeTests.spec.ts` | 8 | MemberHome |
| 5 | `src/testSteps/navigation/P2NavigationTests.spec.ts` | 8 | Navigation |
| 6 | `src/testSteps/onboarding/P2OnboardingTests.spec.ts` | 8 | Onboarding |
| 7 | `src/testSteps/preReceipt/P2PreReceiptTests.spec.ts` | 8 | PreReceipt |
| 8 | `src/testSteps/settings/P2SettingsTests.spec.ts` | 8 | Settings |
| 9 | `src/testSteps/userLocaleConfiguration/P2LocaleConfigTests.spec.ts` | 8 | LocaleConfig |

**Why they show up as "skipped" and not "failed":** `test.fixme(...)` tells
Playwright *"collect this test, report it, but do not execute the body."*
Because the `describe` is tagged `{ tag: ['@P2', '@regression'] }`,
`--grep @P2` still matches them — so they count in the per-shard
"Running N tests" number but surface in the report with the ⏭ icon.

## 4.3  Per-shard test distribution — which tests land on which shard

Playwright discovers tests in alphabetical order by file path and splits
them into 4 equal slices with `--shard=n/4`. The distribution is
**identical across all 3 projects** (same test files, just different
browser/locale). On every shard the `[setup]` login dependency also
runs — which is why each shard's actual execution count is `content + 1`.

| Shard | Content tests (10 real + 9 fixme, split 4 ways) | + setup | Total | Real | Fixme |
|---|---|---:|---:|---:|---:|
| **1/4** | Checkout (fx), Deeplink (fx), Favorites (fx), MemberHome (fx), Navigation (fx), Onboarding (fx), PreReceipt (fx), PDP hover, Profile logout, Search "dress" | +1 | **11** | 3 | 7 |
| **2/4** | Search "top", Search "jeans", Settings (fx), Shop Home hero, LocaleConfig (fx) | +1 | **6** | 3 | 2 |
| **3/4** | Network productsList stub, Network waitForRequest | +1 | **3** | 2 | 0 |
| **4/4** | Clock install/Date.now, Clock fastForward | +1 | **3** | 2 | 0 |
| **Per-project** | | | **23** | **10** | **9** |

Multiply by 3 projects → **69 test executions** in the full nightly matrix.

## 4.4  What does "12 shards run in parallel on GitHub-hosted runners" mean?

Three ideas packed in that one sentence:

1. **12 shards** — the `nightly.yml` matrix expands `project [3] × shard [4]` into **12 independent GitHub Actions jobs**, each invoking `npx playwright test --grep @P2 --project=<p> --shard=<n>/4`. Playwright's `--shard=n/4` splits the discovered test list into 4 roughly-equal pieces per project and this job runs only its slice.
2. **GitHub-hosted runners** — every job starts `runs-on: ubuntu-latest`. For each of the 12 jobs GitHub spins up a **brand-new, isolated Ubuntu VM** from their shared runner pool. Not self-hosted; not shared; fresh each time.
3. **In parallel** — all 12 VMs are started at the same time. They don't know about each other. The regression stage finishes when the **slowest** shard finishes — not the sum.

### The timing payoff (from run #21)

| Metric | Value | What it means |
|---|---:|---|
| Sum of each shard job's individual runtime | **985 s ≈ 16 m 25 s** | Serial cost if 1 machine ran everything |
| Longest single shard job | **112 s** | The pole that drives parallel wall-clock |
| Merge-reports job (after all shards) | ~20 s | Stitches blob reports → HTML |
| Matrix startup overhead | ~20 s | GitHub spinning up 12 VMs |
| **Total workflow wall-clock** (API `run_started_at` → `updated_at`) | **150 s ≈ 2 m 30 s** | What you actually wait for |

That's a **~6.5× speedup** from parallelism alone.

## 4.5  Is this parallel execution? Yes — and it happens on two layers

Parallelism exists at **two levels** in the nightly:

| Layer | Who controls it | How many | Where configured |
|---|---|---:|---|
| **Job-level** (matrix) | GitHub Actions | **12** (3 projects × 4 shards) | `.github/workflows/nightly.yml` |
| **Test-level** (workers) | Playwright itself | **4 workers per job** | `playwright.config.ts` → `workers: process.env.CI ? 4 : undefined` |
| **Combined concurrency** | both | **up to 48 tests executing simultaneously** | — |

You can see layer 2 on every shard log:

```
Running 11 tests using 4 workers, shard 1 of 4
```

The "**4 workers**" line is Playwright running 4 tests at a time inside
one VM, independently of the fact that 11 other VMs are also running.

## 4.6  How do I extract the logs from a specific workflow run?

Public repo so the API responds for metadata without auth, but the
**logs endpoint requires authentication**.

### Preferred — `gh` CLI
```bash
gh auth login -h github.com

REPO=jmalli-sdet/playwright-demo-framework
RUN=45413417209

gh run view "$RUN" --repo "$REPO" --log > full.log                      # all logs → one text file
gh run view "$RUN" --repo "$REPO" --log-failed > failed.log             # only red steps
gh api "/repos/$REPO/actions/runs/$RUN/logs" > logs.zip                 # per-job zip
unzip -d logs/ logs.zip
gh run download "$RUN" --repo "$REPO" --dir ./artifacts                 # blob/allure/html/traceability
```

### Shortcut — PAT via env var (no keyring change)
```bash
export GH_TOKEN=ghp_xxx
gh run view "$RUN" --repo "$REPO" --log > full.log
```

### GUI fallback
Open the run → **⋯** menu → **Download log archive** (same zip as the API endpoint).

## 4.7  Reading pass/fail/flaky from real log output

Each shard log ends with Playwright's `github` reporter footer, e.g.:

```
  7 skipped
  4 passed (16.9s)
[DocumentationReporter] 11 tests recorded ({"✅ passed":4,"⏭ skipped":7})
```

### Run #21 — per-shard breakdown (all 12 jobs, parsed from the logs)

| Shard job | Disc | Pass | Fail | Skip | Flaky | Playwright time | Job wall |
|---|---:|---:|---:|---:|---:|---:|---:|
| chromium-en-US · 1/4 | 11 | 4 | 0 | 7 | 0 | 16.9 s | 112 s |
| chromium-en-US · 2/4 | 6 | 3 | 0 | 2 | 1 | 32.0 s | 73 s |
| chromium-en-US · 3/4 | 3 | 3 | 0 | 0 | 0 | 9.7 s | 77 s |
| chromium-en-US · 4/4 | 3 | 3 | 0 | 0 | 0 | 10.3 s | 97 s |
| webkit-en-US · 1/4 | 11 | 3 | 0 | 7 | 1 | 60.0 s | 112 s |
| webkit-en-US · 2/4 | 6 | 3 | 0 | 2 | 1 | 18.9 s | 60 s |
| webkit-en-US · 3/4 | 3 | 3 | 0 | 0 | 0 | 16.6 s | 62 s |
| webkit-en-US · 4/4 | 3 | 3 | 0 | 0 | 0 | 15.5 s | 62 s |
| chromium-fr-FR · 1/4 | 11 | 3 | 0 | 7 | 1 | 29.3 s | 74 s |
| chromium-fr-FR · 2/4 | 6 | 4 | 0 | 2 | 0 | 11.5 s | 82 s |
| chromium-fr-FR · 3/4 | 3 | 3 | 0 | 0 | 0 | 10.1 s | 83 s |
| chromium-fr-FR · 4/4 | 3 | 2 | 0 | 0 | 1 | 32.9 s | 92 s |
| **TOTAL** | **69** | **37** | **0** | **27** | **5** | **263.7 s** | **985 s** |

### Reconciling the two "passed" numbers you'll see

- Playwright's per-shard footer reports **37 clean passes + 5 flaky** (flaky = failed on first attempt, passed on retry).
- The merged `DocumentationReporter` on the `merge` job reports `74 tests recorded ({"✅ passed":42,"⏭ skipped":27,"❌ failed":5})`. That's **37 + 5 flaky-that-passed = 42 passed**, and the "5 failed" entries are the first-attempt failures of the 5 flakies (each retry attempt is counted separately).

### The 5 flakies from run #21 (passed on retry — not real bugs, but watchlist)

| Shard | Test |
|---|---|
| webkit-en-US · 1/4 | `P2 \| PROFILE \| Logout flow redirects to /login` — `banner.toBeVisible` timed out once at `ProfileSteps.ts:74` |
| webkit-en-US · 2/4 | `P2 \| SEARCH \| Keyword "jeans" returns matching results` |
| chromium-en-US · 2/4 | `[setup] authenticate as P1 user and persist storageState` (Cloudflare interstitial) |
| chromium-fr-FR · 1/4 | `P2 \| PDP \| Gridwall hover reveals "View Product" overlay and navigates` |
| chromium-fr-FR · 4/4 | `[setup] authenticate as P1 user and persist storageState` (Cloudflare interstitial) |

The two `[setup]` flakies are the "One moment, please…" Cloudflare
interstitial that `auth.setup.ts`'s `MAX_LOGIN_ATTEMPTS = 3` loop is
designed to absorb — and did.

## 4.8  `chromium-en-US` vs `webkit-en-US` — what's the difference?

The project name is `<browser-engine>-<locale>`:

| Project | Browser engine | Locale | Timezone |
|---|---|---|---|
| `chromium-en-US` | Chromium (Chrome/Edge/Opera/Brave/Arc) | `en-US` | `America/New_York` |
| `webkit-en-US` | WebKit (Safari + every browser on iOS/iPadOS) | `en-US` | `America/New_York` |
| `chromium-fr-FR` | Chromium | `fr-FR` | `Europe/Paris` |

The **only** difference between `chromium-en-US` and `webkit-en-US` is
the browser engine — same locale, same timezone, same tests.

### Why run both when they test "the same thing"?

Chromium and WebKit are **two completely independent codebases** maintained
by different companies (Google vs Apple):

| Area | Why it matters in tests |
|---|---|
| CSS rendering | WebKit renders some CSS differently — a `toHaveScreenshot` baseline looks different per engine (hence the per-project PNGs under `*.spec.ts-snapshots/`) |
| JS APIs | Chromium often ships new APIs months before WebKit; code can work in Chrome and fail in Safari |
| Event timing | Click/focus/hover event ordering differs — selectors "stable" in Chromium can flake in WebKit (exactly what run #21 showed on the Profile logout) |
| Network stack | TLS, cookies, service workers all behave slightly differently |
| Performance | WebKit's test time on the same shard: **60 s** vs chromium's **16.9 s** — Safari's automation harness is just slower |

### Real-user coverage split

| Project | Represents |
|---|---|
| `chromium-en-US` | ~65 % of desktop users (Chrome/Edge/Opera/Brave/Arc) in US-English |
| `webkit-en-US` | ~20 % of users — Safari on macOS + every browser on iOS (Apple forces WebKit on iOS even for "Chrome" app) |
| `chromium-fr-FR` | French-speaking users — covers i18n axis (currency, date, strings, timezone-sensitive UI) |

The 3-project matrix gives coverage along **two axes**: browser engine
(`chromium` vs `webkit`) × locale (`en-US` vs `fr-FR`). Adding a
`webkit-fr-FR` or `chromium-de-DE` would be a logical extension, but 3
is a solid cost/coverage trade-off.

## 4.9  What does Docker contribute to the GitHub Actions run?

**Nothing.** Zero. None of the 5 workflow files in `.github/workflows/`
reference Docker, Dockerfile, container, or `docker compose` (`rg -i
'docker|container|image:|services:' .github/workflows/*.yml` → no
matches).

### What Docker *is* used for in this repo — a developer-convenience tool

Three files form the Docker layer:

| File | Purpose |
|---|---|
| `Dockerfile` | Builds `playwright-demo-framework:local` based on `mcr.microsoft.com/playwright:v1.49.0-jammy` (official Microsoft image with Ubuntu + Node + all 3 browsers baked in) |
| `docker-compose.yml` | 3 services (`tests`, `report`, `headed`) over the same image |
| `.dockerignore` | Keeps `node_modules`, `reports`, `.auth`, `.git`, etc. out of the build context |

The three `docker compose` services, in plain English:

| Service | In one sentence | When to reach for it |
|---|---|---|
| `tests` | Run the Playwright suite headless inside a container; results mounted back to the host via `./reports` + `./test-results` | New contributor, or reproducing a CI failure on your laptop with identical browsers |
| `report` | Serve the HTML report at `http://localhost:9323` | Share a report with a teammate who doesn't have Node installed |
| `headed` | Run headed via X11 forwarding (needs XQuartz on macOS) | Visual debugging without installing browsers locally |

### The three ways to run the suite, side by side

| Mode | Command | Where it runs | Node/browsers install | Who uses it |
|---|---|---|---|---|
| Native local | `npm test` | Your laptop | You installed them | Day-to-day dev |
| Docker local | `npm run docker:test` | Container on your laptop | Baked into image | New contributor / clean repro |
| CI (GitHub Actions) | cron / `workflow_dispatch` | Fresh GitHub-hosted Ubuntu VM | `npx playwright install` step each run | Automated nightly (no human) |

All three use the **same tests**, same `--grep @P2`, same reporters.
Only the runtime environment differs — and only the first two touch
Docker.

### Why CI deliberately does NOT use Docker

| Concern | Native VM (what we do) | Docker-in-Actions (what we don't) |
|---|---|---|
| Startup time | ~15 s (checkout + setup-node + `npm ci` with cache) | ~45–90 s extra for `docker pull` / `docker build` |
| Browser cache | `actions/cache@v4` keyed on `package-lock.json` — hits across runs | Needs a registry push/pull or rebuilds each run |
| Blob reports upload | Direct from runner to `actions/upload-artifact@v4` | Needs volume mount gymnastics |
| Debug a red run | SSH / tmate into runner | Shell into a container inside the runner |

### Indirect CI value even though CI doesn't run Docker

Dockerfile pins `FROM mcr.microsoft.com/playwright:v1.49.0-jammy`;
`package.json` pins `@playwright/test@^1.49.0`. Keeping these two in
lockstep means **a test that passes locally in Docker will pass in CI**
because both environments have the same Chromium/WebKit versions that
ship with Playwright 1.49. When you bump Playwright, bump both lines
together.

## 4.10  Why are Node.js and npm required for Playwright?

Playwright is **a Node.js library**, and your tests are TypeScript
files — neither can execute without the Node runtime and the npm
package manager that fetched Playwright onto your disk in the first
place.

### The kitchen analogy

| Thing | Cooking role | Playwright role |
|---|---|---|
| **Node.js** | The stove — supplies heat to cook with | The runtime that actually *executes* JavaScript/TypeScript |
| **npm** | The grocery store — brings ingredients to your pantry | The package manager that downloads Playwright and all its helpers into `node_modules/` |
| **Playwright library** | The recipe book | A reusable library that knows how to drive browsers |
| **Your `*.spec.ts` files** | The dishes you cook | The actual test scenarios |

### Why Node specifically

JavaScript originally only ran inside browsers. Node.js is what lets it
run outside a browser — on your laptop, in a CI VM, inside a container.
Because Playwright chose Node as its runtime, running Playwright means
running Node. (Playwright also has a Python flavour; this repo is the
Node/TypeScript one.)

### Why npm specifically

Your test framework isn't just Playwright. It uses:

```
"devDependencies": {
    "@playwright/test":       "^1.49.0",   // core
    "@axe-core/playwright":   "^4.14.0",   // accessibility
    "@faker-js/faker":        "^9.3.0",    // fake test data
    "allure-playwright":      "^3.14.0",   // Allure reporter
    "dotenv":                 "^16.4.7",   // .env support
    "typescript":             "^5.6.3",    // transpile .ts → .js
    "@types/node":            "^22.10.1"   // Node type definitions
}
```

`npm ci` reads `package.json`, fetches those 7 (plus ~400 transitive)
packages, and drops them into `node_modules/`. Without that step there
is literally no Playwright binary on disk for `npx playwright test` to
invoke.

### Where this chain lives in `.github/workflows/nightly.yml`

Three steps appear before any test runs:

```
- uses: actions/checkout@v4          # clone the repo onto the fresh VM
- uses: actions/setup-node@v4        # install Node 20 (the stove)
  with: { node-version: 20, cache: npm }
- run: npm ci                        # restore the grocery list to node_modules/
- run: npx playwright install        # install the browser binaries Playwright drives
- run: npx playwright test …         # finally — run the suite
```

Remove either Node or npm and the whole chain falls apart at step 2 or 3.

---

## Appendix — the 60-second "tell me about your project" script

> *"I built a Playwright + TypeScript framework whose structure mirrors
> a prior enterprise Android automation suite — same `testSteps/<area>/{Steps, P1Tests,
> P2Tests}` layout, same `UITestBase` + rule chain, same separation
> between resources, utils, and feature specs. It runs against
> `automationexercise.com`, sharded across a 4-project matrix in GitHub
> Actions. On every PR two shards run @P1 smoke in parallel, each emits a
> blob report, and a merge job stitches them into one HTML dashboard
> plus a Markdown traceability matrix that gets posted straight into the
> PR summary. Nightly runs the full P2 regression across Chrome, Safari,
> and French locale on four shards each with Allure trending and a Slack
> hook. Release-candidate tags produce auto-generated release notes. I
> also wrote a custom Playwright reporter, a custom expect matcher, an
> accessibility scan with a known-issue suppression repo, visual
> regression baselines, and full Docker support so local == CI."*

That's your 60-second opener. Everything else in this doc is your backup.

---

*Last updated: Evening 4 — 46 tests across 15 feature areas, 4 CI
workflows, 54+ Playwright concepts covered.*

*Addendum — Part 4 (Nightly Run Walkthrough & Live Q&A): added from a
live code-walkthrough session using nightly run #21 (`45413417209`,
head `e07405c`) as the reference run. Covers P2 test inventory, shard
distribution, log extraction, flaky analysis, browser-engine coverage,
Docker's role, and the Node/npm runtime chain.*
