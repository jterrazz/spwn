import type { Meta } from '../../call/call.ts';
import { Mode } from '../../failure/mode.ts';
import { shapeDocument, describe as shapeOf, wire } from '../../schema/schema.ts';
import type { Wired } from '../../schema/schema.ts';
import { canonical, compare, differs, greet, mark, of, sentence } from '../channel.ts';
import type { Description } from '../channel.ts';
import {
    buildA,
    described,
    drawn,
    gone,
    greeting,
    marks,
    meta,
    named,
    note,
    numbered,
    replacing,
    routed,
    said,
    spoken,
    sung,
    told,
    toldOf,
} from './__setup__/build.ts';

function byChannel(descriptions: readonly Description[]): ReadonlyMap<string, Description> {
    return new Map(descriptions.map((d) => [d.channel, d]));
}

function moods(answers: Wired<unknown>): Meta[] {
    return [...buildA(), meta('moods.read', 'Read the mood.', answers)];
}

const reworded = new Mode({
    code: gone.code,
    repair: 'say hello once more',
    type: gone.type,
    when: 'the greeting went away',
});

const read = meta('example.read', 'Read the greeting.', greeting, gone);

const listed = wire.document('', { Kind: wire.text(), Name: wire.text() });

const pairs = wire.document('', { answer: wire.text(), greeting: wire.text() });

// value: the builds that change a word and nothing that crosses, so the mark of example stays.
function still(): Readonly<Record<string, readonly Meta[]>> {
    return {
        'a channel beside it, changed': replacing(buildA(), meta('vault.list', 'List.', listed)),
        "a failure's words reworded": replacing(
            buildA(),
            meta('example.read', 'Read the greeting.', greeting, reworded),
        ),
        'a summary reworded': replacing(
            buildA(),
            meta('example.read', 'Say what the greeting is.', greeting, gone),
        ),
        'another Go type of one shape': replacing(
            buildA(),
            meta('example.read', 'Read the greeting.', pairs, gone),
        ),
        'the calls in another order': [...buildA().slice(1), ...buildA().slice(0, 1)],
        'the example of its command': replacing(buildA(), {
            ...read,
            example: 'example read --now',
        }),
        'the fields in another order': replacing(
            buildA(),
            meta('example.read', 'Read the greeting.', spoken, gone),
        ),
    };
}

// value: the builds that change what crosses, so the mark of example moves.
function moved(): Readonly<Record<string, readonly Meta[]>> {
    return {
        'a call added': [...buildA(), meta('example.list', 'List the greetings.', greeting)],
        'a call that answers again': replacing(buildA(), { ...read, watch: true }),
        'a call that asks first': replacing(buildA(), { ...read, confirms: true }),
        'a failure code removed': replacing(
            buildA(),
            meta('example.read', 'Read the greeting.', greeting),
        ),
        'a field added': replacing(
            buildA(),
            meta('example.read', 'Read the greeting.', routed, gone),
        ),
        "a field's type changed": replacing(
            buildA(),
            meta('example.read', 'Read the greeting.', numbered, gone),
        ),
    };
}

