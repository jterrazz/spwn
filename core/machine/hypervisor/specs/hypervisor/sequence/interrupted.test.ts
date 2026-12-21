import { background } from '../../../../../kernel/confirmation/context.ts';
import { interrupted, over } from '../../../composition.ts';
import { Technology } from '../../__setup__/technology.adapter.ts';
import { disk } from '../__setup__/disk.adapter.ts';
import { Lockdown } from '../__setup__/lockdown.adapter.ts';
import { none, told } from '../__setup__/told.ts';

const context = background();

describe('interrupted', () => {
    test.each(['bridged', 'behind'] as const)(
        'a crash before the second %s boot leaves one inspection and no replay',
        async (network) => {
            // Given - the old engine never returns from the private boot's stop
            const folder = await disk('spwn-next');
            const read = {
                data: folder.root,
                folder: async () => await Promise.resolve(folder.files),
            };
            const [tart, runner] = told(none, folder.root);
            const technology = new Technology(
                { name: 'dev' },
                { name: 'neighbor', running: true },
            ).leases('dev', 'behind', '192.168.64.5');
            const tracked = Object.assign(technology, {
                pending: tart.reads(folder.files).pending,
            });
            const stopped = Promise.withResolvers<undefined>();
            const halt = technology.stop.bind(technology);
            technology.stop = async (asked, name) => {
                await halt(asked, name);
                stopped.resolve(undefined);
                await Promise.withResolvers<never>().promise;
            };
            const start = {
                network,
                lockdown: new Lockdown(),
                shares: [{ folder: '/srv/work', readOnly: false, tag: 'work' }],
            };
            const first = over(tracked).start(context, 'dev', start);
            await Promise.race([first, stopped.promise]);

            // When - two new engines check for pending boots and one tries the same start
            const pending = await interrupted(context, read);
            const repeated = await interrupted(context, read);
            const retries = [];
            for (const request of [
                { network: 'behind' as const, lockdown: undefined, shares: [] },
                start,
            ]) {
                retries.push(
                    await over(tracked)
                        .start(context, 'dev', request)
                        .then(() => '', String),
                );
            }

            // Then - the stopped guest stays stopped, the neighbor stays running and no command is replayed
            expect([
                pending,
                repeated,
                retries.every((reply) => reply.includes('inspect')),
                technology.where('dev'),
                technology.where('neighbor'),
                technology.asked(),
                runner.asked(),
            ]).toStrictEqual([
                ['dev'],
                ['dev'],
                true,
                '',
                'behind',
                ['boot dev', 'address dev behind', 'stop dev'],
                [],
            ]);
        },
    );

    test('a completed start clears only its own interruption record', async () => {
        // Given - another guest already needs inspection
        const folder = await disk('spwn-next');
        const read = { data: folder.root, folder: async () => await Promise.resolve(folder.files) };
        const [tart] = told(none, folder.root);
        const { pending } = tart.reads(folder.files);
        await pending(context, 'neighbor', true);
        const technology = new Technology({ name: 'dev' }).leases('dev', 'behind', '192.168.64.5');

        // When - both boots complete successfully
        await over(Object.assign(technology, { pending })).start(context, 'dev', {
            network: 'bridged',
            lockdown: new Lockdown(),
            shares: [],
        });

        // Then - only the completed guest is clear
        expect([await interrupted(context, read), technology.where('dev')]).toStrictEqual([
            ['neighbor'],
            'en0',
        ]);
    });
});
