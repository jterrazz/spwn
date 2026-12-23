import {
    appendFileSync,
    existsSync,
    mkdirSync,
    readFileSync,
    rmSync,
    writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';

import { boxReport, currentRun, listingFolder, openCell } from '../cell/src/linux/cell.ts';
import { declarationIn } from '../cell/src/service.ts';
import { guest, guestMarker } from '../double/src/bin.ts';
import { guardAt } from '../run/guard.ts';
import type { Tier } from '../service.ts';
import { specificationsOf, tiers } from '../tiers.ts';
import {
    collected,
    failedLine,
    failure,
    listedNames,
    passedLine,
    pattern,
    ranIn,
    unrun,
} from './names.ts';
import { reached, refusals } from './reach.ts';
import { tierRead } from './read.ts';

// value: where `make test` says how each of its tests ended, which `make readiness` reads.
const testReport = resolve('.artifacts/reach/tests.xml');

const testFile = /\.(?:spec|test)\.ts$/u;

// value: the test files git holds under the paths given whose tier is kept, each with the tier of the specification
// it imports; a file that imports none is a module test, run where `make test` runs.
async function routed(
    paths: readonly string[],
    kept: (tier: Tier) => boolean,
): Promise<readonly { readonly file: string; readonly tier: Tier }[]> {
    const files = Bun.spawnSync(['git', 'ls-files', '--', ...paths])
        .stdout.toString()
        .split('\n')
        .filter((file) => testFile.test(file));
    const found: { readonly file: string; readonly tier: Tier }[] = [];
    for (const file of files) {
        const [specification, ...more] = specificationsOf(readFileSync(file, 'utf8'));
        if (more.length > 0) {
            throw new Error(
                `refused: ${file} imports ${String(more.length + 1)} specifications, and a test file imports one`,
            );
        }
        const path = specification === undefined ? '' : join(dirname(file), specification);
        const tier = path === '' ? 'emulated' : await tierRead(path);
        if (kept(tier)) {
            found.push({ file, tier });
        }
    }
    return found;
}

const targetOf = (tier: Tier): string => tiers.find((each) => each.tier === tier)?.target ?? '';

async function ran(argv: readonly string[]): Promise<number> {
    return await Bun.spawn([...argv], { stderr: 'inherit', stdin: 'ignore', stdout: 'inherit' })
        .exited;
}

// invariant: on Linux, whatever `make test` runs starts no program of the computer but those of `reach.txt`: a start of
// another is refused, and fails the run once it ended, whatever the proof made of the refusal. The kernel of a Mac
// offers no such guard, and a run told it is free has none.
async function bounded(argv: readonly string[], free: boolean): Promise<number> {
    const folder = resolve('.artifacts/reach');
    const guard = free ? undefined : guardAt(join(folder, 'guard'));
    if (guard === undefined) {
        return await ran(argv);
    }
    const record = join(folder, `refused.${String(process.pid)}`);
    const allowed = join(folder, `allowed.${String(process.pid)}`);
    writeFileSync(record, '');
    writeFileSync(allowed, reached([resolve('.'), tmpdir(), '/tmp', dirname(process.execPath)]));
    const code = await ran([guard, record, allowed, ...argv]);
    const refused = refusals(readFileSync(record, 'utf8'));
    rmSync(record);
    rmSync(allowed);
    if (refused.length === 0) {
        return code;
    }
    process.stderr.write(`${refused.join('\n')}\n`);
    return code === 0 ? 1 : code;
}

// invariant: `make test` runs every test file of the emulated tier and every module test with bun test, and names
// each suite of another tier with the target it is routed to; none of those is started here, and none is skipped
// silently: a chain of theirs started on this host is refused by its service.
async function test(given: readonly string[], free = false): Promise<number> {
    const paths = given.filter((word) => !word.startsWith('-'));
    const away = await routed(paths, (tier) => tier !== 'emulated');
    for (const each of away) {
        process.stdout.write(
            `route: ${each.file} is of the ${each.tier} tier, run by ${targetOf(each.tier)}\n`,
        );
    }
    mkdirSync(dirname(testReport), { recursive: true });
    return await bounded(
        [
            process.execPath,
            'test',
            '--reporter=junit',
            `--reporter-outfile=${testReport}`,
            ...given,
            ...away.map((each) => `--path-ignore-patterns=${each.file}`),
        ],
        free,
    );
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
    return { folder, names: listedNames(file, names, listing.stderr.toString()) };
}

// invariant: `make real` lists the names of every cell suite under the paths, then enters one cell per name, on as many
// workers as it is given, each cell running that one test; a cell that did not run exactly one test fails the run.
async function real(given: readonly string[]): Promise<number> {
    const workers = Number(
        given.find((word) => word.startsWith('--workers='))?.slice('--workers='.length) ?? '1',
    );
    const paths = given.filter((word) => !word.startsWith('-'));
    const suites = await routed(paths, (tier) => tier === 'cell');
    const asked = suites.flatMap(({ file }, index) => {
        const { folder, names } = listed(file, index);
        const declared = declarationIn(folder);
        return names.map((name) => {
            counted('names', `${file}\t${name}`);
            return { declared, file, name };
        });
    });
    const reportAt = given.find((word) => word.startsWith('--report='))?.slice('--report='.length);
    const cases: string[] = [];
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
            const line = passedLine(one.file, opened);
            if (line === undefined) {
                failed += 1;
                process.stderr.write(`${failure(one.name, opened, ranIn(opened.junit))}\n`);
                cases.push(failedLine(one.file, one.name));
            } else {
                passed += 1;
                cases.push(line);
            }
        }
    };
    await Promise.all(Array.from({ length: Math.max(1, workers) }, next));
    if (reportAt !== undefined) {
        mkdirSync(dirname(resolve(reportAt)), { recursive: true });
        writeFileSync(
            resolve(reportAt),
            `<?xml version="1.0"?>\n<testsuites name="route real">\n${cases.join('\n')}\n</testsuites>\n`,
        );
    }
    process.stdout.write(` ${String(passed)} pass\n ${String(failed)} fail\n`);
    return failed === 0 ? 0 : 1;
}

