import { example } from '@spwn/extensions/example';
import { settled } from '@spwn/test/double';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';

import { background } from '../../../kernel/confirmation/context.ts';
import type { Row } from '../../../kernel/record/record.ts';
import { fleet, released } from '../__setup__/machines.ts';
import type { Fleet } from '../__setup__/machines.ts';
import { choosing } from '../__setup__/uses.ts';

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

const guestNames = ['studio', 'STUDIO', 'DEV'];
const guest = {
    exit: 0,
    error: '',
    shown: { id: 'dev', name: 'studio', state: 'stopped' },
    logged: [0, '{"id":"dev","name":"studio","lines":[]}', ''],
};

afterEach(settled);

describe('rename', () => {
    afterEach(released);

    test.each(guestNames)('setup keeps %s reserved for the renamed guest', async (name) => {
        // Given - dev has been renamed studio
        const { on, edit } = await renamedGuest();

        // When - ask for the same host name, then read the guest and its logs by that spelling
        const setup = await on.run('setup', 'init', '--name', name, '--yes');
        const answers = await guestAnswers(on, name);
        const rows = await on.rows();
        const titles = rows.filter((row) => row.store === 'setup.name');

        // Then - the name remains with dev and setup writes no host title
        expect(edit).toStrictEqual([
            0,
            '{"id":"dev","name":"studio","state":"stopped","system":"linux"}',
            '',
        ]);
        expect(setup).toStrictEqual([2, '', `setup.name-taken: ${name}`]);
        expect(titles).toStrictEqual([]);
        expect(answers).toMatchObject(guest);
    });

    test.each(guestNames)('a saved host title of %s cannot hide the guest', async (name) => {
        // Given - the stored host title overlaps a guest name or id
        const { on } = await renamedGuest();
        const record = encoder.encode(JSON.stringify({ kind: 'this-mac', name }));
        await on.shelf.put(background(), 'setup.name', 'this-mac', record);

        // When - list the fleet and ask both readers for that name
        const [exit, listed, error] = await on.run('machines', 'list');
        const body: unknown = JSON.parse(listed);
        const answers = await guestAnswers(on, name);

        // Then - the title belongs to This Mac while show and logs still reach dev
        expect({ exit, error, body }).toStrictEqual({
            exit: 0,
            error: '',
            body: {
                machines: [
                    {
                        id: 'This Mac',
                        kind: 'this-mac',
                        name: 'This Mac',
                        state: 'running',
                        title: name,
                    },
                    { id: 'dev', name: 'studio', state: 'stopped', system: 'linux' },
                ],
            },
        });
        expect(answers).toMatchObject(guest);
    });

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
            after
                .filter((row) => !before.includes(row))
                .map((row) => row.replace(/,"guest":"[^"]+"/u, '')),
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

    test('the machine a terminal chose with use follows its rename, so its next command reaches the same machine', async () => {
        // Given - a terminal of this home that chose dev
        const { home, kept } = await choosing();
        const on = await fleet([{ name: 'dev', running: false }], { world: { home } });

        // When - dev is named Build Box
        const [exit, , refused] = await on.run('machines', 'edit', 'dev', '--name', 'Build Box');

        // Then - the terminal's choice names it by its new name, chosen when it was
        expect([exit, refused, readFileSync(kept, 'utf8')]).toStrictEqual([
            0,
            '',
            '{"machine":"Build Box","since":"2026-11-30T14:02:00Z"}\n',
        ]);
    });

    test('a machine asked by its name, or by its id in another case, is keyed by its creation: a switch and a beat write their rows under dev made at its time alone', async () => {
        // Given - the core over dev, running, named Build Box
        const on = await fleet([{ name: 'dev', running: true }], { extensions: [example()] });
        await on.run('machines', 'edit', 'dev', '--name', 'Build Box');
        const before = read(await on.rows());

        // When - example is turned off by the name, on by the id in capitals, and the machine is beaten by its name
        const off = await on.run('extensions', 'off', 'example', '--machine', 'Build Box');
        const back = await on.run('extensions', 'on', 'example', '--machine', 'DEV');
        const beat = await on.run('engine', 'beat', 'Build Box');

        // Then - every row written is keyed by the creation of the id, none by the word asked
        const written = read(await on.rows())
            .filter((row) => !before.includes(row))
            .map((row) => row.slice(0, row.indexOf(': ')));
        expect([off[0], back[0], beat, written]).toStrictEqual([
            0,
            0,
            [
                0,
                '{"machine":"dev","jobs":["machinefile.upkeep","machinefile.nightly","example.greet"]}',
                '',
            ],
            [
                'example.greetings/dev@20261130T000000Z',
                'extensions.switches/dev@20261130T000000Z/example',
            ],
        ]);
    });

    test('a call asked by the name, or by the id in another case, reads the switch of the id and is handed the id; a page address takes the id alone', async () => {
        // Given - the core over dev, running, whose agent answers, named Build Box, example turned off by the id
        const on = await fleet([{ name: 'dev', running: true }], {
            extensions: [example()],
            guests: { answers: () => undefined },
        });
        await on.run('machines', 'edit', 'dev', '--name', 'Build Box');
        await on.run('extensions', 'off', 'example', '--machine', 'dev');

        // When - asked by the name: example's call, a beat and example on; then example's call and the homes by a word
        const refused = await on.run('example', 'read', '--on', 'Build Box');
        const beat = await on.run('engine', 'beat', 'Build Box');
        await on.run('extensions', 'on', 'example', '--machine', 'Build Box');
        const answered = await on.run('example', 'read', '--on', 'DEV');
        const homes = [
            await on.run('pages', 'read', 'machine/Build Box'),
            await on.run('pages', 'read', 'machine/DEV'),
        ];

        // Then - refused and not beaten while off for dev, then answering for dev; no page lives at a word but the id
        expect([refused, beat, answered, homes]).toStrictEqual([
            [2, '', 'engine.off: example on Build Box'],
            [0, '{"machine":"dev","jobs":["machinefile.upkeep","machinefile.nightly"]}', ''],
            [0, '{"machine":"dev","greeting":"hello","answer":"","word":"welcome"}', ''],
            [
                [0, '{"state":"absent"}', ''],
                [0, '{"state":"absent"}', ''],
            ],
        ]);
    });
});

async function renamedGuest() {
    const on = await fleet([{ name: 'dev', running: false }], { mac: true });
    const edit = await on.run('machines', 'edit', 'dev', '--name', 'studio');
    return { on, edit };
}

async function guestAnswers(on: Fleet, name: string) {
    const [exit, answer, error] = await on.run('machines', 'show', name);
    const shown: unknown = JSON.parse(answer);
    const logged = await on.run('machines', 'logs', name);
    return { exit, error, shown, logged };
}
