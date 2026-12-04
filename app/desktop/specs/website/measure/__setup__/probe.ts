import { readFileSync } from 'node:fs';
import { chromium, webkit } from 'playwright';
import type { Browser, Page } from 'playwright';

import { ACCEPTED, PARTS, STATES } from '../../__setup__/states.ts';
import type { State } from '../../__setup__/states.ts';

/** The browsers a state is measured in, by the short name its reference is filed under. */
export const ENGINES = { cr: chromium, wk: webkit } as const;

/** The short name of a browser a state is measured in. */
export type Engine = keyof typeof ENGINES;

/**
 * What a frame of the window measures: its own size, the place and the size of every part of it, by name, and what
 * its page and its foot say.
 */
export type Measured = {
    readonly flat: Readonly<Record<string, number>>;
    readonly size: { readonly height: number; readonly width: number };
    readonly text: string;
};

// value: how a page is drawn to be measured: one pixel a point, dark, nothing moving.
const DRAWN = { colorScheme: 'dark', deviceScaleFactor: 1, reducedMotion: 'reduce' } as const;

// value: how long a page is left to settle once it is drawn, in milliseconds, and the most of one part measured.
const SETTLES = 900;
const MOST = 14;

/** Where the reference of a state is filed, for a browser. */
export function filed(state: State, engine: Engine): URL {
    return new URL(`../reference/${state.number}-${state.id}.${engine}.json`, import.meta.url);
}

/** A browser of the measure, started. */
export async function started(engine: Engine): Promise<Browser> {
    return await ENGINES[engine].launch();
}

/** A page of a browser, of a size, drawn as a measure draws. */
export async function paged(
    browser: Browser,
    size: { readonly height: number; readonly width: number },
): Promise<Page> {
    const context = await browser.newContext({ ...DRAWN, viewport: size });
    return await context.newPage();
}

/**
 * What the frame of a window measures in a page: `frame` is where it is, and `side` which of the two selectors of
 * each part is read, the reference's or the desktop's.
 */
export async function measured(
    page: Page,
    frame: string,
    side: 'built' | 'reference',
): Promise<Measured> {
    const raw = await page.evaluate(
        ({ at, most, parts, selector }) => {
            const win = document.querySelector(selector) ?? document.body;
            const origin = win.getBoundingClientRect();
            const flat: Record<string, number> = {};
            for (const part of parts) {
                const drawn = [...win.querySelectorAll(part[at] ?? '')].slice(0, most);
                for (const [place, element] of drawn.entries()) {
                    const box = element.getBoundingClientRect();
                    const name = `${part[0] ?? ''}${String(place + 1).padStart(2, '0')}`;
                    flat[`${name}.x`] = box.left - origin.left;
                    flat[`${name}.y`] = box.top - origin.top;
                    flat[`${name}.w`] = box.width;
                    flat[`${name}.h`] = box.height;
                }
            }
            flat['bar.w'] = win.querySelector('.nav')?.getBoundingClientRect().width ?? 0;
            const said = (inside: string): string =>
                (win.querySelector<HTMLElement>(inside)?.textContent ?? '')
                    .replaceAll(/\s+/gu, ' ')
                    .trim();
            return {
                flat,
                size: { height: origin.height, width: origin.width },
                text: `${said('.page')} | ${said('.nf .eng .lb')}`,
            };
        },
        {
            at: side === 'reference' ? 1 : 2,
            most: MOST,
            parts: PARTS.map((part) => [...part]),
            selector: frame,
        },
    );
    return {
        flat: Object.fromEntries(
            Object.entries(raw.flat).map(([name, size]) => [name, hundredth(size)]),
        ),
        size: { height: hundredth(raw.size.height), width: hundredth(raw.size.width) },
        text: raw.text,
    };
}

function hundredth(value: number): number {
    return Math.round(value * 100) / 100;
}

async function dragged(page: Page, to: number): Promise<void> {
    const edge = await page.locator('.nav').boundingBox();
    await page.mouse.move((edge?.x ?? 0) + (edge?.width ?? 0), 400);
    await page.mouse.down();
    await page.mouse.move(to, 400, { steps: 8 });
    await page.mouse.up();
}

