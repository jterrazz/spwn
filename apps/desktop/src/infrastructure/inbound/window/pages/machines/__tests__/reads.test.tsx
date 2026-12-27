import { component, heading } from '@jterrazz/test';
import { describe, expect, test, vi } from 'vitest';

import type { Fleet } from '../../../../../../application/fleet/gateway.ts';
import { UNSERVED } from '../../../../../../application/fleet/read.ts';
import { seriesOf } from '../../../../../outbound/engine/fleet/series.ts';
import { Overlaying } from '../../../overlays/__tests__/given.tsx';
import { Composed } from '../../../shell/composed.tsx';
import { fixture, NOW } from '../../journal/__tests__/hosted.tsx';
import { module } from '../page.tsx';

// value: a load of 12% answered once at the clock, and no answer after it.
const usage: Fleet['usage'] = (_, metric) => (heard) => {
    const samples = [60_000, 0].map((ago) => ({
        at: new Date(NOW - ago).toISOString(),
        busy: 12,
    }));
    const value = seriesOf({ samples, cores: 8 }, metric) ?? UNSERVED;
    heard({ at: NOW, kept: false, kind: 'read', value });
    return () => undefined;
};

const loads = () =>
    [...document.querySelectorAll('[title^="CPU load"]')].map((one) =>
        /last read/u.test(one.getAttribute('title') ?? ''),
    )[0];

// value: whether the list says once, under it, when its loads were read.
const dated = () =>
    /^Load as of \d\d:\d\d/u.test(document.querySelector('.aged')?.textContent ?? '');

describe('reads', () => {
    test('a covered window draws nothing, and its return dates a load grown old', async () => {
        // Given - the Machines page, covered for ten minutes with no answer since
        globalThis.history.replaceState(null, '', '#/machines');
        let now = NOW;
        const root = document.documentElement.classList;
        const seen: (boolean | undefined)[] = [];
        const foots: boolean[] = [];
        const ticking: boolean[] = [];
        const clocks = vi.spyOn(globalThis, 'setInterval');
        await component.render(
            <Overlaying seen={[]}>
                <Composed
                    clock={() => now}
                    find={() => undefined}
                    fleet={{ ...fixture('real'), usage }}
                    pages={[module]}
                    tabs={[]}
                />
            </Overlaying>,
            async (visitor) => {
                await visitor.see(heading('Machines'));
                seen.push(loads());
                for (const covered of [true, false]) {
                    now = NOW + 600_000;
                    clocks.mockClear();
                    root.toggle('window-paused', covered);
                    document.dispatchEvent(new Event('spwn-window-change'));
                    // value: two frames, so what the event draws is on the page.
                    for (let frame = 0; frame < 2; frame += 1) {
                        await new Promise((resolve) => {
                            requestAnimationFrame(resolve);
                        });
                    }
                    seen.push(loads());
                    foots.push(dated());
                    ticking.push(clocks.mock.calls.some(([, every]) => every === 60_000));
                }
            },
        );

        clocks.mockRestore();

        // Then - current, still and without a clock while covered, then dated before any new answer
        expect(seen).toStrictEqual([false, false, true]);
        expect(foots).toStrictEqual([false, true]);
        expect(ticking).toStrictEqual([false, true]);
    });
});
