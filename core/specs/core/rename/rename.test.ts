import { example } from '@spwn/extensions/example';
import { settled } from '@spwn/test/double';
import { createHash } from 'node:crypto';

import type { Row } from '../../../kernel/record/record.ts';
import { fleet, released } from '../__setup__/machines.ts';

const encoder = new TextEncoder();
const decoder = new TextDecoder();

// value: the id a need this Mac read has, drawn as the needs draw it: from the Mac, the machine, the check and what it
// says.
function needID(machine: string, check: string, says: string): string {
    const drawn = ['This Mac', machine, check, says].join('\u0000');
    return createHash('sha256').update(drawn).digest('hex').slice(0, 8);
}

const install = `"plugin":"git","way":"apt","names":["git"],"added":["git"],"source":"sha256:${'0'.repeat(64)}"`;

// value: the rows every store the program carries holds of dev and of lab, before the rename.
const planted = [
    ['plugins.installs', 'git on dev', `{"kind":"install","machine":"dev",${install}}`],
    ['plugins.installs', 'git on lab', `{"kind":"install","machine":"lab",${install}}`],
    ['extensions.switches', 'dev/example', '{"kind":"switch","on":false}'],
    ['extensions.switches', 'lab/example', '{"kind":"switch","on":false}'],
    [
        'findings.cleared',
        needID('dev', 'example.check', 'it is down'),
        '{"kind":"clearance","says":"it is down","from":"This Mac","machine":"dev","check":"example.check"}',
    ],
    [
        'findings.cleared',
        needID('lab', 'example.check', 'it is down'),
        '{"kind":"clearance","says":"it is down","from":"This Mac","machine":"lab","check":"example.check"}',
    ],
    [
        'vault.book',
        'book',
        '{"kind":"vault-book","secrets":[{"name":"token","kind":"token","added":"2026-11-30T00:00:00Z","granted":["dev","lab"]}]}',
    ],
    ['example.greetings', 'dev', '{"kind":"history","documents":["hello"]}'],
    ['example.greetings', 'lab', '{"kind":"history","documents":["hello"]}'],
].map(([store, key, document]) => ({
    document: encoder.encode(document),
    key: key ?? '',
    store: store ?? '',
}));

// value: each row as `<store>/<key>: <document>`, in the order the memory lists them.
function read(rows: readonly Row[]): readonly string[] {
    return rows.map((row) => `${row.store}/${row.key}: ${decoder.decode(row.document)}`);
}

afterEach(settled);

describe('rename', () => {
    afterEach(released);

    test('testARenameLeavesNoRowOfTheOldName: a rename writes the name in the machine record alone; every row of every store the program carries stays under the id', async () => {
        // Given - the core over dev and lab, both stopped, every store holding a row of each
        const on = await fleet(
            [
                { name: 'dev', running: false },
                { name: 'lab', running: false },
            ],
            { extensions: [example()], planted },
        );
        const before = read(await on.rows());

        // When - dev is named Build Box
        const [exit, , refused] = await on.run('machines', 'edit', 'dev', '--name', 'Build Box');

        // Then - the one row that changed is dev's record, which holds the new name under the id dev
        const after = read(await on.rows());
        expect([
            exit,
            refused,
            after.filter((row) => !before.includes(row)),
            before.filter((row) => !after.includes(row)).length,
            on.unanswered,
        ]).toStrictEqual([
            0,
            '',
            [
                'machine.machines/dev: {"kind":"machine-record","id":"dev","name":"Build Box","image":"base","system":"linux","made":"2026-11-30T00:00:00Z"}',
            ],
            1,
            [],
        ]);
    });

    test('a machine asked by its name, or by its id in another case, is keyed by its id: a switch and a beat write their rows under dev alone', async () => {
        // Given - the core over dev, running, named Build Box
        const on = await fleet([{ name: 'dev', running: true }], { extensions: [example()] });
        await on.run('machines', 'edit', 'dev', '--name', 'Build Box');
        const before = read(await on.rows());

        // When - example is turned off by the name, on by the id in capitals, and the machine is beaten by its name
        const off = await on.run('extensions', 'off', 'example', '--machine', 'Build Box');
        const back = await on.run('extensions', 'on', 'example', '--machine', 'DEV');
        const beat = await on.run('engine', 'beat', 'Build Box');

        // Then - every row written is keyed by the id, none by the word asked
        const written = read(await on.rows())
            .filter((row) => !before.includes(row))
            .map((row) => row.slice(0, row.indexOf(': ')));
        expect([off[0], back[0], beat, written]).toStrictEqual([
            0,
            0,
            [0, '{"machine":"dev","jobs":["machinefile.nightly","example.greet"]}', ''],
            ['example.greetings/dev', 'extensions.switches/dev/example'],
        ]);
    });

    test('a call asked by the name, or by the id in another case, reads the switch of the id and is handed the id; a page address takes the id alone', async () => {
        // Given - the core over dev, running, named Build Box, example turned off by the id
        const on = await fleet([{ name: 'dev', running: true }], { extensions: [example()] });
        await on.run('machines', 'edit', 'dev', '--name', 'Build Box');
        await on.run('extensions', 'off', 'example', '--machine', 'dev');

        // When - example's call is asked by the name and the machine beaten by it; example is turned on by the name and
        // its call asked by the id in capitals; the home is read at the addresses of the name and of the id in capitals
        const refused = await on.run('example', 'read', '--on', 'Build Box');
        const beat = await on.run('engine', 'beat', 'Build Box');
        await on.run('extensions', 'on', 'example', '--machine', 'Build Box');
        const answered = await on.run('example', 'read', '--on', 'DEV');
        const homes = [
            await on.run('pages', 'read', 'machine/Build Box'),
            await on.run('pages', 'read', 'machine/DEV'),
        ];

        // Then - refused and not beaten while off for dev, then answering for dev; no page lives at the name nor at
        // another case
        expect([refused, beat, answered, homes]).toStrictEqual([
            [2, '', 'engine.off: example on Build Box'],
            [0, '{"machine":"dev","jobs":["machinefile.nightly"]}', ''],
            [0, '{"machine":"dev","greeting":"hello","answer":"","word":"welcome"}', ''],
            [
                [0, '{"state":"absent"}', ''],
                [0, '{"state":"absent"}', ''],
            ],
        ]);
    });
});
