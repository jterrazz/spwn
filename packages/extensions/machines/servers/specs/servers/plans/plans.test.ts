import { newMachine } from '@spwn/core/engine/extensiontest';
import type { Machine } from '@spwn/core/engine/extensiontest';
import { servers } from '@spwn/extensions/servers';

const keeping =
    'Keep web running from now on: start it when Spwn opens and when it stops by itself, until it is stopped from Spwn';
const mark = 'the switch of servers on web: on';
const yes = 'the yes to keep web running';
const word = 'the last word on web: run';

async function planned(machine: Machine, ...given: readonly string[]): Promise<unknown> {
    const words = ['servers', 'enable', '--on', 'web', ...given, '--plan'];
    const [exit, answered, refused] = await machine.command(...words);
    return exit === 0 ? JSON.parse(answered) : refused;
}

describe('plans', () => {
    test('an enable foretold says the mark and the check, never its query, and marks nothing', async () => {
        // Given - a machine never enabled
        const machine = newMachine('web', servers());

        // When - it is foretold with a check that holds a secret, then with none
        const checked = await planned(machine, '--check', 'https://web.example/health?key=s3cret');
        const bare = await planned(machine);
        const on = await machine.turnedOn();

        // Then - each says what is asked and when it is started, and nothing ran or was kept
        expect(checked).toMatchObject({
            steps: [
                'Mark web as a server',
                'Ask https://web.example/health from web every minute while it runs',
                keeping,
            ],
            writes: [mark, yes, word, 'servers.check/web'],
        });
        expect(bare).toMatchObject({
            steps: [
                'Mark web as a server',
                'Ask it no check: whether it answers is all Spwn says of it',
                keeping,
            ],
            writes: [mark, yes, word],
        });
        expect([on, machine.ran]).toStrictEqual([false, []]);
    });

    test('a second check foretold names the one it replaces', async () => {
        // Given - a server asked a check
        const machine = newMachine('web', servers());
        const enable = ['servers', 'enable', '--on', 'web', '--check', 'web:5432'];
        await machine.command(...enable, '--confirm', 'web');

        // When - another check is foretold
        const plan = await planned(machine, '--check', 'web:80');

        // Then - both are said, and the switch, on already, is no write
        expect(plan).toMatchObject({
            steps: [
                'Leave web marked as a server',
                'Ask web:80 from web every minute while it runs, in place of web:5432',
                keeping,
            ],
            writes: ['servers.check/web'],
        });
    });

    test('a machine that is a server by the choice for every machine is given a switch of its own, and the plan says it', async () => {
        // Given - a machine never enabled itself, where every machine is a server
        const machine = newMachine('web', servers()).chosenEverywhere(true);

        // When - it is foretold, enabled, then foretold again
        const first = await planned(machine);
        const before = await machine.turnedHere();
        await machine.command('servers', 'enable', '--on', 'web', '--confirm', 'web');
        const after = await machine.turnedHere();
        const again = await planned(machine);

        // Then - the first plan names the switch the enable then writes, and the second has none left to name
        expect(first).toMatchObject({
            steps: [
                'Mark web as a server by its own switch: it is one today by a choice made for every machine',
                'Ask it no check: whether it answers is all Spwn says of it',
                keeping,
            ],
            writes: [mark, yes, word],
        });
        expect(again).toMatchObject({ writes: [] });
        expect([before, after]).toStrictEqual([false, true]);
    });

    test('a machine that stopped by itself since its owner started it is foretold started, and the answer says so too', async () => {
        // Given - a machine whose owner last asked it to run, and that is stopped
        const machine = newMachine('web', servers());
        machine.turning.stopped({ word: 'running' });
        const soon = 'It is stopped. Spwn starts it within a minute.';

        // When - an enable is foretold, then made
        const plan = await planned(machine);
        const [, answered] = await machine.command(
            'servers',
            'enable',
            '--on',
            'web',
            '--confirm',
            'web',
        );

        // Then - both say it starts, in the same sentence
        expect(plan).toMatchObject({
            steps: ['Mark web as a server', expect.any(String), soon],
            writes: [mark, yes],
        });
        expect(JSON.parse(answered)).toMatchObject({ kept: 'kept', runs: false, why: soon });
    });

    test('a machine whose start waits is promised none: the plan and the answer say what is waited for', async () => {
        // Given - a machine asked to run, stopped, whose start waits for the power
        const machine = newMachine('web', servers());
        const why = 'this Mac is on its battery, at 20% or less';
        machine.turning.stopped({ why, word: 'running' });

        // When - an enable is foretold, then made
        const plan = await planned(machine);
        const enable = ['servers', 'enable', '--on', 'web', '--confirm', 'web'];
        const [, answered] = await machine.command(...enable);

        // Then - both say it, and neither says within a minute
        expect(plan).toMatchObject({
            steps: [
                'Mark web as a server',
                expect.any(String),
                `It is stopped. Spwn starts it once this has changed: ${why}`,
            ],
        });
        expect(JSON.parse(answered)).toMatchObject({ kept: 'kept', runs: false, why });
    });

    test('a machine its owner stopped is foretold left stopped, and kept from its next start', async () => {
        // Given - a machine its owner stopped
        const machine = newMachine('web', servers());
        machine.turning.stopped({ word: 'stopped' });

        // When - an enable is foretold
        const plan = await planned(machine);

        // Then - nothing is started, and no word is written of it
        expect(plan).toMatchObject({
            steps: [
                'Mark web as a server',
                'Ask it no check: whether it answers is all Spwn says of it',
                'Start nothing now: web is stopped, and is kept running from its next start',
            ],
            writes: [mark, yes],
        });
    });

    test('a bad check, and a file that says off, refuse the plan as they refuse the enable', async () => {
        // Given - a machine, and one whose file says it is no server
        const free = newMachine('web', servers());
        const held = newMachine('web', servers()).follows('mac.yaml', false);

        // When - a bad check and an enable are foretold, and one whose file says on
        const bad = await planned(free, '--check', 'broken');
        const off = await planned(held);
        const named = await planned(newMachine('web', servers()).follows('mac.yaml', true));

        // Then - the first two are refused, and the last writes the word of its owner beside the file
        expect([bad, off]).toStrictEqual([
            'servers.bad-check: web',
            'servers.declared: mac.yaml: servers: off',
        ]);
        expect(named).toMatchObject({
            steps: [
                'Leave web marked as a server, by mac.yaml',
                'Ask it no check: whether it answers is all Spwn says of it',
                keeping,
            ],
            writes: [yes, word],
        });
    });
});
