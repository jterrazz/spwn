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
import { mismatches } from './__setup__/mismatches.ts';
import { camel, declarations, imported, ported, renamesOf } from './__setup__/surface.ts';

const zone = join(import.meta.dir, '..');
const files = readdirSync(zone)
    .filter((file) => file.endsWith('.ts'))
    .toSorted();

// value: the files that are no port of the Go's `core/extension`: the face that gives the others again, and the display
// face with its three files, the TypeScript package the Go held beside it (PLAN-TS 2.5); and the run of a step with its input.
const beside = new Set([
    'blocks.ts',
    'display.ts',
    'given.ts',
    'index.ts',
    'mark.generated.ts',
    'navigation.ts',
    'values.ts',
]);

// value: the names of api.txt that left the API: the four of the Agent and OS spaces (dropped by
// beta 1.0) and `API`, its number, since a build is told from another by the mark of its surface and
// nothing carries a number; and the values the face gives beyond the Go's: the makers of the page vocabulary, which Go wrote as struct
// literals; `wire` and `Mode`, the declared values a document and a failure are made with; `strict`, the reader of a
// document by its declared value (design/API.md changes 1 and 3); `defineExtension`, the one entry a program lists,
// which Go wrote as a struct literal (design/API.md section 3); `isWithheld`, whether nobody is there to say yes; and
// `noted`, the sentence an act adds to its journal line.
const dropped = new Set(['API', 'AgentSpace', 'OSSpace', 'OnAgent', 'OnProject']);
const beyond = new Set([
    'amount',
    'ask',
    'asks',
    'badge',
    'brief',
    'briefs',
    'browser',
    'card',
    'cards',
    'chip',
    'choice',
    'choosing',
    'code',
    'defineExtension',
    'document',
    'duration',
    'fact',
    'facts',
    'field',
    'figure',
    'form',
    'glyphs',
    'held',
    'noted',
    'instant',
    'isWithheld',
    'item',
    'list',
    'measured',
    'meter',
    'Mode',
    'named',
    'notice',
    'open',
    'option',
    'panel',
    'pick',
    'pressed',
    'quantity',
    'rest',
    'said',
    'screen',
    'series',
    'setting',
    'share',
    'keepRunning',
    'shares',
    'sketch',
    'sought',
    'spark',
    'split',
    'stage',
    'stamp',
    'stepped',
    'steps',
    'strict',
    'swatches',
    'switcher',
    'table',
    'text',
    'tile',
    'tiles',
    'trend',
    'twig',
    'waits',
    'wire',
    'word',
    'words',
    'written',
    'changed',
    'marked',
    'unchanged',
    'mountedIn',
    'mounts',
    'mountsUnread',
]);
// value: the fields a type of the port gives beyond its Go struct: `Page.emptyWhen`, the refusals of its call a page
// reads as its empty state (plan amendment 143 (a)); `Extension.adapters`, the parts
// that vary by system or by role, `Extension.leaves`, what a switch turned off lets go, `Job.every`, `Job.acts`, and
// `Machine.facts`, what a machine says it is (plan amendment 159, `design/EXTENSION-ADAPTERS.md`); `Machine.address`,
// where This Mac's hypervisor runs a machine of its fleet (plan amendments 159 and 170); `Machine.now`, the
// engine's clock, which dates a reading; `Machine.runGiven`, a command handed a secret on its input, never in its words; `Machine.mark`,
// how a digest names that input; `Prepared.notices`, what a key's plan says with no step (the
// setup-architecture college's answers, SETUP-L2); `Key.notices` and `Key.left`, what a key whose steps the core runs
// says beside them, and what a step says it left; `Machine.fileNaming`, the file that decides a switch, which a plan
// reads and `turn` alone answered; `Machine.turnedHere`, whether a machine has a switch of its own, which a plan reads to
// name the one `turn` would write; `Machine.upheld`, how the engine keeps a machine running; `History.owes`, what a
// fresh start must not forget; `Home.identity`, what tells a folder from another put at its name, and
// `Home.fetched`, the images fetched for the machines of this Mac that nothing uses; and
// `Ran.bytes`, what a command printed that is no text.
const fieldsBeyond: ReadonlyMap<string, readonly string[]> = new Map([
    ['Page', ['emptyWhen']],
    ['Extension', ['adapters', 'leaves']],
    ['History', ['owes']],
    ['Job', ['acts', 'every']],
    ['Home', ['fetched', 'identity']],
    ['Key', ['left', 'notices']],
    [
        'Machine',
        [
            'address',
            'facts',
            'fileNaming',
            'installedEach',
            'mark',
            'now',
            'readEach',
            'runGiven',
            'turnedHere',
            'upheld',
        ],
    ],
    ['Prepared', ['notices']],
    ['Ran', ['bytes']],
]);
// value: the types the port gives beyond the Go's (plan amendment 159): what a machine says it
// is and its role, and an adapted part, its adapters and where each is placed; and `Sight`, what a call says of what it
// is about when it asks for its word, its mark among it; `Chosen`, a history read in part; and `Fetched`, an image fetched
// for a machine that nothing uses any more.
const typesBeyond = new Set([
    'Adapted',
    'Adapter',
    'Adapting',
    'Chosen',
    'Fetched',
    'On',
    'Role',
    'Sight',
    'Traits',
    'Upheld',
]);
const sources = files
    .filter((file) => !beside.has(file))
    .map((file) => readFileSync(join(zone, file), 'utf8'));
