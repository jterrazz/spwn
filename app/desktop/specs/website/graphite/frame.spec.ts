import { afterAll, describe, expect, test } from 'vitest';

import { website } from '../website.specification.ts';
import { noGenericMac, overflows } from './__setup__/checks.ts';
import { browserOf, closed, originOf } from './__setup__/drawn.ts';
import { builtAt, opened } from './__setup__/measure.ts';
import type { Opened } from './__setup__/measure.ts';
import { STATES } from './__setup__/states.ts';

// invariant: the frame holds the v9 checks the page column cannot void: no error printed or thrown, no generic "Mac"
// invariant: in its text, a title, an aria-label or the page's title, nothing scrolling sideways. The h1, the lone
// invariant: card and the word budget are the page lots'; the checks spec skips a page marked unbuilt, this does not.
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
        // Given - the shell state drawn by the graphite build, its page column still unbuilt
        const { errors, page } = await opened(await browserOf(engine), width);
        await builtAt(page, await originOf(website), state);
        const failures = await frameFailing(page, errors);
        await page.context().close();

        // Then - no error, no generic Mac, nothing sideways
        expect(failures).toStrictEqual([]);
    });
});
