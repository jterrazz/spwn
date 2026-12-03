import { example } from '@spwn/extensions/example';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';

import { defineCall } from '../../../extension/bind.ts';
import type { Extension } from '../../../extension/extension.ts';
import { api, homeFiles, runAsRoot, runOnMachine } from '../../../extension/extension.ts';
import { writes } from '../../../extension/vocabulary.ts';
import { wire } from '../../../kernel/schema/schema.ts';
import { manifest, status, validate } from '../host.ts';

const extensions = resolve(import.meta.dir, '../../../../extensions');

const written = join(extensions, 'example', 'extension.yaml');

// value: every extension of the tree written in TypeScript that the core may import, by its folder: the one whose
// `extension.ts` stands beside its `extension.yaml`. A product extension holds its own manifest by its own proof, in
// `specs/<name>/conformance/`, since the core imports no extension but the specimen (I-01).
const ported = readdirSync(extensions, { withFileTypes: true })
    .filter(
        (entry) =>
            entry.isDirectory() &&
            existsSync(join(extensions, entry.name, 'extension.ts')) &&
            !existsSync(join(extensions, entry.name, 'specs', entry.name, 'conformance')),
    )
    .map((entry) => entry.name)
    .toSorted();

// value: the value of each extension written in TypeScript, by its folder, imported by its name: an extension whose
// folder holds an `extension.ts` and is not listed here fails the test below, so none is left unheld.
const values: Readonly<Record<string, () => Extension>> = { example };

// value: the manifest of the specimen with one plan of admin steps, which runs what it is given as root.
function planned(run: readonly string[]): string {
    return manifest({
        ...example(),
        admin: [{ does: [writes('remove', [...run]).asRoot()], name: 'tidy' }],
        grants: [runAsRoot],
    });
}

describe('manifest', () => {
    test('every extension of the tree writes the extension.yaml beside it, byte for byte, and none is left out', () => {
        // Given - every extension written in TypeScript, and its value

        // Then - each is listed by its name, and its manifest is the file beside it
        expect(Object.keys(values).toSorted()).toStrictEqual(ported);
        expect(ported.map((name) => [name, manifest(values[name]?.() ?? example())])).toStrictEqual(
            ported.map((name) => [
                name,
                readFileSync(join(extensions, name, 'extension.yaml'), 'utf8'),
            ]),
        );
    });

    test('a call whose declaration says it is far is far in the manifest, whatever its command says', () => {
        // Given - the specimen with a call declared far, whose command says nothing of it
        const declared = {
            answers: wire.text(),
            errors: [],
            example: 'example near dev',
            far: true,
            inputs: {},
            mark: 'reads',
            name: 'example.near',
            summary: 'Read a word near.',
        } as const;
        const e: Extension = {
            ...example(),
            calls: [
                defineCall({
                    declaration: declared,
                    run: async () => await Promise.resolve('near'),
                    command: { on: 'machine', refuses: [] },
                }),
            ],
        };

        // Then - its command is written far
        expect(manifest(e)).toContain(
            '    - call: example.near\n      on: machine\n      far: true\n',
        );
    });

    test('a word of a step that a shell would split or join is written quoted, so two runs are told apart', () => {
        // Given - three plans whose runs differ only by where a word ends
        const runs = [planned(['rm', 'a b']), planned(['rm', 'a', 'b']), planned(['rm', ''])];

        // Then - one word with a space, two words, and an empty word are each written their own way
        expect(runs[0]).toContain(`'remove: rm "a b"'`);
        expect(runs[1]).toContain(`'remove: rm a b'`);
        expect(runs[2]).toContain(`'remove: rm ""'`);
    });

    test('the specimen is held, and its manifest is the one the oracle wrote for it, byte for byte', () => {
        // Given - the specimen the proofs of the host run on
        const e = example();

        // Then - the core holds it, it is living, and it writes the manifest Go wrote
        expect(validate(e)).toBeUndefined();
        expect(status(e)).toBe('living');
        expect(manifest(e)).toBe(readFileSync(written, 'utf8'));
    });

    test('an extension that is an outline writes the names of what it will give, as manifest.go writes them', () => {
        // Given - an outline of every list, with quotes in the words that are quoted
        const e: Extension = {
            grants: [runOnMachine],
            name: 'later',
            outline: {
                awaits: ["the owner's word"],
                calls: ['later.read'],
                checks: ['ready'],
                configuration: ['mode'],
                keys: ['later'],
                kinds: ['note'],
                pages: [{ icon: 'plug', id: 'later', order: 3, title: "Later's" }],
            },
            space: 'machine',
            summary: "It's to come.",
        };

        // Then - it is an outline, and its manifest lists each name in the order Go writes them
        expect(status(e)).toBe('outline');
        expect(manifest(e)).toBe(
            [
                'extension: later',
                "summary: 'It''s to come.'",
                `api: ${String(api)}`,
                'status: outline',
                'space: machine',
                'grants:',
                '    - run-on-machine',
                'kinds:',
                '    - note',
                'calls:',
                '    - later.read',
                'keys:',
                '    - later',
                'pages:',
                '    - id: later',
                "      title: 'Later''s'",
                '      icon: plug',
                '      order: 3',
                'checks:',
                '    - ready',
                'configuration:',
                '    - mode',
                'awaits:',
                "    - 'the owner''s word'",
                '',
            ].join('\n'),
        );
    });

    test("an extension's reach is written whole, so a widening is a line of its manifest the owner reads", () => {
        // Given - the specimen granted root and the home, with one plan of admin steps, one folder and a far command
        const e: Extension = {
            ...example(),
            admin: [
                {
                    does: [writes('warm the cache', ['warm', '--all']).asRoot()],
                    name: 'warm',
                    undo: [writes('cool the cache', ['cool']).asRoot()],
                },
            ],
            commands: [{ call: 'example.read', far: true, on: 'machine', refuses: [] }],
            grants: [runOnMachine, runAsRoot, homeFiles],
            home: ['.cache/example'],
        };

        // Then - its grants, each plan with the words and the run of each step, its folders and the far command are said
        expect(manifest(e).split('\n').slice(5, 24)).toStrictEqual([
            'grants:',
            '    - run-on-machine',
            '    - run-as-root',
            '    - home-files',
            'admin:',
            '    - plan: warm',
            '      does:',
            "          - 'warm the cache: warm --all'",
            '      undo:',
            "          - 'cool the cache: cool'",
            'home:',
            '    - .cache/example',
            'kinds:',
            '    - greeting',
            'calls:',
            '    - example.read',
            'commands:',
            '    - call: example.read',
            '      on: machine',
        ]);
        expect(manifest(e)).toContain('      on: machine\n      far: true\n      refuses: []\n');
    });
});
