import {
  PROVIDERS,
  SEVERITY_ORDER,
  UsageError,
  type Config,
  type ProviderId,
  type Severity,
} from '@lockagent/core';

export interface ScanArgs {
  readonly command: 'scan';
  readonly root: string | undefined;
  readonly json: boolean;
  readonly sarif: boolean;
  readonly quiet: boolean;
  readonly baseline: string | undefined;
  readonly include: readonly string[];
  readonly exclude: readonly string[];
  readonly providers: readonly ProviderId[];
  readonly rulesDirs: readonly string[];
  readonly builtinRules: boolean;
  readonly failOn: Severity | undefined;
  readonly maxFiles: number | undefined;
  readonly maxDepth: number | undefined;
  readonly maxFileBytes: number | undefined;
}

export interface LockArgs {
  readonly command: 'lock';
  readonly root: string | undefined;
}

export interface VerifyArgs {
  readonly command: 'verify';
  readonly root: string | undefined;
  readonly trustPolicy: string | undefined;
  readonly ci: boolean;
}

export interface DiffArgs {
  readonly command: 'diff';
  readonly before: string;
  readonly after: string;
}

export type TrustTarget =
  | { readonly kind: 'path'; readonly path: string }
  | { readonly kind: 'all'; readonly confirmed: true };

export interface TrustArgs {
  readonly command: 'trust';
  readonly target: TrustTarget;
}

export interface HooksArgs {
  readonly command: 'hooks';
  readonly action: 'install';
}

export interface SandboxArgs {
  readonly command: 'sandbox';
  readonly root: string | undefined;
  readonly workload: readonly string[];
  /** Claude Code hook event to run instead of an explicit command. */
  readonly hook: string | undefined;
  readonly imageDigest: string | undefined;
  readonly timeoutSeconds: number;
  readonly keep: boolean;
  readonly json: boolean;
}

export interface AuditArgs {
  readonly command: 'audit';
  readonly root: string | undefined;
  readonly semantic: boolean;
  readonly packages: boolean;
  readonly backend: 'ollama' | 'openai-compatible';
  readonly baseUrl: string | undefined;
  readonly model: string | undefined;
  readonly maxArtifacts: number;
  readonly failOn: Severity | undefined;
  readonly json: boolean;
}

export type ParsedArgs =
  | AuditArgs
  | SandboxArgs
  | ScanArgs
  | LockArgs
  | VerifyArgs
  | DiffArgs
  | TrustArgs
  | HooksArgs
  | { readonly command: 'help' }
  | { readonly command: 'version' };

const USAGE = `lockagent — provenance and audit for AI agent configuration surfaces

Usage:
  lockagent scan [root] [options]
  lockagent lock [root]
  lockagent verify [root] [--trust-policy <path>]
  lockagent verify [root] [--ci] [--trust-policy <path>]
  lockagent diff <before-lockfile> <after-lockfile>
  lockagent trust <path>
  lockagent trust --all --yes
  lockagent hooks install
  lockagent audit [root] [--packages] [--semantic --model <name> [--backend ollama|openai-compatible] [--base-url <url>]]
  lockagent sandbox [root] --image-digest <sha256:…> [--timeout <1-30>] [--keep] [--json] (--hook <event> | -- <command...>)

Commands:
  lock [root]            Generate or refresh agent-lock.json
  verify [root]          Verify artifacts against agent-lock.json
  diff <before> <after>  Compare two lockfiles semantically
  trust <path>           Mark one unsigned entry as reviewed
  trust --all --yes      Mark all unsigned entries as reviewed
  hooks install          Install an advisory post-checkout verification hook

  sandbox [root] -- ...  Run a command against a repository snapshot in a
                         network-less container and report what it did;
                         --hook runs the repository's hooks for that event

  audit [root]           Opt-in checks that use the network: --packages looks
                         up installed package names in npm, PyPI and crates.io;
                         --semantic sends redacted files to the model you name
                         (API key from LOCKAGENT_API_KEY)

Options:
  --json                 Machine readable output (schemaVersion 1)
  --sarif                SARIF 2.1.0 output, for Code Scanning
  --quiet                Print findings only; JSON output is unchanged
  --baseline <report>    Prior LockAgent JSON report to suppress known findings
  --include <glob>       Additional glob to scan (repeatable)
  --exclude <glob>       Glob to skip (repeatable)
  --provider <id>        Restrict adapters (repeatable)
  --rules <dir>          Extra rule pack (repeatable)
  --no-builtin           Do not load the bundled policy pack
  --fail-on <severity>   Exit 1 threshold: info|low|medium|high|critical
                         (default: config failOn, then high)
  --max-files <n>        Maximum number of matched files (default 5000)
  --max-depth <n>        Maximum directory depth (default 12)
  --max-file-bytes <n>   Maximum size per file (default 1048576)
  --trust-policy <path> Explicit pack verification trust policy
  --ci                   Emit a machine-readable verification result on stdout
  -h, --help             Show this help
  -v, --version          Show version

Exit codes:
  0 clean   1 findings, lockfile drift, or lockfile differences   2 usage   3 environment

Refuses to scan a filesystem root, and does not follow symlinks.
`;

