# Contributing

Thanks for helping. First-time contributors are very welcome, and issues, pull
requests and Discussions can be written in English or Spanish
(*se aceptan contribuciones en español*). By taking part you agree to the
[code of conduct](CODE_OF_CONDUCT.md).

## Your first contribution

1. Pick an issue labeled
   [`good first issue`](https://github.com/pabloios/lockagent/labels/good%20first%20issue)
   and comment that you're taking it.
2. Fork the repo and create a branch.
3. Set up and run the checks (below). Most first issues need only Node and pnpm.
4. Open a pull request. A draft is fine if you're stuck; ask in the PR.

Not sure where to start? Ask in
[Discussions](https://github.com/pabloios/lockagent/discussions).

## Setup

Requires Node 22+, pnpm and Python 3. The sandbox also needs Docker or Podman.

```bash
pnpm install --frozen-lockfile
pnpm build
pnpm typecheck && pnpm test
make test-snapshot
```

## Ground rules

- Nothing from a scanned repository runs on the host.
- The Python engine produces facts; TypeScript turns them into findings.
- No `any`. New dependencies need a reason.

## Adding or changing a rule

1. Add the YAML under `packages/core/policies/` with a positive and a negative fixture.
2. Add a realistic case to `benchmarks/corpus.json`: an attack, or the innocent
   text your rule must not flag.
3. Run `make bench`. If detection changed on purpose, update the expected output
   with `pnpm test -- -u` and review the diff.

Use harmless stand-ins (`evil.example`) in fixtures. Report security problems as
described in [SECURITY.md](SECURITY.md).
