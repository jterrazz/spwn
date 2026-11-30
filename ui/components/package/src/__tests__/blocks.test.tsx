import { component } from '@jterrazz/test';
import { createElement } from 'react';
import type { ReactElement } from 'react';
import { describe, expect, test } from 'vitest';

import {
    Badge,
    Briefs,
    Button,
    Meter,
    Named,
    Notice,
    Segment,
    Spark,
    Switch,
    Tiles,
} from '../blocks.tsx';
import { Form } from '../cards.tsx';
import { Shares } from '../shares.tsx';
import { Table } from '../table.tsx';

const still = (): void => undefined;

async function rendered(drawn: ReactElement): Promise<string> {
    const result = await component.render(drawn);
    return result.html.text;
}

describe('blocks', () => {
    test('a notice says its title and its detail under its tone, then the button that answers it', async () => {
        // Given - a notice of something broken, alone and with a button
        const alone = await rendered(
            createElement(Notice, { detail: 'Where it is', title: 'What broke', tone: 'bad' }),
        );
        const answered = await rendered(
            createElement(Notice, {
                action: createElement(Button, {
                    label: 'Repair',
                    press: still,
                    small: true,
                    weight: 'plain',
                }),
                detail: 'Where it is',
                title: 'What broke',
                tone: 'bad',
            }),
        );

        // Then - the tone is carried as data, both lines are said, and the button comes last
        expect(alone).toBe(
            '<div class="ui-notice" data-tone="bad"><span class="ui-pip"></span><div><b>What broke</b><span>Where it is</span></div></div>',
        );
        expect(answered).toContain(
            '</div><button class="ui-btn ui-sm" data-weight="plain" type="button">Repair</button></div>',
        );
    });

    test('a button carries its weight as data, and a segment presses the option picked', async () => {
        // Given - a leading button, and a segment of three whose second is picked
        const button = await rendered(
            createElement(Button, { label: 'New', press: still, small: false, weight: 'primary' }),
        );
        const segment = await rendered(
            createElement(Segment, {
                label: 'Span',
                options: ['6 min', '1 h', '24 h'],
                pick: still,
                picked: 1,
            }),
        );

        // Then - the button says its weight, and one option alone is pressed
        expect(button).toBe(
            '<button class="ui-btn" data-weight="primary" type="button">New</button>',
        );
        const waiting = await rendered(
            createElement(Button, {
                label: 'Move a folder',
                press: still,
                small: false,
                waits: 'Waits for the sheet that picks a folder.',
                weight: 'plain',
            }),
        );
        const switchWaits = await rendered(
            createElement(Switch, {
                busy: false,
                label: 'Ports',
                on: true,
                press: still,
                waits: 'Waits for the engine to turn an extension.',
            }),
        );
        expect(waiting).toBe(
            '<button class="ui-btn" data-weight="plain" disabled="" title="Waits for the sheet that picks a folder." type="button">Move a folder</button>',
        );
        expect(switchWaits).toContain(
            'disabled="" title="Waits for the engine to turn an extension." role="switch" type="button"',
        );
        expect(segment.match(/aria-pressed="true"/gu)).toHaveLength(1);
        expect(segment).toContain('<button aria-pressed="true" type="button">1 h</button>');
    });

    test('a switch says what it turns and whether it is on, and takes no press while busy', async () => {
        // Given - a switch on, and one off whose call is being made
        const on = await rendered(
            createElement(Switch, { busy: false, label: 'Ports', on: true, press: still }),
        );
        const busy = await rendered(
            createElement(Switch, { busy: true, label: 'Servers', on: false, press: still }),
        );

        // Then - each is a switch named for a reader, the first checked, the second busy and closed to a press
        expect(on).toBe(
            '<button aria-checked="true" aria-label="Ports" class="ui-switch" role="switch" type="button"></button>',
        );
        expect(busy).toBe(
            '<button aria-busy="true" aria-checked="false" aria-label="Servers" class="ui-switch" disabled="" role="switch" type="button"></button>',
        );
    });

    test('shares draw one bar of their lengths and what is left, then each by its label and what it holds', async () => {
        // Given - a whole cut in two shares, with what is left
        const html = await rendered(
            createElement(Shares, {
                parts: [
                    { colour: 'blue', label: 'System', text: '48 GB', weight: 48 },
                    { colour: 'purple', label: 'Apps', text: '86 GB', weight: 86 },
                ],
                rest: { text: 'Free 60 GB', weight: 60 },
            }),
        );

        // Then - the bar holds each share in its colour then the rest, and the legend reads them in order
        expect(html).toContain(
            '<div aria-hidden="true" class="ui-share"><i data-colour="blue" style="flex-grow: 48;"></i><i data-colour="purple" style="flex-grow: 86;"></i><i class="ui-rest" style="flex-grow: 60;"></i></div>',
        );
        expect(html).toContain(
            '<div class="ui-legend"><span class="ui-shared"><i data-colour="blue"></i>System</span><span class="ui-dim">48 GB</span><span class="ui-shared"><i data-colour="purple"></i>Apps</span><span class="ui-dim">86 GB</span><span class="ui-dim">Free 60 GB</span></div>',
        );
    });

    test('a tile draws its figure beside its unit, and its series as one bar per point, in its colour', async () => {
        // Given - one tile with a figure, a unit and a series of two points
        const drawn = await rendered(
            createElement(Tiles, {
                tiles: [
                    {
                        colour: 'blue',
                        figure: '38',
                        line: '',
                        series: [50, 120],
                        title: 'First',
                        unit: '%',
                    },
                ],
            }),
        );

        // Then - the figure holds its unit, and each bar is as high as its point, never over the whole
        expect(drawn).toBe(
            '<div class="ui-tiles" data-count="1"><div class="ui-card"><div><div class="ui-quiet">First</div><div class="ui-figure">38 <small>%</small></div></div><span aria-hidden="true" class="ui-series" data-colour="blue"><i style="height: 50%;"></i><i style="height: 100%;"></i></span></div></div>',
        );
    });

    test('a tile with no figure says its unit as its words, and draws no series it was not given', async () => {
        // Given - one tile with no figure and no series
        const drawn = await rendered(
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
            '<div class="ui-tiles" data-count="1"><div class="ui-card"><div class="ui-told"><div class="ui-quiet">Second</div><div class="ui-value">Not read</div><div class="ui-quiet">and why</div></div></div></div>',
        );
    });

    test('briefs are one line of titles and their words, or one sentence when there is none', async () => {
        // Given - a line of one brief, and a line of none
        const one = await rendered(
            createElement(Briefs, { briefs: [{ says: '8 ok', title: 'First' }], none: 'None.' }),
        );
        const none = await rendered(createElement(Briefs, { briefs: [], none: 'None.' }));

        // Then - the first says its brief, and the second the sentence
        expect(one).toBe(
            '<div class="ui-card ui-briefs"><span class="ui-brief"><span class="ui-quiet">First</span>8 ok</span></div>',
        );
        expect(none).toBe(
            '<div class="ui-card ui-briefs"><span class="ui-quiet">None.</span></div>',
        );
    });

    test('a spark and a meter say their figure beside what they draw', async () => {
        // Given - a series of two points, and a share of two thirds
        const spark = await rendered(
            createElement(Spark, { colour: 'blue', points: [20, 40], text: '38 %' }),
        );
        const meter = await rendered(
            createElement(Meter, { colour: 'purple', share: 67, text: '21.4 GB' }),
        );

        // Then - each is its drawing, in its colour, then its figure
        expect(spark).toBe(
            '<span class="ui-measure"><span aria-hidden="true" class="ui-series ui-sm" data-colour="blue"><i style="height: 20%;"></i><i style="height: 40%;"></i></span><span>38 %</span></span>',
        );
        expect(meter).toBe(
            '<span class="ui-measure"><span aria-hidden="true" class="ui-meter" data-colour="purple"><i style="width: 67%;"></i></span><span>21.4 GB</span></span>',
        );
    });

    test('a table draws a head per column and a row per key, a column of figures at its end', async () => {
        // Given - a table of two columns, the second of figures, and one row that opens something
        const drawn = await rendered(
            createElement(Table, {
                columns: [
                    { end: false, label: 'Thing' },
                    { end: true, label: 'State' },
                ],
                none: 'Nothing listed.',
                rows: [
                    {
                        cells: [
                            createElement(Named, { label: 'one', mark: undefined }),
                            createElement(Badge, { text: 'Running.', tone: 'ok' }),
                        ],
                        key: 'one',
                        press: still,
                    },
                ],
                title: 'Things',
            }),
        );

        // Then - the title stands above, the row can be pressed, and a pill holds its whole words in its title
        expect(drawn).toContain(
            '<section class="ui-section"><div class="ui-title"><h4>Things</h4></div>',
        );
        expect(drawn).toContain(
            '<th scope="col">Thing</th><th class="ui-end" scope="col">State</th>',
        );
        expect(drawn).toContain(
            '<tr class="ui-go" tabindex="0"><td><span class="ui-named">one</span></td><td class="ui-end"><span class="ui-badge" data-tone="ok" title="Running."><span>Running.</span></span></td></tr>',
        );
        expect(drawn).not.toContain('Nothing listed.');
    });

    test('a table with no row says its sentence, and draws no head', async () => {
        // Given - a table nothing is listed in
        const drawn = await rendered(
            createElement(Table, {
                columns: [{ end: false, label: 'Thing' }],
                none: 'Nothing listed.',
                rows: [],
                title: 'Things',
            }),
        );

        // Then - the sentence stands in place of the rows
        expect(drawn).toBe(
            '<section class="ui-section"><div class="ui-title"><h4>Things</h4></div><div class="ui-card ui-flush"><p class="ui-none">Nothing listed.</p></div></section>',
        );
    });

    test('a form says each setting over what it does, then what it is changed with', async () => {
        // Given - a form of a choice and of a switch that is on, and a switch busy with its press
        const drawn = await rendered(
            createElement(Form, {
                rows: [
                    {
                        control: createElement(Segment, {
                            label: 'Greet',
                            options: ['Off', '1 h'],
                            pick: still,
                            picked: 1,
                        }),
                        detail: 'Once a day',
                        label: 'Greet',
                    },
                    {
                        control: createElement(Switch, {
                            busy: false,
                            label: 'Loud',
                            on: true,
                            press: still,
                        }),
                        detail: 'Otherwise it whispers',
                        label: 'Loud',
                    },
                ],
            }),
        );
        const busy = await rendered(
            createElement(Switch, { busy: true, label: 'Loud', on: false, press: still }),
        );

        // Then - each line says its label over its detail, the switch says it is on, and a busy one takes no press
        expect(drawn).toBe(
            '<div class="ui-card ui-flush"><div class="ui-setting"><div><b>Greet</b><small>Once a day</small></div><span aria-label="Greet" class="ui-seg" role="group"><button aria-pressed="false" type="button">Off</button><button aria-pressed="true" type="button">1 h</button></span></div><div class="ui-setting"><div><b>Loud</b><small>Otherwise it whispers</small></div><button aria-checked="true" aria-label="Loud" class="ui-switch" role="switch" type="button"></button></div></div>',
        );
        expect(busy).toBe(
            '<button aria-busy="true" aria-checked="false" aria-label="Loud" class="ui-switch" disabled="" role="switch" type="button"></button>',
        );
    });
});
