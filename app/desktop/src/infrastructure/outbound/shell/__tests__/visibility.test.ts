import { describe, expect, test } from 'vitest';

import { windowVisibility } from '../visibility.ts';

describe('visibility', () => {
    test('only AppKit and the document together can resume a window', async () => {
        // Given - the document is ready first and the window is still off screen
        const page = Object.assign(new EventTarget(), { hidden: false });
        const observed = new Set<(value: boolean) => void>();
        const visibility = await windowVisibility(page, async (report) => {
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
});
