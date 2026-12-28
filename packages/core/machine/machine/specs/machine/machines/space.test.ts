import { background } from '../../../../../kernel/confirmation/context.ts';
import { held } from '../../../../../kernel/failure/failure.ts';
import { Host } from '../../../__tests__/machine/host.adapter.ts';
import { strange, unproved } from '../../../contract/guests.ts';
import { Machines } from '../../../internal/application/machines.ts';
import { unshared } from '../../../internal/domain/machine.ts';

const context = background();

function cleanup(
    after: number | undefined,
    fail: boolean,
    device = '/dev/test',
    ...more: readonly string[]
) {
    const host = new Host(
        { name: 'first', ephemeral: true, disk: 256, state: 'stopped' },
        { name: 'second', ephemeral: true, disk: 256, state: 'stopped' },
        { name: 'neighbor', state: 'stopped' },
        ...more.map((name) => ({ name, ephemeral: true, disk: 256, state: 'stopped' as const })),
    );
    const calls: string[] = [];
    const remove = host.delete.bind(host);
    const measured = Object.assign(host, {
        space: async () => {
            const first = calls.length === 0;
            const free = first ? 1024 : after;
            calls.push('sample');
            return await Promise.resolve(
                free === undefined ? undefined : { device: first ? '/dev/test' : device, free },
            );
        },
    });
    host.delete = async (asked, name) => {
        calls.push(name);
        if (fail && name === 'second') {
            throw new Error('removal failed');
        }
        await remove(asked, name);
    };
    const machines = new Machines({ host: measured, pages: [], unshared });
    return {
        calls,
        host,
        run: async () => await machines.cleanup(context, { machine: '' }),
    };
}

describe('space', () => {
    test.each([1024, 4096, undefined])(
        'one shared device is measured once around cleanup, ending at %s',
        async (after) => {
            // Given - two throwaways on one device with potentially shared blocks
            const { calls, run } = cleanup(after, false);

            // When - both are removed
            const result = await run();

            // Then - only the measured bytes are reported, even at zero or with an unreadable second sample
            expect([calls, result]).toStrictEqual([
                ['sample', 'first', 'second', 'sample'],
                {
                    deleted: ['first', 'second'],
                    running: [],
                    space:
                        after === undefined
                            ? []
                            : [{ device: '/dev/test', before: 1024, after, change: after - 1024 }],
                },
            ]);
        },
    );

    test('two samples of two devices say nothing of the space freed', async () => {
        // Given - the store of the machines moved to another device while two throwaways are deleted
        const { run } = cleanup(4096, false, '/dev/other');

        // When - both are removed
        const result = await run();

        // Then - both deletions are told, and no difference between two unrelated disks
        expect(result).toStrictEqual({ deleted: ['first', 'second'], running: [], space: [] });
    });

    test('a partial cleanup retains the failure and the measurement', async () => {
        // Given - only the first throwaway can be removed
        const { calls, host, run } = cleanup(4096, true);

        // When - the second deletion fails
        const failure = await run()
            .then(() => '')
            .catch(String);

        const remaining = await host.machines();

        // Then - the failure names what was removed and the neighbor survives
        expect([
            calls,
            failure.includes('removed first'),
            failure.includes('removal failed'),
            failure.includes('/dev/test'),
            failure.includes('3072'),
            remaining.map((machine) => machine.id),
        ]).toStrictEqual([
            ['sample', 'first', 'second', 'sample'],
            true,
            true,
            true,
            true,
            ['neighbor', 'second'],
        ]);
    });

    test('a throwaway the host refuses holds back none after it, and the failure names both', async () => {
        // Given - three throwaways, the second of which cannot be removed
        const { calls, run } = cleanup(4096, true, '/dev/test', 'third');

        // When - they are cleaned up
        const failure = await run()
            .then(() => '')
            .catch(String);

        // Then - the third is removed too, and the failure says what went and what stays
        expect(calls).toStrictEqual(['sample', 'first', 'second', 'third', 'sample']);
        expect(failure).toContain(
            'removed first, third, /dev/test free bytes changed by 3072, not removed second',
        );
    });

    test('a clean-up tries every throwaway, leaves the doubts and tells the failures together', async () => {
        // Given - five throwaways: one fails, one is doubtful and one is another's
        const { host, run } = cleanup(4096, true, '/dev/test', 'doubted', 'foreign', 'last');
        const remove = host.delete.bind(host);
        const refusals = {
            doubted: unproved.asking('doubted', 'doubt:1'),
            foreign: strange.of(''),
        };
        host.delete = async (asked, name) => {
            if (name === 'doubted' || name === 'foreign') {
                throw refusals[name];
            }
            await remove(asked, name);
        };

        // When - they are cleaned up
        const failure = await run()
            .then(() => undefined)
            .catch(held);

        // Then - each is told apart, by the mode of the one that failed, and asks no question
        expect(failure?.subject).toBe(
            "removed first, last, /dev/test free bytes changed by 3072, not removed second, left doubted, foreign, not proved to be Spwn's",
        );
        expect([failure?.mode.type, failure?.seen]).toStrictEqual(['failed', '']);
    });

    test('a clean-up that only leaves doubts is done, and answers them', async () => {
        // Given - two throwaways, the second doubtful
        const { host, run } = cleanup(4096, false);
        const remove = host.delete.bind(host);
        host.delete = async (asked, name) => {
            if (name === 'second') {
                throw unproved.asking(name, 'doubt:1');
            }
            await remove(asked, name);
        };

        // When - they are cleaned up
        const done = await run();

        // Then - the first went, and the second is said to be left
        expect(done).toMatchObject({
            deleted: ['first'],
            left: [{ machine: 'second', why: unproved.when }],
        });
    });

    test('a clean-up that removed nothing says no space', async () => {
        // Given - two throwaways nothing proves
        const { calls, host, run } = cleanup(4096, false);
        host.delete = async (_asked, name) => {
            await Promise.reject(unproved.asking(name, 'doubt:1'));
        };

        // When - they are cleaned up
        const done = await run();

        // Then - the store is not read again, and no change is told of what the clean-up did not do
        expect([calls, Object.keys(done)]).toStrictEqual([
            ['sample'],
            ['deleted', 'running', 'left'],
        ]);
    });
});
