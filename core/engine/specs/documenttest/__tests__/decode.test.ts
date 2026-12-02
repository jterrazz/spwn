import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { marshal } from '../../../../kernel/call/json.ts';
import { screen, trend } from '../../../../kernel/page/cards.ts';
import { amount, duration, pressed, spark } from '../../../../kernel/page/cells.ts';
import {
    ask,
    asks,
    badge,
    briefs,
    browser,
    card,
    cards,
    chip,
    choice,
    choosing,
    code,
    document as page,
    fact,
    facts,
    field,
    figure,
    form,
    glyphs,
    held,
    instant,
    item,
    list,
    measured,
    meter,
    named,
    notice,
    open,
    option,
    panel,
    pick,
    quantity,
    rest,
    said,
    setting,
    share,
    shares,
    sketch,
    sought,
    sound,
    split,
    stage,
    stepped,
    steps,
    swatches,
    switcher,
    table,
    text,
    tile,
    tiles,
    twig,
    whatHolds,
    word,
    words,
    written,
} from '../../../../kernel/page/page.ts';
import { series } from '../../../../kernel/page/quantity.ts';
import { document, kinds } from '../decode.ts';

// value: the union each closed list of a document is in the kernel, and where the kernel's page is written.
const marks = ['Block', 'Button', 'Cell', 'Control', 'Part', 'Preview', 'Reading'];
const kernelPage = fileURLToPath(new URL('../../../../kernel/page', import.meta.url));

