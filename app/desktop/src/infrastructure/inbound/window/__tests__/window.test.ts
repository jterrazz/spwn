import { definePage, escaped, isDocument } from '@spwn/core/extension/display';
import { readFileSync } from 'node:fs';
import { describe, expect, test } from 'vitest';

import { machine } from '../window.ts';

// value: the sheets a window is drawn with: its tokens, the frame's styles, and the components of `ui`.
const TOKENS = readFileSync(new URL('../tokens.css', import.meta.url), 'utf8');
const SHEETS = [
    readFileSync(new URL('../window.css', import.meta.url), 'utf8'),
    readFileSync(
        new URL('../../../../../../../ui/components/package/src/components.css', import.meta.url),
        'utf8',
    ),
];

type Rule = { readonly body: string; readonly selector: string };

function rules(sheet: string): Rule[] {
    return [...sheet.matchAll(/(?<selector>[^{}]+)\{(?<body>[^{}]*)\}/gu)].map((found) => ({
        body: found.groups?.body ?? '',
        selector: (found.groups?.selector ?? '').trim().replaceAll(/\s+/gu, ' '),
    }));
}

const RULES = SHEETS.flatMap(rules);

// value: the layer a rule draws on, by its selector: its z-index, 0 when it sets none.
function layer(selector: string): number {
    const body = RULES.find((rule) => rule.selector === selector)?.body ?? '';
    return Number(/z-index: (?<z>\d+);/u.exec(body)?.groups?.z ?? 0);
}

function luminance(name: string): number {
    const hex = new RegExp(`--${name}: #(?<hex>[0-9a-f]{6});`, 'u').exec(TOKENS)?.groups?.hex;
    if (hex === undefined) {
        throw new Error(`the token --${name} is no colour of six digits`);
    }
    const [red = 0, green = 0, blue = 0] = [0, 2, 4].map((at) => {
        const channel = Number.parseInt(hex.slice(at, at + 2), 16) / 255;
        return channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4;
    });
    return 0.2126 * red + 0.7152 * green + 0.0722 * blue;
}

function contrast(one: string, other: string): number {
    const [light = 0, dark = 0] = [luminance(one), luminance(other)].toSorted((a, b) => b - a);
    return (light + 0.05) / (dark + 0.05);
}

// value: the selectors that draw a token, each joined by a comma as the sheet groups them.
function drawing(token: string): string[] {
    return RULES.filter((rule) => rule.body.includes(`var(--${token})`)).map(
        (rule) => rule.selector,
    );
}

// value: the surfaces a window stacks, from the desk up, each one step above the one before.
const SURFACES = ['desk', 's0', 's1', 's2', 's3'] as const;

function isGauge(document: unknown): document is { level: string } {
    return isDocument(document) && typeof Reflect.get(document, 'level') === 'string';
}

// value: the one coded body of the proofs, since the core's own pages are blocks.
const coded = {
    gauge: definePage('gauge', isGauge, (document) => `<p>${escaped(document.level)}</p>`),
};

const shown = {
    name: 'dev',
    pages: [
        {
            call: 'gauge.read',
            code: 'gauge',
            id: 'gauge',
            pattern: 'dashboard',
            title: 'Gauge',
        },
        { call: 'disk.show', id: 'disk', pattern: 'table', title: 'Disk' },
        { call: 'moon.read', code: 'moon', id: 'moon', pattern: 'dashboard', title: 'Moon' },
    ],
};

const tree = {
    agent: [],
    machine: [],
    os: [],
    places: [
        {
            back: { label: 'Machines', page: 'machine/overview' },
            entry: { label: 'dev', mark: 'machine', nested: false, page: 'machine/dev' },
            groups: [
                {
                    entries: [
                        { label: 'Disk', mark: 'page', nested: false, page: 'machine/dev/disk' },
                    ],
                },
            ],
        },
    ],
};

