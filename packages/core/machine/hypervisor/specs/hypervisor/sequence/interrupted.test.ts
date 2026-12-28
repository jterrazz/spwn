import { rm } from 'node:fs/promises';
import { join } from 'node:path';

import { progressingOn } from '../../../../../kernel/call/progress.ts';
import { background, withCancel } from '../../../../../kernel/confirmation/context.ts';
import { code } from '../../../__tests__/environment/contract.ts';
import { Technology } from '../../../__tests__/environment/technology.adapter.ts';
import { disk } from '../../../__tests__/hypervisor/disk.adapter.ts';
import { Lockdown } from '../../../__tests__/hypervisor/lockdown.adapter.ts';
import { none, told } from '../../../__tests__/hypervisor/told.ts';
import { over } from '../../../composition.ts';
import { interrupted, unstopped } from '../../../contract/modes.ts';

const context = background();

const marker = 'vms/vms/dev/.spwn-pending';

// value: dev, stopped, and neighbor, running, whose private boots are reserved in their own folders on a real disk;
// `hold` keeps the next stop from ever answering, as an engine that dies in it, until `letGo`.
async function reserved(network: 'behind' | 'bridged') {
    const folder = await disk('spwn-next');
    for (const name of ['dev', 'neighbor']) {
        folder.lay(`vms/vms/${name}/config.json`, '{}', 0o600);
    }
    const [tart] = told(none, folder.root);
    const fakes = new Technology({ name: 'dev' }, { name: 'neighbor', running: true })
        .leases('dev', 'behind', '192.168.64.5')
        .leases('dev', 'bridged', '10.0.0.5');
    const halt = fakes.stop.bind(fakes);
    const technology = Object.assign(fakes, {
        letGo: () => {
            fakes.stop = halt;
        },
        pending: tart.reads(folder.files).pending,
    });
    const hold = async (): Promise<void> => {
        const stopped = Promise.withResolvers<undefined>();
        technology.stop = async (asked, name) => {
            await halt(asked, name);
            stopped.resolve(undefined);
            await Promise.withResolvers<never>().promise;
        };
        await stopped.promise;
    };
    const start = {
        lockdown: new Lockdown(),
        network,
        shares: [{ folder: '/srv/work', readOnly: false, tag: 'work' }],
    };
    return { folder, hold, start, technology };
}

