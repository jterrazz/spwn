import {
    existsSync,
    mkdirSync,
    mkdtempSync,
    readFileSync,
    realpathSync,
    rmSync,
    writeFileSync,
} from 'node:fs';
import { basename, join } from 'node:path';

// value: the root of the repository, where `make real` writes the run it began.
const repository = join(import.meta.dir, '..', '..', '..', '..', '..');
const enter = join(import.meta.dir, 'enter.sh');

// value: the mark a throwaway guest or runner carries, and the words R takes in it: `marker.regex`, which `enter.sh`
// reads too, so the shell and the tests ask one predicate.
export const marker = '/var/tmp/spwn-proof-guest';
export const markerForm = new RegExp(
    `^(?:${readFileSync(join(import.meta.dir, 'marker.regex'), 'utf8').trim()})$`,
    'u',
);

export function markedLinux(): boolean {
    return (
        process.platform === 'linux' &&
        existsSync(marker) &&
        markerForm.test(readFileSync(marker, 'utf8').trimEnd())
    );
}

export type User = { readonly name: string; readonly password?: string; readonly sudoers?: string };

export type Declared = {
    readonly users?: readonly User[];
    readonly size?: string;
    readonly memory?: string;
    readonly as?: 'root' | 'user';
    readonly limit?: number;
};

export type Opened = {
    readonly code: number;
    readonly stdout: string;
    readonly stderr: string;
    readonly ms: number;
    readonly junit: string;
    readonly cell: string;
};

// value: where `make real` says the run it began stands: the image every cell of the run is a folder of.
export const runFile = join(repository, '.artifacts', 'real', 'run');

export function currentRun(): string {
    if (!existsSync(runFile)) {
        throw new Error(
            'refused: a cell opens inside a run that make real began, and none is going on',
        );
    }
    return readFileSync(runFile, 'utf8').trim();
}

const named = /^[a-z_][a-z0-9_-]{0,30}$/u;
const sized = /^\d{1,5}[km]$/u;
const bounded = /^\d{1,5}[kmg]$/u;

// value: a bound as enter.sh takes it, in KiB.
const units: Readonly<Record<string, number>> = { g: 1024 * 1024, k: 1, m: 1024 };
const kib = (given: string): number =>
    Number.parseInt(given, 10) * (units[given.slice(-1)] ?? Number.POSITIVE_INFINITY);

// value: whether a declared bound is written as enter.sh reads it and stays under its ceiling.
const within = (given: string, form: RegExp, ceiling: string): boolean =>
    form.test(given) && kib(given) <= kib(ceiling);

// value: the default and the ceiling of a cell's root or memory, in `bounds`, which `real.sh` reads too to size its
// workers: `<bound> <default> <ceiling>` per line.
function bound(name: 'memory' | 'size'): { readonly given: string; readonly ceiling: string } {
    const line = readFileSync(join(import.meta.dir, 'bounds'), 'utf8')
        .split('\n')
        .find((said) => said.startsWith(`${name} `));
    const [, given, ceiling] = line?.split(' ') ?? [];
    if (given === undefined || ceiling === undefined) {
        throw new Error(
            `refused: packages/test/cell/src/linux/bounds says no default and ceiling of ${name}`,
        );
    }
    return { ceiling, given };
}
const memoryBound = bound('memory');
const sizeBound = bound('size');

function checked(
    declared: Declared,
): Required<Omit<Declared, 'users'>> & { users: readonly User[] } {
    const settings = {
        as: declared.as ?? 'user',
        limit: declared.limit ?? 60,
        memory: declared.memory ?? memoryBound.given,
        size: declared.size ?? sizeBound.given,
        users: declared.users ?? [],
    };
    const wrong = [
        ...settings.users
            .filter((user) => !named.test(user.name))
            .map((user) => `the user name ${user.name}`),
        ...(within(settings.size, sized, sizeBound.ceiling)
            ? []
            : [`the size ${settings.size}, at most ${sizeBound.ceiling}`]),
        ...(within(settings.memory, bounded, memoryBound.ceiling)
            ? []
            : [`the memory ${settings.memory}, at most ${memoryBound.ceiling}`]),
        ...(Number.isInteger(settings.limit) && settings.limit > 0 && settings.limit <= 600
            ? []
            : ['the limit']),
    ];
    if (wrong.length > 0) {
        throw new Error(
            `refused: a cell is declared with ${wrong.join(', ')}, which enter.sh cannot take`,
        );
    }
    return settings;
}

