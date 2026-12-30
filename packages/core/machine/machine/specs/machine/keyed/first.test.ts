import { Program } from '../../../../../kernel/command/command.ts';
import { background } from '../../../../../kernel/confirmation/context.ts';
import { inProcess } from '../../../../../kernel/record/process.ts';
import { fake } from '../../../../hypervisor/__tests__/environment/fake.ts';
import {
    hostKey,
    Technology,
} from '../../../../hypervisor/__tests__/environment/technology.adapter.ts';
import { deviceLine, KeyedGuest, keyless, lined } from '../../../__tests__/machine/keyed.ts';
import { made, sudoer } from '../../../__tests__/machine/owned.ts';
import { own } from '../../../composition.ts';
import { noKey } from '../../../contract/modes.ts';
import { store, written } from '../../../internal/infrastructure/own/record.ts';

const locks = async () => await Promise.resolve(false);
const knows = async () => await Promise.resolve(true);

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
            const before = own({
                ...host,
                key: lined(deviceLine()[0]),
                ...(fresh && { knows, locks }),
            });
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
            const after = own({ ...host, key: keyless, knows, locks });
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
                knows,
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
                .then(() => '')
                .catch(String);

            // Then - failure precedes clone and claim
            expect([
                reason?.includes(noKey.code),
                technology.asked(),
                await shelf.all(background()),
            ]).toStrictEqual([true, [], []]);
        },
    );

    test('an image made with Tart gives a machine that runs with no device key, and its owner is told what is unknown', async () => {
        // Given - base-ubuntu made by hand, and a Mac with no device key
        const technology = new Technology({ disk: 40, name: 'base-ubuntu' });
        const guest = new KeyedGuest();
        technology.inside = async (name, command) => await guest.inside(name, command);
        const fleet = own({
            clock: () => made,
            key: keyless,
            knows: async () => await Promise.resolve(false),
            locks,
            open: async () => await Promise.resolve(fake(technology)),
            reach: async () => await Promise.reject(new Error('no login')),
            root: sudoer,
            shelf: inProcess(),
        });
        const words = new Program({ calls: fleet.calls, name: 'spwn' });

        // When - a machine is made from it, then started
        const create = ['machines', 'create', 'dev', '--image', 'base-ubuntu'];
        const [exit, answer] = await words.told(background(), create);
        const [started] = await words.told(background(), ['machines', 'start', 'dev']);

        // Then - it runs, no password of it was touched, and one sentence says what Spwn will not do
        expect([exit, started, technology.where('dev')]).toStrictEqual([0, 0, 'behind']);
        expect(answer).toContain(
            'Spwn did not make the image base-ubuntu and does not know how its login was set, so it will never remove or change a password it did not set.',
        );
    });
});
