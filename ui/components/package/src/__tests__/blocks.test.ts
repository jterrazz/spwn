import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, test } from 'vitest';

import { Badge, Named, Notice, Table, Tiles } from '../blocks.tsx';

describe('blocks', () => {
    test('a notice says its title and its detail under its tone', () => {
        // Given - a notice of something broken
        const drawn = renderToStaticMarkup(
            createElement(Notice, { detail: 'Where it is', title: 'What broke', tone: 'bad' }),
        );

        // Then - the tone is carried as data, and both lines are said
        expect(drawn).toBe(
            '<div class="ui-notice" data-tone="bad"><span class="ui-pip"></span><div><b>What broke</b><span>Where it is</span></div></div>',
        );
    });

    test('tiles say each reading, and leave out a note that says nothing', () => {
        // Given - one tile with a note and one without
        const drawn = renderToStaticMarkup(
            createElement(Tiles, {
                tiles: [
                    { label: 'First', note: 'and the rest', value: '8 ok' },
                    { label: 'Second', note: '', value: 'Reading' },
                ],
            }),
        );

        // Then - the first holds three lines and the second two
        expect(drawn).toBe(
            '<div class="ui-tiles"><div class="ui-card"><span class="ui-quiet">First</span><span class="ui-value">8 ok</span><span class="ui-quiet">and the rest</span></div><div class="ui-card"><span class="ui-quiet">Second</span><span class="ui-value">Reading</span></div></div>',
        );
    });

    test('a table draws a head per column and a row per key', () => {
        // Given - a table of two columns and one row, its first cell a named thing and its second a badge
        const drawn = renderToStaticMarkup(
            createElement(Table, {
                columns: ['Thing', 'State'],
                none: 'Nothing listed.',
                rows: [
                    {
                        cells: [
                            createElement(Named, { label: 'one', mark: undefined }),
                            createElement(Badge, { text: 'Running.', tone: 'ok' }),
                        ],
                        key: 'one',
                    },
                ],
                title: 'Things',
            }),
        );

        // Then - the title stands above, and the cells are drawn in their columns
        expect(drawn).toContain('<h4>Things</h4>');
        expect(drawn).toContain('<th scope="col">Thing</th><th scope="col">State</th>');
        expect(drawn).toContain(
            '<tr><td><span class="ui-named">one</span></td><td><span class="ui-badge" data-tone="ok">Running.</span></td></tr>',
        );
        expect(drawn).not.toContain('Nothing listed.');
    });

    test('a table with no row says its sentence, and draws no head', () => {
        // Given - a table nothing is listed in
        const drawn = renderToStaticMarkup(
            createElement(Table, {
                columns: ['Thing'],
                none: 'Nothing listed.',
                rows: [],
                title: 'Things',
            }),
        );

        // Then - the sentence stands in place of the rows
        expect(drawn).toBe(
            '<section class="ui-section"><h4>Things</h4><div class="ui-card ui-flush"><p class="ui-none">Nothing listed.</p></div></section>',
        );
    });
});
