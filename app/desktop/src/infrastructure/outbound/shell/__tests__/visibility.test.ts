import { describe, expect, test } from 'vitest';

import { working } from '../../../../application/gateway/work.ts';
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
});
