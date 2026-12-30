import { background } from '../../../../../kernel/confirmation/context.ts';
import { inProcess } from '../../../../../kernel/record/process.ts';
import { Technology } from '../../../../hypervisor/__tests__/environment/technology.adapter.ts';
import { code, owned, printed, sudoer } from '../../../__tests__/machine/owned.ts';
import type { Host } from '../../../internal/infrastructure/own/host.ts';
import { written } from '../../../internal/infrastructure/own/record.ts';
import type { Record } from '../../../internal/infrastructure/own/record.ts';

const context = background();

const order = {
    ephemeral: false,
    id: 'mac-1',
    image: 'mine',
    mounts: [],
    name: 'mac-1',
    network: 'nat',
    size: { cpus: 0, disk: 0, memory: 0 },
} as const;

// value: a Mac whose image `mine` says what `policy` says now, and whether mac-1 had its password taken away.
function ground(policy: { locked: boolean }) {
    const technology = new Technology({ disk: 256, name: 'mine' })
        .mac('mine')
        .leases('mac-1', 'behind', '192.168.64.5');
    const ran: string[] = [];
    technology.inside = async (_name, command) => {
        const line = command.join(' ');
        ran.push(line);
        return await Promise.resolve({
            exit: 0,
            output: line.endsWith('ssh_host_ed25519_key.pub') ? `${printed}\n` : '',
        });
    };
    const host: Host = owned(technology, inProcess());
    host.locks = async () => await Promise.resolve(policy.locked);
    host.keys = {
        install: async () => await Promise.resolve([]),
        prove: async () => {
            await Promise.resolve();
        },
    };
    host.root = sudoer;
    const locked = (): boolean => ran.some((line) => line.includes('-authonly admin admin'));
    return { host, locked, ran };
}

async function changed(host: Host, change: Partial<Record>): Promise<void> {
    await host.book.amend(context, 'mac-1', (kept) => {
        if (kept === undefined) {
            throw new Error('mac-1 has no record');
        }
        return written({ ...kept, ...change });
    });
}

// value: a record as an engine wrote it before the policy was kept on it.
async function unkept(host: Host): Promise<void> {
    await host.book.amend(context, 'mac-1', (kept) => {
        const { lockdown: _policy, ...earlier } = kept ?? {
            id: '',
            image: '',
            made: '',
            name: '',
            system: '',
        };
        return written(earlier);
    });
}

describe('policy', () => {
    test.each([true, false])(
        'a machine made with a lockdown %p keeps it whatever its image says since',
        async (made) => {
            // Given - a machine made from an image, since replaced or deleted
            const policy = { locked: made };
            const { host, locked } = ground(policy);
            await host.create(context, order);
            policy.locked = !made;

            // When - it is started
            const started = await code(host.start(context, 'mac-1'));

            // Then - it starts as it was made
            expect([started, locked()]).toStrictEqual(['', made]);
        },
    );

    test('a machine made before the policy was kept gets it at its next start', async () => {
        // Given - a record with no policy, and its image still there
        const policy = { locked: true };
        const { host, locked, ran } = ground(policy);
        await host.create(context, order);
        await unkept(host);

        // When - it is started, its image deleted, and it is started again
        await host.start(context, 'mac-1');
        await host.stop(context, 'mac-1');
        policy.locked = false;
        ran.length = 0;
        await host.start(context, 'mac-1');

        // Then - it is locked down again
        expect(locked()).toBe(true);
    });

    test('a bridged machine whose image is gone is still locked down', async () => {
        // Given - a record with no policy that says bridged, which only a locked image was ever given
        const { host, locked } = ground({ locked: true });
        await host.create(context, order);
        await unkept(host);
        await changed(host, { network: 'bridged' });
        host.locks = async () => await Promise.resolve(false);

        // When - it is started
        await code(host.start(context, 'mac-1'));

        // Then - its password was taken away before anything else
        expect(locked()).toBe(true);
    });
});
