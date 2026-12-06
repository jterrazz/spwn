import { createHash } from 'node:crypto';

import { from } from '../../../../../kernel/failure/mode.ts';
import { context, fresh } from '../__setup__/disk.ts';
import { kernels, open } from '../__setup__/kernels.ts';
import { integration, marked } from '../files.specification.ts';

// value: what an act answers, or the code of its refusal.
async function told(act: () => Promise<string>): Promise<string> {
    try {
        return await act();
    } catch (error) {
        return from(error).mode.code;
    }
}

describe('seen', () => {
    test.each(kernels(marked))(
        'a file is seen by the sum a read of it sees, and every name a read refuses is refused alike (%s)',
        async (kernelName) => {
            // Given - a file, a link to it, a folder, a file of two names, and a file past the bound
            const result = await integration.call(async (machines) => {
                const [files, disk] = await fresh(await open(kernelName, machines));
                await disk.lay('file', 'ours', 0o644);
                await disk.ground.symlink(disk.at('file'), disk.at('linked'));
                await disk.folder('folder');
                await disk.lay('pair', 'pair', 0o644);
                await disk.ground.link(disk.at('pair'), disk.at('twice'));
                await disk.lay('large', 'large', 0o644);

                // When - each is read and seen, the large one bound below its length
                const said = [];
                for (const [name, most] of [
                    ['file', 64],
                    ['linked', 64],
                    ['gone', 64],
                    ['folder', 64],
                    ['twice', 64],
                    ['large', 2],
                ] as const) {
                    said.push([
                        await told(async () => {
                            const read = await files.read(context, name, most);
                            return read.seen.sum;
                        }),
                        await told(async () => {
                            const seen = await files.seen(context, name, most);
                            return seen.sum;
                        }),
                    ]);
                }
                return said;
            });

            // Then - the file's sum is the read's, and each refusal is the read's
            const sum = createHash('sha256').update('ours').digest('hex');
            expect(result.value).toStrictEqual([
                [sum, sum],
                ['system.link', 'system.link'],
                ['system.no-file', 'system.no-file'],
                ['system.not-a-file', 'system.not-a-file'],
                ['system.two-names', 'system.two-names'],
                ['system.too-large', 'system.too-large'],
            ]);
        },
    );
});
