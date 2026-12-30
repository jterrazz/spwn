import { describe, expect, test } from 'vitest';

import { ABSENT, clock, FLEET, heard, last, line, valueOf } from '../fleet/__tests__/bench.ts';
import { countedTimer } from '../tauri.ts';
import { windowed } from './windowed.ts';

const GOOD = line({ answer: { compatible: true, pid: 1 } });

// value: a window whose engine line is ready and steady, a minute after it opened, its streams held open.
function steady() {
    const window = windowed();
    const { engine, fleet, timer } = window;
    const lines = heard(fleet.engine);
    heard(fleet.devices);
    engine.of('machines.list')[0]?.tell(line({ answer: FLEET }));
    const polls = () => engine.asked.filter(({ call }) => call.startsWith('engine.'));
    let told = 0;
    const answer = (heardAs = GOOD): void => {
        for (const one of polls().slice(told)) {
            told += 1;
            one.tell(heardAs);
        }
    };
    const ready = (): boolean => {
        const read = last(lines);
        return read?.kind === 'read' && read.value.state === 'running';
    };
    const seconds = (count: number, then: () => void): void => {
        for (let second = 0; second < count; second += 1) {
            timer.pass(1000);
            then();
        }
    };
    answer();
    seconds(60, answer);
    return { ...window, answer, polls, ready, seconds };
}

const AWAKE = { machines: FLEET.machines.map((one) => ({ ...one, state: 'running' })) };

