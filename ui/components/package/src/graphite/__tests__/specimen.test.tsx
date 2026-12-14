import { component } from '@jterrazz/test';
import { useLayoutEffect, useRef, useState } from 'react';
import type { ReactElement } from 'react';
import { describe, expect, test } from 'vitest';

import { Specimen } from '../specimen.tsx';

import base from '../base.css?inline';
import components from '../components.css?inline';
import tokens from '../tokens.css?inline';

type Read = (style: CSSStyleDeclaration) => string;

type Measures = Readonly<Record<string, unknown>>;

function first(family: string): string {
    return family.split(',')[0] ?? '';
}

function reader(root: HTMLElement): {
    readonly attribute: (selector: string, name: string) => string;
    readonly resolved: (property: string, value: string, read: Read) => string;
    readonly style: (selector: string) => CSSStyleDeclaration;
} {
    const find = (selector: string): Element => {
        const found = root.querySelector(selector);
        if (found === null) {
            throw new Error(`the specimen draws no ${selector}`);
        }
        return found;
    };
    const probe = document.createElement('i');
    root.append(probe);
    return {
        attribute: (selector, name) => find(selector).getAttribute(name) ?? '',
        resolved: (property, value, read) => {
            probe.style.setProperty(property, value);
            const out = read(getComputedStyle(probe));
            probe.style.removeProperty(property);
            return out;
        },
        style: (selector) => getComputedStyle(find(selector)),
    };
}

function tokensOf(root: HTMLElement): Measures {
    const { resolved } = reader(root);
    const each = (names: readonly string[], property: string, read: Read): Measures =>
        Object.fromEntries(names.map((name) => [name, resolved(property, `var(--${name})`, read)]));
    const colours = (names: readonly string[]): Measures => each(names, 'color', (s) => s.color);
    const lengths = (names: readonly string[]): Measures =>
        each(names, 'padding-left', (s) => s.paddingLeft);
    const body = getComputedStyle(document.body);
    return {
        accent: colours(['acc', 'onacc', 'place']),
        breakpoints: lengths(['gutter', 'stack']),
        curves: each(['ease', 'spring', 'slide', 'pitch'], 'transition', (s) =>
            `${s.transitionDuration} ${s.transitionTimingFunction}`.replace(/^0s /u, ''),
        ),
        data: colours(['k1', 'k2', 'k3', 'k4', 'rest']),
        fonts: `${first(body.fontFamily)} ${resolved('font-family', 'var(--mono)', (s) => first(s.fontFamily))} ${body.fontVariantNumeric}`,
        lines: colours(['hair', 'edge', 'strong', 'lit']),
        radii: each(
            ['r-ctl', 'r-row', 'r-tab', 'r-card', 'r-pill'],
            'border-top-left-radius',
            (s) => s.borderTopLeftRadius,
        ),
        sizes: lengths(['row', 'row2', 'pill', 'ctl-sm', 'ctl', 'nav-row', 'tab', 'head', 'tab-h']),
        space: lengths(['sp1', 'sp2', 'sp3', 'sp4', 'sp5', 'sp6', 'sp7', 'gutter', 'gap', 'stack']),
        status: colours(['ok', 'warn', 'bad', 'busy']),
        surfaces: colours(['desk', 's0', 's1', 's2', 's3']),
        text: colours(['t1', 't2', 't3', 't4']),
        type: each(
            ['f-label', 'f-body', 'f-title', 'f-verdict', 'f-page', 'f-fig', 'f-mono'],
            'font',
            (s) => `${s.fontWeight} ${s.fontSize}/${s.lineHeight} ${first(s.fontFamily)}`,
        ),
    };
}

function paint(bar: Element | undefined): string {
    return bar === undefined ? '' : getComputedStyle(bar).backgroundColor;
}

