import { settled } from '@spwn/test/double';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { cpSync, renameSync, rmSync } from 'node:fs';
import { join } from 'node:path';

import { leaf } from '../../../kernel/configuration/place.ts';
import { background, withCancel } from '../../../kernel/confirmation/context.ts';
import { crashed, sizedAll } from '../__setup__/kept.ts';
import { fleet, released } from '../__setup__/machines.ts';
import type { Fleet } from '../__setup__/machines.ts';

// value: the longest a change made with no act of Spwn takes to reach a person who looks, in milliseconds.
const soon = 3000;

const at = (on: Fleet, name: string): string => join(on.home, leaf, 'vms/vms', name);

// value: the lock a run of a guest holds on its configuration, until it is let go.
async function locked(on: Fleet, name: string): Promise<() => void> {
    const locker = spawn('python3', [
        '-c',
        'import fcntl,sys\nf=open(sys.argv[1],"r+")\nfcntl.lockf(f,fcntl.LOCK_EX)\nprint("held",flush=True)\nsys.stdin.read()',
        join(at(on, name), 'config.json'),
    ]);
    await once(locker.stdout, 'data');
    return () => {
        locker.stdin.end();
    };
}

// value: dev running and lab stopped, over the clock of this computer, which the age of a list is counted by.
async function devRunning(): Promise<Fleet> {
    const laid = [
        { name: 'dev', running: true },
        { name: 'lab', running: false, whole: true },
    ];
    const on = await fleet(laid, {
        guests: { answers: () => undefined, boots: true },
        world: { clock: { now: () => new Date() } },
    });
    sizedAll(on, laid);
    return on;
}

// value: each machine of a message, with its state.
function machinesIn(document: unknown): string {
    const found = JSON.stringify(document).matchAll(
        /"id":"(?<id>\w+)"[^}]*"state":"(?<state>\w+)"/gu,
    );
    return [...found].map(({ groups }) => `${groups?.id ?? ''} ${groups?.state ?? ''}`).join(', ');
}

// value: an open watch of the list of the machines: what a change left on the screen in time, with every program it
// took, and what ends the watch.
function watching(on: Fleet) {
    const [context, cancel] = withCancel(background());
    const drawn = { machines: '' };
    const watch = on.calls.find((one) => one.meta().name === 'facts.watch');
    const want = JSON.stringify({ want: [JSON.stringify({ call: 'machines.list' })] });
    const ended = watch?.invoke(context, want, (document) => {
        drawn.machines = machinesIn(document) || drawn.machines;
    });
    return {
        after: async (change: () => void, wanted: string): Promise<readonly string[]> => {
            const before = on.asked.length;
            const began = performance.now();
            change();
            while (performance.now() - began < soon && drawn.machines !== wanted) {
                await Bun.sleep(20);
            }
            const seen = drawn.machines;
            await Bun.sleep(100);
            return [seen, ...on.asked.slice(before).map(([verb = '']) => verb)];
        },
        now: () => drawn.machines,
        leave: async () => {
            cancel();
            await ended?.catch(() => undefined);
        },
    };
}

afterEach(settled);

describe('outside', () => {
    afterEach(released);

    test('a guest stopped, renamed, made or deleted with no act of Spwn reaches an open watch within three seconds, for one list each', async () => {
        // Given - dev running, its lock held by its run, and lab stopped, with the list of the machines watched
        const on = await devRunning();
        const letGo = await locked(on, 'dev');
        const watch = watching(on);
        const tart = (...words: readonly string[]): void => {
            on.double.run({ argv: ['tart', ...words] });
        };
        const first = await watch.after(() => undefined, 'dev running, lab stopped');

        // When - dev stops from inside, lab takes another name, a guest is made under its own, then dev is deleted
        const seen = [
            await watch.after(() => {
                crashed(on, 'dev');
                letGo();
            }, 'dev stopped, lab stopped'),
            await watch.after(() => {
                tart('rename', 'lab', 'away');
                renameSync(at(on, 'lab'), at(on, 'away'));
            }, 'dev stopped'),
            await watch.after(() => {
                tart('clone', 'away', 'lab');
                cpSync(at(on, 'away'), at(on, 'lab'), { recursive: true });
            }, 'dev stopped, lab stopped'),
            await watch.after(() => {
                tart('delete', 'dev');
                rmSync(at(on, 'dev'), { recursive: true });
            }, 'lab stopped'),
        ];
        await watch.leave();

        // Then - each was drawn in time, and the one list that follows is the only program it started
        expect(first[0]).toBe('dev running, lab stopped');
        expect(seen).toStrictEqual([
            ['dev stopped, lab stopped', 'list'],
            ['dev stopped', 'list'],
            ['dev stopped, lab stopped', 'list'],
            ['lab stopped', 'list'],
        ]);
    }, 30_000);

    test('a watch that opens again within a minute shows at once a stop made outside while nobody looked', async () => {
        // Given - dev running, its list watched once, then nobody looks and dev stops from inside
        const on = await devRunning();
        const letGo = await locked(on, 'dev');
        const first = watching(on);
        await first.after(() => undefined, 'dev running, lab stopped');
        await first.leave();
        crashed(on, 'dev');
        letGo();
        await Bun.sleep(500);
        const before = on.asked.length;

        // When - the list is watched again, left, then watched once more with nothing new
        const second = watching(on);
        const [seen] = await second.after(() => undefined, 'dev stopped, lab stopped');
        await second.leave();
        const third = watching(on);
        await third.after(() => undefined, 'dev stopped, lab stopped');
        await Bun.sleep(300);
        await third.leave();

        // Then - it was drawn in time from one list, and the watch that found nothing new started no program
        expect(seen).toBe('dev stopped, lab stopped');
        expect(on.asked.slice(before).map(([verb = '']) => verb)).toStrictEqual(['list']);
    }, 30_000);

    test('a stop answers once whoever looks at the machines was handed that it stopped', async () => {
        // Given - dev running, with the list of the machines watched
        const on = await devRunning();
        const watch = watching(on);
        await watch.after(() => undefined, 'dev running, lab stopped');

        // When - it is stopped
        await on.run('machines', 'stop', 'dev', '--yes');
        const shown = watch.now();
        await watch.leave();

        // Then - the list already said so when the stop answered
        expect(shown).toBe('dev stopped, lab stopped');
    }, 30_000);

    test('a machine another client starts is told running once it holds its lock, before its start ends', async () => {
        // Given - lab stopped, with the list of the machines watched, and a start of it that waits for its address
        const on = await devRunning();
        const letGo = await locked(on, 'dev');
        const watch = watching(on);
        await watch.after(() => undefined, 'dev running, lab stopped');
        const [context, cancel] = withCancel(background());
        const start = on.calls.find((one) => one.meta().name === 'machines.start');
        const act = { ended: false };
        const starting = (async () => {
            try {
                await start?.invoke(context, '{"name":"lab"}');
            } finally {
                act.ended = true;
            }
        })();
        while (!on.asked.some(([verb]) => verb === 'run')) {
            await Bun.sleep(20);
        }

        // When - its run takes the lock of the guest
        const unlock = await locked(on, 'lab');
        const [seen] = await watch.after(() => undefined, 'dev running, lab running');
        const early = !act.ended;
        cancel();
        await starting.catch(() => undefined);
        await watch.leave();
        unlock();
        letGo();

        // Then - the watch said so while the start was still under way
        expect([seen, early]).toStrictEqual(['dev running, lab running', true]);
    }, 30_000);
});
