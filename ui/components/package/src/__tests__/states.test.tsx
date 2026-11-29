import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, test } from 'vitest';

import { Blank, Loading } from '../states.tsx';

describe('states', () => {
    test('a body being read is said busy, and holds no word of a page', () => {
        // Given - the shapes of a body being read
        const drawn = renderToStaticMarkup(createElement(Loading, { label: 'Reading it' }));

        // Then - it is announced as busy under its label, and every shape is empty
        expect(drawn).toContain(
            '<div aria-busy="true" aria-label="Reading it" class="ui-loading" role="status">',
        );
        expect(drawn.match(/ui-bone-tile/gu)).toHaveLength(4);
        expect(drawn.match(/ui-bone-row/gu)).toHaveLength(5);
        expect(drawn).not.toMatch(/>[^<]+</u);
    });

    test('a page being read holds the shapes of its head above those of its body', () => {
        // Given - the shapes of a page being read
        const drawn = renderToStaticMarkup(createElement(Loading, { label: 'Reading it' }));

        // Then - the head comes first: a mark, a title and a line
        expect(drawn.indexOf('ui-bone-head')).toBeLessThan(drawn.indexOf('ui-bone-tile'));
        expect(drawn).toContain('ui-bone-mark');
        expect(drawn).toContain('ui-bone-title');
        expect(drawn).toContain('ui-bone-line');
    });

    test('a body with nothing to draw says what is the case and why', () => {
        // Given - a blank body
        const drawn = renderToStaticMarkup(
            createElement(Blank, { detail: 'Why', mark: undefined, title: 'What' }),
        );

        // Then - both lines are said under its mark
        expect(drawn).toBe(
            '<div class="ui-blank"><span class="ui-blank-mark"></span><b>What</b><span>Why</span></div>',
        );
    });
});
