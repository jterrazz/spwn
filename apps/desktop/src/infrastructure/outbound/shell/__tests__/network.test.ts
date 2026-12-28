import { readFileSync } from 'node:fs';
import { describe, expect, test } from 'vitest';

import { ASKED, networkOf, reachedOf } from '../network.ts';
import type { Asked } from '../network.ts';

// value: a launch of `version` over what the ones before it kept, whose ask finds `finds`, at noon of day one.
function launching(kept: { text?: string }, version: string, finds: Asked) {
    return networkOf(
        async () => await Promise.resolve(finds),
        () => undefined,
        {
            now: () => 1000,
            read: () => kept.text,
            version,
            write: (text) => {
                kept.text = text;
            },
        },
    );
}

describe('network', () => {
    test('the ask of Local Network is read in the words reach.rs says it in, and any other is not read', () => {
        // Given - the words the process says an ask in, as `native/src/reach.rs` declares them
        const native = readFileSync(
            new URL('../../../../../native/src/reach.rs', import.meta.url),
            'utf8',
        );
        const declared = Array.from(
            (
                /pub const SAID: \[&str; \d+\] = \[(?<words>[^\]]*)\]/u.exec(native)?.groups
                    ?.words ?? ''
            ).matchAll(/"(?<word>[^"]+)"/gu),
            (found) => found.groups?.word ?? '',
        );

        // Then - the window reads each as it is, and "unread" for any other answer
        expect(declared).toStrictEqual([...ASKED]);
        expect([...declared, 'granted', 7, undefined].map((said) => reachedOf(said))).toStrictEqual(
            ['allowed', 'not-yet', 'refused-or-unreachable', 'held', 'unread', 'unread', 'unread'],
        );
    });

    test('one ask of Local Network is in flight at a time, and what it found is kept as the last', async () => {
        // Given - a process whose ask waits for the owner's answer, and counts each one it is asked
        const waiting: ((found: 'allowed' | 'not-yet') => void)[] = [];
        let opened = 0;
        const network = networkOf(
            async () =>
                await new Promise((resolve) => {
                    waiting.push(resolve);
                }),
            () => {
                opened += 1;
            },
        );
        const before = network.last();

        // When - a press and a page ask while the first waits, the owner answers, then one more asks, and the pane opens
        const [press, page] = [network.reach(), network.reach()];
        waiting[0]?.('not-yet');
        const first = [await press, await page, network.last()];
        const again = network.reach();
        waiting[1]?.('allowed');
        const second = [await again, network.last()];
        network.open();

        // Then - untried before any; both heard the one ask; a later one asks anew; the pane opened once
        expect(before).toBe('untried');
        expect(first).toStrictEqual(['not-yet', 'not-yet', 'not-yet']);
        expect(second).toStrictEqual(['allowed', 'allowed']);
        expect([waiting.length, opened]).toStrictEqual([2, 1]);
    });

    test('what an ask found is known to the next launch with when, until that launch has its own answer', async () => {
        // Given - a launch that was refused, then two more
        const kept: { text?: string } = {};
        const first = launching(kept, '1', 'refused-or-unreachable');
        const before = first.known?.();
        await first.reach();
        const next = launching(kept, '1', 'allowed');

        // When - the next one says what it knows, then asks
        const known = [next.known?.(), next.last()];
        await next.reach();

        // Then - nothing was known at first; the refusal is dated and asks nothing by itself; the answer replaces it
        expect([before, first.known?.()]).toStrictEqual([undefined, undefined]);
        expect(known).toStrictEqual([{ at: 1000, found: 'refused-or-unreachable' }, 'untried']);
        expect([next.known?.(), next.last()]).toStrictEqual([undefined, 'allowed']);
    });

    test('only the version macOS let through checks again by itself, and an update waits for the press', async () => {
        // Given - a launch of one version that was allowed
        const kept: { text?: string } = {};
        await launching(kept, '1', 'allowed').reach();

        // When - the same version opens again, then an update of it
        const [same, updated] = [launching(kept, '1', 'allowed'), launching(kept, '2', 'allowed')];

        // Then - both know the last answer, and only the first is to be checked with no press
        expect([same.known?.(), updated.known?.()]).toStrictEqual([
            { at: 1000, found: 'allowed' },
            { at: 1000, found: 'allowed' },
        ]);
        expect([same.last(), updated.last()]).toStrictEqual(['not-yet', 'untried']);
    });

    test('the word an earlier version kept is an allowed of no date, and a text no version wrote is nothing', () => {
        // Given - the word of an earlier version, and texts none wrote
        const texts = ['checked', '', '{', '7', '{"found":"granted"}'];

        // Then - the first says allowed and asks nothing by itself, the others say nothing
        expect(
            texts.map((text) => {
                const network = launching({ text }, '1', 'allowed');
                return [network.known?.(), network.last()];
            }),
        ).toStrictEqual([
            [{ found: 'allowed' }, 'untried'],
            [undefined, 'untried'],
            [undefined, 'untried'],
            [undefined, 'untried'],
            [undefined, 'untried'],
        ]);
    });

    test('an ask says whether an earlier launch was held, until this one has its own answer', async () => {
        // Given - what earlier launches kept: nothing, a hold, one of an earlier version, no network, a prompt left up, a yes
        const kept = [
            undefined,
            '{"at":7,"by":"1","found":"held"}',
            '{"at":7,"by":"0","found":"held"}',
            '{"at":7,"by":"1","found":"refused-or-unreachable"}',
            '{"at":7,"by":"1","found":"not-yet"}',
            '{"at":7,"by":"1","found":"allowed"}',
        ];

        // When - a launch over each asks twice
        const told = await Promise.all(
            kept.map(async (text) => {
                const heard: boolean[] = [];
                const network = networkOf(
                    async (earlier) => {
                        heard.push(earlier);
                        return await Promise.resolve('refused-or-unreachable');
                    },
                    () => undefined,
                    { now: () => 1000, read: () => text, version: '1', write: () => undefined },
                );
                await network.reach();
                await network.reach();
                return heard;
            }),
        );

        // Then - only the first ask after one that was held says so
        expect(told).toStrictEqual([
            [false, false],
            [true, false],
            [true, false],
            [false, false],
            [false, false],
            [false, false],
        ]);
    });

    test('a hold is said as a refusal or no network, in its launch and the next', async () => {
        // Given - a launch macOS held once its prompt had its time
        const kept: { text?: string } = {};
        const first = launching(kept, '1', 'held');
        const found = await first.reach();

        // Then - it says so, and so does what the next launch knows, whose ask is told of the hold alone
        const next = launching(kept, '1', 'allowed');
        expect([found, first.last(), next.known?.()]).toStrictEqual([
            'refused-or-unreachable',
            'refused-or-unreachable',
            { at: 1000, found: 'refused-or-unreachable' },
        ]);
        expect(kept.text).toContain('"found":"held"');
    });

    test('an ask that answered nothing keeps what was known', async () => {
        // Given - a launch over a known allowed, whose process answers nothing
        const kept = { text: '{"at":7,"by":"1","found":"allowed"}' };
        const network = launching(kept, '1', 'unread');

        // When - it asks
        await network.reach();

        // Then - the last answer still stands, with its date
        expect(network.known?.()).toStrictEqual({ at: 7, found: 'allowed' });
        expect(kept.text).toContain('"at":7');
    });
});