function core(read: unknown): { ask: (words: string[]) => unknown; asked: string[][] } {
    const asked: string[][] = [];
    const answers: Record<string, unknown> = {
        'configuration show': {
            sections: [{ keys: [{ name: 'hypervisor', value: 'tart' }], name: 'engine' }],
        },
        'machines show dev': shown,
        'navigation read': tree,
        'gauge read dev': { level: 'full' },
        'pages read machine/dev/disk': read,
    };
    return {
        ask: (words) => {
            asked.push(words);
            return answers[words.join(' ')];
        },
        asked,
    };
}

describe('machine', () => {
    test('what a call became is drawn on a layer above the veil of the Guide and of a sheet, and its blur', () => {
        // Given - the layer of what a call became and the one of the veil drawn under the Guide and each sheet

        // Then - the first is above the second (amendment 136 (c): a refusal hid under the blur)
        expect(layer('.ui-veil')).toBeGreaterThan(0);
        expect(layer('.told')).toBeGreaterThan(layer('.ui-veil'));
    });

    test('draws a coded page with the body its name gives, and a page of blocks from the document the engine read', () => {
        // Given - a core that answers a coded page, a page of blocks read under the name its entry opens, and a page whose code this build lacks
        const { ask, asked } = core({
            document: {
                blocks: [
                    { detail: '2 GB left', kind: 'notice', title: 'Nearly full', tone: 'warn' },
                ],
                says: 'What the disk holds.',
            },
            kept: false,
            state: 'read',
        });

        // When - the window of the machine is drawn
        const html = machine(ask, 'dev', coded);

        // Then - the tree was read once, the page of blocks by the name its entry gave, and the missing code is said
        expect(asked).toStrictEqual([
            ['machines', 'show', 'dev'],
            ['navigation', 'read'],
            ['gauge', 'read', 'dev'],
            ['pages', 'read', 'machine/dev/disk'],
            ['configuration', 'show'],
        ]);
        expect(html).toBe(
            '<main class="machine"><section id="gauge"><h2>Gauge</h2><p>full</p></section><section id="disk"><h2>Disk</h2><p>What the disk holds.</p><div class="notice"><p>Nearly full</p><p>2 GB left</p></div></section><section id="moon"><h2>Moon</h2><p>This build has no code named moon.</p></section><footer>hypervisor: tart</footer></main>',
        );
    });

    test('says why a page of blocks was not read, in the words of the engine', () => {
        // Given - a core whose read of the page of blocks was refused
        const { ask } = core({
            marked: 'disk.asleep',
            state: 'unread',
            why: 'the machine is asleep',
        });

        // When - the window of the machine is drawn
        const html = machine(ask, 'dev');

        // Then - the section of the page says the refusal, and draws no block
        expect(html).toContain(
            '<section id="disk"><h2>Disk</h2><p>It was not read: the machine is asleep.</p></section>',
        );
    });

    test('every word and every tone stands off every surface it can be drawn on', () => {
        // Given - the words of a page, the tones of a state, and every surface
        const words = ['t1', 't2', 't3'];
        const tones = ['ok', 'warn', 'bad', 'busy'];

        // When - each is measured against each surface
        const under = (names: readonly string[], floor: number): string[] =>
            names.flatMap((name) =>
                SURFACES.filter((surface) => contrast(name, surface) < floor).map(
                    (surface) => `--${name} on --${surface}`,
                ),
            );

        // Then - a word reads at 4.5:1 at least, a tone at 3:1, and a hint at 3:1 on a surface up to --s2
        expect(under(words, 4.5)).toStrictEqual([]);
        expect(under(tones, 3)).toStrictEqual([]);
        expect(
            SURFACES.filter((surface) => surface !== 's3' && contrast('t4', surface) < 3),
        ).toStrictEqual([]);
    });

    test('a surface one step above another differs from it by 1.06:1 at least, the desk aside', () => {
        // Given - the surfaces of a window over the desk, each with the one under it
        const steps = SURFACES.slice(2).map(
            (over, at) => [SURFACES[at + 1] ?? 's0', over] as const,
        );

        // When - each step is measured
        const flat = steps.filter(([under, over]) => contrast(under, over) < 1.06);

        // Then - none is flat
        expect(flat).toStrictEqual([]);
    });

    test('orange is drawn only for a state that asks the owner to act or to look', () => {
        // Given - the token of orange
        const orange = 'warn';

        // When - the rules of the sheets that draw it are listed
        const drawn = drawing(orange);

        // Then - each is a warning, a note or a pip of what needs the owner, a line changed, or an engine not judged yet
        expect(drawn.toSorted()).toStrictEqual(
            [
                '.ib .pip',
                '.n.urg',
                ".ui-code [data-change='changed']",
                '.ui-twig-note.ui-urgent',
                "[data-engine='judging']",
                "[data-tone='warn']",
            ].toSorted(),
        );
    });

    test('blue is drawn only for work in progress', () => {
        // Given - the token of the blue of work
        const blue = 'busy';

        // When - the rules of the sheets that draw it are listed
        const drawn = drawing(blue);

        // Then - it is the tone of work, and the engine's line while it connects, which the demo's foot shares
        expect(drawn.toSorted()).toStrictEqual(
            ["[data-engine='connecting'], [data-engine='demo']", "[data-tone='busy']"].toSorted(),
        );
    });

    test('a state the window cannot know is drawn plain, never in a tone', () => {
        // Given - what a rule draws when no tone is said
        const fallback = /var\(--tone, var\(--(?<token>[a-z0-9]+)\)\)/gu;

        // When - the token each rule falls back on is read
        const fallbacks = SHEETS.flatMap((sheet) =>
            [...sheet.matchAll(fallback)].map((found) => found.groups?.token ?? ''),
        );

        // Then - it is a grey of the words, never a hue
        expect(fallbacks.length).toBeGreaterThan(0);
        expect(fallbacks.filter((token) => !/^t\d$/u.test(token))).toStrictEqual([]);
    });

    test("a group's line of why it lists nothing wraps, and is never cut at the bar's edge", () => {
        // Given - the rule that draws the line a group says when it lists nothing
        const nil = RULES.find((rule) => rule.selector === '.nil')?.body ?? '';

        // When - what it declares of its height and its wrapping is read
        const declared = nil.replaceAll(/\s+/gu, ' ');

        // Then - it grows from a row's height, and its words wrap, a long one broken anywhere
        expect(declared).toContain('min-height: var(--row);');
        expect(declared).toContain('overflow-wrap: anywhere;');
        expect(declared).not.toContain('nowrap');
        expect(declared).not.toMatch(/(?:^|[ ;])height:/u);
    });

    test('the tray\'s "In progress N" is drawn on one line, as wide as its words, beside Find (LA-L8 F9)', () => {
        // Given - the rule that draws the tray's button over the square of an icon button
        const tray = RULES.find((rule) => rule.selector === '.ib.tray-count')?.body ?? '';

        // When - what it declares of its width and its wrapping is read
        const declared = tray.replaceAll(/\s+/gu, ' ');

        // Then - it takes the width of its words, never wraps them, and keeps the control's height
        expect(declared).toContain('width: auto;');
        expect(declared).toContain('white-space: nowrap;');
        expect(declared).not.toMatch(/(?:^|[ ;])height:/u);
    });

    test('the focus ring stands off its element by 2px, in the accent, and no ring stands elsewhere', () => {
        // Given - a declaration that draws an outline
        const outlined = /outline(?:-offset)?:\s*[^0\s]/u;

        // When - the rules of the sheets that declare one are listed with what they declare
        const drawn = RULES.filter((rule) => outlined.test(rule.body)).map((rule) => [
            rule.selector,
            rule.body.replaceAll(/\s+/gu, ' ').trim(),
        ]);

        // Then - the one ring is the focus's, 2px off its element
        expect(drawn).toStrictEqual([
            [':focus-visible', 'outline: 2px solid var(--acc); outline-offset: 2px;'],
        ]);
    });
});
