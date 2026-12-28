import { background } from '../../../../../kernel/confirmation/context.ts';
import { Runner } from '../../../__tests__/environment/runner.adapter.ts';
import { binary, data } from '../../../__tests__/hypervisor/places.ts';
import { hosting } from '../../../__tests__/hypervisor/told.ts';
import { createTart } from '../../../internal/infrastructure/tart/own.ts';

describe('space', () => {
    test.each([
        { row: '/dev/disk3s1 1024 900 124 90% /System/Volumes/Data', free: 126_976 },
        { row: '/dev/disk3s1 1024 1024 0 100% /', free: 0 },
        { row: '/dev/disk3s1 1024 900 ? 90% /', free: undefined },
        { row: '/dev/test 1024 1000 1 98% /\n/dev/test2 1024 0 1024 0% /d', free: undefined },
    ])(
        'reads available blocks on the disk holding this guest folder $row',
        async ({ row, free }) => {
            // Given - the mounted filesystem differs from the engine's working directory
            const runner = new Runner({
                '/bin/df': {
                    says: `Filesystem 1024-blocks Used Available Capacity Mounted on\n${row}\n`,
                },
            });
            const tart = createTart(runner, data, binary, hosting);

            // When - cleanup asks for a sample
            const sample = await tart.space?.(background());

            // Then - only a single unambiguous device is reported, in bytes
            expect([runner.asked().map((one) => one.args), sample]).toStrictEqual([
                [['-Pk', `${data}/vms/vms`]],
                free === undefined ? undefined : { device: '/dev/disk3s1', free },
            ]);
        },
    );
});