// value: the members of every union of the kernel's page that is a closed list of a document, read from its source.
function declared(): readonly string[] {
    const sources = readdirSync(kernelPage)
        .filter((name) => name.endsWith('.ts'))
        .map((name) => readFileSync(join(kernelPage, name), 'utf8'))
        .join('\n');
    return [...sources.matchAll(/export type (?<name>\w+) =(?<body>[^;{]+);/gu)]
        .filter((one) => marks.includes(one.groups?.name ?? ''))
        .flatMap((one) => (one.groups?.body ?? '').split('|').map((member) => member.trim()))
        .filter((member) => member !== '')
        .toSorted();
}

function refusal(raw: string): string {
    try {
        document(raw);
        return '';
    } catch (error) {
        return error instanceof Error ? error.message : String(error);
    }
}

describe('decode', () => {
    test('testTheKitReadsEveryKindTheKernelDeclares', () => {
        // Given - every kind the kernel declares in a closed list of a document, read from its source
        const kernel = declared();

        // When - the kit says the kinds it reads
        const read = kinds();

        // Then - it reads every one, and no other
        expect(kernel.length).toBeGreaterThan(0);
        expect(read).toStrictEqual(kernel);
    });

    test('testADocumentIsReadBackAsItWasWritten', () => {
        // Given - a document that holds every kind, written as the kernel writes it
        const call = ask({
            arguments: { mode: 'on' },
            asks: asks({ kind: 'yes' }),
            call: 'example.set',
            label: 'On',
            target: 'dev',
            weight: 'plain',
        });
        const see = (weight: string): ReturnType<typeof open> =>
            open({ label: 'See', page: 'machine/disk', weight });
        const drawn = page({
            actions: [call, see('primary')],
            blocks: [
                notice({ action: see('plain'), detail: '2 GB left.', title: 'Full', tone: 'warn' }),
                tiles({
                    tiles: [
                        tile({
                            reads: measured({ amount: quantity({ of: 64, unit: 'GB', value: 21 }) }),
                            series: series({ ceiling: 100, measure: 1, points: [1, 2] }),
                            title: 'Used',
                        }),
                        tile({ reads: said({ words: 'not read' }), title: 'Images' }),
                    ],
                }),
                briefs({ none: 'Nothing.' }),
                table({
                    aside: badge({ text: '3', tone: 'plain' }),
                    columns: ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h', 'i'],
                    none: 'No job.',
                    rows: [
                        [
                            pressed({ action: call }),
                            amount({ amount: quantity({ unit: 'count', value: 2 }) }),
                            meter({ amount: quantity({ unit: 'percent', value: 40 }), measure: 2 }),
                            spark({ amount: quantity({ unit: 'MB', value: 1 }), series: series({ points: [1] }) }),
                            instant({ at: '2026-11-30T00:00:00Z' }),
                            badge({ text: 'ok', tone: 'ok' }),
                            duration({ seconds: 60 }),
                            named({ label: 'dev', mark: 'machine', opens: 'machine/dev' }),
                            text({ quiet: true, text: 'quiet' }),
                        ],
                    ],
                }),
                cards({
                    cards: [
                        card({
                            figures: [figure({ reads: said({ words: 'low' }), title: 'CPU' })],
                            label: 'dev',
                            line: 'up',
                            mark: 'machine',
                            preview: rest({ at: '2026-11-30T00:00:00Z', says: 'idle', state: 'running' }),
                        }),
                        card({ label: 'lab', mark: 'machine', preview: screen({ at: '2026-11-30T00:00:00Z' }) }),
                        card({
                            label: 'box',
                            mark: 'machine',
                            preview: trend({ measured: 'cpu', series: series({ points: [3] }), span: 60 }),
                        }),
                        card({ label: 'Ports', mark: 'arrows', switch: switcher({ on: true, press: call }) }),
                        card({
                            label: 'Tokens',
                            mark: 'shapes',
                            opens: 'x',
                            preview: swatches({ colours: ['blue'], says: '1 colour' }),
                        }),
                        card({ label: 'Marks', mark: 'pack', preview: glyphs({ marks: ['grid'], says: '1 mark' }) }),
                        card({ label: 'Boards', mark: 'image', preview: sketch({ says: '1 kept' }) }),
                    ],
                    title: 'Machines',
                }),
                list({
                    aside: badge({ text: '1 failing', tone: 'bad' }),
                    items: [
                        item({ label: 'Given a tree', tone: 'ok' }),
                        item({ label: 'Then it shows 4', tone: 'bad', value: badge({ text: 'saw 5', tone: 'bad' }) }),
                    ],
                    title: 'a.spec',
                }),
                shares({
                    parts: [share({ amount: quantity({ unit: 'GB', value: 8 }), label: 'Apps' })],
                    rest: share({ amount: quantity({ unit: 'GB', value: 56 }), label: 'Free' }),
                }),
                code({ lines: [written({ change: 'added', text: 'bat' })], title: 'Machinefile' }),
                whatHolds({
                    rows: [held({ label: 'apps', parts: [chip({ label: 'bat', mark: 'app' }), word({ text: 'and' })] })],
                    title: 'Holds',
                }),
                split({
                    main: [words({ text: 'It.', title: 'About' })],
                    side: [facts({ facts: [fact({ label: 'Since', value: text({ text: 'an hour' }) })], title: 'Facts' })],
                }),
                browser({
                    beside: panel({ blocks: [words({ text: 'a', title: 'A' })], label: 'a', mark: 'file' }),
                    none: 'No file.',
                    rows: [twig({ deep: 1, id: 'a', label: 'a' })],
                    sought: sought({ label: 'Find' }),
                }),
                steps({
                    foot: '1 of 1',
                    on: stepped({ field: field({ argument: 'name', label: 'Name' }), label: 'One' }),
                    steps: [stage({ current: true, label: 'One', opens: 'x' })],
                    title: 'Pair',
                }),
                form({
                    rows: [
                        setting({
                            control: choice({
                                options: [
                                    choosing({ action: call, picked: true }),
                                    choosing({ action: open({ label: 'Off', page: 'x', weight: 'plain' }) }),
                                ],
                            }),
                            label: 'Mode',
                        }),
                        setting({ control: switcher({ on: true, press: call }), label: 'Lid' }),
                    ],
                    title: 'Settings',
                }),
            ],
            says: 'Every kind.',
            scope: pick({ options: [option({ id: 'all', label: 'All' })], picked: 'all' }),
        });
        const raw = marshal(drawn);

        // When - it is read into the kernel's own types, and written again
        const read = document(raw);

        // Then - it is sound, and written again it is what was written
        expect(sound(drawn)).toBe('');
        expect(marshal(read)).toBe(raw);
    });

    test('testWhatTheKernelHasNoPlaceForIsRefused', () => {
        // Given - a key of no field, a kind of no list, and a value of no kind
        const cases = [
            [
                '{"says":"It.","blocks":[{"kind":"table","titel":"Jobs"}]}',
                'document.blocks[0].table: the kernel has no place for [titel]',
            ],
            ['{"says":"It.","blocks":[{"kind":"chart"}]}', 'document.blocks[0]: the kind "chart" is none of page.Block'],
            ['{"says":"It.","actions":[{"label":"Go"}]}', 'document.actions[0]: says no kind'],
        ];

        // When - each is read
        const refused = cases.map(([raw]) => refusal(raw ?? ''));

        // Then - each is refused, saying where and why
        expect(refused).toStrictEqual(cases.map(([, want]) => want));
    });
});
