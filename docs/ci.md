# AgentSeal in CI

Nothing is published yet: every recipe builds AgentSeal from source.

## GitHub Actions

```yaml
permissions: { contents: read, security-events: write }
jobs:
  agentseal:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@11d5960a326750d5838078e36cf38b85af677262 # v4
      - uses: pabloios/agentseal/action@<commit-sha>
        with: { fail-on: high }
```

Pin `<commit-sha>` to a commit you have reviewed. Code Scanning on private
repositories requires GitHub Advanced Security; without it set `upload: 'false'`.

Use the `pull_request` event. Never use `pull_request_target` with a checkout of
the pull request: it would run next to your secrets.

**A pull request can silence itself.** `agentseal.config.json` is read from the
scanned tree, so its `ignore` list comes from the branch under review. Protect
that file with CODEOWNERS.

## Any other CI

```bash
git clone https://github.com/pabloios/agentseal.git /tmp/agentseal
cd /tmp/agentseal
git checkout <commit-sha>
pnpm install --frozen-lockfile
pnpm build
node packages/cli/dist/main.js scan "$CI_PROJECT_DIR" --sarif > "$CI_PROJECT_DIR/agentseal.sarif"
```

Exit codes: 0 clean, 1 findings, 2 usage error, 3 environment error.

## Git hook

`agentseal hooks install` adds a `post-checkout` hook that warns when the files
no longer match `agent-lock.json`. See [lockfile.md](lockfile.md).