describe('visible', () => {
    test('a window probe counts its own timers and never counts a cancelled tick', () => {
        // Given - two windows use the same clock, the first cancels one pending read
        const base = clock();
        const first = countedTimer(base);
        const second = countedTimer(base);
        const cancel = first.after(10, () => undefined);
        first.after(20, () => undefined);
        second.after(30, () => undefined);
        const pending = first.counts();
        cancel();
        base.pass(20);

        // Then - each pending count and tick belongs to the window that scheduled it
        expect(pending).toStrictEqual([2, 0]);
        expect(first.counts()).toStrictEqual([0, 1]);
        expect(second.counts()).toStrictEqual([1, 0]);
    });

    test('unavailable feeds back off even while the window stays visible', () => {
        // Given - the socket stays unavailable for a minute
        const { engine, fleet, timer } = windowed();
        heard(fleet.devices);
        heard(fleet.operations);
        let answered = 0;
        for (let second = 0; second < 60; second += 1) {
            for (const one of engine.asked.slice(answered)) {
                one.tell(ABSENT);
            }
            answered = engine.asked.length;
            timer.pass(1000);
        }

        // Then - one attempt per feed at 0, 1 and 3 seconds, then every four
        expect(
            ['machines.list', 'operations.list'].map((name) => engine.of(name).length),
        ).toStrictEqual([17, 17]);
    });

    test('an engine that returns after a long outage is found within four seconds in front and never asked behind', () => {
        // Given - over ten minutes without an engine, every visible read left unanswered
        const { engine, fleet, show, timer } = windowed();
        heard(fleet.devices);
        heard(fleet.operations);
        heard(fleet.engine);
        heard(fleet.needs);
        const names = ['machines.list', 'operations.list', 'engine.status', 'needs.list'];
        let answered = 0;
        const away = (seconds: number): void => {
            for (let second = 0; second < seconds; second += 1) {
                for (const one of engine.asked.slice(answered)) {
                    one.tell(ABSENT);
                }
                answered = engine.asked.length;
                timer.pass(1000);
            }
        };
        away(610);
        const before = names.map((name) => engine.of(name).length);
        away(4);
        const after = names.map((name) => engine.of(name).length);
        show(false);
        const hidden = engine.asked.length;
        timer.pass(600_000);

        // Then - each feed asked once more within four seconds, and none while hidden
        expect(after.map((count, at) => count - (before[at] ?? 0))).toStrictEqual([1, 1, 1, 1]);
        expect(engine.asked).toHaveLength(hidden);
    });

    test('an act wakes a quiet watch immediately', () => {
        // Given - one healthy fleet watch
        const { engine, fleet, acts } = windowed();
        heard(fleet.devices);
        engine.of('machines.list')[0]?.tell(line({ answer: FLEET }));
        acts.answered();

        // Then - only the fresh watch remains
        expect(engine.of('machines.list').map((one) => one.hung())).toStrictEqual([true, false]);
    });

    test('three readers share one connection per feed, including the last answer', async () => {
        // Given - the shell, overlay and page in a single window
        const { engine, fleet } = windowed();
        const stops = Array.from({ length: 2 }, () => fleet.devices(() => undefined));
        engine.of('machines.list')[0]?.tell(line({ answer: FLEET }));
        const late = heard(fleet.devices);
        for (let reader = 0; reader < 3; reader += 1) {
            heard(fleet.operations);
            heard(fleet.engine);
        }
        for (const stop of stops) {
            stop();
        }

        // Then - one watch stays up and the late reader already has the fleet
        expect(
            ['machines.list', 'operations.list', 'engine.status', 'engine.judge'].map(
                (call) => engine.of(call).length,
            ),
        ).toStrictEqual([1, 1, 1, 1]);
        await Promise.resolve();
        expect(engine.of('facts.watch').map((one) => one.hung())).toStrictEqual([false]);
        expect(last(late)?.kind).toBe('read');
    });

    test('a hidden minute has no live watch or retry, reveal reads once', () => {
        // Given - a watch, an engine line and an absent read
        const { engine, fleet, show, timer } = windowed();
        heard(fleet.devices);
        heard(fleet.engine);
        heard(fleet.needs);
        engine.of('needs.list')[0]?.tell(ABSENT);
        engine.of('engine.status')[0]?.tell(line({ answer: { pid: 1 } }));
        show(false);
        const before = engine.asked.length;
        heard(fleet.operations);
        timer.pass(60_000);

        // Then - no new asks, and fresh subscriptions on reveal
        expect([engine.asked.length - before, engine.of('machines.list')[0]?.hung()]).toStrictEqual(
            [0, true],
        );
        show(true);
        expect(
            ['machines.list', 'operations.list', 'needs.list', 'engine.status'].map(
                (call) => engine.of(call).length,
            ),
        ).toStrictEqual([2, 1, 2, 2]);
    });

    test('a stable visible minute asks at most six status and verdict calls together', () => {
        // Given - an engine that keeps answering
        const { engine, fleet, timer } = windowed();
        heard(fleet.engine);
        let answered = 0;
        for (let second = 0; second < 60; second += 1) {
            for (const one of engine.asked.slice(answered)) {
                one.tell(line({ answer: { compatible: true, pid: 1 } }));
            }
            answered = engine.asked.length;
            timer.pass(1000);
        }

        // Then - a quick first recheck backs off
        expect(answered).toBe(6);
    });

    test('no visible minute asks more than two rounds once the engine line is steady', () => {
        // Given - ten more minutes of good answers, counted by the second
        const { answer, polls, seconds } = steady();
        const counts = [polls().length];
        seconds(600, () => {
            answer();
            counts.push(polls().length);
        });

        // Then - a status and a verdict every half minute, in whichever minute is measured
        const minutes = counts.slice(60).map((count, at) => count - (counts[at] ?? 0));
        expect(new Set(minutes)).toStrictEqual(new Set([4]));
    });

    test('a killed engine withdraws ready in one round trip, and its absence starts no storm', async () => {
        // Given - a steady window, then its open stream lost between two polls
        const { answer, engine, polls, ready, timer } = steady();
        await Promise.resolve();
        timer.pass(1000);
        const before = polls().length;
        engine.of('facts.watch')[0]?.tell({ kind: 'lost', said: 'the engine closed' });
        const woken = polls().length;
        answer(ABSENT);

        // Then - each poll asked once at once, then only on its own search
        expect([woken - before, ready(), polls().length - woken]).toStrictEqual([2, false, 0]);
        timer.pass(1000);
        expect(polls().length - woken).toBe(2);
    });

    test('a watch that keeps ending wakes the polls at most once in ten seconds, and a line unread never does', () => {
        // Given - a steady window whose machine list ends after each document, for a minute
        const { answer, engine, polls, timer } = steady();
        const quiet = polls().length;
        engine.of('machines.list').at(-1)?.tell({ kind: 'line', line: 'not json' });
        const unreadable = polls().length - quiet;
        const before = polls().length;
        for (let second = 0; second < 60; second += 1) {
            const watch = engine.of('machines.list').at(-1);
            watch?.tell(line({ answer: FLEET }));
            watch?.tell({ kind: 'ended' });
            answer();
            timer.pass(1000);
        }

        // Then - nothing for the line, and two calls each ten seconds rather than two each second
        expect(unreadable).toBe(0);
        expect(polls().length - before).toBeLessThanOrEqual(14);
    });

    test('a loss heard in between is told late, never dropped', () => {
        // Given - two losses a second apart, each answered well
        const { answer, engine, polls, timer } = steady();
        const lost = () => {
            engine.of('machines.list').at(-1)?.tell({ kind: 'lost', said: 'the engine closed' });
        };
        lost();
        answer();
        timer.pass(1000);
        const before = polls().length;
        lost();
        const atOnce = polls().length - before;
        timer.pass(9000);

        // Then - the second wakes the polls when the ten seconds are over
        expect([atOnce, polls().length - before]).toStrictEqual([0, 2]);
    });

    test('a hung engine is never said ready past thirty-four seconds', () => {
        // Given - sockets left open and no answer from just after a poll
        const { answer, polls, ready, seconds } = steady();
        const asked = polls().length;
        while (polls().length === asked) {
            seconds(1, () => undefined);
        }
        answer();
        let shown = 0;
        seconds(60, () => {
            shown += ready() ? 1 : 0;
        });

        // Then - half a minute to the next poll, then the slow notice
        expect(shown).toBe(33);
    });

    test('an act refused before it is sent reads nothing again', async () => {
        // Given - a healthy fleet and a guest it does not hold
        const { engine, fleet } = windowed();
        const devices = heard(fleet.devices);
        engine.of('machines.list')[0]?.tell(line({ answer: FLEET }));
        const asked = engine.asked.length;
        const act = { inputs: { name: 'nobody' }, name: 'machines.stop' };
        await expect(fleet.run(act, { kind: 'yes' })).resolves.toMatchObject({ kind: 'refused' });

        // Then - no call left, and the list stays fresh
        expect(engine.asked).toHaveLength(asked);
        expect(last(devices)).toMatchObject({ kept: false, kind: 'read' });
    });

    test('a machine shares its activity across charts, and nothing asks for it by the clock', () => {
        // Given - two charts of one machine and the load of another
        const { engine, fleet, timer, show } = windowed();
        heard(fleet.devices);
        engine.of('machines.list')[0]?.tell(line({ answer: AWAKE }));
        const cpu = heard(fleet.usage('m1', 'cpu', '6m'));
        const memory = heard(fleet.usage('m1', 'memory', '6m'));
        const other = heard(fleet.usage('m2', 'cpu', '6m'));

        // When - the machines answer in reverse order, then ten minutes pass in and out of sight
        const size = { total: 16 * 1024 ** 3, used: 4 * 1024 ** 3 };
        engine.of('activity.show')[1]?.tell(line({ answer: { samples: [{ busy: 74 }] } }));
        engine
            .of('activity.show')[0]
            ?.tell(line({ answer: { samples: [{ busy: 21, memory: size }] } }));
        timer.pass(600_000);
        show(false);
        timer.pass(600_000);

        // Then - one request per machine, and each chart keeps its own reading
        expect(engine.of('activity.show').map(({ input }) => input)).toStrictEqual([
            { machine: 'm1', span: '6m' },
            { machine: 'm2', span: '6m' },
        ]);
        expect([valueOf(last(cpu)), valueOf(last(memory)), valueOf(last(other))]).toMatchObject([
            { bars: [21] },
            { bars: [4] },
            { bars: [74] },
        ]);
    });
});
