import { notMade } from '../../../../../engine/system/contract/errors.ts';
import type { Admin } from '../../../../../engine/system/contract/root.ts';
import { background } from '../../../../../kernel/confirmation/context.ts';
import { inProcess } from '../../../../../kernel/record/process.ts';
import {
    hostKey,
    Technology,
} from '../../../../hypervisor/specs/hypervisor/__setup__/technology.adapter.ts';
import type { Order } from '../../../internal/domain/machine.ts';
import { written } from '../../../internal/infrastructure/own/record.ts';
import { code, owned, sudoer } from '../__setup__/owned.ts';

const context = background();

const order: Order = {
    ephemeral: false,
    image: 'base',
    mounts: [],
    name: 'dev',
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

        // Then - the print before the key at each boot; the files written at the first pin, not the second
        expect([first, spells]).toStrictEqual([
            [
                [
                    '/bin/cat /etc/ssh/ssh_host_ed25519_key.pub',
                    'as-root /bin/cp /var/db/spwn/mac.pub /var/db/spwn/admin.keys',
                ],
                1,
            ],
            1,
        ]);
    });

    test('a line is a pinned key only when it is of the host key grammar, whatever a record holds', async () => {
        // Given - a record whose host key is outside the grammar, as a tampered memory could hold
        const host = owned(new Technology({ disk: 20, name: 'base' }), inProcess());
        await host.create(context, order);
        await host.book.amend(context, 'dev', (kept) =>
            written({
                ...(kept ?? { image: '', made: '', name: 'dev', system: '' }),
                host_key: 'ssh-ed25519 AAAA',
            }),
        );

        // When - that line is asked
        const pinnedLine = await host.pinnedKey(context, 'ssh-ed25519 AAAA');

        // Then - it is no pinned key
        expect(pinnedLine).toBe(false);
    });
});
