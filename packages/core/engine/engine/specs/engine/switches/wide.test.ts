import { thisMac } from '../../../../../extension/machine.ts';
import { background } from '../../../../../kernel/confirmation/context.ts';
import { inProcess } from '../../../../../kernel/record/process.ts';
import { composed, dumped, keysOf, toldOf } from '../../../__tests__/engine/switches/composed.ts';
import type { Run } from '../../../__tests__/engine/switches/composed.ts';
import { holds, watched } from '../../../__tests__/engine/switches/watcher.ts';
import { openSwitches } from '../../../internal/application/rows.ts';
import { Switches } from '../../../internal/application/switches.ts';

const none = (): { declared: string; follows: string } => ({ declared: '', follows: '' });

// value: what a command answered, read.
async function read(run: Run, ...args: readonly string[]): Promise<unknown> {
    const [exit, answered, refused] = await run(...args);
    return exit === 0 ? JSON.parse(answered) : refused;
}

describe('wide', () => {
    test('a choice for every machine changes each that has none of its own, names each it does not touch, and is taken back whole', async () => {
        // Given - example kept on for dev by its owner, This Mac with no choice
        const { run } = await composed(none());
        await run('extensions', 'on', 'example', '--machine', 'dev');

        // When - it is planned off for every machine, turned off, then the choice of dev and the wide one are removed
        const planned = await read(run, 'extensions', 'off', 'example', '--all', '--plan');
        const unwritten = keysOf(await dumped(run));
        const off = await read(run, 'extensions', 'off', 'example', '--all');
        const rows = keysOf(await dumped(run));
        const alone = await read(run, 'extensions', 'unset', 'example', '--machine', 'dev');
        const back = await read(run, 'extensions', 'unset', 'example', '--all');
        const left = keysOf(await dumped(run));

        // Then - This Mac alone changes, dev keeps its own and is told so; without it dev follows, then both come back
        expect(planned).toMatchObject({
            steps: [
                `${thisMac}: example turns off: its pages, calls, jobs and checks stop there, and it lets go of what it keeps alive there; nothing it holds is deleted`,
                'dev: stays on, its own choice is kept',
            ],
            writes: ['the choice for every machine, example: off'],
        });
        expect([unwritten, rows, left]).toStrictEqual([
            ['dev/example'],
            ['*all/example', 'dev/example'],
            [],
        ]);
        expect(off).toStrictEqual({
            extension: 'example',
            on: false,
            widely: {
                beyond: [],
                machines: [
                    { changes: true, from: 'all', machine: thisMac, state: 'off' },
                    {
                        changes: false,
                        from: 'switch',
                        machine: 'dev',
                        says: 'its own choice is kept',
                        state: 'on',
                    },
                ],
            },
        });
        expect(alone).toStrictEqual({
            extension: 'example',
            from: 'all',
            machine: 'dev',
            on: false,
        });
        expect(back).toMatchObject({
            widely: {
                machines: [
                    { changes: true, from: 'default', machine: thisMac, state: 'on' },
                    { changes: true, from: 'default', machine: 'dev', state: 'on' },
                ],
            },
        });
    });

    test('the file a machine follows wins over the choice for every machine, which says so and never touches it', async () => {
        // Given - dev follows a file that keeps the probe on
        const { run } = await composed({ declared: '{"probe":"on"}', follows: 'Machinefile' });

        // When - it is turned off for every machine, then asked on dev
        const off = await read(run, 'extensions', 'off', 'probe', '--all');
        const dev = await toldOf(run, 'probe', 'turned', '--on', 'dev');

        // Then - the answer names dev as kept by its file, and dev has it on
        expect(off).toHaveProperty('widely.machines.1', {
            changes: false,
            from: 'file',
            machine: 'dev',
            says: 'Machinefile names it there, and the file wins',
            state: 'on',
        });
        expect(dev).toStrictEqual([0, '{"on":true}', '']);
    });

    test('a machine whose switch cannot be read is not done: off, on and unset for every machine each name it and end 1', async () => {
        // Given - both machines follow a file whose line for the probe is neither on nor off
        const { run } = await composed({ declared: '{"probe":"maybe"}', follows: 'Machinefile' });

        // When - the probe is turned off, on, then its choice removed, each for every machine
        const told = [];
        for (const verb of ['off', 'on', 'unset']) {
            const [exit, answered, refused] = await run('extensions', verb, 'probe', '--all');
            told.push([exit, answered.includes('"state":"unread"'), refused]);
        }

        // Then - each answer says what was not read, and each command ends 1 naming both machines
        const undone = [1, true, `call.some-not-done: ${thisMac}, dev`];
        expect(told).toStrictEqual([undone, undone, undone]);
    });

    test('a choice made on this Mac alone never reaches its machines', async () => {
        // Given - the probe turned off on This Mac alone
        const { run } = await composed(none());
        await run('extensions', 'off', 'probe', '--machine', thisMac);

        // When - it is asked on dev
        const dev = await toldOf(run, 'probe', 'turned', '--on', 'dev');

        // Then - dev has it on
        expect(dev).toStrictEqual([0, '{"on":true}', '']);
    });

    test('what an extension holds is let go on each machine a wide choice turns off, and on none that keeps its own', async () => {
        // Given - the watcher kept on for dev by its owner
        const { run } = await composed(none());
        await run('extensions', 'on', 'watcher', '--machine', 'dev');
        watched.splice(0);

        // When - it is turned off everywhere, then again once dev has its own off
        await run('extensions', 'off', 'watcher', '--all');
        const first = [...watched];
        await run('extensions', 'off', 'watcher', '--machine', 'dev');
        watched.splice(0);
        await run('extensions', 'off', 'watcher', '--all');

        // Then - This Mac alone each time: what dev holds is its own choice's to let go
        expect([first, watched]).toStrictEqual([[`leaves ${thisMac}`], [`leaves ${thisMac}`]]);
    });

    test('a wide off a machine does not let go is answered whole and ends 1, with why on that machine, and planned again as asked again', async () => {
        // Given - the watcher whose hold refuses to end
        const { run } = await composed(none());
        watched.splice(0);
        holds(true);

        // When - it is turned off everywhere, then planned once more
        const [exit, answered, refused] = await run('extensions', 'off', 'watcher', '--all');
        holds(false);
        const planned = await read(run, 'extensions', 'off', 'watcher', '--all', '--plan');

        // Then - the command ends 1 naming them, each machine was asked, is off, and says what it may still hold; the plan says it is asked again
        const held = 'the hold did not answer';
        expect(watched).toStrictEqual([`leaves ${thisMac}`, 'leaves dev']);
        expect([exit, refused]).toStrictEqual([1, `call.some-not-done: ${thisMac}, dev`]);
        expect(JSON.parse(answered)).toMatchObject({
            widely: {
                machines: [
                    { changes: true, held, machine: thisMac, state: 'off' },
                    { changes: true, held, machine: 'dev', state: 'off' },
                ],
            },
        });
        const again =
            'stays off, by the choice for every machine; it is asked again to let go of anything it still keeps alive there';
        expect(planned).toMatchObject({ steps: [`${thisMac}: ${again}`, `dev: ${again}`] });
    });

    test('a reach that contradicts another is refused, and writes nothing', async () => {
        // Given - the engine over dev and This Mac
        const { run } = await composed(none());

        // When - one machine and every machine are asked together, and a name of no extension
        const refused = [
            await toldOf(run, 'extensions', 'on', 'example', '--all', '--machine', 'dev'),
            await toldOf(run, 'extensions', 'unset', 'example', '--all', '-m', 'dev'),
            await toldOf(run, 'extensions', 'off', 'absent', '--all'),
        ];
        const rows = keysOf(await dumped(run));

        // Then - each is refused before anything is written
        expect([refused, rows]).toStrictEqual([
            [
                [2, '', 'engine.bad-scope: example'],
                [2, '', 'engine.bad-scope: example'],
                [2, '', 'engine.no-extension: absent'],
            ],
            [],
        ]);
    });

    test('a wider choice that cannot be read stops no machine that has its own, and is written over', async () => {
        // Given - a memory whose choice for every machine is damaged, `dev` with its own and `lab` without
        const context = background();
        const shelf = inProcess();
        const switches = new Switches({
            book: () => openSwitches(shelf),
            declared: async () => await Promise.resolve(['', '', false] as const),
            locate: async (_context, machine) => await Promise.resolve(machine),
            names: ['example'],
            opted: [],
        });
        await switches.own(context, 'dev', 'example', true);
        const damaged = new TextEncoder().encode('{"kind":"switch","on":"maybe"}');
        await shelf.put(context, 'extensions.switches', '*all/example', damaged);

        // When - each is asked, then the choice is made again
        const dev = await switches.turnedOn(context, 'dev', 'example');
        const lab = await switches
            .turnedOn(context, 'lab', 'example')
            .catch((error: unknown) => String(error).includes('*all/example'));
        const [refused] = await shelf.get(context, 'extensions.switches', '*all/example');
        await switches.chosen.keep(context, 'all', { machine: '', name: 'example' }, false);
        const again = await switches.turnedOn(context, 'lab', 'example');

        // Then - dev is not stopped by it, and lab follows the choice made again
        expect([dev, lab, refused, again]).toStrictEqual([true, true, damaged, false]);
    });
});
