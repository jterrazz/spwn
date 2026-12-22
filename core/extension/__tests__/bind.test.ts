import { planning } from '../../kernel/call/call.ts';
import { background } from '../../kernel/confirmation/context.ts';
import { wire } from '../../kernel/schema/schema.ts';
import {
    configurationOf,
    defineCall,
    defineConfiguration,
    defineKind,
    entriesOf,
    historyOf,
    remember,
} from '../bind.ts';
import { defineKey, phaseImage } from '../key.ts';
import type { Key } from '../key.ts';
import { writes } from '../vocabulary.ts';
import type { Step } from '../vocabulary.ts';
import { machineOf } from './__setup__/machine.ts';

const wanted = wire.document('', {
    count: wire.number(),
    name: wire.text(),
    packages: wire.list(wire.text()),
    pinned: wire.sometimes(wire.bool()),
});

function said(steps: readonly Step[] | undefined): readonly string[] {
    return (steps ?? []).map((one) => one.does());
}

// value: the words a promise is refused with, or none when it is answered.
async function refusalOf(promise: Promise<unknown> | undefined): Promise<string> {
    try {
        await promise;
        return '';
    } catch (error) {
        return error instanceof Error ? error.message : String(error);
    }
}

async function planned(key: Key, raw: string): Promise<readonly string[]> {
    const steps = await key.plan?.(background(), machineOf(), raw);
    return said(steps);
}

const word = async () => await Promise.resolve({ said: 'word' });
const nothing = async () => await Promise.resolve({ steps: [], writes: [] });

