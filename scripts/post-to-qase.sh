#!/usr/bin/env bash
#
# post-to-qase.sh — local developer helper for running the Qase reporter.
#
# Direct analog of what Nike's Fastlane lane + Jenkinsfile stage does, boiled
# down to the smallest shell contract so an engineer can post their own local
# `reports/results.json` to Qase without waiting for CI.
#
# Usage:
#   # 1. run the tests (any variant) — must emit reports/results.json
#   npm run test:p1
#
#   # 2. post to Qase
#   QASE_API_TOKEN=xxxxx ./scripts/post-to-qase.sh
#
# Optional env overrides (all default to what CI uses):
#   PROJECT_CODE     default: DEMO
#   PLATFORM         default: Playwright
#   LANGUAGE         default: en
#   REGION           default: US
#   VERSION          default: 0.1.0-local
#   TEST_PRIORITY    default: P1
#   REPORTER_REPO    default: <your-gh-user>/playwright-qase-execution-reporter
#                    OR point at a local checkout via REPORTER_PATH=~/Documents/playwright-qase-execution-reporter
#   REPORTER_REF     default: main (for a tag-pinned run, set this to e.g. v1.0.0)
#   QASE_PLAN_ID     optional — link the run under a Test Plan
#   QASE_ENVIRONMENT_ID  optional — Qase environment per locale split
#
set -euo pipefail

PROJECT_CODE="${PROJECT_CODE:-DEMO}"
PLATFORM="${PLATFORM:-Playwright}"
LANGUAGE="${LANGUAGE:-en}"
REGION="${REGION:-US}"
VERSION="${VERSION:-0.1.0-local}"
TEST_PRIORITY="${TEST_PRIORITY:-P1}"

if [[ -z "${QASE_API_TOKEN:-}" ]]; then
  echo "ERROR: QASE_API_TOKEN must be exported before running this script." >&2
  exit 1
fi

if [[ ! -s reports/results.json ]]; then
  echo "ERROR: reports/results.json not found. Run the Playwright tests first." >&2
  exit 1
fi

# ─── Fetch (or reuse local checkout of) the reporter ─────────────────────────
WORK_DIR="$(pwd)/.qase-reporter"
if [[ -n "${REPORTER_PATH:-}" ]]; then
  # Point at an already-cloned sibling checkout — matches the Nike developer
  # loop where engineers edit the reporter locally while iterating.
  REPORTER_DIR="${REPORTER_PATH}"
  echo "Using local reporter checkout at: ${REPORTER_DIR}"
else
  REPORTER_REPO="${REPORTER_REPO:-$(git config --get remote.origin.url | sed -E 's#.*[:/]([^/]+)/[^/]+\.git#\1#')/playwright-qase-execution-reporter}"
  REPORTER_REF="${REPORTER_REF:-main}"
  REPORTER_DIR="${WORK_DIR}/playwright-qase-execution-reporter"
  rm -rf "${WORK_DIR}"
  mkdir -p "${WORK_DIR}"
  echo "Cloning ${REPORTER_REPO}@${REPORTER_REF} into ${REPORTER_DIR}"
  git clone --depth 1 --branch "${REPORTER_REF}" \
    "https://github.com/${REPORTER_REPO}.git" "${REPORTER_DIR}"
fi

# ─── Install into a venv ─────────────────────────────────────────────────────
python3 -m venv "${REPORTER_DIR}/venv"
# shellcheck disable=SC1091
source "${REPORTER_DIR}/venv/bin/activate"
pip install --quiet --upgrade pip
pip install --quiet -r "${REPORTER_DIR}/requirements.txt"

# ─── Entry 1: generate Qase bulk-results JSON ────────────────────────────────
python3 "${REPORTER_DIR}/QaseResultsGenerator.py" \
  "${PROJECT_CODE}" "${PLATFORM}" "${LANGUAGE}" "${REGION}" "${VERSION}" "${TEST_PRIORITY}"

# ─── Entry 2: create run + post results + complete + Slack ───────────────────
RUN_TITLE="${TEST_PRIORITY} | ${PLATFORM} | ${LANGUAGE}_${REGION} | Automated Test | ${VERSION}"
python3 "${REPORTER_DIR}/QaseExecutionReporter.py" \
  "${PROJECT_CODE}" "${PLATFORM}" "${LANGUAGE}" "${REGION}" "${VERSION}" "${TEST_PRIORITY}" "${RUN_TITLE}"

echo
echo "Done. Qase run: ${RUN_TITLE}"
[[ -s slackMessage.txt ]] && echo "Slack summary written to slackMessage.txt"
