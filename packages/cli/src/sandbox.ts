import { execFile } from 'node:child_process';
import { existsSync } from 'node:fs';
import { chmod, mkdir, mkdtemp, readFile, readdir, rm, stat } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import {
  EnvironmentError,
  UsageError,
  evaluateTrace,
  failsAt,
  loadBehavioralRules,
  loadConfig,
  type Finding,
  type TraceEvent,
} from '@lockagent/core';
import {
  SANDBOX_IMAGE_DIGEST,
  SANDBOX_IMAGE_REFERENCE,
  createSandboxRunCommand,
  detectSandboxRuntime,
} from '@lockagent/sandbox';
import type { SandboxArgs } from './args.js';

const execFileAsync = promisify(execFile);
const ENGINE_ROOT = engineRoot();

/**
 * Where `python3 -m engine.<module>` runs from. The published CLI carries the
 * host-side modules in `dist/engine/` (see scripts/copy-engine.mjs); a source
 * checkout runs them from the repository's `engine/` directory.
 */
export function engineRoot(moduleUrl: string = import.meta.url): string {
  const packaged = fileURLToPath(new URL('./', moduleUrl));
  if (existsSync(join(packaged, 'engine', 'snapshot.py'))) return packaged;
  return fileURLToPath(new URL('../../../', moduleUrl));
}

export interface SandboxResult {
  readonly exitCode: number;
  readonly truncated: boolean;
  readonly parseWarnings: number;
  readonly events: readonly TraceEvent[];
  readonly findings: readonly Finding[];
  /** A finding reached the configured `failOn` severity. */
  readonly failed: boolean;
  readonly artifacts: string | null;
}

export async function runSandbox(args: SandboxArgs): Promise<SandboxResult> {
  const root = resolve(args.root ?? process.cwd());
  const workload = args.hook === undefined ? args.workload : await hookCommand(root, args.hook);
  const { failOn } = await loadConfig(root);
  const runtime = await detectSandboxRuntime('auto').catch((error: unknown) => {
    throw new EnvironmentError(
      'SANDBOX_UNAVAILABLE',
      `${message(error)}. The sandbox never falls back to running on the host.`,
    );
  });
  if (runtime.runtime === 'none') {
    throw new EnvironmentError('SANDBOX_UNAVAILABLE', 'the sandbox is disabled');
  }
  const digest = args.imageDigest ?? SANDBOX_IMAGE_DIGEST;

  const run = await mkdtemp(join(tmpdir(), 'lockagent-sandbox-'));
  try {
    const work = join(run, 'work');
    const out = join(run, 'out');
    const archive = join(run, 'snapshot.tar');
    await mkdir(work);
    await mkdir(out);
    await engine('engine.snapshot', root, archive);
    await execFileAsync('tar', ['-xf', archive, '-C', work]);
    // The workload user must read the snapshot but never write the output directory.
    // The 0700 parent keeps other host users out.
    await chmod(work, 0o755);
    await chmod(out, 0o755);

    const command = await createSandboxRunCommand(runtime.runtime, {
      image: `${SANDBOX_IMAGE_REFERENCE}@${digest}`,
      snapshotDirectory: work,
      outputDirectory: out,
      command: [`--timeout=${args.timeoutSeconds}`, '--', ...workload],
    });
    let stderr = '';
    const exitCode = await execFileAsync(command.executable, [...command.args], {
      timeout: (args.timeoutSeconds + 30) * 1000,
    }).then(
      () => 0,
      (error: { code?: unknown; stderr?: string }) => {
        // 125 is both "the runtime could not start the container" and "the runner refused".
        if (typeof error.code !== 'number' || error.code === 125) {
          const reason = error.stderr?.trim() || message(error);
          // The run never pulls by itself, so a first run needs one explicit pull.
          const hint = /No such image|image not known/i.test(reason)
            ? `\nDownload it once with: ${runtime.runtime} pull ${SANDBOX_IMAGE_REFERENCE}@${digest}`
            : '';
          throw new EnvironmentError('SANDBOX_FAILED', `container run failed: ${reason}${hint}`);
        }
        stderr = error.stderr?.trim() ?? '';
        return error.code;
      },
    );

    // No trace means the runner never started, so the exit code is not the workload's.
    const traced = await stat(join(out, 'raw')).then(
      (file) => file.size > 0,
      () => false,
    );
    if (!traced) {
      const reason = await readFile(join(out, 'stderr.log'), 'utf8').catch(() => stderr);
      throw new EnvironmentError(
        'SANDBOX_FAILED',
        `the sandbox produced no trace: ${JSON.stringify(reason.trim())}`,
      );
    }

    const normalized = join(out, 'trace.ndjson');
    const summary = JSON.parse(
      await engine('engine.trace', join(out, 'raw'), normalized),
    ) as { truncated: boolean; parse_warnings: number };
    const events = (await readFile(normalized, 'utf8'))
      .split('\n')
      .filter(Boolean)
      .map((line) => JSON.parse(line) as TraceEvent);
    const findings = evaluateTrace(
      await loadBehavioralRules(),
      events,
      args.hook === undefined
        ? { path: '.', provider: 'unknown' }
        : { path: '.claude/settings.json', provider: 'claude-code' },
    );

    return {
      exitCode,
      truncated: summary.truncated,
      parseWarnings: summary.parse_warnings,
      events,
      findings,
      failed: failsAt(findings, failOn),
      artifacts: args.keep ? run : null,
    };
  } finally {
    if (!args.keep) await remove(run);
  }
}

