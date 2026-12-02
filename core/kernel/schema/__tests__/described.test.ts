import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { describe as described, wire, wireShape } from '../schema.ts';
import type { Wired } from '../schema.ts';

const limit = wire.document('Limit', {
    Min: wire.number(),
    Pattern: wire.text(),
    Rule: wire.text(),
    Says: wire.text(),
});
const meaning = wire.document('Meaning', { Says: wire.text(), Value: wire.text() });
const choice = wire.document('Choice', {
    Arms: wire.list(wire.text()),
    ID: wire.text(),
    Says: wire.text(),
});
const across = wire.document('Across', { At: wire.text(), ID: wire.text() });
const field: Wired<unknown> = wire.document('Field', {
    Default: wire.text(),
    Group: wire.text(),
    Key: wire.text(),
    Presence: wire.text(),
    Role: wire.number(),
    Says: wire.text(),
    Shape: wire.lazy(() => shape),
});
const shape: Wired<unknown> = wire.document('Shape', {
    Fields: wire.list(field),
    Form: wire.text(),
    Groups: wire.list(choice),
    Limits: wire.list(limit),
    Noun: wire.text(),
    Of: wire.sometimes(wire.lazy(() => shape)),
    Rules: wire.list(across),
    Says: wire.text(),
    Words: wire.list(meaning),
});
const called = wire.document('Call', {
    answers: shape,
    confirms: wire.bool(),
    fails: wire.list(wire.text()),
    name: wire.text(),
    reads: shape,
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
});