export function usage(): string {
  return USAGE;
}

export function parseArgs(argv: readonly string[]): ParsedArgs {
  const [command, ...rest] = argv;

  if (command === undefined || command === '-h' || command === '--help' || command === 'help') {
    return { command: 'help' };
  }
  if (command === '-v' || command === '--version') {
    return { command: 'version' };
  }
  if (command === 'lock') {
    return parseLockArgs(rest);
  }
  if (command === 'verify') {
    return parseVerifyArgs(rest);
  }
  if (command === 'diff') {
    return parseDiffArgs(rest);
  }
  if (command === 'trust') {
    return parseTrustArgs(rest);
  }
  if (command === 'hooks') {
    return parseHooksArgs(rest);
  }
  if (command === 'audit') {
    return parseAuditArgs(rest);
  }
  if (command === 'sandbox') {
    return parseSandboxArgs(rest);
  }
  if (command !== 'scan') {
    throw new UsageError('UNKNOWN_COMMAND', `unknown command: ${command}`);
  }

  let root: string | undefined;
  let json = false;
  let sarif = false;
  let quiet = false;
  let baseline: string | undefined;
  const include: string[] = [];
  const exclude: string[] = [];
  const providers: ProviderId[] = [];
  const rulesDirs: string[] = [];
  let builtinRules = true;
  let failOn: Severity | undefined;
  let maxFiles: number | undefined;
  let maxDepth: number | undefined;
  let maxFileBytes: number | undefined;

  for (let i = 0; i < rest.length; i += 1) {
    const arg = rest[i];
    if (arg === undefined) continue;

    switch (arg) {
      case '--json':
        json = true;
        break;
      case '--sarif':
        sarif = true;
        break;
      case '--quiet':
        quiet = true;
        break;
      case '--baseline':
        baseline = requireValue(rest, ++i, '--baseline');
        break;
      case '-h':
      case '--help':
        return { command: 'help' };
      case '-v':
      case '--version':
        return { command: 'version' };
      case '--include':
        include.push(requireValue(rest, ++i, '--include'));
        break;
      case '--exclude':
        exclude.push(requireValue(rest, ++i, '--exclude'));
        break;
      case '--provider':
        providers.push(requireProvider(requireValue(rest, ++i, '--provider')));
        break;
      case '--rules':
        rulesDirs.push(requireValue(rest, ++i, '--rules'));
        break;
      case '--no-builtin':
        builtinRules = false;
        break;
      case '--fail-on':
        failOn = requireSeverity(requireValue(rest, ++i, '--fail-on'));
        break;
      case '--max-files':
        maxFiles = requirePositiveInt(requireValue(rest, ++i, '--max-files'), '--max-files');
        break;
      case '--max-depth':
        maxDepth = requirePositiveInt(requireValue(rest, ++i, '--max-depth'), '--max-depth');
        break;
      case '--max-file-bytes':
        maxFileBytes = requirePositiveInt(
          requireValue(rest, ++i, '--max-file-bytes'),
          '--max-file-bytes',
        );
        break;
      default:
        if (arg.startsWith('-')) {
          throw new UsageError('UNKNOWN_FLAG', `unknown flag: ${arg}`);
        }
        if (root !== undefined) {
          throw new UsageError('EXTRA_ARGUMENT', `unexpected extra argument: ${arg}`);
        }
        root = arg;
    }
  }

  if (json && sarif) {
    throw new UsageError('INVALID_ARGUMENT', '--json and --sarif cannot be combined');
  }

  return {
    command: 'scan',
    root,
    json,
    sarif,
    quiet,
    baseline,
    include,
    exclude,
    providers,
    rulesDirs,
    builtinRules,
    failOn,
    maxFiles,
    maxDepth,
    maxFileBytes,
  };
}

