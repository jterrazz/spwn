import { missing, scopeMissing } from '@spwn/core/engine/engine/contract/scoped';
import { bind, bindPlan } from '@spwn/core/kernel/call/call';
import type { Handler } from '@spwn/core/kernel/call/call';
import { list, start } from '@spwn/core/machine/machine/contract/machines';
import { chmodSync, renameSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterEach, describe, expect, test } from 'vitest';

import { answering, hearing, homeOf, left, stateOf } from '../__setup__/device.ts';

const entry = fileURLToPath(new URL('../../../spwn.bin.ts', import.meta.url));

// value: the short root of a guest's home, whose door keeps its socket's path under 104 bytes.
const root = '/tmp';
const silent =
    'Spwn Next on the Mac does not answer repair: open Spwn Next there. If it is open, `spwn-next machines show <machine>` there says why the door of this machine is shut';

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

// value: what the build of the program laid in a machine alone bakes in.
const laid = ['--define', 'SPWN_GUEST:true'];

// value: one command typed in that home, by the program of a machine or of a computer: its exit, and what it said on
// each stream.
async function ran(baked: readonly string[], home: string, ...words: readonly string[]) {
    const run = Bun.spawn([process.execPath, ...baked, entry, ...words], {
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
    return { err: err.replaceAll(/\s+/gu, ' ').trim(), exit, out };
}

async function typed(home: string, ...words: readonly string[]) {
    return await ran(laid, home, ...words);
}

// value: a home whose door leads to a fleet, and how that door ends.
function doored(): { readonly door: string; readonly home: string; readonly stop: () => void } {
    const home = homeOf(root);
    const stop = answering(home, [fleet], 'door');
    return { door: stateOf(home, 'door'), home, stop };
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
        // Given - a home whose door was cut, its socket left with nobody behind it, and the refusal of a Spwn installed there
        const home = homeOf(root);
        const refusal = { repair: 'start fresh', when: 'the memory holds a shape' };
        const lock = join(stateOf(home), 'engine.lock');
        writeFileSync(lock, `${JSON.stringify({ refused: refusal })}\n`, { mode: 0o600 });
        const state = stateOf(home, 'door');
        const stop = answering(home, [], 'door');
        renameSync(join(state, 'engine.sock'), join(state, 'left'));
        stop();
        renameSync(join(state, 'left'), join(state, 'engine.sock'));

        // When - a person lists the machines
        const { err, exit, out } = await typed(home, 'machines', 'list');

        // Then - it says so, and nothing was started beside the door
        expect([exit, out]).toStrictEqual([3, '']);
        expect(err).toBe(silent);
    });

    test('a machine whose door leads to a Mac that says nothing tells it as one whose Mac does not answer', async () => {
        // Given - a home whose door opens, and ends with not one byte said
        const home = homeOf(root);
        const { sent, stop } = hearing(home, 'door');

        // When - a person lists the machines
        const listed = await typed(home, 'machines', 'list');
        const heard = sent();
        stop();

        // Then - the call was sent, and the Mac is where to look
        expect(heard).toContain('machines.list');
        expect(listed).toStrictEqual({ err: silent, exit: 3, out: '' });
    });

    test('a machine whose door is shut says so, and asks no engine and opens no app of its own', async () => {
        // Given - a home with no door, where an installed Spwn answers on its own socket
        const home = homeOf(root);
        const stop = answering(home, [fleet]);

        // When - the program of a machine lists, asks what answers with Spwn closed, and is told to open
        const listed = await typed(home, 'machines', 'list');
        const checked = await typed(home, 'doctor');
        const open = await typed(home, 'open');
        stop();

        // Then - the Mac is where to look, and the engine beside it was never asked
        expect([listed, checked]).toStrictEqual([
            { err: silent, exit: 3, out: '' },
            { err: silent, exit: 3, out: '' },
        ]);
        expect([open.exit, open.out]).toStrictEqual([1, '']);
        expect(open.err).toContain('open Spwn on the Mac');
    });

    test('a computer is no machine, whatever its folder `door` holds', async () => {
        // Given - the home of a computer with an engine of its own, and a whole door with another fleet behind it
        const { home, stop: shuts } = doored();
        const empty = bind(list, async () => await Promise.resolve({ machines: [] }));
        const stop = answering(home, [empty]);

        // When - the program of a computer lists, its engine open, then closed
        const listed = await ran([], home, 'machines', 'list');
        stop();
        const closed = await ran([], home, 'machines', 'list');
        shuts();

        // Then - its own engine answers, and closed it is said not to be open
        expect([listed.exit, listed.err, listed.out.includes('lab')]).toStrictEqual([0, '', false]);
        expect(closed.exit).toBe(3);
        expect(closed.err).toContain('Spwn Next is not open');
    });

    // invariant: what another account of the machine could have put there, or could replace, is never spoken to.
    test.each<readonly [string, (door: string) => void]>([
        [
            'a folder open to others',
            (door) => {
                chmodSync(door, 0o755);
            },
        ],
        [
            'a folder that is a link',
            (door) => {
                renameSync(door, `${door}s`);
                symlinkSync(`${door}s`, door);
            },
        ],
        [
            'a socket that is a link',
            (door) => {
                renameSync(join(door, 'engine.sock'), join(door, 'far'));
                symlinkSync(join(door, 'far'), join(door, 'engine.sock'));
            },
        ],
        [
            'a file in place of the socket',
            (door) => {
                rmSync(join(door, 'engine.sock'));
                writeFileSync(join(door, 'engine.sock'), '');
            },
        ],
        [
            'a file in place of the folder',
            (door) => {
                renameSync(door, `${door}s`);
                writeFileSync(door, '');
            },
        ],
    ])('a door of a machine is never dialled through %s', async (_what, spoils) => {
        // Given - a home whose door the Mac answers, spoilt
        const { door, home, stop } = doored();
        spoils(door);

        // When - a person lists the machines
        const listed = await typed(home, 'machines', 'list');
        stop();

        // Then - nothing was asked through it
        expect(listed).toStrictEqual({ err: silent, exit: 3, out: '' });
    });
});
