# Qase reporting

This framework posts every CI run's results to [Qase](https://qase.io) via the
sibling [`playwright-qase-execution-reporter`](https://github.com/jmallick/playwright-qase-execution-reporter)
Python package. The wiring mirrors Nike's internal pattern for Android, where
the automation repo calls `automated-jira-execution-reporter` from a Jenkins
stage — see
[`Jenkinsfile-android-qe-multi-threaded-dynamic-jira-execution.groovy`](https://github.com/nike-mobiletestautomation/mpe.app.nikeapp-android/blob/main/Fastlane/Jenkinsfile-android-qe-multi-threaded-dynamic-jira-execution.groovy).

## End-to-end flow

```
┌────────────────────────────────────┐    ┌─────────────────────────────────┐
│ test spec                          │    │ playwright.config.ts            │
│  testInfo.annotations.push({       │    │   reporter: ['json', {          │
│    type: 'jira',                   │ →  │     outputFile:                 │
│    description: 'DEMO-1201'        │    │     'reports/results.json' }]   │
│  });                               │    │                                 │
└────────────────────────────────────┘    └──────────────┬──────────────────┘
                                                         │
┌────────────────────────────────────────────────────────▼──────────────────┐
│ .github/workflows/{pr,nightly,rc}.yml                                     │
│   ├── per-shard upload: playwright-json-<project>-<shard>                 │
│   └── merge job: `playwright merge-reports --reporter json` →             │
│                   upload-artifact `playwright-json-results`               │
└────────────────────────────────────────┬──────────────────────────────────┘
                                         │ workflow_run: completed
                                         ▼
┌─────────────────────────────────────────────────────────────────────────────┐
│ .github/workflows/post-results-to-qase.yml                                  │
│   1. download-artifact playwright-json-results                              │
│   2. git clone playwright-qase-execution-reporter (depth 1, --branch <ref>) │
│   3. python3 QaseResultsGenerator.py   → reformattedTestResults.json        │
│   4. python3 QaseExecutionReporter.py  → Qase run created + results posted  │
│      (+ Slack summary written to slackMessage.txt)                          │
│   5. python3 TestCaseCoverageReporter.py (best-effort)                      │
└──────────────────────────────┬──────────────────────────────────────────────┘
                               ▼
                       ┌────────────────┐
                       │ Qase run       │
                       │ (= Jira Test   │
                       │  Execution     │
                       │  ticket)       │
                       └────────────────┘
```

## Public contract — test annotations

Every automated test **must** carry a Qase/Jira case id as a Playwright
annotation with `type: 'jira'`:

```ts
testInfo.annotations.push(
    { type: 'jira',     description: 'DEMO-1201' },   // ← required, Qase case id
    { type: 'priority', description: 'P1' },          // ← recommended, drives test:p1/p2 scripts
    { type: 'description', description: 'Human-readable scenario summary.' },
);
```

The annotation type string **`jira`** is a public contract that the reporter
reads via `TestResultsFormatter._extractAnnotation(..., 'jira')`. Do **not**
rename it when the base/annotations layer is eventually hoisted into a shared
foundation package — if a convenience wrapper is added, keep the on-wire type
value equal to the string `'jira'`.

The `description` value must match `^[A-Z]+-\d+$` (Qase case ids are project-scoped
integers; the reporter strips the prefix via `convertJiraKeyToCaseId`).

## CI wiring

### Producer side (this repo)

`playwright.config.ts` emits `reports/results.json` in **both** local and CI
(`PLAYWRIGHT_BLOB=1`) modes. Per-shard JSON is uploaded by each test job; the
`merge` job in `pr.yml`, `nightly.yml`, and `rc.yml` runs
`playwright merge-reports --reporter json` over all blob shards and uploads
the merged file as the `playwright-json-results` artifact.

### Consumer side (`.github/workflows/post-results-to-qase.yml`)

Triggered on `workflow_run: completed` for the three test workflows. On manual
dispatch you pass an upstream `run_id` to pull the artifact from.

Required repo secret: `QASE_API_TOKEN` (= Nike's `ATF_JIRA_PAT`).
Optional: `SLACK_WEBHOOK`, `QASE_PLAN_ID`, `QASE_ENVIRONMENT_ID`,
`QASE_SUITE_ID`, `QASE_PROJECT_CODE`, `REPORTER_REPO`, `REPORTER_REF`.

Pinning: set `REPORTER_REF` as a repo variable to a tag like `v1.0.0` to lock
the reporter version for release stability (= Nike's `git clone --branch
release` pattern).

## First-time setup (one-time, outside the repo)

All of these are configured in **GitHub → repo → Settings → Secrets and
variables → Actions**. The workflow fails closed without `QASE_API_TOKEN`;
everything else is optional and has a safe default.

### Required

| Kind | Name | Value | Nike analog |
|---|---|---|---|
| Secret | `QASE_API_TOKEN` | Qase personal API token — [generate at `app.qase.io/user/api/token`](https://app.qase.io/user/api/token). Sent as the `Token:` header. | `ATF_JIRA_PAT` in `withCredentials(usernamePassword(credentialsId: 'ATF_JIRA_PAT', …))` |

### Optional — Slack notification

| Kind | Name | Value |
|---|---|---|
| Secret | `SLACK_WEBHOOK` | Slack [incoming webhook URL](https://api.slack.com/messaging/webhooks) for the channel that should receive the post-run summary. Leave unset to skip the Slack step. |

### Optional — Qase run shape

| Kind | Name | Value | Default |
|---|---|---|---|
| Variable | `QASE_PROJECT_CODE` | The Qase project code the runs belong to | `DEMO` |
| Variable | `QASE_PLAN_ID` | Qase Test Plan id to attach each run under. Equivalent of Jira `customfield_26747` (Test Plan link). | unset — runs are not plan-linked |
| Variable | `QASE_ENVIRONMENT_ID` | Qase environment id (used to split results per locale / build flavor) | unset |
| Variable | `QASE_SUITE_ID` | Qase suite id — scopes the coverage reporter to one suite instead of the whole project | unset |

### Optional — Reporter pinning

| Kind | Name | Value | Default |
|---|---|---|---|
| Variable | `REPORTER_REPO` | `<owner>/<repo>` of the reporter to clone at CI time | `${{ github.repository_owner }}/playwright-qase-execution-reporter` |
| Variable | `REPORTER_REF` | Git ref to pin the reporter to. Set to a tag like `v1.0.0` for release stability; leave as `main` for rolling. | `main` |

### Verification — first run

After the secrets/variables are in place:

1. Push any commit to `main`, or trigger a producer workflow manually from
   the Actions tab. One of **PR • P1 Smoke / Nightly • P2 Regression / RC •
   Full suite** will run and upload the `playwright-json-results` artifact.
2. GitHub automatically fires the `workflow_run: completed` trigger on
   `.github/workflows/post-results-to-qase.yml`. Watch the **Post results to
   Qase** workflow run.
3. Check its GITHUB_STEP_SUMMARY for the created Qase run URL + Slack
   preview; the run appears in Qase under the configured project.

If something is misconfigured and you need to re-post without re-running the
tests, go to **Actions → Post results to Qase → Run workflow** and pass the
upstream workflow's `run_id` as `upstream_run_id`. The workflow will download
the existing `playwright-json-results` artifact and replay it.

## How the wiring maps to Nike's, stage by stage

The pipeline is a direct translation of Nike's
`Jenkinsfile-android-qe-multi-threaded-dynamic-jira-execution.groovy` into
GitHub Actions. Every Jenkins stage has a GH Actions counterpart below.

```
Nike (Jenkinsfile)                           │ This repo (GH Actions)
─────────────────────────────────────────────┼──────────────────────────────────────────────────
stage("Pull on-device results") {            │ step "Upload Playwright JSON (per-shard)"
  adb pull $EXTERNAL_APP_STRORAGE/           │   upload-artifact playwright-json-<project>-<shard>
   .../reformattedTestResults.json           │
  adb pull testDocumentation.json            │ (N/A — Playwright reports crashes in-band)
}                                            │
                                             │
stage("Create Test Execution") {             │ step "Merge blobs → JSON (for Qase reporter)"
  curl POST /issue  issuetype 12207          │   playwright merge-reports --reporter json
  XrayImportBuilder importFilePath:          │   upload-artifact playwright-json-results
   reformattedTestResults.json               │
}                                            │
                                             │ workflow_run: completed  ────────┐
                                             │                                  │
                                             │ post-results-to-qase.yml ◄───────┘
stage("Report to Jira") {                    │   step "Clone + install reporter"
  rm -rf automated-jira-execution-reporter   │     rm -rf playwright-qase-execution-reporter ||:
  git clone ...                              │     git clone --depth 1 --branch "${REPORTER_REF}"
  python3 -m venv .../venv                   │     python3 -m venv .../venv
  pip3 install -r requirements.txt           │     pip install -r requirements.txt
                                             │   step "Generate Qase bulk-results JSON"
                                             │     python3 QaseResultsGenerator.py "$PROJECT_CODE" ...
  python3 NikeAppAndroidReporter.py          │   step "Create Qase run + post results + Slack"
    Android ${TEST_PRIORITY} ${LANGUAGE}     │     python3 QaseExecutionReporter.py "$PROJECT_CODE"
    ${REGION} ${VERSION_NUMBER}              │       "$PLATFORM" "$LANGUAGE" "$REGION" "$VERSION"
    "${TEST_EXECUTION_TICKET_SUMMARY}"       │       "$TEST_PRIORITY" "$RUN_TITLE"
}                                            │
                                             │
stage("AaaS coverage") {                     │   step "Generate Qase coverage report"
  JIRA_PROJECT=FAQE CONSUMER=NikeApp         │     continue-on-error: true
  TestCaseCoverageReporter.py                │     TEST_CASE_PRIORITY=$TEST_PRIORITY
}                                            │     python3 TestCaseCoverageReporter.py
```

### Per-stage detail

| # | Nike Jenkins stage | This repo | Notes |
|---|---|---|---|
| 1 | `stage("Pull on-device results")` — `adb pull reformattedTestResults.json` + `testDocumentation.json` from each device shard | Per-shard `actions/upload-artifact` of `reports/results.json` emitted by Playwright's `['json', …]` reporter | `testDocumentation.json` has no equivalent — Playwright reports browser errors in-band, no on-device crash backfill needed |
| 2 | `stage("Create Test Execution")` — `curl POST /issue  issuetype 12207` to Jira + `step([$class: 'XrayImportBuilder', endpointName: '/multipart', …])` | `merge` job step **"Merge blobs → JSON (for Qase reporter)"** → `playwright merge-reports --reporter json` → `upload-artifact playwright-json-results` | Qase has no "create Test Execution ticket" step separate from "post results"; the single `createTestRun` call in `QaseExecutionReporter.py` handles both. The merge step combines per-shard JSONs into one file. |
| 3 | `stage("Report to Jira")` block 1: `rm -rf automated-jira-execution-reporter ; git clone ...; python3 -m venv venv; pip3 install -r requirements.txt` | `post-results-to-qase.yml` step **"Clone + install playwright-qase-execution-reporter"** — `git clone --depth 1 --branch "${REPORTER_REF}"`, `python3 -m venv`, `pip install --upgrade pip`, `pip install -r requirements.txt` | Same clone-at-CI-time pattern. `--depth 1 --branch "${REPORTER_REF}"` is the pinning hook (= Nike's `git clone --branch release`). |
| 4 | `stage("Report to Jira")` block 2: `python3 NikeAppAndroidReporter.py Android ${TEST_PRIORITY} ${LANGUAGE} ${REGION} "${VERSION_NUMBER}" "${TEST_EXECUTION_TICKET_SUMMARY}"` | Two steps: **"Generate Qase bulk-results JSON"** (`QaseResultsGenerator.py`) + **"Create Qase run + post results + complete + write Slack message"** (`QaseExecutionReporter.py`) | Nike's single Python script does both; the Qase port splits them so the run creation can include the `cases:` list from the already-produced bulk JSON. Positional-argv shape: Nike is `PLATFORM TEST_PRIORITY LANGUAGE REGION VERSION TICKET_SUMMARY`; Qase adds `PROJECT_CODE` at pos 1 and slides `TEST_PRIORITY` to pos 6 (see reporter README). |
| 5 | Jenkins `withCredentials([usernamePassword(credentialsId: 'ATF_JIRA_PAT', passwordVariable: 'PASSWORD')])` wrapper | `env:` block: `QASE_API_TOKEN: ${{ secrets.QASE_API_TOKEN }}` on the step that needs it | Same "env-var is source of truth" convention. Qase uses the `Token:` header; Jira used `Authorization: Bearer`. |
| 6 | `withEnv(["TEST_EXECUTION_TICKET_SUMMARY=…"])` + inline string template | GH Actions `env:` setup + `echo "RUN_TITLE=…" >> "$GITHUB_ENV"` | Run-title template is identical shape: `"${TEST_PRIORITY} \| ${PLATFORM} \| ${LANGUAGE}_${REGION} \| Automated Test \| ${VERSION}"`. |
| 7 | Slack post lives in a different downstream Jenkins job that reads `slackMessage.txt` | `post-results-to-qase.yml` step **"Post Slack message"** — `curl -X POST` to `secrets.SLACK_WEBHOOK` with the `slackMessage.txt` payload | Same file name, same JSON shape (`{"text": "<content>"}`). |
| 8 | `stage("AaaS coverage")` — `if (SEND_RESULTS_TO_AAAS.toBoolean())` guarded coverage reporter run | `post-results-to-qase.yml` step **"Generate Qase coverage report"** with `continue-on-error: true` | Env-var set is adapted: Nike uses `JIRA_PROJECT=FAQE CONSUMER=NikeApp PLATFORM=Android LANGUAGE REGION TEST_CASE_PRIORITY`; Qase uses `PROJECT_CODE PLATFORM LANGUAGE REGION TEST_CASE_PRIORITY [QASE_SUITE_ID]`. |
| 9 | Jenkins build log is the only trace of what happened | Final step **"Post run summary to GITHUB_STEP_SUMMARY"** surfaces run URL, Slack preview, coverage JSON directly in the Actions tab | GH Actions niceness, no Nike equivalent needed. |

### Credentials & env-var mapping

| Nike (Jenkins) | This repo (GH Actions) | Scope |
|---|---|---|
| `credentialsId: 'ATF_JIRA_PAT'` → `env.PASSWORD` | `secrets.QASE_API_TOKEN` → `env.QASE_API_TOKEN` | Only the API-posting step |
| `TICKET_SUMMARY` (position 6) | `RUN_TITLE` (position 7) | Reporter CLI arg |
| `PLATFORM` (position 1) | `PROJECT_CODE` (position 1, new) + `PLATFORM` (position 2) | Reporter CLI arg |
| `TEST_PRIORITY` (position 2) | `TEST_PRIORITY` (position 6) | Reporter CLI arg |
| `LANGUAGE`, `REGION`, `VERSION_NUMBER` (positions 3–5) | `LANGUAGE`, `REGION`, `VERSION` (positions 3–5) | Reporter CLI arg — identical |
| `withCredentials(...)` block scope | per-step `env:` block scope | GH Actions equivalent of Jenkins block scoping |

## Nike parity map

| Nike `automated-jira-execution-reporter` | This framework |
|---|---|
| Jenkinsfile stage "Create Test Execution" (hand-rolled `curl` + `XrayImportBuilder` with `issuetype 12207`) | `QaseExecutionReporter.py` → `QaseApiHelper.createTestRun` (single POST, Qase has no issuetype split) |
| Jenkinsfile stage "git clone automated-jira-execution-reporter" | `post-results-to-qase.yml` step "Clone + install playwright-qase-execution-reporter" |
| `python3 NikeAppAndroidReporter.py Android ${TEST_PRIORITY} ${LANGUAGE} ${REGION} "${VERSION_NUMBER}" "${TEST_EXECUTION_TICKET_SUMMARY}"` | `python3 QaseExecutionReporter.py "$PROJECT_CODE" "$PLATFORM" "$LANGUAGE" "$REGION" "$VERSION" "$TEST_PRIORITY" "$RUN_TITLE"` |
| `ATF_JIRA_PAT` in `withCredentials` | `QASE_API_TOKEN` in `secrets` |
| `TICKET_SUMMARY` env var (position 6) | `RUN_TITLE` env var (position 7 — PROJECT_CODE added to position 1) |
| `adb pull reformattedTestResults.json` per-device | per-shard `actions/upload-artifact` of `reports/results.json` + `playwright merge-reports --reporter json` |
| Marathon JUnit XML parser (`AndroidReportHelper.processCrashedTests`) | N/A — Playwright reports browser errors in-band |
| `TestCaseCoverageReporter.py JIRA_PROJECT=FAQE CONSUMER=NikeApp ...` | `TestCaseCoverageReporter.py` with `PROJECT_CODE`, `TEST_CASE_PRIORITY`, `QASE_SUITE_ID` |

## Local developer loop

```bash
# Run tests
npm run test:p1

# Post results to Qase (defaults: PROJECT_CODE=DEMO, PLATFORM=Playwright, …)
export QASE_API_TOKEN=xxxxx
npm run qase:post

# Or pin to a local reporter checkout while iterating on it:
REPORTER_PATH=~/Documents/playwright-qase-execution-reporter npm run qase:post
```

See `scripts/post-to-qase.sh` for the full override list.

## Deliberate deviations from Nike's reporter

These are documented in the reporter's own README too; repeating them here so
anyone debugging the pipeline knows they are *intentional*, not gaps:

1. **No crash-detection pass.** Nike re-parses JUnit against on-device
   `testDocumentation.json` to back-fill crashed cases. Playwright doesn't
   have this failure mode — browser errors land in `results[-1].errors[0]`
   already, so `TestResultsFormatter._walkSuite` handles them in-line.
2. **No deprecated-case pruning sweep.** `QaseApiHelper.caseExists` is
   implemented; a bulk pruner isn't. Add it if cases get archived often.
3. **No multi-case fan-out annotation.** Nike iOS has `nikeAppTestsAddition`
   where one test contributes to several Jira keys. If needed, add a
   `jira-also` annotation type and extend `_walkSuite`.
