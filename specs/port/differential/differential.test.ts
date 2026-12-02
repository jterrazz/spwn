import { ubuntu } from '@spwn/specs/systems/kit';
import { built, oracle } from '@spwn/specs/systems/oracle';
import { world } from '@spwn/specs/systems/world';
import { chmodSync, existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';

import {
    called,
    compare,
    failed,
    frozen,
    opening,
    pathOf,
    recorded,
    started,
} from '../__setup__/differential.ts';
import type { Allowed, Side } from '../__setup__/differential.ts';
import { divergences, engines, leftBy, untranslated } from '../__setup__/ledger.ts';

const root = resolve(import.meta.dir, '../../..');
const port = join(root, 'specs/port');

// value: the port's engine as `make port-differential` builds it for the system it runs on, and the way the Makefile
// says the oracle is had: `built` (the Go built as it ships), `record` (built, its answers frozen into the fixture and
// the list of what is compared written again) or `frozen` (the fixture alone, once the Go is gone).
const program = join(root, '.artifacts/port/engine');
const mode = existsSync(join(root, '.artifacts/port/oracle'))
    ? readFileSync(join(root, '.artifacts/port/oracle'), 'utf8').trim()
    : 'built';
const fixture = join(import.meta.dir, '__fixtures__/oracle.json');
const listed = join(port, 'compared.txt');

// value: the lines every engine is asked whatever it declares: a call no engine has, a line that is no JSON, a line
// with no call, and an input the status does not read.
const refusals = [
    '{"call":"no.such","input":{}}',
    'not a line of JSON',
    '{"input":{}}',
    '{"call":"engine.status","input":{"extra":true}}',
];

// value: the calls the oracle composes: printed by its own driver while it is built, read back from the list once it
// is frozen.
function oracleCalls(): readonly string[] {
    if (mode === 'frozen') {
        return readFileSync(listed, 'utf8')
            .split('\n')
            .filter((entry) => entry !== '')
            .map((entry) => entry.split(' ')[0] ?? '');
    }
    const home = mkdtempSync('/tmp/port-calls-');
    const driver = join(home, 'driver');
    const made = Bun.spawnSync(['go', 'build', '-mod=mod', '-o', driver, '.'], {
        cwd: join(port, 'calls/driver'),
    });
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

function line(call: string): string {
    return JSON.stringify({ call, input: {} });
}

// value: what the differential lets differ: the lines a row of the two engines writes with both answers, the paths a
// row of the files left writes, and the files the port owes, each a line `differential::<path>` of `untranslated.txt`.
function allowed(): Allowed {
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
    };
}

// value: each path let differ that no engine left otherwise this run: a row or a line that no longer holds.
function stale(
    left: ReadonlySet<string>,
    oracleLeft: readonly string[],
    portLeft: readonly string[],
): readonly string[] {
    const theirs = new Set(oracleLeft.map(pathOf));
    const ours = new Set(portLeft.map(pathOf));
    return [...left].filter((path) => theirs.has(path) === ours.has(path));
}

describe('differential', () => {
    test('the port answers every call it declares, and every refusal, as the oracle does, and leaves the same files', async () => {
        // Given - the oracle and the port each in a world of Ubuntu, the port asked every call the oracle composes
        const made = mode === 'frozen' || built();
        const calls = oracleCalls();
        const ours = await world(ubuntu());
        const theirs = await world(ubuntu());
        // invariant: each home is its owner's alone, as a real home is whatever the guest's umask: the port refuses any other
        chmodSync(ours.home, 0o700);
        chmodSync(theirs.home, 0o700);
        const portSide = await started([program], ours);
        const known: string[] = [];
        for (const call of calls) {
            if (failed(await portSide.ask(line(call))) !== 'call.unknown') {
                known.push(call);
            }
        }
        const live: Side =
            mode === 'frozen'
                ? frozen(fixture)
                : await started([oracle, 'internal', 'engine'], theirs);
        const oracleSide = mode === 'record' ? recorded(live, fixture) : live;
        const lets = allowed();
        const asked = [opening, ...refusals, ...known.map(line)];
        const found = await compare(
            [...asked, ...[...lets.lines.keys()].filter((one) => !asked.includes(one))],
            oracleSide,
            portSide,
            lets,
        );
        const unused = stale(lets.left, oracleSide.left(), portSide.left());
        const written = calls
            .map((call) => `${call} ${known.includes(call) ? 'compared' : 'unknown to the port'}\n`)
            .join('');
        if (mode === 'record') {
            writeFileSync(listed, written);
        }
        theirs.close();
        ours.close();

        // Then - nothing differs that no divergence lets through, and the list of what is compared is the one kept
        expect([made, found.differences, unused]).toStrictEqual([true, [], []]);
        expect(written).toBe(readFileSync(listed, 'utf8'));
        expect(
            found.told.map((one) => called(one.line)).filter((one) => one !== '').length,
        ).toBeGreaterThan(0);
    }, 300_000);
});
