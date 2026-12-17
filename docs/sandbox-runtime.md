# Sandbox runtime detection

`@lockagent/sandbox` detects a container runtime before LockAgent starts a
behavioral sandbox run. Detection is fail-closed and does not execute the hook
or MCP server.

Supported modes:

- `auto`: try Docker first, then Podman.
- `docker`: require Docker; do not fall back.
- `podman`: require Podman; do not fall back.
- `none`: disable the sandbox and return no runtime.

Minimum versions:

| Runtime | Minimum |
|---|---|
| Docker | 20.10.0 |
| Podman | 4.0.0 |

Detection reports the runtime, installed version and immutable image reference.
The image reference includes an OCI digest; tagged image names are not sufficient
as the sandbox image contract.

```ts
import { detectSandboxRuntime } from '@lockagent/sandbox';

const runtime = await detectSandboxRuntime('auto');
if (!runtime.available) {
  throw new Error('sandbox runtime disabled');
}
```

Errors use stable codes:

- `SANDBOX_RUNTIME_UNAVAILABLE`
- `SANDBOX_RUNTIME_VERSION_UNSUPPORTED`

The sandbox image currently reserves the release-family image reference. The
published immutable digest must replace the development pin before end-to-end
sandbox runs; the run-argument builder rejects the all-zero development digest.

## Container run restrictions

The `createSandboxRunCommand` builder prepares Docker- and Podman-compatible
`run` arguments. It uses no shell and does not forward the host environment.
The command disables networking, mounts the root filesystem read-only, limits
PIDs/memory/CPU, enables `no-new-privileges` and provides a noexec/nosuid `/tmp`.
The runner and `strace` run as root with only `SETUID`, `SETGID`, `SYS_PTRACE`,
`KILL` and `DAC_OVERRIDE`. `strace -u agent` runs the workload as UID 1000 with
no capabilities, so it cannot signal the tracer. It cannot reach `/lockagent/out`
either, because the image makes `/lockagent` a root-only directory. That parent
matters: Docker Desktop does not enforce file permissions inside bind mounts.

The input snapshot is mounted read-only at `/work`. An empty, separate output
directory is mounted writable at `/lockagent/out`; these paths cannot overlap, be
symlinks, contain commas, or name filesystem roots. Image pulling is disabled:
the pinned image must already exist locally. The builder only prepares argv;
it does not start containers or run repository code.

## Optional egress proxy

Egress remains disabled unless the host explicitly starts an `EgressProxyServer`
and passes its Unix socket to `createSandboxRunCommand`. The socket is mounted
at `/run/lockagent-egress.sock`; the container keeps `--network=none`. The
traced runner starts a loopback-only HTTP proxy bridge and supplies proxy
environment variables only to the workload. Workloads that ignore proxy
variables still cannot reach the network directly.

The host proxy accepts only HTTP `CONNECT` to port 443 for an exact
`allowDomains` entry. Wildcards and IP-literal entries are rejected. It
resolves all DNS answers before connecting, rejects the request if any answer
is not globally routable, and connects to one of the validated IP literals so
the connection does not perform a second DNS lookup. If a visible TLS SNI is
present, it must exactly match the `CONNECT` host. The bounded JSONL proxy log
records the requested host, resolved addresses, and visible SNI; it never
records request headers or tunnel contents. The proxy also rejects
`Authorization`, `Cookie`, and `Proxy-Authorization` headers.

This is a non-intercepting TLS tunnel, not a guarantee that a workload cannot
send credentials inside encrypted HTTPS to an explicitly allowed host. The
proxy injects no credentials and has no access to the host environment, but it
cannot inspect or remove credentials inside TLS. Encrypted ClientHello (ECH)
can hide the inner SNI, so ClientHellos carrying the ECH extension are rejected
to preserve the hostname allowlist guarantee.
The tunnel follows HTTP `CONNECT` semantics ([RFC 9110 §9.3.6](https://www.rfc-editor.org/rfc/rfc9110#section-9.3.6));
SNI observation follows the TLS server-name extension ([RFC 6066 §3](https://www.rfc-editor.org/rfc/rfc6066#section-3)),
with the visibility limit specified by [Encrypted ClientHello](https://www.rfc-editor.org/rfc/rfc9849).

The host proxy must run on the same host as the container runtime, and that
runtime must support bind-mounting the Unix socket. The implementation is
covered by local socket-pair tests, but has not yet been exercised in a real
Docker/Podman sandbox; the immutable sandbox image digest is still a placeholder.

## Traced workload runner

`engine/sandbox.py` is the container-side runner. It accepts a command as an
argument vector and invokes only `/usr/bin/strace` with file, network, process,
and signal tracing enabled, including `-ttt` timestamps. The workload runs
with an empty environment by default; proxy mode adds only loopback proxy
variables. Its trace is written to `/lockagent/out/raw`. Shell parsing is not used.

The runner refuses to start unless the image contains
`/etc/lockagent-sandbox`, a root-owned, non-writable regular file containing
`lockagent-sandbox-v1`. The image must provide this marker before the runner is
packaged for use. The module is intended to be the container's PID 1: after a
maximum 30-second timeout it sends `SIGTERM`, escalates to `SIGKILL` for the
traced process group, and exits so the container runtime can clean up remaining
processes in the container. Workload stdout and stderr are written to exclusive,
mode-0644 files at `/lockagent/out/stdout.log` and `/lockagent/out/stderr.log`; they never share the
RPC engine's stdout protocol stream.

`engine/mcp_probe.py` launches MCP stdio servers under the same tracer, relays
newline-delimited JSON-RPC over pipes, and writes the bounded transcript to
`/lockagent/out`. It requires the same image marker and uses only a fixed sandbox `PATH`
plus loopback proxy variables when egress is configured, never the host
environment. `safe-call` remains opt-in because it invokes tool code, even
though its dummy arguments and process are sandboxed.

This runner does not start Docker or Podman on the host; `lockagent sandbox`
does. It runs the published image pinned in `packages/sandbox/src/runtime.ts`
and never pulls it by itself. To test a change to the image, build it with
`make sandbox-image` and pass the printed digest as `--image-digest`.
