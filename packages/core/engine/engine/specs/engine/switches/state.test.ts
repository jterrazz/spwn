import { composed, toldOf } from '../../../__tests__/engine/switches/composed.ts';

describe('state', () => {
    test('each extension of a machine is said on, off, absent or not read, with what decided it', async () => {
        // Given - dev follows a file that turns example off and says no switch of the probe, its owner's watcher off
        const on = { declared: '', follows: '' };
        const { run } = await composed(on);
        await run('extensions', 'off', 'watcher', '--machine', 'dev');
        Object.assign(on, {
            declared: '{"example":"off","probe":"maybe"}',
            follows: 'Machinefile',
        });

        // When - the state of dev is read
        const [exit, answered] = await toldOf(run, 'extensions', 'state', '--machine', 'dev');

        // Then - the file, the switch and the default are told apart, and the probe alone is not read
        expect(exit).toBe(0);
        expect(JSON.parse(answered)).toStrictEqual({
            extensions: [
                {
                    choices: { default: 'on' },
                    from: 'file',
                    name: 'example',
                    off: ['Machinefile decides it: write `example: off` there under `extensions:`'],
                    state: 'off',
                },
                { name: 'probe', says: 'engine.bad-switches: probe: maybe', state: 'unread' },
                {
                    choices: { default: 'off' },
                    from: 'default',
                    name: 'chosen',
                    off: ['chosen is already off on dev'],
                    state: 'off',
                },
                {
                    choices: { default: 'off' },
                    from: 'default',
                    name: 'reach',
                    off: ['reach is already off on dev'],
                    state: 'off',
                },
                { name: 'local', state: 'absent' },
                {
                    choices: { default: 'on', switch: 'off' },
                    from: 'switch',
                    name: 'watcher',
                    off: [
                        'watcher is already off on dev',
                        'it is asked again to let go of anything it still keeps alive there',
                    ],
                    state: 'off',
                },
            ],
            file: 'Machinefile',
            machine: 'dev',
            stopped: false,
            unread: [],
        });
    });

    test('what turning an extension off would do is said before it is asked, and the choice a file covers is still told', async () => {
        // Given - dev follows a file that keeps the watcher on over its owner's off, example never chosen
        const on = { declared: '', follows: '' };
        const { run } = await composed(on);
        await run('extensions', 'off', 'watcher', '--machine', 'dev');
        Object.assign(on, { declared: '{"watcher":"on"}', follows: 'Machinefile' });

        // When - the state of dev is read
        const [, answered] = await toldOf(run, 'extensions', 'state', '--machine', 'dev');

        // Then - example would stop there alone; the watcher is the file's, its owner's off told beneath it
        expect(JSON.parse(answered)).toHaveProperty('extensions.0', {
            choices: { default: 'on' },
            from: 'default',
            name: 'example',
            off: [
                'its pages, calls, jobs and checks stop on dev, and on no other machine',
                'it lets go of what it keeps alive there; nothing it holds is deleted',
            ],
            state: 'on',
        });
        expect(JSON.parse(answered)).toHaveProperty('extensions.5', {
            choices: { default: 'on', switch: 'off' },
            from: 'file',
            name: 'watcher',
            off: ['Machinefile decides it: write `watcher: off` there under `extensions:`'],
            state: 'on',
        });
    });

    test('a state names the file it could not read, each line it does not know, and a machine that is stopped', async () => {
        // Given - dev follows a file with a misspelt name and one of no build, then one that lists its extensions
        const on = {
            declared: '{"exampel":"off","telescope":"on"}',
            follows: 'Machinefile',
            stopped: true,
        };
        const { run } = await composed(on);
        const asked = async (): Promise<unknown> => {
            const [, answered] = await toldOf(run, 'extensions', 'state', '--machine', 'dev');
            return JSON.parse(answered);
        };

        // When - the state is read over each, the machine stopped then started
        const strangers = await asked();
        Object.assign(on, { declared: '["example"]', stopped: false });
        const whole = await asked();

        // Then - no line is lost, the file is named though none of it is read, and stopped is said
        expect(strangers).toMatchObject({
            file: 'Machinefile',
            stopped: true,
            unread: [
                'a line of the file is not read: `exampel`, the nearest is `example`',
                'a line of the file is not read: `telescope`',
            ],
        });
        expect(whole).toMatchObject({ file: 'Machinefile', stopped: false, unread: [] });
        expect(whole).toHaveProperty('extensions.0.state', 'unread');
    });

    test('one extension asked alone is the only one answered, and a name of no build is refused', async () => {
        // Given - the engine over the machine dev
        const { run } = await composed({ declared: '', follows: '' });

        // When - the state of example alone is read, then of a name this build does not hold
        const [, one] = await toldOf(run, 'extensions', 'state', 'example', '--machine', 'dev');
        const none = await toldOf(run, 'extensions', 'state', 'exampel', '--machine', 'dev');

        // Then - example is told alone, and the other is refused by its code
        expect(JSON.parse(one)).toMatchObject({ extensions: [{ name: 'example', state: 'on' }] });
        expect(JSON.parse(one)).toHaveProperty('extensions.length', 1);
        expect(none[2]).toBe('engine.no-extension: exampel');
    });

    test('a state asked of no machine, or of one that is not there, is refused', async () => {
        // Given - the engine over the machine dev
        const { run } = await composed({ declared: '', follows: '' });

        // When - it is asked of none, then of lab
        const none = await toldOf(run, 'extensions', 'state');
        const lab = await toldOf(run, 'extensions', 'state', '--machine', 'lab');

        // Then - each is refused by its own code
        expect([none[2], lab[2]]).toStrictEqual([
            'engine.no-machine-named',
            'extension.no-machine: lab',
        ]);
    });
});
