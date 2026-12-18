# Releasing to npm

`.github/workflows/release.yml` publishes `@lockagent/core`, `@lockagent/sandbox`,
`@lockagent/engine-client` and `@lockagent/cli` when a `v*` tag is pushed. It uses
npm Trusted Publishing (OIDC), so no npm token is stored in GitHub, and every
version carries a provenance attestation that links it to the commit and the
workflow run that built it.

## One-time setup (maintainer)

1. On npmjs.com, sign in with two-factor authentication and create the
   organization `lockagent` (free for public packages). The scope must be yours
   before anything can be published under `@lockagent/`.
2. In GitHub, Settings → Environments → New environment `npm`. Add yourself as a
   required reviewer, so each release waits for your approval.
3. npm only lets you add a trusted publisher to a package that exists. For the
   first release of each package, publish once from your own machine
   (`npm publish <tarball> --access public --tag next` with the tarballs from a
   dry run), or use a short-lived granular token, then revoke it.
4. For each of the four packages, npmjs.com → package → Settings → Trusted
   publishing → GitHub Actions: owner `pabloios`, repository `lockagent`,
   workflow `release.yml`, environment `npm`. Then set "Publishing access" to
   require two-factor authentication and disallow tokens.

## Each release

1. Set the same version in all four `packages/*/package.json`.
2. Run the workflow by hand (Actions → Release → Run workflow). This checks,
   packs, installs the tarballs, scans a fixture and runs `npm publish --dry-run`.
3. Tag and push: `git tag v0.1.0-alpha.1 && git push origin v0.1.0-alpha.1`.
4. Approve the `npm` environment when GitHub asks.

A version with a hyphen (`0.1.0-alpha.1`) goes to the `next` dist-tag; only a
plain version (`0.1.0`) becomes `latest`.

## Known limits

- `lockagent sandbox` needs Python 3 on the host and Docker or Podman. The CLI
  ships the host-side engine modules (`snapshot.py`, `trace.py`) in
  `dist/engine/`, and the rest of the engine runs inside the sandbox image.
- The packages have no README of their own yet, so their npm pages are empty.
