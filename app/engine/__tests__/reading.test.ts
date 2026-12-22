import type { Handler } from '@spwn/core/kernel/call/call';
import { background } from '@spwn/core/kernel/confirmation/context';
import { unfinished } from '@spwn/core/kernel/confirmation/counting';

import { guarded, One } from '../guarded.ts';
import { kept } from './__setup__/ground.ts';
import { read, settled, soon, waitsOn } from './__setup__/specimens.ts';

// value: a bound that is never reached.
async function never(): Promise<void> {
    await Promise.withResolvers<undefined>().promise;
}

describe('reading', () => {
    // invariant: the refusal names the program waited for, never the `env` that sets its language, nor a word it is given.
    test.each([
        [['apt', 'show', 'own'], 'apt'],
        [['env', 'LC_ALL=C', 'apt-cache', 'show', 'own'], 'apt-cache'],
        [['env', '-u', 'LC_ALL', 'LC_MESSAGES=C', '/usr/bin/apt-get', 'install', 'own'], 'apt-get'],
        [['/usr/bin/env', 'OWN=/a/secret'], 'env'],
    ])(
        'a read cut while a machine had not answered %j says it waited for %s',
        async (command, program) => {
            // Given - a read that waits for a machine, cut at its bound
            const [cut] = guarded(new One(), background(), {
                calls: [waitsOn('dev', ...command)],
                log: kept(),
                now: () => 0,
                read: { grace: 30_000, wait: soon },
            });

            // Then - its refusal names it
            const refused = await settled(cut?.invoke(background(), '{}'));
            expect(String(refused)).toContain(
                `30000 ms: dev had answered 0 commands, and not \`${program}\` yet`,
            );
            expect(String(refused)).not.toMatch(/own|secret/u);
        },
    );

    test('a read that could not finish in time ends with why, even when its parts made an answer of it', async () => {
        // Given - a read whose part says its work goes on, then answers as if it had read everything
        const why = new Error('the lists are still coming');
        const half: Handler = {
            ...read('half', never),
            invoke: async (context) => {
                await Promise.resolve();
                unfinished(context, why);
            },
        };
        const [reading] = guarded(new One(), background(), {
            calls: [half],
            log: kept(),
            now: () => 0,
            read: { grace: 1000, wait: never },
        });

        // When - it is asked
        const refused: unknown = await reading
            ?.invoke(background(), '{}')
            .catch((error: unknown) => error);

        // Then - the caller is told why
        expect(refused).toBe(why);
    });
});
