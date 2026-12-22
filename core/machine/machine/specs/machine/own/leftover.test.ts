import { background } from '../../../../../kernel/confirmation/context.ts';
import { inProcess } from '../../../../../kernel/record/process.ts';
import { Technology } from '../../../../hypervisor/specs/__setup__/technology.adapter.ts';
import { taken } from '../../../contract/modes.ts';
import { code, keep, owned } from '../__setup__/owned.ts';

const context = background();

describe('leftover', () => {
    test('a mark whose build guest was never made, or is gone, is taken over by the next build', async () => {
        // Given - the record an interrupted build left, and a machine of the same shape
        const shelf = inProcess();
        keep(shelf, 'build-lab', 'linux');
        const host = owned(new Technology({ name: 'dev' }), shelf);
        const base = 'ghcr.io/cirruslabs/ubuntu@sha256:2222';
        await host.mark(context, 'build-dev', base);

        // When - both names are marked
        const marks = [
            await code(host.mark(context, 'build-dev', base)),
            await code(host.mark(context, 'build-lab', base)),
        ];

        // Then - only the build's own leftover gives way
        expect(marks).toStrictEqual(['', taken.code]);
    });
});