describe('of', () => {
    test('testAWordOrAVariantAddedToAClosedListMovesTheMark', () => {
        // Given - the mood a build answers, and three builds whose closed lists hold one thing more or another
        const here = described(moods(told));
        const cases = [
            {
                says: '`moods.read` answers `mood` with the word `cross` there, not here',
                there: toldOf(['calm', 'glad', 'cross'], { said, sung }),
            },
            {
                says: '`moods.read` answers `shown` as the variant `drawn` there, not here',
                there: toldOf(['calm', 'glad'], { drawn, said, sung }),
            },
            {
                says: '`moods.read` answers `shown` as the variant `drawn` there, not here',
                there: toldOf(['calm', 'glad'], { drawn, said }),
            },
        ];

        // When - each is compared with the first
        const seen = cases.map((one) => {
            const there = described(moods(one.there));
            const helloHere = greet({ commit: '', version: '0.42.0' }, here);
            const helloThere = greet({ commit: '', version: '0.43.0' }, there);
            const verdict = compare(helloHere, helloThere);
            const sentenced = sentence({
                here: helloHere,
                mine: byChannel(here),
                peer: 'Mac mini',
                theirs: byChannel(there),
                there: helloThere,
                verdict,
            });
            return {
                moved: mark(named(here, 'moods')) !== mark(named(there, 'moods')),
                off: [verdict.of('moods').state, verdict.on('example')],
                says: sentenced.includes(one.says),
            };
        });

        // Then - each moves the mark of its channel, switches it alone off, and the sentence names the list and the word
        expect(seen).toStrictEqual(
            cases.map(() => ({ moved: true, off: [differs, true], says: true })),
        );
    });

    test('a closed list moves the mark of the document that holds it', () => {
        // Given - a document with no word closed, and one that closes its kind
        const words = wire.document('', { words: wire.text() });
        const kinds = wire.words('said');
        const closed = wire.document('said', { kind: kinds, words: wire.text() });
        const plain = marks([meta('moods.say', 'Say.', words)]);
        const kinded = marks([meta('moods.say', 'Say.', closed)]);

        // Then - the marks differ
        expect(kinded.get('moods')).not.toBe(plain.get('moods'));
    });

    test('testAMarkMovesWithAFieldAndNeverWithAWord', () => {
        // Given - the mark of build A's example, and builds that change a word or what crosses
        const base = marks(buildA()).get('example');

        // Then - a word moves nothing, and each change of what crosses moves the mark
        expect(
            Object.entries(still())
                .filter(([, metas]) => marks(metas).get('example') !== base)
                .map(([does]) => does),
        ).toStrictEqual([]);
        expect(
            Object.entries(moved())
                .filter(([, metas]) => marks(metas).get('example') === base)
                .map(([does]) => does),
        ).toStrictEqual([]);
    });

    test('testAMarkIsTheSameBytesWhateverTheOrder', () => {
        // Given - a channel of two calls, and build A's descriptions handed in two orders
        const d = named(
            described([...buildA(), meta('example.list', 'List the greetings.', note)]),
            'example',
        );
        const written = canonical(d);
        const shuffled = { ...d, calls: d.calls.toReversed(), needs: ['b', 'a'] };
        const ordered = { ...d, needs: ['a', 'b'] };
        const first = greet({ commit: '', version: '0.42.0' }, described(buildA()));
        const second = greet({ commit: '', version: '0.42.0' }, described(buildA()).toReversed());

        // Then - the bytes hold no space, two orders are one byte string, and one hello is written one way
        expect([d.calls.length, /[ \n\t]/u.test(written)]).toStrictEqual([2, false]);
        expect(canonical(shuffled)).toBe(canonical(ordered));
        expect(first.written()).toBe(second.written());
    });

    test('testAChannelNeedsTheChannelWhoseDocumentItHolds', () => {
        // Given - build A, a channel that answers the kernel's description, and one whose document holds it
        const descriptions = described([
            ...buildA(),
            meta('shapes.read', 'Read a shape.', shapeDocument),
            meta('forms.read', 'Read a form.', wire.document('', { S: shapeDocument })),
        ]);

        // Then - a channel needs the channels whose documents it holds, and the kernel's make no need
        expect(Object.fromEntries(descriptions.map((d) => [d.channel, d.needs]))).toStrictEqual({
            example: [],
            forms: [],
            notes: ['example'],
            shapes: [],
            shelves: ['example', 'notes'],
            vault: [],
        });
    });

    test('two documents named Line in two packages describe apart, as two Go types of one name do', () => {
        // Given - a `Line` of the journal, a `Line` of the life, and a channel holding the journal's
        const journal = wire.document('Line', { At: wire.instant(), Says: wire.text() });
        const life = wire.document('Line', { Code: wire.number() });
        const calls = [
            ...buildA(),
            meta('journal.read', 'Read a line of the journal.', journal),
            meta('life.read', 'Read a line of the life.', life),
            meta('lamps.read', 'Read a lamp.', wire.document('', { Last: journal })),
        ];

        // When - the channels are taken from them
        const descriptions = byChannel(of(calls, []));
        const answered = (channel: string): unknown => descriptions.get(channel)?.calls[0]?.answers;

        // Then - each Line is described by its own keys, and the lamps need the journal alone
        expect([answered('journal'), answered('life')]).toStrictEqual([
            shapeOf(journal),
            shapeOf(life),
        ]);
        expect(answered('journal')).not.toStrictEqual(answered('life'));
        expect(
            ['journal', 'life', 'lamps'].map((channel) => descriptions.get(channel)?.needs),
        ).toStrictEqual([[], [], ['journal']]);
    });

    test('a document held inside another of its name, declared apart, is refused, since the wire would say it again', () => {
        // Given - a `Line` of the life that holds a `Line` of the journal
        const journal = wire.document('Line', { At: wire.instant() });
        const life = wire.document('Line', { Code: wire.number(), Inner: wire.list(journal) });
        const calls = [...buildA(), meta('life.read', 'Read a line of the life.', life)];

        // When - the channels are taken from them
        const taken = (): readonly Description[] => of(calls, []);

        // Then - the program does not compose
        expect(taken).toThrow(
            'channel: the wire holds a document named `Line` inside another of that name, declared apart: a description would say it again by its name, so name one otherwise',
        );
    });

    test('one document held by several calls is one document', () => {
        // Given - build A, whose calls hold the greeting several times
        const calls = buildA();

        // Then - the channels are taken
        expect(of(calls, []).map((d) => d.channel)).toStrictEqual([
            'example',
            'notes',
            'shelves',
            'vault',
        ]);
    });

    test('a channel is described from its family alone, whatever channel sits beside it', () => {
        // Given - build A described with no guard
        const descriptions = of(buildA(), []);

        // Then - each family is one channel, in the order of their names, and none guards the link
        expect(descriptions.map((d) => [d.channel, d.guard])).toStrictEqual([
            ['example', false],
            ['notes', false],
            ['shelves', false],
            ['vault', false],
        ]);
    });
});
