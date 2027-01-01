import { readdirSync, readFileSync } from 'node:fs';
import { describe, expect, test } from 'vitest';

import { makingOf } from '../../../../../application/fleet/making.ts';
import type { Making } from '../../../../../application/fleet/making.ts';
import { actsOf } from '../../watched.ts';
import { unmade, unpreviewed } from '../making.ts';
import refusals from '../refusals.generated.json' with { type: 'json' };
import { line } from './bench.ts';
import { passed, told } from './told.ts';

const LIBRARY = new URL('../../../../../../../../packages/primitives/library/', import.meta.url);

const FILE = { name: '@acme/web', text: 'kind: machinefile\nplugins: [git]\n' };
const MARK = 'ab12'.repeat(16);
const LINES = ['Add line 1: kind: machinefile', 'Add line 2: plugins: [git]'];
const SAYS = [
    'Base: none',
    'Image: @spwn/ubuntu-24.04, from @yours/base',
    'Size: 4 processors; 8G of memory',
    'What it may ask of Spwn: it looks at the machines; it also creates, changes and deletes them',
    'Protected from deletion: yes',
    'Packs: none',
    'Plugins: @spwn/git; @spwn/node, from @yours/base',
];

// value: the engine, and the new files of its Library.
function making() {
    const { engine, fleet } = told(undefined, actsOf());
    if (fleet.making === undefined) {
        throw new Error('this fleet makes no file');
    }
    const held: Making = fleet.making;
    return { engine, fleet, making: held };
}

async function foretold(answer: object) {
    const { engine, making: files } = making();
    const asked = files.foretell(FILE);
    await passed();
    engine.of('library.new')[0]?.tell(line({ answer }));
    return await asked;
}

const whole = { digest: MARK, steps: [...LINES, ...SAYS], writes: ['/Users/a/acme/web.yaml'] };