describe('bind', () => {
    test('a wanted document that is not the key own is refused before the plan is asked', async () => {
        // Given - a key whose plan counts what it is asked
        let asked = 0;
        const key = defineKey({
            name: 'packages',
            wanted,
            plan: async (_context, _machine, document) => {
                asked += 1;
                return document.packages.map((one) => writes(`install ${one}`, ['apt', one]));
            },
        });

        // When - a document of the key is planned, one key read in any case, then one of another kind
        const steps = await planned(key, '{"Packages":["git","jq"],"name":"x"}');
        const refused = await refusalOf(planned(key, '{"count":"two"}'));
        const accepted = ['{"name":"x","count":2}', '{"name":"x","colour":"red"}', ''].map(
            (raw) => key.accepts?.(raw)?.message,
        );

        // Then - it is planned, and one with a key the document does not hold, or a value of another kind, never is
        expect(steps).toStrictEqual(['install git', 'install jq']);
        expect(accepted).toStrictEqual([undefined, 'json: unknown field "colour"', 'EOF']);
        expect(refused).toBe('json: count holds a text, not a number');
        expect(asked).toBe(1);
    });

    test('a document read by its declaration holds every key it declares, an absent one empty', async () => {
        // Given - a key that answers what it read
        let read: unknown;
        const key = defineKey({
            name: 'packages',
            wanted,
            plan: async (_context, _machine, document) => {
                read = document;
                return [];
            },
        });

        // When - it plans a document that gives one key, and leaves one that may be left out null
        await key.plan?.(background(), machineOf(), '{"name":"x","pinned":null}');

        // Then - the keys it does not give are empty, and the one that may be left out is absent
        expect(read).toStrictEqual({ count: 0, name: 'x', packages: [] });
    });

    test('a key planned in another part of a machine life, and after other keys, is a new key', () => {
        // Given - a key, and the same key defined in the image and after two others
        const key = defineKey({ name: 'packages', wanted, plan: async () => [] });
        const moved = defineKey({
            after: ['users', 'files'],
            name: 'packages',
            phase: phaseImage,
            plan: async () => [],
            wanted,
        });

        // Then - the new key says both, and the first is as it was
        expect([moved.name, moved.phase, moved.waits]).toStrictEqual([
            'packages',
            'image',
            ['users', 'files'],
        ]);
        expect([key.phase, key.waits]).toStrictEqual([undefined, []]);
    });

    test('a key that removes reads the items of a document and keeps its removal', async () => {
        // Given - a key that removes its packages
        const key = defineKey({
            name: 'packages',
            wanted,
            plan: async () => [],
            items: (document) => document.packages,
            remove: async (_context, _machine, items) =>
                items.map((item) => ({ item, steps: [writes(`remove ${item}`, ['apt', item])] })),
        });

        // When - it is asked to take back a package
        const removals = await key.remove?.(background(), machineOf(), ['git']);

        // Then - the items are read from a document, and a document not the key own is refused
        expect(key.items?.('{"packages":["git"]}')).toStrictEqual(['git']);
        expect(() => key.items?.('{"package":["git"]}')).toThrow('json: unknown field "package"');
        expect(removals?.map((one) => one.item)).toStrictEqual(['git']);
    });

    test('a prepared key hands its owner no document when the file no longer holds the key', async () => {
        // Given - a key that prepares one step per package, and keeps what it was handed
        const handed: unknown[] = [];
        const key = defineKey({
            name: 'packages',
            wanted,
            prepare: async (_context, _machine, document, gone) => {
                handed.push([document, gone]);
                const steps = (document?.packages ?? []).map((one) =>
                    writes(`add ${one}`, ['add']),
                );
                return { removes: [], steps };
            },
            items: (document) => document.packages,
        });

        // When - it is planned with a document, then prepared with none
        const steps = await planned(key, '{"packages":["git"]}');
        await key.prepare?.(background(), machineOf(), 'null', ['jq']);
        await key.prepare?.(background(), machineOf(), '', []);

        // Then - the plan is the steps prepared for the document alone, and no document is handed as none
        expect(steps).toStrictEqual(['add git']);
        expect(handed).toStrictEqual([
            [{ count: 0, name: '', packages: ['git'] }, []],
            [undefined, ['jq']],
            [undefined, []],
        ]);
        expect([key.items?.('null'), key.items?.('{"packages":["a"]}')]).toStrictEqual([[], ['a']]);
        expect(key.accepts?.('{"packages":1}')?.message).toBe(
            'json: packages holds a number, not a list',
        );
    });

    test('a kind accepts the documents of its declaration alone', () => {
        // Given - a kind
        const kind = defineKind({ name: 'recipe', document: wanted, shipped: new Map() });

        // Then - its own document is accepted, another refused
        expect([kind.name, kind.accepts('{"name":"x"}')]).toStrictEqual(['recipe', undefined]);
        expect(kind.accepts('[]')?.message).toBe('json: the document holds a list, not a document');
    });

    test('the entries of a kind are read by its declaration, one that is not named by its entry', async () => {
        // Given - a machine with two entries of a kind, the second not one of it
        const entries = [
            { document: '{"name":"one"}', name: 'one' },
            { document: '{"names":"two"}', name: 'two' },
        ];
        const machine = machineOf({ entries: new Map([['recipe', entries]]) });

        // When - the entries are read, and those of a machine with none
        const refused = await refusalOf(entriesOf(wanted, background(), machine, 'recipe'));
        const none = await entriesOf(wanted, background(), machineOf(), 'recipe');

        // Then - the whole read is refused, naming the entry, and a kind with no entry reads none
        expect(refused).toBe('two: json: unknown field "names"');
        expect(none).toStrictEqual([]);
    });

    test('a document is remembered in the shape its history is read back in', async () => {
        // Given - a machine, and a document remembered in a history
        const machine = machineOf();
        await remember(background(), machine, 'runs', { count: 2, name: 'a<b', packages: ['git'] });

        // When - a document of another shape is remembered after it
        const kept = await machine.history(background(), 'runs');
        const read = await historyOf(wanted, background(), machine, 'runs');
        await remember(background(), machine, 'runs', { other: true });
        const refused = await refusalOf(historyOf(wanted, background(), machine, 'runs'));

        // Then - the first is written as Go writes it and read back whole, the second refuses the history
        expect(kept).toStrictEqual([String.raw`{"count":2,"name":"a\u003cb","packages":["git"]}`]);
        expect(read).toStrictEqual([{ count: 2, name: 'a<b', packages: ['git'] }]);
        expect(refused).toBe('runs: json: unknown field "other"');
    });

    test('a section declared by its shape is named after no unit, and read back in that shape', () => {
        // Given - the section an extension declares
        const section = defineConfiguration({
            fields: {
                every: { help: 'How often it runs, in minutes.', json: 'every', kind: 'number' },
            },
            summary: 'How the extension runs.',
        });
        const machine = machineOf({ configuration: new Map([['every', '15']]) });

        // Then - it is named by the core, and the machine's values are read in its shape
        expect([section.name, section.summary]).toStrictEqual(['', 'How the extension runs.']);
        expect(configurationOf(section, machine)).toStrictEqual({ every: 15 });
    });

    test('a handler reads a document and the machine it is called for', async () => {
        // Given - a call bound for two machines
        const call = defineCall({
            declaration: {
                answers: wire.document('', { machine: wire.text(), said: wire.text() }),
                errors: [],
                example: 'example say hello',
                inputs: { words: { how: 'argument' } },
                mark: 'reads',
                name: 'example.say',
                summary: 'Say words on a machine.',
            },
            run: async (_context, machine, input) => ({
                machine: machine.name(),
                said: input.words,
            }),
        });

        // When - each machine's handler is asked the same words
        const dev = await call(machineOf({ name: 'dev' })).invoke(background(), '{"words":"hi"}');
        const ci = await call(machineOf({ name: 'ci' })).invoke(background(), '{"words":"hi"}');

        // Then - each answers for its own machine
        expect([dev, ci]).toStrictEqual([
            { machine: 'dev', said: 'hi' },
            { machine: 'ci', said: 'hi' },
        ]);
    });

    test('a call marked plans answers its plan for the machine it is called for, and runs nothing', async () => {
        // Given - a call bound with its plan
        const ran: string[] = [];
        const declaration = {
            answers: wire.document('', { said: wire.text() }),
            confirm: () => ({ consequence: 'the words' }),
            errors: [],
            example: 'example drop hello',
            inputs: { words: { how: 'argument' } },
            mark: 'plans',
            name: 'example.drop',
            summary: 'Drop words on a machine.',
        } as const;
        const call = defineCall({
            declaration,
            plan: async (_context, machine, input) =>
                await Promise.resolve({
                    steps: [`Drop ${input.words} on ${machine.name()}`],
                    writes: ['words'],
                }),
            run: async (_context, _machine, input) => {
                ran.push(input.words);
                return await Promise.resolve({ said: input.words });
            },
        });
        const dev = call(machineOf({ name: 'dev' }));

        // When - it is asked for its plan, with no word given
        const plan = await dev.invoke(planning(background()), '{"words":"hi"}');

        // Then - it says what it would do, and did none of it
        expect([plan, ran, dev.meta().plans]).toStrictEqual([
            { steps: ['Drop hi on dev'], writes: ['words'] },
            [],
            true,
        ]);
    });

    test('a mark and a plan that do not go together are refused when the call is bound', () => {
        // Given - a call marked plans with no plan, and one that reads with a plan
        const declaration = {
            answers: wire.document('', { said: wire.text() }),
            errors: [],
            example: 'example say',
            inputs: {},
            name: 'example.say',
            summary: 'Say a word.',
        } as const;
        // @ts-expect-error -- a call marked as planned is defined with its plan
        const bare = defineCall({ declaration: { ...declaration, mark: 'plans' }, run: word });
        const read = defineCall({
            declaration: { ...declaration, mark: 'reads' },
            // @ts-expect-error -- a plan is given to a call marked as planned, never to a read
            plan: nothing,
            run: word,
        });

        // Then - each is refused, saying which of the two is missing
        expect(() => bare(machineOf({}))).toThrow('is marked plans, and is bound with no plan');
        expect(() => read(machineOf({}))).toThrow('is bound with a plan, and is not marked plans');
    });
});
