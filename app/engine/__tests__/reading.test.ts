import { planning } from '@spwn/core/engine/engine/contract/planning';
import type { Handler } from '@spwn/core/kernel/call/call';
import { background } from '@spwn/core/kernel/confirmation/context';
import { unfinished } from '@spwn/core/kernel/confirmation/counting';
import {
    diffOf,
    list,
    planOf,
    validate,
} from '@spwn/core/machine/machinefile/contract/machinefile';

import { guarded, One } from '../guarded.ts';
import { kept } from './__setup__/ground.ts';
import { names, read, settled, soon, waitsOn } from './__setup__/specimens.ts';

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
                `dev did not answer \`${program}\` within 30 seconds`,
            );
            expect(String(refused)).not.toMatch(/own|secret/u);
        },
    );

    test.each([
        ['machinefile.plan', 'dev', 90_000],
        ['machinefile.list', 'dev', 90_000],
        ['machinefile.diff', 'dev', 90_000],
        ['machinefile.validate', 'dev', 90_000],
        ['machinefile.list', 'This Mac', 30_000],
        ['machinefile.plan', 'This Mac', 30_000],
        ['machinefile.plan', 'this mac', 30_000],
        ['machinefile.plan', '', 30_000],
        ['machinefile.show', 'dev', 30_000],
    ])('%s of « %s » is cut after %i ms', async (name, machine, bound) => {
        // Given - a read that never ends, and the time each wait was given
        const waited: number[] = [];
        const silent = read(name, never);
        const [cut] = guarded(new One(), background(), {
            calls: [{ ...silent, meta: () => ({ ...silent.meta(), name }) }],
            log: kept(),
            now: () => 0,
            read: {
                grace: 30_000,
                guest: 90_000,
                idOf: names.idOf,
                wait: async (ms) => {
                    waited.push(ms);
                    await Promise.resolve();
                },
            },
        });

        // When - it is asked
        const refused = await settled(cut?.invoke(background(), JSON.stringify({ machine })));

        // Then - it waited its own bound, and says it
        expect([
            waited,
            String(refused).includes(`${name} took more than ${String(bound / 1000)} seconds`),
        ]).toStrictEqual([[bound], true]);
    });

    test('the reads given the longer bound are the calls that plan a file, by the names their contract gives them', () => {
        // Given - the calls of a Machinefile that read it whole against its machine
        const calls = [planOf, diffOf, list, validate];

        // Then - the names the engine and the terminal go by are theirs
        expect([...planning]).toStrictEqual(calls.map(({ name }) => name));
    });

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