const said = (argv: readonly string[]): Buffer => Buffer.from(Bun.spawnSync([...argv]).stdout);

// value: the folder the router starts a listing run in, which is how a specification knows its names are being
// listed: bun test hands a test file neither the words it was started with nor an environment it may read.
export const listingFolder = 'spwn-cell-listing';

// value: where a cell's subject writes its JUnit report, which the opener reads back from the cell's `meta`.
export const boxReport = '/run/spwn-box/junit.xml';

// invariant: by realpath, since Bun keeps process.cwd() once read, stale for a test that later fchdirs.
export const listingRun = (): boolean => basename(realpathSync('.')) === listingFolder;

// invariant: a cell is opened for one subject: a folder of the run's image holds what the subject is started with
// (its words, the opener's environment, mask and limits, the declared users), `enter.sh` enters it by sudo and
// removes all of it but `meta`, and the opener removes `meta` once it has read what the subject left there.
export async function openCell(argv: readonly string[], declared: Declared = {}): Promise<Opened> {
    if (listingRun()) {
        throw new Error('refused: a listing run lists names and opens no cell');
    }
    const settings = checked(declared);
    const run = currentRun();
    const cell = mkdtempSync(join(run, 'cells', 'cell-'));
    const meta = join(cell, 'meta');
    mkdirSync(meta);
    mkdirSync(join(cell, 'layer'));
    writeFileSync(
        join(meta, 'settings'),
        [
            `uid=${process.getuid?.() ?? -1}`,
            `gid=${process.getgid?.() ?? -1}`,
            `as=${settings.as}`,
            `size=${settings.size}`,
            `memory=${settings.memory}`,
            `limit=${settings.limit}`,
            `cwd=${repository}`,
            '',
        ].join('\n'),
    );
    writeFileSync(join(meta, 'argv'), `${argv.join('\0')}\0`);
    writeFileSync(join(meta, 'env'), said(['env', '-0']));
    writeFileSync(join(meta, 'umask'), said(['/bin/sh', '-c', 'umask']));
    writeFileSync(
        join(meta, 'limits'),
        said(['prlimit', '--raw', '--noheadings', '--output=RESOURCE,SOFT,HARD']),
    );
    writeFileSync(join(meta, 'box.json'), JSON.stringify({ folder: '/tmp' }));
    for (const user of settings.users) {
        const folder = join(meta, 'users', user.name);
        mkdirSync(folder, { recursive: true });
        if (user.password !== undefined) {
            writeFileSync(join(folder, 'password'), user.password);
        }
        if (user.sudoers !== undefined) {
            writeFileSync(join(folder, 'sudoers'), user.sudoers);
        }
    }
    const started = performance.now();
    const entered = Bun.spawn(['sudo', '-n', enter, cell], {
        stderr: 'pipe',
        stdin: 'ignore',
        stdout: 'pipe',
    });
    const [stdout, stderr, code] = await Promise.all([
        new Response(entered.stdout).text(),
        new Response(entered.stderr).text(),
        entered.exited,
    ]);
    const ms = performance.now() - started;
    const junitFile = join(meta, 'junit.xml');
    const junit = existsSync(junitFile) ? readFileSync(junitFile, 'utf8') : '';
    rmSync(cell, { force: true, recursive: true });
    return { cell, code, junit, ms, stderr, stdout };
}

// value: inside a cell, what the opener wrote for it, which only this member reads: its presence says the process is
// in a cell.
const inside = '/run/spwn-box/box.json';

export function inCell(): boolean {
    return existsSync(inside);
}
