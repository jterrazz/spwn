import { wire } from '../../schema/schema.ts';
import {
    absentHere,
    compare,
    differs,
    format,
    greet,
    Hello,
    needsOff,
    of,
    on,
} from '../channel.ts';
import type { Verdict } from '../channel.ts';
import { buildA, greeting, hello, meta, replacing, seeded } from './__setup__/build.ts';

function states(verdict: Verdict): Readonly<Record<string, string>> {
    return Object.fromEntries(verdict.channels.map((one) => [one.channel, one.state]));
}

const names = ['example', 'notes', 'shelves', 'vault', 'lamps', 'link'];

// value: build A's hello with up to five things changed at random: a channel gone, a mark, a guard, a need, the link
// mark or the format.
function altered(random: (below: number) => number): Hello {
    const h = hello('0.42.0', buildA());
    const channels = new Map(h.channels);
    const guards = [...h.guards];
    const needs = new Map(h.needs);
    let { link, spwn } = h;
    for (let times = random(6); times > 0; times -= 1) {
        const name = names[random(names.length)] ?? '';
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
                needs.set(name, [...(needs.get(name) ?? []), names[random(names.length)] ?? '']);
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
    return new Hello({ ...h, channels, guards, link, needs, spwn });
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
        const reformatted = hello('0.43.0', buildA());
        const cases = {
            'the guard differs': [
                hello(
                    '0.43.0',
                    replacing(
                        buildA(),
                        meta(
                            'vault.list',
                            'List.',
                            wire.document('', { kind: wire.text(), name: wire.text() }),
                        ),
                    ),
                ),
                'vault',
            ],
            'the guard is not in that build': [hello('0.43.0', buildA().slice(0, 3)), 'vault'],
            "the hello's own shape differs": [
                new Hello({ ...relinked, link: 'sha256:another' }),
                'link',
            ],
            'the hello is of another format': [
                new Hello({ ...reformatted, spwn: format + 1 }),
                'spwn',
            ],
            'the other side guards nothing': [
                greet({ commit: '', version: '0.43.0' }, of(buildA(), [])),
                'vault',
            ],
        } as const;

        // Then - each refuses the whole link, from either side, and no call passes
        for (const [does, [there, refused]] of Object.entries(cases)) {
            const verdict = compare(here, there);
            expect([does, verdict.refused, verdict.on('example'), verdict.on('vault')]).toStrictEqual(
                [does, refused, false, false],
            );
            expect([does, compare(there, here).refused]).toStrictEqual([does, refused]);
        }
    });

    test('testCompareIsTheSameFromEitherSide', () => {
        // Given - 2,000 pairs of hellos altered at random from build A's
        const random = seeded(2026);
        let refused = 0;
        let offs = 0;

        // Then - each link reads the same from either side, and enough are refused or switch a channel off
        for (let round = 0; round < 2000; round += 1) {
            const a = altered(random);
            const b = altered(random);
            const forth = compare(a, b);
            const back = compare(b, a).mirrored();
            expect([forth.refused, forth.channels]).toStrictEqual([back.refused, back.channels]);
            if (!forth.open()) {
                refused += 1;
            } else if (forth.channels.some((one) => one.state !== on)) {
                offs += 1;
            }
        }
        expect([refused >= 100, offs >= 100]).toStrictEqual([true, true]);
    });

    test('a channel no build of this side holds is absent here', () => {
        // Given - build A's hello, and the verdict of it against itself
        const verdict = compare(hello('0.42.0', buildA()), hello('0.42.0', buildA()));

        // Then - a channel neither names is said absent here, and passes no call
        expect([verdict.of('lamps').state, verdict.on('lamps')]).toStrictEqual([absentHere, false]);
    });
});
