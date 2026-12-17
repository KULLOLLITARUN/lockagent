# Changelog

## Unreleased

- Renamed the project from AgentSeal to LockAgent: npm packages are now
  `@lockagent/*`, the CLI is `lockagent`, config is `lockagent.config.json`
  and env vars start with `LOCKAGENT_`. The lockfile is still `agent-lock.json`
- Static scan of agent configuration, instructions and MCP files
- `agent-lock.json` and verification against it
- `lockagent sandbox`: traced, network-less container run with behavioral rules
- `scan --sarif`, GitHub Action and Claude Code plugin
- `audit --packages` and `audit --semantic`
- Benchmark corpus (`make bench`)
- The sandbox image is published to GHCR and pinned by digest
- Fixed: `deny` entries and `http://localhost` endpoints are no longer reported
- Detect secret exfiltration orders, base64-decoded execution (AS-CC-012) and
  redirected provider endpoints (AS-CC-013); quoted warnings are no longer
  reported as prompt injection
