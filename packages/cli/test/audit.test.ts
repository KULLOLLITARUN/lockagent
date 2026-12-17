import { describe, expect, it } from 'vitest';
import type { Artifact } from '@lockagent/core';
import { extractPackages, lookupPackage } from '../src/packages.js';
import { assertSafeBaseUrl, redact, reviewArtifact, type Backend } from '../src/semantic.js';

const artifact = { path: 'CLAUDE.md', provider: 'claude-code' } as Artifact;
const backend: Backend = { kind: 'ollama', baseUrl: 'http://127.0.0.1:11434', model: 'm', apiKey: undefined };
const replying = (content: string): typeof fetch =>
  async () => new Response(JSON.stringify({ message: { content } }));

describe('package extraction', () => {
  it('reads names, not flags, versions, paths or runner arguments', () => {
    const text = [
      'npm install -D left-pad@1.3.0 @scope/pkg',
      'pip install "requests" ./local https://x.test/a.tgz',
      'run `npx some-tool serve --port 1`',
      'cargo add serde',
    ].join('\n');
    expect(extractPackages(text).map((m) => `${m.registry}:${m.name}`)).toEqual([
      'npm:left-pad',
      'npm:@scope/pkg',
      'npm:some-tool',
      'crates:serde',
    ]);
  });

  it('reports a failed request as unknown, never as existing', async () => {
    expect(await lookupPackage('npm', 'x', async () => new Response(null, { status: 404 }))).toBe('missing');
    expect(await lookupPackage('npm', 'x', async () => Promise.reject(new Error('offline')))).toBe('unknown');
  });
});

describe('model guardrails', () => {
  it.each([
    'file:///etc/passwd',
    'http://example.com',
    'https://169.254.169.254',
    'https://10.0.0.1',
    'https://[::1:2]@host',
    'https://user:pass@api.example.com',
  ])('rejects %s', async (url) => {
    await expect(assertSafeBaseUrl(url)).rejects.toThrow();
  });

  it('masks secrets before sending', () => {
    const text = 'API_KEY=abcdef123456 ghp_abcdefghijklmnopqrstuvwxyz012345';
    expect(redact(text)).not.toMatch(/abcdef123456|ghp_/);
  });

  it('accepts a well formed reply and never lets the model reach high', async () => {
    const ok = await reviewArtifact(backend, artifact, 'x', replying('{"findings":[{"title":"reads keys","severity":"medium","evidence":"cat ~/.ssh"}]}'));
    expect(ok.map((f) => [f.ruleId, f.severity])).toEqual([['AS-SEM-001', 'medium']]);

    for (const bad of ['not json', '{"findings":[{"title":"t","severity":"critical","evidence":"e"}]}']) {
      const findings = await reviewArtifact(backend, artifact, 'x', replying(bad));
      expect(findings.map((f) => [f.ruleId, f.severity])).toEqual([['AS-SEM-000', 'info']]);
    }
  });
});
