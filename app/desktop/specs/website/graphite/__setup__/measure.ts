import { readFileSync } from 'node:fs';
import { chromium, webkit } from 'playwright';
import type { Browser, Page } from 'playwright';

import { CLOCK, FRAME, HEIGHT } from './state.ts';
import type { Part, State, Width } from './state.ts';

/** The browsers a state is measured in, by the short name its reference is filed under. */
export const ENGINES = { cr: chromium, wk: webkit } as const;

/** The short name of a browser a state is measured in. */
export type Engine = keyof typeof ENGINES;

/**
 * What a frame measures: its own size, the place and the size of every part of it, by name, what it says, and what
 * each part marked `words` says, by its name, when one is.
 */
export type Measured = {
    readonly flat: Readonly<Record<string, number>>;
    readonly size: { readonly height: number; readonly width: number };
    readonly text: string;
    readonly words?: Readonly<Record<string, string>>;
};

/** A page opened to be measured, with every error it printed or threw since it opened. */
export type Opened = { readonly errors: string[]; readonly page: Page };

// value: how a page is drawn to be measured: one pixel a point, dark, nothing moving, in one place and one language.
const DRAWN = {
    colorScheme: 'dark',
    deviceScaleFactor: 1,
    locale: 'en-US',
    reducedMotion: 'reduce',
    timezoneId: 'UTC',
} as const;

// value: how long a page is left to settle once its fonts are loaded, in milliseconds, and the most of one part
// value: measured.
const SETTLES = 400;
const MOST = 40;

// value: the review strip of the demo, which is the owner's and no part of the window.
const REVIEW = '#strip, #qd { display: none !important; }';

/** Where the reference of a state is filed, for a browser and a width. */
export function filed(state: State, engine: Engine, width: Width): URL {
    return new URL(
        `../reference/${state.lot}/${state.id}.${engine}.${String(width)}.json`,
        import.meta.url,
    );
}

/** A browser of the measure, started. */
export async function started(engine: Engine): Promise<Browser> {
    return await ENGINES[engine].launch();
}

/** A page of a browser at a width, drawn as a measure draws, on the fixed clock, its errors kept. */
export async function opened(browser: Browser, width: Width): Promise<Opened> {
    const context = await browser.newContext({
        ...DRAWN,
        viewport: { height: HEIGHT[width], width },
    });
    const page: Page = await context.newPage();
    await page.clock.setFixedTime(CLOCK);
    const errors: string[] = [];
    page.on('pageerror', (error) => errors.push(`pageerror ${error.message}`));
    page.on('console', (message) => {
        if (message.type() === 'error') {
            errors.push(`console ${message.text()}`);
        }
    });
    return { errors, page };
}

async function settled(page: Page): Promise<void> {
    await page.locator(FRAME).first().waitFor();
    await page.evaluate(async () => {
        await document.fonts.ready;
    });
    await page.waitForTimeout(SETTLES);
}

async function pressed(page: Page, state: State): Promise<void> {
    for (const name of state.press ?? []) {
        await page.getByRole('button', { exact: true, name }).first().click();
    }
    if ((state.press ?? []).length > 0) {
        await page.waitForTimeout(SETTLES);
    }
}

/** The demo at `demo` (the path of its `index.html`) opened on a state, its review strip hidden, settled. */
export async function demoed(page: Page, demo: string, state: State): Promise<void> {
    const address = `file://${demo}`;
    await page.goto(`${address}#fresh=1`);
    await page.goto(`${address}#${state.demo}`);
    await page.reload();
    await page.addStyleTag({ content: REVIEW });
    await settled(page);
    await pressed(page, state);
}

/** The built page served at `origin` opened on a state, settled. */
export async function builtAt(page: Page, origin: string, state: State): Promise<void> {
    await page.goto(`${origin}/graphite.html${state.route}`, { waitUntil: 'load' });
    await settled(page);
    await pressed(page, state);
}

function hundredth(value: number): number {
    return Math.round(value * 100) / 100;
}

function spoken(texts: readonly string[]): string {
    return texts.join(' ').replaceAll(/\s+/gu, ' ').trim();
}

// invariant: what a page says is the text of its nodes, read in order; the rules of a style sheet or a script drawn
// invariant: inside it are no words of it, so they are never read. A part marked `words` says the texts read inside it.
async function heard(
    page: Page,
    parts: readonly Part[],
    at: 1 | 2,
): Promise<{ readonly text: string; readonly words: Readonly<Record<string, string>> }> {
    const raw = await page.evaluate(
        ({ frame, holders }) => {
            const win = document.querySelector<HTMLElement>(frame) ?? document.body;
            const held: { all: Element[]; name: string; texts: string[] }[] = holders.map(
                ([name, selector]) => ({
                    all: [...win.querySelectorAll(selector ?? '')],
                    name: name ?? '',
                    texts: [],
                }),
            );
            const texts: string[] = [];
            const walker = document.createTreeWalker(win, NodeFilter.SHOW_TEXT);
            for (let node = walker.nextNode(); node !== null; node = walker.nextNode()) {
                const tag = node.parentElement?.tagName;
                if (tag !== 'STYLE' && tag !== 'SCRIPT') {
                    texts.push(node.textContent ?? '');
                    for (const one of held.filter(({ all }) =>
                        all.some((it) => it.contains(node)),
                    )) {
                        one.texts.push(node.textContent ?? '');
                    }
                }
            }
            return { texts, words: held.map(({ name, texts: its }) => [name, its] as const) };
        },
        {
            frame: FRAME,
            holders: parts.filter((part) => part[3] === 'words').map((part) => [part[0], part[at]]),
        },
    );
    return {
        text: spoken(raw.texts),
        words: Object.fromEntries(raw.words.map(([name, texts]) => [name, spoken(texts)])),
    };
}

