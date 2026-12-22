import { readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';

import { tierRead } from '../../../../packages/test/route/read.ts';
import { specificationsOf } from '../../../../packages/test/tiers.ts';
import { filesOnDisk } from '../../../__setup__/files.ts';
import { measure } from '../../__setup__/ceilings.ts';
import { readiness } from './readiness.ts';

const root = resolve(import.meta.dir, '../../../..');

function git(...argv: readonly string[]): readonly string[] {
    const ran = Bun.spawnSync(['git', ...argv], { cwd: root });
    if (ran.exitCode !== 0) {
        throw new Error(ran.stderr.toString());
    }
    return ran.stdout
        .toString()
        .split('\n')
        .filter((line) => line !== '');
}

// value: the text of every file git would show changed or new, by its path.
function changed(): ReadonlyMap<string, string> {
    const paths = [
        ...git('diff', '--name-only'),
        ...git('ls-files', '--others', '--exclude-standard'),
    ];
    const files = filesOnDisk(root);
    return new Map(paths.map((path) => [path, files.read(path) ?? '']));
}

// value: the files the scripts of `make generate` change in the tree as it stands.
async function drifted(): Promise<readonly string[]> {
    const before = changed();
    const made = Bun.spawn(['make', 'generate'], {
        cwd: root,
        stderr: 'inherit',
        stdout: 'ignore',
    });
    if ((await made.exited) !== 0) {
        throw new Error('make generate failed');
    }
    return [...changed()].filter(([path, text]) => before.get(path) !== text).map(([path]) => path);
}

// value: the proofs `make test` leaves out: those its paths ignore, but for the command line's, which vitest runs in
// the same target, and those whose specification another host holds.
async function elsewhere(tracked: readonly string[]): Promise<readonly string[]> {
    const makefile = readFileSync(join(root, 'Makefile'), 'utf8');
    const ignored = [...makefile.matchAll(/--path-ignore-patterns='(?<glob>[^']+)'/gu)].map(
        (one) => new Bun.Glob(one.groups?.glob ?? ''),
    );
    const found: string[] = [];
    for (const file of tracked.filter((one) => /\.(?:spec|test)\.ts$/u.test(one))) {
        const [specification] = specificationsOf(readFileSync(join(root, file), 'utf8'));
        const tier =
            specification === undefined
                ? 'emulated'
                : await tierRead(join(dirname(file), specification));
        const left = !file.startsWith('app/cli/') && ignored.some((glob) => glob.match(file));
        if (tier !== 'emulated' || left) {
            found.push(file);
        }
    }
    return found;
}

// value: the files a JUnit report names, as `make real REPORT=<file>` writes one, for a case that passed.
function reported(paths: readonly string[]): ReadonlySet<string> {
    return new Set(
        paths.flatMap((path) =>
            [...readFileSync(path, 'utf8').matchAll(/<testcase[^>]*\sfile="(?<file>[^"]+)"/gu)].map(
                (one) => one.groups?.file ?? '',
            ),
        ),
    );
}

const tracked = git('ls-files');
const found = readiness({
    counts: measure(filesOnDisk(root)),
    drifted: await drifted(),
    elsewhere: await elsewhere(tracked),
    files: filesOnDisk(root),
    ran: reported(process.argv.slice(2)),
    tracked,
});
for (const line of [...found.dropped, ...found.gaps]) {
    process.stdout.write(`${line}\n`);
}
process.stdout.write(
    `${String(found.gaps.length)} gaps, ${String(found.dropped.length)} reviewed lists\n`,
);
process.exitCode = found.gaps.length === 0 ? 0 : 1;
