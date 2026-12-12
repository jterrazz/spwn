import type { Asked, PageRead } from '@spwn/core/extension/display';
import { describe, expect, test } from 'vitest';

import type { Engine } from '../../../../application/gateway/engine.ts';
import { opened } from '../../../../application/navigation/state.ts';
import { nextEngine } from '../../../outbound/engine/engine.ts';
import type { Heard, Timer, Transport } from '../../../outbound/engine/watched.ts';
import { desk } from '../desk.ts';
import { shell, work } from './wired.ts';

// value: one call asked through the transport, held until a proof answers it, and whether it was hung up.
type Held = { readonly call: string; hung: boolean; readonly tell: (heard: Heard) => void };

// value: a clock moved by hand, and a transport whose every call is held until a proof answers it.
function bench(): {
    readonly asked: Held[];
    readonly move: (ms: number) => void;
    readonly timer: Timer;
    readonly transport: Transport;
} {
    let now = 0;
    const waits: { at: number; run: () => void; stopped: boolean }[] = [];
    const asked: Held[] = [];
    return {
        asked,
        move: (ms) => {
            now += ms;
            for (const wait of waits.filter((each) => !each.stopped && each.at <= now)) {
                wait.stopped = true;
                wait.run();
            }
        },
        timer: {
            after: (ms, run) => {
                const wait = { at: now + ms, run, stopped: false };
                waits.push(wait);
                return () => {
                    wait.stopped = true;
                };
            },
            now: () => new Date(Date.UTC(2026, 11, 12, 9, 0, 0) + now),
        },
        transport: (call, _input, tell) => {
            const held = { call, hung: false, tell };
            asked.push(held);
            return () => {
                held.hung = true;
            };
        },
    };
}

function read(says: string): PageRead {
    return { document: { blocks: [], says }, kept: false, state: 'read' };
}

// value: the most calls of one name in flight at once, neither answered nor hung up.
function flying(asked: readonly Held[]): number {
    const open = asked.filter((each) => !each.hung).map((each) => each.call);
    return Math.max(0, ...open.map((call) => open.filter((each) => each === call).length));
}

// value: an engine whose readings never stop when they are left, each told by a proof when it likes, in any order.
function late(): {
    readonly engine: Engine;
    readonly readings: {
        readonly asked: Asked;
        readonly heard: (read: PageRead) => void;
        readonly page: string;
    }[];
} {
    const readings: {
        readonly asked: Asked;
        readonly heard: (read: PageRead) => void;
        readonly page: string;
    }[] = [];
    return {
        engine: {
            act: async () => await Promise.resolve({ says: '', state: 'done' }),
            follow: () => () => undefined,
            list: () => () => undefined,
            navigate: () => () => undefined,
            plan: async () => await Promise.resolve({ state: 'refused', why: '' }),
            read: (page, asked, heard) => {
                readings.push({ asked, heard, page });
                return () => undefined;
            },
        },
        readings,
    };
}

describe('reader', () => {
    test('the page asked again, picked on, left and come back to, and read each 2 s, keeps one call of each read in flight', () => {
        // Given - a desk over the engine of this tree, none of whose reads the engine answered yet
        const on = bench();
        const held = desk(nextEngine(on.transport, on.timer, 'Spwn'), shell, work);
        const first = held.held().state.page;
        const most: number[] = [flying(on.asked)];

        // When - the page is asked again three times, picked on, left and come back to, then answered and read again
        for (let again = 0; again < 3; again += 1) {
            held.again();
            most.push(flying(on.asked));
        }
        held.pick('span', '1h');
        most.push(flying(on.asked));
        held.act((state) => opened(state, 'machine/activity'));
        held.act((state) => opened(state, first));
        most.push(flying(on.asked));
        for (let tick = 0; tick < 3; tick += 1) {
            held.again();
            on.asked
                .findLast((each) => each.call === 'pages.read')
                ?.tell({
                    kind: 'line',
                    line: JSON.stringify({ answer: read('Every machine') }),
                });
            on.move(2000);
            most.push(flying(on.asked));
        }

        // Then - never two calls of one name in flight, and the page read is the last answered
        expect(most.every((each) => each === 1)).toBe(true);
        expect(on.asked.filter((each) => each.call === 'pages.read').length).toBeGreaterThan(1);
        expect(held.held().read).toMatchObject({ document: { says: 'Every machine' } });
    });

    test('an older answer arriving after a newer one is dropped, the same page asked again or come back to', () => {
        // Given - a desk over an engine that tells its readings late and out of order
        const engine = late();
        const held = desk(engine.engine, shell, work);
        const first = held.held().state.page;

        // When - the page is picked on and answered, then the reading before it answers late
        held.pick('span', '1h');
        engine.readings[1]?.heard(read('the last hour'));
        engine.readings[0]?.heard(read('the default span, asked first'));
        const picked = held.held().read;

        // When - another page is opened, the first come back to and answered, then the first reading of it answers
        held.act((state) => opened(state, 'machine/activity'));
        held.act((state) => opened(state, first));
        engine.readings.at(-1)?.heard(read('come back to'));
        engine.readings[1]?.heard(read('the last hour, late'));
        engine.readings[2]?.heard(read('the page left'));

        // Then - each time the page holds the answer to the reading asked last
        expect(picked).toMatchObject({ document: { says: 'the last hour' } });
        expect(held.held().read).toMatchObject({ document: { says: 'come back to' } });
        expect(engine.readings.map((each) => each.page)).toStrictEqual([
            first,
            first,
            'machine/activity',
            first,
        ]);
    });
});
