import { appendFileSync, existsSync, mkdirSync, readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';

import { boxReport, currentRun, listingFolder, openCell } from '../cell/src/linux/cell.ts';
import { declarationIn } from '../cell/src/service.ts';
import type { Tier } from '../service.ts';
import { specificationsOf, tierOf, tiers } from '../tiers.ts';
import { collected, failure, pattern } from './names.ts';

const testFile = /\.(?:spec|test)\.ts$/u;

// value: the test files git holds under the paths given, each with the tier of the specification it imports; a file
// that imports none is a module test, run where `make test` runs.
function routed(
    paths: readonly string[],
): readonly { readonly file: string; readonly tier: Tier }[] {
    return Bun.spawnSync(['git', 'ls-files', '--', ...paths])
        .stdout.toString()
        .split('\n')
        .filter((file) => testFile.test(file))
        .map((file) => {
            const [specification, ...more] = specificationsOf(readFileSync(file, 'utf8'));
            if (more.length > 0) {
                throw new Error(
                    `refused: ${file} imports ${String(more.length + 1)} specifications, and a test file imports one`,
                );
            }
            if (specification === undefined) {
                return { file, tier: 'emulated' as const };
            }
            const path = join(dirname(file), specification);
            return { file, tier: tierOf(path, readFileSync(path, 'utf8')) };
        });
}

const targetOf = (tier: Tier): string => tiers.find((each) => each.tier === tier)?.target ?? '';

async function ran(argv: readonly string[]): Promise<number> {
    return await Bun.spawn([...argv], { stderr: 'inherit', stdin: 'ignore', stdout: 'inherit' })
        .exited;
}

// invariant: `make test` runs every test file of the emulated tier and every module test with bun test, and names
// each suite of another tier with the target it is routed to; none of those is started here, and none is skipped
// silently: a chain of theirs started on this host is refused by its service.
async function test(given: readonly string[]): Promise<number> {
    const paths = given.filter((word) => !word.startsWith('-'));
    const away = routed(paths).filter((each) => each.tier !== 'emulated');
    for (const each of away) {
        process.stdout.write(
            `route: ${each.file} is of the ${each.tier} tier, run by ${targetOf(each.tier)}\n`,
        );
    }
    return await ran([
        process.execPath,
        'test',
        ...given,
        ...away.map((each) => `--path-ignore-patterns=${each.file}`),
    ]);
}

// invariant: one count per kind of the names listed and of the cells run, which `make real` holds equal.
function counted(kind: 'names' | 'ran', line: string): void {
    appendFileSync(join(currentRun(), 'ran', `${kind}-route.txt`), `${line}\n`);
}

// value: the names a cell suite declares, listed by a run of it that runs no test, in a folder whose name says so;
// a suite that lists no name is refused, since it would pass having run nothing.
function listed(
    file: string,
    index: number,
): { readonly names: readonly string[]; readonly folder: string } {
    const folder = join(currentRun(), 'ran', `listing-${String(index)}`, listingFolder);
    mkdirSync(folder, { recursive: true });
    const report = join(dirname(folder), 'listing.xml');
    const listing = Bun.spawnSync(
        [
            process.execPath,
            'test',
            resolve(file),
            '-t',
            `^${listingFolder}$`,
            '--reporter=junit',
            `--reporter-outfile=${report}`,
        ],
        { cwd: folder },
    );
    const names = existsSync(report) ? collected(file, readFileSync(report, 'utf8')) : [];
    if (names.length === 0) {
        throw new Error(
            `refused: ${file} declares no test: its body threw or declared none, and a cell suite that lists no name would pass having run nothing\n${listing.stderr.toString()}`,
        );
    }
    return { folder, names };
}

// invariant: `make real` lists the names of every cell suite under the paths, then enters one cell per name, on as many
// workers as it is given, each cell running that one test; a cell that did not run exactly one test fails the run.
async function real(given: readonly string[]): Promise<number> {
    const workers = Number(
        given.find((word) => word.startsWith('--workers='))?.slice('--workers='.length) ?? '1',
    );
    const suites = routed(given.filter((word) => !word.startsWith('-'))).filter(
        (each) => each.tier === 'cell',
    );
    const asked = suites.flatMap(({ file }, index) => {
        const { folder, names } = listed(file, index);
        const declared = declarationIn(folder);
        return names.map((name) => {
            counted('names', `${file}\t${name}`);
            return { declared, file, name };
        });
    });
    let failed = 0;
    let passed = 0;
    const next = async (): Promise<void> => {
        for (let one = asked.shift(); one !== undefined; one = asked.shift()) {
            const opened = await openCell(
                [
                    process.execPath,
                    'test',
                    resolve(one.file),
                    '-t',
                    pattern(one.name),
                    '--reporter=junit',
                    `--reporter-outfile=${boxReport}`,
                ],
                one.declared,
            );
            counted(
                'ran',
                `${one.file}\t${one.name}\t${String(Math.round(opened.ms))}\t${String(opened.code)}`,
            );
            const count =
                (opened.junit.match(/<testcase /gu)?.length ?? 0) -
                (opened.junit.match(/<skipped/gu)?.length ?? 0);
            if (opened.code === 0 && count === 1) {
                passed += 1;
            } else {
                failed += 1;
                process.stderr.write(`${failure(one.name, opened, count)}\n`);
            }
        }
    };
    await Promise.all(Array.from({ length: Math.max(1, workers) }, next));
    process.stdout.write(` ${String(passed)} pass\n ${String(failed)} fail\n`);
    return failed === 0 ? 0 : 1;
}

// invariant: `make mac-real` runs every contract suite under the paths with bun test, in the marked macOS VM.
async function contract(given: readonly string[]): Promise<number> {
    const suites = routed(given).filter((each) => each.tier === 'contract');
    if (suites.length === 0) {
        process.stderr.write(`refused: no contract suite stands under ${given.join(' ')}\n`);
        return 2;
    }
    return await ran([process.execPath, 'test', ...suites.map((each) => each.file)]);
}

const [mode, ...rest] = process.argv.slice(2);
const modes: Readonly<Record<string, (given: readonly string[]) => Promise<number>>> = {
    contract,
    real,
    test,
};
const chosen = modes[mode ?? ''];
if (chosen === undefined) {
    process.stderr.write('refused: the router runs test, real or contract\n');
    process.exitCode = 2;
} else {
    process.exitCode = await chosen(rest);
}
