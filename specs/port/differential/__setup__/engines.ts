import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';

import { divergences, engines, untranslated } from '../../../__setup__/ledger.ts';
import { heldTo, sourceSum, sums } from '../../../__setup__/sum.ts';
import { normalized, pathOf } from '../../__setup__/differential.ts';
import type { Allowed, Side } from '../../__setup__/differential.ts';
import { frozenCalls } from '../../__setup__/frozen.ts';
import { leftBy, storeBy } from '../../__setup__/owing.ts';
import { tree } from '../../__setup__/settled.ts';
import { answerOn, opening, socketIn } from '../../__setup__/socket.ts';
import { refusedCalls, refusedFile } from '../../__setup__/written.ts';

export const root = resolve(import.meta.dir, '../../../..');
export const port = join(root, 'specs/port');

// value: the oracle's module, the Go of the rework under `__legacy__/go` with the paths it had at the root, the data
// it reads copied there from the root by `make oracle-shared`, which `make port-differential` runs first.
const oracleModule = join(root, '__legacy__/go');

// value: the port's engine as `make port-differential` builds it for the system it runs on, and the way the Makefile
// says the oracle is had: `built` (the Go built as it ships), `record` (built, its answers frozen into the fixture and
// the list of what is compared written again) or `frozen` (the fixture alone, once the Go is gone).
export const program = join(root, '.artifacts/port/engine');
export const mode = existsSync(join(root, '.artifacts/port/oracle'))
    ? readFileSync(join(root, '.artifacts/port/oracle'), 'utf8').trim()
    : 'built';
export const compared = join(port, 'compared.txt');

// value: what the kept sums say of this run: the oracle's files at the frozen commit while the Go is built, the fixture
// once it is frozen.
export const sumFile = join(port, 'oracle.sum');
export const kept = sums(sumFile);

// value: the lines every engine is asked whatever it declares: a call no engine has, a line that is no JSON, a line
// with no call, and an input the status does not read.
export const refusals = [
    '{"call":"no.such","input":{}}',
    'not a line of JSON',
    '{"input":{}}',
    '{"call":"engine.status","input":{"extra":true}}',
];

// value: the code each line of `refused.txt` expects the oracle to refuse it with, by the line asked.
export function expectedCodes(): ReadonlyMap<string, string> {
    const { calls: byCall } = refusedCalls(readFileSync(join(root, refusedFile), 'utf8'));
    return new Map([...byCall.values()].flat().map((one) => [one.line, one.code]));
}

// value: the stores of the memory the port owes, each a line `store::<name>` of `untranslated.txt`.
export function owedStores(): ReadonlySet<string> {
    const { lines } = untranslated(readFileSync(join(port, 'untranslated.txt'), 'utf8'));
    return new Set(
        lines.filter((one) => one.path === storeBy && one.dropped === '').map((one) => one.name),
    );
}

// value: the calls the oracle composes: printed by its own driver while it is built, read back from the fixture once
// it is frozen.
export function oracleCalls(fixture: string): readonly string[] {
    if (mode === 'frozen') {
        return frozenCalls(fixture);
    }
    const home = mkdtempSync('/tmp/port-calls-');
    const driver = join(home, 'driver');
    const made = Bun.spawnSync(
        ['env', 'GOWORK=off', 'go', 'build', '-mod=mod', '-o', driver, '.'],
        {
            cwd: join(oracleModule, 'specs/port/calls/driver'),
        },
    );
    const ran = Bun.spawnSync([driver], { cwd: home, env: { HOME: home } });
    rmSync(home, { force: true, recursive: true });
    if (made.exitCode !== 0 || ran.exitCode !== 0) {
        throw new Error(
            `the oracle's calls were not listed: ${made.stderr.toString()}${ran.stderr.toString()}`,
        );
    }
    return ran.stdout
        .toString()
        .split('\n')
        .filter((one) => one !== '');
}

// invariant: the oracle is the Go of `./app/cli`, built here from the files whose sum is the one kept at the frozen
// commit, and named so by its own build information; no program left under `.artifacts` stands for it.
export function goOracle(): string {
    const refused = heldTo(kept, { source: sourceSum(root, oracleModule) });
    if (refused.length > 0) {
        throw new Error(refused.join('; '));
    }
    const binary = join(root, '.artifacts/port/oracle-go');
    const made = Bun.spawnSync(['env', 'GOWORK=off', 'go', 'build', '-o', binary, './app/cli'], {
        cwd: oracleModule,
    });
    const named = Bun.spawnSync(['go', 'version', '-m', binary], { cwd: root }).stdout.toString();
    if (made.exitCode !== 0 || !/^\tpath\tspwn\.sh\/app\/cli$/mu.test(named)) {
        throw new Error(`the oracle was not built from ./app/cli: ${made.stderr.toString()}`);
    }
    return binary;
}

