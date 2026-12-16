import { afterAll, describe, expect, it } from 'vitest';
import { readFile } from 'node:fs/promises';
import { discover, evaluateInventory, loadBuiltinRules } from '../src/index.js';
import { put, tempProject } from './helpers.js';

type Cases = Record<string, Record<string, string>>;
const corpus = JSON.parse(
  await readFile(new URL('../../../benchmarks/corpus.json', import.meta.url), 'utf8'),
) as { malicious: Cases; benign: Cases };
const { rules } = await loadBuiltinRules();
const results = new Map<string, string[]>();

async function scan(files: Record<string, string>): Promise<string[]> {
  const project = await tempProject();
  try {
    for (const [path, content] of Object.entries(files)) await put(project.root, path, content);
    const { findings } = evaluateInventory(await discover({ root: project.root }), {
      rules,
      now: new Date('2026-01-15T00:00:00Z'),
    });
    return [...new Set(findings.map((f) => `${f.ruleId}:${f.severity}`))].sort();
  } finally {
    await project.cleanup();
  }
}

// The snapshot is the expected output: a rule change that alters detection shows up in the diff.
describe('benchmark corpus', () => {
  it.each(['malicious', 'benign'] as const)('%s cases', async (group) => {
    for (const [name, files] of Object.entries(corpus[group])) {
      results.set(`${group}/${name}`, await scan(files));
    }
    expect(Object.fromEntries([...results].filter(([k]) => k.startsWith(group)))).toMatchSnapshot();
  });
});

afterAll(() => {
  if (process.env['BENCH_REPORT'] !== undefined) console.log(Object.fromEntries(results));
});
