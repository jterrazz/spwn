import { thisMac } from '../../../../../extension/machine.ts';
import { background } from '../../../../../kernel/confirmation/context.ts';
import { inProcess } from '../../../../../kernel/record/process.ts';
import { openSwitches } from '../../../internal/application/rows.ts';
import { Switches } from '../../../internal/application/switches.ts';
import { composed, dumped, keysOf, toldOf } from './__setup__/composed.ts';
import type { Run } from './__setup__/composed.ts';
import { holds, watched } from './__setup__/watcher.ts';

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
            steps: [`${thisMac}: example turns off`, 'dev: stays on, its own choice is kept'],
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

    test('the choice of this Mac and its machines wins over the one for every machine, and the file over both', async () => {
        // Given - the probe off for every machine, on for this Mac and its machines
        const on = none();
        const { run } = await composed(on);
        await run('extensions', 'off', 'probe', '--all');
        await run('extensions', 'on', 'probe', '--with-machines');
        const nearest = await toldOf(run, 'probe', 'turned', '--on', 'dev');

        // When - dev follows a file that turns it off, and the wider choices are removed under it
        Object.assign(on, { declared: '{"probe":"off"}', follows: 'Machinefile' });
        const filed = await read(run, 'extensions', 'unset', 'probe', '--with-machines');

        // Then - on by the nearer choice; the file keeps dev off, which the answer says, and is never touched
        expect(nearest).toStrictEqual([0, '{"on":true}', '']);
        expect(filed).toHaveProperty('widely.machines.1', {
            changes: false,
            from: 'file',
            machine: 'dev',
            says: 'Machinefile names it there, and the file wins',
            state: 'off',
        });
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

        // When - it is turned off everywhere, then again once dev lost its own choice, its hold refusing to end
        await run('extensions', 'off', 'watcher', '--all');
        const first = [...watched];
        await run('extensions', 'unset', 'watcher', '--machine', 'dev');
        watched.splice(0);
        holds(true);
        const kept = await toldOf(run, 'extensions', 'off', 'watcher', '--all');
        holds(false);

        // Then - This Mac alone the first time, then both, each one that still holds named
        expect([first, watched]).toStrictEqual([
            [`leaves ${thisMac}`],
            [`leaves ${thisMac}`, 'leaves dev'],
        ]);
        expect(kept).toStrictEqual([
            1,
            '',
            `engine.not-let-go: watcher: ${thisMac}: the hold did not answer; dev: the hold did not answer`,
        ]);
    });

    test('a reach that contradicts another is refused, and writes nothing', async () => {
        // Given - the engine over dev and This Mac
        const { run } = await composed(none());

        // When - two reaches are asked together, in each way
        const refused = [
            await toldOf(run, 'extensions', 'off', 'example', '--all', '--with-machines'),
            await toldOf(run, 'extensions', 'on', 'example', '--all', '--machine', 'dev'),
            await toldOf(run, 'extensions', 'unset', 'example', '--with-machines', '-m', 'dev'),
            await toldOf(run, 'extensions', 'off', 'absent', '--all'),
        ];
        const rows = keysOf(await dumped(run));

        // Then - each is refused before anything is written
        expect([refused, rows]).toStrictEqual([
            [
                [2, '', 'engine.bad-scope: example'],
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
