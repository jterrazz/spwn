import { notMade } from '../../../../../engine/system/contract/errors.ts';
import type { Admin } from '../../../../../engine/system/contract/root.ts';
import { background } from '../../../../../kernel/confirmation/context.ts';
import type { Context } from '../../../../../kernel/confirmation/context.ts';
import { inProcess, Process } from '../../../../../kernel/record/process.ts';
import type { Row } from '../../../../../kernel/record/record.ts';
import {
    hostKey,
    Technology,
} from '../../../../hypervisor/__tests__/environment/technology.adapter.ts';
import { ownKey } from '../../../__tests__/machine/lockdown/lockable.ts';
import { another, code, owned, sudoer } from '../../../__tests__/machine/owned.ts';
import type { Order } from '../../../internal/domain/machine.ts';
import { written } from '../../../internal/infrastructure/own/record.ts';

const context = background();

// value: a memory held in this process that counts how many times a store is listed.
class Counted extends Process {
    reads = 0;

    override async list(asked: Context, store: string): Promise<readonly Row[]> {
        this.reads += 1;
        return await super.list(asked, store);
    }
}

const order: Order = {
    ephemeral: false,
    image: 'base',
    id: 'dev',
    mounts: [],
    name: 'dev',
    network: 'nat',
    size: { cpus: 0, disk: 0, memory: 0 },
};

const step: Admin = {
    command: { args: ['/var/db/spwn/mac.pub', '/var/db/spwn/admin.keys'], program: '/bin/cp' },
    does: "put this Mac's key in for admin",
};

describe('pin', () => {
    test('a print handed for a guest with no record is refused as not made, and no record is written', async () => {
        // Given - the engine's own machines, none made
        const host = owned(new Technology({ disk: 20, name: 'base' }), inProcess());

        // When - a guest Spwn never made is pinned
        const said = await code(
            host.pin(context, 'byhand', { errors: '', exit: 0, output: `${hostKey}\n` }),
        );

        // Then - refused as not made, and it holds no record
        expect([said, await host.made(context, 'byhand')]).toStrictEqual([notMade.code, false]);
    });

    test("a boot pins the guest's host key before this Mac's key is put in, and writes Spwn's ssh files at its first pin alone", async () => {
        // Given - a machine made, with a key of this Mac, every line run in its guest said
        const technology = new Technology({ disk: 20, name: 'base' });
        const ran: string[] = [];
        technology.inside = async (_name, command) => {
            const line = command.join(' ');
            ran.push(line);
            return await Promise.resolve({
                exit: 0,
                output: line.startsWith('/bin/cat') ? `${hostKey}\n` : '',
            });
        };
        const host = owned(technology, inProcess());
        let spells = 0;
        host.spell = async () => {
            spells += 1;
            await Promise.resolve();
        };
        host.keys = {
            install: async () => await Promise.resolve([step]),
            prove: async () => {
                await Promise.resolve();
            },
        };
        host.root = sudoer;
        await host.create(context, order);

        // When - it is started, stopped and started again
        await host.start(context, 'dev');
        const first = [[...ran], spells];
        await host.stop(context, 'dev');
        await host.start(context, 'dev');

        // Then - its own host key made, then the print, on the disk, before the key; the files written at the first pin, not the second
        expect([first, spells]).toStrictEqual([
            [
                [
                    ...ownKey,
                    '/bin/cat /etc/ssh/ssh_host_ed25519_key.pub',
                    '/bin/sync',
                    'as-root /bin/cp /var/db/spwn/mac.pub /var/db/spwn/admin.keys',
                ],
                1,
            ],
            1,
        ]);
    });

    test('a line outside the host key grammar is no pinned key, and the memory is never read for it', async () => {
        // Given - a machine pinned, over a memory that counts its reads
        const shelf = new Counted();
        const host = owned(new Technology({ disk: 20, name: 'base' }), shelf);
        await host.create(context, order);
        await host.book.amend(context, 'dev', (kept) =>
            written({
                ...(kept ?? { id: 'dev', image: '', made: '', name: 'dev', system: '' }),
                host_key: hostKey,
            }),
        );
        const before = shelf.reads;

        // When - lines outside the grammar are asked, then the key pinned
        const outside = [];
        for (const line of [
            '',
            'ssh-ed25519 AAAA',
            `${hostKey}\nevil`,
            `ssh-rsa ${hostKey.slice(12)}`,
        ]) {
            outside.push(await host.pinnedKey(context, line));
        }
        const read = shelf.reads - before;

        // Then - none is pinned and none read the memory; the key pinned is, by one read
        expect([
            outside,
            read,
            await host.pinnedKey(context, hostKey),
            shelf.reads - before,
        ]).toStrictEqual([[false, false, false, false], 0, true, 1]);
    });

    test('a host key in the grammar that no record of a machine pins is no pinned key, so the agent signs nothing for it', async () => {
        // Given - a machine whose record pins one key, and the memory with no record at all
        const shelf = inProcess();
        const host = owned(new Technology({ disk: 20, name: 'base' }), shelf);
        const empty = owned(new Technology({ disk: 20, name: 'base' }), inProcess());
        await host.create(context, order);
        await host.book.amend(context, 'dev', (kept) =>
            written({
                ...(kept ?? { id: 'dev', image: '', made: '', name: 'dev', system: '' }),
                host_key: hostKey,
            }),
        );

        // When - another key of the grammar is asked of each, and the key pinned of the empty one
        const said = [
            await host.pinnedKey(context, another),
            await empty.pinnedKey(context, another),
            await empty.pinnedKey(context, hostKey),
        ];

        // Then - none is pinned: the records alone pin a key
        expect([said, await host.pinnedKey(context, hostKey)]).toStrictEqual([
            [false, false, false],
            true,
        ]);
    });
});