// invariant: an engine started for a differential runs from its home with that home and the PATH given alone, and
// what the proof adds, the oracle's mode the only variable told; it is open once its socket answers `opening`, waited
// on for at most twenty seconds, and it ends when its stdin closes.
export async function started(
    command: readonly string[],
    on: { readonly home: string; readonly path: string },
    told: Readonly<Record<string, string>> = {},
): Promise<Side> {
    const engine = Bun.spawn([...command], {
        cwd: on.home,
        env: { ...told, HOME: on.home, PATH: on.path },
        stderr: 'pipe',
        stdin: 'pipe',
        stdout: 'ignore',
    });
    const socket = join(on.home, socketIn);
    let open = false;
    for (let tries = 0; tries < 200 && !open && engine.exitCode === null; tries += 1) {
        open = (await answerOn(socket, opening)) !== '';
        await Bun.sleep(open ? 0 : 100);
    }
    if (!open) {
        engine.kill();
        const said = await new Response(engine.stderr).text();
        throw new Error(`${command.join(' ')} never answered in ${on.home}: ${said}`);
    }
    return {
        ask: async (asking) => normalized(asking, await answerOn(socket, asking), on.home),
        end: async () => {
            await engine.stdin.end();
            await engine.exited;
        },
        left: () => tree(on.home),
    };
}

// value: what the differential lets differ: the lines a row of the two engines writes with both answers, the paths a
// row of the files left writes, and the files the port owes, each a line `differential::<path>` of `untranslated.txt`;
// and the entry of the port a row of the files left pins, for a path both engines leave.
export function allowed(): Allowed {
    const { rows } = divergences(readFileSync(join(port, 'divergences.md'), 'utf8'));
    const owed = untranslated(readFileSync(join(port, 'untranslated.txt'), 'utf8')).lines;
    return {
        left: new Set([
            ...rows.flatMap((one) => (one.left === '' ? [] : [one.left])),
            ...owed.filter((one) => one.path === leftBy).map((one) => one.name),
        ]),
        lines: new Map(
            rows.flatMap((one) =>
                one.section === engines ? [[one.asked, { now: one.now, oracle: one.oracle }]] : [],
            ),
        ),
        pinned: new Map(
            rows.flatMap((one) =>
                one.left !== '' && one.now !== '' ? [[one.left, one.now] as const] : [],
            ),
        ),
    };
}

function at(entries: readonly string[], path: string): string {
    return entries.filter((one) => pathOf(one) === path).join('\n');
}

// value: the stand-in the fake systems kit builds for the engine's own `tart` in a bin: a program of the system it runs
// on, which answers each run by the bin's own `tart` (`packages/test/specs/oracle/engine/__setup__/own-tart.ts`).
const standIn = join(root, 'packages/test/specs/oracle/engine/__setup__/own-tart.ts');

// value: the places in a home an engine reads its own fleet from, and the marker its owner makes.
const marker = '.config/spwn-next/own-machines';
const ownProgram = '.local/share/spwn-next/tart/tart.app/Contents/MacOS/tart';
const ownSum = '.local/share/spwn-next/tart/tart.sum';

// value: the oracle's machines run by its own `tart`, never those of the program before it, as the port's always are: the oracle's
// configuration said by its variable, which the port reads none of (plan amendment 71: the oracle runs in its `tart`
// mode for the differential and the recordings).
export const ownHypervisor = { SPWN_MACHINES_HYPERVISOR: 'tart' };

function laid(home: string, file: string, content: string | Uint8Array, bits: number): void {
    const path = join(home, file);
    mkdirSync(join(path, '..'), { mode: 0o700, recursive: true });
    writeFileSync(path, content, { mode: bits });
}

// invariant: each home of a differential is a Mac whose engine runs machines of its own: it holds the owner's marker and
// the engine's own `tart` already placed, the kit's stand-in built once with its sum at its place, so both engines
// reach the bin's `tart` alike and neither fetches a release.
export function owned(homes: readonly { readonly folder: string; readonly home: string }[]): void {
    const [first] = homes;
    if (first === undefined) {
        return;
    }
    const built = join(first.folder, 'own-tart');
    const build = Bun.spawnSync(
        [process.execPath, 'build', '--compile', standIn, '--outfile', built],
        { stderr: 'pipe', stdout: 'ignore' },
    );
    if (build.exitCode !== 0) {
        throw new Error(`the engine's own tart of a bin was not built: ${build.stderr.toString()}`);
    }
    const bytes = readFileSync(built);
    const summed = new Bun.CryptoHasher('sha256').update(bytes).digest('hex');
    for (const { home } of homes) {
        laid(home, marker, '', 0o600);
        laid(home, ownProgram, bytes, 0o700);
        laid(home, ownSum, summed, 0o600);
    }
}

// value: each path let differ that no engine left otherwise this run: a row or a line that no longer holds.
export function stale(
    left: ReadonlySet<string>,
    oracleLeft: readonly string[],
    portLeft: readonly string[],
): readonly string[] {
    return [...left].filter((path) => at(oracleLeft, path) === at(portLeft, path));
}
