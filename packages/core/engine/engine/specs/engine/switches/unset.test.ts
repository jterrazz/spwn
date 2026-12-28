import {
    answerOf,
    composed,
    dumped,
    keysOf,
    toldOf,
} from '../../../__tests__/engine/switches/composed.ts';
import { watched } from '../../../__tests__/engine/switches/watcher.ts';

const none = (): { declared: string; follows: string } => ({ declared: '', follows: '' });

describe('unset', () => {
    test('the choice made for a machine is removed, and the machine goes back to what stands beneath it', async () => {
        // Given - example turned off for dev, and the chosen probe, off by default, turned on there
        const { run } = await composed(none());
        await run('extensions', 'off', 'example', '--machine', 'dev');
        await run('extensions', 'on', 'chosen', '--machine', 'dev');

        // When - each choice is removed, then the first once more
        const example = await toldOf(run, 'extensions', 'unset', 'example', '--machine', 'dev');
        const chosen = await toldOf(run, 'extensions', 'unset', 'chosen', '--machine', 'dev');
        const again = await toldOf(run, 'extensions', 'unset', 'example', '--machine', 'dev');
        const rows = keysOf(await dumped(run));

        // Then - each answers the default it goes back to, twice alike, and no row is left
        const on = '{"extension":"example","machine":"dev","on":true,"from":"default"}';
        expect([example, chosen, again, rows]).toStrictEqual([
            [0, on, ''],
            [0, '{"extension":"chosen","machine":"dev","on":false,"from":"default"}', ''],
            [0, on, ''],
            [],
        ]);
    });

    test('a removal that turns an extension off lets go of what it holds; one that turns it on lets go of nothing', async () => {
        // Given - the watcher off for dev by its owner
        const on = none();
        const { run } = await composed(on);
        await run('extensions', 'off', 'watcher', '--machine', 'dev');
        watched.splice(0);

        // When - the choice is removed, then made again and removed once dev follows a file that turns it off
        await run('extensions', 'unset', 'watcher', '--machine', 'dev');
        const back = [...watched];
        await run('extensions', 'on', 'watcher', '--machine', 'dev');
        Object.assign(on, { declared: '{"watcher":"off"}', follows: 'Machinefile' });
        const filed = await toldOf(run, 'extensions', 'unset', 'watcher', '--machine', 'dev');

        // Then - on again it let go of nothing, and under the file, which the answer names, it let go once
        expect([back, filed, watched]).toStrictEqual([
            [],
            [0, '{"extension":"watcher","machine":"dev","on":false,"from":"file"}', ''],
            ['leaves dev'],
        ]);
    });

    test('the plan of a removal says what the machine goes back to, and writes nothing', async () => {
        // Given - example turned off for dev, the probe never chosen
        const { run } = await composed(none());
        await run('extensions', 'off', 'example', '--machine', 'dev');

        // When - the removal of each is planned
        const example = await answerOf(
            run,
            'extensions',
            'unset',
            'example',
            '--machine',
            'dev',
            '--plan',
        );
        const probe = await answerOf(
            run,
            'extensions',
            'unset',
            'probe',
            '--machine',
            'dev',
            '--plan',
        );
        const rows = keysOf(await dumped(run));

        // Then - example would come back by the default, the probe would not move, and the row still stands
        expect(JSON.parse(example)).toMatchObject({
            steps: [
                'example goes back to the default on dev: on',
                'its pages, calls, jobs and checks come back on dev',
            ],
            writes: ['the choice of example made for dev: removed'],
        });
        expect(JSON.parse(probe)).toMatchObject({
            steps: ['no choice of probe was made for dev: it stays on, by the default'],
            writes: [],
        });
        expect(rows).toStrictEqual(['dev/example']);
    });

    test('a removal asked of no machine, of one not there, or of no extension of this build is refused', async () => {
        // Given - the engine over the machine dev
        const { run } = await composed(none());

        // When - it is asked of each
        const refused = [
            await toldOf(run, 'extensions', 'unset', 'example'),
            await toldOf(run, 'extensions', 'unset', 'example', '--machine', 'lab'),
            await toldOf(run, 'extensions', 'unset', 'absent', '--machine', 'dev'),
        ];

        // Then - each is refused by its own code
        expect(refused).toStrictEqual([
            [2, '', 'engine.no-machine-named'],
            [2, '', 'extension.no-machine: lab'],
            [2, '', 'engine.no-extension: absent'],
        ]);
    });
});
