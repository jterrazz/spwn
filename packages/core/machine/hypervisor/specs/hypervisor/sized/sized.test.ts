import { settled } from '@spwn/test/double';

import { background } from '../../../../../kernel/confirmation/context.ts';
import { disk } from '../../../__tests__/hypervisor/disk.adapter.ts';
import { configured } from '../../../__tests__/hypervisor/places.ts';
import { argsOf, none, told } from '../../../__tests__/hypervisor/told.ts';

const context = background();

async function failure(read: Promise<unknown>): Promise<string> {
    try {
        await read;
        return '';
    } catch (error) {
        return error instanceof Error ? error.message : String(error);
    }
}

describe('sized', () => {
    afterEach(settled);

    test('a guest says the processors and the memory its configuration holds now, read at each asking and never kept', async () => {
        // Given - what `tart` wrote for dev (4 processors, 8 GiB), for lab (neither), and for odd (counts not above zero)
        const [technology, runner] = told(none);
        const folder = await disk();
        folder.lay(configured('dev'), '{"os":"linux","cpuCount":4,"memorySize":8589934592}', 0o600);
        folder.lay(configured('lab'), '{"os":"linux"}', 0o600);
        folder.lay(configured('odd'), '{"os":"linux","cpuCount":0,"memorySize":-1}', 0o600);
        technology.reads(folder.files);

        // When - each is sized, then dev's configuration is edited and dev sized again
        const read = [
            await technology.sized(context, 'dev'),
            await technology.sized(context, 'lab'),
            await technology.sized(context, 'odd'),
        ];
        folder.lay(configured('dev'), '{"os":"linux","cpuCount":2,"memorySize":2147483648}', 0o600);
        const again = await technology.sized(context, 'dev');

        // Then - dev says 4 processors and 8192 megabytes, then its edit; the others say none; `tart` ran nothing
        expect([read, again, argsOf(runner)]).toStrictEqual([
            [{ cpus: 4, memory: 8192 }, {}, {}],
            { cpus: 2, memory: 2048 },
            [],
        ]);
    });

    test('a guest whose configuration cannot be read is a failure, never a guess', async () => {
        // Given - no configuration written for ghost, and a technology handed no folder of data
        const [technology] = told(none);
        const [unread] = told(none);
        const empty = await disk();
        technology.reads(empty.files);

        // When - ghost is sized on each
        const said = [
            await failure(technology.sized(context, 'ghost')),
            await failure(unread.sized(context, 'ghost')),
        ];

        // Then - each fails, naming the guest
        expect(said.map((one) => one.startsWith('tart get ghost: '))).toStrictEqual([true, true]);
    });
});
