# Contributing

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
