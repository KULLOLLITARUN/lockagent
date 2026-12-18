// Ships the host-side Python engine modules inside @lockagent/cli, so that
// `lockagent sandbox` works from an npm install and not only from a checkout.
// Only the modules the CLI runs on the host are copied; the rest of the engine
// lives in the sandbox image.
import { copyFileSync, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const target = join(root, 'packages', 'cli', 'dist', 'engine');
const HOST_ENGINE_MODULES = ['snapshot.py', 'trace.py'];

mkdirSync(target, { recursive: true });
for (const name of HOST_ENGINE_MODULES) {
  copyFileSync(join(root, 'engine', name), join(target, name));
}
console.log(`copied ${HOST_ENGINE_MODULES.length} engine modules to packages/cli/dist/engine`);
