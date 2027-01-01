import type { Dialled } from '@spwn/core/kernel/command/lines';
import { describe, expect, test } from 'vitest';

import { patient, silence } from '../patient.ts';

// value: a connection whose far side says what it is given, then nothing, and whether it was closed.
function saying(...chunks: readonly string[]): { readonly connection: Dialled; closed: boolean } {
    const left = [...chunks];
    const side = {
        closed: false,
        connection: {
            close: () => {
                side.closed = true;
            },
            read: async () => {
                const chunk = left.shift();
                return chunk === undefined
                    ? await Promise.withResolvers<never>().promise
                    : new TextEncoder().encode(chunk);
            },
            write: () => undefined,
        },
    };
    return side;
}

describe('patient', () => {
    test('a side that says nothing is given up on, and told from one that began to speak', async () => {
        // Given - a side that never speaks, and one that says it is alive, then no more
        const [mute, cut] = [saying(), saying('{}\n')];
        const asked = patient(
            async (path) => await Promise.resolve((path === 'mute' ? mute : cut).connection),
            20,
        );

        // When - both are read
        const first = await asked.dial('mute');
        const silent = await first.read().catch(String);
        const unheard = asked.unheard();
        const second = await asked.dial('cut');
        await second.read();
        const lost = await second.read().catch(String);

        // Then - both end as lost and are closed, and only the first was never heard
        expect(
            [silent, lost].map((one) => String(one).includes('says nothing more')),
        ).toStrictEqual([true, true]);
        expect([unheard, asked.unheard()]).toStrictEqual([true, false]);
        expect([mute.closed, cut.closed]).toStrictEqual([true, true]);
    });

    test('a guest waits through three lost signs of life', () => {
        // Given - the Mac says it is alive every five seconds
        const sign = 5000;

        // Then - three of them fit in the wait
        expect(silence).toBeGreaterThan(3 * sign);
    });
});
