import { example } from '@spwn/extensions/example';
import { settled } from '@spwn/test/double';
import { createHash } from 'node:crypto';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

import type { World } from '../../../engine/engine/composition.ts';
import { createSystem, realKernel } from '../../../engine/system/composition.ts';
import { state as stateOf } from '../../../kernel/configuration/place.ts';
import { background } from '../../../kernel/confirmation/context.ts';
import type { Row } from '../../../kernel/record/record.ts';
import { fleet, released, scratch } from '../__setup__/machines.ts';
import type { Fleet } from '../__setup__/machines.ts';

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

    test(
        'setup refuses a renamed guest by current name or id and both readers reach it',
        reservedGuest,
    );

    test('a previously saved title cannot hide a renamed guest or its id', overlappingTitle);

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

    test('a machine made under a name another had is no longer taken for the one renamed', async () => {
        // Given - a home that keeps a rename no choice could follow
        const { home, kept } = await choosing();
        const renamed = join(kept, '..', 'renamed.json');
        writeFileSync(renamed, '{"web":"forge"}\n', { mode: 0o600 });
        const on = await fleet([{ name: 'dev', running: false }], { world: { home } });

        // When - a machine is made under the old name
        const [exit, , refused] = await on.run('machines', 'create', 'web', '--image', 'dev');

        // Then - the rename is kept no more
        expect([exit, refused, readFileSync(renamed, 'utf8')]).toStrictEqual([0, '', '{}\n']);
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

        // Then - every row written is keyed by the creation of the id (plan amendment 206), none by the word asked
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
        // Given - the core over dev, running, named Build Box, example turned off by the id
        const on = await fleet([{ name: 'dev', running: true }], { extensions: [example()] });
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

// value: the home of an account where one terminal chose dev, and the file of its choice.
async function choosing(): Promise<{
    readonly home: NonNullable<World['home']>;
    readonly kept: string;
}> {
    const path = scratch('home');
    const state = stateOf(() => path);
    mkdirSync(join(state, 'use'), { mode: 0o700, recursive: true });
    const kept = join(state, 'use', 's41-t9');
    writeFileSync(kept, '{"machine":"dev","since":"2026-11-30T14:02:00Z"}\n');
    const system = createSystem(
        realKernel((code) => {
            throw new Error(`the proof was asked to end with ${String(code)}`);
        }),
    );
    const opened = await system.opened(state, path);
    if ('refused' in opened) {
        throw new Error(opened.refused);
    }
    return { home: { files: async () => await opened.local.files(path), path }, kept };
}

async function renamedGuest(): Promise<Fleet> {
    const on = await fleet([{ name: 'dev', running: false }], { mac: true });
    const [exit, , refused] = await on.run('machines', 'edit', 'dev', '--name', 'studio');
    expect([exit, refused]).toStrictEqual([0, '']);
    return on;
}

const guestNames = ['studio', 'STUDIO', 'DEV'];

async function guestAnswers(on: Fleet, name: string): Promise<void> {
    const [exit, shown, refused] = await on.run('machines', 'show', name);
    expect([exit, refused]).toStrictEqual([0, '']);
    expect(JSON.parse(shown)).toMatchObject({ id: 'dev', name: 'studio', state: 'stopped' });
    const logged = await on.run('machines', 'logs', name);
    expect(logged).toStrictEqual([0, '{"id":"dev","name":"studio","lines":[]}', '']);
}

async function reservedGuest(): Promise<void> {
    const on = await renamedGuest();
    const answers = [];
    for (const name of guestNames) {
        answers.push(await on.run('setup', 'init', '--name', name, '--yes'));
        await guestAnswers(on, name);
    }
    const rows = await on.rows();
    expect(answers).toStrictEqual(guestNames.map((name) => [2, '', `setup.name-taken: ${name}`]));
    expect(rows.filter((row) => row.store === 'setup.name')).toStrictEqual([]);
}

async function overlappingTitle(): Promise<void> {
    const on = await renamedGuest();
    const titles = [];
    for (const name of guestNames) {
        const record = encoder.encode(JSON.stringify({ kind: 'this-mac', name }));
        await on.shelf.put(background(), 'setup.name', 'this-mac', record);
        const [, listed] = await on.run('machines', 'list');
        titles.push(listed.includes(`"title":"${name}"`));
        await guestAnswers(on, name);
    }
    expect(titles).toStrictEqual([true, true, true]);
}