function componentsOf(root: HTMLElement): Measures {
    const { attribute, style } = reader(root);
    const box = (selector: string): string =>
        `${style(selector).height} r${style(selector).borderTopLeftRadius}`;
    const bars = [...root.querySelectorAll('.bars i')];
    const head = style('.ph h1');
    const sub = style('.ph p');
    const title = style('.sxh h2');
    const tab = style('.tabs button');
    return {
        button: `${box('.btn:not(.pri):not(.dng):not(.sm)')} ${style('.btn:not(.pri)').boxShadow} | ${style('.btn.pri').backgroundColor} on ${style('.btn.pri').color} | ${style('.btn.dng').color} | ${box('.btn.sm')}`,
        chart: `${bars.length} in ${style('.bars').height} ${paint(bars.at(0))} ${paint(bars.at(-1))} | ${style('.axis').color} ${first(style('.axis').fontFamily)}`,
        chip: `${box('.chip')} | ${style('.tag').height} ${style('.tag').color}`,
        dot: `${style('.dot[data-tone=ok]').width} ${style('.dot[data-tone=ok]').backgroundColor} | ${style('.dot[data-tone=busy]').animationName} ${style('.dot[data-tone=busy]').animationDuration} | ${style('.dot[data-tone=off]').boxShadow} | ${style('.st .dot').width}`,
        health: `${style('.hfrac').gridTemplateColumns} ${style('.hfrac .mono').textAlign} ${style('.hfrac i').height} ${style('.hfrac i b').backgroundColor}`,
        meter: `${style('.meter i').height} ${style('.meter i b').backgroundColor} ${first(style('.meter').fontFamily)}`,
        page: `${head.fontWeight} ${head.fontSize}/${head.lineHeight} | ${sub.fontSize}/${sub.lineHeight} ${sub.color}`,
        ring: `${attribute('.ring', 'width')} ${attribute('.ring circle', 'stroke-width')} ${attribute('.ring circle:last-child', 'stroke')}`,
        row: `${style('.row:not(.two)').minHeight} ${style('.row.two').minHeight}`,
        section: `${title.fontWeight} ${title.fontSize}/${title.lineHeight} | ${style('.blk').borderTopLeftRadius} ${style('.blk').boxShadow}`,
        share: `${style('.share:not(.xl)').height} ${style('.share.xl').height} ${style('.share i').borderRightWidth} ${style('.share i').backgroundColor}`,
        tabs: `${tab.height} ${tab.fontSize} ${tab.fontWeight} ${tab.paddingLeft} ${style('.tabs').columnGap} ${style('.uline').height} ${style('.uline').backgroundColor}`,
        toast: `${style('.toast').padding} ${style('.toast').borderTopLeftRadius}`,
    };
}

function isMeasures(value: unknown): value is Measures {
    return typeof value === 'object' && value !== null;
}

// value: what the page computed, carried out of it as the text of one element.
function Measured({ read }: { readonly read: (root: HTMLElement) => Measures }): ReactElement {
    const host = useRef<HTMLDivElement>(null);
    const [said, say] = useState('');
    useLayoutEffect(() => {
        if (host.current !== null) {
            say(JSON.stringify(read(host.current)));
        }
    }, [read]);
    return (
        <>
            <style>{[tokens, base, components].join('\n')}</style>
            <div ref={host}>
                <Specimen />
            </div>
            <pre id="measured">{said}</pre>
        </>
    );
}

async function measured(width: number, read: (root: HTMLElement) => Measures): Promise<Measures> {
    const result = await component
        .viewport({ height: 900, width })
        .render(<Measured read={read} />);
    const text =
        /<pre id="measured">(?<json>.*?)<\/pre>/su.exec(result.html.text)?.groups?.json ?? '{}';
    const parsed: unknown = JSON.parse(
        text.replaceAll('&amp;', '&').replaceAll('&gt;', '>').replaceAll('&lt;', '<'),
    );
    return isMeasures(parsed) ? parsed : {};
}

