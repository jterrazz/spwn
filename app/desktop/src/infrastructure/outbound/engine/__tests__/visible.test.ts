import { describe, expect, test } from 'vitest';

import { ABSENT, clock, FLEET, heard, last, line } from '../fleet/__tests__/bench.ts';
import { countedTimer } from '../tauri.ts';
import { windowed } from './windowed.ts';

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
            ['machines.watch', 'operations.list'].map((name) => engine.of(name).length),
        ).toStrictEqual([17, 17]);
    });

    test('an engine that returns after a long outage is found within four seconds in front and never asked behind', () => {
        // Given - over ten minutes without an engine, every visible read left unanswered
        const { engine, fleet, show, timer } = windowed();
        heard(fleet.devices);
        heard(fleet.operations);
        heard(fleet.engine);
        heard(fleet.needs);
        const names = ['machines.watch', 'operations.list', 'engine.status', 'needs.list'];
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
        engine.of('machines.watch')[0]?.tell(line({ each: FLEET }));
        acts.answered();

        // Then - only the fresh watch remains
        expect(engine.of('machines.watch').map((one) => one.hung())).toStrictEqual([true, false]);
    });

    test('three readers share one connection per feed, including the last answer', () => {
        // Given - the shell, overlay and page in a single window
        const { engine, fleet } = windowed();
        const stops = Array.from({ length: 2 }, () => fleet.devices(() => undefined));
        engine.of('machines.watch')[0]?.tell(line({ each: FLEET }));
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
            ['machines.watch', 'operations.list', 'engine.status', 'engine.judge'].map(
                (call) => engine.of(call).length,
            ),
        ).toStrictEqual([1, 1, 1, 1]);
        expect(engine.of('machines.watch')[0]?.hung()).toBe(false);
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
        expect([
            engine.asked.length - before,
            engine.of('machines.watch')[0]?.hung(),
        ]).toStrictEqual([0, true]);
        show(true);
        expect(
            ['machines.watch', 'operations.list', 'needs.list', 'engine.status'].map(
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

    test('a machine shares its activity read across charts for one minute', () => {
        // Given - two metrics of the same span and one other machine
        const { engine, fleet, timer, show } = windowed();
        heard(fleet.devices);
        engine.of('machines.watch')[0]?.tell(line({ each: FLEET }));
        heard(fleet.usage('m1', 'cpu', '6m'));
        heard(fleet.usage('m1', 'memory', '6m'));
        heard(fleet.usage('m2', 'cpu', '6m'));
        for (const one of engine.of('activity.show')) {
            one.tell(line({ answer: { samples: [], rates: [] } }));
        }
        timer.pass(59_999);

        // Then - two calls now, two at expiry and none while hidden
        expect(engine.of('activity.show')).toHaveLength(2);
        timer.pass(1);
        expect(engine.of('activity.show')).toHaveLength(4);
        show(false);
        timer.pass(60_000);
        expect(engine.of('activity.show')).toHaveLength(4);
    });
});
