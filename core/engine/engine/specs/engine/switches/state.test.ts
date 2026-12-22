import { composed, toldOf } from './__setup__/composed.ts';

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
                { from: 'file', name: 'example', state: 'off' },
                { name: 'probe', says: 'engine.bad-switches: probe: maybe', state: 'unread' },
                { from: 'default', name: 'chosen', state: 'off' },
                { from: 'default', name: 'reach', state: 'off' },
                { name: 'local', state: 'absent' },
                { from: 'switch', name: 'watcher', state: 'off' },
            ],
            file: 'Machinefile',
            machine: 'dev',
        });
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
