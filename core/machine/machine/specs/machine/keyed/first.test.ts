import { background } from '../../../../../kernel/confirmation/context.ts';
import { inProcess } from '../../../../../kernel/record/process.ts';
import { fake } from '../../../../hypervisor/specs/__setup__/fake.ts';
import { hostKey, Technology } from '../../../../hypervisor/specs/__setup__/technology.adapter.ts';
import { own } from '../../../composition.ts';
import { store, written } from '../../../internal/infrastructure/own/record.ts';
import { deviceLine, KeyedGuest, keyless, lined } from '../__setup__/keyed.ts';
import { made, sudoer } from '../__setup__/owned.ts';

const locks = async () => await Promise.resolve(false);

describe('first', () => {
    test.each([true, false])(
        'a lost key blocks the first Linux login and leaves a previous login alone, first boot %s',
        async (fresh) => {
            // Given - a new Linux guest or one with a host key pinned by a previous boot
            const technology = new Technology({ name: 'ubuntu', disk: 40 });
            const guest = new KeyedGuest();
            technology.inside = async (name, command) => await guest.inside(name, command);
            const hypervisor = fake(technology);
            const host = {
                clock: () => made,
                open: async () => await Promise.resolve(hypervisor),
                reach: async () => await Promise.reject(new Error('no login')),
                root: sudoer,
                shelf: inProcess(),
            };
            const before = own({ ...host, key: lined(deviceLine()[0]), ...(fresh && { locks }) });
            await before.calls
                .find((one) => one.meta().name === 'machines.create')
                ?.invoke(background(), '{"name":"dev","image":"ubuntu"}');

            if (!fresh) {
                host.shelf.plant(
                    store.name,
                    'dev',
                    written({
                        host_key: hostKey,
                        id: 'dev',
                        image: 'ubuntu',
                        made: made.toJSON(),
                        name: 'dev',
                        network: 'nat',
                        system: 'linux',
                    }),
                );
            }

            // When - the next engine can no longer supply that key
            const after = own({ ...host, key: keyless, locks });
            await after.calls
                .find((one) => one.meta().name === 'machines.start')
                ?.invoke(background(), '{"name":"dev"}')
                .catch(() => undefined);

            // Then - the first boot is refused and an already pinned guest can still start
            const guests = await hypervisor.guests(background());
            const running = guests.find((one) => one.name === 'dev')?.running;
            expect(running).toBe(!fresh);
        },
    );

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