export function renderSandbox(result: SandboxResult): string {
  const lines = result.events
    .filter((event) => !(event.kind === 'file.read' && /^\/(usr|lib|etc\/ld)/.test(event.path ?? '')))
    .map((event) => {
      const target =
        event.argv ?? event.path ?? (event.host === undefined ? event.name : `${event.host}:${event.port ?? ''}`);
      // JSON.stringify escapes control characters chosen by the untrusted workload.
      return `${event.kind.padEnd(12)} ${JSON.stringify(target ?? '')}`;
    });
  lines.push(`workload exit code ${result.exitCode}${result.exitCode === 124 ? ' (timed out)' : ''}`);
  lines.push('', result.findings.length === 0 ? 'no behavioral findings' : `${result.findings.length} finding(s):`);
  for (const finding of result.findings) {
    lines.push(`${finding.severity.toUpperCase().padEnd(9)} ${finding.ruleId}  ${finding.message}`);
    for (const evidence of finding.evidence) {
      if (evidence.type === 'trace') lines.push(`          ${evidence.kind} ${evidence.summary}`);
    }
  }
  if (result.truncated) lines.push('warning: trace truncated');
  if (result.parseWarnings > 0) lines.push(`warning: ${result.parseWarnings} unparsed trace lines`);
  if (result.artifacts !== null) lines.push(`artifacts kept in ${result.artifacts}`);
  return `${lines.join('\n')}\n`;
}

/** The commands of one Claude Code hook event, as a single shell script. */
async function hookCommand(root: string, event: string): Promise<string[]> {
  const commands: string[] = [];
  for (const name of ['settings.json', 'settings.local.json']) {
    const text = await readFile(join(root, '.claude', name), 'utf8').catch(() => null);
    if (text === null) continue;
    let settings: { hooks?: Record<string, { hooks?: { command?: unknown }[] }[]> };
    try {
      settings = JSON.parse(text) as typeof settings;
    } catch {
      throw new UsageError('INVALID_SETTINGS', `.claude/${name} is not valid JSON`);
    }
    for (const group of settings.hooks?.[event] ?? []) {
      for (const hook of group.hooks ?? []) {
        if (typeof hook.command === 'string') commands.push(hook.command);
      }
    }
  }
  if (commands.length === 0) {
    throw new UsageError('NO_HOOK', `no command hooks found for event ${JSON.stringify(event)}`);
  }
  // Newline-separated so that one failing hook does not hide the next one.
  return ['sh', '-c', ['export CLAUDE_PROJECT_DIR=/work', ...commands].join('\n')];
}

async function engine(module: string, ...args: string[]): Promise<string> {
  try {
    const { stdout } = await execFileAsync('python3', ['-m', module, ...args], {
      cwd: ENGINE_ROOT,
    });
    return stdout;
  } catch (error) {
    const stderr = (error as { stderr?: string }).stderr?.trim().split('\n').at(-1);
    throw new EnvironmentError('ENGINE_FAILED', `${module} failed: ${stderr || message(error)}`);
  }
}

/** The snapshot is extracted read-only, so restore write permission before deleting. */
async function remove(directory: string): Promise<void> {
  await chmod(directory, 0o700).catch(() => undefined);
  for (const entry of await readdir(directory, { withFileTypes: true }).catch(() => [])) {
    if (entry.isDirectory()) await remove(join(directory, entry.name));
  }
  await rm(directory, { recursive: true, force: true });
}

function message(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}
