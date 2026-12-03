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

// value: every extension of the tree written in TypeScript, by its folder: the one whose `extension.ts` stands beside
// its `extension.yaml`.
const ported = readdirSync(extensions, { withFileTypes: true })
    .filter(
        (entry) => entry.isDirectory() && existsSync(join(extensions, entry.name, 'extension.ts')),
    )
    .map((entry) => entry.name)
    .toSorted();

// value: whether an extension holds its own manifest: a proof under its `specs/` that writes the manifest of its value
// and reads the `extension.yaml` beside it. The core never names an extension but the specimen (I-01), so each other
// one holds its own, and an extension written in TypeScript that holds none fails the test below.
function holdsItsOwn(name: string): boolean {
    const specs = join(extensions, name, 'specs');
    if (!existsSync(specs)) {
        return false;
    }
    return readdirSync(specs, { recursive: true, withFileTypes: true })
        .filter((entry) => entry.isFile() && entry.name.endsWith('.test.ts'))
        .map((entry) => readFileSync(join(entry.parentPath, entry.name), 'utf8'))
        .some((proof) => proof.includes('manifest(') && proof.includes("'extension.yaml'"));
}

// value: the manifest of the specimen with one plan of admin steps, which runs what it is given as root.
function planned(run: readonly string[]): string {
    return manifest({
        ...example(),
        admin: [{ does: [writes('remove', [...run]).asRoot()], name: 'tidy' }],
        grants: [runAsRoot],
    });
}

describe('manifest', () => {
    test('the specimen writes the extension.yaml beside it, byte for byte, and no other extension is left unheld', () => {
        // Given - every extension written in TypeScript, the specimen among them

        // When - the specimen's manifest is written, and each other one is looked for a proof that holds its own
        const unheld = ported.filter((name) => name !== 'example' && !holdsItsOwn(name));

        // Then - the specimen's is the file beside it, and every other holds its own
        expect([ported.includes('example'), manifest(example()), unheld]).toStrictEqual([
            true,
            readFileSync(written, 'utf8'),
            [],
        ]);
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
