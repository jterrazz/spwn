import { afterAll, describe, expect, test } from 'vitest';

import { website } from '../website.specification.ts';
import { noGenericMac, overflows } from './__setup__/checks.ts';
import { browserOf, closed } from './__setup__/drawn.ts';
import { opened } from './__setup__/kept.ts';
import { builtAt, measured, recorded } from './__setup__/measure.ts';
import type { Engine, Opened } from './__setup__/measure.ts';
import type { State, Width } from './__setup__/state.ts';
import { STATES } from './__setup__/states.ts';

// invariant: the frame holds the v9 checks the page column cannot void: no error printed or thrown, no generic "Mac"
// invariant: in its text, a title, an aria-label or the page's title, nothing scrolling sideways. The h1, the lone
// invariant: card and the word budget are the page lots'.
async function frameFailing(page: Opened['page'], errors: readonly string[]): Promise<string[]> {
    const failures: string[] = [];
    if (errors.length > 0) {
        failures.push(`errors: ${errors.join(' / ')}`);
    }
    const mac = await noGenericMac(page);
    if (mac !== null) {
        failures.push(`mac: "${mac}"`);
    }
    if (await overflows(page)) {
        failures.push('overflow: the page scrolls sideways');
    }
    return failures;
}

// value: the last words of the top bar, where the page column starts in the demo's reading order.
const FRAME_END = '⌘K';
// invariant: the frame says the demo's words: the built text starts with the
// invariant: reference's text cut where the page column starts, right after the top bar's ⌘K, and a page drawn in the
// invariant: column follows it. The `text` decided difference covers the page column alone, since this holds every
// invariant: word before it; the page's own words are its lot's measure.
function wordsFailing(state: State, engine: Engine, width: Width, built: string): string[] {
    const reference = recorded(state, engine, width).text;
    const end = reference.indexOf(FRAME_END);
    const frame = end === -1 ? reference : reference.slice(0, end + FRAME_END.length);
    const framed = built === frame || built.startsWith(`${frame} `);
    return framed ? [] : [`words: reference "${frame}", built "${built}"`];
}

const CASES = STATES.filter((state) => state.lot === 'shell').flatMap((state) =>
    (['cr', 'wk'] as const).flatMap((engine) =>
        state.widths.map((width) => ({
            engine,
            name: `shell ${state.id} ${engine} ${String(width)}`,
            state,
            width,
        })),
    ),
);

afterAll(closed);

describe('frame', () => {
    test.each(['cr', 'wk'] as const)(
        'the server gives %s its proof address before a page opens',
        async (engine) => {
            // Given - the address of this file's running server
            const address = new URL('/proof.html?foundation', website.origin);
            const { page } = await opened(await browserOf(engine), 1440);

            // Then - this browser reaches that exact address and draws the frame
            const response = await page.goto(address.href);
            await page.locator('.win').first().waitFor();
            const drawn = page.url();
            await page.context().close();
            expect([response?.status(), drawn]).toStrictEqual([200, address.href]);
        },
    );

    test('every shell state is checked at both widths but the drawer, which a phone opens alone', () => {
        // Given - the cases formed from the shell's states

        // Then - each state at its widths, in both engines
        expect(CASES.map(({ name }) => name)).toStrictEqual([
            'shell drawer cr 390',
            'shell drawer wk 390',
            'shell overview cr 1440',
            'shell overview cr 390',
            'shell overview wk 1440',
            'shell overview wk 390',
            'shell machine cr 1440',
            'shell machine cr 390',
            'shell machine wk 1440',
            'shell machine wk 390',
        ]);
    });

    test.each(CASES)('$name holds the frame checks', async ({ engine, state, width }) => {
        // Given - the shell state drawn by the proof build
        const { errors, page } = await opened(await browserOf(engine), width);
        await builtAt(page, website.origin, state);
        const drawn = await measured(page, [], 'built');
        const failures = [
            ...(await frameFailing(page, errors)),
            ...wordsFailing(state, engine, width, drawn.text),
        ];
        await page.context().close();

        // Then - no error, no generic Mac, nothing sideways, and the frame's words are the demo's
        expect(failures).toStrictEqual([]);
    });
});