// value: the surface the Go wrote, frozen where the port keeps the Go's lists, and the names the port gives its values
// by in place of the Go's in camelCase, written in `renamed.txt` alone. `Mode` is the Go's type alias, given by the face
// as the class it is in the kernel, so among the values.
const lists = join(zone, '../../specs/port/api');
const go = declarations(readFileSync(join(lists, 'extension.txt'), 'utf8')).filter(
    (one) => !dropped.has(one.name) && !(one.kind === 'type' && one.name === 'Mode'),
);
const renamed = renamesOf(readFileSync(join(lists, 'renamed.txt'), 'utf8'));
const portName = (name: string): string => renamed.get(name) ?? camel(name);
// value: the type the face names beyond the Go's: `Context`, which every function of a concept is handed, and which Go
// took from its standard library.
const port = sources
    .flatMap((source) => ported(source))
    .filter((one) => one.name !== 'Context' && !typesBeyond.has(one.name));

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
// which `encoding/json` reads in the types of a Go struct and the port reads in the shape of a declaration; and `secret`,
// the input a command is handed.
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
    test('the port carries no number of the API, and loads every file of the zone', async () => {
        // Given - the number the Go's api.txt is written with, and every value the port exports
        const number = go.find((one) => one.name === 'API');
        const given = await values();

        // Then - the Go's number is among the names that left, no value of the port is it, and the files are the zone's
        expect([number, 'api' in given, 'API' in given]).toStrictEqual([undefined, false, false]);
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
        ]);
    });

    test('every value of api.txt is a value of the port by its name in camelCase, with its literal, and only those', async () => {
        // Given - the constants, functions and variables api.txt lists, and every value the port exports
        const wanted = go.flatMap((one) => (one.kind === 'value' ? [one] : []));
        const given = await values();
        const classes = new Set(port.filter((one) => one.runs).map((one) => one.name));

        // Then - each is exported under its name in camelCase or the one renamed.txt gives it, holding its literal
        expect(
            wanted.map((one) => [one.name, given[portName(one.name)] !== undefined]),
        ).toStrictEqual(wanted.map((one) => [one.name, true]));
        expect(
            wanted.flatMap((one) => (one.literal === undefined ? [] : [given[portName(one.name)]])),
        ).toStrictEqual(wanted.flatMap((one) => (one.literal === undefined ? [] : [one.literal])));

        // Then - the port exports no other value, the classes of api.txt and the values given beyond the Go's aside
        const listed = new Set(wanted.map((one) => portName(one.name)));
        expect(
            Object.keys(given).filter(
                (name) => !listed.has(name) && !classes.has(name) && !beyond.has(name),
            ),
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
            [...(port.find((one) => one.name === name)?.members ?? [])]
                .filter((member) => !(fieldsBeyond.get(name) ?? []).includes(member))
                .toSorted();
        expect(opened.map((one) => [one.name, fieldsOf(one.name)])).toStrictEqual(
            opened.map((one) => [
                one.name,
                [...one.members.map(camel), ...(one.name === 'Ran' ? ['errors'] : [])].toSorted(),
            ]),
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
