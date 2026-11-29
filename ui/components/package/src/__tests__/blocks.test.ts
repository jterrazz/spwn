import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, test } from 'vitest';

import { Badge, Briefs, Named, Notice, Table, Tiles } from '../blocks.tsx';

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

    test('a tile draws its figure beside its unit, and its series as one bar per point', () => {
        // Given - one tile with a figure, a unit, a line and a series of two points
        const drawn = renderToStaticMarkup(
            createElement(Tiles, {
                tiles: [
                    { figure: '38', line: 'normal', series: [5, 10], title: 'First', unit: '%' },
                ],
            }),
        );

        // Then - the figure holds its unit, the line follows, and the bars are as high as their points
        expect(drawn).toBe(
            '<div class="ui-tiles"><div class="ui-card"><span class="ui-quiet">First</span><span class="ui-figure">38<small>%</small></span><span class="ui-quiet">normal</span><span aria-hidden="true" class="ui-series"><i style="height:50%"></i><i style="height:100%"></i></span></div></div>',
        );
    });

    test('a tile with no figure says its unit as its words, and draws no series it was not given', () => {
        // Given - one tile with no figure and no series
        const drawn = renderToStaticMarkup(
            createElement(Tiles, {
                tiles: [
                    {
                        figure: undefined,
                        line: 'and why',
                        series: undefined,
                        title: 'Second',
                        unit: 'Not read',
                    },
                ],
            }),
        );

        // Then - its words stand where the figure would, and no bar is drawn
        expect(drawn).toBe(
            '<div class="ui-tiles"><div class="ui-card"><span class="ui-quiet">Second</span><span class="ui-value">Not read</span><span class="ui-quiet">and why</span></div></div>',
        );
    });

    test('briefs are one line of titles and their words, or one sentence when there is none', () => {
        // Given - a line of one brief, and a line of none
        const one = renderToStaticMarkup(
            createElement(Briefs, { briefs: [{ says: '8 ok', title: 'First' }], none: 'None.' }),
        );
        const none = renderToStaticMarkup(createElement(Briefs, { briefs: [], none: 'None.' }));

        // Then - the first says its brief, and the second the sentence
        expect(one).toBe(
            '<div class="ui-card ui-briefs"><span class="ui-brief"><span class="ui-quiet">First</span>8 ok</span></div>',
        );
        expect(none).toBe(
            '<div class="ui-card ui-briefs"><span class="ui-quiet">None.</span></div>',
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
