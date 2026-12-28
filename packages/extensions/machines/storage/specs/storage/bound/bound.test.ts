import { settled } from '@spwn/test/double';

import { context } from '../../../__tests__/storage/said.ts';
import { sizing, within } from '../../../internal/infrastructure/timer/bound.ts';

// value: the end of a context, waited for.
async function ended(signal: AbortSignal): Promise<void> {
    await new Promise((resolve) => {
        signal.addEventListener('abort', resolve, { once: true });
    });
}

describe('bound', () => {
    afterEach(settled);

    test('a cache is sized for 30 seconds of the host clock before it is named too slow', () => {
        // Given - the bound the extension sizes each cache within
        const bound = sizing;

        // Then - it is thirty seconds
        expect(bound).toBe(30_000);
    });

    test('a bound of the host clock has not passed before its time, and has passed and ended its context after', async () => {
        // Given - a bound of 20 ms on an open context, read before its time
        const [bounded, passed] = within(20)(context);
        const before = [passed(), bounded.signal.aborted];

        // When - its time goes by, and the context it bounds ends
        await ended(bounded.signal);

        // Then - before its time it had not passed, and after it has passed and its context has ended
        expect(before).toStrictEqual([false, false]);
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
