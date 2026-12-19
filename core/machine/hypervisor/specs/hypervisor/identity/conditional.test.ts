import { background, withCancel } from '../../../../../kernel/confirmation/context.ts';
import { over } from '../../../composition.ts';
import type { Start } from '../../../contract/hypervisor.ts';
import { code } from '../../__setup__/contract.ts';
import { Technology } from '../../__setup__/technology.adapter.ts';
import { Lockdown } from '../__setup__/lockdown.adapter.ts';

const context = background();
const share = { folder: '/work', readOnly: true, tag: 'work' };
const plain: Start = { lockdown: undefined, network: 'behind', shares: [] };

function guests(running = false) {
    return new Technology(
        { name: 'base', identity: 'image' },
        { name: 'dev', identity: 'ours', running },
        { name: 'other', identity: 'theirs' },
    ).leases('dev', 'behind', '192.168.64.5');
}

async function swap(held: Technology, running = false) {
    held.halt('dev');
    await held.rename(context, 'dev', 'aside');
    await held.rename(context, 'other', 'dev');
    if (running) {
        await held.boot(context, 'dev', []);
    }
}

describe('conditional', () => {
    test('creation carries its own disk across a substitution before the caller resumes', async () => {
        // Given - the clone lands, then another stopped disk takes its place
        const held = guests();
        const create = held.create.bind(held);
        held.create = async (...args) => {
            const made = await create(...args);
            await held.rename(context, 'new', 'actual');
            await held.rename(context, 'other', 'new');
            return made;
        };

        // When - creation answers and an undo uses only that answer
        const opened = over(held);
        const made = await opened.create(context, 'new', 'base', 'image');
        const undone = await code(opened.delete(context, 'new', made.identity));

        // Then - the answer identifies the actual clone, and undo cannot erase the new occupant
        expect([made.identity, undone !== '', held.asked()]).toStrictEqual([
            await held.identity(context, 'actual'),
            true,
            ['create new base', 'rename new actual', 'rename other new'],
        ]);
    });

    test('a substituted source, resize target, rename target or plain boot target gets no mutation', async () => {
        // Given - a different disk now owns dev
        const held = guests();
        await swap(held);
        const opened = over(held);

        // When - the prior owner is required at every port
        const failures = [
            await code(opened.create(context, 'new', 'dev', 'ours')),
            await code(opened.resize(context, 'dev', { cpus: 2, disk: 80, memory: 0 }, 'ours')),
            await code(opened.start(context, 'dev', plain, 'ours')),
            await code(opened.delete(context, 'dev', 'ours')),
            await code(opened.rename(context, 'dev', 'moved', 'ours')),
        ];

        // Then - the substitute has only been moved into place
        expect([failures.map(Boolean), held.asked()]).toStrictEqual([
            [true, true, true, true, true],
            ['rename dev aside', 'rename other dev'],
        ]);
    });

    test.each(['behind', 'bridged'] as const)(
        'no second %s boot with a different disk after stop',
        async (network) => {
            // Given - a successful private stop, immediately followed by a switch
            const held = guests();
            const stop = held.stop.bind(held);
            held.stop = async (...args) => {
                await stop(...args);
                await swap(held);
            };

            // When - the first boot reads its marker and the next would get shares or the LAN
            const asked = { lockdown: new Lockdown(), network, shares: [share] };
            const failed = await code(over(held).start(context, 'dev', asked, 'ours'));

            // Then - no folder or network went to the substitute
            expect([failed !== '', held.where('dev'), held.asked()]).toStrictEqual([
                true,
                '',
                [
                    'boot dev',
                    'address dev behind',
                    'stop dev',
                    'rename dev aside',
                    'rename other dev',
                ],
            ]);
        },
    );

    test.each(['read', 'failed', 'cancelled'])(
        'the %s marker never authorizes a stop of the substitute',
        async (outcome) => {
            // Given - the lockdown loses the disk, even on the way out through cancellation
            const held = guests();
            const [asked, cancel] = withCancel(context);
            const lockdown = {
                lock: async () => {
                    await swap(held, true);
                    if (outcome === 'cancelled') {
                        cancel();
                        throw new Error('cancelled');
                    }
                    return { read: outcome === 'read' };
                },
            };

            // When - the guest would be cut or stopped before a bridge
            const failed = await code(
                over(held).start(
                    asked,
                    'dev',
                    { lockdown, network: 'bridged', shares: [] },
                    'ours',
                ),
            );

            // Then - the substitute is left alone
            expect([
                failed !== '',
                held.where('dev'),
                held.asked().filter((one) => one.startsWith('stop')),
            ]).toStrictEqual([true, 'behind', []]);
        },
    );

    test('a failed stop cannot retry on a guest that took the name', async () => {
        // Given - the first attempt stops the guest but another starts before the error arrives
        const held = guests(true);
        const stop = held.stop.bind(held);
        held.stop = async (...args) => {
            await stop(...args);
            await swap(held, true);
            throw new Error('interrupted');
        };

        // When - a conditional stop checks the outcome
        const failed = await code(over(held).stop(context, 'dev', 'ours'));

        // Then - only the requested disk was stopped
        expect([failed !== '', held.where('dev'), held.asked()]).toStrictEqual([
            true,
            'behind',
            ['stop dev', 'rename dev aside', 'rename other dev', 'boot dev'],
        ]);
    });

    test('the timeout probe and next exec cannot reach the substitute', async () => {
        // Given - the first command stalls while its disk is replaced by a running guest
        const held = guests(true);
        held.inside = async (_, command, signal) => {
            if (command[0] === 'wait') {
                await swap(held, true);
                await new Promise<void>((resolve) => {
                    signal.addEventListener(
                        'abort',
                        () => {
                            resolve();
                        },
                        { once: true },
                    );
                });
            }
            return { exit: 0, output: '' };
        };
        const opened = over(held);

        // When - the timeout elapses, then the caller tries again
        const first = await code(
            opened.exec(context, 'dev', ['wait'], { within: 100, expected: 'ours' }),
        );
        const second = await code(opened.exec(context, 'dev', ['write'], { expected: 'ours' }));

        // Then - there is neither a true probe nor a write
        expect([first !== '', second !== '', held.asked()]).toStrictEqual([
            true,
            true,
            ['exec dev', 'rename dev aside', 'rename other dev', 'boot dev'],
        ]);
    });

    test('conditional creation, shared boot, exec, stop, rename and removal preserve the matching disk', async () => {
        // Given - a stopped image and a claim for that disk
        const held = guests();
        const opened = over(held);
        const made = await opened.create(context, 'new', 'base', 'image');
        held.leases('new', 'behind', '192.168.64.6');

        // When - the caller keeps the returned identity through a complete lifecycle
        await opened.start(
            context,
            'new',
            { ...plain, lockdown: new Lockdown(), shares: [share] },
            made.identity,
        );
        await opened.exec(context, 'new', ['true'], { within: 500, expected: made.identity });
        await opened.stop(context, 'new', made.identity);
        await opened.rename(context, 'new', 'old', made.identity);
        await opened.delete(context, 'old', made.identity);

        // Then - the second boot receives the share and the renamed disk is removed
        expect([Boolean(made.identity), held.asked()]).toStrictEqual([
            true,
            [
                'create new base',
                'boot new',
                'address new behind',
                'stop new',
                'boot new share /work work ro',
                'exec new',
                'stop new',
                'rename new old',
                'delete old',
            ],
        ]);
    });

    test.each(['', 'image'])(
        'a clone with an invalid receipt %s cannot complete',
        async (receipt) => {
            // Given - the clone really lands but the technology lacks a distinct receipt
            const held = guests();
            const create = held.create.bind(held);
            held.create = async (...args) => ({ ...(await create(...args)), identity: receipt });

            // When - creation is asked for the named source
            const failed = await code(over(held).create(context, 'new', 'base', 'image'));

            // Then - it cannot report success or try to delete the occupant
            expect([failed !== '', held.asked()]).toStrictEqual([true, ['create new base']]);
        },
    );

    test('a change during a private boot invalidates even a start without lockdown', async () => {
        // Given - the disk that booted is gone as soon as the boot answers
        const held = guests();
        const boot = held.boot.bind(held);
        held.boot = async (...args) => {
            await boot(...args);
            held.boot = boot;
            await swap(held, true);
        };

        // When - a private boot needs no further actions
        const failed = await code(over(held).start(context, 'dev', plain, 'ours'));

        // Then - success cannot be attributed to the substitute
        expect([failed !== '', held.asked()]).toStrictEqual([
            true,
            ['boot dev', 'rename dev aside', 'rename other dev', 'boot dev'],
        ]);
    });

    test.each(['stop', 'lockdown'])(
        'a stopped substitute cannot count as a successful %s',
        async (step) => {
            // Given - the last action leaves another guest already stopped
            const held = guests(step === 'stop');
            const stop = held.stop.bind(held);
            held.stop = async (...args) => {
                await stop(...args);
                await swap(held);
            };
            const lockdown = {
                lock: async () => {
                    await swap(held);
                    return { read: true };
                },
            };
            const opened = over(held);

            // When - neither a second stop nor a second boot is needed
            const failed = await code(
                step === 'stop'
                    ? opened.stop(context, 'dev', 'ours')
                    : opened.start(context, 'dev', { ...plain, lockdown }, 'ours'),
            );

            // Then - the caller learns that ownership was lost
            expect([failed !== '', held.where('dev')]).toStrictEqual([true, '']);
        },
    );
});
