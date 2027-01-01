import { missing, scopeMissing } from '@spwn/core/engine/engine/contract/scoped';
import { bind, bindPlan } from '@spwn/core/kernel/call/call';
import type { Handler } from '@spwn/core/kernel/call/call';
import { list, start } from '@spwn/core/machine/machine/contract/machines';
import { chmodSync, renameSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterEach, describe, expect, test } from 'vitest';

import { answering, homeOf, left, stateOf } from '../__setup__/device.ts';

const entry = fileURLToPath(new URL('../../../spwn.bin.ts', import.meta.url));

// value: the short root of a guest's home, whose door keeps its socket's path under 104 bytes.
const root = '/tmp';
const silent =
    'Spwn Next on the Mac does not answer repair: open Spwn Next there, or restart this machine';

const fleet = bind(
    list,
    async () =>
        await Promise.resolve({
            machines: [
                { id: 'dev', name: 'dev', state: 'running' as const },
                { id: 'lab', name: 'lab', state: 'stopped' as const },
            ],
        }),
);
const nothing = async (): Promise<never> => await Promise.reject(new Error('unasked'));
const planned = bindPlan(start, nothing, nothing, nothing);
const refused: Handler = {
    invoke: async () =>
        await Promise.reject(scopeMissing.of(missing('machines start', 'dev', 'machines:use'))),
    meta: () => planned.meta(),
};

// value: one command typed in that home: its exit, and what it said on each stream.
async function typed(home: string, ...words: readonly string[]) {
    const run = Bun.spawn([process.execPath, entry, ...words], {
        cwd: home,
        env: { HOME: home, PATH: '/usr/bin:/bin' },
        stderr: 'pipe',
        stdin: 'ignore',
        stdout: 'pipe',
    });
    const [exit, out, err] = await Promise.all([
        run.exited,
        new Response(run.stdout).text(),
        new Response(run.stderr).text(),
    ]);
    return { err, exit, out };
}

describe('door', () => {
    afterEach(left);

    test('in a machine the same words list the whole fleet, and more is refused with the scope it needs', async () => {
        // Given - a home with a door that the Mac answers
        const home = homeOf(root);
        const stop = answering(home, [fleet, refused], 'door');

        // When - a person lists the machines, then starts one
        const listed = await typed(home, 'machines', 'list');
        const started = await typed(home, 'machines', 'start', 'lab');
        stop();

        // Then - both machines are there, and the start says what to ask the owner
        expect([listed.exit, listed.err]).toStrictEqual([0, '']);
        expect(listed.out).toMatch(/dev[^]*lab/u);
        expect(started.exit).not.toBe(0);
        expect(started.err).toContain('dev needs machines:use');
    });

    test('in a machine whose Mac does not answer, no engine is opened and the command says where to look', async () => {
        // Given - a home whose door was cut, its socket left with nobody behind it
        const home = homeOf(root);
        const state = stateOf(home, 'door');
        const stop = answering(home, [], 'door');
        renameSync(join(state, 'engine.sock'), join(state, 'left'));
        stop();
        renameSync(join(state, 'left'), join(state, 'engine.sock'));

        // When - a person lists the machines
        const { err, exit, out } = await typed(home, 'machines', 'list');

        // Then - it says so, and nothing was started beside the door
        expect([exit, out]).toStrictEqual([3, '']);
        expect(err.replaceAll(/\s+/gu, ' ')).toContain(silent);
    });

    test('a computer with an engine of its own is no machine, whatever its folder `door` holds', async () => {
        // Given - a home whose engine keeps its native library there, and one whose socket there others may dial
        const own = homeOf(root);
        writeFileSync(join(stateOf(own, 'door'), 'library'), '');
        const stop = answering(own, [fleet]);
        const wide = homeOf(root);
        const closes = answering(wide, [fleet], 'door');
        chmodSync(join(stateOf(wide, 'door'), 'engine.sock'), 0o666);

        // When - a person lists the machines on each, and on the first once more with its engine closed
        const listed = await typed(own, 'machines', 'list');
        stop();
        const closed = [
            await typed(own, 'machines', 'list'),
            await typed(wide, 'machines', 'list'),
        ];
        closes();

        // Then - its own engine answers, and with none it is said not to be open
        expect([listed.exit, listed.err]).toStrictEqual([0, '']);
        expect(closed.map(({ exit }) => exit)).toStrictEqual([3, 3]);
        expect(closed.map(({ err }) => err.includes('Spwn Next is not open'))).toStrictEqual([
            true,
            true,
        ]);
    });
});
