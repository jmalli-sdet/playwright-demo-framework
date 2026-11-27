# Architecture

See `README.md` for the full Mermaid diagram.

## Reporting integrations

- **Qase (= Jira+Xray Test Execution)** — every CI run posts results to Qase
  via the sibling `playwright-qase-execution-reporter`. The wiring mirrors
  Nike's internal pattern that calls `automated-jira-execution-reporter` from
  a Jenkins stage. Full details + annotation contract:
  [`docs/qase-reporting.md`](./qase-reporting.md).

## Public contracts (do not break without a plan)

- `testInfo.annotations.push({ type: 'jira', description: '<KEY>' })` on every
  test — consumed by the Qase reporter's `TestResultsFormatter`. The literal
  string `'jira'` for the annotation type is a public contract; keep it
  stable even when the `src/utils/annotations/` layer is hoisted into a
  shared foundation package.
- `reports/results.json` is emitted in both local AND CI/blob reporter stacks
  (`playwright.config.ts`). The `merge` job in each workflow produces a
  merged variant uploaded as the `playwright-json-results` artifact — the
  `workflow_run` trigger in `post-results-to-qase.yml` depends on that
  artifact name.