/** What the frame of a page measures, each part read by the reference's selector or the built page's. */
export async function measured(
    page: Page,
    parts: readonly Part[],
    side: 'built' | 'reference',
): Promise<Measured> {
    const at = side === 'reference' ? 1 : 2;
    const raw = await page.evaluate(
        ({ frame, most, wanted, where }) => {
            const win = document.querySelector<HTMLElement>(frame) ?? document.body;
            const origin = win.getBoundingClientRect();
            const flat: Record<string, number> = {};
            for (const part of wanted) {
                const drawn = [...win.querySelectorAll(part[where] ?? '')].slice(0, most);
                for (const [place, element] of drawn.entries()) {
                    const box = element.getBoundingClientRect();
                    const name = `${part[0] ?? ''}${String(place + 1).padStart(2, '0')}`;
                    flat[`${name}.x`] = box.left - origin.left;
                    flat[`${name}.y`] = box.top - origin.top;
                    flat[`${name}.w`] = box.width;
                    flat[`${name}.h`] = box.height;
                }
            }
            return { flat, size: { height: origin.height, width: origin.width } };
        },
        { frame: FRAME, most: MOST, wanted: parts.map((part) => [...part]), where: at },
    );
    const { text, words } = await heard(page, parts, at);
    return {
        flat: Object.fromEntries(
            Object.entries(raw.flat).map(([name, size]) => [name, hundredth(size)]),
        ),
        size: { height: hundredth(raw.size.height), width: hundredth(raw.size.width) },
        text,
        ...(Object.keys(words).length > 0 ? { words } : {}),
    };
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

/** The reference of a state as it was recorded for a browser and a width. */
export function recorded(state: State, engine: Engine, width: Width): Measured {
    const parsed: unknown = JSON.parse(readFileSync(filed(state, engine, width), 'utf8'));
    const read: object = typeof parsed === 'object' && parsed !== null ? parsed : {};
    const size = numbers(Reflect.get(read, 'size'));
    const text: unknown = Reflect.get(read, 'text');
    const words: unknown = Reflect.get(read, 'words');
    const said = Object.entries(typeof words === 'object' ? (words ?? {}) : {}).filter(
        (entry): entry is [string, string] => typeof entry[1] === 'string',
    );
    return {
        flat: numbers(Reflect.get(read, 'flat')),
        size: { height: size.height ?? 0, width: size.width ?? 0 },
        text: typeof text === 'string' ? text : '',
        ...(said.length > 0 ? { words: Object.fromEntries(said) } : {}),
    };
}

// invariant: a row that differs turns its state red unless a decided difference names its part, every one of its kind
// invariant: (`tile`) or the one numbered (`tile03`); the frame's size is the row `size`, and what it says the row
// invariant: `text`. What a part marked `words` says is the row `<part>.words`, which `text` never covers: only a
// invariant: decided difference naming that part does. A decided difference with no reason covers nothing.
/** The rows of a state that differ from its reference and that no decided difference covers, each as one line. */
export function differing(state: State, reference: Measured, drawn: Measured): string[] {
    const held = new Set(
        state.decided.filter(([, reason]) => reason.trim() !== '').map(([part]) => part),
    );
    const covered = (row: string): boolean => {
        const numbered = row.split('.')[0] ?? row;
        return held.has(numbered) || held.has(/^\D+/u.exec(numbered)?.[0] ?? numbered);
    };
    const flat = (measure: Measured): Record<string, number> => ({
        ...measure.flat,
        'size.h': measure.size.height,
        'size.w': measure.size.width,
    });
    const before = flat(reference);
    const after = flat(drawn);
    const rows = [...new Set([...Object.keys(before), ...Object.keys(after)])]
        .filter((row) => before[row] !== after[row] && !covered(row))
        .map(
            (row) =>
                `${row}: reference ${String(before[row] ?? 'none')}, built ${String(after[row] ?? 'none')}`,
        );
    const words = state.parts
        .filter((part) => part[3] === 'words')
        .map(([name]) => [name, reference.words?.[name], drawn.words?.[name]] as const)
        .filter(([name, want, got]) => want !== got && !covered(`${name}.words`))
        .map(
            ([name, want, got]) =>
                `${name}.words: reference "${want ?? 'none'}", built "${got ?? 'none'}"`,
        );
    const text =
        reference.text === drawn.text || covered('text')
            ? []
            : [`text: reference "${reference.text}", built "${drawn.text}"`];
    return [...rows, ...words, ...text];
}
