import { settled } from '@spwn/test/double';

import { composed } from '../../../composition.ts';
import type { Judges } from '../../../composition.ts';
import { greeter, greeting, machineOf, projectOf, words } from '../__setup__/proofs.ts';

// value: the rows the overview judged of a machine in the proofs: an app held, and a check that reads another value.
const judged: Awaited<ReturnType<Judges>> = {
    rows: [
        { item: '@spwn/ripgrep', kind: 'item', manager: 'brew', state: 'present' },
        {
            fix: 'Turn FileVault on.',
            have: 'off',
            item: 'filevault',
            kind: 'check',
            state: 'needs a look',
            want: 'on',
        },
    ],
    verdict: { differ: 1, says: '1 differ', unread: 0 },
};

const rows =
    '"rows":[' +
    '{"item":"@spwn/ripgrep","kind":"item","manager":"brew","state":"present"},' +
    '{"fix":"Turn FileVault on.","have":"off","item":"filevault","kind":"check","state":"needs a look","want":"on"}],' +
    '"verdict":{"differ":1,"says":"1 differ","unread":0}';

// value: a read of a machine's rows that fails, as a machine gone does.
const failing: Judges = async () => await Promise.reject(new Error('the machine is gone'));

// value: an overview whose one row is in order.
const inOrder: Judges = async () =>
    await Promise.resolve({
        rows: [{ item: '@spwn/ripgrep', kind: 'item', manager: 'brew', state: 'present' }],
        verdict: { differ: 0, says: 'In order', unread: 0 },
    });

// value: the row of a key whose plan would change the machine.
const key = (item: string): string =>
    `{"fix":"machinefile apply","item":"${item}","kind":"key","state":"changed","why":"its plan would change the machine"}`;

async function mixedDrift(): Promise<void> {
    const project = await projectOf({ Machinefile: 'plugins: hello\nsettings: a\n' });
    const plugin = { item: '@spwn/ripgrep', kind: 'item', state: 'absent' };
    const judges: Judges = async () =>
        await Promise.resolve({
            rows: [plugin],
            verdict: { differ: 1, says: '1 differ', unread: 0 },
        });
    const keys = [greeter('say', 'plugins'), greeter('say', 'settings')];
    const dev = machineOf(
        'dev',
        composed({ judges, keys, project: project.files, root: undefined }),
    );
    await dev.command('machinefile', 'follow', '--on', 'dev', 'Machinefile');
    const listed = await dev.command('machinefile', 'list', '--on', 'dev');
    expect(listed).toStrictEqual([
        0,
        `{"machine":"dev","files":[{"file":"Machinefile","source":"project","matches":false,"rows":[` +
            `{"item":"@spwn/ripgrep","kind":"item","state":"absent"},${key('settings')}],` +
            '"verdict":{"differ":2,"says":"2 differ","unread":0}}]}\n',
        '',
    ]);
}

