import { describe, expect, test } from 'vitest';

import { packed, spansOf } from '../grid.ts';
import type { Sized } from '../grid.ts';

const FIGURE: Sized = { figure: true, sizes: ['s', 'm'], vital: true };
const ROOM: Sized = { figure: false, sizes: ['m', 'l'], vital: true };
const WIDE: Sized = { figure: false, sizes: ['s', 'm', 'l'], vital: false };
const AWAKE: Sized = { figure: false, sizes: ['s', 'm'], vital: false };

describe('grid', () => {
    test('fills every row at every width, as the demo packs a machine, a device and an unreachable one', () => {
        // Given - a running machine, a device and an unreachable device, as the demo lists their widgets
        const device = [FIGURE, FIGURE, ROOM, WIDE, WIDE, AWAKE];

        // Then - the spans of the demo at the window, a medium page and a phone
        expect(spansOf([FIGURE, FIGURE, FIGURE, WIDE, WIDE])).toStrictEqual([
            { w: 6, wm: 6, wp: 6 },
            { w: 3, wm: 6, wp: 6 },
            { w: 3, wm: 6, wp: 12 },
            { w: 6, wm: 6, wp: 12 },
            { w: 6, wm: 12, wp: 12 },
        ]);
        expect(spansOf(device).map((one) => one.w)).toStrictEqual([3, 3, 6, 6, 3, 3]);
        expect(spansOf([FIGURE, FIGURE, ROOM, WIDE, AWAKE])).toStrictEqual([
            { w: 3, wm: 6, wp: 6 },
            { w: 3, wm: 6, wp: 6 },
            { w: 6, wm: 6, wp: 12 },
            { w: 6, wm: 6, wp: 12 },
            { w: 6, wm: 12, wp: 12 },
        ]);
    });

    test('stretches the last span of a short row to the edge', () => {
        // Given - a row of 9, then a lone 6
        const spans = [6, 3, 6];

        // Then - each row closes at 12
        expect(packed(spans)).toStrictEqual([6, 6, 12]);
    });
});
