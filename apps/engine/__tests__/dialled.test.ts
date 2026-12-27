import { statusOf } from '@spwn/core/engine/engine/contract';
import { bind } from '@spwn/core/kernel/call/call';
import type { Handler } from '@spwn/core/kernel/call/call';
import { remote } from '@spwn/core/kernel/command/wire';
import { background, withCancel } from '@spwn/core/kernel/confirmation/context';

import { dialled } from '../dialled.ts';
import { serve } from '../serve.ts';
import { unbound } from '../unbound.ts';
import { cleared, grounded, kept } from './__setup__/ground.ts';

const came = process.cwd();
const user = process.getuid?.() ?? -1;
const kibibyte = 1024;

afterEach(() => {
    process.chdir(came);
    cleared();
});

// value: the status, whose number is how many bytes of input reached the engine.
const status = bind(statusOf, async () => await Promise.reject(new Error('never asked')));
const measuring: Handler = {
    invoke: async (_context, input) =>
        await Promise.resolve({ open: true, pid: input.length, since: '', socket: '' }),
    meta: () => status.meta(),
};

describe('dialled', () => {
    // invariant: a system takes a long request a part at a time, so what it did not take at once is written as it
    // drains, and a request of any length arrives whole.
    test.each([64, 256, 1024, 20 * 1024])(
        'a request of %i KiB arrives whole and is answered',
        async (size) => {
            // Given - an engine that answers how much it was asked
            const g = await grounded();
            process.chdir(g.p.state);
            const bound = await g.p.bound(g.folder);
            if ('refused' in bound) {
                throw bound.refused;
            }
            const [context, cancel] = withCancel(background());
            const ended = serve(context, bound.listener, {
                calls: [measuring],
                log: kept(),
                now: () => g.local.now(),
                peer: g.local.peer,
                user,
            });

            // When - the command line's own dial asks it with an input of that size
            const input = JSON.stringify({ said: 'a'.repeat(size * kibibyte) });
            const calling = remote(status.meta(), async () => await dialled(g.p.socket()));
            const answer = await Promise.race([
                calling.invoke(background(), input, () => undefined),
                Bun.sleep(4000).then(() => 'no answer'),
            ]);
            cancel();
            await ended;
            await unbound(g.folder, bound.listener, bound.made);
            await g.folder.close();

            // Then - every byte of it reached the engine
            expect(answer).toMatchObject({ pid: input.length });
        },
    );
});
