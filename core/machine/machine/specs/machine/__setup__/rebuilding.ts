import { Program } from '../../../../../kernel/command/command.ts';
import { background } from '../../../../../kernel/confirmation/context.ts';
import { inProcess } from '../../../../../kernel/record/process.ts';
import { fake } from '../../../../hypervisor/specs/__setup__/fake.ts';
import { Technology } from '../../../../hypervisor/specs/__setup__/technology.adapter.ts';
import { over } from '../../../composition.ts';
import { Host } from '../../../internal/infrastructure/own/host.ts';
import { store, written } from '../../../internal/infrastructure/own/record.ts';

function initial(running: boolean, pin: string, disk: number) {
    const shelf = inProcess();
    const technology = new Technology(
        { name: 'base', disk: 10, identity: 'base-disk' },
        { name: 'dev', disk, running, identity: 'original-disk' },
    );
    shelf.plant(
        store.name,
        'dev',
        written({
            id: 'dev',
            name: 'Workshop',
            made: '2026-01-01T00:00:00Z',
            image: 'before',
            guest: 'original-disk',
            completed: '2026-01-01T00:01:00.000Z',
            system: 'linux',
            ephemeral: true,
            network: 'nat',
            host_key: pin,
        }),
    );
    return { shelf, technology };
}

export function rebuilding(running = false, pin = '', disk = 40, boot = 50) {
    const { shelf, technology } = initial(running, pin, disk);
    const host = new Host({
        open: async () => await Promise.resolve(fake(technology)),
        clock: () => new Date('2026-01-03T00:00:00Z'),
        shelf,
        boot,
        look: 1,
        grace: 50,
    });
    const { calls } = over(host, [], {});
    const program = new Program({ calls, name: 'spwn' });
    const controller = new AbortController();
    const context = { ...background(), signal: controller.signal };
    const ask = async (...words: string[]) => await program.told(context, ['machines', ...words]);
    return { ask, calls, context, host, shelf, technology };
}
