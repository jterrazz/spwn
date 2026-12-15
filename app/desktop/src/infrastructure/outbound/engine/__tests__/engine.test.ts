import { mark } from '@spwn/core/extension/display';
import type { PageRead } from '@spwn/core/extension/display';
import { describe, expect, test } from 'vitest';

import type { EngineLine } from '../../../../application/gateway/engine.ts';
import { nextEngine } from '../engine.ts';
import { LINE_EVERY, TREE_EVERY } from '../watch.ts';
import { actsOf } from '../watched.ts';
import type { Heard, Timer, Transport, Word } from '../watched.ts';

// value: one call asked of the engine, with its word, held until a proof tells it what to say.
type Held = {
    call: string;
    input: unknown;
    tell: (heard: Heard) => void;
    hung: boolean;
    word: undefined | Word;
};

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
            now: () => new Date(Date.UTC(2026, 11, 4, 9, 0, 0) + now),
        },
        transport: (call, input, tell, word) => {
            const held = { call, hung: false, input, tell, word };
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

// value: a tree as `navigation.read` answers it, with no entry.
const TREE = { agent: [], machine: [], os: [] };

describe('nextEngine', () => {
    test('its status is the line of the engine: judging until its verdict, running with no version, absent by its socket, unread in its words', () => {
        // Given - an engine followed, answering its status, then its verdict, then gone, then refusing
        const on = bench();
        const lines: EngineLine[] = [];
        nextEngine(on.transport, on.timer, 'Spwn').follow((said) => {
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
        on.move(LINE_EVERY);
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

    test('the engine is handed first the mark of the build of the desktop, and an engine of another build is not read', () => {
        // Given - three engines that run: one of another build, one that refuses, one that answers no verdict it knows
        const twoBuilds =
            'The engine and this app are of two builds. Nothing is read until they match: quit Spwn and open it again.';
        const verdicts = [
            { answer: { compatible: false, says: twoBuilds } },
            { failure: { code: 'call.bad-input', repair: '', type: 'refused', when: 'no input' } },
            { answer: { mark } },
        ];
        const followed = verdicts.map((verdict) => {
            const on = bench();
            const heard: EngineLine[] = [];
            nextEngine(on.transport, on.timer, 'Spwn').follow((said) => {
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

        // Then - each asked the verdict first, under the mark of its build alone, and says the engine's words: none
        // Then - is running, so nothing of it is read, and the desktop judged nothing
        expect(/^sha256:[0-9a-f]{64}$/u.test(mark)).toBe(true);
        expect(followed.map(({ first }) => [first?.call, first?.input])).toStrictEqual(
            verdicts.map(() => ['engine.judge', { mark }]),
        );
        expect(followed.map((each) => each.line)).toStrictEqual([
            { said: twoBuilds, state: 'incompatible' },
            { said: 'no input', state: 'unread' },
            { said: 'the engine answered a verdict this desktop cannot read', state: 'unread' },
        ]);
    });

    test('a watch the engine broke on is opened again after 1 s, and resumes', () => {
        // Given - a tree read, then lost in the middle of its next read
        const on = bench();
        const trees: unknown[] = [];
        nextEngine(on.transport, on.timer, 'Spwn').navigate((tree) => {
            trees.push(tree);
        });
        on.asked[0]?.tell(line({ answer: TREE }));
        on.move(TREE_EVERY);
        on.asked[1]?.tell({ kind: 'lost', said: 'the connection was reset' });

        // When - a second less a tick, then the tick
        on.move(999);
        const before = on.asked.length;
        on.move(1);
        on.asked[2]?.tell(line({ answer: TREE }));

        // Then - it is asked again after 1 s, the same call, and the tree read before is never said unread meanwhile
        expect(before).toBe(2);
        expect(on.asked.map((each) => each.call)).toStrictEqual([
            'navigation.read',
            'navigation.read',
            'navigation.read',
        ]);
        expect(trees).toStrictEqual([TREE, TREE]);
    });

    test('a watch the engine broke on waits 2 s on a second break with no out, and 1 s again after an out', () => {
        // Given - a navigation that breaks twice in a row, answers, then breaks again
        const on = bench();
        nextEngine(on.transport, on.timer, 'Spwn').navigate(() => undefined);
        on.asked[0]?.tell({ at: '/s', kind: 'absent', said: 'refused' });
        on.move(1000);
        on.asked[1]?.tell({ at: '/s', kind: 'absent', said: 'refused' });

        // When - the second break is waited on, then the engine answers and breaks once more
        on.move(1999);
        const early = on.asked.length;
        on.move(1);
        on.asked[2]?.tell(line({ answer: { agent: [], machine: [], os: [] } }));
        on.move(TREE_EVERY);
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

    test('no page is asked of the engine: one read is unread, with why, the list says nothing, and no call leaves', () => {
        // Given - the engine of this tree, whose process lets neither pages.read nor pages.list through
        const on = bench();
        const engine = nextEngine(on.transport, on.timer, 'Spwn');
        const reads: PageRead[] = [];
        const lists: unknown[] = [];

        // When - a page is read and the pages are listed, then time passes
        const closed = engine.read('machine/load', { scope: 'all', span: '1h' }, (read) => {
            reads.push(read);
        });
        const unlisted = engine.list((pages) => {
            lists.push(pages);
        });
        on.move(10_000);
        closed();
        unlisted();

        // Then - the page is unread at once, with why, nothing is listed, and the engine was asked nothing
        expect(reads).toStrictEqual([
            { state: 'unread', why: 'this window reads no page of the engine' },
        ]);
        expect([lists, on.asked]).toStrictEqual([[], []]);
    });

    test('a call is made once as its document declared it, with its target and the word given, and becomes what the engine said', async () => {
        // Given - the engine of this tree, and an apply, a delete with a name typed, a stop and a start its pages declare
        const on = bench();
        const engine = nextEngine(on.transport, on.timer, 'Spwn');
        const applied = engine.act({
            arguments: { seen: '6f5fd6b874e3a3ad' },
            call: 'machinefile.apply',
            confirmed: { kind: 'yes' },
            target: 'dev',
        });
        const deleted = engine.act({
            arguments: {},
            call: 'machines.delete',
            confirmed: { kind: 'name', name: 'dev' },
            target: 'lab',
        });
        const stopped = engine.act({
            arguments: {},
            call: 'machines.stop',
            confirmed: { kind: 'yes' },
            target: 'dev',
        });
        const started = engine.act({
            arguments: {},
            call: 'machines.start',
            confirmed: { kind: 'none' },
            target: 'lab',
        });

        // When - the engine answers the first, refuses the next two in its words, and is absent for the last
        on.asked[0]?.tell(line({ answer: { digest: '6f5fd6b874e3a3ad', steps: [] } }));
        on.asked[1]?.tell(
            line({
                failure: {
                    code: 'confirmation.mismatch',
                    subject: 'dev',
                    when: 'the name typed after --confirm is not the one the command acts on, so nothing ran',
                },
            }),
        );
        on.asked[2]?.tell(
            line({
                failure: {
                    code: 'machine.refused',
                    subject: 'dev',
                    when: 'this machine cannot be acted on',
                },
            }),
        );
        on.asked[3]?.tell({ at: '/s', kind: 'absent', said: 'no such file' });

        // Then - each call carried its input, its target and its word as given, once, and is what the engine said
        expect(on.asked.map(({ call, input, word }) => ({ call, input, word }))).toStrictEqual([
            {
                call: 'machinefile.apply',
                input: { seen: '6f5fd6b874e3a3ad' },
                word: { confirmed: true, target: 'dev' },
            },
            { call: 'machines.delete', input: {}, word: { target: 'lab', typed: 'dev' } },
            { call: 'machines.stop', input: {}, word: { confirmed: true, target: 'dev' } },
            { call: 'machines.start', input: {}, word: { target: 'lab' } },
        ]);
        await expect(Promise.all([applied, deleted, stopped, started])).resolves.toStrictEqual([
            { says: 'dev follows its Machinefile.', state: 'done' },
            {
                state: 'refused',
                why: 'the name typed after the confirm is not the one the command acts on, so nothing ran: dev',
            },
            { state: 'refused', why: 'this machine cannot be acted on: dev' },
            {
                state: 'refused',
                why: 'Nothing was done on lab: the engine did not answer (no such file).',
            },
        ]);
        expect(on.asked.every((each) => each.hung)).toBe(true);
    });

    test('a name typed for a call made on nothing named is its argument and its word', async () => {
        // Given - a move whose plugin's name was typed in its sheet
        const on = bench();
        const moved = nextEngine(on.transport, on.timer, 'Spwn').act({
            arguments: { machine: 'dev', plugin: 'npm' },
            call: 'shelf.move',
            confirmed: { kind: 'name', name: 'npm' },
        });

        // When - the engine answers it
        on.asked[0]?.tell(line({ answer: { machine: 'dev', plugin: 'npm' } }));

        // Then - the move carried the name typed as its word, for the engine to hold, and is done
        expect(on.asked.map(({ call, word }) => ({ call, word }))).toStrictEqual([
            { call: 'shelf.move', word: { typed: 'npm' } },
        ]);
        await expect(moved).resolves.toStrictEqual({ says: 'Done on npm.', state: 'done' });
    });

    test('a watch stopped hangs up its call and asks nothing more', () => {
        // Given - the tree, followed then stopped while its call is in flight
        const on = bench();
        const trees: unknown[] = [];
        const stop = nextEngine(on.transport, on.timer, 'Spwn').navigate((tree) => {
            trees.push(tree);
        });
        on.asked[0]?.tell(line({ answer: TREE }));
        on.move(TREE_EVERY);

        // When - it is stopped
        stop();
        on.move(10_000);

        // Then - the call in flight is hung up, and none follows
        expect(trees).toStrictEqual([TREE]);
        expect(on.asked.map((each) => each.hung)).toStrictEqual([true, true]);
    });

    // invariant: the window asks the engine's line, its status and its verdict, again every LINE_EVERY, and its tree
    // every TREE_EVERY, at once after an act it ran was answered: never every two seconds, so the reads the tree makes
    // on This Mac, `gh api` among them, run once a minute (E2E-FIX-A #25).
    test('the line is asked again every 10 s, the tree every minute and at once after an act answered', async () => {
        // Given - an engine whose line and tree are followed, each answered as it is asked
        const on = bench();
        const acts = actsOf();
        const engine = nextEngine(on.transport, on.timer, 'Spwn', acts);
        engine.follow(() => undefined);
        engine.navigate(() => undefined);
        let told = 0;
        const answerAll = (): void => {
            for (const held of on.asked.slice(told)) {
                held.tell(
                    line({
                        answer:
                            held.call === 'navigation.read'
                                ? TREE
                                : { compatible: true, open: true, pid: 1, version: '' },
                    }),
                );
            }
            told = on.asked.length;
        };
        const count = (call: string): number => on.asked.filter((one) => one.call === call).length;
        answerAll();

        // When - a little less than the line's wait, then the rest of it, then the minute, then an act answered
        on.move(LINE_EVERY - 1);
        const early = [count('engine.status'), count('engine.judge'), count('navigation.read')];
        on.move(1);
        answerAll();
        const lined = [count('engine.status'), count('engine.judge'), count('navigation.read')];
        on.move(TREE_EVERY - LINE_EVERY);
        answerAll();
        const minute = count('navigation.read');
        const acted = engine.act({
            arguments: {},
            call: 'machines.stop',
            confirmed: { kind: 'yes' },
        });
        answerAll();
        await acted;
        const after = count('navigation.read');

        // Then - one each at first, the line again at 10 s, the tree again at the minute and once more after the act
        expect([
            LINE_EVERY >= 10_000,
            TREE_EVERY >= 60_000,
            early,
            lined,
            minute,
            after,
        ]).toStrictEqual([true, true, [1, 1, 1], [2, 2, 1], 2, 3]);
    });
});
