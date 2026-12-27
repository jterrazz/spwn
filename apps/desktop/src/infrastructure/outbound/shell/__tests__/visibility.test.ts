import { describe, expect, test } from 'vitest';

import { working } from '../../../../application/gateway/work.ts';
import { clock } from '../../engine/fleet/__tests__/bench.ts';
import { windowVisibility } from '../visibility.ts';

describe('visibility', () => {
    test('only AppKit and the document together can resume a window', async () => {
        // Given - the document is ready first and the window is still off screen
        const page = Object.assign(new EventTarget(), { hidden: false });
        const observed = new Set<(value: boolean) => void>();
        const work = working(() => undefined);
        const visibility = await windowVisibility(page, work, async (report) => {
            observed.add(report);
            return await Promise.resolve(() => {
                observed.delete(report);
            });
        });
        const changes: boolean[] = [visibility.current()];
        visibility.listen((shown) => {
            changes.push(shown);
        });
        const native = (shown: boolean): void => {
            for (const report of observed) {
                report(shown);
            }
        };

        // When - AppKit unlocks before the document becomes visible again
        native(true);
        native(false);
        page.hidden = true;
        page.dispatchEvent(new Event('visibilitychange'));
        native(true);
        const waiting = visibility.current();
        page.hidden = false;
        page.dispatchEvent(new Event('visibilitychange'));
        visibility.close();
        page.hidden = true;
        page.dispatchEvent(new Event('visibilitychange'));
        native(false);

        // Then - each transition once, and no new events after close
        expect(waiting).toBe(false);
        expect(changes).toStrictEqual([false, true, false, true]);
        expect(observed.size).toBe(0);
    });

    test('a queued reveal cannot reopen the feeds after a newer occlusion', async () => {
        // Given - the native observer can check whether a queued reveal is still current
        const classes = new Set<string>();
        const page = Object.assign(new EventTarget(), {
            hidden: false,
            documentElement: {
                classList: {
                    toggle: (name: string, set: boolean) => {
                        if (set) {
                            classes.add(name);
                        } else {
                            classes.delete(name);
                        }
                    },
                },
            },
        });
        const events: ((shown: boolean, current?: () => Promise<boolean>) => void)[] = [];
        const work = working(() => undefined);
        const visibility = await windowVisibility(page, work, async (report) => {
            events.push(report);
            return await Promise.resolve(() => undefined);
        });
        const changes: boolean[] = [];
        visibility.listen((shown) => {
            changes.push(shown);
        });
        const reveal = Promise.withResolvers<boolean>();
        events[0]?.(true, async () => await reveal.promise);
        events[0]?.(false);
        reveal.resolve(true);
        await work.settled();

        // Then - keep motion and feeds suspended until a current reveal, even across a burst of old events
        expect(changes).toStrictEqual([]);
        expect(classes.has('window-paused')).toBe(true);
        events[0]?.(true, async () => await Promise.resolve(false));
        await work.settled();
        events[0]?.(true);
        events[0]?.(true);
        expect(classes.has('window-paused')).toBe(false);
        visibility.close();
        expect(changes).toStrictEqual([true]);
    });

    test('a sleep no event reported hides then shows the window once, and a hidden one keeps no clock', async () => {
        // Given - a seen window on a clock that a sleep moves without running its waits
        const base = clock();
        let slept = 0;
        let beats = 0;
        const timer = {
            after: (ms: number, then: () => void) => {
                beats += 1;
                return base.after(ms, then);
            },
            now: () => new Date((base.now?.().getTime() ?? 0) + slept),
        };
        const page = Object.assign(new EventTarget(), { hidden: false });
        const observed = new Set<(shown: boolean) => void>();
        const observe = async (report: (shown: boolean) => void) => {
            observed.add(report);
            return await Promise.resolve(() => undefined);
        };
        const work = working(() => undefined);
        const visibility = await windowVisibility(page, work, observe, timer);
        const changes: boolean[] = [];
        visibility.listen((shown) => {
            changes.push(shown);
        });
        const pass = (seconds: number) => {
            for (let second = 0; second < seconds; second += 1) {
                base.pass(1000);
            }
            return changes.length;
        };
        const [native] = observed;
        native?.(true);
        const awake = pass(60);
        slept = 3_600_000;
        const woken = pass(4);
        const later = pass(60);
        native?.(false);
        const kept = beats;
        pass(60);
        visibility.close();

        // Then - what a reveal reads again is read again on this wake, once
        expect([awake, woken, later, beats - kept]).toStrictEqual([1, 3, 3, 0]);
        expect(changes).toStrictEqual([true, false, true, false]);
    });

    test('a plain hide stops the clock, with no wake before it', async () => {
        // Given - a window shown, then hidden before any sleep
        const base = clock();
        let beats = 0;
        const timer = {
            ...base,
            after: (ms: number, then: () => void) => {
                beats += 1;
                return base.after(ms, then);
            },
        };
        const page = Object.assign(new EventTarget(), { hidden: false });
        const observed = new Set<(shown: boolean) => void>();
        const work = working(() => undefined);
        const visibility = await windowVisibility(
            page,
            work,
            async (report) => {
                observed.add(report);
                return await Promise.resolve(() => undefined);
            },
            timer,
        );
        const [native] = observed;
        native?.(true);
        base.pass(4000);
        const seen = beats;
        native?.(false);
        for (let second = 0; second < 60; second += 1) {
            base.pass(1000);
        }
        visibility.close();

        // Then - it beat while it was seen, and never behind
        expect(seen).toBe(2);
        expect(beats).toBe(seen);
    });
});