// value: UI-SPEC §7, one row of its table per entry, as the page computes it at 1440.
const TOKENS: readonly (readonly [string, unknown])[] = [
    [
        'surfaces',
        {
            desk: 'rgb(0, 0, 0)',
            s0: 'rgb(10, 10, 10)',
            s1: 'rgb(10, 10, 10)',
            s2: 'rgb(26, 26, 26)',
            s3: 'rgb(38, 38, 38)',
        },
    ],
    [
        'lines',
        {
            edge: 'rgba(255, 255, 255, 0.14)',
            hair: 'rgba(255, 255, 255, 0.08)',
            lit: 'rgba(255, 255, 255, 0.09)',
            strong: 'rgba(255, 255, 255, 0.3)',
        },
    ],
    [
        'text',
        {
            t1: 'rgb(237, 237, 237)',
            t2: 'rgb(161, 161, 161)',
            t3: 'rgb(143, 143, 143)',
            t4: 'rgb(102, 102, 102)',
        },
    ],
    [
        'status',
        {
            bad: 'rgb(255, 97, 102)',
            busy: 'rgb(82, 168, 255)',
            ok: 'rgb(61, 214, 140)',
            warn: 'rgb(255, 178, 36)',
        },
    ],
    [
        'data',
        {
            k1: 'rgb(191, 57, 122)',
            k2: 'rgb(10, 114, 218)',
            k3: 'rgb(0, 173, 186)',
            k4: 'rgb(142, 81, 199)',
            rest: 'rgb(143, 143, 143)',
        },
    ],
    [
        'accent',
        { acc: 'rgb(237, 237, 237)', onacc: 'rgb(10, 10, 10)', place: 'rgb(133, 119, 255)' },
    ],
    ['fonts', 'Geist "Geist Mono" tabular-nums'],
    [
        'type',
        {
            'f-body': '400 13px/20px Geist',
            'f-fig': '600 28px/32px Geist',
            'f-label': '400 12px/16px Geist',
            'f-mono': '400 12px/16px "Geist Mono"',
            'f-page': '600 24px/32px Geist',
            'f-title': '600 14px/20px Geist',
            'f-verdict': '600 20px/28px Geist',
        },
    ],
    [
        'space',
        {
            gap: '16px',
            gutter: '32px',
            sp1: '4px',
            sp2: '8px',
            sp3: '12px',
            sp4: '16px',
            sp5: '24px',
            sp6: '32px',
            sp7: '48px',
            stack: '32px',
        },
    ],
    [
        'sizes',
        {
            ctl: '32px',
            'ctl-sm': '24px',
            head: '52px',
            'nav-row': '32px',
            pill: '20px',
            row: '44px',
            row2: '56px',
            tab: '40px',
            'tab-h': '36px',
        },
    ],
    [
        'radii',
        { 'r-card': '12px', 'r-ctl': '6px', 'r-pill': '999px', 'r-row': '8px', 'r-tab': '10px' },
    ],
    [
        'curves',
        {
            ease: 'cubic-bezier(0.2, 0, 0, 1)',
            pitch: '0.5s cubic-bezier(0.2, 0.8, 0.2, 1)',
            slide: '0.34s cubic-bezier(0.3, 1.25, 0.5, 1)',
            spring: 'cubic-bezier(0.34, 1.56, 0.64, 1)',
        },
    ],
];

// value: UI-SPEC §5, one row of its table per entry, for the components this package draws.
const COMPONENTS: readonly (readonly [string, string])[] = [
    ['page', '600 24px/32px | 13px/20px rgb(161, 161, 161)'],
    ['section', '600 14px/20px | 12px rgba(255, 255, 255, 0.14) 0px 0px 0px 1px inset'],
    ['row', '44px 56px'],
    [
        'button',
        '32px r6px rgba(255, 255, 255, 0.14) 0px 0px 0px 1px inset | rgb(237, 237, 237) on rgb(10, 10, 10) | rgb(255, 97, 102) | 24px r6px',
    ],
    ['dot', '8px rgb(61, 214, 140) | pulse 1s | rgb(102, 102, 102) 0px 0px 0px 1.5px inset | 6px'],
    ['health', '40px 40px right 4px rgb(255, 178, 36)'],
    ['meter', '3px rgb(255, 178, 36) "Geist Mono"'],
    ['share', '8px 14px 2px rgb(191, 57, 122)'],
    ['chart', '60 in 96px rgb(102, 102, 102) rgb(255, 178, 36) | rgb(102, 102, 102) "Geist Mono"'],
    ['tabs', '40px 13px 500 8px 4px 2px rgb(237, 237, 237)'],
    ['chip', '20px r999px | 20px rgb(143, 143, 143)'],
    ['ring', '24 2.5 var(--warn)'],
    ['toast', '12px 16px 8px'],
];

describe('specimen', () => {
    test.each(TOKENS)('the token row %s resolves to UI-SPEC §7', async (row, expected) => {
        // Given - the specimen drawn at 1440
        const at = await measured(1440, tokensOf);

        // Then - the row computes to its values
        expect(at[row]).toStrictEqual(expected);
    });

    test('under 720 px the gutter and the stack tighten, the breakpoints row of UI-SPEC §7', async () => {
        // Given - the specimen drawn on a phone
        const phone = await measured(390, tokensOf);

        // Then - gutter 16, stack 24
        expect(phone.breakpoints).toStrictEqual({ gutter: '16px', stack: '24px' });
    });

    test.each(COMPONENTS)('the component row %s is drawn at UI-SPEC §5', async (row, expected) => {
        // Given - the specimen drawn at 1440
        const at = await measured(1440, componentsOf);

        // Then - the row computes to its values
        expect(at[row]).toBe(expected);
    });
});