function parseAuditArgs(argv: readonly string[]): AuditArgs | { readonly command: 'help' } {
  let root: string | undefined;
  let semantic = false;
  let packages = false;
  let backend: AuditArgs['backend'] = 'ollama';
  let baseUrl: string | undefined;
  let model: string | undefined;
  let maxArtifacts = 20;
  let failOn: Severity | undefined;
  let json = false;

  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index] ?? '';
    if (arg === '-h' || arg === '--help') return { command: 'help' };
    if (arg === '--semantic') semantic = true;
    else if (arg === '--packages') packages = true;
    else if (arg === '--json') json = true;
    else if (arg === '--backend') {
      const value = requireValue(argv, ++index, arg);
      if (value !== 'ollama' && value !== 'openai-compatible') {
        throw new UsageError('INVALID_ARGUMENT', '--backend must be ollama or openai-compatible');
      }
      backend = value;
    } else if (arg === '--base-url') baseUrl = requireValue(argv, ++index, arg);
    else if (arg === '--model') model = requireValue(argv, ++index, arg);
    else if (arg === '--max-artifacts') {
      maxArtifacts = requirePositiveInt(requireValue(argv, ++index, arg), arg);
    } else if (arg === '--fail-on') failOn = requireSeverity(requireValue(argv, ++index, arg));
    else if (arg.startsWith('-')) throw new UsageError('UNKNOWN_FLAG', `unknown flag: ${arg}`);
    else if (root !== undefined) {
      throw new UsageError('EXTRA_ARGUMENT', `unexpected extra argument: ${arg}`);
    } else root = arg;
  }

  if (!semantic && !packages) {
    throw new UsageError('MISSING_ARGUMENT', 'audit requires --packages, --semantic or both');
  }
  return { command: 'audit', root, semantic, packages, backend, baseUrl, model, maxArtifacts, failOn, json };
}

function parseSandboxArgs(argv: readonly string[]): SandboxArgs | { readonly command: 'help' } {
  const separator = argv.indexOf('--');
  const options = separator === -1 ? argv : argv.slice(0, separator);
  const workload = separator === -1 ? [] : argv.slice(separator + 1);
  let root: string | undefined;
  let imageDigest: string | undefined;
  let hook: string | undefined;
  let timeoutSeconds = 30;
  let keep = false;
  let json = false;

  for (let index = 0; index < options.length; index += 1) {
    const arg = options[index] ?? '';
    if (arg === '-h' || arg === '--help') return { command: 'help' };
    if (arg === '--keep') keep = true;
    else if (arg === '--json') json = true;
    else if (arg === '--hook') hook = requireValue(options, ++index, arg);
    else if (arg === '--image-digest') imageDigest = requireValue(options, ++index, arg);
    else if (arg === '--timeout') {
      timeoutSeconds = requirePositiveInt(requireValue(options, ++index, arg), arg);
      if (timeoutSeconds > 30) {
        throw new UsageError('INVALID_ARGUMENT', '--timeout must be at most 30 seconds');
      }
    } else if (arg.startsWith('-')) {
      throw new UsageError('UNKNOWN_FLAG', `unknown flag: ${arg}`);
    } else if (root !== undefined) {
      throw new UsageError('EXTRA_ARGUMENT', `unexpected extra argument: ${arg}`);
    } else root = arg;
  }

  if (hook === undefined && (workload.length === 0 || workload.includes(''))) {
    throw new UsageError('MISSING_ARGUMENT', 'sandbox requires --hook or a command after --');
  }
  if (hook !== undefined && separator !== -1) {
    throw new UsageError('INVALID_ARGUMENT', '--hook and -- cannot be combined');
  }
  return { command: 'sandbox', root, workload, hook, imageDigest, timeoutSeconds, keep, json };
}