/** What the desktop measures in a state: the proof at `origin`, opened as the state asks, in a page of `size`. */
export async function built(
    browser: Browser,
    origin: string,
    asked: { readonly size: Measured['size']; readonly state: State },
): Promise<Measured> {
    const page = await paged(browser, asked.size);
    await page.goto(`${origin}/proof.html${asked.state.query}`, { waitUntil: 'load' });
    await page.locator('.nl .ni, .nav').first().waitFor();
    if (asked.state.drag !== undefined) {
        await dragged(page, asked.state.drag);
    }
    for (const name of asked.state.bar ?? []) {
        await page.locator('.bar').getByRole('button', { exact: true, name }).click();
    }
    for (const name of asked.state.press ?? []) {
        await page.locator('.page').getByRole('button', { exact: true, name }).click();
    }
    if (asked.state.type !== undefined) {
        await page.locator('.page input').first().fill(asked.state.type);
    }
    await page.mouse.move(700, 720);
    await page.waitForTimeout(SETTLES);
    return await measured(page, '.win', 'built');
}

function numbers(value: unknown): Record<string, number> {
    const flat: Record<string, number> = {};
    for (const [name, size] of Object.entries(typeof value === 'object' ? (value ?? {}) : {})) {
        if (typeof size === 'number') {
            flat[name] = size;
        }
    }
    return flat;
}

/** The reference of a state as it was recorded for a browser. */
export function recorded(state: State, engine: Engine): Measured {
    const parsed: unknown = JSON.parse(readFileSync(filed(state, engine), 'utf8'));
    const read: object = typeof parsed === 'object' && parsed !== null ? parsed : {};
    const size = numbers(Reflect.get(read, 'size'));
    const text: unknown = Reflect.get(read, 'text');
    return {
        flat: numbers(Reflect.get(read, 'flat')),
        size: { height: size.height ?? 0, width: size.width ?? 0 },
        text: typeof text === 'string' ? text : '',
    };
}

// value: the letters of a text sorted, so two texts that say the same words in another order are the same.
function worded(text: string): string {
    return (text.match(/\S/gu) ?? []).toSorted((one, other) => one.localeCompare(other)).join('');
}

// invariant: a row that differs is a regression unless a difference that was decided covers it: one that holds in
// invariant: this state and names the part of the row, every one of its kind or the one numbered. The words of the
// invariant: reference are replaced by the ones decided before the two texts are compared, so any other word that
// invariant: changes still turns the state red.
/** The rows of a state that differ from its reference and that no decided difference covers, each as one line. */
export function differing(state: State, reference: Measured, drawn: Measured): string[] {
    const held = ACCEPTED.filter((accepted) => accepted.states?.includes(state.number) ?? true);
    const covered = (row: string): boolean =>
        held.some((accepted) =>
            accepted.parts.some(
                (part) => /^\D+/u.exec(row)?.[0] === part || row.split('.')[0] === part,
            ),
        );
    const rows = [...new Set([...Object.keys(reference.flat), ...Object.keys(drawn.flat)])]
        .filter((row) => reference.flat[row] !== drawn.flat[row] && !covered(row))
        .map(
            (row) =>
                `${row}: reference ${reference.flat[row] ?? 'none'}, built ${drawn.flat[row] ?? 'none'}`,
        );
    let expected = reference.text;
    for (const [from, to] of held.flatMap((accepted) => accepted.words)) {
        expected = expected.replaceAll(from, to);
    }
    const same = held.some((accepted) => accepted.reorders === true)
        ? worded(expected) === worded(drawn.text)
        : expected === drawn.text;
    return same ? rows : [...rows, `text: reference "${expected}", built "${drawn.text}"`];
}

/** Every state measured, by its number and its id. */
export const CASES = STATES.map((state) => ({ name: `${state.number} ${state.id}`, state }));

/** The rows of a state drawn in a browser by the proof at `origin` that differ from its reference, none covered. */
export async function off(origin: string, state: State, engine: Engine): Promise<string[]> {
    const reference = recorded(state, engine);
    const browser = await started(engine);
    try {
        const drawn = await built(browser, origin, { size: reference.size, state });
        return differing(state, reference, drawn);
    } finally {
        await browser.close();
    }
}
