import { appendFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { join } from 'node:path';

import type { Declared, Opened } from './linux/cell.ts';
import {
    currentRun,
    inCell,
    listingFolder,
    listingRun,
    markedLinux,
    openCell,
    runFile,
} from './linux/cell.ts';
import { realFolder } from './linux/folder.ts';
import { contracted, markedMacos } from './macos/contract.ts';
import type { Contracted } from './macos/contract.ts';

export type Host = 'linux' | 'macos';

export type Declaration = Declared & { readonly on: readonly Host[] };

// value: what a test of tier R is handed: folders on a real file system, its own, and on macOS its keychain file
// and launchd label.
export type Cell = {
    readonly folder: (name: string) => string;
    readonly keychain: () => string;
    readonly label: () => string;
};

export type Body = (cell: Cell) => void;

const special = /[$()*+.?[\\\]^{|}]/gu;

// value: the whole name of one test, every sign escaped, which a cell hands bun test.
export function pattern(described: string, title: string): string {
    return `^${`${described} ${title}`.replaceAll(special, String.raw`\$&`)}$`;
}

// value: the pattern a listing run is handed, which no test's name matches: bun test then runs no test and says each
// one, skipped, in its JUnit report.
const nothing = '^spwn-sandbox-listing$';

const entities: Readonly<Record<string, string>> = {
    amp: '&',
    apos: "'",
    gt: '>',
    lt: '<',
    quot: '"',
};
const unescaped = (text: string): string =>
    text.replaceAll(
        /&(?:(?<entity>amp|apos|gt|lt|quot)|#(?<code>\d+));/gu,
        (_all: string, entity: string | undefined, code: string | undefined) =>
            entity === undefined ? String.fromCodePoint(Number(code)) : (entities[entity] ?? ''),
    );

// value: a sign a name may not hold: a tab or a line ends the lines make real counts names and cells by, and no
// other control sign reads in a report.
const control = /\p{Cc}/u;

function plainName(name: string, where: string): string {
    if (control.test(name)) {
        throw new Error(
            `refused: ${where} names ${JSON.stringify(name)}, which holds a tab, a line break or another control sign: a name of tier R is one line`,
        );
    }
    return name;
}

// invariant: the names a describe declares, read from the JUnit report of a listing run: each test's name below the
// describe, its inner describes before it as bun test joins them; two alike are refused, since a cell asked for one
// name could not tell which it ran.
export function collected(described: string, report: string): readonly string[] {
    const names: string[] = [];
    const suites: string[] = [];
    for (const tag of report.matchAll(
        /<(?<close>\/?)(?<kind>testsuite|testcase) name="(?<name>[^"]*)"|<\/testsuite>/gu,
    )) {
        const { close, kind, name } = tag.groups ?? {};
        if (kind === undefined) {
            suites.pop();
        } else if (kind === 'testsuite' && close === '') {
            suites.push(unescaped(name ?? ''));
        } else if (kind === 'testcase' && suites[1] === described) {
            const title = plainName(
                [...suites.slice(2), unescaped(name ?? '')].join(' '),
                described,
            );
            if (names.includes(title)) {
                throw new Error(`refused: ${described} declares "${title}" twice`);
            }
            names.push(title);
        }
    }
    return names;
}

const refusedOutside: Cell = {
    folder: () => {
        throw new Error(
            'refused: a folder is taken inside a test that runs in a cell, never while its names are listed',
        );
    },
    keychain: () => {
        throw new Error(
            'refused: a keychain is taken inside a test that runs in a cell, never while its names are listed',
        );
    },
    label: () => {
        throw new Error(
            'refused: a label is taken inside a test that runs in a cell, never while its names are listed',
        );
    },
};

const inLinuxCell: Cell = {
    folder: (name) => realFolder(mkdtempSync(join('/tmp', `${name}-`))),
    keychain: () => {
        throw new Error(
            "refused: a keychain file is the macOS contract tier's, and this cell is Linux",
        );
    },
    label: () => {
        throw new Error(
            "refused: a launchd label is the macOS contract tier's, and this cell is Linux",
        );
    },
};

// invariant: on the macOS VM, each test of a body on macos runs under a contract of its own, swept after it.
function contractedPerTest(): Cell {
    let held: Contracted | undefined;
    beforeEach(() => {
        held = contracted();
    });
    afterEach(() => {
        held?.sweep();
        held = undefined;
    });
    const current = (): Contracted => {
        if (held === undefined) {
            throw new Error('refused: a contract is taken inside a test, never as its file loads');
        }
        return held;
    };
    return {
        folder: (name) => current().folder(name),
        keychain: () => current().keychain(),
        label: () => current().label(),
    };
}

