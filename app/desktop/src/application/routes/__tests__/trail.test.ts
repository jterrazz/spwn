import { describe, expect, test } from 'vitest';

import { arrived, filtered, opened, START } from '../trail.ts';

describe('trail', () => {
    test('a navigation pushes the page left, and empties what was ahead', () => {
        // Given - two pages opened, one step back, then a third page opened
        const walked = opened(opened(START, '#/machines'), '#/library/gallery');
        const back = arrived(walked, '#/machines');
        const third = opened(back, '#/journal');

        // Then - Back holds the two pages left in order, and nothing is ahead after the new page
        expect(walked).toStrictEqual({
            ahead: [],
            at: '#/library/gallery',
            behind: ['#/overview', '#/machines'],
        });
        expect(back).toStrictEqual({
            ahead: ['#/library/gallery'],
            at: '#/machines',
            behind: ['#/overview'],
        });
        expect(third).toStrictEqual({
            ahead: [],
            at: '#/journal',
            behind: ['#/overview', '#/machines'],
        });
    });

    test('a filter change replaces the address it is on, and fills neither Back nor Forward', () => {
        // Given - Machines opened, then filtered twice
        const filteredTwice = filtered(
            filtered(opened(START, '#/machines'), '#/machines?state=running'),
            '#/machines?state=stopped',
        );

        // Then - one page behind, the last filter where the window is
        expect(filteredTwice).toStrictEqual({
            ahead: [],
            at: '#/machines?state=stopped',
            behind: ['#/overview'],
        });
    });

    test("the browser's Back and Forward move the trail as the window's own buttons do", () => {
        // Given - two pages opened, then the browser goes back, forward, and to an address typed by hand
        const walked = opened(opened(START, '#/machines'), '#/devices');
        const back = arrived(walked, '#/machines');
        const forward = arrived(back, '#/devices');
        const typed = arrived(forward, '#/settings');
        const same = arrived(typed, '#/settings');

        // Then - Back and Forward swap one page, a typed address is a navigation, the same address changes nothing
        expect(back).toStrictEqual({
            ahead: ['#/devices'],
            at: '#/machines',
            behind: ['#/overview'],
        });
        expect(forward).toStrictEqual(walked);
        expect(typed).toStrictEqual({
            ahead: [],
            at: '#/settings',
            behind: ['#/overview', '#/machines', '#/devices'],
        });
        expect(same).toBe(typed);
    });

    test('opening the address the window is on changes nothing', () => {
        // Given - Machines opened twice
        const once = opened(START, '#/machines');

        // Then - the second opening leaves the trail as it was
        expect(opened(once, '#/machines')).toBe(once);
    });
});
