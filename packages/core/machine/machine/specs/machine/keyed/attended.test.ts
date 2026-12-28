import { background } from '../../../../../kernel/confirmation/context.ts';
import type { Context } from '../../../../../kernel/confirmation/context.ts';
import { inProcess } from '../../../../../kernel/record/process.ts';
import { fake } from '../../../../hypervisor/__tests__/environment/fake.ts';
import { Technology } from '../../../../hypervisor/__tests__/environment/technology.adapter.ts';
import { owned, pinned } from '../../../__tests__/machine/owned.ts';
import type { Said, Shell } from '../../../internal/application/gateway/guest.ts';
import { attended, halted } from '../../../internal/infrastructure/own/attended.ts';
import { written } from '../../../internal/infrastructure/own/record.ts';

const context = background();

// value: a machine that runs, dialed, over a connection whose commands never end by themselves; `closed` answers
// whether that connection was closed.
async function running() {
    const technology = new Technology({ disk: 20, name: 'base' }).leases(
        'dev',
        'behind',
        '192.168.64.7',
    );
    const host = owned(technology, inProcess());
    const never = Promise.withResolvers<Said>();
    let closed = false;
    host.reach = async (): Promise<Shell> =>
        await Promise.resolve({
            close: async () => {
                closed = true;
                await Promise.resolve();
            },
            run: async () => await never.promise,
        });
    const order = { ephemeral: false, id: 'dev', image: 'base', mounts: [], name: 'dev' };
    const size = { cpus: 0, disk: 0, memory: 0 };
    await host.create(context, { ...order, network: 'nat', size });
    await host.book.amend(context, 'dev', (kept) =>
        written({
            ...(kept ?? { id: 'dev', image: '', made: '', name: 'dev', system: '' }),
            host_key: pinned,
        }),
    );
    await host.start(context, 'dev');
    const shell = await host.dial(context, 'dev', 'the print');
    return { closed: () => closed, host, shell };
}

async function said(run: Promise<unknown>): Promise<string> {
    return await run
        .then(() => 'ended')
        .catch((error: unknown) => (error instanceof Error ? error.message : String(error)));
}

describe('attended', () => {
    test('a command in a machine Spwn stops is answered at once, and so is the next one', async () => {
        // Given - a command that runs in a machine whose connection never says it ended
        const { closed, host, shell } = await running();
        const run = said(shell.run(context, ['sleep', '3600']));

        // When - Spwn stops the machine, then another command is asked of the same connection
        await host.stop(context, 'dev');
        const first = await run;
        const next = await said(shell.run(context, ['true']));

        // Then - both say the machine stopped, and the connection is let go
        expect([first, next, closed()]).toStrictEqual([halted, halted, true]);
    });

    test('a list that cannot be read, or that still names the machine running, ends no command and refuses no next one', async () => {
        // Given - two commands of one shell in a machine, on a hypervisor whose list fails the first time it is read
        const technology = new Technology({ name: 'dev', running: true });
        const ending = Promise.withResolvers<Said>();
        const [lookedOnce, again] = [Promise.withResolvers<true>(), Promise.withResolvers<true>()];
        const lookedTwice = Promise.withResolvers<true>();
        let looks = 0;
        const looked: boolean[] = [];
        const opened = fake(technology);
        const host = {
            open: async () =>
                await Promise.resolve({
                    ...opened,
                    guests: async (asked: Context) => {
                        looks += 1;
                        if (looks === 1) {
                            throw new Error('no list');
                        }
                        return await opened.guests(asked);
                    },
                }),
            watch: async (_asked: Context, changed: () => Promise<boolean>) => {
                looked.push(await changed());
                lookedOnce.resolve(true);
                await again.promise;
                looked.push(await changed());
                lookedTwice.resolve(true);
            },
            watchSignal: () => new AbortController().signal,
        };
        const shell = attended(
            host,
            { context, name: 'dev' },
            {
                close: async () => {
                    await Promise.resolve();
                },
                run: async () => await ending.promise,
            },
        );
        const run = said(shell.run(context, ['make']));

        // When - one more is asked once the list failed, and both end after the list was read
        await lookedOnce.promise;
        const next = said(shell.run(context, ['make', 'again']));
        again.resolve(true);
        await lookedTwice.promise;
        ending.resolve({ errors: '', exit: 0, output: new Uint8Array() });
        const ended = await Promise.all([run, next]);

        // Then - no look was a proof, and both commands end as they chose to
        expect([ended, new Set(looked)]).toStrictEqual([['ended', 'ended'], new Set([false])]);
    });
});
