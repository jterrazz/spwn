import { component } from '@jterrazz/test';
import { createElement } from 'react';
import type { ReactElement } from 'react';
import { describe, expect, test } from 'vitest';

import { Blank, Loading } from '../states.tsx';

async function rendered(drawn: ReactElement): Promise<string> {
    const result = await component.render(drawn);
    return result.html.text;
}

describe('states', () => {
    test('a body being read is said busy, and holds no word of a page but that it is being read', async () => {
        // Given - the shapes of a body being read
        const drawn = await rendered(createElement(Loading, { label: 'Reading it' }));

        // Then - it is announced as busy under its label, every shape is empty, and its one word says it is read
        expect(drawn).toContain(
            '<div aria-busy="true" aria-label="Reading it" class="ui-loading" role="status">',
        );
        expect(drawn.match(/ui-bone-tile/gu)).toHaveLength(4);
        expect(drawn.match(/ui-bone-row/gu)).toHaveLength(5);
        expect(
            Array.from(drawn.matchAll(/>(?<said>[^<]+)</gu), (found) => found.groups?.said),
        ).toStrictEqual(['Reading it…']);
    });

    test('a page being read says so in words a sighted owner reads, after its shapes, never as an empty page (R16)', async () => {
        // Given - the shapes of a page being read
        const drawn = await rendered(createElement(Loading, { label: 'Reading Machinefile' }));

        // Then - its words close it, after the last shape
        expect(drawn).toMatch(
            /ui-bone-row"><\/span><\/div><p class="ui-loading-said">Reading Machinefile…<\/p><\/div>$/u,
        );
    });

    test('a page being read holds the shapes of its head above those of its body', async () => {
        // Given - the shapes of a page being read
        const drawn = await rendered(createElement(Loading, { label: 'Reading it' }));

        // Then - the head comes first: a mark, a title and a line
        expect(drawn.indexOf('ui-bone-head')).toBeLessThan(drawn.indexOf('ui-bone-tile'));
        expect(drawn).toContain('ui-bone-mark');
        expect(drawn).toContain('ui-bone-title');
        expect(drawn).toContain('ui-bone-line');
    });

    test('a body with nothing to draw says what is the case and why', async () => {
        // Given - a blank body
        const drawn = await rendered(
            createElement(Blank, { detail: 'Why', mark: undefined, title: 'What' }),
        );

        // Then - both lines are said under its mark
        expect(drawn).toBe(
            '<div class="ui-blank"><span class="ui-blank-mark"></span><b>What</b><span>Why</span></div>',
        );
    });
});
