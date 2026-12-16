# Security policy

LockAgent is pre-release (`0.1.0-alpha`). Only the latest commit on `main` gets fixes.

## Reporting a vulnerability

Use **Security → Report a vulnerability** on the GitHub repository. Do not open a
public issue. Include a minimal reproduction with harmless stand-ins (no real
payloads or credentials).

There is no guaranteed response time. Please allow 90 days before disclosing.

## In scope

- Content from a scanned repository running on the host
- A workload escaping the sandbox, reaching the network, or altering its trace
- Secrets leaking into output, or to a model or registry you did not name
- A crafted artifact that makes a rule or the scanner crash or hang

## Known limits (not vulnerabilities by themselves)

- A clean result does not prove a repository is safe. Rules are patterns and can
  be evaded; see `benchmarks/corpus.json` and its expected output.
- The sandbox observes one run. Code that waits, or checks for a sandbox, can
  behave differently elsewhere.
- A container is not a virtual machine: a kernel or runtime bug can break it.
- A pull request can silence findings through `lockagent.config.json`. Protect
  that file with CODEOWNERS.
- A hostile file can talk the semantic auditor into reporting nothing.