function parseLockArgs(argv: readonly string[]): ParsedArgs {
  return parseRootCommand('lock', argv);
}

function parseDiffArgs(argv: readonly string[]): ParsedArgs {
  if (argv.includes('-h') || argv.includes('--help')) return { command: 'help' };
  if (argv.some((arg) => arg.startsWith('-'))) {
    const flag = argv.find((arg) => arg.startsWith('-'));
    throw new UsageError('UNKNOWN_FLAG', `unknown flag: ${flag ?? ''}`);
  }
  if (argv.length !== 2) {
    throw new UsageError(
      argv.length < 2 ? 'MISSING_ARGUMENT' : 'EXTRA_ARGUMENT',
      'diff requires exactly two lockfile paths: <before> <after>',
    );
  }
  const [before, after] = argv;
  if (before === undefined || after === undefined || before === '' || after === '') {
    throw new UsageError('INVALID_ARGUMENT', 'lockfile paths must not be empty');
  }
  return { command: 'diff', before, after };
}

function parseTrustArgs(argv: readonly string[]): ParsedArgs {
  if (argv.includes('-h') || argv.includes('--help')) return { command: 'help' };

  let all = false;
  let confirmed = false;
  let path: string | undefined;
  for (const arg of argv) {
    if (arg === '--all') {
      if (all) throw new UsageError('DUPLICATE_FLAG', 'duplicate flag: --all');
      all = true;
      continue;
    }
    if (arg === '--yes') {
      if (confirmed) throw new UsageError('DUPLICATE_FLAG', 'duplicate flag: --yes');
      confirmed = true;
      continue;
    }
    if (arg.startsWith('-')) {
      throw new UsageError('UNKNOWN_FLAG', `unknown flag: ${arg}`);
    }
    if (path !== undefined) {
      throw new UsageError('EXTRA_ARGUMENT', `unexpected extra argument: ${arg}`);
    }
    path = arg;
  }

  if (all || confirmed) {
    if (!all || !confirmed || path !== undefined) {
      throw new UsageError('INVALID_ARGUMENT', 'trust --all requires --yes and no path');
    }
    return { command: 'trust', target: { kind: 'all', confirmed: true } };
  }
  if (path === undefined) {
    throw new UsageError('MISSING_ARGUMENT', 'trust requires a path or --all --yes');
  }
  return { command: 'trust', target: { kind: 'path', path } };
}

function parseHooksArgs(argv: readonly string[]): HooksArgs | { readonly command: 'help' } {
  if (argv.includes('-h') || argv.includes('--help')) return { command: 'help' };
  if (argv.length !== 1 || argv[0] !== 'install') {
    throw new UsageError('INVALID_ARGUMENT', 'hooks requires the install subcommand');
  }
  return { command: 'hooks', action: 'install' };
}

function parseRootCommand(
  command: 'lock',
  argv: readonly string[],
): LockArgs | { readonly command: 'help' } {
  let root: string | undefined;
  for (const arg of argv) {
    if (arg === '-h' || arg === '--help') return { command: 'help' };
    if (arg.startsWith('-')) {
      throw new UsageError('UNKNOWN_FLAG', `unknown flag: ${arg}`);
    }
    if (root !== undefined) {
      throw new UsageError('EXTRA_ARGUMENT', `unexpected extra argument: ${arg}`);
    }
    root = arg;
  }
  return { command, root };
}