describe('rowed', () => {
    afterEach(settled);

    test('a differing plugin and a changed setting count once each', mixedDrift);

    // invariant: a file the machine does not match is never said in order (E2E-FIX-A #14): when no row the overview
    // reads differs, each key whose plan would change the machine is a row, and the verdict counts it.
    test('a listing whose plan changes keys no row of the overview names says each key, and does not say in order', async () => {
        // Given - a machine that follows a file whose two keys plan steps, and rows of the overview all in order
        const project = await projectOf({ Machinefile: 'greeting: hello\nwords: [a]\n' });
        const dev = machineOf(
            'dev',
            composed({
                judges: inOrder,
                keys: [greeting, words],
                project: project.files,
                root: undefined,
            }),
        );
        await dev.command('machinefile', 'follow', '--on', 'dev', 'Machinefile');

        // When - its files are listed
        const listed = await dev.command('machinefile', 'list', '--on', 'dev');

        // Then - the two keys are rows, changed, and the verdict counts them
        expect(listed).toStrictEqual([
            0,
            `{"machine":"dev","files":[{"file":"Machinefile","source":"project","matches":false,"rows":[` +
                `{"item":"@spwn/ripgrep","kind":"item","manager":"brew","state":"present"},${key('greeting')},${key('words')}],` +
                '"verdict":{"differ":2,"says":"2 differ","unread":0}}]}\n',
            '',
        ]);
    });

    // invariant: `machinefile list` carries the verdict (the setup architecture, 3.5): the rows and the count are the
    // overview's, read through this brick's handle, and the listing never judges one itself.
    // invariant: a file the overview says the machine differs from is never said to match it, even when a plan of it
    // changes nothing, as after a key Spwn installed was left out of the file (E2E-FIX-A #14, the guest pass).
    test('a listing whose overview counts a row that differs does not match, though its plan changes nothing', async () => {
        // Given - a machine that follows a file that declares nothing, and an overview that counts one row that differs
        const project = await projectOf({ Machinefile: '' });
        const dev = machineOf(
            'dev',
            composed({
                judges: async () => await Promise.resolve(judged),
                keys: [greeting, words],
                project: project.files,
                root: undefined,
            }),
        );
        await dev.command('machinefile', 'follow', '--on', 'dev', 'Machinefile');

        // When - its files are listed
        const listed = await dev.command('machinefile', 'list', '--on', 'dev');

        // Then - it does not match, and carries the overview's rows and count
        expect(listed).toStrictEqual([
            0,
            `{"machine":"dev","files":[{"file":"Machinefile","source":"project","matches":false,${rows}}]}\n`,
            '',
        ]);
    });

    test('testAListingCarriesTheRowsOfTheMachineAndTheirVerdict: the file a machine follows lists them as the overview judged them', async () => {
        // Given - a machine that follows a file, and the read of its rows handed to the brick
        const project = await projectOf({ Machinefile: 'greeting: hello\nwords: [a]\n' });
        const asked: string[] = [];
        const judges: Judges = async (_context, machine) => {
            asked.push(machine.name());
            return await Promise.resolve(judged);
        };
        const keys = [greeting, words];
        const dev = machineOf(
            'dev',
            composed({ judges, keys, project: project.files, root: undefined }),
        );
        await dev.command('machinefile', 'follow', '--on', 'dev', 'Machinefile');

        // When - its files are listed
        const listed = await dev.command('machinefile', 'list', '--on', 'dev');

        // Then - the file carries the verdict and the rows, read once, of that machine
        expect([listed, asked]).toStrictEqual([
            [
                0,
                `{"machine":"dev","files":[{"file":"Machinefile","source":"project","matches":false,"rows":[` +
                    `{"item":"@spwn/ripgrep","kind":"item","manager":"brew","state":"present"},` +
                    `{"fix":"Turn FileVault on.","have":"off","item":"filevault","kind":"check","state":"needs a look","want":"on"},` +
                    `${key('greeting')},${key('words')}],"verdict":{"differ":3,"says":"3 differ","unread":0}}]}\n`,
                '',
            ],
            ['dev'],
        ]);
    });

    test('testAListingWithNoRowsReadIsAnsweredAsItWas: rows that cannot be read, no reader handed, and a machine that follows no file carry none', async () => {
        // Given - a reader that fails, a brick handed none, and a machine that follows nothing
        const project = await projectOf({ Machinefile: 'greeting: hello\n' });
        const given = { keys: [greeting], project: project.files, root: undefined };
        const blind = machineOf('dev', composed({ ...given, judges: failing }));
        const bare = machineOf('dev', composed(given));
        let asked = 0;
        const counting: Judges = async () => {
            asked += 1;
            return await Promise.resolve(judged);
        };
        const idle = machineOf('lab', composed({ ...given, judges: counting }));
        await blind.command('machinefile', 'follow', '--on', 'dev', 'Machinefile');
        await bare.command('machinefile', 'follow', '--on', 'dev', 'Machinefile');

        // When - each is listed
        const listed = [
            await blind.command('machinefile', 'list', '--on', 'dev'),
            await bare.command('machinefile', 'list', '--on', 'dev'),
            await idle.command('machinefile', 'list', '--on', 'lab'),
        ];

        // Then - the listing is never refused, says only what its plan says, and a machine with no file is never read
        const plain =
            '{"machine":"dev","files":[{"file":"Machinefile","source":"project","matches":false}]}\n';
        expect(listed).toStrictEqual([
            [0, plain, ''],
            [0, plain, ''],
            [0, '{"machine":"lab","files":[]}\n', ''],
        ]);
        expect(asked).toBe(0);
    });
});
