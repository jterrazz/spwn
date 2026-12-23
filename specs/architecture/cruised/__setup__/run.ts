import { existsSync, realpathSync } from 'node:fs';
import { join, resolve } from 'node:path';

import { fieldOf, manifestOf, textOf } from '../../__setup__/fields.ts';
import { foldersOf, unitsOf, unread } from './unread.ts';
import type { Unit } from './unread.ts';

const root = resolve(import.meta.dir, '../../../..');

// invariant: the program asked is the toolchain's own copy, found beside it as it finds it, with what pnpm gave that
// invariant: copy: another one could read what the toolchain's does not.
const cruiser = join(
    realpathSync(join(root, 'node_modules/@jterrazz/typescript')),
    '../../dependency-cruiser/bin/dependency-cruiser.mjs',
);

async function said(argv: readonly string[], cwd: string): Promise<string> {
    const ran = Bun.spawn([...argv], { cwd, stderr: 'inherit' });
    const text = await new Response(ran.stdout).text();
    if ((await ran.exited) !== 0) {
        throw new Error(`${argv[0]} failed in ${cwd}`);
    }
    return text;
}

async function readIn(unit: Unit): Promise<readonly string[]> {
    const options = ['--no-config', '--ts-pre-compilation-deps', '--do-not-follow', 'node_modules'];
    const argv = ['node', cruiser, ...options, '--output-type', 'json', ...foldersOf(unit)];
    const report = await said(argv, join(root, unit.name));
    const modules = fieldOf(manifestOf(report), 'modules');
    return Array.isArray(modules) ? modules.map((one) => textOf(fieldOf(one, 'source'))) : [];
}

const listed = await said(['git', 'ls-files', '-co', '--exclude-standard'], root);
const kept = listed.split('\n').filter((path) => existsSync(join(root, path)));
const units = unitsOf(kept);
const found = await Promise.all(units.map(async (unit) => unread(unit, await readIn(unit))));
const lines = found.filter((line) => line !== undefined);

if (units.length === 0) {
    lines.push('no unit was found: the layer check reads nothing');
}
if (lines.length > 0) {
    lines.push(
        'It reads TypeScript with the copy `pnpm-workspace.yaml` pins for dependency-cruiser.',
    );
    process.stderr.write(`${lines.join('\n')}\n`);
    process.exitCode = 1;
}
