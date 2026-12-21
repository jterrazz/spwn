import { describe, expect, test } from 'vitest';

import { ABSENT, clock, FLEET, heard, holding, last, line } from '../fleet/__tests__/bench.ts';
import { engineFleet } from '../fleet/fleet.ts';
import { countedTimer } from '../tauri.ts';
import { actsOf } from '../watched.ts';

function windowed() {
    const engine = holding();
    const timer = clock();
    const listeners = new Set<(visible: boolean) => void>();
    let visible = true;
    const visibility = {
        current: () => visible,
        listen: (listener: (value: boolean) => void) => {
            listeners.add(listener);
            return () => {
                listeners.delete(listener);
            };
        },
    };
    const show = (value: boolean): void => {
        visible = value;
        for (const listener of listeners) {
            listener(value);
        }
    };
    const acts = actsOf();
    const fleet = engineFleet({ acts, timer, transport: engine.transport, visibility });
    return { acts, engine, fleet, show, timer };
}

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

        // Then - one attempt per feed at 0, 1, 3, 7, 15 and 31 seconds
        expect(
            ['machines.watch', 'operations.list'].map((name) => engine.of(name).length),
        ).toStrictEqual([6, 6]);
    });

    test('hidden and refreshing devices cannot accept actions', async () => {
        // Given - an action that was available before suspension
        const { fleet, engine, show } = windowed();
        const reads = heard(fleet.devices);
        const call = { name: 'machines.start', inputs: { name: 'm2' } };
        engine.of('machines.watch')[0]?.tell(line({ each: FLEET }));
        const before = fleet.built(call.name, call);
        show(false);
        const hidden = fleet.built(call.name, call);
        show(true);

        // Then - no preview or confirmed action while the old target is all we have
        expect([before, hidden, fleet.built(call.name, call)]).toStrictEqual([true, false, false]);
        expect(last(reads)).toMatchObject({ kind: 'read', kept: true });
        await expect(fleet.preview?.('m2', 'apps', false)).rejects.toThrow('Select a change');
        const result = await fleet.run(call, { kind: 'yes' });
        expect(result.kind).toBe('refused');
        expect(engine.of('machines.start')).toHaveLength(0);
    });

    test('a broken reply after suspension cannot revalidate a missing machine', () => {
        // Given - the previous watch answers late, then the new one breaks
        const { fleet, engine, show } = windowed();
        const reads = heard(fleet.devices);
        const call = { name: 'machines.start', inputs: { name: 'm2' } };
        engine.of('machines.watch')[0]?.tell(line({ each: FLEET }));
        show(false);
        show(true);
        engine.of('machines.watch')[0]?.tell(line({ each: FLEET }));
        engine.of('machines.watch')[1]?.tell(ABSENT);

        // Then - keep the target unavailable through the failure and the new empty list
        expect(last(reads)).toMatchObject({ kind: 'read', kept: true });
        expect(fleet.built(call.name, call)).toBe(false);
        show(false);
        show(true);
        engine
            .of('machines.watch')
            .at(-1)
            ?.tell(line({ each: { machines: [] } }));
        expect(fleet.built(call.name, call)).toBe(false);
    });

    test('late detail and pairing answers cannot revalidate a broken watch', () => {
        // Given - the watch breaks while the additional reads are outstanding
        const { fleet, engine } = windowed();
        const reads = heard(fleet.devices);
        const watch = engine.of('machines.watch')[0];
        watch?.tell(line({ each: FLEET }));
        watch?.tell(ABSENT);
        engine.of('machines.show')[0]?.tell(line({ answer: { cpus: 2 } }));
        engine.of('devices.list')[0]?.tell(line({ answer: { devices: [] } }));

        // Then - only the next watch can enable actions
        expect(last(reads)).toMatchObject({ kind: 'read', kept: true });
        expect(fleet.built('machines.start')).toBe(false);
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