// value: the file a test of tier R was declared in, read from the stack of the call that declared it.
function declaringFile(): string {
    const stack = new Error('where').stack ?? '';
    const found = /(?<file>\/[^\s():]+\.real\.test\.ts)/u.exec(stack);
    if (found?.groups?.file === undefined) {
        throw new Error('refused: real.describe is called from a *.real.test.ts file alone');
    }
    return found.groups.file;
}

// invariant: one count per worker of the names listed and of the cells run, which `make real` holds equal.
function counted(kind: 'names' | 'ran', line: string): void {
    appendFileSync(join(currentRun(), 'ran', `${kind}-${process.pid}.txt`), `${line}\n`);
}

function listed(file: string, described: string): readonly string[] {
    const folder = join(currentRun(), 'ran', listingFolder);
    mkdirSync(folder, { recursive: true });
    const report = join(currentRun(), 'ran', `listing-${process.pid}.xml`);
    const listing = Bun.spawnSync(
        [
            process.execPath,
            'test',
            file,
            '-t',
            nothing,
            '--reporter=junit',
            `--reporter-outfile=${report}`,
        ],
        { cwd: folder },
    );
    const names = existsSync(report) ? collected(described, readFileSync(report, 'utf8')) : [];
    rmSync(report, { force: true });
    if (names.length === 0) {
        throw new Error(
            `refused: ${file} declares no test in ${described}: its body threw, declared none, or stands inside another describe, and a file of tier R that lists no name would pass having run nothing\n${listing.stderr.toString()}`,
        );
    }
    return names;
}

// value: what a cell that did not run exactly one test says: its code, its count and its output, and when the output
// says a disk was full, that the run's one image is shared by every cell of the run.
export function failure(
    title: string,
    opened: Pick<Opened, 'code' | 'stderr' | 'stdout'>,
    ran: number,
): string {
    const full = /ENOSPC|no space left on device/iu.test(`${opened.stdout}${opened.stderr}`)
        ? ": a disk was full, and the cell's /tmp is a folder of the run's one image, shared by every cell of the run, so a neighbour may have filled it"
        : '';
    return `the cell of "${title}" ended ${String(opened.code)} with ${String(ran)} test run, never exactly one${full}:\n${opened.stdout}${opened.stderr}`;
}

function celled(
    file: string,
    described: string,
    title: string,
    declaration: Declaration,
): () => Promise<void> {
    return async () => {
        const opened = await openCell(
            [
                process.execPath,
                'test',
                file,
                '-t',
                pattern(described, title),
                '--reporter=junit',
                '--reporter-outfile=/run/spwn-box/junit.xml',
            ],
            declaration,
        );
        counted('ran', `${file}\t${title}\t${Math.round(opened.ms)}\t${opened.code}`);
        const ran = opened.junit.match(/<testcase /gu)?.length ?? 0;
        const skipped = opened.junit.match(/<skipped/gu)?.length ?? 0;
        if (opened.code !== 0 || ran - skipped !== 1) {
            throw new Error(failure(title, opened, ran - skipped));
        }
    };
}

// invariant: a test of tier R declares it here, on one system at least, and its body declares its tests with bun's
// own `test`; a file whose listing run names no test fails, whatever made it name none. Inside a cell,
// and in a listing run, the body is registered as it is: bun test runs the one test the cell was asked for, or none.
// On a marked Linux guest in a run, the names are listed by a run of the file that runs no test, and each becomes a
// test that opens a cell of its own and requires exactly one test run in it. On the marked macOS VM, a body `on`
// macOS runs under the contract convention. Anywhere else the body is registered skipped; `make real` fails unless
// every listed name ran.
export const real = {
    describe(described: string, declaration: Declaration, body: Body): void {
        plainName(described, 'real.describe');
        if (declaration.on.length === 0) {
            throw new Error(
                `refused: ${described} is declared on no system, and would be skipped everywhere: on names linux, macos or both`,
            );
        }
        if (inCell()) {
            describe(described, () => {
                body(inLinuxCell);
            });
            return;
        }
        if (listingRun()) {
            describe(described, () => {
                body(refusedOutside);
            });
            return;
        }
        if (declaration.on.includes('macos') && markedMacos()) {
            describe(described, () => {
                body(contractedPerTest());
            });
            return;
        }
        if (!declaration.on.includes('linux') || !markedLinux() || !existsSync(runFile)) {
            describe.skip(described, () => {
                body(refusedOutside);
            });
            return;
        }
        const file = declaringFile();
        const names = listed(file, described);
        const limit = ((declaration.limit ?? 60) + 10) * 1000;
        describe(described, () => {
            for (const title of names) {
                counted('names', `${file}\t${title}`);
                test(title, celled(file, described, title, declaration), limit);
            }
        });
    },
};
