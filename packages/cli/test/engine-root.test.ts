import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { afterEach, describe, expect, it } from 'vitest';
import { engineRoot } from '../src/sandbox.js';

const dirs: string[] = [];
afterEach(async () => {
  await Promise.all(dirs.splice(0).map((d) => rm(d, { recursive: true, force: true })));
});

async function layout(): Promise<string> {
  const base = await mkdtemp(join(tmpdir(), 'lockagent-engine-root-'));
  dirs.push(base);
  await mkdir(join(base, 'packages', 'cli', 'dist'), { recursive: true });
  return base;
}

describe('engineRoot', () => {
  it('uses the engine shipped next to the published CLI', async () => {
    const base = await layout();
    const dist = join(base, 'packages', 'cli', 'dist');
    await mkdir(join(dist, 'engine'));
    await writeFile(join(dist, 'engine', 'snapshot.py'), '');
    const url = pathToFileURL(join(dist, 'sandbox.js')).href;
    expect(resolve(engineRoot(url))).toBe(resolve(dist));
  });

  it('falls back to the repository root in a source checkout', async () => {
    const base = await layout();
    const url = pathToFileURL(join(base, 'packages', 'cli', 'dist', 'sandbox.js')).href;
    expect(resolve(engineRoot(url))).toBe(resolve(base));
  });
});
