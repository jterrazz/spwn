import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

import { unknown as unknownCall } from '../../kernel/call/call.ts';
import { wire } from '../../kernel/schema/schema.ts';
import { bind } from '../bind.ts';
import { onMachine } from '../command.ts';
import { api } from '../extension.ts';
import type { Extension } from '../extension.ts';
import { Released, thisMac } from '../machine.ts';
import { writes, writesUnknown } from '../vocabulary.ts';
import type { Action, Declaration, Mode } from '../vocabulary.ts';
import { camel, declarations, imported, ported } from './__setup__/surface.ts';
import { mismatches } from './__setup__/types.ts';

const zone = join(import.meta.dir, '..');
const files = readdirSync(zone)
    .filter((file) => file.endsWith('.ts'))
    .toSorted();
const sources = files.map((file) => readFileSync(join(zone, file), 'utf8'));
const go = declarations(readFileSync(join(zone, 'api.txt'), 'utf8'));
const port = sources.flatMap((source) => ported(source));

// value: the modules of the API, each loaded whole, so that every value it exports is read; `strict.ts` aside, the
// reader `bind.go` keeps to itself, which no extension is handed.
async function values(): Promise<Readonly<Record<string, unknown>>> {
    return {
        ...(await import('../bind.ts')),
        ...(await import('../command.ts')),
        ...(await import('../concepts.ts')),
        ...(await import('../extension.ts')),
        ...(await import('../key.ts')),
        ...(await import('../machine.ts')),
        ...(await import('../page.ts')),
        ...(await import('../scoped.ts')),
        ...(await import('../vocabulary.ts')),
    };
}

// value: the bricks of the kernel the Go of the API imports (`__legacy__/go/core/extension/*.go`), `schema`, whose
// `Wired` is the declared value a document is read by where Go reads a type parameter (PLAN-TS section 2.5), and
// `channel`, whose scan of a document keeps its keys in order, a key written twice and every number as it is written,
// which `encoding/json` reads in the types of a Go struct and the port reads in the shape of a declaration.
const kernel = [
    'call',
    'channel',
    'configuration',
    'confirmation',
    'failure',
    'page',
    'schema',
    'step',
];

function text(...points: readonly number[]): string {
    return String.fromCodePoint(...points);
}

describe('extension', () => {
    test('the port says the number of the API its api.txt says, and loads every file of the zone', () => {
        // Given - the number api.txt is written with
        const number = go.find((one) => one.name === 'API');

        // Then - the port says the same, 31, and the files loaded are the zone's
        expect([number?.kind === 'value' ? number.literal : undefined, api]).toStrictEqual([
            31, 31,
        ]);
        expect(files).toStrictEqual([
            'bind.ts',
            'command.ts',
            'concepts.ts',
            'extension.ts',
            'key.ts',
            'machine.ts',
            'page.ts',
            'scoped.ts',
            'strict.ts',
            'vocabulary.ts',
        ]);
    });

    test('every value of api.txt is a value of the port by its name in camelCase, with its literal, and only those', async () => {
        // Given - the constants, functions and variables api.txt lists, and every value the port exports
        const wanted = go.flatMap((one) => (one.kind === 'value' ? [one] : []));
        const given = await values();
        const classes = new Set(port.filter((one) => one.runs).map((one) => one.name));

        // Then - each is exported under its name in camelCase, holding the literal it is written with
        expect(wanted.map((one) => [one.name, given[camel(one.name)] !== undefined])).toStrictEqual(
            wanted.map((one) => [one.name, true]),
        );
        expect(
            wanted.flatMap((one) => (one.literal === undefined ? [] : [given[camel(one.name)]])),
        ).toStrictEqual(wanted.flatMap((one) => (one.literal === undefined ? [] : [one.literal])));

        // Then - the port exports no other value, a type api.txt lists that the port writes as a class aside
        const listed = new Set(wanted.map((one) => camel(one.name)));
        expect(
            Object.keys(given).filter((name) => !listed.has(name) && !classes.has(name)),
        ).toStrictEqual([]);
    });

    test('every type of api.txt is a type of the port by its own name, with the fields of its struct, and only those', () => {
        // Given - the types api.txt lists, and the ones the port exports
        const wanted = go.flatMap((one) => (one.kind === 'type' ? [one] : []));
        const opened = wanted.filter((one) => one.members.length > 0);

        // Then - the two lists of names are one
        expect(port.map((one) => one.name).toSorted()).toStrictEqual(
            wanted.map((one) => one.name).toSorted(),
        );

        // Then - each struct and interface has its fields and methods in the port, by their names in camelCase
        const fieldsOf = (name: string): readonly string[] =>
            [...(port.find((one) => one.name === name)?.members ?? [])].toSorted();
        expect(opened.map((one) => [one.name, fieldsOf(one.name)])).toStrictEqual(
            opened.map((one) => [one.name, one.members.map(camel).toSorted()]),
        );

        // Then - each field has the type its Go field has, as the map of types says, and a pointer may be left out
        expect(mismatches(go, port, sources)).toStrictEqual([]);
    });

    test('the API imports the bricks of the kernel the Go imports, and itself', () => {
        // Given - every module the files of the API import or give again
        const reached = sources.flatMap((source) => imported(source));

        // Then - each is a file of the API, or of a brick of the kernel the Go imports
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
            calls: [bind(declared, async (_context, _machine, input) => input.words)],
            commands: [{ call: declared.name, on: onMachine, refuses: [] }],
            name: 'example',
            summary: 'An extension that says words.',
        };

        // Then - the extension gives its call and the command of that call
        expect([extension.calls?.length, extension.commands?.[0]?.call]).toStrictEqual([
            1,
            'example.say',
        ]);
    });

    test('a job is the released Spwn own when its label opens with an opening it owns, in any case', () => {
        // Given - what the released Spwn holds on a machine
        const released = new Released({ labels: ['sh.spwn.', 'Com.Spwn.Engine'], tailnet: true });
        const labels = [
            'sh.spwn.agent',
            'SH.SPWN.vm',
            'com.spwn.engine.x',
            'sh.spwnnext.a',
            'spwn',
        ];

        // Then - a label that opens with one of its openings is its, whatever the case of either
        expect(labels.map((label) => released.owns(label))).toStrictEqual([
            true,
            true,
            true,
            false,
            false,
        ]);
        expect([released.tailnet, new Released().owns('sh.spwn.agent')]).toStrictEqual([
            true,
            false,
        ]);
    });

    test('a label is lowered one character at a time, as Go lowers it, whatever follows the character', () => {
        // Given - labels JavaScript lowers otherwise than strings.ToLower (go 1.27.3): a dotted I, a final sigma, Kelvin
        const cases: readonly (readonly [string, string])[] = [
            [text(0x1_30, 0x78), 'ix'],
            [text(0x3_91, 0x3_a3), text(0x3_b1, 0x3_c3)],
            [text(0x21_2a, 0x2e, 0x6a, 0x6f, 0x62), 'k.'],
            [text(0x1e_9e), text(0xdf)],
            [text(0x49, 0x3_07, 0x78), 'ix'],
        ];

        // Then - the first four are the openings' own, and the last is not
        expect(
            cases.map(([label, opening]) => new Released({ labels: [opening] }).owns(label)),
        ).toStrictEqual([true, true, true, true, false]);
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
});
