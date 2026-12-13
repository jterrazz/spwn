import { afterAll, describe, expect, test } from 'vitest';

import { website } from '../graphite.specification.ts';
import { confirmKeys, failing, words } from './__setup__/checks.ts';
import { browserOf, closed, originOf } from './__setup__/drawn.ts';
import { builtAt, differing, measured, opened, recorded } from './__setup__/measure.ts';
import type { State } from './__setup__/state.ts';
import { STATES } from './__setup__/states.ts';

const SELF = STATES.find((state) => state.lot === 'harness' && state.id === 'self');

function self(): State {
    if (SELF === undefined) {
        throw new Error('the harness lists its self-test state');
    }
    return SELF;
}

async function drawn(route: string): Promise<Awaited<ReturnType<typeof opened>>> {
    const shown = await opened(await browserOf('cr'), 1440);
    await builtAt(shown.page, await originOf(website), { ...self(), route });
    return shown;
}

afterAll(closed);

describe('harness', () => {
    test('a part moved off its reference turns the state red, by that part alone', async () => {
        // Given - the self-test page with its probe moved by 4 px
        const { page } = await drawn('?moved');
        const moved = await measured(page, self().parts, 'built');
        await page.context().close();

        // Then - the probe's place is the one row that differs
        const rows = differing(self(), recorded(self(), 'cr', 1440), moved);
        expect(rows.map((row) => row.split(':')[0])).toStrictEqual(['probe01.x']);
    });

    test('a decided difference covers its part only when it says why', async () => {
        // Given - the moved probe, measured
        const { page } = await drawn('?moved');
        const moved = await measured(page, self().parts, 'built');
        await page.context().close();
        const reference = recorded(self(), 'cr', 1440);

        // Then - a reason covers it, an empty one does not
        expect(
            differing({ ...self(), decided: [['probe', 'moved on purpose']] }, reference, moved),
        ).toStrictEqual([]);
        expect(
            differing({ ...self(), decided: [['probe', ' ']] }, reference, moved).map(
                (row) => row.split(':')[0],
            ),
        ).toStrictEqual(['probe01.x']);
    });

    test('the words counted are the ones a visitor sees', async () => {
        // Given - the self-test page, with words hidden for sight, transparent words and a select
        const { page } = await drawn('');
        const count = await words(page);
        await page.context().close();

        // Then - the heading, the sentence, the cards, the chosen option and the two buttons
        expect(count).toBe(17);
    });

    test.each([
        ['', []],
        ['?bare', ['h1']],
        ['?error', ['errors']],
        ['?mac', ['mac']],
        ['?wide', ['overflow']],
        ['?lone', ['lone']],
        ['?wordy', ['words']],
    ] as const)('the page at "%s" fails the checks %j', async (route, expected) => {
        // Given - the self-test page breaking one rule on purpose
        const { errors, page } = await drawn(route);
        const failures = await failing(page, { budget: self().budget, errors });
        await page.context().close();

        // Then - the check of that rule, and that one alone, fails
        expect(failures.map((failure) => failure.split(':')[0])).toStrictEqual([...expected]);
    });

    test.each([
        ['', 'Stop', undefined, []],
        ['', 'Delete', 'harness', []],
        ['?careless', 'Stop', undefined, ['escape: the focus did not return to the opener']],
    ] as const)(
        'a confirmation at "%s" opened by %s keeps the keys: %j',
        async (route, verb, typed, expected) => {
            // Given - the self-test page and one of its confirmations
            const { page } = await drawn(route);

            // When - it is cancelled by Escape, then confirmed by Enter
            const failures = await confirmKeys(page, {
                done: async () => (await page.locator(`body[data-done="${verb}"]`).count()) > 0,
                opener: page.locator('.pg').getByRole('button', { exact: true, name: verb }),
                sheet: '.sheet',
                typed,
                verb,
            });
            await page.context().close();

            // Then - it keeps ADR-023's keys, or names the one it breaks
            expect(failures).toStrictEqual([...expected]);
        },
    );
});
