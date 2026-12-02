import { example } from '@spwn/extensions/example';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

import type { Extension } from '../../../extension/extension.ts';
import { api, homeFiles, runAsRoot, runOnMachine } from '../../../extension/extension.ts';
import { writes } from '../../../extension/vocabulary.ts';
import { manifest, status, validate } from '../host.ts';

const written = resolve(import.meta.dir, '../../../../extensions/example/extension.yaml');

describe('manifest', () => {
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
