import { component } from '@jterrazz/test';
import { createElement } from 'react';
import type { ReactElement } from 'react';
import { describe, expect, test } from 'vitest';

import { Badge } from '../blocks.tsx';
import { Cards, Glyphs, List, Sketch, Swatches } from '../cards.tsx';

const still = (): void => undefined;

async function rendered(drawn: ReactElement): Promise<string> {
    const result = await component.render(drawn);
    return result.html.text;
}

describe('cards', () => {
    test('a list draws one line per item: a dot in its tone, its words, then what is read of it', async () => {
        // Given - a list of a step that passed, and one that failed with what was seen
        const drawn = await rendered(
            createElement(List, {
                items: [
                    { key: 'a', label: 'Given a tree', tone: 'ok' },
                    {
                        key: 'b',
                        label: 'Then it shows 4 kinds',
                        tone: 'bad',
                        value: createElement(Badge, { text: 'saw 5', tone: 'bad' }),
                    },
                ],
            }),
        );

        // Then - each line carries its tone as data, and the second ends with its badge
        expect(drawn).toBe(
            '<div class="ui-card ui-flush"><div class="ui-item"><span class="ui-item-says"><span class="ui-pip" data-tone="ok"></span><span>Given a tree</span></span></div><div class="ui-item"><span class="ui-item-says"><span class="ui-pip" data-tone="bad"></span><span>Then it shows 4 kinds</span></span><span class="ui-badge" data-tone="bad" title="saw 5"><span>saw 5</span></span></div></div>',
        );
    });

    test('a glimpse draws a swatch per colour by its token, each mark it is given, or the sketch of a page', async () => {
        // Given - a palette of two colours, two marks, and a sketch
        const swatches = await rendered(createElement(Swatches, { colours: ['blue', 'ok'] }));
        const glyphs = await rendered(
            createElement(Glyphs, {
                marks: [
                    { key: 'a', mark: createElement('svg') },
                    { key: 'b', mark: createElement('svg') },
                ],
            }),
        );
        const sketch = await rendered(createElement(Sketch));

        // Then - each colour is its token, each mark stands in its place, and the sketch is a bar beside three lines
        expect(swatches).toBe(
            '<div aria-hidden="true" class="ui-sample ui-swatches"><i style="background: var(--blue);"></i><i style="background: var(--ok);"></i></div>',
        );
        expect(glyphs).toBe(
            '<div aria-hidden="true" class="ui-sample ui-glyphs"><span><svg></svg></span><span><svg></svg></span></div>',
        );
        expect(sketch).toBe(
            '<div aria-hidden="true" class="ui-sample ui-sketch"><i></i><span><i></i><i></i><i></i></span></div>',
        );
    });

    test('a card that says the way it leads draws it at the end of its head', async () => {
        // Given - a card that opens somewhere and says its way
        const drawn = await rendered(
            createElement(Cards, {
                across: 3,
                cards: [
                    {
                        bare: false,
                        key: 'tokens',
                        label: 'Tokens',
                        line: 'colour',
                        mark: undefined,
                        press: still,
                        way: createElement('svg'),
                    },
                ],
            }),
        );

        // Then - the way closes the head, after the name and its line
        expect(drawn).toContain(
            '<b>Tokens</b><span class="ui-quiet">colour</span></div><span class="ui-way"><svg></svg></span></div>',
        );
    });
});
