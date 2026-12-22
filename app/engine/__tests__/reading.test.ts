import { background } from '@spwn/core/kernel/confirmation/context';

import { guarded, One } from '../guarded.ts';
import { kept } from './__setup__/ground.ts';
import { settled, soon, waitsOn } from './__setup__/specimens.ts';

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
});
