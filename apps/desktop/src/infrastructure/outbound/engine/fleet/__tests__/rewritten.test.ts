import { readdirSync, readFileSync } from 'node:fs';
import { describe, expect, test } from 'vitest';

import refusals from '../refusals.generated.json' with { type: 'json' };
import { rewritingOf, unforetold, unwritten } from '../rewritten.ts';

const LIBRARY = new URL('../../../../../../../../packages/primitives/library/', import.meta.url);

// value: the code of the engine that says what a change does, all of it on one line.
const SAYS = ['internal/application/', 'internal/domain/']
    .map((folder) => new URL(folder, LIBRARY))
    .flatMap((folder) =>
        readdirSync(folder)
            .filter((name) => name.endsWith('.ts'))
            .map((name) => readFileSync(new URL(name, folder), 'utf8')),
    )
    .join('\n');

// value: where the engine puts the place of a line in its sentences.
const AT = '$'.concat('{at}');

describe('rewritten', () => {
    test('a planned change is its lines, the files and the machines it reaches, and nothing twice', () => {
        // Given - the steps of a plugin added where another was dropped
        const steps = [
            'Add line 7:   - @spwn/bun',
            'Drop line 9:   - @spwn/gh',
            'Change line 4: cpus: 2 becomes cpus: 4',
            'Machinefiles it touches: @yours/web-app, @yours/shop',
            'Machines that follow one, none changed until you apply: dev, lab',
        ];

        // When - they are read
        const read = rewritingOf(steps);

        // Then - each in its place, and no step is left over as a notice
        expect(read).toStrictEqual({
            files: ['@yours/web-app', '@yours/shop'],
            lines: [
                { is: '  - @spwn/bun', line: 7 },
                { line: 9, was: '  - @spwn/gh' },
                { is: 'cpus: 4', line: 4, was: 'cpus: 2' },
            ],
            machines: ['dev', 'lab'],
            notices: [],
        });
    });

    test('what cannot be read is said with its names, and a step nobody knows is never dropped', () => {
        // Given - a file nobody can read, and a step of a later engine
        const steps = [
            'Machinefiles it touches: none',
            'These files cannot be read, and may name it too: @lab/broken',
            'Warm the cache of the file',
        ];

        // Then - both stay on the page
        expect(rewritingOf(steps)?.notices).toStrictEqual([
            {
                names: ['@lab/broken'],
                said: 'These files cannot be read, and may use it too',
            },
            { names: [], said: 'Warm the cache of the file' },
        ]);
    });

    test('a file that reads so already has nothing to write', () => {
        // Given - the one step of a change that changes nothing
        const steps = ['Change nothing: @yours/web-app already reads so'];

        // Then - no change is offered
        expect(rewritingOf(steps)).toBeUndefined();
    });

    test('the sentences the window reads are those the engine says', () => {
        // Given - the start of each sentence read by its words
        const read = [
            `Add ${AT}: `,
            `Drop ${AT}: `,
            `Change ${AT}: `,
            'Change nothing: ',
            'Machinefiles it touches',
            'Machines that follow one, none changed until you apply',
            'The file no longer takes from its old parent',
            'The file still holds a fault, which this change does not repair',
            'These Machinefiles already hold a fault, so the change is not proved on them',
            'These build on a file nobody can read, and may reach it too',
            'These files cannot be read, and may name it too',
            'These machines may follow it too, nobody can read what they follow',
            'These sources cannot be read, and may name it too',
            'What the machine could ask of Spwn, and its protection, before this change cannot be known',
            'Nothing is uninstalled',
        ];

        // Then - the code of the engine holds every one
        expect(read.filter((one) => !SAYS.includes(one))).toStrictEqual([]);
    });

    test('a text somebody else wrote asks to read again, whichever code says it', () => {
        // Given - the two codes of a file that moved
        const codes = [refusals.changed, refusals.unwritten.meanwhile.code];
        const failures = codes.map((code) => ({ code, when: 'it moved' }));

        // Then - foretold or written, it is never a plain refusal
        expect(failures.map((one) => unforetold(one))).toStrictEqual([
            { kind: 'meanwhile' },
            { kind: 'meanwhile' },
        ]);
        expect(failures.map((one) => unwritten(one))).toMatchObject([
            { kind: 'refused', stale: true },
            { kind: 'refused', stale: true },
        ]);
    });

    test('every refusal of a change is said in words of the window, that nothing was written, and no command', () => {
        // Given - each refusal of the engine, with a cause that names a command
        const failures = Object.entries(refusals.unwritten)
            .filter(([name]) => !['meanwhile', 'notUndone'].includes(name))
            .map(([, one]) => ({
                ...one,
                subject: '@yours/web-app: run spwn library change --own',
            }));

        // When - each is read
        const said = failures.map((one) => {
            const read = unforetold(one);
            return read.kind === 'refused' ? read.said : read.kind;
        });

        // Then - none keeps the sentence of a terminal
        expect(said.filter((one) => !one.includes('Nothing was written.'))).toStrictEqual([]);
        expect(said.filter((one) => one.includes('--') || one.includes('spwn '))).toStrictEqual([]);
        expect(new Set(said).size).toBe(failures.length);
    });

    test.each([
        ['file beside it, web-app.yaml.kept-1.txt', ''],
        [
            'hidden file beside it, .spwn-1',
            ' To see the hidden one in Finder, press Command-Shift-Period.',
        ],
    ])('a change that leaves two texts says where, and how to reach them: the %s', (other, way) => {
        // Given - the refusal of the engine, which says what each name holds
        const cause = `web-app.yaml holds the change, and the ${other}, holds the text before it`;
        const failure = {
            ...refusals.unwritten.notUndone,
            subject: `@yours/web-app: ${cause}`,
        };

        // Then - the window says the same, with what to do, and never that nothing was written
        expect(unwritten(failure)).toStrictEqual({
            kind: 'refused',
            said: `The change was cut short, and two texts are left: ${cause}. Open both files and keep the text you want in the first.${way}`,
        });
    });

    test('a list a parent gives is offered to copy, with the file it comes from', () => {
        // Given - the refusal of a plugin added where the file has no list
        const failure = {
            ...refusals.unwritten.inherited,
            subject: '@yours/web-app takes its `plugins` from @yours/base: 3 of them',
        };

        // Then - the page can name both
        expect(unforetold(failure)).toStrictEqual({
            from: '@yours/base',
            kind: 'inherited',
            part: 'plugins',
        });
    });

    test('a refusal the window has no words for keeps the reason of the engine', () => {
        // Given - a code of a later engine
        const failure = { code: 'library.later', when: 'the moon is in the way' };

        // Then - it is not hidden behind a general sentence
        expect(unforetold(failure)).toMatchObject({
            kind: 'refused',
            said: expect.stringContaining('moon is in the way') as unknown,
        });
    });

    test('a line that holds the word that parts it is parted by its key, or said whole', () => {
        // Given - a sentence of the file with that word, one that could be parted twice, and a list item with no key
        const clear = 'Change line 2: summary: a becomes b becomes summary: c';
        const twice = 'Change line 2: summary: a becomes summary: b becomes summary: c';
        const item = 'Change line 9: - a becomes b becomes c';

        // When - they are read
        const read = rewritingOf([clear, twice, item]);

        // Then - no text is cut in the wrong place
        expect(read?.lines).toStrictEqual([
            { is: 'summary: c', line: 2, was: 'summary: a becomes b' },
        ]);
        expect(read?.notices.map(({ said }) => said)).toStrictEqual([twice, item]);
    });

    test('a piece that leaves a file is said to stay on the machines until their review', () => {
        // Given - the step of a plugin dropped
        const step =
            'Nothing is uninstalled from a machine: review its plan to remove what the file no longer names';

        // Then - its person knows where it is removed
        expect(rewritingOf([step])?.notices).toStrictEqual([
            {
                names: [],
                said: 'Nothing is uninstalled from a machine. When you review its changes, you choose what to remove.',
            },
        ]);
    });
});
