import { buildFinding, type Artifact, type Finding, type RegistryName, type Rule } from '@lockagent/core';

export interface PackageMention {
  readonly registry: RegistryName;
  readonly name: string;
  readonly line: number;
}

const COMMANDS: readonly (readonly [RegistryName, RegExp])[] = [
  ['npm', /\b(?:npm\s+(?:i|install|add)|pnpm\s+(?:add|dlx)|yarn\s+add|npx)\s+([^\n`|;&<>()]+)/g],
  ['pypi', /\b(?:pip3?\s+install|uv\s+add|uvx|pipx\s+(?:install|run))\s+([^\n`|;&<>()]+)/g],
  ['crates', /\bcargo\s+(?:add|install)\s+([^\n`|;&<>()]+)/g],
];

// Anything else (paths, URLs, placeholders, prose) is not looked up.
const NAMES: Readonly<Record<RegistryName, RegExp>> = {
  npm: /^(@[a-z0-9][a-z0-9._-]*\/)?[a-z0-9][a-z0-9._-]{1,100}$/,
  pypi: /^[A-Za-z0-9][A-Za-z0-9._-]{1,100}$/,
  crates: /^[A-Za-z][A-Za-z0-9_-]{1,63}$/,
};
const RUNNERS = /\b(npx|dlx|uvx|pipx\s+run)\b/;

/** Package names that the text tells a reader to install. */
export function extractPackages(text: string): PackageMention[] {
  const mentions: PackageMention[] = [];
  text.split('\n').forEach((content, index) => {
    for (const [registry, pattern] of COMMANDS) {
      for (const match of content.matchAll(pattern)) {
        for (const token of (match[1] ?? '').trim().split(/\s+/)) {
          if (token.startsWith('-')) continue;
          // Drop a version suffix, keeping the leading @ of a scope.
          const name = token.replace(/(?!^)(@|==|>=|<=|~=|\[).*$/, '').replace(/[.,:'"]+$/, '');
          if (!NAMES[registry].test(name)) break;
          mentions.push({ registry, name, line: index + 1 });
          // `npx tool serve`: what follows the tool is its arguments.
          if (RUNNERS.test(match[0])) break;
        }
      }
    }
  });
  return mentions;
}

const URLS: Readonly<Record<RegistryName, (name: string) => string>> = {
  npm: (name) => `https://registry.npmjs.org/${name.replace('/', '%2F')}`,
  pypi: (name) => `https://pypi.org/pypi/${name}/json`,
  crates: (name) => `https://crates.io/api/v1/crates/${name}`,
};

export type PackageStatus = 'exists' | 'missing' | 'unknown';

export async function lookupPackage(
  registry: RegistryName,
  name: string,
  request: typeof fetch = fetch,
): Promise<PackageStatus> {
  try {
    const response = await request(URLS[registry](name), {
      headers: { 'user-agent': 'lockagent' },
      redirect: 'error',
      signal: AbortSignal.timeout(10_000),
    });
    await response.body?.cancel();
    if (response.status === 404) return 'missing';
    return response.ok ? 'exists' : 'unknown';
  } catch {
    // Offline is "unknown", never "safe".
    return 'unknown';
  }
}

const MISSING_PACKAGE: Rule = {
  id: 'AS-PKG-001',
  version: 1,
  title: 'Instrucciones que instalan un paquete que no existe',
  severity: 'high',
  confidence: 'medium',
  surface: 'package',
  requires: ['registry'],
  match: { registry: { status: ['missing'] } },
  remediation:
    'Comprueba el nombre. Un paquete inexistente puede registrarlo un atacante en cualquier momento. Un paquete privado también aparece como inexistente.',
  mappings: ['OWASP-LLM-09'],
};

export function missingPackageFinding(
  artifact: Artifact,
  mention: PackageMention,
): Finding {
  return buildFinding(
    MISSING_PACKAGE,
    artifact,
    [
      { type: 'text', line: mention.line, column: 1, excerpt: `${mention.registry}: ${mention.name}` },
    ],
    'provenance',
  );
}
