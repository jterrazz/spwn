import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

import { unknown as unknownCall } from '../../kernel/call/call.ts';
import { wire } from '../../kernel/schema/schema.ts';
import { defineCall } from '../bind.ts';
import { onMachine } from '../command.ts';
import type { Extension } from '../extension.ts';
import { thisMac } from '../machine.ts';
import { writes, writesUnknown } from '../vocabulary.ts';
import type { Action, Declaration, Mode } from '../vocabulary.ts';

const zone = join(import.meta.dir, '..');
const files = readdirSync(zone)
    .filter((file) => file.endsWith('.ts'))
    .toSorted();

// value: the files the bricks of the kernel are not counted for: the face that gives the others again, the display face
// with its files, and the run of a step with its input.
const beside = new Set([
    'blocks.ts',
    'display.ts',
    'given.ts',
    'index.ts',
    'mark.generated.ts',
    'navigation.ts',
    'values.ts',
]);

const sources = files
    .filter((file) => !beside.has(file))
    .map((file) => readFileSync(join(zone, file), 'utf8'));
// value: the bricks of the kernel the API is written over.
const kernel = [
    'call',
    'channel',
    'configuration',
    'confirmation',
    'failure',
    'page',
    'schema',
    'secret',
    'step',
];

describe('extension', () => {
    test('the zone holds the files of the API, and no other', () => {
        // Given - the sources of the zone

        // Then - they are the ones the API is made of
        expect(files).toStrictEqual([
            'adapter.ts',
            'bind.ts',
            'blocks.ts',
            'closed.ts',
            'command.ts',
            'concepts.ts',
            'display.ts',
            'extension.ts',
            'filed.ts',
            'given.ts',
            'index.ts',
            'key.ts',
            'machine.ts',
            'mark.generated.ts',
            'navigation.ts',
            'page.ts',
            'scoped.ts',
            'strict.ts',
            'values.ts',
            'vocabulary.ts',
            'worded.ts',
        ]);
    });

    test('the API imports its bricks of the kernel, and itself', () => {
        // Given - every module the files of the API import or give again
        const reached = sources.flatMap((source) =>
            [...source.matchAll(/ from '(?<path>[^']+)';/gu)].map((one) => one.groups?.path ?? ''),
        );

        // Then - each is a file of the API, or of a brick of the kernel it is written over
        expect(
            reached.filter(
                (path) =>
                    !/^\.\/\w+\.ts$/u.test(path) &&
                    !kernel.some((brick) => path.startsWith(`../kernel/${brick}/`)),
            ),
        ).toStrictEqual([]);
    });

    test('an extension is one value, each field a concept of the core', () => {
        // Given - a call declared with its failure, and an extension that gives it with its command
        const failures: readonly Mode[] = [unknownCall];
        const asked: Action = { consequence: 'nothing is lost' };
        const declared = {
            answers: wire.text(),
            confirm: () => asked,
            errors: failures,
            example: 'example say hello',
            inputs: { words: { how: 'argument' } },
            mark: 'confirm',
            name: 'example.say',
            summary: 'Say words on a machine.',
        } as const satisfies Declaration<{ readonly words: { readonly how: 'argument' } }, string>;
        const extension: Extension = {
            calls: [
                defineCall({
                    declaration: declared,
                    run: async (_context, _machine, input) => input.words,
                    command: { on: onMachine, refuses: [] },
                }),
            ],
            name: 'example',
            summary: 'An extension that says words.',
        };

        // Then - the extension gives its call, which carries its command, named by the declaration alone
        expect([extension.calls?.length, extension.calls?.[0]?.command]).toStrictEqual([
            1,
            { call: 'example.say', on: onMachine, refuses: [] },
        ]);
    });

    test('the API gives the steps of the kernel, which say their writes or why they cannot', () => {
        // Given - a step of each kind, built through the API
        const said = writes('write the key', ['git', 'config'], '.gitconfig');
        const unknown = writesUnknown('run the script', ['bash'], 'a script');

        // Then - each says what the kernel's step says
        expect([said.files(), said.sound(), unknown.unknown(), thisMac]).toStrictEqual([
            ['.gitconfig'],
            undefined,
            ['a script', true],
            'This Mac',
        ]);
    });

    test('no file of the two faces names the Agent or the OS space, which beta 1.0 leaves out', () => {
        // Given - every file of the zone, each read whole
        const named = files.flatMap((file) =>
            /\b(?:agents?|os)\b/iu.test(readFileSync(join(zone, file), 'utf8')) ? [file] : [],
        );

        // Then - none says either word
        expect(named).toStrictEqual([]);
    });
});
