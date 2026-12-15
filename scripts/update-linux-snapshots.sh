#!/usr/bin/env bash
# Renews the Linux e2e snapshots (e2e/__snapshots__/*-linux.png) in the same Docker image the CI uses, so they match it.
# Run from the repository root; needs Docker:
#   MSYS_NO_PATHCONV=1 docker run --rm --ipc=host -v "$PWD:/repo" mcr.microsoft.com/playwright:v1.66.0-noble bash /repo/scripts/update-linux-snapshots.sh
# (Keep the image tag in step with @playwright/test and with .github/workflows/ci.yml.)
set -e
work=/work
mkdir $work
cd /repo
# A clean copy: node_modules from Windows or macOS has the wrong native binaries.
tar --exclude=node_modules --exclude=dist --exclude=test-results --exclude=playwright-report --exclude=.git -cf - . | tar -xf - -C $work
cd $work
npm ci --no-audit --no-fund
CI=1 npx playwright test --update-snapshots --retries=0 || true
CI=1 npx playwright test --retries=0   # the second run must pass against what the first one wrote
cp -r e2e/__snapshots__/. /repo/e2e/__snapshots__/
