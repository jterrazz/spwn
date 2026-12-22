import type { Meta } from '../../call/call.ts';
import { wire } from '../../schema/schema.ts';
import { compare, sentence } from '../channel.ts';
import {
    buildA,
    changed,
    gone,
    greeting,
    hello,
    meta,
    numbered,
    replacing,
    routed,
} from './__setup__/build.ts';

type Case = readonly [readonly Meta[], readonly Meta[], string, string];

// value: build A against builds that differ from it by a field, a failure, a type, a call, a channel or a guard, each
// with the channel it trips and the sentence the owner reads.
function differing(): Readonly<Record<string, Case>> {
    const routedA = replacing(buildA(), meta('example.read', 'Read the greeting.', routed, gone));
    const kinds = wire.document('', { kind: wire.text(), name: wire.text() });
    const secrets = replacing(buildA(), meta('vault.list', 'List.', kinds));
    const ungone = replacing(buildA(), meta('example.read', 'Read the greeting.', greeting));
    const first = buildA().slice(0, 1);
    const typed = replacing(first, meta('example.read', 'Read the greeting.', numbered, gone));
    return {
        'a call there': [
            first,
            [...first, meta('example.list', 'List.', greeting)],
            '',
            'Mac mini: Example is off between these two Macs; everything else works. Update Spwn on this Mac: its 0.42.0 is older than the 0.43.0 of Mac mini.',
        ],
        'a channel off with what needs it': [
            buildA(),
            ungone,
            '',
            'Mac mini: Example is off between these two Macs, and Notes and Shelves are off with it; everything else works. Update Spwn on this Mac: its 0.42.0 is older than the 0.43.0 of Mac mini.',
        ],
        'a channel that build lacks': [
            buildA(),
            buildA().slice(1),
            '',
            'Mac mini: Example, Notes and Shelves are off between these two Macs; everything else works. Update Spwn on this Mac: its 0.42.0 is older than the 0.43.0 of Mac mini.',
        ],
        'a failure code': [
            first,
            replacing(first, meta('example.read', 'Read the greeting.', greeting)),
            '',
            'Mac mini: Example is off between these two Macs; everything else works. Update Spwn on this Mac: its 0.42.0 is older than the 0.43.0 of Mac mini.',
        ],
        'a field here': [
            routedA.slice(0, 1),
            first,
            '',
            'Mac mini: Example is off between these two Macs; everything else works. Update Spwn on this Mac: its 0.42.0 is older than the 0.43.0 of Mac mini.',
        ],
        'a field there': [
            first,
            routedA.slice(0, 1),
            '',
            'Mac mini: Example is off between these two Macs; everything else works. Update Spwn on this Mac: its 0.42.0 is older than the 0.43.0 of Mac mini.',
        ],
        'a guard': [
            buildA(),
            secrets,
            '',
            'Mac mini: the link is refused, since Vault differs between these two Macs: nothing passes. Update Spwn on this Mac: its 0.42.0 is older than the 0.43.0 of Mac mini.',
        ],
        'a tripped channel': [
            buildA(),
            buildA(),
            'shelves',
            'Mac mini: Shelves is off between these two Macs (an answer of Shelves was not what that build had announced); everything else works.',
        ],
        'a type': [
            first,
            typed,
            '',
            'Mac mini: Example is off between these two Macs; everything else works. Update Spwn on this Mac: its 0.42.0 is older than the 0.43.0 of Mac mini.',
        ],
        'the same build': [
            buildA(),
            buildA(),
            '',
            'Mac mini: everything works between these two Macs.',
        ],
    };
}

function spoken(mine: readonly Meta[], theirs: readonly Meta[], trip: string): string {
    const one = hello('0.42.0', mine);
    const other = hello('0.43.0', theirs);
    return sentence({
        here: one,
        peer: 'Mac mini',
        there: other,
        verdict: trip === '' ? compare(one, other) : compare(one, other).trip(trip),
    });
}

describe('sentence', () => {
    test('testTheSentenceSaysWhatIsOffAndWhichMacToUpdate', () => {
        // Given - build A, and builds that differ from it by a field, a failure, a type, a call, a channel or a guard
        const cases = Object.entries(differing());
        const here = hello('0.42.0', buildA());
        const relinked = changed(hello('0.43.0', buildA()), { link: 'sha256:another' });

        // When - each is said to the owner
        const said = cases.map(([does, [mine, theirs, trip]]) => [
            does,
            spoken(mine, theirs, trip),
        ]);
        const refused = sentence({
            here,
            peer: 'Mac mini',
            there: relinked,
            verdict: compare(here, relinked),
        });

        // Then - each says the other computer, each channel off, that the rest works, and which Mac to update
        expect(said).toStrictEqual(cases.map(([does, one]) => [does, one[3]]));
        expect(refused).toBe(
            'Mac mini: the link is refused, since the two builds do not say hello the same way: nothing passes. Update Spwn on this Mac: its 0.42.0 is older than the 0.43.0 of Mac mini.',
        );
    });

    test('testTheSentenceNamesTheOlderBuild', () => {
        // Given - the versions of this Mac and of the other, whose builds differ by a field
        const [mine, theirs] = [buildA().slice(0, 1), differing()['a field there']?.[1] ?? []];
        const off = 'Mac mini: Example is off between these two Macs; everything else works.';
        const cases = [
            [
                '0.10.0',
                '0.9.0',
                'Update Spwn on Mac mini: its 0.9.0 is older than the 0.10.0 of this Mac.',
            ],
            [
                '0.2.0-beta.2',
                '0.2.0',
                'Update Spwn on this Mac: its 0.2.0-beta.2 is older than the 0.2.0 of Mac mini.',
            ],
            [
                '0.2.0-beta.10',
                '0.2.0-beta.9',
                'Update Spwn on Mac mini: its 0.2.0-beta.9 is older than the 0.2.0-beta.10 of this Mac.',
            ],
            [
                '0.2.0',
                '0.2.0',
                'Install the same Spwn on both: this Mac has 0.2.0 (c0ffee0), Mac mini has 0.2.0 (c0ffee0).',
            ],
            [
                'dev',
                '0.2.0',
                'Install the same Spwn on both: this Mac has dev (c0ffeev), Mac mini has 0.2.0 (c0ffee0).',
            ],
        ] as const;

        // When - each pair is said to the owner
        const said = cases.map(([here, there]) => {
            const [one, other] = [hello(here, mine), hello(there, theirs)];
            const verdict = compare(one, other);
            return sentence({ here: one, peer: 'Mac mini', there: other, verdict });
        });

        // Then - the older Mac is the one to update, and two builds with no order are both named
        expect(said).toStrictEqual(cases.map((one) => `${off} ${one[2]}`));
    });
});
