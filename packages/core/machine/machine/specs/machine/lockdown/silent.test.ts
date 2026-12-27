import { once } from 'node:events';

import { steppingOn } from '../../../../../kernel/call/stepping.ts';
import { background } from '../../../../../kernel/confirmation/context.ts';
import { bridged, lockable, order, rooted } from '../../../__tests__/machine/lockdown/lockable.ts';
import { code } from '../../../__tests__/machine/owned.ts';
import { unlocked } from '../../../contract/modes.ts';
import { closed } from '../../../internal/infrastructure/own/closing.ts';

const marker = 'as-root /usr/bin/touch /var/db/spwn/locked';

describe('silent', () => {
    // invariant: a step of a lockdown is given no time, so an agent that goes silent under one is what ends it: the
    // machine is stopped, never put on the network, and its next start closes it from the first step. The engine's turn is
    // lent all that while, so no act on another machine waits for it, and is taken back at the end.
    test.each([
        ['its closing', rooted(closed), false],
        ['its marker', marker, true],
    ])(
        'a machine whose agent goes silent during %s is stopped off the network, and closed at its next start',
        async (_when, step, asked) => {
            // Given - a guest whose agent answers nothing more from that step on, asked every 20 ms whether it lives
            const l = lockable(undefined, { every: 20, most: 3, within: 20 });
            const { inside } = l.technology;
            let silent = false;
            const turn = { lent: 0, silent: 0 };
            const context = steppingOn(background(), async (work) => {
                turn.lent += 1;
                try {
                    return await work();
                } finally {
                    turn.lent -= 1;
                }
            });
            l.technology.inside = async (name, command, signal) => {
                silent ||= command.join(' ') === step;
                if (silent && signal !== undefined) {
                    l.ran.push(command.join(' '));
                    turn.silent = turn.lent;
                    await once(signal, 'abort');
                    return { exit: 137, output: '' };
                }
                return (await inside?.(name, command, signal)) ?? { exit: 1, output: '' };
            };
            await l.host.create(context, order);

            // When - it is started, then started again with an agent that answers
            let said = '';
            const first = await code(
                l.host.start(context, 'mac-1').catch((error: unknown) => {
                    said = String(error);
                    throw error;
                }),
            );
            const left = [bridged(l.technology), l.ran.includes(marker), { ...turn }];
            l.technology.inside = inside;
            l.ran.length = 0;
            const next = await code(l.host.start(context, 'mac-1'));

            // Then - unlocked, in words that say its agent went silent; the next start runs the closing and the marker again
            expect([first, said.includes('its agent answered nothing for'), left]).toStrictEqual([
                unlocked.code,
                true,
                [['', false], asked, { lent: 0, silent: 1 }],
            ]);
            expect([
                next,
                l.ran.includes(rooted(closed)),
                l.ran.includes(marker),
                bridged(l.technology),
            ]).toStrictEqual(['', true, true, ['en0', true]]);
        },
    );
});
