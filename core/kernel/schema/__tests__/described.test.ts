import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { describe as described, shapeDocument, wire, wireShape } from '../schema.ts';
import type { Holding, Wired } from '../schema.ts';

const called = wire.document('Call', {
    answers: shapeDocument,
    confirms: wire.bool(),
    fails: wire.list(wire.text()),
    name: wire.text(),
    reads: shapeDocument,
    watches: wire.bool(),
});
const branch: Wired<unknown> = wire.document('branch', {
    children: wire.list(wire.lazy(() => branch)),
    name: wire.text(),
});

const failure = wire.document('Failure', { code: wire.text(), says: wire.text() });
const strings = wire.list(wire.text());
const tones = wire.words('low', 'high');
const counts = wire.list(wire.number());
const bell = wire.document('bell', { loud: wire.number(), times: wire.sometimes(counts) });
const lamp = wire.document('lamp', { lit: wire.bool() });
const shown = wire.list(wire.variants('kind', { bell, lamp }));

// value: the documents of the oracle's link and a specimen of every form, declared as values: what the oracle's
// describer read of their Go types is `__fixtures__/described.json`, written by `specs/port/schema-fuzz/driver -describe`.
const documents: Readonly<Record<string, Wired<unknown>>> = {
    'specimen.answer': wire.document('Answer', {
        document: wire.sometimes(wire.any()),
        failure: wire.sometimes(failure),
    }),
    'specimen.challenge': wire.document('Challenge', { challenge: wire.bytes() }),
    'specimen.describe': wire.document('Describe', { channel: wire.text() }),
    'specimen.described': wire.document('Description', {
        calls: wire.list(called),
        channel: wire.text(),
        guard: wire.bool(),
        needs: wire.list(wire.text()),
    }),
    'specimen.frame': wire.document('Frame', {
        call: wire.text(),
        challenge: wire.bytes(),
        count: wire.number(),
        input: wire.any(),
    }),
    'specimen.greeting': wire.document('Greeting', {
        hello: wire.any(),
        key: wire.text(),
        proof: wire.bytes(),
    }),
    'specimen.hello': wire.document('Hello', {
        build: wire.document('Build', { commit: wire.text(), version: wire.text() }),
        channels: wire.map(wire.text()),
        guards: strings,
        link: wire.text(),
        needs: wire.map(strings),
        spwn: wire.number(),
    }),
    'specimen.specimen': wire.document('specimen', {
        anything: wire.any(),
        count: wire.number(),
        label: wire.sometimes(wire.text()),
        named: wire.map(wire.list(tones)),
        pointer: wire.sometimes(wire.text()),
        proof: wire.bytes(),
        raw: wire.any(),
        seen: wire.instant(),
        shown,
        text: wire.text(),
        tone: tones,
        tree: branch,
        Untagged: wire.bool(),
        where: wire.text(),
    }),
};

const golden: unknown = JSON.parse(
    readFileSync(join(import.meta.dir, '__fixtures__/described.json'), 'utf8'),
);

describe('described', () => {
    test.each(Object.keys(documents))(
        'a document declared as a value is described as the oracle describes its Go type: %s',
        (name) => {
            // Given - the document, declared once, and what the oracle's describer answered for its Go type
            const wanted: unknown =
                typeof golden === 'object' && golden !== null
                    ? Object.entries(golden).find(([key]) => key === name)?.[1]
                    : undefined;
            const declared = documents[name];
            const shaped = declared === undefined ? undefined : described(declared);
            const written = shaped === undefined ? undefined : wireShape(shaped, 'null');

            // Then - its shape, written as Go writes it, is the oracle's, byte for byte
            expect(JSON.stringify(written)).toBe(JSON.stringify(wanted));
        },
    );

    test('a document says the documents it holds, each by its name', () => {
        // Given - a document that holds a list, a map, a union, a key left out and itself
        const tree = branch.holds();
        const held = bell.holds();
        const union = shown.holds().opens?.holds();
        const hello = documents['specimen.hello']?.holds();

        // Then - a named document says its name, a list and a map open to what they hold, a union holds its variants
        expect(tree.named).toStrictEqual({ kernel: false, name: 'branch' });
        expect(tree.held.map((one) => one.holds().opens?.holds().named?.name)).toStrictEqual([
            'branch',
            undefined,
        ]);
        expect(held.held.map((one) => one.holds().opens !== undefined)).toStrictEqual([
            false,
            true,
        ]);
        expect(union?.held.map((one) => one.holds().named?.name)).toStrictEqual(['bell', 'lamp']);
        expect(hello?.held.map((one) => one.holds().named?.name)).toContain('Build');
    });

    test('a document of the kernel is said so, and a document of no name has no identity', () => {
        // Given - the kernel's description, a document of no name, and a document held lazily
        const kernel = shapeDocument.holds().named;
        const unnamed = wire.document('', { name: wire.text() }).holds().named;
        const lazy = wire.lazy(() => lamp).holds().named;

        // Then - the kernel's is the kernel's, the one of no name has none, the lazy one is the one it holds
        expect(kernel).toStrictEqual({ kernel: true, name: 'Shape' });
        expect(unnamed).toBeUndefined();
        expect(lazy).toStrictEqual({ kernel: false, name: 'lamp' });
    });

    test('what a document says it holds cannot be written', () => {
        // Given - what the tree holds, and its name
        const tree: Holding = branch.holds();
        const named = tree.named ?? {};

        // Then - each write is refused, and the tree says what it said
        expect(() => Reflect.apply(Array.prototype.push, tree.held, [lamp])).toThrow(TypeError);
        expect([
            Reflect.set(tree, 'named', undefined),
            Reflect.set(named, 'name', 'other'),
            Reflect.set(branch, 'holds', () => tree),
        ]).toStrictEqual([false, false, false]);
        expect(branch.holds().named?.name).toBe('branch');
    });
});