// invariant: `make real` is asked for a zone only when the zone holds a cell suite: this names them, one per line,
// so a caller never starts a cell run that would find nothing.
async function cells(given: readonly string[]): Promise<number> {
    const suites = await routed(
        given.filter((word) => !word.startsWith('-')),
        (tier) => tier === 'cell',
    );
    process.stdout.write(suites.map((each) => `${each.file}\n`).join(''));
    return 0;
}

// invariant: `make mac-real` runs every contract suite under the paths with bun test, in the marked macOS VM, and
// refuses to run when the tree holds a contract suite the paths leave out, since that suite would pass having run
// nowhere.
async function contract(given: readonly string[]): Promise<number> {
    const suites = await routed(given, (tier) => tier === 'contract');
    const held = await routed(['.'], (tier) => tier === 'contract');
    const left = unrun(
        held.map((each) => each.file),
        suites.map((each) => each.file),
    );
    if (left.length > 0) {
        process.stderr.write(
            `refused: the contract suites ${left.join(', ')} stand outside ${given.join(' ')}, and make mac-real runs every one\n`,
        );
        return 2;
    }
    if (suites.length === 0) {
        process.stderr.write(`refused: no contract suite stands under ${given.join(' ')}\n`);
        return 2;
    }
    return await ran([process.execPath, 'test', ...suites.map((each) => each.file)]);
}

const [mode, ...rest] = process.argv.slice(2);
const modes: Readonly<Record<string, (given: readonly string[]) => Promise<number>>> = {
    cells,
    contract,
    // invariant: the suites of a guest use `sudo`, a right the guard takes away: a marked guest alone runs without it.
    guest: async (given) => await test(given, guest(guestMarker)),
    real,
    test: async (given) => await test(given),
};
const chosen = modes[mode ?? ''];
if (chosen === undefined) {
    process.stderr.write('refused: the router runs test, guest, real, contract or cells\n');
    process.exitCode = 2;
} else {
    process.exitCode = await chosen(rest);
}
