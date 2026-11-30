import { api } from '@spwn/extension';
import type { PageRead } from '@spwn/extension';
import { describe, expect, test } from 'vitest';

import type { EngineLine } from '../../../../application/gateway/engine.ts';
import { nextEngine } from '../engine.ts';
import type { Heard, Timer, Transport } from '../watched.ts';

// value: one call asked of the engine, held until a proof tells it what to say.
type Held = { call: string; input: unknown; tell: (heard: Heard) => void; hung: boolean };

// value: a clock moved by hand, and an engine whose every call is held until a proof tells it what to say.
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
    test('its status is the line of the engine: judging until its verdict, running with no version, absent by its socket, unread in its words', () => {
        // Given - an engine followed, answering its status, then its verdict, then gone, then refusing
        const on = bench();
        const lines: EngineLine[] = [];
        nextEngine(on.transport, on.timer).follow((said) => {
            lines.push(said);
        });
        const status = (): Held | undefined =>
            on.asked.findLast((each) => each.call === 'engine.status');
        status()?.tell(
            line({ answer: { open: true, pid: 42, since: '2026-11-30T06:00:00Z', socket: '/s' } }),
        );
        on.asked
            .find((each) => each.call === 'engine.judge')
            ?.tell(line({ answer: { compatible: true } }));
        on.move(2000);
        status()?.tell({
            at: '/Users/you/.local/state/spwn-next/engine.sock',
            kind: 'absent',
            said: 'no such file',
        });
        on.move(1000);
        status()?.tell(
            line({
                failure: {
                    code: 'engine.closing',
                    repair: '',
                    type: 'failed',
                    when: 'the engine is closing',
                },
            }),
        );

        // Then - each is said once, as the window draws it, and no version is made up
        expect(lines).toStrictEqual([
            { state: 'connecting' },
            { state: 'judging' },
            { state: 'running' },
            { at: '/Users/you/.local/state/spwn-next/engine.sock', state: 'absent' },
            { said: 'the engine is closing', state: 'unread' },
        ]);
    });

    test('the engine is told first the extension API the desktop speaks, and its verdict is drawn as it gave it', () => {
        // Given - three engines that run: one judges it incompatible, one refuses, one answers no verdict it knows
        const verdicts = [
            { answer: { compatible: false, says: 'The engine speaks an older API: update Spwn.' } },
            { failure: { code: 'engine.bad-api', repair: '', type: 'refused', when: 'no number' } },
            { answer: { api } },
        ];
        const followed = verdicts.map((verdict) => {
            const on = bench();
            const heard: EngineLine[] = [];
            nextEngine(on.transport, on.timer).follow((said) => {
                heard.push(said);
            });
            const first = on.asked[0];
            for (const held of on.asked) {
                held.tell(
                    held.call === 'engine.status'
                        ? line({ answer: { open: true, pid: 7, since: '', socket: '/s' } })
                        : line(verdict),
                );
            }
            return { first, line: heard.at(-1) };
        });

        // Then - each asked the verdict first, under the API it speaks, and says the engine's words, nothing judged
        expect(followed.map(({ first }) => [first?.call, first?.input])).toStrictEqual(
            verdicts.map(() => ['engine.judge', { api: String(api) }]),
        );
        expect(followed.map((each) => each.line)).toStrictEqual([
            { said: 'The engine speaks an older API: update Spwn.', state: 'incompatible' },
            { said: 'no number', state: 'unread' },
            { said: 'the engine answered a verdict this desktop cannot read', state: 'unread' },
        ]);
    });

    test('a watch the engine broke on is opened again after 1 s, and resumes', () => {
        // Given - a page read, then lost in the middle of its next read
        const on = bench();
        const reads: PageRead[] = [];
        nextEngine(on.transport, on.timer).read(
            'machine/load',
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
            page: 'machine/load',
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

    test('a page never read is unread with its reason when the engine is lost, or answers a shape this desktop cannot read', () => {
        // Given - a page asked of an engine that is lost, and one asked of an engine that answers an older shape
        const on = bench();
        const engine = nextEngine(on.transport, on.timer);
        const lost: PageRead[] = [];
        const unreadable: PageRead[] = [];
        engine.read('machine/load', {}, (read) => {
            lost.push(read);
        });
        engine.read('machine/files', {}, (read) => {
            unreadable.push(read);
        });

        // When - the one is lost in the middle of its call, the other answered a document of no state it knows
        on.asked[0]?.tell({ kind: 'lost', said: 'the connection was reset' });
        on.asked[1]?.tell(line({ answer: { document: DOCUMENT, state: 'drawn' } }));

        // Then - neither stays loading: each is unread, with why
        expect(lost).toStrictEqual([
            { state: 'loading' },
            { state: 'unread', why: 'the connection was reset' },
        ]);
        expect(unreadable).toStrictEqual([
            { state: 'loading' },
            { state: 'unread', why: 'the engine answered a page this desktop cannot read' },
        ]);
    });

    test('a refused page is unread by its code and sentence, a page never read keeps nothing, and no call is made', async () => {
        // Given - a page the engine refuses, one it never answers, and a call
        const on = bench();
        const engine = nextEngine(on.transport, on.timer);
        const refused: PageRead[] = [];
        const unanswered: PageRead[] = [];
        engine.read('machine/files', {}, (read) => {
            refused.push(read);
        });
        engine.read('machine/doors', {}, (read) => {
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
        expect(on.asked[0]?.input).toStrictEqual({ page: 'machine/files' });
        expect(refused).toStrictEqual([
            { state: 'loading' },
            {
                marked: 'navigation.unsound',
                state: 'unread',
                why: 'a part answered no sound document',
            },
        ]);
        expect(unanswered).toStrictEqual([{ state: 'loading' }, { state: 'unread', why: 'reset' }]);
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
        on.asked[0]?.tell(line({ answer: { pages: [{ page: 'machine/load', title: 'Load' }] } }));
        on.move(2000);

        // When - it is stopped
        stop();
        on.move(10_000);

        // Then - the call in flight is hung up, and none follows
        expect(lists).toStrictEqual([[{ page: 'machine/load', title: 'Load' }]]);
        expect(on.asked.map((each) => each.hung)).toStrictEqual([true, true]);
    });
});
