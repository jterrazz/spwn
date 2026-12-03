import { settled } from '@spwn/test/double';

import { sizing, within } from '../../../internal/infrastructure/timer/bound.ts';
import { context } from '../__setup__/said.ts';

// value: a wait of so many milliseconds of this host's clock.
async function waited(milliseconds: number): Promise<void> {
    await new Promise((resolve) => {
        setTimeout(resolve, milliseconds);
    });
}

describe('bound', () => {
    afterEach(settled);

    test('a cache is sized for 30 seconds of the host clock before it is named too slow', () => {
        // Then - the bound the extension sizes each cache within is thirty seconds
        expect(sizing).toBe(30_000);
    });

    test('a bound of the host clock has not passed before its time, and has passed and ended its context after', async () => {
        // Given - a bound of 20 ms on an open context
        const [bounded, passed] = within(20)(context);

        // Then - before its time it has not passed and the context it bounds runs on
        expect([passed(), bounded.signal.aborted]).toStrictEqual([false, false]);

        // When - its time goes by
        await waited(80);

        // Then - it has passed, and the context it bounds has ended
        expect([passed(), bounded.signal.aborted]).toStrictEqual([true, true]);
    });

    test('a bound ends with the context it bounds, and has not passed for that', () => {
        // Given - a bound of a minute on a context that is then ended
        const asked = new AbortController();
        const [bounded, passed] = within(60_000)({ signal: asked.signal, values: context.values });

        // When - the context it bounds ends
        asked.abort();

        // Then - the bounded context has ended, and the bound has not passed
        expect([passed(), bounded.signal.aborted]).toStrictEqual([false, true]);
    });
});
