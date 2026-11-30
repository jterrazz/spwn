import type { PageRead } from '@spwn/extension';
import { describe, expect, test } from 'vitest';

import type { EngineLine } from '../../../../application/gateway/engine.ts';
import { nextEngine } from '../engine.ts';
import type { Heard, Timer, Transport } from '../watched.ts';

// value: a clock moved by hand, and an engine whose every call is held until a proof tells it what to say.
function bench(): {
    readonly asked: { call: string; input: unknown; tell: (heard: Heard) => void; hung: boolean }[];
    readonly move: (ms: number) => void;
    readonly timer: Timer;
    readonly transport: Transport;
} {
    let now = 0;
    const waits: { at: number; run: () => void; stopped: boolean }[] = [];
    const asked: { call: string; input: unknown; tell: (heard: Heard) => void; hung: boolean }[] =
        [];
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
        },
        transport: (call, input, tell) => {
            const held = { call, hung: false, input, tell };
            asked.push(held);
            return () => {
                held.hung = true;
            };
        },
    };
}

function line(value: unknown): Heard {
    return { kind: 'line', line: JSON.stringify(value) };
}

const DOCUMENT = { blocks: [], says: 'Every machine · last 6 min' };

describe('nextEngine', () => {
    test('its status is the line of the engine: running by its process, absent by its socket, unread in its words', () => {
        // Given - an engine followed, answering its status, then gone, then refusing
        const on = bench();
        const lines: EngineLine[] = [];
        nextEngine(on.transport, on.timer).follow((said) => {
            lines.push(said);
        });
        on.asked[0]?.tell(
            line({ answer: { open: true, pid: 42, since: '2026-11-30T06:00:00Z', socket: '/s' } }),
        );
        on.move(2000);
        on.asked[1]?.tell({
            at: '/Users/you/.local/state/spwn-next/engine.sock',
            kind: 'absent',
            said: 'no such file',
        });
        on.move(1000);
        on.asked[2]?.tell(
            line({
                failure: {
                    code: 'engine.closing',
                    repair: '',
                    type: 'failed',
                    when: 'the engine is closing',
                },
            }),
        );

        // Then - each is said as the window draws it
        expect(on.asked.map((each) => each.call)).toStrictEqual([
            'engine.status',
            'engine.status',
            'engine.status',
        ]);
        expect(lines).toStrictEqual([
            { state: 'connecting' },
            { state: 'running', version: 'process 42' },
            { at: '/Users/you/.local/state/spwn-next/engine.sock', state: 'absent' },
            { said: 'the engine is closing', state: 'unread' },
        ]);
    });

    test('a watch the engine broke on is opened again after 1 s, and resumes', () => {
        // Given - a page read, then lost in the middle of its next read
        const on = bench();
        const reads: PageRead[] = [];
        nextEngine(on.transport, on.timer).read(
            'machine/activity',
            { scope: 'all', span: '1h' },
            (read) => {
                reads.push(read);
            },
        );
        on.asked[0]?.tell(line({ answer: { document: DOCUMENT, kept: false, state: 'read' } }));
        on.move(2000);
        on.asked[1]?.tell({ kind: 'lost', said: 'the connection was reset' });

        // When - a second less a tick, then the tick
        on.move(999);
        const before = on.asked.length;
        on.move(1);
        on.asked[2]?.tell(line({ answer: { document: DOCUMENT, kept: false, state: 'read' } }));

        // Then - it is asked again after 1 s, under the same input, and the page is kept meanwhile
        expect(before).toBe(2);
        expect(on.asked[2]?.input).toStrictEqual({
            page: 'machine/activity',
            scope: 'all',
            span: '1h',
        });
        expect(reads).toStrictEqual([
            { state: 'loading' },
            { document: DOCUMENT, kept: false, state: 'read' },
            { document: DOCUMENT, kept: true, state: 'read' },
            { document: DOCUMENT, kept: false, state: 'read' },
        ]);
    });

    test('a watch the engine broke on waits 2 s on a second break with no out, and 1 s again after an out', () => {
        // Given - a navigation that breaks twice in a row, answers, then breaks again
        const on = bench();
        nextEngine(on.transport, on.timer).navigate(() => undefined);
        on.asked[0]?.tell({ at: '/s', kind: 'absent', said: 'refused' });
        on.move(1000);
        on.asked[1]?.tell({ at: '/s', kind: 'absent', said: 'refused' });

        // When - the second break is waited on, then the engine answers and breaks once more
        on.move(1999);
        const early = on.asked.length;
        on.move(1);
        on.asked[2]?.tell(line({ answer: { agent: [], machine: [], os: [] } }));
        on.move(2000);
        on.asked[3]?.tell({ kind: 'ended' });
        on.move(1000);

        // Then - 2 s after a break with no out between, 1 s after the out
        expect(early).toBe(2);
        expect(on.asked.map((each) => each.call)).toStrictEqual([
            'navigation.read',
            'navigation.read',
            'navigation.read',
            'navigation.read',
            'navigation.read',
        ]);
    });

    test('a refused page is unread by its code and sentence, a page never read keeps nothing, and no call is made', async () => {
        // Given - a page the engine refuses, one it never answers, and a call
        const on = bench();
        const engine = nextEngine(on.transport, on.timer);
        const refused: PageRead[] = [];
        const unanswered: PageRead[] = [];
        engine.read('machine/storage', {}, (read) => {
            refused.push(read);
        });
        engine.read('machine/ports', {}, (read) => {
            unanswered.push(read);
        });
        on.asked[0]?.tell(
            line({
                failure: {
                    code: 'navigation.unsound',
                    repair: '',
                    type: 'failed',
                    when: 'a part answered no sound document',
                },
            }),
        );
        on.asked[1]?.tell({ kind: 'lost', said: 'reset' });
        const outcome = await engine.act({
            arguments: {},
            call: 'machines.stop',
            confirmed: { kind: 'none' },
            target: 'dev',
        });

        // Then - each is said as the engine said it, nothing is invented, and the call is refused unmade
        expect(on.asked[0]?.input).toStrictEqual({ page: 'machine/storage' });
        expect(refused).toStrictEqual([
            { state: 'loading' },
            {
                marked: 'navigation.unsound',
                state: 'unread',
                why: 'a part answered no sound document',
            },
        ]);
        expect(unanswered).toStrictEqual([{ state: 'loading' }]);
        expect(outcome).toStrictEqual({
            state: 'refused',
            why: 'This build only reads the engine of Spwn: the call was not made.',
        });
        expect(on.asked.map((each) => each.call)).toStrictEqual(['pages.read', 'pages.read']);
    });

    test('a watch stopped hangs up its call and asks nothing more', () => {
        // Given - the list of the pages, followed then stopped while its call is in flight
        const on = bench();
        const lists: unknown[] = [];
        const stop = nextEngine(on.transport, on.timer).list((pages) => {
            lists.push(pages);
        });
        on.asked[0]?.tell(
            line({ answer: { pages: [{ page: 'machine/activity', title: 'Activity' }] } }),
        );
        on.move(2000);

        // When - it is stopped
        stop();
        on.move(10_000);

        // Then - the call in flight is hung up, and none follows
        expect(lists).toStrictEqual([[{ page: 'machine/activity', title: 'Activity' }]]);
        expect(on.asked.map((each) => each.hung)).toStrictEqual([true, true]);
    });
});
