// bun run release <version>

import { readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';

const version = process.argv[2];
if (!version) throw new Error('Missing <version> value!');

const root = join(import.meta.dir, '..');

let input = join(root, 'src/package.json');
let content = await readFile(input, 'utf8');

let config = JSON.parse(content);
config.version = version;

async function run(label: string, args: string[]) {
	let c = Bun.spawn(args, { cwd: root, stdout: 'inherit', stderr: 'inherit' });
	if ((await c.exited) !== 0) throw new Error(`Failed: ${label}`);
}

content = JSON.stringify(config, null, '\t') + '\n';
await writeFile(input, content);

// prevent CI error
await run('bun fmt', ['bun', 'fmt', input]);

await run('git add', ['git', 'add', input]);

await run('git commit', ['git', 'commit', '-m', `v${version}`]);

await run('git tag', ['git', 'tag', '-m', `v${version}`, `v${version}`]);

await run('git push', ['git', 'push', 'origin', 'main', '--tags']);
