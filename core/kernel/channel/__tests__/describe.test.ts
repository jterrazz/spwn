import type { Meta } from '../../call/call.ts';
import { Mode } from '../../failure/mode.ts';
import { shapeDocument, wire } from '../../schema/schema.ts';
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

describe('describe', () => {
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

        // Then - each moves the mark of its channel, switches it alone off, and the sentence names the list and the word
        for (const one of cases) {
            const there = described(moods(one.there));
            const mine = byChannel(here);
            const theirs = byChannel(there);
            const helloHere = greet({ commit: '', version: '0.42.0' }, here);
            const helloThere = greet({ commit: '', version: '0.43.0' }, there);
            const verdict = compare(helloHere, helloThere);
            expect(mark(named(here, 'moods'))).not.toBe(mark(named(there, 'moods')));
            expect([verdict.of('moods').state, verdict.on('example')]).toStrictEqual([
                differs,
                true,
            ]);
            expect(sentence('Mac mini', helloHere, helloThere, verdict, mine, theirs)).toContain(
                one.says,
            );
        }
        const plain = marks([meta('moods.say', 'Say.', wire.document('', { words: wire.text() }))]);
        const kinded = marks([
            meta(
                'moods.say',
                'Say.',
                wire.document('said', { kind: wire.words('said'), words: wire.text() }),
            ),
        ]);
        expect(kinded.get('moods')).not.toBe(plain.get('moods'));
    });

    test('testAMarkMovesWithAFieldAndNeverWithAWord', () => {
        // Given - the mark of build A's example, and builds that change a word or what crosses
        const base = marks(buildA()).get('example');
        const reworded = new Mode({
            code: gone.code,
            repair: 'say hello once more',
            type: gone.type,
            when: 'the greeting went away',
        });
        const read = meta('example.read', 'Read the greeting.', greeting, gone);
        const still: Readonly<Record<string, readonly Meta[]>> = {
            'a channel beside it, changed': replacing(
                buildA(),
                meta('vault.list', 'List.', wire.document('', { Kind: wire.text(), Name: wire.text() })),
            ),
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
                meta(
                    'example.read',
                    'Read the greeting.',
                    wire.document('', { answer: wire.text(), greeting: wire.text() }),
                    gone,
                ),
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
        const moved: Readonly<Record<string, readonly Meta[]>> = {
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

        // Then - a word moves nothing, and each change of what crosses moves the mark
        expect(
            Object.entries(still)
                .filter(([, metas]) => marks(metas).get('example') !== base)
                .map(([does]) => does),
        ).toStrictEqual([]);
        expect(
            Object.entries(moved)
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