describe('interrupted', () => {
    test('a slow private boot publishes its boundary and cancellation after shutdown bars the bridge', async () => {
        // Given - the first boot waits and cancellation arrives as its shutdown completes
        const technology = new Technology({ name: 'dev' }).leases('dev', 'behind', '192.168.64.5');
        const [asked, cancel] = withCancel(context);
        const entered = Promise.withResolvers<undefined>();
        const release = Promise.withResolvers<undefined>();
        const boot = technology.boot.bind(technology);
        technology.boot = async (...args) => {
            entered.resolve(undefined);
            await release.promise;
            await boot(...args);
        };
        const halt = technology.stop.bind(technology);
        technology.stop = async (...args) => {
            await halt(...args);
            cancel();
        };
        const steps: string[] = [];

        // When - progress is observed during the first boot and after the interruption
        const first = over(technology).start(
            progressingOn(asked, {
                step: (word) => {
                    steps.push(word);
                },
                measure: () => undefined,
            }),
            'dev',
            { lockdown: new Lockdown(), network: 'bridged', shares: [] },
        );
        await entered.promise;
        const slow = [...steps];
        release.resolve(undefined);
        const failed = await first.then(() => false).catch(() => true);

        // Then - no bridge or second dispatch
        expect([slow, steps, failed, technology.asked(), technology.where('dev')]).toStrictEqual([
            ['private boot dev'],
            ['private boot dev', 'verify lockdown dev', 'stop private boot dev'],
            true,
            ['boot dev', 'address dev behind', 'stop dev'],
            '',
        ]);
    });

    test.each(['bridged', 'behind'] as const)(
        'a crash before the second %s boot is settled by one stop, never replayed before it',
        async (network) => {
            // Given - the old engine never returns from the private boot's stop
            const { hold, start, technology } = await reserved(network);
            const stopped = hold();
            await Promise.race([over(technology).start(context, 'dev', start), stopped]);
            technology.letGo();

            // When - the next engine starts it twice, stops it, then starts it again
            const next = over(technology);
            const refused = [
                await code(
                    next.start(context, 'dev', {
                        ...start,
                        lockdown: undefined,
                        network: 'behind',
                    }),
                ),
                await code(next.start(context, 'dev', start)),
            ];
            const before = technology.asked().length;
            await next.settle?.(context, 'dev');
            const again = await code(next.start(context, 'dev', start));

            // Then - the refusals asked nothing, and the machine runs with its neighbor left alone
            expect([refused, before, again, technology.where('dev') !== '']).toStrictEqual([
                [interrupted.code, interrupted.code],
                3,
                '',
                true,
            ]);
            expect(technology.where('neighbor')).toBe('behind');
        },
    );

    test('the doubt is not settled while the guest cannot be seen stopped', async () => {
        // Given - a guest an engine left running in its private boot, which refuses every stop
        const { start, technology } = await reserved('behind');
        await technology.pending.reserve(context, 'dev');
        await technology.boot(context, 'dev', []);
        technology.unstoppable('dev');

        // When - its owner stops it, then starts it
        const next = over(technology);
        const settled = await code(next.settle?.(context, 'dev') ?? Promise.resolve());

        // Then - the doubt stands
        expect([settled, await code(next.start(context, 'dev', start))]).toStrictEqual([
            unstopped.code,
            interrupted.code,
        ]);
    });

    test.each(['a failed lockdown', 'a failed second boot', 'a cancel'])(
        '%s leaves nothing that refuses the next start',
        async (fault) => {
            // Given - a start that ends badly in the engine that asked it
            const { folder, start, technology } = await reserved('behind');
            const [asked, cancel] = withCancel(context);
            const boot = technology.boot.bind(technology);
            let boots = 0;
            technology.boot = async (...args) => {
                boots += 1;
                if (fault === 'a failed second boot' && boots === 2) {
                    throw new Error('no boot');
                }
                await boot(...args);
                if (fault === 'a cancel' && boots === 1) {
                    cancel();
                }
            };
            const lockdown = new Lockdown(fault === 'a failed lockdown' ? 'cut' : 'locks');

            // When - it fails, then the same start is asked again
            const failed = await code(over(technology).start(asked, 'dev', { ...start, lockdown }));
            const left = [technology.where('dev'), folder.there(marker)];
            const again = await code(over(technology).start(context, 'dev', start));

            // Then - the guest was stopped, nothing was kept, and it starts
            expect([failed === '', left, again]).toStrictEqual([false, ['', false], '']);
        },
    );

    test('a guest that could not be stopped keeps the doubt', async () => {
        // Given - a guest whose lockdown fails and that refuses every stop
        const { start, technology } = await reserved('behind');
        technology.unstoppable('dev');

        // When - it is started twice
        const first = await code(
            over(technology).start(context, 'dev', { ...start, lockdown: new Lockdown('cut') }),
        );

        // Then - the first says it still runs, the second is refused for it
        expect([first, await code(over(technology).start(context, 'dev', start))]).toStrictEqual([
            unstopped.code,
            interrupted.code,
        ]);
    });

    test('the doubt belongs to one creation of a guest, never to its name', async () => {
        // Given - a guest an engine died starting, and a file no engine of this build wrote
        const { folder, start, technology } = await reserved('behind');
        await technology.pending.reserve(context, 'dev');
        folder.lay('pending-boots/anything at all', 'x', 0o600);

        // When - it is deleted with its folder and made again under the same name
        const before = await code(over(technology).start(context, 'dev', start));
        await rm(join(folder.root, 'vms/vms/dev'), { recursive: true });
        const gone = await technology.pending.held(context, 'dev');
        folder.lay('vms/vms/dev/config.json', '{}', 0o600);
        const after = await code(over(technology).start(context, 'dev', start));

        // Then - the new machine starts
        expect([before, gone, after]).toStrictEqual([interrupted.code, false, '']);
    });

    test('the check of the guests on the network stops one in doubt unread and reads the others', async () => {
        // Given - dev in doubt, neighbor on the network with no lockdown read on it
        const { technology } = await reserved('behind');
        await technology.boot(context, 'dev', []);
        await technology.pending.reserve(context, 'dev');

        // When - the guests on the network are checked
        const stopped = await over(technology).opened(context, ['dev', 'neighbor'], undefined);

        // Then - dev was stopped with its doubt settled, no lockdown read on it, and neighbor was judged
        expect([
            stopped.map((one) => one.name),
            technology.where('dev'),
            await technology.pending.held(context, 'dev'),
            technology.asked().includes('address dev bridged'),
        ]).toStrictEqual([['dev', 'neighbor'], '', false, false]);
    });

    test('a guest in doubt that cannot be stopped fails the check once the others were read', async () => {
        // Given - dev in doubt and refusing every stop, neighbor on the network unread
        const { technology } = await reserved('behind');
        await technology.boot(context, 'dev', []);
        await technology.pending.reserve(context, 'dev');
        technology.unstoppable('dev');

        // When - the guests on the network are checked
        const checked = await code(
            over(technology).opened(context, ['dev', 'neighbor'], undefined),
        );

        // Then - it is said, and neighbor was stopped all the same
        expect([checked, technology.where('dev'), technology.where('neighbor')]).toStrictEqual([
            unstopped.code,
            'behind',
            '',
        ]);
    });
});
