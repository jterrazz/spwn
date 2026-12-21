import { background } from '../../../../../kernel/confirmation/context.ts';
import { inProcess } from '../../../../../kernel/record/process.ts';
import { fake } from '../../../../hypervisor/specs/__setup__/fake.ts';
import { Technology } from '../../../../hypervisor/specs/__setup__/technology.adapter.ts';
import { own } from '../../../composition.ts';
import { keyless } from '../__setup__/keyed.ts';
import { made, sudoer } from '../__setup__/owned.ts';

describe('first', () => {
    test.each(['linux', 'macos'])(
        'a missing device key cannot create a new %s guest',
        async (system) => {
            // Given - the host cannot supply a device key for a new guest
            const technology = new Technology(
                { name: 'base', disk: 300 },
                { name: 'neighbor', disk: 10 },
            );
            if (system === 'macos') {
                technology.mac('base');
            }
            const shelf = inProcess();
            const fleet = own({
                clock: () => made,
                key: keyless,
                locks: async () => await Promise.resolve(system === 'macos'),
                open: async () => await Promise.resolve(fake(technology)),
                reach: async () => await Promise.reject(new Error('no login')),
                root: sudoer,
                shelf,
            });
            const create = fleet.calls.find((one) => one.meta().name === 'machines.create');

            // When - the request would leave an image login in place or install no key
            const reason = await create
                ?.invoke(background(), '{"name":"dev","image":"base"}')
                .then(() => '', String);

            // Then - failure precedes clone and claim
            expect([
                reason?.includes('device key'),
                technology.asked(),
                await shelf.all(background()),
            ]).toStrictEqual([true, [], []]);
        },
    );
});