function parseVerifyArgs(argv: readonly string[]): VerifyArgs | { readonly command: 'help' } {
  let root: string | undefined;
  let trustPolicy: string | undefined;
  let ci = false;
  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index];
    if (arg === undefined) continue;
    if (arg === '-h' || arg === '--help') return { command: 'help' };
    if (arg === '--ci') {
      if (ci) {
        throw new UsageError('DUPLICATE_FLAG', 'duplicate flag: --ci');
      }
      ci = true;
      continue;
    }
    if (arg === '--trust-policy') {
      if (trustPolicy !== undefined) {
        throw new UsageError('DUPLICATE_FLAG', 'duplicate flag: --trust-policy');
      }
      const value = requireValue(argv, ++index, '--trust-policy');
      if (value === '' || value.includes('\0')) {
        throw new UsageError('INVALID_VALUE', '--trust-policy requires a valid path');
      }
      trustPolicy = value;
      continue;
    }
    if (arg.startsWith('-')) {
      throw new UsageError('UNKNOWN_FLAG', `unknown flag: ${arg}`);
    }
    if (root !== undefined) {
      throw new UsageError('EXTRA_ARGUMENT', `unexpected extra argument: ${arg}`);
    }
    root = arg;
  }
  return { command: 'verify', root, trustPolicy, ci };
}

export interface ResolvedScanOptions {
  readonly include: readonly string[];
  readonly exclude: readonly string[];
  readonly maxFiles: number;
  readonly maxDepth: number | undefined;
  readonly maxFileBytes: number;
  readonly failOn: Severity;
  readonly json: boolean;
  readonly quiet: boolean;
}

export function resolveScanOptions(args: ScanArgs, config: Config): ResolvedScanOptions {
  let json = args.json;
  if (!json) {
    if (config.reporters.length !== 1) {
      throw new UsageError(
        'UNSUPPORTED_REPORTERS',
        'scan currently requires exactly one configured reporter; use --json to override',
      );
    }
    const reporter = config.reporters[0];
    if (reporter !== 'console' && reporter !== 'json') {
      throw new UsageError(
        'UNSUPPORTED_REPORTER',
        `scan does not yet support the "${reporter}" reporter; use --json to override`,
      );
    }
    json = reporter === 'json';
  }

  return {
    include: [...config.artifacts.include, ...args.include],
    exclude: [...config.artifacts.exclude, ...args.exclude],
    maxFiles: args.maxFiles ?? config.artifacts.maxFiles,
    maxDepth: args.maxDepth,
    maxFileBytes: args.maxFileBytes ?? config.artifacts.maxFileBytes,
    failOn: args.failOn ?? config.failOn,
    json,
    quiet: args.quiet,
  };
}

function requireValue(argv: readonly string[], index: number, flag: string): string {
  const value = argv[index];
  if (value === undefined || value.startsWith('--')) {
    throw new UsageError('MISSING_VALUE', `${flag} requires a value`);
  }
  return value;
}

function requirePositiveInt(value: string, flag: string): number {
  if (!/^[0-9]+$/.test(value)) {
    throw new UsageError('INVALID_VALUE', `${flag} requires a positive integer`);
  }
  const parsed = Number.parseInt(value, 10);
  if (!Number.isSafeInteger(parsed) || parsed <= 0) {
    throw new UsageError('INVALID_VALUE', `${flag} requires a positive integer`);
  }
  return parsed;
}

const PROVIDER_IDS = new Set<string>(PROVIDERS.map((provider) => provider.id));

function requireProvider(value: string): ProviderId {
  if (!PROVIDER_IDS.has(value)) {
    throw new UsageError('INVALID_PROVIDER', `unknown provider: ${value}`, {
      known: [...PROVIDER_IDS],
    });
  }
  return value as ProviderId;
}

function requireSeverity(value: string): Severity {
  if (!(SEVERITY_ORDER as readonly string[]).includes(value)) {
    throw new UsageError('INVALID_SEVERITY', `unknown severity: ${value}`, {
      known: [...SEVERITY_ORDER],
    });
  }
  return value as Severity;
}
