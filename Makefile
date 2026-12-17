.PHONY: sandbox-image install test test-snapshot typecheck build ci clean

install:
	pnpm install --frozen-lockfile

test:
	pnpm test

test-snapshot:
	python3 -m unittest discover -s engine -p 'test_*.py' -v

typecheck:
	pnpm typecheck

build:
	pnpm build

# Prints the digest to pass as --image-digest.
sandbox-image:
	docker build -f docker/sandbox.Dockerfile -t ghcr.io/pabloios/lockagent-sandbox:0.1.0-alpha.0 .
	docker image inspect --format '{{.Id}}' ghcr.io/pabloios/lockagent-sandbox:0.1.0-alpha.0

ci: typecheck test test-snapshot build

clean:
	rm -rf packages/*/dist coverage

.PHONY: bench
bench:
	BENCH_REPORT=1 pnpm exec vitest run packages/core/test/benchmark.test.ts --disableConsoleIntercept
