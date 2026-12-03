import { isDeepStrictEqual } from 'node:util';

import { wire } from '../../schema/schema.ts';
import { absentHere, compare, differs, format, greet, needsOff, of, on } from '../channel.ts';
import type { Hello, Verdict } from '../channel.ts';
import { buildA, changed, greeting, hello, meta, replacing, seeded } from './__setup__/build.ts';

function states(verdict: Verdict): Readonly<Record<string, string>> {
    return Object.fromEntries(verdict.channels.map((one) => [one.channel, one.state]));
}

const names = ['example', 'notes', 'shelves', 'vault', 'lamps', 'link'];

// value: the time 2,000 pairs compared both ways are given, in milliseconds: about five times their slowest measure,
// 12714 ms under twenty-four busy loops and the other runs of tmp-bench6 at load 57 (2026-12-03).
const comparingTwoThousandPairs = 60_000;

function pick(random: (below: number) => number, from: readonly string[]): string {
    return from[random(from.length)] ?? '';
}

// value: build A's hello with up to five things changed at random: a channel gone, a mark, a guard, a need, the link
// mark or the format.
function altered(random: (below: number) => number): Hello {
    const h = hello('0.42.0', buildA());
    const channels = new Map(h.channels);
    const guards = [...h.guards];
    const needs = new Map(h.needs);
    let { link, spwn } = h;
    for (let times = random(6); times > 0; times -= 1) {
        const name = pick(random, names);
        switch (random(6)) {
            case 0: {
                channels.delete(name);
                break;
            }
            case 1: {
                channels.set(name, `sha256:${String(random(3))}`);
                break;
            }
            case 2: {
                guards.push(name);
                break;
            }
            case 3: {
                const needed = pick(random, names);
                needs.set(name, [...(needs.get(name) ?? []), needed]);
                break;
            }
            case 4: {
                link = `sha256:${String(random(2))}`;
                break;
            }
            default: {
                spwn = 1 + random(2);
            }
        }
    }
    return changed(h, { channels, guards, link, needs, spwn });
}

describe('compare', () => {
    test('testAChannelThatNeedsAnOffChannelIsOffToo', () => {
        // Given - build A, and a build whose example fails no more with `example.gone`
        const here = hello('0.42.0', buildA());
        const there = hello(
            '0.43.0',
            replacing(buildA(), meta('example.read', 'Read the greeting.', greeting)),
        );
        const verdict = compare(here, there);
        const equal = compare(here, hello('0.43.0', buildA()));

        // Then - example is off, what needs it however far down is off with it, and nothing else is
        expect([verdict.open(), states(verdict)]).toStrictEqual([
            true,
            { example: differs, notes: needsOff, shelves: needsOff, vault: on },
        ]);
        expect([verdict.of('shelves').because, verdict.of('notes').because]).toStrictEqual([
            'example',
            'example',
        ]);
        expect(['example', 'shelves', 'vault'].map((one) => verdict.on(one))).toStrictEqual([
            false,
            false,
            true,
        ]);
        expect([equal.open(), equal.channels.every((one) => one.state === on)]).toStrictEqual([
            true,
            true,
        ]);
    });

    test('testAGuardThatDiffersRefusesTheWholeLink', () => {
        // Given - build A, and builds whose guard differs, lacks, is not named, or whose hello differs
        const here = hello('0.42.0', buildA());
        const relinked = hello('0.43.0', buildA());
        const kinds = wire.document('', { kind: wire.text(), name: wire.text() });
        const guarded = replacing(buildA(), meta('vault.list', 'List.', kinds));
        const cases = {
            'the guard differs': [hello('0.43.0', guarded), 'vault'],
            'the guard is not in that build': [hello('0.43.0', buildA().slice(0, 3)), 'vault'],
            "the hello's own shape differs": [
                changed(relinked, { link: 'sha256:another' }),
                'link',
            ],
            'the hello is of another format': [changed(relinked, { spwn: format + 1 }), 'spwn'],
            'the other side guards nothing': [
                greet({ commit: '', version: '0.43.0' }, of(buildA(), [])),
                'vault',
            ],
        } as const;

        // When - each is compared from either side
        const seen = Object.entries(cases).map(([does, [there]]) => {
            const verdict = compare(here, there);
            return {
                back: compare(there, here).refused,
                does,
                example: verdict.on('example'),
                refused: verdict.refused,
                vault: verdict.on('vault'),
            };
        });
        const wanted = Object.entries(cases).map(([does, [, refused]]) => ({
            back: refused,
            does,
            example: false,
            refused,
            vault: false,
        }));

        // Then - each refuses the whole link, from either side, and no call passes
        expect(seen).toStrictEqual(wanted);
    });

    test(
        'testCompareIsTheSameFromEitherSide',
        () => {
            // Given - 2,000 pairs of hellos altered at random from build A's
            const random = seeded(2026);
            let refused = 0;
            let offs = 0;
            let unequal = 0;

            // When - each pair is compared from either side
            for (let round = 0; round < 2000; round += 1) {
                const a = altered(random);
                const b = altered(random);
                const forth = compare(a, b);
                const back = compare(b, a).mirrored();
                if (
                    forth.refused !== back.refused ||
                    !isDeepStrictEqual(forth.channels, back.channels)
                ) {
                    unequal += 1;
                }
                if (!forth.open()) {
                    refused += 1;
                } else if (forth.channels.some((one) => one.state !== on)) {
                    offs += 1;
                }
            }

            // Then - each link reads the same from either side, and enough are refused or switch a channel off
            expect([unequal, refused >= 100, offs >= 100]).toStrictEqual([0, true, true]);
        },
        comparingTwoThousandPairs,
    );

    test('a channel no build of this side holds is absent here', () => {
        // Given - build A's hello, and the verdict of it against itself
        const verdict = compare(hello('0.42.0', buildA()), hello('0.42.0', buildA()));

        // Then - a channel neither names is said absent here, and passes no call
        expect([verdict.of('lamps').state, verdict.on('lamps')]).toStrictEqual([absentHere, false]);
    });
});
