import { background } from '../../../../../kernel/confirmation/context.ts';
import { over } from '../../../composition.ts';
import type { Start } from '../../../contract/hypervisor.ts';
import { code } from '../../__setup__/contract.ts';
import { Technology } from '../../__setup__/technology.adapter.ts';
import { Lockdown } from '../__setup__/lockdown.adapter.ts';

const context = background();

async function replace(held: Technology, running: boolean) {
    held.halt('dev');
    await held.rename(context, 'dev', 'aside');
    await held.rename(context, 'other', 'dev');
    if (running) {
        await held.boot(context, 'dev', []);
    }
}

function switching(held: Technology, port: string) {
    const stop = held.stop.bind(held);
    const exec = held.exec.bind(held);
    const remove = held.delete.bind(held);
    const resize = held.resize.bind(held);
    const rename = held.rename.bind(held);
    const create = held.create.bind(held);
    let first = true;
    held.stop = async (...args) => {
        if (first && port === 'retry') {
            first = false;
            throw new Error('try again');
        }
        await replace(held, true);
        await stop(...args);
    };
    held.exec = async (...args) => {
        await replace(held, true);
        return await exec(...args);
    };
    held.delete = async (...args) => {
        await replace(held, false);
        await remove(...args);
    };
    held.resize = async (...args) => {
        await replace(held, false);
        await resize(...args);
    };
    held.create = async (...args) => {
        await replace(held, false);
        return await create(...args);
    };
    held.rename = async (...args) => {
        held.rename = rename;
        if (port === 'rename') {
            await replace(held, false);
        }
        await rename(...args);
    };
}

describe('dispatch', () => {
    test.each(['stop', 'retry', 'exec', 'delete', 'create', 'resize', 'rename'])(
        'a switch inside the technology bars %s',
        async (port) => {
            // Given - the name changes hands after the application's last check
            const running = port === 'stop' || port === 'retry' || port === 'exec';
            const held = new Technology(
                { name: 'dev', identity: 'ours', running },
                { name: 'other', identity: 'theirs' },
            );
            const opened = over(held);
            switching(held, port);
            const attempts = {
                stop: async () => {
                    await opened.stop(context, 'dev', 'ours');
                },
                retry: async () => {
                    await opened.stop(context, 'dev', 'ours');
                },
                exec: async () =>
                    await opened.exec(context, 'dev', ['write'], { expected: 'ours' }),
                delete: async () => {
                    await opened.delete(context, 'dev', 'ours');
                },
                resize: async () => {
                    await opened.resize(context, 'dev', { cpus: 1, disk: 0, memory: 0 }, 'ours');
                },
                rename: async () => {
                    await opened.rename(context, 'dev', 'new', 'ours');
                },
                create: async () => await opened.create(context, 'new', 'dev', 'ours'),
            };

            // When - the operation reaches the technology
            const failed = await code(attempts[port]());

            // Then - only the substitute's own actions took place
            expect([failed !== '', held.asked()]).toStrictEqual([
                true,
                ['rename dev aside', 'rename other dev', ...(running ? ['boot dev'] : [])],
            ]);
        },
    );

    test.each(['private', 'shared', 'bridged'])(
        'a switch on the way into %s boot gets no resources',
        async (kind) => {
            // Given - the disk moves during the final boot, after any marker and stop
            const held = new Technology(
                { name: 'dev', identity: 'ours' },
                { name: 'other', identity: 'theirs' },
            ).leases('dev', 'behind', '192.168.64.5');
            const boot = held.boot.bind(held);
            const bridge = held.bridge.bind(held);
            held.boot = async (...args) => {
                if (kind === 'private' || args[2].length > 0) {
                    await replace(held, false);
                }
                await boot(...args);
            };
            held.bridge = async (...args) => {
                await replace(held, false);
                await bridge(...args);
            };
            const start: Start = {
                lockdown: kind === 'private' ? undefined : new Lockdown(),
                shares:
                    kind === 'private' ? [] : [{ folder: '/work', tag: 'work', readOnly: true }],
                network: kind === 'bridged' ? 'bridged' : 'behind',
            };

            // When - the launch needs the original guest
            const failed = await code(over(held).start(context, 'dev', start, 'ours'));

            // Then - no boot was dispatched after the switch
            expect([failed !== '', held.asked(), held.where('dev')]).toStrictEqual([
                true,
                [
                    ...(kind === 'private' ? [] : ['boot dev', 'address dev behind', 'stop dev']),
                    'rename dev aside',
                    'rename other dev',
                ],
                '',
            ]);
        },
    );

    test('a valid bridge carries the same identity through both starts', async () => {
        // Given - the entire lifecycle runs against one disk
        const held = new Technology({ name: 'dev', identity: 'ours' }).leases(
            'dev',
            'behind',
            '192.168.64.5',
        );
        const bridge = held.bridge.bind(held);
        let receipt: string | undefined;
        held.bridge = async (...args) => {
            receipt = args[3];
            await bridge(...args);
        };

        // When - lockdown succeeds and the disk reaches the network
        await over(held).start(
            context,
            'dev',
            { network: 'bridged', lockdown: new Lockdown(), shares: [] },
            'ours',
        );

        // Then - the bridge requested that disk by identity
        expect([receipt, held.where('dev')]).toStrictEqual(['ours', 'en0']);
    });
});