describe('making', () => {
    test('a file is previewed and then written with one text, held to the mark of what was shown', async () => {
        // Given - a file to make
        const { engine, fleet, making: files } = making();

        // When - its plan is read, then it is written
        const asked = files.foretell(FILE);
        await passed();
        const [plan] = engine.of('library.new');
        plan?.tell(line({ answer: whole }));
        const shown = await asked;
        void fleet.run(makingOf(FILE, MARK), { kind: 'yes' });
        await passed();
        const [, made] = engine.of('library.new');

        // Then - the plan carries no word, and what is written is what was planned
        expect(shown.kind).toBe('foretold');
        expect(plan?.input).toStrictEqual({ kind: 'machinefile', ...FILE });
        expect(plan?.word).toStrictEqual({ planned: true });
        expect(made?.input).toStrictEqual({ kind: 'machinefile', ...FILE, seen: MARK });
        expect(made?.word).toStrictEqual({ confirmed: true });
    });

    test('a preview is its file, its lines, what it gives in plain words and the names nothing here holds', async () => {
        // Given - a plan that names two files nothing here holds
        const gone = [
            'Not found: it names `@away/tools`, and this Mac follows no source `away`',
            'Not found: it names `gone`, which fleet does not hold',
        ];

        // When - it is read
        const shown = await foretold({ ...whole, steps: [...whole.steps, ...gone] });

        // Then - every part is there
        expect(shown).toStrictEqual({
            kind: 'foretold',
            lines: ['kind: machinefile', 'plugins: [git]'],
            mark: MARK,
            missing: ['@away/tools, from a folder that is not open here', 'gone'],
            path: '/Users/a/acme/web.yaml',
            says: [
                {
                    said: 'Look at your machines. Create, change and delete machines.',
                    title: 'What its machines may do',
                },
                { said: 'Yes', title: 'Protected from deletion' },
                { said: '@spwn/ubuntu-24.04 (from @yours/base)', title: 'System image' },
                { said: '4 processors, 8G of memory', title: 'Size' },
                { said: '@spwn/git, @spwn/node (from @yours/base)', title: 'Plugins' },
            ],
        });
    });

    test('a part this window has no words for is still shown, however many there are', async () => {
        // Given - a plan with more parts than this window knows, one of them twice
        const more = [
            'Base: @yours/base, from @acme/mid',
            'Inherited sign-ins: claude; github, from @yours/base',
            'It also asks for `gh` to be signed in',
        ];

        // When - it is read
        const shown = await foretold({ ...whole, steps: [...whole.steps, ...more] });

        // Then - none is lost
        expect(shown.kind === 'foretold' && shown.says.slice(-more.length)).toStrictEqual([
            { said: '@yours/base (from @acme/mid)', title: 'Builds on' },
            { said: 'claude, github (from @yours/base)', title: 'Inherited sign-ins' },
            { said: 'It also asks for gh to be signed in', title: 'Also' },
        ]);
    });

    test.each([
        ['no base and no protection', ['Base: none', 'Protected from deletion: no'], []],
        [
            'a protection set off over a base',
            ['Base: @yours/base', 'Protected from deletion: no'],
            ['Protected from deletion', 'Builds on'],
        ],
        ['no power asked', ['What it may ask of Spwn: none'], ['What its machines may do']],
    ])('a part that tells its person nothing is left out (%s)', async (_name, says, titles) => {
        // Given - a plan that says it
        const shown = await foretold({ ...whole, steps: [...LINES, ...says] });

        // Then - what the machines may do is never left out, nor a protection somebody took away
        expect(shown.kind === 'foretold' && shown.says.map(({ title }) => title)).toStrictEqual(
            titles,
        );
    });

    test.each([
        ['another text', { ...whole, steps: ['Add line 1: kind: pack', LINES[1], ...SAYS] }],
        ['lines out of order', { ...whole, steps: [LINES[1], LINES[0], ...SAYS] }],
        ['a line more', { ...whole, steps: [...LINES, 'Add line 3: spwn: {}', ...SAYS] }],
        ['nothing it comes to', { ...whole, steps: LINES }],
        ['no mark', { ...whole, digest: undefined }],
        ['no file', { ...whole, writes: [] }],
        ['two files', { ...whole, writes: ['/a.yaml', '/b.yaml'] }],
    ])('a plan with %s is never shown as the file that was asked', async (_, answer) => {
        // Given - a plan that is not that of the text sent
        const shown = await foretold(answer);

        // Then - nothing can be pressed on it
        expect(shown).toStrictEqual({
            kind: 'refused',
            said: 'What would be written could not be read whole. Nothing was written.',
        });
    });

    test('each refusal stands beside the part of the question it is about, in words of the window', () => {
        // Given - every refusal of the engine
        const failures = Object.entries(refusals.unmade).map(([name, one]) => ({
            ...one,
            name,
            subject: '@acme/web: line 3: it names no image: run `spwn images list`',
        }));

        // When - each is read
        const read = failures.map(({ name, ...one }) => [name, unpreviewed(one)] as const);

        // Then - none loses its place, and none keeps the sentence of a terminal
        expect(
            Object.fromEntries(
                read.map(([name, one]) => [
                    name,
                    one.kind === 'refused' ? (one.beside ?? 'nowhere') : one.kind,
                ]),
            ),
        ).toStrictEqual({
            badName: 'name',
            exists: 'name',
            folderForeign: 'folder',
            folderRefused: 'folder',
            newDiskFull: 'folder',
            newFolderGone: 'folder',
            newFolderLocked: 'folder',
            noSource: 'folder',
            planMoved: 'meanwhile',
            textInvalid: 'text',
            textUnplanned: 'text',
        });
    });

    test('a text that cannot be used says its line', () => {
        // Given - a fault the engine places, and one it cannot
        const { textInvalid } = refusals.unmade;
        const subjects = [
            '@acme/web: line 3: size: cpus is no number',
            'web: it is longer than 1 MiB',
        ];

        // Then - the line is told apart from its cause
        expect(subjects.map((subject) => unpreviewed({ ...textInvalid, subject }))).toStrictEqual([
            {
                beside: 'text',
                kind: 'refused',
                line: 3,
                said: 'Line 3 cannot be used: size: cpus is no number. Nothing was written.',
            },
            {
                beside: 'text',
                kind: 'refused',
                said: 'This text cannot be used: it is longer than 1 MiB. Nothing was written.',
            },
        ]);
    });

    test('a file that is no longer what was shown asks to read it again', () => {
        // Given - the two ways a writing is refused
        const [moved, taken] = [refusals.unmade.planMoved, refusals.unmade.exists];

        // Then - only the first asks for a new reading
        expect(unmade(moved)).toMatchObject({ kind: 'refused', stale: true });
        expect(unmade(taken)).toMatchObject({ beside: 'name', kind: 'refused' });
    });

    test('the sentences the window reads are those the engine says', () => {
        // Given - the code of the engine that says what a file comes to
        const said = ['internal/application/', 'internal/domain/']
            .map((folder) => new URL(folder, LIBRARY))
            .flatMap((folder) =>
                readdirSync(folder)
                    .filter((name) => name.endsWith('.ts'))
                    .map((name) => readFileSync(new URL(name, folder), 'utf8')),
            )
            .join('\n');

        // Then - it holds each title, each scope and each start of a sentence
        const read = [
            'Base: ',
            "'Image'",
            "'Size'",
            "'What it may ask of Spwn'",
            "'Protected from deletion'",
            "'Packs'",
            "'Plugins'",
            ', from ',
            "join('; ')",
            'it looks at the machines',
            'it also creates, changes and deletes them',
            'it also starts and stops them, and runs commands in them',
            'Add line ',
            'Not found: it ',
            'What it comes to cannot be known: ',
        ];
        expect(read.filter((one) => !said.includes(one))).toStrictEqual([]);
    });
});
