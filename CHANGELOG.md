# Changelog

## Unreleased

- Static scan of agent configuration, instructions and MCP files
- `agentseal.lock` and verification against it
- `agentseal sandbox`: traced, network-less container run with behavioral rules
- `scan --sarif`, GitHub Action and Claude Code plugin
- `audit --packages` and `audit --semantic`
- Benchmark corpus (`make bench`)
- Fixed: `deny` entries and `http://localhost` endpoints are no longer reported
